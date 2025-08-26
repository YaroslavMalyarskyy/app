// === 1. Firebase Configuration & Initialization ===
// REPLACE WITH YOUR ACTUAL FIREBASE CONFIG FROM THE CONSOLE
const firebaseConfig = {
  apiKey: "AIzaSyAZOCA3OhbKFhiMfJ6c1vzMVHh08L5n0mU",
  authDomain: "tetsstockflow.firebaseapp.com",
  databaseURL: "https://tetsstockflow-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "tetsstockflow",
  storageBucket: "tetsstockflow.firebasestorage.app",
  messagingSenderId: "778348580421",
  appId: "1:778348580421:web:befb33ebe922c468241d2c",
  measurementId: "G-980EJRZ5E7"
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);
const database = firebase.database();

// Firebase Realtime Database References
const itemsRef = database.ref('items');               // Master list of all items
const currentRestockRef = database.ref('currentRestock'); // The single active restock
const restockHistoryRef = database.ref('restockHistory'); // History of completed restocks

// === 2. DOM Elements ===
const historyButton = document.getElementById('historyButton');
const actionButton = document.getElementById('actionButton');
const currentRestockHeader = document.getElementById('currentRestockHeader');
const restockItemsList = document.getElementById('restockItemsList');
const noRestockMessage = document.getElementById('noRestockMessage');
const noItemsMessage = document.getElementById('noItemsMessage');

const restockFooter = document.getElementById('restockFooter');
//const itemsButton = document.getElementById('itemsButton');
const shareButton = document.getElementById('shareButton');
const finishButton = document.getElementById('finishButton');

const historyOffcanvas = new bootstrap.Offcanvas(document.getElementById('historyOffcanvas'));
const historyList = document.getElementById('historyList');
const noHistoryMessage = document.getElementById('noHistoryMessage');

const itemsModal = new bootstrap.Modal(document.getElementById('itemsModal'));
const allItemsList = document.getElementById('allItemsList');
const newItemNameInput = document.getElementById('newItemNameInput');
const newItemCodeNameInput = document.getElementById('newItemCodeNameInput');
const newItemAmountInput = document.getElementById('newItemAmountInput');
const addNewItemAndOptionalSelect = document.getElementById('addNewItemAndOptionalSelect');
const addSelectedItemsBtn = document.getElementById('addSelectedItemsBtn');

// Get a reference to the button that opens the modal
const itemsButton = document.getElementById('itemsButton'); // Make sure this is globally accessible

// Listen for the Bootstrap modal's 'hidden' event
const itemsModalElement = document.getElementById('itemsModal'); // Get the raw DOM element for the modal
itemsModalElement.addEventListener('hidden.bs.modal', function () {
    // When the modal is completely hidden, return focus to the button that opened it
    if (itemsButton) { // Check if the button exists
        itemsButton.focus();
    }
});

// Listen for the 'shown.bs.modal' event (when the modal has completely finished its opening transition)
//const itemsModalElement = document.getElementById('itemsModal');

itemsModalElement.addEventListener('shown.bs.modal', function () {
    // Find the very first amount input field inside the modal
    const firstAmountInput = allItemsList.querySelector('.item-amount-input');
    if (firstAmountInput) {
        firstAmountInput.focus();
        // You can also try to select its content, though typically not needed for number inputs
        // firstAmountInput.select();
    }
});


// --- New Global Event Listener for input changes in the modal ---
const allItemsListElement = document.getElementById('allItemsList'); // Ensure this is a global const

if (allItemsListElement) { // Check if element exists before attaching
    allItemsListElement.addEventListener('input', (e) => {
        // Check if the event target is an input with the class 'item-amount-input'
        if (e.target.classList.contains('item-amount-input')) {
            const amountInput = e.target;
            const listItem = amountInput.closest('.item-row'); // Get the parent <li> element
            const amount = parseInt(amountInput.value, 10);

            if (listItem) { // Ensure listItem is found
                if (amount > 0) {
                    listItem.classList.add('selected');
                } else {
                    listItem.classList.remove('selected');
                }
            }
        }
    });
}
// --- End New Global Event Listener ---



// Global references for action button listeners
const handleStartNewRestock = () => startNewRestock();
const handleResetCurrentRestock = () => resetCurrentRestock();

// Global variable to track the current display mode
let currentViewMode = 'no_restock'; // Default state on page load

// Global flag to indicate if a restock was just finished
let justFinishedRestock = false;



