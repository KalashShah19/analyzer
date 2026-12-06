// =============================================
//  Personal Finance Analyzer — Enhanced
// =============================================

const FS = window.FinanceStore;
const categories = FS.CATEGORIES;
const categoryColors = FS.CATEGORY_COLORS;

// ---- Global State ----
let allExpenses = [];
let filteredExpenses = [];

// ========================================================
//  PARSING & SERIALIZATION (delegated to FinanceStore)
// ========================================================

function parseExpenses(inputText) {
    return FS.parseExpenses(inputText, { fallbackUncategorized: false });
}

function detectCategory(text) {
    return FS.detectCategory(text);
}

function serializeExpenses(expenses) {
    return FS.serializeExpenses(expenses);
}

// ========================================================
//  ANALYSIS ENTRY POINT
// ========================================================

async function startAnalysis(isUserClick = true) {
    try {
        const inputText = document.getElementById("inputData").value.trim();
        if (!inputText) {
            if (isUserClick) showToast("Please paste some expense data first!");
            return;
        }

        const expenses = parseExpenses(inputText);
        if (expenses.length === 0) {
            if (isUserClick) showToast("No valid expense lines found. Check the format.");
            return;
        }

        // Collect uncategorized expenses
        const uncategorized = expenses.filter(e => e.category === null);

        if (uncategorized.length > 0) {
            // Group by label so user only gets prompted once per unique item
            const uniqueGroups = {};
            uncategorized.forEach(e => {
                const lower = e.label.toLowerCase();
                if (!uniqueGroups[lower]) uniqueGroups[lower] = [];
                uniqueGroups[lower].push(e);
            });

            const uniqueKeys = Object.keys(uniqueGroups);
            let skipRemaining = false;
            for (let i = 0; i < uniqueKeys.length; i++) {
                const group = uniqueGroups[uniqueKeys[i]];

                if (skipRemaining) {
                    group.forEach(e => {
                        e.category = "Uncategorized";
                        e.subcategory = "";
                    });
                    continue;
                }

                // Temporarily alter the raw text just for the preview to show it applies to multiple
                const originalRaw = group[0].raw;
                if (group.length > 1) {
                    group[0].raw = `${originalRaw}   (x${group.length} duplicates)`;
                }

                const chosen = await promptCategory(group[0], i + 1, uniqueKeys.length);

                // Revert raw text back and apply category + subcategory to all duplicates
                group[0].raw = originalRaw;
                if (chosen && chosen.skipAll) {
                    skipRemaining = true;
                    group.forEach(e => {
                        e.category = "Uncategorized";
                        e.subcategory = "";
                    });
                } else {
                    group.forEach(e => {
                        e.category = chosen.category;
                        e.subcategory = chosen.subcategory || "";
                    });
                }
            }
        }

        allExpenses = expenses;
        filteredExpenses = [...expenses];

        // Format categorized lines and persist to storage (localStorage or IndexedDB for very large inputs)
        const serialized = serializeExpenses(expenses);
        document.getElementById("inputData").value = serialized;
        updateInputLineCount();
        const saveRes = saveToStorage(serialized);
        updateStorageIndicator(expenses.length, saveRes === 'idb');

        populateCategoryFilterOptions();
        populateSubcategoryFilterOptions();
        renderIndexSubcatGroups();
        setDateRangeDefaults();
        renderResults();

        // Show & animate results
        const section = document.getElementById("resultsSection");
        section.style.display = "block";
        if (isUserClick) {
            animateResults();
            setTimeout(() => {
                section.scrollIntoView({ behavior: "smooth", block: "start" });
            }, 100);
        }
    } catch (error) {
        console.error("Analysis error:", error);
        if (isUserClick) {
            showToast("Error: " + error.message);
            alert("Something went wrong during analysis:\n" + error.message + "\n\nCheck browser console (F12) for details.");
        }
    }
}


// ========================================================
//  CATEGORY PROMPT MODAL
// ========================================================

function promptCategory(expense, current, total) {
    return new Promise((resolve) => {
        const modal = document.getElementById("categoryModal");
        const titleEl = document.getElementById("modalTitle");
        const instructionEl = document.getElementById("modalInstruction");
        const preview = document.getElementById("expensePreview");
        const progress = document.getElementById("modalProgress");
        const grid = document.getElementById("categoryGrid");
        const subcatAddBox = document.getElementById("modalSubcatAdd");
        const subcatAddInput = document.getElementById("modalNewSubcatInput");
        const subcatAddBtn = document.getElementById("modalNewSubcatBtn");
        const skipAllBtn = document.getElementById("modalSkipAllBtn");

        if (skipAllBtn) {
            skipAllBtn.onclick = () => {
                modal.classList.remove("active");
                resolve({ skipAll: true });
            };
        }

        preview.textContent = expense.raw;
        progress.textContent = `${current} of ${total}`;

        function showSubcategoryStep(chosenCat) {
            const subs = FS.getSubcategories(chosenCat);
            if (titleEl) titleEl.textContent = `🧩 Subcategory for ${chosenCat}`;
            if (instructionEl) instructionEl.textContent = `Select a subcategory for ${chosenCat} (or skip):`;

            grid.innerHTML = "";

            const noneBtn = document.createElement("button");
            noneBtn.className = "category-btn";
            noneBtn.textContent = "— None —";
            noneBtn.style.borderColor = "#9d9db5";
            noneBtn.style.color = "#9d9db5";
            noneBtn.onclick = () => {
                modal.classList.remove("active");
                resolve({ category: chosenCat, subcategory: "" });
            };
            grid.appendChild(noneBtn);

            subs.forEach(sub => {
                const btn = document.createElement("button");
                btn.className = "category-btn";
                btn.textContent = sub;
                const color = FS.getCategoryColor(chosenCat);
                btn.style.borderColor = color;
                btn.style.color = color;
                btn.onclick = () => {
                    modal.classList.remove("active");
                    resolve({ category: chosenCat, subcategory: sub });
                };
                grid.appendChild(btn);
            });

            if (subcatAddBox && subcatAddInput && subcatAddBtn) {
                subcatAddBox.style.display = "flex";
                subcatAddInput.value = "";
                const commitNew = () => {
                    const name = subcatAddInput.value.trim();
                    if (!name) return;
                    const res = FS.addSubcategory(chosenCat, name);
                    if (!res.ok && !res.exists) {
                        showToast(res.error || "Invalid subcategory name.");
                        return;
                    }
                    modal.classList.remove("active");
                    resolve({ category: chosenCat, subcategory: res.name });
                };
                subcatAddBtn.onclick = commitNew;
                subcatAddInput.onkeydown = (ev) => {
                    if (ev.key === "Enter") {
                        ev.preventDefault();
                        commitNew();
                    }
                };
            }
        }

        if (titleEl) titleEl.textContent = "🏷️ Categorize Expense";
        if (instructionEl) instructionEl.textContent = "Select a category:";
        if (subcatAddBox) subcatAddBox.style.display = "none";

        grid.innerHTML = "";
        categories.forEach(cat => {
            const btn = document.createElement("button");
            btn.className = "category-btn";
            btn.textContent = cat;
            const color = FS.getCategoryColor(cat);
            btn.style.borderColor = color;
            btn.style.color = color;

            btn.addEventListener("mouseenter", () => {
                btn.style.background = color;
                btn.style.color = "#fff";
            });
            btn.addEventListener("mouseleave", () => {
                btn.style.background = "rgba(255,255,255,0.03)";
                btn.style.color = color;
            });

            btn.onclick = () => {
                const autoSub = FS.detectSubcategory(expense.label, cat);
                const subs = FS.getSubcategories(cat);
                if (autoSub) {
                    modal.classList.remove("active");
                    resolve({ category: cat, subcategory: autoSub });
                } else if (subs.length > 0) {
                    showSubcategoryStep(cat);
                } else {
                    modal.classList.remove("active");
                    resolve({ category: cat, subcategory: "" });
                }
            };
            grid.appendChild(btn);
        });

        modal.classList.add("active");
    });
}

