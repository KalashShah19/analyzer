// =============================================
//  Budget Goals & Tracking (budget.js)
//  Supports Overall, Category, and Subcategory budgets
// =============================================

const FS = window.FinanceStore;
const categories = FS.CATEGORIES;
const categoryColors = FS.CATEGORY_COLORS;

let allExpenses = [];
let budgets = {
    overallLimit: 17000,
    categories: {},
    subcategories: {}
};
let selectedBudgetKey = null; // e.g., "Football", "Football > Turf", "Overall", "Others / Extras"

// =============================================
//  PARSING
// =============================================

function parseRawLines(text) {
    return FS.parseExpenses(text, { fallbackUncategorized: true });
}

// =============================================
//  INIT
// =============================================

document.addEventListener('DOMContentLoaded', async () => {
    const expText = await FS.loadExpensesTextAsync();
    allExpenses = parseRawLines(expText);

    budgets = FS.getBudgets();
    document.getElementById("overallLimit").value = budgets.overallLimit;

    // Populate quick-add subcategory category dropdown
    const addSubCatSelect = document.getElementById("budgetNewSubcatCategory");
    if (addSubCatSelect) {
        addSubCatSelect.innerHTML = "";
        categories.forEach(cat => {
            const opt = document.createElement("option");
            opt.value = cat;
            opt.textContent = cat;
            if (cat === "Football") opt.selected = true;
            addSubCatSelect.appendChild(opt);
        });
    }

    // Support URL deep-linking from soft alerts (?month=YYYY-MM&category=Football or Football > Turf)
    const params = new URLSearchParams(window.location.search);
    const paramMonth = params.get("month");
    const paramCategory = params.get("category");

    if (paramMonth && /^\d{4}-\d{2}$/.test(paramMonth)) {
        document.getElementById("monthSelect").value = paramMonth;
    } else {
        const now = new Date();
        const mm = String(now.getMonth() + 1).padStart(2, '0');
        const yyyy = now.getFullYear();
        document.getElementById("monthSelect").value = `${yyyy}-${mm}`;
    }

    renderBudgetInputs();

    if (paramCategory) {
        selectedBudgetKey = paramCategory;
    }

    renderBudgets();

    if (selectedBudgetKey) {
        openBudgetDrilldown(selectedBudgetKey, false);
    }
});

// =============================================
//  BUDGET CONFIG UI (CATEGORIES + SUBCATEGORIES)
// =============================================

function renderBudgetInputs() {
    const container = document.getElementById("categoryBudgetInputs");
    container.innerHTML = "";

    const subMap = FS.getSubcategoriesMap();

    categories.forEach(cat => {
        const val = budgets.categories[cat] || "";
        const div = document.createElement("div");
        div.className = "budget-row";
        const color = FS.getCategoryColor(cat);
        div.innerHTML = `
            <span style="font-size: 14px; font-weight: 600; display:flex; align-items:center; gap:7px;">
                <span style="display:inline-block; width:8px; height:8px; border-radius:50%; background:${color};"></span>
                ${FS.escapeHtml(cat)}
            </span>
            <input type="number" class="cat-budget-input" data-cat="${FS.escapeHtml(cat)}" placeholder="₹0" value="${val}" oninput="validateBudgets()">
        `;
        container.appendChild(div);

        // Render subcategory inputs under this category
        const subs = subMap[cat] || [];
        subs.forEach(sub => {
            const subKey = FS.makeSubcategoryBudgetKey(cat, sub);
            const subVal = (budgets.subcategories && budgets.subcategories[subKey]) || "";
            const subDiv = document.createElement("div");
            subDiv.className = "budget-subcat-row";
            subDiv.innerHTML = `
                <span style="font-size: 13px; color: var(--text-secondary);">↳ <span class="subcat-badge" style="margin-left: 2px;">${FS.escapeHtml(sub)}</span></span>
                <input type="number" class="subcat-budget-input" data-cat="${FS.escapeHtml(cat)}" data-sub="${FS.escapeHtml(sub)}" data-subkey="${FS.escapeHtml(subKey)}" placeholder="₹0" value="${subVal}" oninput="validateBudgets()">
            `;
            container.appendChild(subDiv);
        });
    });

    validateBudgets();
}