// === 3. Global State Variables ===
let currentActiveRestockData = null; // Stores the data of the active restock
let allAvailableItems = {};          // Stores the master list of all items
let currentRestockLiveListener = null; // Holds the reference to the live listener function

// === 4. Initial Data Population (Run once, or via admin tool) ===
// You would typically run this once to populate your initial 60+ items.
// For demonstration, let's create a function you can call if needed.
function populateInitialItems() {
    const initialItems = [
        "Ice", "Small water (still)", "Big water", "Semi-skimmed milk", "Skimmed milk", "Whole milk",
        "Puring cream", "Almond milk", "Coconut milk", "Oat milk", "Soy milk", "Vanilla syrup",
        "Caramel syrup", "Brown sugar syrup", "Hazelnut syrup", "Chai", "Mascarpone sauce",
        "Strawberry sauce", "White mocha", "Lemonade", "Cool lime base", "Strawberry acai base",
        "Melon perls base", "Dragon fruit base", "Coffee base", "Cream base", "Whipped cream",
        "ESP Espresso roast", "BEB blonde espresso", "CBR cold brew", "Blue roll", "Melon perls",
        "Dried strawberry", "Dried dragon fruit", "Dried lime", "Vegan cream base", "Mocha powder",
        "Caramel drizzle", "Cookie and cream", "Cold foam powder", "Frappuchino roast", "Matcha powder",
        "Frozen Mango Powder", "T cold cup", "G cold cup", "V cold cup", "T hot cup", "G hot cup",
        "V hot cup", "T/G/V hot lid", "Delivery hot lid", "T dome lid", "G dome lid", "G cold flat lid",
        "T cold flat lid", "Straw", "G Paper sleeve", "Small shopper bag", "Large shopper bag",
        "English breakfast tea", "Cup stickers", "Butter"
    ];

    const updates = {};
    initialItems.forEach(itemName => {
        // Use Firebase push() to generate a unique key if you need stable IDs for items
        // For static list, you could also use a slugified name as key, but push() is safer.
        const itemId = itemsRef.push().key; // Generate a unique ID for each item
        updates[itemId] = { name: itemName };
    });

    itemsRef.update(updates)
        .then(() => console.log("Initial items populated successfully!"))
        .catch(error => console.error("Error populating initial items:", error));
}

// UNCOMMENT THE LINE BELOW AND REFRESH YOUR PAGE ONCE TO POPULATE INITIAL ITEMS
// After populating, it's generally good practice to comment it back out.
// populateInitialItems();

// === 5. Real-time Listeners Management ===

// This function attaches the main listener for the current restock data.
function attachCurrentRestockLiveListener() {
    // If a listener is already attached, remove it first to avoid duplicates
    if (currentRestockLiveListener) {
        currentRestockRef.off('value', currentRestockLiveListener);
    }

    currentRestockLiveListener = currentRestockRef.on('value', (snapshot) => {
        currentActiveRestockData = snapshot.val();
        renderCurrentRestock(currentActiveRestockData); // Pass the live data to the renderer
        setupActionButtonListener(); // Ensure the action button reflects the live state
    });
}

// This function detaches the main listener. Used when viewing history.
function detachCurrentRestockLiveListener() {
    if (currentRestockLiveListener) {
        currentRestockRef.off('value', currentRestockLiveListener);
        currentRestockLiveListener = null;
    }
}

// Listen for changes to the master 'items' list (always active)
itemsRef.on('value', (snapshot) => {
    allAvailableItems = snapshot.val() || {};
    console.log("Master items list updated:", allAvailableItems);
});

// Listen for changes to 'restockHistory' (always active)
restockHistoryRef.on('value', (snapshot) => {
    const historyData = snapshot.val() || {};
    renderHistorySidebar(historyData);
});

// === 6. UI Rendering Functions ===