// ========================================================
//  DATE RANGE FILTER
// ========================================================

function setDateRangeDefaults() {
    if (allExpenses.length === 0) return;

    let minNum = FS.getExpenseDateNum(allExpenses[0]);
    let maxNum = minNum;
    let minExp = allExpenses[0];
    let maxExp = allExpenses[0];

    for (let i = 1; i < allExpenses.length; i++) {
        const n = FS.getExpenseDateNum(allExpenses[i]);
        if (n < minNum) { minNum = n; minExp = allExpenses[i]; }
        if (n > maxNum) { maxNum = n; maxExp = allExpenses[i]; }
    }

    document.getElementById("dateFrom").value = toInputDate(new Date(minExp.year, minExp.month - 1, minExp.day));
    document.getElementById("dateTo").value = toInputDate(new Date(maxExp.year, maxExp.month - 1, maxExp.day));
}

function toInputDate(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
}

function applyFilter() {
    const from = document.getElementById("dateFrom").value;
    const to = document.getElementById("dateTo").value;

    if (!from || !to) {
        showToast("Please select both From and To dates.");
        return;
    }

    const fromNum = FS.parseLocalDateInput(from);
    const toNum = FS.parseLocalDateInput(to);

    filteredExpenses = allExpenses.filter(e => {
        const dNum = FS.getExpenseDateNum(e);
        return dNum >= fromNum && dNum <= toNum;
    });

    if (filteredExpenses.length === 0) {
        showToast("No expenses found in the selected date range.");
        return;
    }

    document.getElementById("filterInfo").textContent =
        `Showing ${filteredExpenses.length} of ${allExpenses.length} transactions`;
    document.getElementById("filterInfo").style.display = "inline";

    appCurrentPage = 1;
    renderResults();
    showToast(`Filtered: ${filteredExpenses.length} transactions`);
}

function clearFilter() {
    filteredExpenses = [...allExpenses];
    setDateRangeDefaults();
    document.getElementById("filterInfo").style.display = "none";
    appCurrentPage = 1;
    renderResults();
    showToast("Filter cleared — showing all data");
}

// ========================================================
//  STATISTICS COMPUTATION
// ========================================================

function generateStatistics(expenses) {
    const monthlyStats = {};
    const yearlyStats = {};
    const labelStats = {};
    const categoryStats = {};
    const monthCategorySubStats = {};
    const allAmounts = [];

    expenses.forEach(exp => {
        const { amount, label, category, subcategory, month, year } = exp;
        allAmounts.push(amount);

        // Monthly
        const monthKey = `${year}-${String(month).padStart(2, '0')}`;
        if (!monthlyStats[monthKey]) monthlyStats[monthKey] = [];
        monthlyStats[monthKey].push(amount);

        // Month x Category x Subcategory
        const subKey = subcategory || '';
        const mcsKey = `${monthKey}|||${category}|||${subKey}`;
        if (!monthCategorySubStats[mcsKey]) {
            monthCategorySubStats[mcsKey] = {
                month: monthKey,
                category,
                subcategory: subKey,
                sum: 0,
                count: 0,
                max: amount,
                min: amount
            };
        }
        const mcs = monthCategorySubStats[mcsKey];
        mcs.sum += amount;
        mcs.count += 1;
        if (amount > mcs.max) mcs.max = amount;
        if (amount < mcs.min) mcs.min = amount;

        // Yearly
        if (!yearlyStats[year]) yearlyStats[year] = [];
        yearlyStats[year].push(amount);

        // Label
        if (!labelStats[label]) labelStats[label] = [];
        labelStats[label].push(amount);

        // Category & Subcategory
        if (!categoryStats[category]) {
            categoryStats[category] = { amounts: [], monthly: {}, yearly: {}, subcategories: {} };
        }
        categoryStats[category].amounts.push(amount);
        if (!categoryStats[category].monthly[monthKey]) categoryStats[category].monthly[monthKey] = 0;
        categoryStats[category].monthly[monthKey] += amount;
        if (!categoryStats[category].yearly[year]) categoryStats[category].yearly[year] = 0;
        categoryStats[category].yearly[year] += amount;

        if (subcategory) {
            if (!categoryStats[category].subcategories[subcategory]) {
                categoryStats[category].subcategories[subcategory] = { amounts: [], monthly: {}, yearly: {} };
            }
            const subObj = categoryStats[category].subcategories[subcategory];
            subObj.amounts.push(amount);
            if (!subObj.monthly[monthKey]) subObj.monthly[monthKey] = 0;
            subObj.monthly[monthKey] += amount;
            if (!subObj.yearly[year]) subObj.yearly[year] = 0;
            subObj.yearly[year] += amount;
        }
    });

    const totalExpenses = allAmounts.length > 0 ? allAmounts.reduce((a, b) => a + b, 0) : 0;
    const avgExpense = allAmounts.length > 0 ? totalExpenses / allAmounts.length : 0;

    // Highest category
    let highestCat = "";
    let highestCatAmount = 0;
    for (const cat in categoryStats) {
        const sum = categoryStats[cat].amounts.reduce((a, b) => a + b, 0);
        if (sum > highestCatAmount) {
            highestCatAmount = sum;
            highestCat = cat;
        }
    }

    // Monthly growth (percentage change month-over-month)
    const monthlyGrowth = {};
    const sortedMonths = Object.keys(monthlyStats).sort();
    for (let i = 1; i < sortedMonths.length; i++) {
        const prevSum = monthlyStats[sortedMonths[i - 1]].reduce((a, b) => a + b, 0);
        const currSum = monthlyStats[sortedMonths[i]].reduce((a, b) => a + b, 0);
        monthlyGrowth[sortedMonths[i]] = prevSum !== 0
            ? ((currSum - prevSum) / prevSum) * 100
            : 0;
    }

    return {
        totalExpenses,
        avgExpense,
        totalTransactions: allAmounts.length,
        highestCat,
        highestCatAmount,
        monthlyStats,
        yearlyStats,
        labelStats,
        categoryStats,
        monthCategorySubStats,
        monthlyGrowth
    };
}