function handleBudgetAddSubcategory() {
    const catSelect = document.getElementById("budgetNewSubcatCategory");
    const nameInput = document.getElementById("budgetNewSubcatName");
    if (!catSelect || !nameInput) return;

    const cat = catSelect.value;
    const name = nameInput.value.trim();
    const res = FS.addSubcategory(cat, name);

    if (!res.ok) {
        showToast(res.error || "Could not add subcategory.");
        return;
    }

    // Preserve currently typed values before re-rendering inputs
    const draft = readDraftBudgetInputs();
    budgets.overallLimit = draft.overallLimit;
    budgets.categories = draft.categories;
    budgets.subcategories = draft.subcategories;

    nameInput.value = "";
    renderBudgetInputs();
    showToast(`✅ Added subcategory "${res.name}" under ${cat} — you can now set its budget!`);
}

function readDraftBudgetInputs() {
    const overallLimit = parseFloat(document.getElementById("overallLimit").value) || 0;
    const newCats = {};
    const newSubs = {};

    document.querySelectorAll(".cat-budget-input").forEach(input => {
        const val = parseFloat(input.value);
        if (val > 0) {
            newCats[input.dataset.cat] = val;
        }
    });

    document.querySelectorAll(".subcat-budget-input").forEach(input => {
        const val = parseFloat(input.value);
        if (val > 0) {
            newSubs[input.dataset.subkey] = val;
        }
    });

    return { overallLimit, categories: newCats, subcategories: newSubs };
}

function validateBudgets() {
    const draft = readDraftBudgetInputs();
    const overall = draft.overallLimit;

    // Check if any subcategory sum exceeds its budgeted parent category
    const parentSubSums = {};
    for (const [subKey, val] of Object.entries(draft.subcategories)) {
        const parsed = FS.parseSubcategoryBudgetKey(subKey);
        if (!parsed) continue;
        parentSubSums[parsed.category] = (parentSubSums[parsed.category] || 0) + val;
    }

    const parentViolations = [];
    for (const [cat, subSum] of Object.entries(parentSubSums)) {
        const parentLimit = draft.categories[cat] || 0;
        if (parentLimit > 0 && subSum > parentLimit) {
            parentViolations.push(`${cat} (subcategories ₹${subSum.toLocaleString()} > ₹${parentLimit.toLocaleString()})`);
        }
    }

    const totalAllocated = FS.computeTotalAllocatedBudget(draft);

    const totalEl = document.getElementById("totalSetBudget");
    totalEl.textContent = `₹${totalAllocated.toLocaleString()}`;

    const unallocated = overall - totalAllocated;
    const unallocEl = document.getElementById("remainingUnallocated");
    if (unallocEl) {
        unallocEl.textContent = unallocated >= 0
            ? `₹${unallocated.toLocaleString()}`
            : `-₹${Math.abs(unallocated).toLocaleString()}`;
        unallocEl.style.color = unallocated < 0 ? "var(--red)" : (unallocated === 0 ? "var(--yellow)" : "var(--green)");
    }

    const warning = document.getElementById("budgetWarning");
    if (totalAllocated > overall) {
        totalEl.style.color = "var(--red)";
        warning.style.display = "block";
    } else {
        totalEl.style.color = "var(--green)";
        warning.style.display = "none";
    }

    const subWarning = document.getElementById("subcatBudgetWarning");
    if (subWarning) {
        if (parentViolations.length > 0) {
            subWarning.textContent = `⚠️ Subcategory budgets exceed parent limit: ${parentViolations.join(", ")}`;
            subWarning.style.display = "block";
        } else {
            subWarning.style.display = "none";
        }
    }

    return {
        valid: totalAllocated <= overall && parentViolations.length === 0,
        parentViolations,
        totalAllocated,
        draft
    };
}

function saveBudgets() {
    const check = validateBudgets();

    if (check.parentViolations.length > 0) {
        showToast("Cannot save: Subcategory budgets exceed their parent category limit!");
        return;
    }

    if (check.totalAllocated > check.draft.overallLimit) {
        showToast("Cannot save: Total budgets exceed overall limit!");
        return;
    }

    budgets.overallLimit = check.draft.overallLimit;
    budgets.categories = check.draft.categories;
    budgets.subcategories = check.draft.subcategories;
    FS.saveBudgetsData(budgets);

    showToast("Budgets saved successfully!");
    renderBudgets();
}

// =============================================
//  BUDGET PROGRESS BARS (CLICKABLE)
// =============================================

function getSelectedMonthExpenses() {
    const monthVal = document.getElementById("monthSelect").value;
    if (!monthVal) return { monthVal: "", year: 0, month: 0, expenses: [] };
    const [yyyy, mm] = monthVal.split('-');
    const year = parseInt(yyyy, 10);
    const month = parseInt(mm, 10);
    const expenses = allExpenses.filter(e => e.month === month && e.year === year);
    return { monthVal, year, month, expenses };
}