// Now `renderCurrentRestock` can receive the data directly, either live or a mock
function renderCurrentRestock(dataToRender = null) {
    // Always hide messages initially. Their visibility will be set based on data.
    noRestockMessage.classList.add('d-none');
    noItemsMessage.classList.add('d-none');

    // If dataToRender is null (no active restock)
    if (dataToRender === null) {
        if (justFinishedRestock) {
            justFinishedRestock = false; // Reset the flag immediately
            restockItemsList.innerHTML = ''; // Clear existing content for the new display
            displayLatestHistory(); // Call function to fetch and display the latest history
            setupActionButtonListener(); // Ensure action button is correct for the history view
            return; // Exit this function call, as displayLatestHistory will handle rendering
        }

        // If we are currently displaying history (either initial load or static from sidebar),
        // we DO NOT clear the list or show "no restock" message.
        if (currentViewMode === 'historical_initial' || currentViewMode === 'historical_static') {
            // Only ensure general UI elements are correct for a non-active restock
            restockFooter.classList.add('d-none');
            // The currentRestockHeader and restockItemsList content are handled by the history display functions.
            // The action button will be set by setupActionButtonListener or viewHistoricalRestock itself.
            return; // IMPORTANT: EXIT here. Do not overwrite the history display.
        }

        // Otherwise (we are not in history view, and there's no current restock)
        // This is the "no restock at all" state.
        restockItemsList.innerHTML = ''; // Clear any previous current restock items
        noRestockMessage.classList.remove('d-none'); // Show the "no restock" message
        currentRestockHeader.textContent = ''; // Clear header as there's no restock info
        restockFooter.classList.add('d-none'); // Hide footer
        currentViewMode = 'no_restock'; // Set mode
        // setupActionButtonListener will be called globally after this function, so it will be '+'
    } else { // dataToRender is NOT null (there's an active restock)
        restockItemsList.innerHTML = ''; // Always clear for a fresh render of active restock
        restockFooter.classList.remove('d-none'); // Show footer

        const restockItems = dataToRender.items || {};
        const itemIds = Object.keys(restockItems);

        if (itemIds.length === 0) {
            noItemsMessage.classList.remove('d-none'); // Show "no items" specific message
            currentRestockHeader.textContent = `Current Restock: No items yet!`;
        } else {
            noItemsMessage.classList.add('d-none'); // Hide the no items message if items exist
            // Restore default text for noItemsMessage just in case it was customized by a historical render
            document.getElementById('noItemsMessage').innerHTML = 'No items in this restock. Press "Items" to add some!';

            currentRestockHeader.textContent = `Current Restock: ${dataToRender.dateFormatted} ${dataToRender.timeFormatted}`;

            itemIds.forEach(itemId => {
                const item = restockItems[itemId];
                const listItem = document.createElement('div');
                listItem.classList.add('list-group-item', 'd-flex', 'justify-content-between', 'align-items-center');
                if (item.checked) {
                    listItem.classList.add('item-list-item-checked');
                }
                const leftContent = document.createElement('div');
                const checkboxId = `checkbox-${itemId}`;
                leftContent.innerHTML = `
                    <div class="form-check form-check-inline me-3">
                        <input class="form-check-input" type="checkbox" id="${checkboxId}" ${item.checked ? 'checked' : ''}>
                        <label class="form-check-label" for="${checkboxId}">${item.name}</label>
                    </div>
                `;
                listItem.appendChild(leftContent);
                const rightContent = document.createElement('div');
                rightContent.innerHTML = `
                    <span class="badge bg-secondary rounded-pill me-3">${item.amount}</span>
                    <button class="btn btn-sm btn-outline-danger delete-item-btn" data-item-id="${itemId}">
                        <i class="bi bi-trash"></i>
                    </button>
                `;
                listItem.appendChild(rightContent);
                listItem.querySelector(`#${checkboxId}`).addEventListener('change', (e) => {
                    toggleItemChecked(itemId, e.target.checked);
                });
                listItem.querySelector('.delete-item-btn').addEventListener('click', () => {
                    deleteItemFromCurrentRestock(itemId);
                });
                restockItemsList.appendChild(listItem);
            });
        }
        currentViewMode = 'current_live_restock'; // Set mode
    }
    setupActionButtonListener(); // Always update action button after any render to reflect current state
}