// ========================================================
//  RENDERING
// ========================================================

function renderBudgetAlerts(expensesList) {
    const container = document.getElementById("budgetAlertsContainer");
    if (!container) return;

    const { monthKey, alerts } = FS.getSurpassedBudgets(expensesList);
    if (!alerts || alerts.length === 0) {
        container.innerHTML = "";
        container.style.display = "none";
        return;
    }

    container.innerHTML = "";
    alerts.forEach(a => {
        const href = `budget.html?month=${encodeURIComponent(monthKey)}&category=${encodeURIComponent(a.category)}`;
        const alertEl = document.createElement("div");
        alertEl.className = "budget-soft-alert";
        alertEl.setAttribute("role", "button");
        alertEl.setAttribute("tabindex", "0");
        alertEl.dataset.category = a.category;
        alertEl.dataset.month = monthKey;
        alertEl.onclick = () => {
            window.location.href = href;
        };
        alertEl.onkeydown = (ev) => {
            if (ev.key === "Enter" || ev.key === " ") {
                ev.preventDefault();
                window.location.href = href;
            }
        };

        const titleText = a.isOverall
            ? `Overall monthly budget surpassed (${monthKey})`
            : `${a.category} budget surpassed (${monthKey})`;

        alertEl.innerHTML = `
            <div class="budget-soft-alert-main">
                <span style="font-size: 1.15rem;">⚠️</span>
                <span>
                    <strong>${FS.escapeHtml(titleText)}:</strong>
                    Spent <strong>₹${a.spent.toLocaleString()}</strong> / ₹${a.limit.toLocaleString()}
                    <span style="color: var(--red); font-weight: 600;">(+₹${a.exceededBy.toLocaleString()} over)</span>
                </span>
            </div>
            <div style="display:flex; align-items:center; gap:10px;">
                <span class="budget-soft-alert-cta">View Budgets →</span>
                <button type="button" class="budget-soft-alert-dismiss" title="Dismiss alert" aria-label="Dismiss">✕</button>
            </div>
        `;

        const dismissBtn = alertEl.querySelector(".budget-soft-alert-dismiss");
        dismissBtn.addEventListener("click", (ev) => {
            ev.stopPropagation();
            alertEl.remove();
            if (container.children.length === 0) {
                container.style.display = "none";
            }
        });

        container.appendChild(alertEl);
    });

    container.style.display = "flex";
}

function renderResults() {
    const stats = generateStatistics(filteredExpenses);
    renderOverview(stats);
    renderSummaryWidgets(stats);
    renderBudgetAlerts(allExpenses);

    renderAllExpensesTable();
    renderCategoryTable(stats);
    renderMonthwiseCategoryTable(stats);
    renderMonthlyTable(stats);
    renderYearlyTable(stats);
    renderLabelTable(stats);
    renderGrowthTable(stats);
}

// ---- Overview Cards ----
function renderOverview(stats) {
    const grid = document.getElementById("overviewGrid");
    const catColor = categoryColors[stats.highestCat] || "#fff";

    grid.innerHTML = `
        <div class="overview-card">
            <div class="icon">💰</div>
            <div class="value" style="color: #667eea;">₹${stats.totalExpenses.toLocaleString()}</div>
            <div class="label">Total Expenses</div>
        </div>
        <div class="overview-card">
            <div class="icon">📊</div>
            <div class="value" style="color: #feca57;">₹${stats.avgExpense.toFixed(0)}</div>
            <div class="label">Avg per Transaction</div>
        </div>
        <div class="overview-card">
            <div class="icon">🧾</div>
            <div class="value" style="color: #4ecb71;">${stats.totalTransactions}</div>
            <div class="label">Transactions</div>
        </div>
        <div class="overview-card">
            <div class="icon">🏷️</div>
            <div class="value" style="color: ${catColor}; font-size: 1.2rem;">${stats.highestCat || '—'}</div>
            <div class="label">Top Category (₹${stats.highestCatAmount.toLocaleString()})</div>
        </div>
    `;
}

function renderSummaryWidgets(stats) {
    // Top Spending Categories
    const catContainer = document.getElementById("topCategoriesWidget");
    if (catContainer) {
        const topCats = Object.entries(stats.categoryStats)
            .map(([cat, data]) => ({ cat, sum: data.amounts.reduce((a, b) => a + b, 0) }))
            .sort((a, b) => b.sum - a.sum)
            .slice(0, 5); // Top 5

        let catHtml = `<ul style="list-style: none; padding: 0; margin: 0;">`;
        topCats.forEach(c => {
            const color = categoryColors[c.cat] || "#95A5A6";
            catHtml += `<li style="display: flex; justify-content: space-between; padding: 12px 0; border-bottom: 1px solid rgba(255,255,255,0.05);">
                <span style="display:flex; align-items:center; gap:8px; font-weight:500;">
                    <span style="display:inline-block; width:10px; height:10px; border-radius:50%; background:${color};"></span>
                    ${c.cat}
                </span>
                <strong style="color: ${color};">₹${c.sum.toLocaleString()}</strong>
            </li>`;
        });
        catHtml += `</ul>`;
        catContainer.innerHTML = catHtml;
    }

    // Largest Single Expenses
    const expContainer = document.getElementById("largestExpensesWidget");
    if (expContainer) {
        const largest = [...filteredExpenses]
            .sort((a, b) => b.amount - a.amount)
            .slice(0, 5);

        let expHtml = `<ul style="list-style: none; padding: 0; margin: 0;">`;
        largest.forEach(e => {
            const color = categoryColors[e.category] || "#95A5A6";
            const dd = String(e.day).padStart(2, '0');
            const mm = String(e.month).padStart(2, '0');
            expHtml += `<li style="display: flex; justify-content: space-between; padding: 10px 0; border-bottom: 1px solid rgba(255,255,255,0.05);">
                <div>
                    <div style="font-weight: 500; font-size: 14px;">${e.label}</div>
                    <div style="font-size: 12px; color: var(--text-muted); margin-top: 2px;">
                        ${dd}/${mm}/${e.year} • <span style="color:${color}">${e.category}</span>
                    </div>
                </div>
                <strong style="color: var(--text-primary); font-size: 15px;">₹${e.amount.toLocaleString()}</strong>
            </li>`;
        });
        expHtml += `</ul>`;
        expContainer.innerHTML = expHtml;
    }
}

