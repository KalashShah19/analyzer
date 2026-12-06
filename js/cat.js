// =============================================
//  Expense Categories Manager (cat.js)
//  Persisted via localStorage · Synced with Analyzer
// =============================================

const FS = window.FinanceStore;
const categories = FS.CATEGORIES;
const categoryColors = FS.CATEGORY_COLORS;

// ---- App State ----
let expensesList = [];
let nextId = 1;
let selectedExpenseIds = new Set();
let catColSortKey = null;
let catColSortDir = 'desc';

// =============================================
//  PARSING & SERIALIZATION
// =============================================

function parseRawLines(text) {
    const parsed = FS.parseExpenses(text, { fallbackUncategorized: true });
    return parsed.map(item => ({
        ...item,
        id: nextId++
    }));
}

function saveToStorage() {
    const text = FS.serializeExpenses(expensesList);
    if (FS.saveExpensesText(text)) {
        const syncEl = document.getElementById("statSyncStatus");
        if (syncEl) {
            syncEl.textContent = "Saved";
            syncEl.style.color = "#4ecb71";
        }
    }
}

function showToast(message) {
    FS.showToast(message);
}

// =============================================
//  SUBCATEGORIES MANAGER UI
// =============================================

function toggleSubcatDrawer() {
    const drawer = document.getElementById("subcatDrawer");
    if (!drawer) return;
    const isVisible = drawer.style.display === "block";
    drawer.style.display = isVisible ? "none" : "block";
    if (!isVisible) {
        renderSubcategoryGroups();
        document.getElementById("newSubcatName")?.focus();
    }
}