function renderHistorySidebar(historyData) {
    historyList.innerHTML = '';
    const sortedDates = Object.keys(historyData).sort((a, b) => new Date(b) - new Date(a)); // Newest dates first

    if (sortedDates.length === 0) {
        noHistoryMessage.classList.remove('d-none');
        return;
    }
    noHistoryMessage.classList.add('d-none');

    sortedDates.forEach(date => {
        const dayHeader = document.createElement('h6');
        dayHeader.classList.add('history-day-header');
        // Format date from YYYY-MM-DD to DD/MM/YYYY
        const [year, month, day] = date.split('-');
        dayHeader.textContent = `${day}/${month}/${year}`;
        historyList.appendChild(dayHeader);

        const restocksForDate = historyData[date];
        // --- THIS IS THE CRITICAL CHANGE ---
        // We name the Firebase-generated key 'firebaseKey' to avoid conflict with 'id' property inside restock data
        const sortedRestocks = Object.keys(restocksForDate).map(firebaseGeneratedKey => {
            const restockData = restocksForDate[firebaseGeneratedKey];
            return {
                firebaseKey: firebaseGeneratedKey, // This holds the actual Firebase key
                ...restockData                     // Spread the rest of the restock's data (including its own 'id' property)
            };
        }).sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp)); // Newest restocks first for the day
        // --- END CRITICAL CHANGE ---

        sortedRestocks.forEach(restock => {
            const restockEntry = document.createElement('div');
            restockEntry.classList.add('history-restock-entry', 'border', 'mb-2');
            // Use the actual Firebase database key for the data attribute
            restockEntry.setAttribute('data-restock-id', restock.firebaseKey); // Use the new 'firebaseKey'
            restockEntry.setAttribute('data-restock-date', date);

            const displayDate = new Date(restock.timestamp).toLocaleDateString('en-GB', {
                day: '2-digit', month: 'short', year: 'numeric'
            });
            const displayTime = new Date(restock.timestamp).toLocaleTimeString('en-GB', {
                hour: '2-digit', minute: '2-digit', hour12: false
            });

            restockEntry.innerHTML = `
                <div><strong>Restock ${displayDate} ${displayTime}</strong></div>
                <small class="text-muted">${Object.keys(restock.items || {}).length} items</small>
            `;
            // Pass the correct firebaseKey to the viewHistoricalRestock function
            restockEntry.addEventListener('click', () => viewHistoricalRestock(date, restock.firebaseKey)); // Use the new 'firebaseKey'
            historyList.appendChild(restockEntry);
        });
    });
}

//function renderItemsModal() { console.log('Modal render skipped'); }

function renderItemsModal() {
    allItemsList.innerHTML = ''; // Clear previous items

    newItemNameInput.value = '';
    newItemCodeNameInput.value = '';
    newItemAmountInput.value = '';

    const currentRestockItemsMap = (currentActiveRestockData && currentActiveRestockData.items) ? currentActiveRestockData.items : {};

    const fragment = document.createDocumentFragment();

    Object.keys(allAvailableItems).forEach(itemId => {
        const item = allAvailableItems[itemId];
        const listItem = document.createElement('li');
        listItem.classList.add('list-group-item', 'd-flex', 'justify-content-between', 'align-items-center', 'item-row');
        listItem.setAttribute('data-item-id', itemId);

        const currentAmount = currentRestockItemsMap[itemId] ? currentRestockItemsMap[itemId].amount : 0;
        if (currentAmount > 0) {
            listItem.classList.add('selected');
        }

        const span = document.createElement('span');
        span.textContent = item.name;

        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'form-control w-25 text-end item-amount-input';
        input.value = currentAmount > 0 ? String(currentAmount) : '';
        input.setAttribute('inputmode', 'numeric');
        input.setAttribute('pattern', '[0-9]*');
        input.min = '0';

        // --- ADD THESE LINES ---
        input.id = `item-amount-${itemId}`; // Unique ID for each input
        input.name = `item_amount_${itemId}`; // Unique name (good for backend processing if ever submitted)
        // If you were to add a label for accessibility:
        // const label = document.createElement('label');
        // label.setAttribute('for', input.id);
        // label.textContent = item.name; // Label's text content
        // listItem.appendChild(label); // Prepend label
        // --- END ADDED LINES ---

        listItem.appendChild(span);
        listItem.appendChild(input);

        fragment.appendChild(listItem);
    });

    allItemsList.appendChild(fragment);
}


// And similar change for the 'Add New Item' input in the modal footer:
// Ensure its type is also 'text' with inputmode/pattern attributes in your HTML:
// <input type="text" class="form-control" placeholder="0" id="newItemAmountInput" inputmode="numeric" pattern="[0-9]*" min="0">