// ---- Category Table ----
function renderCategoryTable(stats) {
    const rows = Object.entries(stats.categoryStats).map(([cat, data]) => {
        const sum = FS.safeSum(data.amounts);
        const count = data.amounts.length;
        const max = FS.safeMax(data.amounts);
        const min = FS.safeMin(data.amounts);
        const avg = count > 0 ? sum / count : 0;
        const subBreakdown = Object.entries(data.subcategories || {})
            .map(([sub, sData]) => ({ sub, sum: FS.safeSum(sData.amounts), count: sData.amounts.length }))
            .sort((a, b) => b.sum - a.sum);
        return {
            cat,
            subBreakdown,
            subText: subBreakdown.map(s => s.sub).join(' '),
            sum,
            count,
            max,
            min,
            avg
        };
    });

    SmartTable.create({
        id: 'categoryStats',
        containerId: 'categoryStats',
        rows,
        pageSize: 10,
        preserveState: true,
        searchPlaceholder: 'Filter categories or subcategories...',
        searchFields: r => `${r.cat} ${r.subText} ${r.sum}`,
        dropdownFilters: [
            {
                key: 'cat',
                label: 'All Categories',
                options: rows.map(r => r.cat).sort()
            }
        ],
        defaultSort: { key: 'sum', dir: 'desc' },
        columns: [
            {
                key: 'cat',
                label: 'Category',
                sortType: 'string',
                render: r => {
                    const color = FS.getCategoryColor(r.cat);
                    let html = `<span class="cat-badge" style="background:${color}18;color:${color};">${FS.escapeHtml(r.cat)}</span>`;
                    if (r.subBreakdown.length > 0) {
                        const pills = r.subBreakdown.map(s => `<span class="subcat-badge">${FS.escapeHtml(s.sub)}: ₹${s.sum.toLocaleString()}</span>`).join('');
                        html += `<div style="margin-top:6px;display:flex;flex-wrap:wrap;gap:4px;">${pills}</div>`;
                    }
                    return html;
                }
            },
            {
                key: 'sum',
                label: 'Total',
                sortType: 'number',
                footer: 'sum',
                formatFooter: v => `₹${v.toLocaleString()}`,
                render: r => `₹${r.sum.toLocaleString()}`
            },
            {
                key: 'count',
                label: 'Transactions',
                sortType: 'number',
                footer: 'sum',
                render: r => r.count.toLocaleString()
            },
            {
                key: 'max',
                label: 'Max',
                sortType: 'number',
                footer: 'max',
                formatFooter: v => `₹${v.toLocaleString()}`,
                render: r => `₹${r.max.toLocaleString()}`
            },
            {
                key: 'min',
                label: 'Min',
                sortType: 'number',
                footer: 'min',
                formatFooter: v => `₹${v.toLocaleString()}`,
                render: r => `₹${r.min.toLocaleString()}`
            },
            {
                key: 'avg',
                label: 'Average',
                sortType: 'number',
                footer: filtered => {
                    const tot = filtered.reduce((a, b) => a + b.sum, 0);
                    const cnt = filtered.reduce((a, b) => a + b.count, 0);
                    return `₹${cnt > 0 ? (tot / cnt).toFixed(0) : 0}`;
                },
                render: r => `₹${r.avg.toFixed(0)}`
            }
        ]
    });
}

// ---- Month-wise Category & Subcategory Table ----
function renderMonthwiseCategoryTable(stats) {
    const rows = Object.values(stats.monthCategorySubStats || {}).map(item => ({
        month: item.month,
        category: item.category,
        subcategory: item.subcategory || '—',
        hasSubcategory: Boolean(item.subcategory),
        sum: item.sum,
        count: item.count,
        avg: item.count > 0 ? item.sum / item.count : 0
    }));

    const months = Array.from(new Set(rows.map(r => r.month))).sort().reverse();
    const cats = Array.from(new Set(rows.map(r => r.category))).sort();
    const subs = Array.from(new Set(rows.map(r => r.subcategory))).sort((a, b) => {
        if (a === '—') return 1;
        if (b === '—') return -1;
        return a.localeCompare(b);
    });

    SmartTable.create({
        id: 'monthwiseCategoryStats',
        containerId: 'monthwiseCategoryStats',
        rows,
        pageSize: 10,
        preserveState: true,
        searchPlaceholder: 'Filter by month, category, subcategory...',
        searchFields: r => `${r.month} ${r.category} ${r.subcategory} ${r.sum}`,
        dropdownFilters: [
            { key: 'month', label: 'All Months', options: months },
            { key: 'category', label: 'All Categories', options: cats },
            {
                key: 'subcategory',
                label: 'All Subcategories',
                options: subs.map(s => ({ value: s, label: s === '—' ? 'No Subcategory' : s }))
            }
        ],
        defaultSort: { key: 'month', dir: 'desc' },
        columns: [
            { key: 'month', label: 'Month', sortType: 'string' },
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
                key: 'sum',
                label: 'Total',
                sortType: 'number',
                footer: 'sum',
                formatFooter: v => `₹${v.toLocaleString()}`,
                render: r => `₹${r.sum.toLocaleString()}`
            },
            {
                key: 'count',
                label: 'Transactions',
                sortType: 'number',
                footer: 'sum',
                render: r => r.count.toLocaleString()
            },
            {
                key: 'avg',
                label: 'Avg / Txn',
                sortType: 'number',
                footer: filtered => {
                    const tot = filtered.reduce((a, b) => a + b.sum, 0);
                    const cnt = filtered.reduce((a, b) => a + b.count, 0);
                    return `₹${cnt > 0 ? (tot / cnt).toFixed(0) : 0}`;
                },
                render: r => `₹${r.avg.toFixed(0)}`
            }
        ]
    });
}

// ---- Monthly Table ----
function renderMonthlyTable(stats) {
    const rows = Object.keys(stats.monthlyStats).map(month => {
        const amounts = stats.monthlyStats[month];
        const sum = FS.safeSum(amounts);
        return {
            month,
            year: month.slice(0, 4),
            sum,
            count: amounts.length,
            max: FS.safeMax(amounts),
            min: FS.safeMin(amounts)
        };
    });

    const years = Array.from(new Set(rows.map(r => r.year))).sort().reverse();

    SmartTable.create({
        id: 'monthlyStats',
        containerId: 'monthlyStats',
        rows,
        pageSize: 10,
        preserveState: true,
        searchPlaceholder: 'Filter months (e.g. 2026-11)...',
        searchFields: r => `${r.month} ${r.sum}`,
        dropdownFilters: [
            { key: 'year', label: 'All Years', options: years }
        ],
        defaultSort: { key: 'month', dir: 'desc' },
        columns: [
            { key: 'month', label: 'Month', sortType: 'string' },
            {
                key: 'sum',
                label: 'Total',
                sortType: 'number',
                footer: 'sum',
                formatFooter: v => `₹${v.toLocaleString()}`,
                render: r => `₹${r.sum.toLocaleString()}`
            },
            {
                key: 'count',
                label: 'Transactions',
                sortType: 'number',
                footer: 'sum',
                render: r => r.count.toLocaleString()
            },
            {
                key: 'max',
                label: 'Max',
                sortType: 'number',
                footer: 'max',
                formatFooter: v => `₹${v.toLocaleString()}`,
                render: r => `₹${r.max.toLocaleString()}`
            },
            {
                key: 'min',
                label: 'Min',
                sortType: 'number',
                footer: 'min',
                formatFooter: v => `₹${v.toLocaleString()}`,
                render: r => `₹${r.min.toLocaleString()}`
            }
        ]
    });
}

