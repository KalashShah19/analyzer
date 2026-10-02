// =============================================
//  Personal Finance Analyzer — Enhanced
// =============================================

// ---- Category Definitions ----
// Order matters: more specific categories are checked first.
const categories = [
    "Food", "Football", "Fuel", "Bills", "Travel",
    "Entertainment", "Shopping", "Gadgets", "Shokh",
    "Chocolates", "Miscellaneous"
];

const categoryColors = {
    "Food": "orange",
    "Football": "cyan",
    "Shokh": "deepskyblue",
    "Entertainment": "yellow",
    "Gadgets": "lime",
    "Fuel": "#FF9F43",
    "Bills": "red",
    "Shopping": "#A29BFE",
    "Chocolates": "violet",
    "Travel": "hotpink",
    "Miscellaneous": "white"
};

// Keywords per category — checked in this order, first match wins.
const categoryKeywords = {
    "Football": ["football", "turf", "jersey", "shin guard", "boots", "studs", "soccer"],
    "Chocolates": ["chocolate", "chocos", "kitkat", "oreo", "biscuit", "cookies", "brownie"],
    "Fuel": ["petrol", "diesel", "fuel", "cng"],
    "Bills": ["bill", "recharge", "electricity", "electric", "wifi", "internet", "rent", "emi", "insurance", "premium", "maintenance", "repair", "mummy", "papa", "society", "airtel", "jio", "gtpl", "fees"],
    "Travel": ["ticket", "train", "pass", "rickshaw", "rikshaw", "flight", "cab", "travel", "trip", "booking", "toll", "parking", "fastag", "irctc"],
    "Gadgets": ["phone", "mobile", "laptop", "earphones", "headphones", "charger", "cable", "adapter", "gadget", "electronic", "screen guard", "mouse", "keyboard", "speaker", "powerbank", "pendrive", "tablet", "smartwatch", "camera", "tripod", "airpods", "neckband", "tws"],
    "Entertainment": ["movie", "gaming", "movie", "theatre", "concert", "arcade", "game", "game zone"],
    "Shokh": ["perfume", "glove", "keychain", "shokh", "bag"],
    "Shopping": ["clothes", "shirt", "tshirt", "t-shirt", "jeans", "shoes", "sneakers", "shopping", "dress", "kurta", "blazer", "jacket", "shorts", "hoodie", "sweater", "socks", "slippers", "sandals", "zara", "myntra", "flipkart", "ajio", "nykaa", "watch", "dmart"],
    "Food": ["pizza", "burger", "restaurant", "food", "lunch", "dinner", "breakfast", "snack", "pav bhaji", "vada pav", "vadapav", "samosa", "tea", "coffee", "juice", "dosa", "idli", "meal", "maggi", "noodles", "sandwich", "ice cream", "icecream", "cold drink", "cold drinks", "milkshake", "cake", "bakery", "sweets", "pani puri", "momos", "fries", "pasta", "manchurian", "soup", "lassi", "puff", "dabeli", "poha", "kachori", "jalebi", "zomato", "swiggy", "frankie", "chinese", "fried rice", "spring roll"],
    "Miscellaneous": []
};

// ---- Global State ----
let allExpenses = [];
let filteredExpenses = [];
let trendChartInstance = null;
let categoryChartInstance = null;

// ========================================================
//  PARSING
// ========================================================

function parseExpenses(inputText) {
    const lines = inputText.split('\n');
    // With category: "200 - pizza, Food (21/02/25)"
    const withCatPattern = /^\s*(\d+(?:\.\d+)?)\s*-\s*([^,]+),\s*([^()]+)\s*\(\s*(\d{2})\/(\d{2})\/(\d{2})\s*\)\s*$/;
    // Without category: "200 - pizza (21/02/25)"
    const withoutCatPattern = /^\s*(\d+(?:\.\d+)?)\s*-\s*([^()]+)\s*\(\s*(\d{2})\/(\d{2})\/(\d{2})\s*\)\s*$/;
    const expenses = [];

    for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;

        // Try with-category first
        let match = trimmed.match(withCatPattern);
        if (match) {
            expenses.push({
                amount: parseFloat(match[1]),
                label: match[2].trim(),
                category: match[3].trim(),
                day: parseInt(match[4]),
                month: parseInt(match[5]),
                year: 2000 + parseInt(match[6]),
                raw: trimmed
            });
            continue;
        }

        // Try without-category
        match = trimmed.match(withoutCatPattern);
        if (match) {
            const label = match[2].trim();
            expenses.push({
                amount: parseFloat(match[1]),
                label: label,
                category: detectCategory(label), // null if no match
                day: parseInt(match[3]),
                month: parseInt(match[4]),
                year: 2000 + parseInt(match[5]),
                raw: trimmed
            });
        }
    }

    return expenses;
}

