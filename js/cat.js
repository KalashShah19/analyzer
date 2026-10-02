// =============================================
//  Expense Categories Manager (cat.js)
//  Persisted via localStorage · Synced with Analyzer
// =============================================

const STORAGE_KEY = 'analyzer_expenses_data';

const categories = [
    "Food",
    "Football",
    "Shokh",
    "Entertainment",
    "Gadgets",
    "Fuel",
    "Bills",
    "Shopping",
    "Chocolates",
    "Travel",
    "Miscellaneous"
];

const categoryColors = {
    "Food":          "#FF6B6B",
    "Football":      "#4ECB71",
    "Shokh":         "#FF9FF3",
    "Entertainment": "#FECA57",
    "Gadgets":       "#54A0FF",
    "Fuel":          "#FF9F43",
    "Bills":         "#EE5A24",
    "Shopping":      "#A29BFE",
    "Chocolates":    "#C68642",
    "Travel":        "#00D2D3",
    "Miscellaneous": "#95A5A6"
};

const categoryKeywords = {
    "Football":      ["football", "turf", "futsal", "jersey", "shin guard", "boots", "studs", "goalkeeper", "soccer", "striker", "defender", "midfielder"],
    "Chocolates":    ["chocolate", "chocos", "kitkat", "dairy milk", "oreo", "biscuit", "cookies", "candy", "toffee", "gems", "snickers", "5star", "munch", "perk", "silk", "wafer", "brownie", "cadbury", "ferrero", "nutella"],
    "Fuel":          ["petrol", "diesel", "fuel", "cng", "filling station", "pump"],
    "Bills":         ["bill", "recharge", "electricity", "wifi", "internet", "rent", "emi", "insurance", "premium", "maintenance", "repair", "mummy", "papa", "society", "broadband", "dth", "airtel", "jio", "bsnl", "fees"],
    "Travel":        ["ticket", "train", "uber", "ola", "auto", "rickshaw", "metro", "flight", "cab", "travel", "trip", "hotel", "booking", "airbnb", "toll", "parking", "highway", "rapido", "irctc", "bus ticket", "bus pass"],
    "Gadgets":       ["phone", "mobile", "laptop", "earphones", "headphones", "charger", "cable", "adapter", "gadget", "electronic", "screen guard", "mouse", "keyboard", "speaker", "powerbank", "pendrive", "tablet", "smartwatch", "camera", "tripod", "airpods", "neckband", "tws"],
    "Entertainment": ["movie", "netflix", "subscription", "spotify", "youtube", "gaming", "cinema", "theatre", "concert", "amazon prime", "hotstar", "disney", "jio cinema", "prime video", "arcade", "game"],
    "Shokh":         ["perfume", "glove", "keychain", "shokh", "accessories", "sunglasses", "bracelet", "pendant", "locket", "belt", "wallet", "backpack", "deodorant", "deo", "body spray", "attar"],
    "Shopping":      ["clothes", "shirt", "tshirt", "t-shirt", "jeans", "shoes", "sneakers", "shopping", "dress", "kurta", "blazer", "jacket", "shorts", "hoodie", "sweater", "socks", "slippers", "sandals", "zara", "myntra", "flipkart", "ajio", "nykaa", "watch"],
    "Food":          ["pizza", "burger", "restaurant", "food", "lunch", "dinner", "breakfast", "snack", "biryani", "pav bhaji", "vada pav", "vadapav", "samosa", "tea", "coffee", "juice", "dosa", "idli", "thali", "meal", "maggi", "noodles", "sandwich", "ice cream", "milkshake", "cake", "bakery", "sweets", "pani puri", "bhel", "chaat", "momos", "shawarma", "fries", "pasta", "manchurian", "soup", "lassi", "puff", "dabeli", "poha", "misal", "dhokla", "kachori", "jalebi", "kulfi", "chai", "starbucks", "cafe", "zomato", "swiggy", "dominos", "mcdonalds", "kfc", "subway", "sev puri", "paneer", "chicken", "mutton", "fish", "egg", "rice", "dal", "roti", "paratha", "roll", "frankie", "chinese", "fried rice", "spring roll"],
    "Miscellaneous": []
};