// ---- Yearly Table ----
function renderYearlyTable(stats) {
    const rows = Object.keys(stats.yearlyStats).map(year => {
        const amounts = stats.yearlyStats[year];
        return {
            year,
            sum: FS.safeSum(amounts),
            count: amounts.length,
            max: FS.safeMax(amounts),
            min: FS.safeMin(amounts)
        };
    });

    SmartTable.create({
        id: 'yearlyStats',
        containerId: 'yearlyStats',
        rows,
        pageSize: 10,
        preserveState: true,
        searchPlaceholder: 'Filter years...',
        defaultSort: { key: 'year', dir: 'desc' },
        columns: [
            { key: 'year', label: 'Year', sortType: 'string' },
            {
                key: 'sum',
                label: 'Total',
                sortType: 'number',
                footer: 'sum',
                formatFooter: v => `₹${v.toLocaleString()}`,
                render: r => `₹${r.sum.toLocaleString()}`
            },
            {
                key: 'count',
                label: 'Transactions',
                sortType: 'number',
                footer: 'sum',
                render: r => r.count.toLocaleString()
            },
            {
                key: 'max',
                label: 'Max',
                sortType: 'number',
                footer: 'max',
                formatFooter: v => `₹${v.toLocaleString()}`,
                render: r => `₹${r.max.toLocaleString()}`
            },
            {
                key: 'min',
                label: 'Min',
                sortType: 'number',
                footer: 'min',
                formatFooter: v => `₹${v.toLocaleString()}`,
                render: r => `₹${r.min.toLocaleString()}`
            }
        ]
    });
}

// ---- Label Table ----
function renderLabelTable(stats) {
    const rows = Object.entries(stats.labelStats).map(([label, amounts]) => {
        const sum = FS.safeSum(amounts);
        return {
            label,
            sum,
            count: amounts.length,
            max: FS.safeMax(amounts),
            min: FS.safeMin(amounts),
            avg: amounts.length > 0 ? sum / amounts.length : 0
        };
    });

    SmartTable.create({
        id: 'labelStats',
        containerId: 'labelStats',
        rows,
        pageSize: 10,
        preserveState: true,
        searchPlaceholder: 'Filter labels...',
        defaultSort: { key: 'sum', dir: 'desc' },
        columns: [
            { key: 'label', label: 'Label', sortType: 'string' },
            {
                key: 'sum',
                label: 'Total',
                sortType: 'number',
                footer: 'sum',
                formatFooter: v => `₹${v.toLocaleString()}`,
                render: r => `₹${r.sum.toLocaleString()}`
            },
            {
                key: 'count',
                label: 'Count',
                sortType: 'number',
                footer: 'sum',
                render: r => r.count.toLocaleString()
            },
            {
                key: 'max',
                label: 'Max',
                sortType: 'number',
                footer: 'max',
                formatFooter: v => `₹${v.toLocaleString()}`,
                render: r => `₹${r.max.toLocaleString()}`
            },
            {
                key: 'min',
                label: 'Min',
                sortType: 'number',
                footer: 'min',
                formatFooter: v => `₹${v.toLocaleString()}`,
                render: r => `₹${r.min.toLocaleString()}`
            },
            {
                key: 'avg',
                label: 'Average',
                sortType: 'number',
                footer: filtered => {
                    const tot = filtered.reduce((a, b) => a + b.sum, 0);
                    const cnt = filtered.reduce((a, b) => a + b.count, 0);
                    return `₹${cnt > 0 ? (tot / cnt).toFixed(0) : 0}`;
                },
                render: r => `₹${r.avg.toFixed(0)}`
            }
        ]
    });
}

// ---- Growth Table ----
function renderGrowthTable(stats) {
    const container = document.getElementById("growthStats");
    const sortedMonths = Object.keys(stats.monthlyStats).sort();

    if (sortedMonths.length < 2) {
        container.innerHTML = `<p style="color:#5f5f78;padding:16px 0;font-size:14px;">
            Not enough months to calculate growth trends.</p>`;
        return;
    }

    const rows = [];
    for (let i = 1; i < sortedMonths.length; i++) {
        const prevM = sortedMonths[i - 1];
        const currM = sortedMonths[i];
        const prevSum = FS.safeSum(stats.monthlyStats[prevM]);
        const currSum = FS.safeSum(stats.monthlyStats[currM]);
        const diff = currSum - prevSum;
        const growth = prevSum !== 0 ? (diff / prevSum) * 100 : 0;
        rows.push({
            month: currM,
            year: currM.slice(0, 4),
            prevSum,
            currSum,
            diff,
            growth
        });
    }

    const years = Array.from(new Set(rows.map(r => r.year))).sort().reverse();

    SmartTable.create({
        id: 'growthStats',
        containerId: 'growthStats',
        rows,
        pageSize: 10,
        preserveState: true,
        searchPlaceholder: 'Filter months...',
        dropdownFilters: [
            { key: 'year', label: 'All Years', options: years }
        ],
        defaultSort: { key: 'month', dir: 'desc' },
        columns: [
            { key: 'month', label: 'Month', sortType: 'string' },
            {
                key: 'prevSum',
                label: 'Prev Month',
                sortType: 'number',
                footer: 'sum',
                formatFooter: v => `₹${v.toLocaleString()}`,
                render: r => `₹${r.prevSum.toLocaleString()}`
            },
            {
                key: 'currSum',
                label: 'Current Month',
                sortType: 'number',
                footer: 'sum',
                formatFooter: v => `₹${v.toLocaleString()}`,
                render: r => `₹${r.currSum.toLocaleString()}`
            },
            {
                key: 'diff',
                label: 'Change (₹)',
                sortType: 'number',
                footer: 'sum',
                formatFooter: v => `${v >= 0 ? '+' : '-'}₹${Math.abs(v).toLocaleString()}`,
                render: r => {
                    const cls = r.diff > 0 ? 'growth-up' : r.diff < 0 ? 'growth-down' : 'growth-neutral';
                    return `<span class="${cls}">${r.diff >= 0 ? '+' : '-'}₹${Math.abs(r.diff).toLocaleString()}</span>`;
                }
            },
            {
                key: 'growth',
                label: 'Growth (%)',
                sortType: 'number',
                footer: 'avg',
                formatFooter: v => `Avg ${v >= 0 ? '+' : ''}${v.toFixed(2)}%`,
                render: r => {
                    let cls = 'growth-neutral', arrow = '—';
                    if (r.growth > 0) { cls = 'growth-up'; arrow = '▲'; }
                    else if (r.growth < 0) { cls = 'growth-down'; arrow = '▼'; }
                    return `<span class="${cls}">${arrow} ${Math.abs(r.growth).toFixed(2)}%</span>`;
                }
            }
        ]
    });
}