function viewHistoricalRestock(date, restockId) {
    historyOffcanvas.hide();

    detachCurrentRestockLiveListener();

    restockHistoryRef.child(date).child(restockId).once('value', (snapshot) => {
        const historicalRestock = snapshot.val();
        if (historicalRestock) {
            restockItemsList.innerHTML = ''; // Clear for this specific history view
            noRestockMessage.classList.add('d-none');
            noItemsMessage.classList.add('d-none');
            restockFooter.classList.add('d-none');

            // Change action button to "Back to Current"
            actionButton.classList.replace('btn-danger', 'btn-success');
            actionButton.innerHTML = '<i class="bi bi-arrow-return-left"></i>';
            actionButton.onclick = () => {
                attachCurrentRestockLiveListener(); // Re-attach the live listener
                // The live listener will then fire, update the global currentActiveRestockData,
                // and call renderCurrentRestock, which will then correctly set the mode based on actual data.
                // currentViewMode will be set by renderCurrentRestock then.
            };

            currentRestockHeader.textContent = `History: ${historicalRestock.dateFormatted} ${historicalRestock.timeFormatted}`;

            const items = historicalRestock.items || {};
            if (Object.keys(items).length === 0) {
                noItemsMessage.classList.remove('d-none');
                noItemsMessage.textContent = 'No items recorded for this historical restock.';
            } else {
                 noItemsMessage.classList.add('d-none');
                 document.getElementById('noItemsMessage').innerHTML = 'No items in this restock. Press "Items" to add some!';
            }

            Object.keys(items).forEach(itemId => {
                const item = items[itemId];
                const listItem = document.createElement('div');
                listItem.classList.add('list-group-item', 'd-flex', 'justify-content-between', 'align-items-center');
                if (item.checked) {
                    listItem.classList.add('item-list-item-checked');
                }
                listItem.innerHTML = `
                    <div class="form-check form-check-inline me-3">
                        <input class="form-check-input" type="checkbox" disabled ${item.checked ? 'checked' : ''}>
                        <label class="form-check-label">${item.name}</label>
                    </div>
                    <span><span class="badge bg-secondary rounded-pill">${item.amount}</span></span>
                `;
                restockItemsList.appendChild(listItem);
            });
            currentViewMode = 'historical_static'; // Set mode for active history viewing
        } else {
            console.warn("Historical restock not found:", date, restockId);
            alert("Could not load historical restock details.");
            attachCurrentRestockLiveListener(); // Ensure we return to a sane state
        }
    }).catch(error => {
        console.error("Firebase error fetching historical restock:", error);
        alert("Error loading historical restock. See console for details.");
        attachCurrentRestockLiveListener(); // Ensure we return to a sane state
    });
}



// === 7. Action Functions ===

function startNewRestock() {
    console.log("DEBUG: startNewRestock function called."); // <--- ADD THIS LINE
    const now = new Date();
    // Use a Firebase push ID for the main restock key to ensure uniqueness even if multiple are started very close together
    const restockPushKey = currentRestockRef.push().key;

    const newRestockData = {
        id: restockPushKey, // Use this for internal tracking if needed
        timestamp: now.toISOString(),
        dateFormatted: now.toLocaleDateString('en-GB'),
        timeFormatted: now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false }),
        status: 'active',
        items: {} // Empty items initially
    };

    // Use .set() on the currentRestockRef to overwrite any existing current restock
    currentRestockRef.set(newRestockData)
        .then(() => console.log("New restock started!"))
        .catch(error => console.error("Error starting new restock:", error));
}


function resetCurrentRestock() {
    if (confirm("Are you sure you want to reset the current restock? All unsaved changes will be lost.")) {
        currentRestockRef.remove()
            .then(() => console.log("Current restock reset!"))
            .catch(error => console.error("Error resetting restock:", error));
    }
}

function addItemsToCurrentRestock() {
    const selectedItems = {};
    const itemRows = allItemsList.querySelectorAll('.item-row');

    itemRows.forEach(row => {
        const itemId = row.getAttribute('data-item-id');
        const amountInput = row.querySelector('.item-amount-input');
        const amount = parseInt(amountInput.value, 10);

        if (amount > 0) {
            const itemName = allAvailableItems[itemId] ? allAvailableItems[itemId].name : 'Unknown Item';
            // Check if item already exists in current restock to preserve 'checked' status
            const existingItem = currentActiveRestockData && currentActiveRestockData.items && currentActiveRestockData.items[itemId];
            selectedItems[itemId] = {
                name: itemName,
                amount: amount,
                checked: existingItem ? existingItem.checked : false // Preserve or default to false
            };
        }
    });

    if (Object.keys(selectedItems).length > 0) {
        currentRestockRef.child('items').update(selectedItems)
            .then(() => {
                console.log("Items added/updated in current restock.");
                if (document.activeElement) document.activeElement.blur(); // Remove focus from the button
                itemsModal.hide();
            })
            .catch(error => console.error("Error adding items to restock:", error));
    } else {
        alert("Please enter an amount greater than 0 for at least one item.");
    }
}