// ---- App State ----
let expensesList = [];
let nextId = 1;
let selectedExpenseIds = new Set();

// =============================================
//  AUTO CATEGORIZATION
// =============================================

function detectCategory(text) {
    const lower = text.toLowerCase();
    for (const [cat, keywords] of Object.entries(categoryKeywords)) {
        if (cat === "Miscellaneous") continue;
        for (const kw of keywords) {
            if (lower.includes(kw)) {
                return cat;
            }
        }
    }
    return "Miscellaneous";
}

// =============================================
//  PARSING & SERIALIZATION
// =============================================

function parseRawLines(text) {
    const lines = text.split('\n');
    const withCatPattern = /^\s*(\d+(?:\.\d+)?)\s*-\s*([^,]+),\s*([^()]+)\s*\(\s*(\d{2})\/(\d{2})\/(\d{2})\s*\)\s*$/;
    const withoutCatPattern = /^\s*(\d+(?:\.\d+)?)\s*-\s*([^()]+)\s*\(\s*(\d{2})\/(\d{2})\/(\d{2})\s*\)\s*$/;
    const results = [];

    for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;

        let match = trimmed.match(withCatPattern);
        if (match) {
            results.push({
                id: nextId++,
                amount: parseFloat(match[1]),
                label: match[2].trim(),
                category: match[3].trim(),
                day: parseInt(match[4]),
                month: parseInt(match[5]),
                year: 2000 + parseInt(match[6]),
                dateStr: `${match[4]}/${match[5]}/${match[6]}`
            });
            continue;
        }

        match = trimmed.match(withoutCatPattern);
        if (match) {
            const label = match[2].trim();
            const autoCat = detectCategory(label);
            results.push({
                id: nextId++,
                amount: parseFloat(match[1]),
                label: label,
                category: autoCat,
                day: parseInt(match[3]),
                month: parseInt(match[4]),
                year: 2000 + parseInt(match[5]),
                dateStr: `${match[3]}/${match[4]}/${match[5]}`
            });
        }
    }

    return results;
}

function serializeExpenses(list) {
    return list.map(e => {
        const dd = String(e.day).padStart(2, '0');
        const mm = String(e.month).padStart(2, '0');
        const yy = String(e.year).slice(-2);
        return `${e.amount} - ${e.label}, ${e.category} (${dd}/${mm}/${yy})`;
    }).join('\n');
}

// =============================================
//  STORAGE
// =============================================

function saveToStorage() {
    try {
        const text = serializeExpenses(expensesList);
        localStorage.setItem(STORAGE_KEY, text);
        const syncEl = document.getElementById("statSyncStatus");
        if (syncEl) {
            syncEl.textContent = "Saved";
            syncEl.style.color = "#4ecb71";
        }
    } catch (e) {
        console.warn("localStorage error:", e);
    }
}

function loadFromStorage() {
    try {
        return localStorage.getItem(STORAGE_KEY) || "";
    } catch (e) {
        console.warn("localStorage read error:", e);
        return "";
    }
}

// =============================================
//  TABLE RENDERING & FILTERING
// =============================================