// ========================================================
//  ANIMATION
// ========================================================

function animateResults() {
    const section = document.getElementById("resultsSection");
    const children = section.children;

    // Reset animations
    for (let child of children) {
        child.classList.remove("animate-in");
        child.style.animationDelay = "";
    }

    // Force reflow
    void section.offsetHeight;

    // Stagger animation
    for (let i = 0; i < children.length; i++) {
        children[i].style.animationDelay = `${i * 0.08}s`;
        children[i].classList.add("animate-in");
    }
}

// ========================================================
//  TOAST
// ========================================================

function showToast(message) {
    const toast = document.getElementById("toast");
    toast.textContent = message;
    toast.classList.add("visible");
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => {
        toast.classList.remove("visible");
    }, 3000);
}

// ========================================================
//  SAMPLE DATA
// ========================================================

function loadSample() {
    document.getElementById("inputData").value = `250 - pizza (15/01/25)
150 - petrol (16/01/25)
500 - turf (17/01/25)
200 - movie tickets (18/01/25)
100 - chocolate (19/01/25)
1500 - sneakers (20/01/25)
80 - tea and snacks (21/01/25)
300 - uber (22/01/25)
2000 - phone cover (23/01/25)
500 - recharge (24/01/25)
350 - biryani (25/01/25)
200 - football (26/01/25)
120 - chai (27/01/25)
180 - bus ticket (28/01/25)
400 - netflix subscription (29/01/25)
600 - petrol (30/01/25)
250 - pizza (15/02/25)
300 - dominos (16/02/25)
500 - turf (17/02/25)
1000 - sneakers (18/02/25)
150 - dairy milk (19/02/25)
450 - uber (20/02/25)
900 - mummy (21/02/25)
200 - momos (22/02/25)
350 - movie (23/02/25)
100 - chai (24/02/25)
700 - petrol (25/02/25)
180 - perfume (26/02/25)
250 - starbucks (27/02/25)
400 - turf (28/02/25)`;

    updateInputLineCount();
    showToast("Sample data loaded — click Analyze!");
}

// ========================================================
//  KEYBOARD SHORTCUT
// ========================================================

document.addEventListener("keydown", function (event) {
    if (event.ctrlKey && event.key === "Enter") {
        startAnalysis();
    }
});

function updateInputLineCount() {
    const el = document.getElementById("inputLineCount");
    const ta = document.getElementById("inputData");
    if (!el || !ta) return;
    const text = ta.value;
    if (!text.trim()) {
        el.textContent = "0 lines";
        return;
    }
    let count = 0;
    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
        if (lines[i].trim()) count++;
    }
    el.textContent = `${count.toLocaleString()} line${count === 1 ? "" : "s"}`;
}

// ========================================================
//  LOCAL STORAGE / INDEXEDDB — PERSIST UNLIMITED LINES
// ========================================================

function saveToStorage(rawText) {
    return FS.saveExpensesText(rawText);
}

function loadFromStorage() {
    return FS.loadExpensesText();
}

function clearStorage() {
    FS.clearExpensesStorage();
    document.getElementById('inputData').value = '';
    document.getElementById('resultsSection').style.display = 'none';
    allExpenses = [];
    filteredExpenses = [];
    renderBudgetAlerts([]);
    updateInputLineCount();
    updateStorageIndicator(0);
    showToast('Saved data cleared');
}

function updateStorageIndicator(explicitCount = null, usedIdb = false) {
    const indicator = document.getElementById('storageIndicator');
    if (!indicator) return;

    let lineCount = explicitCount;
    if (lineCount === null) {
        const data = loadFromStorage();
        if (data.trim()) {
            const lines = data.trim().split(/\r?\n/);
            lineCount = 0;
            for (let i = 0; i < lines.length; i++) {
                if (lines[i].trim()) lineCount++;
            }
        } else {
            lineCount = 0;
        }
    }

    if (lineCount > 0) {
        const storeLabel = usedIdb ? 'extended IndexedDB memory' : 'memory';
        indicator.innerHTML = `<span>📦 <strong>${lineCount.toLocaleString()}</strong> expenses saved in ${storeLabel}</span> <button type="button" onclick="clearStorage();">Clear</button>`;
        indicator.style.display = 'flex';
    } else {
        indicator.style.display = 'none';
    }
}

// ========================================================
//  ALL EXPENSES TABLE & CATEGORY MANAGER
// ========================================================

let appCurrentPage = 1;
const ITEMS_PER_PAGE = 10;

function nextExpensePage() {
    appCurrentPage++;
    renderAllExpensesTable();
}

function prevExpensePage() {
    if (appCurrentPage > 1) {
        appCurrentPage--;
        renderAllExpensesTable();
    }
}

function populateCategoryFilterOptions() {
    const filterSelect = document.getElementById("expenseCategoryFilter");
    if (filterSelect) {
        const prev = filterSelect.value || "ALL";
        filterSelect.innerHTML = '<option value="ALL">All Categories</option>';
        categories.forEach(cat => {
            const opt = document.createElement("option");
            opt.value = cat;
            opt.textContent = cat;
            filterSelect.appendChild(opt);
        });
        if (Array.from(filterSelect.options).some(o => o.value === prev)) {
            filterSelect.value = prev;
        }
    }

    const indexSubcatCatSelect = document.getElementById("indexNewSubcatCategory");
    if (indexSubcatCatSelect && indexSubcatCatSelect.options.length === 0) {
        categories.forEach(cat => {
            const opt = document.createElement("option");
            opt.value = cat;
            opt.textContent = cat;
            if (cat === "Football") opt.selected = true;
            indexSubcatCatSelect.appendChild(opt);
        });
    }
}

function populateSubcategoryFilterOptions() {
    const subFilter = document.getElementById("expenseSubcategoryFilter");
    const catFilter = document.getElementById("expenseCategoryFilter")?.value || "ALL";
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

    if (Array.from(subFilter.options).some(o => o.value === prev)) {
        subFilter.value = prev;
    } else {
        subFilter.value = "ALL";
    }
}