function addNewItemAndOptionalToRestock() {
    const itemName = newItemNameInput.value.trim();
    const itemCodeName = newItemCodeNameInput.value.trim();
    const itemAmount = parseInt(newItemAmountInput.value, 10);

    if (!itemName) {
        alert("Please enter a name for the new item.");
        return;
    }

    const newItemData = { name: itemName };
    if (itemCodeName) {
        newItemData.codeName = itemCodeName;
    }

    // Add to master items list first
    const newMasterItemId = itemsRef.push().key; // Use push() for unique key
    itemsRef.child(newMasterItemId).set(newItemData)
        .then(() => {
            console.log("New item added to master list.");

            // If amount is provided, add to current restock too
            if (itemAmount > 0) {
                const restockItemData = {
                    name: itemName,
                    amount: itemAmount,
                    checked: false // New items default to unchecked
                };
                currentRestockRef.child('items').child(newMasterItemId).set(restockItemData)
                    .then(() => {
                        console.log("New item also added to current restock.");
                        if (document.activeElement) document.activeElement.blur(); // Remove focus from the button
                        itemsModal.hide();
                    })
                    .catch(error => console.error("Error adding new item to current restock:", error));
            } else {
                if (document.activeElement) document.activeElement.blur(); // Remove focus from the button
                itemsModal.hide(); // Just close if only adding to master list
            }
        })
        .catch(error => console.error("Error adding new item to master list:", error));
}


function toggleItemChecked(itemId, isChecked) {
    currentRestockRef.child(`items/${itemId}/checked`).set(isChecked)
        .then(() => console.log(`Item ${itemId} checked status updated to ${isChecked}`))
        .catch(error => console.error("Error updating item checked status:", error));
}

function deleteItemFromCurrentRestock(itemId) {
    if (confirm("Are you sure you want to remove this item from the current restock?")) {
        currentRestockRef.child(`items/${itemId}`).remove()
            .then(() => console.log(`Item ${itemId} removed from current restock.`))
            .catch(error => console.error("Error removing item:", error));
    }
}

/*function finishCurrentRestock() {
    if (!currentActiveRestockData || Object.keys(currentActiveRestockData.items || {}).length === 0) {
        alert("Cannot finish restock: No items in the current restock.");
        return;
    }

    if (confirm("Are you sure you want to finish and save this restock to history?")) {
        const finishedRestock = { ...currentActiveRestockData };
        finishedRestock.status = 'finished'; // Mark as finished

        // Format date for history key: YYYY-MM-DD
        const dateKey = new Date(finishedRestock.timestamp).toLocaleDateString('en-GB', { year: 'numeric', month: '2-digit', day: '2-digit' }).split('/').reverse().join('-');

        // Use push() to create a unique key under the date for the historical entry
        restockHistoryRef.child(dateKey).push(finishedRestock)
            .then(() => {
                console.log("Restock saved to history.");
                // Remove from currentRestock
                return currentRestockRef.remove();
            })
            .then(() => {
                console.log("Current restock cleared.");
                alert("Restock finished and saved to history!");
            })
            .catch(error => console.error("Error finishing restock:", error));
    }
}*/

function finishCurrentRestock() {
    if (!currentActiveRestockData || Object.keys(currentActiveRestockData.items || {}).length === 0) {
        alert("Cannot finish restock: No items in the current restock.");
        return;
    }

    if (confirm("Are you sure you want to finish and save this restock to history?")) {
        const finishedRestock = { ...currentActiveRestockData };
        finishedRestock.status = 'finished'; // Mark as finished

        // Format date for history key: YYYY-MM-DD
        const dateObject = new Date(finishedRestock.timestamp);
        const dateKey = dateObject.toLocaleDateString('en-GB', { year: 'numeric', month: '2-digit', day: '2-digit' }).split('/').reverse().join('-');

        // --- ADD THESE NEW CONSOLE LOGS ---
        console.log("Attempting to finish restock:");
        console.log("  Date object from timestamp:", dateObject);
        console.log("  Calculated dateKey for history:", dateKey);
        console.log("  Data being saved to history:", finishedRestock);
        // --- END NEW CONSOLE LOGS ---

        // Use push() to create a unique key under the date for the historical entry
        restockHistoryRef.child(dateKey).push(finishedRestock)
            .then((newHistoryRef) => { // <--- Capture the reference to the newly pushed data
                // --- ADD THESE NEW CONSOLE LOGS ---
                console.log("Restock successfully pushed to history!");
                console.log("  Generated Key for this history entry:", newHistoryRef.key); // This is the ID we need to match
                console.log("  Full path in DB:", newHistoryRef.toString()); // This gives the full URL path
                // --- END NEW CONSOLE LOGS ---

                console.log("Restock saved to history.");
                // Remove from currentRestock
                justFinishedRestock = true;
                return currentRestockRef.remove();
            })
            .then(() => {
                console.log("Current restock cleared.");
                alert("Restock finished and saved to history!");
            })
            .catch(error => console.error("Error finishing restock:", error));
    }
}