function renderBudgets() {
    const { monthVal, year, month, expenses: monthlyExp } = getSelectedMonthExpenses();
    if (!monthVal) return;

    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    document.getElementById("currentMonthLabel").textContent = `${monthNames[month - 1]} ${year}`;

    const catLimits = budgets.categories || {};
    const subLimits = budgets.subcategories || {};

    const catSpent = {};
    const subSpent = {};
    let totalSpent = 0;
    let othersSpent = 0;

    monthlyExp.forEach(e => {
        catSpent[e.category] = (catSpent[e.category] || 0) + e.amount;
        totalSpent += e.amount;

        const subKey = e.subcategory ? FS.makeSubcategoryBudgetKey(e.category, e.subcategory) : null;
        if (subKey) {
            subSpent[subKey] = (subSpent[subKey] || 0) + e.amount;
        }

        const coveredByCat = catLimits[e.category] > 0;
        const coveredBySub = subKey && subLimits[subKey] > 0;
        if (!coveredByCat && !coveredBySub) {
            othersSpent += e.amount;
        }
    });

    const container = document.getElementById("budgetProgressContainer");
    container.innerHTML = "";

    // 1. Render Overall
    container.appendChild(createProgressHTML("Overall (Max Limit)", "Overall", totalSpent, budgets.overallLimit, "var(--accent-1)", false));

    // Group budgeted subcategories by parent category
    const subsByParent = {};
    Object.keys(subLimits).forEach(subKey => {
        if (!(subLimits[subKey] > 0)) return;
        const parsed = FS.parseSubcategoryBudgetKey(subKey);
        if (!parsed) return;
        if (!subsByParent[parsed.category]) subsByParent[parsed.category] = [];
        subsByParent[parsed.category].push({ subKey, sub: parsed.subcategory, limit: subLimits[subKey] });
    });

    // 2. Render budgeted parent categories (+ their nested budgeted subcategories)
    const sortedCats = Object.keys(catLimits)
        .filter(c => catLimits[c] > 0)
        .sort((a, b) => catLimits[b] - catLimits[a]);

    const renderedSubKeys = new Set();

    sortedCats.forEach(cat => {
        const limit = catLimits[cat];
        const spent = catSpent[cat] || 0;
        const color = categoryColors[cat] || "#fff";
        container.appendChild(createProgressHTML(cat, cat, spent, limit, color, false));

        // Nested budgeted subcategories under this parent
        const childSubs = (subsByParent[cat] || []).sort((a, b) => b.limit - a.limit);
        childSubs.forEach(({ subKey, sub, limit: sLimit }) => {
            renderedSubKeys.add(subKey);
            const sSpent = subSpent[subKey] || 0;
            container.appendChild(createProgressHTML(`${cat} › ${sub}`, subKey, sSpent, sLimit, color, true));
        });
    });

    // 3. Render standalone budgeted subcategories (whose parent category is NOT budgeted)
    const standaloneSubs = Object.keys(subLimits)
        .filter(k => subLimits[k] > 0 && !renderedSubKeys.has(k))
        .sort((a, b) => subLimits[b] - subLimits[a]);

    standaloneSubs.forEach(subKey => {
        const parsed = FS.parseSubcategoryBudgetKey(subKey);
        if (!parsed) return;
        const color = categoryColors[parsed.category] || "#667eea";
        const sLimit = subLimits[subKey];
        const sSpent = subSpent[subKey] || 0;
        container.appendChild(createProgressHTML(`${parsed.category} › ${parsed.subcategory}`, subKey, sSpent, sLimit, color, false, true));
    });

    // 4. Render Others / Extras
    const totalAllocated = FS.computeTotalAllocatedBudget(budgets);
    const othersLimit = Math.max(budgets.overallLimit - totalAllocated, 0);
    container.appendChild(createProgressHTML("Others / Extras", "Others / Extras", othersSpent, othersLimit, categoryColors["Others"], false));

    // Refresh drill-down table if one is currently open
    if (selectedBudgetKey) {
        openBudgetDrilldown(selectedBudgetKey, false);
    }
}