function renderTable() {
    const tbody = document.getElementById("catTableBody");
    const emptyState = document.getElementById("catEmptyState");
    const tableEl = document.getElementById("catTable");
    const countBadge = document.getElementById("catFilterBadge");

    if (expensesList.length === 0) {
        if (emptyState) emptyState.style.display = "block";
        if (tableEl) tableEl.style.display = "none";
        if (countBadge) countBadge.innerHTML = "Showing <strong>0</strong> expenses";
        updateSummaryCards([]);
        return;
    }

    if (emptyState) emptyState.style.display = "none";
    if (tableEl) tableEl.style.display = "table";

    const query = (document.getElementById("catSearchInput")?.value || "").trim().toLowerCase();
    const catFilter = document.getElementById("catFilterDropdown")?.value || "ALL";
    const sortVal = document.getElementById("catSortDropdown")?.value || "default";

    // Filter
    let displayed = expensesList.filter(item => {
        if (catFilter !== "ALL" && item.category !== catFilter) {
            return false;
        }
        if (query) {
            const target = `${item.label} ${item.category} ${item.amount} ${item.dateStr}`.toLowerCase();
            if (!target.includes(query)) return false;
        }
        return true;
    });

    // Sort
    if (sortVal === "date-desc") {
        displayed.sort((a, b) => new Date(b.year, b.month - 1, b.day) - new Date(a.year, a.month - 1, a.day));
    } else if (sortVal === "date-asc") {
        displayed.sort((a, b) => new Date(a.year, a.month - 1, a.day) - new Date(b.year, b.month - 1, b.day));
    } else if (sortVal === "amount-desc") {
        displayed.sort((a, b) => b.amount - a.amount);
    } else if (sortVal === "amount-asc") {
        displayed.sort((a, b) => a.amount - b.amount);
    } else if (sortVal === "label-asc") {
        displayed.sort((a, b) => a.label.localeCompare(b.label));
    }

    tbody.innerHTML = "";

    let totalShownAmount = 0;

    displayed.forEach((item, index) => {
        totalShownAmount += item.amount;
        const row = document.createElement("tr");

        // Search highlight
        let labelDisplay = item.label;
        if (query && item.label.toLowerCase().includes(query)) {
            const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const regex = new RegExp(`(${escaped})`, 'gi');
            labelDisplay = item.label.replace(regex, '<span class="search-highlight">$1</span>');
        }

        const catColor = categoryColors[item.category] || "#95A5A6";

        // Category dropdown options
        let optionsHtml = "";
        categories.forEach(cat => {
            const selected = cat === item.category ? "selected" : "";
            optionsHtml += `<option value="${cat}" ${selected}>${cat}</option>`;
        });

        const isChecked = selectedExpenseIds.has(item.id) ? "checked" : "";
        row.innerHTML = `
            <td style="text-align: center;"><input type="checkbox" class="row-checkbox" value="${item.id}" onchange="handleRowSelection(this)" ${isChecked}></td>
            <td style="color: var(--text-muted); font-size: 0.8rem;">${index + 1}</td>
            <td><span class="table-date-badge">${item.dateStr}</span></td>
            <td style="font-weight: 500;">${labelDisplay}</td>
            <td class="table-amount">₹${item.amount.toLocaleString()}</td>
            <td>
                <select class="cat-select" onchange="changeExpenseCategory(${item.id}, this.value)" style="border-left: 3px solid ${catColor};">
                    ${optionsHtml}
                </select>
            </td>
            <td style="text-align: center;">
                <button class="delete-btn" onclick="deleteExpense(${item.id})" title="Delete expense">🗑️</button>
            </td>
        `;

        tbody.appendChild(row);
    });

    if (countBadge) {
        countBadge.innerHTML = `Showing <strong>${displayed.length}</strong> of ${expensesList.length} (₹${totalShownAmount.toLocaleString()})`;
    }

    if (displayed.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="7" style="text-align: center; padding: 24px; color: var(--text-muted);">
                    No expenses match your search or filter.
                </td>
            </tr>
        `;
    }

    updateSummaryCards(expensesList);
}

function updateSummaryCards(list) {
    const totalCountEl = document.getElementById("statTotalCount");
    const totalAmountEl = document.getElementById("statTotalAmount");
    const catUsedEl = document.getElementById("statCategoriesUsed");

    const totalCount = list.length;
    const totalAmount = list.reduce((sum, item) => sum + item.amount, 0);

    const activeCategories = new Set(list.map(i => i.category));

    if (totalCountEl) totalCountEl.textContent = totalCount;
    if (totalAmountEl) totalAmountEl.textContent = `₹${totalAmount.toLocaleString()}`;
    if (catUsedEl) catUsedEl.textContent = `${activeCategories.size} / ${categories.length}`;
}

// =============================================
//  USER ACTIONS: CATEGORY CHANGE & DELETE
// =============================================

function changeExpenseCategory(id, newCategory) {
    const item = expensesList.find(e => e.id === id);
    if (!item) return;

    item.category = newCategory;
    saveToStorage();
    renderTable();
    showToast(`Updated "${item.label}" category to ${newCategory} and saved!`);
}

function deleteExpense(id) {
    const idx = expensesList.findIndex(e => e.id === id);
    if (idx === -1) return;

    const removed = expensesList.splice(idx, 1)[0];
    saveToStorage();
    renderTable();
    showToast(`🗑️ Removed "${removed.label}" & updated memory`);
}

// =============================================
//  SEARCH & FILTERS
// =============================================

function handleCatSearch() {
    const query = (document.getElementById("catSearchInput")?.value || "").trim();
    const clearBtn = document.getElementById("catSearchClear");
    if (clearBtn) clearBtn.style.display = query ? "block" : "none";
    renderTable();
}

function clearCatSearch() {
    const searchInput = document.getElementById("catSearchInput");
    if (searchInput) searchInput.value = "";
    const clearBtn = document.getElementById("catSearchClear");
    if (clearBtn) clearBtn.style.display = "none";
    renderTable();
}

function handleCatFilterChange() {
    renderTable();
}

function handleCatSortChange() {
    renderTable();
}

// =============================================
//  DRAWER & ADDING EXPENSES
// =============================================

function toggleAddDrawer() {
    const drawer = document.getElementById("addDrawer");
    if (!drawer) return;
    const isVisible = drawer.style.display === "block";
    drawer.style.display = isVisible ? "none" : "block";
    if (!isVisible) {
        document.getElementById("drawerTextarea")?.focus();
    }
}

function submitDrawerExpenses() {
    const textarea = document.getElementById("drawerTextarea");
    const rawText = textarea.value.trim();
    if (!rawText) {
        showToast("Please enter or paste some expense lines!");
        return;
    }

    const newItems = parseRawLines(rawText);
    if (newItems.length === 0) {
        showToast("No valid expense lines found. Check the format.");
        return;
    }

    expensesList.push(...newItems);
    saveToStorage();
    textarea.value = "";
    toggleAddDrawer();
    renderTable();
    showToast(`✅ Added ${newItems.length} expenses to memory!`);
}

// =============================================
//  SAMPLE DATA & CLEAR ALL
// =============================================

function loadSampleData() {
    const sample = `200 - pizza (21/02/25)
150 - petrol (22/02/25)
500 - turf (23/02/25)
400 - netflix (24/02/25)
300 - chocolates (25/02/25)
800 - grocery (26/02/25)
1200 - sneakers (27/02/25)
250 - biryani (28/02/25)
350 - movie ticket (01/03/25)
180 - perfume (02/03/25)
600 - football boots (03/03/25)
450 - uber (04/03/25)
100 - chai (05/03/25)
900 - electricity bill (06/03/25)
500 - turf (07/03/25)`;

    const items = parseRawLines(sample);
    expensesList = items;
    saveToStorage();
    renderTable();
    showToast(`📋 Loaded sample dataset (${items.length} items) into memory!`);
}

function confirmClearAll() {
    if (expensesList.length === 0) {
        showToast("Memory is already empty!");
        return;
    }

    if (confirm("Are you sure you want to clear all stored expenses? This cannot be undone.")) {
        expensesList = [];
        saveToStorage();
        renderTable();
        showToast("🗑️ All expenses cleared from memory");
    }
}

// =============================================
//  TOAST NOTIFICATIONS
// =============================================

let toastTimer = null;
function showToast(message) {
    const toast = document.getElementById("toast");
    if (!toast) return;

    toast.textContent = message;
    toast.classList.add("show");

    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
        toast.classList.remove("show");
    }, 2800);
}

// =============================================
//  BULK ACTIONS
// =============================================

function toggleSelectAll() {
    const isChecked = document.getElementById("selectAllCheckbox").checked;
    const checkboxes = document.querySelectorAll(".row-checkbox");
    
    checkboxes.forEach(cb => {
        cb.checked = isChecked;
        const id = parseInt(cb.value);
        if (isChecked) {
            selectedExpenseIds.add(id);
        } else {
            selectedExpenseIds.delete(id);
        }
    });
    updateBulkActionBar();
}

function handleRowSelection(checkbox) {
    const id = parseInt(checkbox.value);
    if (checkbox.checked) {
        selectedExpenseIds.add(id);
    } else {
        selectedExpenseIds.delete(id);
    }
    updateBulkActionBar();
    
    // Update select all checkbox state
    const allCheckboxes = document.querySelectorAll(".row-checkbox");
    if (allCheckboxes.length > 0) {
        const allChecked = Array.from(allCheckboxes).every(cb => cb.checked);
        document.getElementById("selectAllCheckbox").checked = allChecked;
    }
}

function updateBulkActionBar() {
    const bar = document.getElementById("bulkActionsBar");
    const countSpan = document.getElementById("selectedCount");
    if (!bar || !countSpan) return;
    
    if (selectedExpenseIds.size > 0) {
        bar.style.display = "flex";
        countSpan.textContent = selectedExpenseIds.size;
    } else {
        bar.style.display = "none";
    }
}

function deleteSelected() {
    if (selectedExpenseIds.size === 0) return;
    if (confirm(`Are you sure you want to delete ${selectedExpenseIds.size} selected expenses?`)) {
        expensesList = expensesList.filter(e => !selectedExpenseIds.has(e.id));
        selectedExpenseIds.clear();
        document.getElementById("selectAllCheckbox").checked = false;
        saveToStorage();
        renderTable();
        updateBulkActionBar();
        showToast(`🗑️ Deleted selected expenses!`);
    }
}

function applyBulkCategory() {
    if (selectedExpenseIds.size === 0) return;
    const select = document.getElementById("bulkCategorySelect");
    const newCat = select.value;
    if (!newCat) {
        showToast("Please select a category first.");
        return;
    }
    
    expensesList.forEach(e => {
        if (selectedExpenseIds.has(e.id)) {
            e.category = newCat;
        }
    });
    
    selectedExpenseIds.clear();
    document.getElementById("selectAllCheckbox").checked = false;
    select.value = "";
    saveToStorage();
    renderTable();
    updateBulkActionBar();
    showToast(`✅ Updated category for selected expenses to ${newCat}!`);
}

// =============================================
//  INIT
// =============================================

document.addEventListener("DOMContentLoaded", () => {
    // Populate category dropdown
    const filterSelect = document.getElementById("catFilterDropdown");
    const bulkSelect = document.getElementById("bulkCategorySelect");
    
    if (filterSelect) {
        filterSelect.innerHTML = '<option value="ALL">All Categories</option>';
    }
    
    categories.forEach(cat => {
        if (filterSelect) {
            const opt = document.createElement("option");
            opt.value = cat;
            opt.textContent = cat;
            filterSelect.appendChild(opt);
        }
        if (bulkSelect) {
            const opt = document.createElement("option");
            opt.value = cat;
            opt.textContent = cat;
            bulkSelect.appendChild(opt);
        }
    });

    // Load from localStorage
    const saved = loadFromStorage();
    if (saved.trim()) {
        expensesList = parseRawLines(saved);
        renderTable();
        showToast(`📦 Restored ${expensesList.length} expenses from memory`);
    } else {
        renderTable();
    }
});