function toggleIndexSubcatManager() {
    const panel = document.getElementById("indexSubcatManager");
    if (!panel) return;
    const isVisible = panel.style.display === "block";
    panel.style.display = isVisible ? "none" : "block";
    if (!isVisible) {
        populateCategoryFilterOptions();
        renderIndexSubcatGroups();
        document.getElementById("indexNewSubcatName")?.focus();
    }
}

function renderIndexSubcatGroups() {
    const container = document.getElementById("indexSubcatGroupsList");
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
                : `<button class="subcat-pill-del" title="Remove subcategory" onclick="handleIndexRemoveSubcategory('${safeCat}', '${safeSub}')">✕</button>`;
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

function handleIndexAddSubcategory() {
    const catSelect = document.getElementById("indexNewSubcatCategory");
    const nameInput = document.getElementById("indexNewSubcatName");
    if (!catSelect || !nameInput) return;

    const cat = catSelect.value;
    const name = nameInput.value.trim();
    const res = FS.addSubcategory(cat, name);

    if (!res.ok) {
        showToast(res.error || "Could not add subcategory.");
        return;
    }

    nameInput.value = "";
    renderIndexSubcatGroups();
    populateSubcategoryFilterOptions();
    if (allExpenses.length > 0) renderAllExpensesTable();
    showToast(`✅ Added subcategory "${res.name}" under ${cat}!`);
}

function handleIndexRemoveSubcategory(cat, sub) {
    if (FS.removeSubcategory(cat, sub)) {
        renderIndexSubcatGroups();
        populateSubcategoryFilterOptions();
        if (allExpenses.length > 0) renderAllExpensesTable();
        showToast(`🗑️ Removed subcategory "${sub}" from ${cat}`);
    }
}

function handleExpenseSearch() {
    const query = (document.getElementById("expenseSearchInput")?.value || "").trim();
    const clearBtn = document.getElementById("searchClearBtn");
    if (clearBtn) clearBtn.style.display = query ? "block" : "none";
    appCurrentPage = 1;
    renderAllExpensesTable();
}

function clearExpenseSearch() {
    const searchInput = document.getElementById("expenseSearchInput");
    if (searchInput) searchInput.value = "";
    const clearBtn = document.getElementById("searchClearBtn");
    if (clearBtn) clearBtn.style.display = "none";
    appCurrentPage = 1;
    renderAllExpensesTable();
}

function handleExpenseFilter() {
    appCurrentPage = 1;
    populateSubcategoryFilterOptions();
    renderAllExpensesTable();
}

function handleExpenseSubcategoryFilter() {
    appCurrentPage = 1;
    renderAllExpensesTable();
}

function syncAndRerenderAfterEdit() {
    const serialized = serializeExpenses(allExpenses);
    document.getElementById("inputData").value = serialized;
    saveToStorage(serialized);
    updateStorageIndicator();

    const stats = generateStatistics(filteredExpenses);
    renderOverview(stats);
    renderSummaryWidgets(stats);
    renderBudgetAlerts(allExpenses);

    renderCategoryTable(stats);
    renderMonthwiseCategoryTable(stats);
    renderMonthlyTable(stats);
    renderYearlyTable(stats);
    renderLabelTable(stats);
    renderGrowthTable(stats);
    renderAllExpensesTable();
}

function updateExpenseCategory(index, newCategory) {
    if (!allExpenses[index]) return;

    const exp = allExpenses[index];
    exp.category = newCategory;
    const validSubs = FS.getSubcategories(newCategory);
    if (!validSubs.includes(exp.subcategory)) {
        exp.subcategory = FS.detectSubcategory(exp.label, newCategory);
    }

    syncAndRerenderAfterEdit();
    const subMsg = exp.subcategory ? ` > ${exp.subcategory}` : "";
    showToast(`Updated "${exp.label}" to ${newCategory}${subMsg} and saved!`);
}

function updateExpenseSubcategory(index, newSub) {
    if (!allExpenses[index]) return;

    const exp = allExpenses[index];
    if (newSub === "__ADD_NEW__") {
        const entered = prompt(`Enter new subcategory name for "${exp.category}":`);
        if (!entered || !entered.trim()) {
            renderAllExpensesTable();
            return;
        }
        const res = FS.addSubcategory(exp.category, entered.trim());
        if (!res.ok && !res.exists) {
            showToast(res.error || "Invalid subcategory name.");
            renderAllExpensesTable();
            return;
        }
        exp.subcategory = res.name;
        renderIndexSubcatGroups();
        populateSubcategoryFilterOptions();
    } else {
        exp.subcategory = newSub;
    }

    syncAndRerenderAfterEdit();
    showToast(exp.subcategory
        ? `Updated "${exp.label}" subcategory to ${exp.subcategory}!`
        : `Cleared subcategory for "${exp.label}"`);
}

let expenseSortKey = 'date';
let expenseSortDir = 'desc';

function toggleExpenseColSort(col) {
    if (expenseSortKey === col) {
        expenseSortDir = expenseSortDir === 'asc' ? 'desc' : 'asc';
    } else {
        expenseSortKey = col;
        expenseSortDir = (col === 'date' || col === 'amount') ? 'desc' : 'asc';
    }
    appCurrentPage = 1;
    renderAllExpensesTable();
}

function updateExpenseSortHeaderUI() {
    document.querySelectorAll('#allExpensesTable thead th[data-exp-sort]').forEach(th => {
        const col = th.dataset.expSort;
        const ind = th.querySelector('.sort-indicator');
        if (expenseSortKey === col) {
            th.classList.add('st-sorted');
            if (ind) ind.textContent = expenseSortDir === 'asc' ? '▲' : '▼';
        } else {
            th.classList.remove('st-sorted');
            if (ind) ind.textContent = '⇅';
        }
    });
}

function renderAllExpensesTable() {
    const tbody = document.getElementById("allExpensesTableBody");
    const tfoot = document.getElementById("allExpensesTableFoot");
    const countBadge = document.getElementById("expenseCountBadge");
    if (!tbody) return;

    const query = (document.getElementById("expenseSearchInput")?.value || "").trim().toLowerCase();
    const catFilter = document.getElementById("expenseCategoryFilter")?.value || "ALL";
    const subFilter = document.getElementById("expenseSubcategoryFilter")?.value || "ALL";

    tbody.innerHTML = "";

    const filteredSet = new Set(filteredExpenses);
    const filteredData = [];
    let totalFilteredAmount = 0;

    allExpenses.forEach((exp, idx) => {
        if (!filteredSet.has(exp)) return;

        if (catFilter !== "ALL" && exp.category !== catFilter) {
            return;
        }

        if (subFilter === "__NONE__" && exp.subcategory) {
            return;
        } else if (subFilter !== "ALL" && subFilter !== "__NONE__" && exp.subcategory !== subFilter) {
            return;
        }

        const dd = String(exp.day).padStart(2, '0');
        const mm = String(exp.month).padStart(2, '0');
        const yy = String(exp.year).slice(-2);
        const dateStr = `${dd}/${mm}/${yy}`;
        const searchTarget = `${exp.label} ${exp.category} ${exp.subcategory || ""} ${exp.amount} ${dateStr}`.toLowerCase();

        if (query && !searchTarget.includes(query)) {
            return;
        }

        totalFilteredAmount += exp.amount;
        filteredData.push({ exp, idx, dateStr });
    });

    if (expenseSortKey) {
        const mul = expenseSortDir === 'asc' ? 1 : -1;
        filteredData.sort((a, b) => {
            if (expenseSortKey === 'date') return (FS.getExpenseDateNum(a.exp) - FS.getExpenseDateNum(b.exp)) * mul;
            if (expenseSortKey === 'amount') return (a.exp.amount - b.exp.amount) * mul;
            if (expenseSortKey === 'label') return a.exp.label.localeCompare(b.exp.label) * mul;
            if (expenseSortKey === 'category') return a.exp.category.localeCompare(b.exp.category) * mul;
            if (expenseSortKey === 'subcategory') return (a.exp.subcategory || '').localeCompare(b.exp.subcategory || '') * mul;
            return 0;
        });
    }

    updateExpenseSortHeaderUI();

    const totalFiltered = filteredData.length;
    const totalPages = Math.ceil(totalFiltered / ITEMS_PER_PAGE) || 1;
    if (appCurrentPage > totalPages) appCurrentPage = totalPages;

    const startIndex = (appCurrentPage - 1) * ITEMS_PER_PAGE;
    const endIndex = startIndex + ITEMS_PER_PAGE;
    const paginatedData = filteredData.slice(startIndex, endIndex);

    paginatedData.forEach((item, pageIdx) => {
        const { exp, idx, dateStr } = item;
        const row = document.createElement("tr");

        let labelDisplay = FS.escapeHtml(exp.label);
        if (query && exp.label.toLowerCase().includes(query)) {
            const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const regex = new RegExp(`(${escaped})`, 'gi');
            labelDisplay = labelDisplay.replace(regex, '<span class="search-highlight">$1</span>');
        }

        const catColor = FS.getCategoryColor(exp.category);

        let optionsHtml = !categories.includes(exp.category) ? `<option value="${FS.escapeHtml(exp.category)}" disabled selected>${FS.escapeHtml(exp.category)}</option>` : "";
        categories.forEach(cat => {
            const selected = cat === exp.category ? "selected" : "";
            optionsHtml += `<option value="${FS.escapeHtml(cat)}" ${selected}>${FS.escapeHtml(cat)}</option>`;
        });

        const subs = FS.getSubcategories(exp.category);
        let subOptionsHtml = `<option value="" ${!exp.subcategory ? "selected" : ""}>— None —</option>`;
        subs.forEach(sub => {
            const selected = sub === exp.subcategory ? "selected" : "";
            subOptionsHtml += `<option value="${FS.escapeHtml(sub)}" ${selected}>${FS.escapeHtml(sub)}</option>`;
        });
        subOptionsHtml += `<option value="__ADD_NEW__">➕ Add New...</option>`;

        row.innerHTML = `
            <td style="color: var(--text-muted); font-size: 0.8rem;">${startIndex + pageIdx + 1}</td>
            <td><span class="table-date-badge">${FS.escapeHtml(dateStr)}</span></td>
            <td style="font-weight: 500;">${labelDisplay}</td>
            <td class="table-amount">₹${exp.amount.toLocaleString()}</td>
            <td>
                <select class="cat-select" onchange="updateExpenseCategory(${idx}, this.value)" style="border-left: 3px solid ${catColor};">
                    ${optionsHtml}
                </select>
            </td>
            <td>
                <select class="subcat-select" onchange="updateExpenseSubcategory(${idx}, this.value)">
                    ${subOptionsHtml}
                </select>
            </td>
        `;

        tbody.appendChild(row);
    });

    if (countBadge) {
        countBadge.innerHTML = `Found <strong>${totalFiltered.toLocaleString()}</strong> matching expenses (₹${totalFilteredAmount.toLocaleString()})`;
    }

    if (tfoot) {
        if (totalFiltered > 0) {
            const isFiltered = Boolean(query) || catFilter !== "ALL" || subFilter !== "ALL" || filteredExpenses.length !== allExpenses.length;
            const label = isFiltered ? "Total (Filtered)" : "Total";
            tfoot.innerHTML = `
                <tr class="table-total-row">
                    <td></td>
                    <td colspan="2"><strong>${label} (${totalFiltered.toLocaleString()} expense${totalFiltered === 1 ? "" : "s"})</strong></td>
                    <td class="table-amount"><strong>₹${totalFilteredAmount.toLocaleString()}</strong></td>
                    <td colspan="2"></td>
                </tr>
            `;
        } else {
            tfoot.innerHTML = "";
        }
    }

    const paginationDiv = document.getElementById("expensePagination");
    if (paginationDiv) {
        if (totalFiltered > ITEMS_PER_PAGE) {
            paginationDiv.style.display = "flex";
            document.getElementById("pageInfo").textContent = `Page ${appCurrentPage} of ${totalPages}`;
            document.getElementById("prevPageBtn").disabled = appCurrentPage === 1;
            document.getElementById("nextPageBtn").disabled = appCurrentPage === totalPages;
        } else {
            paginationDiv.style.display = "none";
        }
    }

    if (totalFiltered === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6" style="text-align: center; padding: 24px; color: var(--text-muted);">
                    No expenses found matching your filter.
                </td>
            </tr>
        `;
    }
}

// Auto-restore saved data on page load and run analysis
document.addEventListener('DOMContentLoaded', async () => {
    populateCategoryFilterOptions();
    populateSubcategoryFilterOptions();
    renderIndexSubcatGroups();

    const ta = document.getElementById('inputData');
    if (ta) {
        ta.addEventListener('input', updateInputLineCount);
        ta.addEventListener('paste', () => setTimeout(updateInputLineCount, 10));
    }

    const saved = await FS.loadExpensesTextAsync();
    if (saved && saved.trim()) {
        ta.value = saved;
        updateInputLineCount();
        const lineCount = saved.trim().split(/\r?\n/).filter(l => l.trim()).length;
        updateStorageIndicator(lineCount);
        startAnalysis(false);
        showToast('📦 Restored ' + lineCount.toLocaleString() + ' expenses from memory');
    } else {
        updateInputLineCount();
        updateStorageIndicator(0);
    }
});