function createProgressHTML(displayLabel, budgetKey, spent, limit, baseColor, isNestedSubcat = false, isStandaloneSubcat = false) {
    const div = document.createElement("div");
    div.className = "budget-item"
        + (isNestedSubcat ? " budget-item-subcat" : "")
        + (selectedBudgetKey === budgetKey ? " budget-item-active" : "");
    div.dataset.budgetCategory = budgetKey;
    div.setAttribute("role", "button");
    div.setAttribute("tabindex", "0");
    div.onclick = () => openBudgetDrilldown(budgetKey, true);
    div.onkeydown = (ev) => {
        if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            openBudgetDrilldown(budgetKey, true);
        }
    };

    const rawPercent = limit > 0 ? (spent / limit) * 100 : (spent > 0 ? 100 : 0);
    const barPercent = Math.min(rawPercent, 100);
    const remaining = limit - spent;

    let barColor = baseColor;
    if (rawPercent > 90 || remaining < 0) barColor = "var(--red)";
    else if (rawPercent > 75) barColor = "var(--yellow)";

    let remainingClass = "remaining-ok";
    let remainingBadgeText = `Remaining: ₹${remaining.toLocaleString()}`;
    let bottomRightText = `<span style="color: var(--green); font-weight: 600;">₹${remaining.toLocaleString()} remaining</span>`;

    if (remaining < 0) {
        remainingClass = "remaining-over";
        remainingBadgeText = `Remaining: -₹${Math.abs(remaining).toLocaleString()}`;
        bottomRightText = `<span style="color: var(--red); font-weight: 600;">Exceeded by ₹${Math.abs(remaining).toLocaleString()}</span>`;
    } else if (rawPercent > 75 || remaining === 0) {
        remainingClass = "remaining-warn";
        bottomRightText = `<span style="color: var(--yellow); font-weight: 600;">₹${remaining.toLocaleString()} remaining</span>`;
    }

    const subTag = (isNestedSubcat || isStandaloneSubcat)
        ? `<span class="subcat-badge" style="margin-left: 4px; font-size: 10px;">Subcategory</span>`
        : "";

    div.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
            <span style="font-weight:600; font-size:14px; display:flex; align-items:center; gap:8px;">
                <span style="display:inline-block; width:10px; height:10px; border-radius:50%; background:${baseColor};"></span>
                ${isNestedSubcat ? '↳ ' : ''}${FS.escapeHtml(displayLabel)} ${subTag}
            </span>
            <div class="budget-metrics-row">
                <span class="budget-remaining-pill ${remainingClass}">${remainingBadgeText}</span>
                <span style="font-size:14px;"><strong>₹${spent.toLocaleString()}</strong> / ₹${limit.toLocaleString()} <span class="budget-click-hint">View →</span></span>
            </div>
        </div>
        <div class="progress-container">
            <div class="progress-bar" style="width: ${barPercent}%; background: ${barColor};"></div>
        </div>
        <div class="progress-text">
            <span>${rawPercent.toFixed(1)}% Used</span>
            ${bottomRightText}
        </div>
    `;
    return div;
}

// =============================================
//  BUDGET DRILL-DOWN TABLE (DESC DATE, FILTERS, SORTING, TOTAL)
// =============================================

function openBudgetDrilldown(budgetKey, shouldScroll = true) {
    selectedBudgetKey = budgetKey;

    document.querySelectorAll(".budget-item").forEach(el => {
        if (el.dataset.budgetCategory === budgetKey) {
            el.classList.add("budget-item-active");
        } else {
            el.classList.remove("budget-item-active");
        }
    });

    const { monthVal, expenses: monthlyExp } = getSelectedMonthExpenses();
    const section = document.getElementById("budgetDrilldownSection");
    const titleEl = document.getElementById("budgetDrilldownTitle");
    const subtitleEl = document.getElementById("budgetDrilldownSubtitle");

    const catLimits = budgets.categories || {};
    const subLimits = budgets.subcategories || {};
    const parsedSub = FS.parseSubcategoryBudgetKey(budgetKey);

    let matching = [];
    let limit = 0;

    if (budgetKey === "Overall") {
        matching = monthlyExp;
        limit = budgets.overallLimit || 0;
    } else if (budgetKey === "Others / Extras") {
        matching = monthlyExp.filter(e => {
            const sk = e.subcategory ? FS.makeSubcategoryBudgetKey(e.category, e.subcategory) : null;
            return !(catLimits[e.category] > 0) && !(sk && subLimits[sk] > 0);
        });
        const totalAllocated = FS.computeTotalAllocatedBudget(budgets);
        limit = Math.max((budgets.overallLimit || 0) - totalAllocated, 0);
    } else if (parsedSub) {
        matching = monthlyExp.filter(e =>
            e.category === parsedSub.category && e.subcategory === parsedSub.subcategory
        );
        limit = subLimits[budgetKey] || 0;
    } else {
        matching = monthlyExp.filter(e => e.category === budgetKey);
        limit = catLimits[budgetKey] || 0;
    }

    const totalSpent = matching.reduce((s, e) => s + e.amount, 0);
    const remaining = limit - totalSpent;
    const remText = limit > 0
        ? (remaining < 0
            ? ` · Exceeded by ₹${Math.abs(remaining).toLocaleString()} (Remaining: -₹${Math.abs(remaining).toLocaleString()})`
            : ` · Remaining: ₹${remaining.toLocaleString()}`)
        : "";

    if (titleEl) {
        titleEl.textContent = `🧾 ${budgetKey} Expenses (${monthVal})`;
    }
    if (subtitleEl) {
        subtitleEl.textContent = `${matching.length} transaction${matching.length === 1 ? "" : "s"} · Spent ₹${totalSpent.toLocaleString()} / Budget ₹${limit.toLocaleString()}${remText}`;
    }

    const rows = matching.map(e => ({
        dateNum: FS.getExpenseDateNum(e),
        dateStr: e.dateStr,
        label: e.label,
        category: e.category,
        subcategory: e.subcategory || '—',
        hasSubcategory: Boolean(e.subcategory),
        amount: e.amount
    }));

    const dropdownFilters = [];
    if (budgetKey === "Overall" || budgetKey === "Others / Extras") {
        const cats = Array.from(new Set(rows.map(r => r.category))).sort();
        if (cats.length > 0) {
            dropdownFilters.push({ key: 'category', label: 'All Categories', options: cats });
        }
    }

    if (!parsedSub) {
        const subs = Array.from(new Set(rows.map(r => r.subcategory))).sort((a, b) => {
            if (a === '—') return 1;
            if (b === '—') return -1;
            return a.localeCompare(b);
        });
        if (subs.some(s => s !== '—')) {
            dropdownFilters.push({
                key: 'subcategory',
                label: 'All Subcategories',
                options: subs.map(s => ({ value: s, label: s === '—' ? 'No Subcategory' : s }))
            });
        }
    }

    SmartTable.create({
        id: 'budgetDrilldownTable',
        containerId: 'budgetDrilldownTable',
        rows,
        pageSize: 10,
        searchable: true,
        searchPlaceholder: `Search ${budgetKey} expenses by description, date, amount...`,
        searchFields: r => `${r.dateStr} ${r.label} ${r.category} ${r.subcategory} ${r.amount}`,
        dropdownFilters,
        defaultSort: { key: 'dateNum', dir: 'desc' },
        emptyMessage: `No expenses recorded for "${budgetKey}" in ${monthVal}.`,
        columns: [
            {
                key: 'dateNum',
                label: 'Date',
                sortType: 'number',
                render: r => `<span class="table-date-badge">${FS.escapeHtml(r.dateStr)}</span>`
            },
            {
                key: 'label',
                label: 'Description',
                sortType: 'string',
                render: r => `<span style="font-weight: 500;">${FS.escapeHtml(r.label)}</span>`
            },
            {
                key: 'category',
                label: 'Category',
                sortType: 'string',
                render: r => {
                    const color = FS.getCategoryColor(r.category);
                    return `<span class="cat-badge" style="background:${color}18;color:${color};">${FS.escapeHtml(r.category)}</span>`;
                }
            },
            {
                key: 'subcategory',
                label: 'Subcategory',
                sortType: 'string',
                render: r => r.hasSubcategory
                    ? `<span class="subcat-badge">${FS.escapeHtml(r.subcategory)}</span>`
                    : `<span style="color:var(--text-muted);">—</span>`
            },
            {
                key: 'amount',
                label: 'Amount',
                sortType: 'number',
                tdClass: 'table-amount',
                footer: 'sum',
                formatFooter: v => `₹${v.toLocaleString()}`,
                render: r => `₹${r.amount.toLocaleString()}`
            }
        ]
    });

    section.style.display = "block";
    if (shouldScroll) {
        setTimeout(() => {
            section.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 50);
    }
}

function closeBudgetDrilldown() {
    selectedBudgetKey = null;
    document.querySelectorAll(".budget-item").forEach(el => el.classList.remove("budget-item-active"));
    const section = document.getElementById("budgetDrilldownSection");
    if (section) section.style.display = "none";
}

// =============================================
//  TOAST
// =============================================
function showToast(message) {
    FS.showToast(message);
}