function shareCurrentRestock() {
    if (!currentActiveRestockData || Object.keys(currentActiveRestockData.items || {}).length === 0) {
        alert("No items in the current restock to share!");
        return;
    }

    // Get the current URL of your app
    const appUrl = window.location.href;

    let shareMessage = `Hey! Check out the current stock restock here: ${appUrl}\n\n`;
    shareMessage += `Restock started: ${currentActiveRestockData.dateFormatted} ${currentActiveRestockData.timeFormatted}\n\nItems:\n`;

    const items = currentActiveRestockData.items || {};
    Object.keys(items).forEach(itemId => {
        const item = items[itemId];
        shareMessage += `- ${item.name}: ${item.amount} (Status: ${item.checked ? 'Available' : 'Needed'})\n`;
    });

    const whatsappUrl = `whatsapp://send?text=${encodeURIComponent(shareMessage)}`;

    // Attempt to open WhatsApp
    window.open(whatsappUrl, '_blank'); // _blank allows it to open in a new tab/window if on desktop
}

// === 8. Event Listeners ===

// Centralized action button listener setup
function setupActionButtonListener() {
    // --- IMPORTANT: Always remove both potential listeners first for a clean state ---
    actionButton.removeEventListener('click', handleStartNewRestock);
    actionButton.removeEventListener('click', handleResetCurrentRestock);

    if (currentActiveRestockData) {
        // If there's an active restock, the button becomes "Reset"
        actionButton.addEventListener('click', handleResetCurrentRestock); // Attach reset listener
        actionButton.classList.replace('btn-success', 'btn-danger'); // Change color to red
        actionButton.innerHTML = '<i class="bi bi-x-circle"></i>'; // Set icon to 'X' (reset)
    } else {
        // If no active restock, the button is "New Restock"
        actionButton.addEventListener('click', handleStartNewRestock); // Attach start new restock listener
        actionButton.classList.replace('btn-danger', 'btn-success'); // Change color to green
        actionButton.innerHTML = '<i class="bi bi-plus-lg"></i>'; // Set icon to '+'
    }
}



// Other button listeners
itemsButton.addEventListener('click', () => {
    renderItemsModal();
    itemsModal.show();
});
addSelectedItemsBtn.addEventListener('click', addItemsToCurrentRestock);
addNewItemAndOptionalSelect.addEventListener('click', addNewItemAndOptionalToRestock);
finishButton.addEventListener('click', finishCurrentRestock);
shareButton.addEventListener('click', shareCurrentRestock);



// === 9. Initial Setup ===