function detectCategory(text) {
    const lower = text.toLowerCase();

    for (const [category, keywords] of Object.entries(categoryKeywords)) {
        if (category === "Miscellaneous") continue;
        for (const keyword of keywords) {
            if (lower.includes(keyword)) {
                return category;
            }
        }
    }
    return null; // no match — will prompt user
}

// ========================================================
//  SERIALIZATION & STORAGE HELPER
// ========================================================

function serializeExpenses(expenses) {
    return expenses.map(e => {
        const dd = String(e.day).padStart(2, '0');
        const mm = String(e.month).padStart(2, '0');
        const yy = String(e.year).slice(-2);
        return `${e.amount} - ${e.label}, ${e.category} (${dd}/${mm}/${yy})`;
    }).join('\n');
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
            for (let i = 0; i < uniqueKeys.length; i++) {
                const group = uniqueGroups[uniqueKeys[i]];

                // Temporarily alter the raw text just for the preview to show it applies to multiple
                const originalRaw = group[0].raw;
                if (group.length > 1) {
                    group[0].raw = `${originalRaw}   (x${group.length} duplicates)`;
                }

                const chosen = await promptCategory(group[0], i + 1, uniqueKeys.length);

                // Revert raw text back and apply category to all duplicates
                group[0].raw = originalRaw;
                group.forEach(e => e.category = chosen);
            }
        }

        allExpenses = expenses;
        filteredExpenses = [...expenses];

        // Format categorized lines and persist to storage
        const serialized = serializeExpenses(expenses);
        document.getElementById("inputData").value = serialized;
        saveToStorage(serialized);
        updateStorageIndicator();

        populateCategoryFilterOptions();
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
        const preview = document.getElementById("expensePreview");
        const progress = document.getElementById("modalProgress");
        const grid = document.getElementById("categoryGrid");

        preview.textContent = expense.raw;
        progress.textContent = `${current} of ${total}`;

        grid.innerHTML = "";
        categories.forEach(cat => {
            const btn = document.createElement("button");
            btn.className = "category-btn";
            btn.textContent = cat;
            const color = categoryColors[cat] || "#95A5A6";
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
                modal.classList.remove("active");
                resolve(cat);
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

    const dates = allExpenses.map(e => new Date(e.year, e.month - 1, e.day));
    const minDate = new Date(Math.min(...dates));
    const maxDate = new Date(Math.max(...dates));

    document.getElementById("dateFrom").value = toInputDate(minDate);
    document.getElementById("dateTo").value = toInputDate(maxDate);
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

    const fromDate = new Date(from);
    const toDate = new Date(to);
    toDate.setHours(23, 59, 59);

    filteredExpenses = allExpenses.filter(e => {
        const d = new Date(e.year, e.month - 1, e.day);
        return d >= fromDate && d <= toDate;
    });

    if (filteredExpenses.length === 0) {
        showToast("No expenses found in the selected date range.");
        return;
    }

    document.getElementById("filterInfo").textContent =
        `Showing ${filteredExpenses.length} of ${allExpenses.length} transactions`;
    document.getElementById("filterInfo").style.display = "inline";

    renderResults();
    showToast(`Filtered: ${filteredExpenses.length} transactions`);
}

function clearFilter() {
    filteredExpenses = [...allExpenses];
    setDateRangeDefaults();
    document.getElementById("filterInfo").style.display = "none";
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
    const allAmounts = [];

    expenses.forEach(exp => {
        const { amount, label, category, month, year } = exp;
        allAmounts.push(amount);

        // Monthly
        const monthKey = `${year}-${String(month).padStart(2, '0')}`;
        if (!monthlyStats[monthKey]) monthlyStats[monthKey] = [];
        monthlyStats[monthKey].push(amount);

        // Yearly
        if (!yearlyStats[year]) yearlyStats[year] = [];
        yearlyStats[year].push(amount);

        // Label
        if (!labelStats[label]) labelStats[label] = [];
        labelStats[label].push(amount);

        // Category
        if (!categoryStats[category]) {
            categoryStats[category] = { amounts: [], monthly: {}, yearly: {} };
        }
        categoryStats[category].amounts.push(amount);
        if (!categoryStats[category].monthly[monthKey]) categoryStats[category].monthly[monthKey] = 0;
        categoryStats[category].monthly[monthKey] += amount;
        if (!categoryStats[category].yearly[year]) categoryStats[category].yearly[year] = 0;
        categoryStats[category].yearly[year] += amount;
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
        monthlyGrowth
    };
}

// ========================================================
//  RENDERING
// ========================================================

function renderResults() {
    const stats = generateStatistics(filteredExpenses);
    renderOverview(stats);
    renderSummaryWidgets(stats);

    // Charts are optional — skip gracefully if Chart.js failed to load
    try {
        renderCharts(stats);
    } catch (e) {
        console.warn("Charts could not render (Chart.js may not be loaded):", e.message);
    }

    renderAllExpensesTable();
    renderCategoryTable(stats);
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

// ---- Charts ----
function renderCharts(stats) {
    // Skip if Chart.js is not available (CDN failed to load)
    if (typeof Chart === "undefined") {
        console.warn("Chart.js not loaded — skipping charts.");
        document.querySelectorAll(".chart-card").forEach(el => {
            el.style.display = "none";
        });
        return;
    }

    // Destroy old instances
    if (trendChartInstance) trendChartInstance.destroy();
    if (categoryChartInstance) categoryChartInstance.destroy();

    // --- Trend Line Chart ---
    const sortedMonths = Object.keys(stats.monthlyStats).sort();
    const monthlyTotals = sortedMonths.map(m =>
        stats.monthlyStats[m].reduce((a, b) => a + b, 0)
    );

    const trendCtx = document.getElementById("trendChart").getContext("2d");
    trendChartInstance = new Chart(trendCtx, {
        type: "line",
        data: {
            labels: sortedMonths,
            datasets: [{
                label: "Monthly Total",
                data: monthlyTotals,
                borderColor: "#667eea",
                backgroundColor: createGradient(trendCtx, "rgba(102,126,234,0.25)", "rgba(102,126,234,0.01)"),
                fill: true,
                tension: 0.4,
                pointBackgroundColor: "#667eea",
                pointBorderColor: "#1a1a2e",
                pointBorderWidth: 2,
                pointRadius: 5,
                pointHoverRadius: 8,
                borderWidth: 3
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            interaction: { mode: "index", intersect: false },
            plugins: {
                legend: {
                    labels: {
                        color: "#9d9db5",
                        font: { family: "'Inter', sans-serif", size: 12 }
                    }
                },
                tooltip: {
                    backgroundColor: "rgba(17,17,40,0.95)",
                    titleColor: "#fff",
                    bodyColor: "#9d9db5",
                    borderColor: "rgba(255,255,255,0.1)",
                    borderWidth: 1,
                    cornerRadius: 8,
                    padding: 12,
                    callbacks: {
                        label: ctx => `₹${ctx.parsed.y.toLocaleString()}`
                    }
                }
            },
            scales: {
                x: {
                    ticks: { color: "#5f5f78", font: { family: "'Inter', sans-serif", size: 11 } },
                    grid: { color: "rgba(255,255,255,0.03)" }
                },
                y: {
                    ticks: {
                        color: "#5f5f78",
                        font: { family: "'Inter', sans-serif", size: 11 },
                        callback: v => '₹' + v.toLocaleString()
                    },
                    grid: { color: "rgba(255,255,255,0.03)" }
                }
            }
        }
    });

    // --- Category Doughnut Chart ---
    const catLabels = Object.keys(stats.categoryStats);
    const catTotals = catLabels.map(c =>
        stats.categoryStats[c].amounts.reduce((a, b) => a + b, 0)
    );
    const catColors = catLabels.map(c => categoryColors[c] || "#95A5A6");

    const catCtx = document.getElementById("categoryChart").getContext("2d");
    categoryChartInstance = new Chart(catCtx, {
        type: "doughnut",
        data: {
            labels: catLabels,
            datasets: [{
                data: catTotals,
                backgroundColor: catColors,
                borderColor: "#111128",
                borderWidth: 3,
                hoverOffset: 10
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            cutout: "62%",
            plugins: {
                legend: {
                    position: "bottom",
                    labels: {
                        color: "#9d9db5",
                        font: { family: "'Inter', sans-serif", size: 12 },
                        padding: 16,
                        usePointStyle: true,
                        pointStyle: "circle"
                    }
                },
                tooltip: {
                    backgroundColor: "rgba(17,17,40,0.95)",
                    titleColor: "#fff",
                    bodyColor: "#9d9db5",
                    borderColor: "rgba(255,255,255,0.1)",
                    borderWidth: 1,
                    cornerRadius: 8,
                    padding: 12,
                    callbacks: {
                        label: ctx => {
                            const total = ctx.dataset.data.reduce((a, b) => a + b, 0);
                            const pct = ((ctx.parsed / total) * 100).toFixed(1);
                            return ` ${ctx.label}: ₹${ctx.parsed.toLocaleString()} (${pct}%)`;
                        }
                    }
                }
            }
        }
    });
}

function createGradient(ctx, colorTop, colorBottom) {
    const gradient = ctx.createLinearGradient(0, 0, 0, 320);
    gradient.addColorStop(0, colorTop);
    gradient.addColorStop(1, colorBottom);
    return gradient;
}

// ---- Category Table ----
function renderCategoryTable(stats) {
    const container = document.getElementById("categoryStats");
    const entries = Object.entries(stats.categoryStats)
        .map(([cat, data]) => {
            const sum = data.amounts.reduce((a, b) => a + b, 0);
            return { cat, sum, data };
        })
        .sort((a, b) => b.sum - a.sum);

    let html = `<table class="stats-table">
        <thead><tr>
            <th>Category</th><th>Total</th><th>Transactions</th><th>Max</th><th>Min</th><th>Average</th>
        </tr></thead><tbody>`;

    entries.forEach(({ cat, sum, data }) => {
        const max = Math.max(...data.amounts);
        const min = Math.min(...data.amounts);
        const avg = (sum / data.amounts.length).toFixed(0);
        const color = categoryColors[cat] || "#95A5A6";

        html += `<tr>
            <td><span class="cat-badge" style="background:${color}18;color:${color};">${cat}</span></td>
            <td>₹${sum.toLocaleString()}</td>
            <td>${data.amounts.length}</td>
            <td>₹${max.toLocaleString()}</td>
            <td>₹${min.toLocaleString()}</td>
            <td>₹${avg}</td>
        </tr>`;
    });

    html += `</tbody></table>`;
    container.innerHTML = html;
}

// ---- Monthly Table ----
function renderMonthlyTable(stats) {
    const container = document.getElementById("monthlyStats");
    const months = Object.keys(stats.monthlyStats).sort();

    let html = `<table class="stats-table">
        <thead><tr><th>Month</th><th>Total</th><th>Transactions</th><th>Max</th><th>Min</th></tr></thead><tbody>`;

    months.forEach(month => {
        const amounts = stats.monthlyStats[month];
        const sum = amounts.reduce((a, b) => a + b, 0);
        html += `<tr>
            <td>${month}</td>
            <td>₹${sum.toLocaleString()}</td>
            <td>${amounts.length}</td>
            <td>₹${Math.max(...amounts).toLocaleString()}</td>
            <td>₹${Math.min(...amounts).toLocaleString()}</td>
        </tr>`;
    });

    html += `</tbody></table>`;
    container.innerHTML = html;
}

// ---- Yearly Table ----
function renderYearlyTable(stats) {
    const container = document.getElementById("yearlyStats");
    const years = Object.keys(stats.yearlyStats).sort();

    let html = `<table class="stats-table">
        <thead><tr><th>Year</th><th>Total</th><th>Transactions</th><th>Max</th><th>Min</th></tr></thead><tbody>`;

    years.forEach(year => {
        const amounts = stats.yearlyStats[year];
        const sum = amounts.reduce((a, b) => a + b, 0);
        html += `<tr>
            <td>${year}</td>
            <td>₹${sum.toLocaleString()}</td>
            <td>${amounts.length}</td>
            <td>₹${Math.max(...amounts).toLocaleString()}</td>
            <td>₹${Math.min(...amounts).toLocaleString()}</td>
        </tr>`;
    });

    html += `</tbody></table>`;
    container.innerHTML = html;
}

// ---- Label Table ----
function renderLabelTable(stats) {
    const container = document.getElementById("labelStats");
    const sorted = Object.entries(stats.labelStats)
        .map(([label, amounts]) => ({
            label,
            sum: amounts.reduce((a, b) => a + b, 0),
            count: amounts.length,
            max: Math.max(...amounts),
            min: Math.min(...amounts),
            avg: (amounts.reduce((a, b) => a + b, 0) / amounts.length).toFixed(0)
        }))
        .sort((a, b) => b.sum - a.sum);

    let html = `<table class="stats-table">
        <thead><tr><th>Label</th><th>Total</th><th>Count</th><th>Max</th><th>Min</th><th>Average</th></tr></thead><tbody>`;

    sorted.forEach(({ label, sum, count, max, min, avg }) => {
        html += `<tr>
            <td>${label}</td>
            <td>₹${sum.toLocaleString()}</td>
            <td>${count}</td>
            <td>₹${max.toLocaleString()}</td>
            <td>₹${min.toLocaleString()}</td>
            <td>₹${avg}</td>
        </tr>`;
    });

    html += `</tbody></table>`;
    container.innerHTML = html;
}

// ---- Growth Table ----
function renderGrowthTable(stats) {
    const container = document.getElementById("growthStats");
    const months = Object.keys(stats.monthlyGrowth).sort();

    if (months.length === 0) {
        container.innerHTML = `<p style="color:#5f5f78;padding:16px 0;font-size:14px;">
            Not enough months to calculate growth trends.</p>`;
        return;
    }

    let html = `<table class="stats-table">
        <thead><tr><th>Month</th><th>Growth</th></tr></thead><tbody>`;

    months.forEach(month => {
        const growth = stats.monthlyGrowth[month];
        let cls, arrow;

        if (growth > 0) {
            cls = "growth-up";       // red — spending increased
            arrow = "▲";
        } else if (growth < 0) {
            cls = "growth-down";     // green — spending decreased
            arrow = "▼";
        } else {
            cls = "growth-neutral";
            arrow = "—";
        }

        html += `<tr>
            <td>${month}</td>
            <td class="${cls}">${arrow} ${Math.abs(growth).toFixed(2)}%</td>
        </tr>`;
    });

    html += `</tbody></table>`;
    container.innerHTML = html;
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

// ========================================================
//  LOCAL STORAGE — PERSIST DATA ACROSS SESSIONS & PAGES
// ========================================================

const STORAGE_KEY = 'analyzer_expenses_data';

function saveToStorage(rawText) {
    try {
        localStorage.setItem(STORAGE_KEY, rawText);
    } catch (e) {
        console.warn('Could not save to localStorage:', e);
    }
}

function loadFromStorage() {
    try {
        return localStorage.getItem(STORAGE_KEY) || '';
    } catch (e) {
        console.warn('Could not read from localStorage:', e);
        return '';
    }
}

function clearStorage() {
    try {
        localStorage.removeItem(STORAGE_KEY);
        document.getElementById('inputData').value = '';
        document.getElementById('resultsSection').style.display = 'none';
        allExpenses = [];
        filteredExpenses = [];
        updateStorageIndicator();
        showToast('Saved data cleared');
    } catch (e) {
        console.warn('Could not clear localStorage:', e);
    }
}

function updateStorageIndicator() {
    const indicator = document.getElementById('storageIndicator');
    if (!indicator) return;

    const data = loadFromStorage();
    if (data.trim()) {
        const lineCount = data.trim().split('\n').filter(l => l.trim()).length;
        indicator.innerHTML = `<span>📦 <strong>${lineCount}</strong> expenses saved in memory</span> <button type="button" onclick="clearStorage();">Clear</button>`;
        indicator.style.display = 'flex';
    } else {
        indicator.style.display = 'none';
    }
}

// ========================================================
//  ALL EXPENSES TABLE & CATEGORY MANAGER
// ========================================================

let appCurrentPage = 1;
const ITEMS_PER_PAGE = 50;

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
    if (!filterSelect) return;

    filterSelect.innerHTML = '<option value="ALL">All Categories</option>';
    categories.forEach(cat => {
        const opt = document.createElement("option");
        opt.value = cat;
        opt.textContent = cat;
        filterSelect.appendChild(opt);
    });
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
    renderAllExpensesTable();
}

function updateExpenseCategory(index, newCategory) {
    if (!allExpenses[index]) return;

    const oldCat = allExpenses[index].category;
    allExpenses[index].category = newCategory;

    // Keep filteredExpenses in sync
    const matchingFiltered = filteredExpenses.find(e =>
        e === allExpenses[index] ||
        (e.label === allExpenses[index].label && e.amount === allExpenses[index].amount && e.day === allExpenses[index].day && e.month === allExpenses[index].month && e.year === allExpenses[index].year)
    );
    if (matchingFiltered) {
        matchingFiltered.category = newCategory;
    }

    // Update raw string and persist to localStorage
    const serialized = serializeExpenses(allExpenses);
    document.getElementById("inputData").value = serialized;
    saveToStorage(serialized);
    updateStorageIndicator();

    // Re-render statistics, overview cards, and charts with the updated category
    const stats = generateStatistics(filteredExpenses);
    renderOverview(stats);

    try {
        renderCharts(stats);
    } catch (e) {
        console.warn("Could not re-render charts:", e.message);
    }

    renderCategoryTable(stats);
    renderMonthlyTable(stats);
    renderYearlyTable(stats);
    renderLabelTable(stats);
    renderGrowthTable(stats);

    // Re-render the table preserving current search query
    renderAllExpensesTable();

    showToast(`Updated "${allExpenses[index].label}" to ${newCategory} and saved!`);
}

function renderAllExpensesTable() {
    const tbody = document.getElementById("allExpensesTableBody");
    const countBadge = document.getElementById("expenseCountBadge");
    if (!tbody) return;

    const query = (document.getElementById("expenseSearchInput")?.value || "").trim().toLowerCase();
    const catFilter = document.getElementById("expenseCategoryFilter")?.value || "ALL";

    tbody.innerHTML = "";

    let displayedCount = 0;
    let totalShownAmount = 0;

    let filteredData = [];

    allExpenses.forEach((exp, idx) => {
        // Filter by category
        if (catFilter !== "ALL" && exp.category !== catFilter) {
            return;
        }

        // Filter by search query
        const dd = String(exp.day).padStart(2, '0');
        const mm = String(exp.month).padStart(2, '0');
        const yy = String(exp.year).slice(-2);
        const dateStr = `${dd}/${mm}/${yy}`;
        const searchTarget = `${exp.label} ${exp.category} ${exp.amount} ${dateStr}`.toLowerCase();

        if (query && !searchTarget.includes(query)) {
            return;
        }

        filteredData.push({ exp, idx, dateStr });
    });

    const totalFiltered = filteredData.length;
    const totalPages = Math.ceil(totalFiltered / ITEMS_PER_PAGE) || 1;
    if (appCurrentPage > totalPages) appCurrentPage = totalPages;

    const startIndex = (appCurrentPage - 1) * ITEMS_PER_PAGE;
    const endIndex = startIndex + ITEMS_PER_PAGE;
    const paginatedData = filteredData.slice(startIndex, endIndex);

    paginatedData.forEach(item => {
        const { exp, idx, dateStr } = item;
        displayedCount++;
        totalShownAmount += exp.amount;

        const row = document.createElement("tr");

        // Format label with highlight if search matched
        let labelDisplay = exp.label;
        if (query && exp.label.toLowerCase().includes(query)) {
            const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const regex = new RegExp(`(${escaped})`, 'gi');
            labelDisplay = exp.label.replace(regex, '<span class="search-highlight">$1</span>');
        }

        const catColor = categoryColors[exp.category] || "#95A5A6";

        // Category dropdown options
        let optionsHtml = "";
        categories.forEach(cat => {
            const selected = cat === exp.category ? "selected" : "";
            optionsHtml += `<option value="${cat}" ${selected}>${cat}</option>`;
        });

        row.innerHTML = `
            <td style="color: var(--text-muted); font-size: 0.8rem;">${idx + 1}</td>
            <td><span class="table-date-badge">${dateStr}</span></td>
            <td style="font-weight: 500;">${labelDisplay}</td>
            <td class="table-amount">₹${exp.amount.toLocaleString()}</td>
            <td>
                <select class="cat-select" onchange="updateExpenseCategory(${idx}, this.value)" style="border-left: 3px solid ${catColor};">
                    ${optionsHtml}
                </select>
            </td>
        `;

        tbody.appendChild(row);
    });

    if (countBadge) {
        countBadge.innerHTML = `Found <strong>${totalFiltered}</strong> matching expenses`;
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
                <td colspan="5" style="text-align: center; padding: 24px; color: var(--text-muted);">
                    No expenses found matching your filter.
                </td>
            </tr>
        `;
    }
}

// Auto-restore saved data on page load and run analysis
document.addEventListener('DOMContentLoaded', () => {
    populateCategoryFilterOptions();
    const saved = loadFromStorage();
    if (saved.trim()) {
        document.getElementById('inputData').value = saved;
        updateStorageIndicator();
        // Automatically run analysis to restore charts and statistics
        startAnalysis(false);
        showToast('📦 Restored ' + saved.trim().split('\n').filter(l => l.trim()).length + ' expenses from memory');
    } else {
        updateStorageIndicator();
    }
});