function renderSubcategoryGroups() {
    const container = document.getElementById("subcatGroupsList");
    if (!container) return;

    const map = FS.getSubcategoriesMap();
    let html = "";

    categories.forEach(cat => {
        const subs = map[cat] || [];
        if (subs.length === 0) return;

        const color = FS.getCategoryColor(cat);
        const defaults = FS.DEFAULT_SUBCATEGORIES[cat] || [];

        const pills = subs.map(sub => {
            const isDefault = defaults.some(d => d.toLowerCase() === sub.toLowerCase());
            const safeCat = FS.escapeHtml(cat).replace(/'/g, "\\'");
            const safeSub = FS.escapeHtml(sub).replace(/'/g, "\\'");
            const delBtn = isDefault
                ? ""
                : `<button class="subcat-pill-del" title="Remove subcategory" onclick="handleRemoveSubcategory('${safeCat}', '${safeSub}')">✕</button>`;
            return `<span class="subcat-pill">${FS.escapeHtml(sub)}${delBtn}</span>`;
        }).join("");

        html += `
            <div class="subcat-group-card">
                <div class="subcat-group-title" style="color: ${color};">
                    <span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${color};"></span>
                    ${FS.escapeHtml(cat)}
                </div>
                <div class="subcat-pills">${pills}</div>
            </div>
        `;
    });

    container.innerHTML = html || `<p style="color:var(--text-muted);font-size:0.85rem;">No subcategories configured yet.</p>`;
}

function handleAddSubcategory() {
    const catSelect = document.getElementById("newSubcatCategory");
    const nameInput = document.getElementById("newSubcatName");
    if (!catSelect || !nameInput) return;

    const cat = catSelect.value;
    const name = nameInput.value.trim();
    const res = FS.addSubcategory(cat, name);

    if (!res.ok) {
        showToast(res.error || "Could not add subcategory.");
        return;
    }

    nameInput.value = "";
    renderSubcategoryGroups();
    populateSubcategoryFilterOptions();
    updateBulkSubcategoryOptions();
    renderTable();
    showToast(`✅ Added subcategory "${res.name}" under ${cat}!`);
}

function handleRemoveSubcategory(cat, sub) {
    if (FS.removeSubcategory(cat, sub)) {
        renderSubcategoryGroups();
        populateSubcategoryFilterOptions();
        updateBulkSubcategoryOptions();
        renderTable();
        showToast(`🗑️ Removed subcategory "${sub}" from ${cat}`);
    }
}

function populateSubcategoryFilterOptions() {
    const subFilter = document.getElementById("subcatFilterDropdown");
    const catFilter = document.getElementById("catFilterDropdown")?.value || "ALL";
    if (!subFilter) return;

    const prev = subFilter.value || "ALL";
    subFilter.innerHTML = '<option value="ALL">All Subcategories</option><option value="__NONE__">No Subcategory</option>';

    const map = FS.getSubcategoriesMap();
    const seen = new Set();

    const catsToShow = catFilter === "ALL" ? categories : [catFilter];
    catsToShow.forEach(cat => {
        (map[cat] || []).forEach(sub => {
            const key = catFilter === "ALL" ? `${cat} > ${sub}` : sub;
            if (!seen.has(key)) {
                seen.add(key);
                const opt = document.createElement("option");
                opt.value = sub;
                opt.textContent = catFilter === "ALL" ? `${cat} → ${sub}` : sub;
                subFilter.appendChild(opt);
            }
        });
    });

    // Restore previous selection if still valid
    if (Array.from(subFilter.options).some(o => o.value === prev)) {
        subFilter.value = prev;
    } else {
        subFilter.value = "ALL";
    }
}

function updateBulkSubcategoryOptions() {
    const bulkCat = document.getElementById("bulkCategorySelect")?.value || "";
    const bulkSub = document.getElementById("bulkSubcategorySelect");
    if (!bulkSub) return;

    bulkSub.innerHTML = '<option value="">No Subcategory</option>';
    if (!bulkCat) return;

    const subs = FS.getSubcategories(bulkCat);
    subs.forEach(sub => {
        const opt = document.createElement("option");
        opt.value = sub;
        opt.textContent = sub;
        bulkSub.appendChild(opt);
    });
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
    const subFilter = document.getElementById("subcatFilterDropdown")?.value || "ALL";
    const sortVal = document.getElementById("catSortDropdown")?.value || "default";

    // Filter
    let displayed = expensesList.filter(item => {
        if (catFilter !== "ALL" && item.category !== catFilter) {
            return false;
        }
        if (subFilter === "__NONE__" && item.subcategory) {
            return false;
        } else if (subFilter !== "ALL" && subFilter !== "__NONE__" && item.subcategory !== subFilter) {
            return false;
        }
        if (query) {
            const target = `${item.label} ${item.category} ${item.subcategory || ""} ${item.amount} ${item.dateStr}`.toLowerCase();
            if (!target.includes(query)) return false;
        }
        return true;
    });

    // Sort
    if (catColSortKey) {
        const mul = catColSortDir === "asc" ? 1 : -1;
        if (catColSortKey === "date") {
            displayed.sort((a, b) => (FS.getExpenseDateNum(a) - FS.getExpenseDateNum(b)) * mul);
        } else if (catColSortKey === "amount") {
            displayed.sort((a, b) => (a.amount - b.amount) * mul);
        } else if (catColSortKey === "label") {
            displayed.sort((a, b) => a.label.localeCompare(b.label) * mul);
        } else if (catColSortKey === "category") {
            displayed.sort((a, b) => a.category.localeCompare(b.category) * mul);
        } else if (catColSortKey === "subcategory") {
            displayed.sort((a, b) => (a.subcategory || "").localeCompare(b.subcategory || "") * mul);
        }
    } else if (sortVal === "date-desc") {
        displayed.sort((a, b) => FS.getExpenseDateNum(b) - FS.getExpenseDateNum(a));
    } else if (sortVal === "date-asc") {
        displayed.sort((a, b) => FS.getExpenseDateNum(a) - FS.getExpenseDateNum(b));
    } else if (sortVal === "amount-desc") {
        displayed.sort((a, b) => b.amount - a.amount);
    } else if (sortVal === "amount-asc") {
        displayed.sort((a, b) => a.amount - b.amount);
    } else if (sortVal === "label-asc") {
        displayed.sort((a, b) => a.label.localeCompare(b.label));
    }

    updateCatSortHeaderUI();

    tbody.innerHTML = "";

    let totalShownAmount = 0;

    displayed.forEach((item, index) => {
        totalShownAmount += item.amount;
        const row = document.createElement("tr");

        // Search highlight
        let labelDisplay = FS.escapeHtml(item.label);
        if (query && item.label.toLowerCase().includes(query)) {
            const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const regex = new RegExp(`(${escaped})`, 'gi');
            labelDisplay = labelDisplay.replace(regex, '<span class="search-highlight">$1</span>');
        }

        const catColor = FS.getCategoryColor(item.category);

        // Category dropdown options
        let catOptionsHtml = !categories.includes(item.category) ? `<option value="${FS.escapeHtml(item.category)}" disabled selected>${FS.escapeHtml(item.category)}</option>` : "";
        categories.forEach(cat => {
            const selected = cat === item.category ? "selected" : "";
            catOptionsHtml += `<option value="${FS.escapeHtml(cat)}" ${selected}>${FS.escapeHtml(cat)}</option>`;
        });

        // Subcategory dropdown options for this item's category
        const subs = FS.getSubcategories(item.category);
        let subOptionsHtml = `<option value="" ${!item.subcategory ? "selected" : ""}>— None —</option>`;
        subs.forEach(sub => {
            const selected = sub === item.subcategory ? "selected" : "";
            subOptionsHtml += `<option value="${FS.escapeHtml(sub)}" ${selected}>${FS.escapeHtml(sub)}</option>`;
        });
        subOptionsHtml += `<option value="__ADD_NEW__">➕ Add New...</option>`;

        const isChecked = selectedExpenseIds.has(item.id) ? "checked" : "";
        row.innerHTML = `
            <td style="text-align: center;"><input type="checkbox" class="row-checkbox" value="${item.id}" onchange="handleRowSelection(this)" ${isChecked}></td>
            <td style="color: var(--text-muted); font-size: 0.8rem;">${index + 1}</td>
            <td><span class="table-date-badge">${FS.escapeHtml(item.dateStr)}</span></td>
            <td style="font-weight: 500;">${labelDisplay}</td>
            <td class="table-amount">₹${item.amount.toLocaleString()}</td>
            <td>
                <select class="cat-select" onchange="changeExpenseCategory(${item.id}, this.value)" style="border-left: 3px solid ${catColor};">
                    ${catOptionsHtml}
                </select>
            </td>
            <td>
                <select class="subcat-select" onchange="changeExpenseSubcategory(${item.id}, this.value)">
                    ${subOptionsHtml}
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
                <td colspan="8" style="text-align: center; padding: 24px; color: var(--text-muted);">
                    No expenses match your search or filter.
                </td>
            </tr>
        `;
    }

    const tfoot = document.getElementById("catTableFoot");
    if (tfoot) {
        if (displayed.length > 0) {
            const isFiltered = Boolean(query) || catFilter !== "ALL" || subFilter !== "ALL";
            const totalLabel = isFiltered ? "Total (Filtered)" : "Total";
            tfoot.innerHTML = `
                <tr class="table-total-row">
                    <td></td>
                    <td></td>
                    <td colspan="2"><strong>${totalLabel} (${displayed.length} expense${displayed.length === 1 ? "" : "s"})</strong></td>
                    <td class="table-amount"><strong>₹${totalShownAmount.toLocaleString()}</strong></td>
                    <td colspan="3"></td>
                </tr>
            `;
        } else {
            tfoot.innerHTML = "";
        }
    }

    updateSummaryCards(expensesList);
}

function toggleCatColSort(col) {
    if (catColSortKey === col) {
        catColSortDir = catColSortDir === "asc" ? "desc" : "asc";
    } else {
        catColSortKey = col;
        catColSortDir = col === "date" || col === "amount" ? "desc" : "asc";
    }
    const sortDrop = document.getElementById("catSortDropdown");
    if (sortDrop) sortDrop.value = "default";
    renderTable();
}

function updateCatSortHeaderUI() {
    document.querySelectorAll("#catTable thead th[data-sort-col]").forEach(th => {
        const col = th.dataset.sortCol;
        const ind = th.querySelector(".sort-indicator");
        if (catColSortKey === col) {
            th.classList.add("st-sorted");
            if (ind) ind.textContent = catColSortDir === "asc" ? "▲" : "▼";
        } else {
            th.classList.remove("st-sorted");
            if (ind) ind.textContent = "⇅";
        }
    });
}

function updateSummaryCards(list) {
    const totalCountEl = document.getElementById("statTotalCount");
    const totalAmountEl = document.getElementById("statTotalAmount");
    const catUsedEl = document.getElementById("statCategoriesUsed");

    const totalCount = list.length;
    const totalAmount = list.reduce((sum, item) => sum + item.amount, 0);
    const activeCategories = new Set(list.map(i => i.category).filter(c => categories.includes(c)));

    if (totalCountEl) totalCountEl.textContent = totalCount;
    if (totalAmountEl) totalAmountEl.textContent = `₹${totalAmount.toLocaleString()}`;
    if (catUsedEl) catUsedEl.textContent = `${activeCategories.size} / ${categories.length}`;
}

// =============================================
//  USER ACTIONS: CATEGORY, SUBCATEGORY & DELETE
// =============================================

function changeExpenseCategory(id, newCategory) {
    const item = expensesList.find(e => e.id === id);
    if (!item) return;

    item.category = newCategory;
    // Reset or auto-detect subcategory for new category
    const validSubs = FS.getSubcategories(newCategory);
    if (!validSubs.includes(item.subcategory)) {
        item.subcategory = FS.detectSubcategory(item.label, newCategory);
    }

    saveToStorage();
    renderTable();
    const subMsg = item.subcategory ? ` > ${item.subcategory}` : "";
    showToast(`Updated "${item.label}" to ${newCategory}${subMsg} and saved!`);
}

function changeExpenseSubcategory(id, newSub) {
    const item = expensesList.find(e => e.id === id);
    if (!item) return;

    if (newSub === "__ADD_NEW__") {
        const entered = prompt(`Enter new subcategory name for "${item.category}":`);
        if (!entered || !entered.trim()) {
            renderTable();
            return;
        }
        const res = FS.addSubcategory(item.category, entered.trim());
        if (!res.ok && !res.exists) {
            showToast(res.error || "Invalid subcategory name.");
            renderTable();
            return;
        }
        item.subcategory = res.name;
        renderSubcategoryGroups();
        populateSubcategoryFilterOptions();
        updateBulkSubcategoryOptions();
    } else {
        item.subcategory = newSub;
    }

    saveToStorage();
    renderTable();
    showToast(item.subcategory
        ? `Updated "${item.label}" subcategory to ${item.subcategory}!`
        : `Cleared subcategory for "${item.label}"`);
}

function deleteExpense(id) {
    const idx = expensesList.findIndex(e => e.id === id);
    if (idx === -1) return;

    const removed = expensesList.splice(idx, 1)[0];
    selectedExpenseIds.delete(id);
    updateBulkActionBar();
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
    populateSubcategoryFilterOptions();
    renderTable();
}

function handleSubcatFilterChange() {
    renderTable();
}

function handleCatSortChange() {
    catColSortKey = null;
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
    populateSubcategoryFilterOptions();
    renderSubcategoryGroups();
    renderTable();
    showToast(`✅ Added ${newItems.length} expenses to memory!`);
}

// =============================================
//  SAMPLE DATA & CLEAR ALL
// =============================================

function loadSampleData() {
    const sample = `200 - pizza (21/02/25)
150 - petrol (22/02/25)
500 - football turf (23/02/25)
335 - football jersey (24/02/25)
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
500 - football turf (07/03/25)`;

    const items = parseRawLines(sample);
    expensesList = items;
    selectedExpenseIds.clear();
    updateBulkActionBar();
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
        selectedExpenseIds.clear();
        updateBulkActionBar();
        saveToStorage();
        renderTable();
        showToast("🗑️ All expenses cleared from memory");
    }
}

// =============================================
//  BULK ACTIONS
// =============================================

function toggleSelectAll() {
    const isChecked = document.getElementById("selectAllCheckbox").checked;
    const checkboxes = document.querySelectorAll(".row-checkbox");

    checkboxes.forEach(cb => {
        cb.checked = isChecked;
        const id = parseInt(cb.value, 10);
        if (isChecked) {
            selectedExpenseIds.add(id);
        } else {
            selectedExpenseIds.delete(id);
        }
    });
    updateBulkActionBar();
}

function handleRowSelection(checkbox) {
    const id = parseInt(checkbox.value, 10);
    if (checkbox.checked) {
        selectedExpenseIds.add(id);
    } else {
        selectedExpenseIds.delete(id);
    }
    updateBulkActionBar();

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
    const subSelect = document.getElementById("bulkSubcategorySelect");
    const newCat = select.value;
    const newSub = subSelect ? subSelect.value : "";

    if (!newCat) {
        showToast("Please select a category first.");
        return;
    }

    expensesList.forEach(e => {
        if (selectedExpenseIds.has(e.id)) {
            e.category = newCat;
            e.subcategory = newSub;
        }
    });

    selectedExpenseIds.clear();
    document.getElementById("selectAllCheckbox").checked = false;
    select.value = "";
    if (subSelect) subSelect.innerHTML = '<option value="">No Subcategory</option>';
    saveToStorage();
    renderTable();
    updateBulkActionBar();
    const label = newSub ? `${newCat} > ${newSub}` : newCat;
    showToast(`✅ Updated selected expenses to ${label}!`);
}

// =============================================
//  INIT
// =============================================

document.addEventListener("DOMContentLoaded", async () => {
    const filterSelect = document.getElementById("catFilterDropdown");
    const bulkSelect = document.getElementById("bulkCategorySelect");
    const newSubcatCatSelect = document.getElementById("newSubcatCategory");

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
        if (newSubcatCatSelect) {
            const opt = document.createElement("option");
            opt.value = cat;
            opt.textContent = cat;
            if (cat === "Football") opt.selected = true;
            newSubcatCatSelect.appendChild(opt);
        }
    });

    populateSubcategoryFilterOptions();
    renderSubcategoryGroups();

    const saved = await FS.loadExpensesTextAsync();
    if (saved.trim()) {
        expensesList = parseRawLines(saved);
        renderTable();
        showToast(`📦 Restored ${expensesList.length} expenses from memory`);
    } else {
        renderTable();
    }
});