function initializeApp() {
    currentRestockRef.once('value', (currentSnap) => {
        if (currentSnap.exists() && currentSnap.val() !== null) {
            currentActiveRestockData = currentSnap.val();
            renderCurrentRestock(currentActiveRestockData);
        } else {
            // Case 2: No active 'currentRestock'. Now, check for the most recent historical restock.
            restockHistoryRef.once('value', (historySnap) => {
                console.log("DEBUG: InitialApp - Checking history.");
                console.log("DEBUG: historySnap exists:", historySnap.exists());
                console.log("DEBUG: Raw historySnap value:", historySnap.val()); // This will show the full object Firebase returns

                let allHistoricalRestocks = [];
                if (historySnap.exists()) {
                    // Iterate through each date node (e.g., "2025-08-09")
                    historySnap.forEach((dateSnap) => {
                        console.log("DEBUG: Found date node:", dateSnap.key);
                        // Iterate through each individual restock under that date
                        dateSnap.forEach((restockSnap) => {
                            console.log("DEBUG: Found restock ID:", restockSnap.key);
                            console.log("DEBUG: Restock data value:", restockSnap.val());
                            allHistoricalRestocks.push(restockSnap.val());
                        });
                    });
                }

                console.log("DEBUG: Total historical restocks collected:", allHistoricalRestocks.length);

                if (allHistoricalRestocks.length > 0) {
                    allHistoricalRestocks.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
                    const mostRecentHistory = allHistoricalRestocks[0];
                    currentActiveRestockData = null;
                    displayHistoricalOnInitialLoad(mostRecentHistory);
                } else {
                    currentActiveRestockData = null;
                    renderCurrentRestock(null); // Display "no restock in progress" message
                }
            }, (error) => {
                console.error("Error fetching most recent history on initial load:", error);
                currentActiveRestockData = null;
                renderCurrentRestock(null);
            });
        }

        attachCurrentRestockLiveListener();
        setupActionButtonListener();

    }, (error) => {
        console.error("Error fetching current restock on initial load:", error);
        currentActiveRestockData = null;
        renderCurrentRestock(null);
        attachCurrentRestockLiveListener();
        setupActionButtonListener();
    });
}

initializeApp(); // Call the initialization function when the script loads




// The `currentRestockRef.on('value')` listener (via `attachCurrentRestockLiveListener`)
// will now trigger `renderCurrentRestock` and `setupActionButtonListener` on initial data load,
// ensuring the UI is correctly initialized.

// This function will display a historical restock on initial page load
// It is specifically designed NOT to change the 'actionButton' in the header,
// as there is no 'current' restock to go 'back to'.
function displayHistoricalOnInitialLoad(historicalRestock) {
    restockItemsList.innerHTML = ''; // Clear existing content for the new display
    noRestockMessage.classList.add('d-none');
    noItemsMessage.classList.add('d-none');
    restockFooter.classList.add('d-none');

    currentRestockHeader.textContent = `History: ${historicalRestock.dateFormatted} ${historicalRestock.timeFormatted}`;

    const items = historicalRestock.items || {};
    if (Object.keys(items).length === 0) {
        noItemsMessage.classList.remove('d-none');
        noItemsMessage.textContent = 'No items recorded for this historical restock.';
    } else {
        noItemsMessage.classList.add('d-none');
        document.getElementById('noItemsMessage').innerHTML = 'No items in this restock. Press "Items" to add some!';
    }

    Object.keys(items).forEach(itemId => {
        const item = items[itemId];
        const listItem = document.createElement('div');
        listItem.classList.add('list-group-item', 'd-flex', 'justify-content-between', 'align-items-center');
        if (item.checked) {
            listItem.classList.add('item-list-item-checked');
        }
        listItem.innerHTML = `
            <div class="form-check form-check-inline me-3">
                <input class="form-check-input" type="checkbox" disabled ${item.checked ? 'checked' : ''}>
                <label class="form-check-label">${item.name}</label>
            </div>
            <span><span class="badge bg-secondary rounded-pill">${item.amount}</span></span>
        `;
        restockItemsList.appendChild(listItem);
    });
    currentViewMode = 'historical_initial'; // Set mode here
    // setupActionButtonListener will be called by initializeApp after this.
}

// New function to display the latest historical restock
function displayLatestHistory() {
    restockHistoryRef.once('value', (historySnap) => {
        let allHistoricalRestocks = [];
        if (historySnap.exists()) {
            historySnap.forEach((dateSnap) => {
                dateSnap.forEach((restockSnap) => {
                    allHistoricalRestocks.push(restockSnap.val());
                });
            });
        }

        if (allHistoricalRestocks.length > 0) {
            allHistoricalRestocks.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
            const mostRecentHistory = allHistoricalRestocks[0];
            currentActiveRestockData = null; // Ensure no active restock state
            displayHistoricalOnInitialLoad(mostRecentHistory); // This will set currentViewMode to 'historical_initial'
        } else {
            // This case should ideally not be reached if finishCurrentRestock just saved something,
            // but it's a good fallback for robustness (e.g., if history was manually deleted).
            currentActiveRestockData = null;
            renderCurrentRestock(null); // Display "no restock in progress" message
        }
        setupActionButtonListener(); // Ensure action button is updated after rendering history
    }, (error) => {
        console.error("Error displaying latest history:", error);
        currentActiveRestockData = null;
        renderCurrentRestock(null);
        setupActionButtonListener();
    });
}

