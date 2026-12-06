// =============================================
//  Visual Reports & Analytics Charts (reports.js)
// =============================================

const FS = window.FinanceStore;

let allExpenses = [];
let filteredExpenses = [];
const chartInstances = {};

const COMMON_TOOLTIP = {
    backgroundColor: "rgba(17,17,40,0.95)",
    titleColor: "#fff",
    bodyColor: "#d0d0e5",
    borderColor: "rgba(255,255,255,0.12)",
    borderWidth: 1,
    cornerRadius: 8,
    padding: 12
};

// =============================================
//  INIT
// =============================================

document.addEventListener('DOMContentLoaded', async () => {
    const saved = await FS.loadExpensesTextAsync();
    allExpenses = FS.parseExpenses(saved, { fallbackUncategorized: true });

    if (allExpenses.length === 0) {
        document.getElementById('reportsEmptyState').style.display = 'block';
        document.getElementById('reportsDashboard').style.display = 'none';
        return;
    }

    document.getElementById('reportsEmptyState').style.display = 'none';
    document.getElementById('reportsDashboard').style.display = 'block';

    populateCategoryDropdowns();
    setDefaultDateRange();
    setDefaultBudgetMonth();

    filteredExpenses = [...allExpenses];
    renderAllReports();
});

function populateCategoryDropdowns() {
    const catFilter = document.getElementById('repCatFilter');
    const subChartCat = document.getElementById('subcatChartCategorySelect');

    if (catFilter) {
        catFilter.innerHTML = '<option value="ALL">All Categories</option>';
        FS.CATEGORIES.forEach(c => {
            const opt = document.createElement('option');
            opt.value = c;
            opt.textContent = c;
            catFilter.appendChild(opt);
        });
    }

    if (subChartCat) {
        subChartCat.innerHTML = '<option value="ALL">All Subcategories</option>';
        const map = FS.getSubcategoriesMap();
        FS.CATEGORIES.forEach(c => {
            if ((map[c] || []).length > 0) {
                const opt = document.createElement('option');
                opt.value = c;
                opt.textContent = c;
                subChartCat.appendChild(opt);
            }
        });
    }
}

function setDefaultDateRange() {
    if (allExpenses.length === 0) return;
    let minExp = allExpenses[0];
    let maxExp = allExpenses[0];
    let minNum = FS.getExpenseDateNum(minExp);
    let maxNum = minNum;

    for (let i = 1; i < allExpenses.length; i++) {
        const n = FS.getExpenseDateNum(allExpenses[i]);
        if (n < minNum) { minNum = n; minExp = allExpenses[i]; }
        if (n > maxNum) { maxNum = n; maxExp = allExpenses[i]; }
    }

    document.getElementById('repDateFrom').value = formatInputDate(minExp);
    document.getElementById('repDateTo').value = formatInputDate(maxExp);
}

function setDefaultBudgetMonth() {
    const input = document.getElementById('budgetChartMonth');
    if (!input) return;
    const months = Array.from(new Set(allExpenses.map(e => `${e.year}-${String(e.month).padStart(2, '0')}`))).sort();
    if (months.length > 0) {
        input.value = months[months.length - 1];
    } else {
        const now = new Date();
        input.value = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    }
}

function formatInputDate(e) {
    return `${e.year}-${String(e.month).padStart(2, '0')}-${String(e.day).padStart(2, '0')}`;
}

function applyReportFilters() {
    const fromVal = document.getElementById('repDateFrom').value;
    const toVal = document.getElementById('repDateTo').value;
    const catVal = document.getElementById('repCatFilter').value;

    const fromNum = FS.parseLocalDateInput(fromVal);
    const toNum = FS.parseLocalDateInput(toVal);

    filteredExpenses = allExpenses.filter(e => {
        const dNum = FS.getExpenseDateNum(e);
        if (fromNum && dNum < fromNum) return false;
        if (toNum && dNum > toNum) return false;
        if (catVal !== 'ALL' && e.category !== catVal) return false;
        return true;
    });

    const infoEl = document.getElementById('repFilterInfo');
    if (filteredExpenses.length !== allExpenses.length) {
        infoEl.textContent = `Showing ${filteredExpenses.length.toLocaleString()} of ${allExpenses.length.toLocaleString()} expenses`;
        infoEl.style.display = 'inline';
    } else {
        infoEl.style.display = 'none';
    }

    renderAllReports();
}

function resetReportFilters() {
    setDefaultDateRange();
    document.getElementById('repCatFilter').value = 'ALL';
    document.getElementById('repFilterInfo').style.display = 'none';
    filteredExpenses = [...allExpenses];
    renderAllReports();
    FS.showToast("Report filters reset");
}

// =============================================
//  KPI OVERVIEW & MASTER RENDER
// =============================================

function destroyChart(key) {
    if (chartInstances[key]) {
        chartInstances[key].destroy();
        delete chartInstances[key];
    }
}

function renderAllReports() {
    renderReportOverview();

    if (typeof Chart === 'undefined') {
        document.getElementById('chartOfflineNotice').style.display = 'block';
        return;
    }
    document.getElementById('chartOfflineNotice').style.display = 'none';

    renderTrendChart();
    renderCategoryDoughnutChart();
    renderMonthlyStackedChart();
    renderSubcategoryChart();
    renderDayOfWeekChart();
    renderTopLabelsChart();
    renderBudgetVsActualChart();
}

function renderReportOverview() {
    const grid = document.getElementById('reportsOverviewGrid');
    if (!grid) return;

    const total = filteredExpenses.reduce((s, e) => s + e.amount, 0);
    const monthlyTotals = {};
    const catSet = new Set();

    filteredExpenses.forEach(e => {
        const mKey = `${e.year}-${String(e.month).padStart(2, '0')}`;
        monthlyTotals[mKey] = (monthlyTotals[mKey] || 0) + e.amount;
        catSet.add(e.category);
    });

    const monthKeys = Object.keys(monthlyTotals);
    const avgMonthly = monthKeys.length > 0 ? total / monthKeys.length : 0;

    let peakMonth = '—';
    let peakAmount = 0;
    for (const [m, amt] of Object.entries(monthlyTotals)) {
        if (amt > peakAmount) {
            peakAmount = amt;
            peakMonth = m;
        }
    }

    const avgTxn = filteredExpenses.length > 0 ? total / filteredExpenses.length : 0;

    grid.innerHTML = `
        <div class="overview-card">
            <div class="icon">💰</div>
            <div class="value" style="color: #667eea;">₹${total.toLocaleString()}</div>
            <div class="label">Total Spending (${filteredExpenses.length.toLocaleString()} txns)</div>
        </div>
        <div class="overview-card">
            <div class="icon">📅</div>
            <div class="value" style="color: #feca57;">₹${Math.round(avgMonthly).toLocaleString()}</div>
            <div class="label">Avg Monthly Spend (${monthKeys.length} mo)</div>
        </div>
        <div class="overview-card">
            <div class="icon">🔥</div>
            <div class="value" style="color: #ff6b6b; font-size: 1.35rem;">${peakMonth}</div>
            <div class="label">Peak Month (₹${peakAmount.toLocaleString()})</div>
        </div>
        <div class="overview-card">
            <div class="icon">🧾</div>
            <div class="value" style="color: #4ecb71;">₹${Math.round(avgTxn).toLocaleString()}</div>
            <div class="label">Avg per Transaction (${catSet.size} cats)</div>
        </div>
    `;
}

// =============================================
//  1. MONTHLY TREND + 3-MONTH MOVING AVG
// =============================================

function renderTrendChart() {
    destroyChart('trend');
    const monthlyMap = {};
    filteredExpenses.forEach(e => {
        const mKey = `${e.year}-${String(e.month).padStart(2, '0')}`;
        monthlyMap[mKey] = (monthlyMap[mKey] || 0) + e.amount;
    });

    const labels = Object.keys(monthlyMap).sort();
    const totals = labels.map(m => monthlyMap[m]);
    const movingAvg = totals.map((_, idx) => {
        const start = Math.max(0, idx - 2);
        const slice = totals.slice(start, idx + 1);
        return Math.round(slice.reduce((a, b) => a + b, 0) / slice.length);
    });

    const ctx = document.getElementById('trendChart').getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 300);
    grad.addColorStop(0, "rgba(102,126,234,0.28)");
    grad.addColorStop(1, "rgba(102,126,234,0.01)");

    chartInstances.trend = new Chart(ctx, {
        type: 'line',
        data: {
            labels,
            datasets: [
                {
                    label: 'Monthly Total',
                    data: totals,
                    borderColor: '#667eea',
                    backgroundColor: grad,
                    fill: true,
                    tension: 0.35,
                    pointBackgroundColor: '#667eea',
                    pointBorderColor: '#1a1a2e',
                    pointBorderWidth: 2,
                    pointRadius: 4,
                    pointHoverRadius: 7,
                    borderWidth: 3
                },
                {
                    label: '3-Month Moving Avg',
                    data: movingAvg,
                    borderColor: '#feca57',
                    borderDash: [6, 4],
                    fill: false,
                    tension: 0.35,
                    pointRadius: 0,
                    borderWidth: 2
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            plugins: {
                legend: { labels: { color: '#9d9db5', font: { family: "'Inter', sans-serif", size: 12 } } },
                tooltip: {
                    ...COMMON_TOOLTIP,
                    callbacks: { label: c => ` ${c.dataset.label}: ₹${c.parsed.y.toLocaleString()}` }
                }
            },
            scales: {
                x: { ticks: { color: '#8a8aa5', font: { size: 11 } }, grid: { color: 'rgba(255,255,255,0.04)' } },
                y: {
                    ticks: { color: '#8a8aa5', font: { size: 11 }, callback: v => '₹' + v.toLocaleString() },
                    grid: { color: 'rgba(255,255,255,0.04)' }
                }
            }
        }
    });
}

// =============================================
//  2. CATEGORY BREAKDOWN DOUGHNUT
// =============================================

function renderCategoryDoughnutChart() {
    destroyChart('category');
    const catMap = {};
    filteredExpenses.forEach(e => {
        catMap[e.category] = (catMap[e.category] || 0) + e.amount;
    });

    const sorted = Object.entries(catMap).sort((a, b) => b[1] - a[1]);
    const labels = sorted.map(([c]) => c);
    const data = sorted.map(([, v]) => v);
    const colors = labels.map(c => FS.getCategoryColor(c));

    const ctx = document.getElementById('categoryChart').getContext('2d');
    chartInstances.category = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels,
            datasets: [{
                data,
                backgroundColor: colors,
                borderColor: '#111128',
                borderWidth: 3,
                hoverOffset: 8
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '60%',
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: { color: '#9d9db5', font: { size: 11 }, padding: 12, usePointStyle: true, pointStyle: 'circle' }
                },
                tooltip: {
                    ...COMMON_TOOLTIP,
                    callbacks: {
                        label: c => {
                            const sum = c.dataset.data.reduce((a, b) => a + b, 0);
                            const pct = sum > 0 ? ((c.parsed / sum) * 100).toFixed(1) : '0.0';
                            return ` ${c.label}: ₹${c.parsed.toLocaleString()} (${pct}%)`;
                        }
                    }
                }
            }
        }
    });
}

// =============================================
//  3. MONTHLY SPENDING BY CATEGORY (STACKED BAR)
// =============================================

function renderMonthlyStackedChart() {
    destroyChart('stacked');
    const monthSet = new Set();
    const catTotals = {};
    const matrix = {};

    filteredExpenses.forEach(e => {
        const mKey = `${e.year}-${String(e.month).padStart(2, '0')}`;
        monthSet.add(mKey);
        catTotals[e.category] = (catTotals[e.category] || 0) + e.amount;
        if (!matrix[e.category]) matrix[e.category] = {};
        matrix[e.category][mKey] = (matrix[e.category][mKey] || 0) + e.amount;
    });

    const months = Array.from(monthSet).sort();
    const activeCats = Object.keys(catTotals).sort((a, b) => catTotals[b] - catTotals[a]);

    const datasets = activeCats.map(cat => ({
        label: cat,
        data: months.map(m => (matrix[cat] && matrix[cat][m]) || 0),
        backgroundColor: FS.getCategoryColor(cat),
        borderRadius: 3
    }));

    const ctx = document.getElementById('monthlyStackedChart').getContext('2d');
    chartInstances.stacked = new Chart(ctx, {
        type: 'bar',
        data: { labels: months, datasets },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { position: 'bottom', labels: { color: '#9d9db5', font: { size: 11 }, usePointStyle: true } },
                tooltip: {
                    ...COMMON_TOOLTIP,
                    callbacks: { label: c => ` ${c.dataset.label}: ₹${c.parsed.y.toLocaleString()}` }
                }
            },
            scales: {
                x: { stacked: true, ticks: { color: '#8a8aa5', font: { size: 11 } }, grid: { color: 'rgba(255,255,255,0.03)' } },
                y: {
                    stacked: true,
                    ticks: { color: '#8a8aa5', font: { size: 11 }, callback: v => '₹' + v.toLocaleString() },
                    grid: { color: 'rgba(255,255,255,0.04)' }
                }
            }
        }
    });
}

// =============================================
//  4. SUBCATEGORY BREAKDOWN (HORIZONTAL BAR)
// =============================================

function renderSubcategoryChart() {
    destroyChart('subcat');
    const selectedCat = document.getElementById('subcatChartCategorySelect')?.value || 'ALL';
    const subMap = {};

    filteredExpenses.forEach(e => {
        if (!e.subcategory) return;
        if (selectedCat !== 'ALL' && e.category !== selectedCat) return;
        const key = selectedCat === 'ALL' ? `${e.category} › ${e.subcategory}` : e.subcategory;
        if (!subMap[key]) subMap[key] = { sum: 0, cat: e.category };
        subMap[key].sum += e.amount;
    });

    const entries = Object.entries(subMap).sort((a, b) => b[1].sum - a[1].sum);
    const wrap = document.getElementById('subcatChartWrap');
    const empty = document.getElementById('subcatChartEmpty');

    if (entries.length === 0) {
        if (wrap) wrap.style.display = 'none';
        if (empty) empty.style.display = 'block';
        return;
    }

    if (wrap) wrap.style.display = 'block';
    if (empty) empty.style.display = 'none';

    const ctx = document.getElementById('subcategoryChart').getContext('2d');
    chartInstances.subcat = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: entries.map(([k]) => k),
            datasets: [{
                label: 'Subcategory Spend',
                data: entries.map(([, v]) => v.sum),
                backgroundColor: entries.map(([, v]) => FS.getCategoryColor(v.cat)),
                borderRadius: 6
            }]
        },
        options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    ...COMMON_TOOLTIP,
                    callbacks: { label: c => ` ₹${c.parsed.x.toLocaleString()}` }
                }
            },
            scales: {
                x: {
                    ticks: { color: '#8a8aa5', font: { size: 11 }, callback: v => '₹' + v.toLocaleString() },
                    grid: { color: 'rgba(255,255,255,0.04)' }
                },
                y: { ticks: { color: '#d0d0e5', font: { size: 12 } }, grid: { display: false } }
            }
        }
    });
}

// =============================================
//  5. SPENDING BY DAY OF WEEK
// =============================================

function renderDayOfWeekChart() {
    destroyChart('dow');
    const dayLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const sums = [0, 0, 0, 0, 0, 0, 0];

    filteredExpenses.forEach(e => {
        const jsDay = new Date(e.year, e.month - 1, e.day).getDay(); // 0=Sun..6=Sat
        const idx = jsDay === 0 ? 6 : jsDay - 1;
        sums[idx] += e.amount;
    });

    const colors = sums.map((_, i) => i >= 5 ? '#ff6b6b' : '#667eea');

    const ctx = document.getElementById('dayOfWeekChart').getContext('2d');
    chartInstances.dow = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: dayLabels,
            datasets: [{
                label: 'Total Spend (Weekends highlighted)',
                data: sums,
                backgroundColor: colors,
                borderRadius: 6
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { labels: { color: '#9d9db5', font: { size: 11 } } },
                tooltip: {
                    ...COMMON_TOOLTIP,
                    callbacks: { label: c => ` ₹${c.parsed.y.toLocaleString()}` }
                }
            },
            scales: {
                x: { ticks: { color: '#d0d0e5', font: { size: 12 } }, grid: { display: false } },
                y: {
                    ticks: { color: '#8a8aa5', font: { size: 11 }, callback: v => '₹' + v.toLocaleString() },
                    grid: { color: 'rgba(255,255,255,0.04)' }
                }
            }
        }
    });
}

// =============================================
//  6. TOP 10 EXPENSE LABELS (HORIZONTAL BAR)
// =============================================

function renderTopLabelsChart() {
    destroyChart('topLabels');
    const labelMap = {};
    filteredExpenses.forEach(e => {
        const key = e.label.trim();
        labelMap[key] = (labelMap[key] || 0) + e.amount;
    });

    const top10 = Object.entries(labelMap)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10);

    const ctx = document.getElementById('topLabelsChart').getContext('2d');
    chartInstances.topLabels = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: top10.map(([l]) => l),
            datasets: [{
                label: 'Total Spend',
                data: top10.map(([, v]) => v),
                backgroundColor: '#a29bfe',
                borderRadius: 6
            }]
        },
        options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    ...COMMON_TOOLTIP,
                    callbacks: { label: c => ` ₹${c.parsed.x.toLocaleString()}` }
                }
            },
            scales: {
                x: {
                    ticks: { color: '#8a8aa5', font: { size: 11 }, callback: v => '₹' + v.toLocaleString() },
                    grid: { color: 'rgba(255,255,255,0.04)' }
                },
                y: { ticks: { color: '#d0d0e5', font: { size: 12 } }, grid: { display: false } }
            }
        }
    });
}

// =============================================
//  7. BUDGET VS ACTUAL (GROUPED BAR)
// =============================================

function renderBudgetVsActualChart() {
    destroyChart('budget');
    const monthVal = document.getElementById('budgetChartMonth')?.value;
    const budgets = FS.getBudgets();
    const catLimits = budgets.categories || {};
    const subLimits = budgets.subcategories || {};

    const budgetedEntries = [];
    Object.entries(catLimits).forEach(([cat, lim]) => {
        if (lim > 0) budgetedEntries.push({ key: cat, label: cat, limit: lim, isSub: false });
    });
    Object.entries(subLimits).forEach(([subKey, lim]) => {
        if (lim > 0) budgetedEntries.push({ key: subKey, label: subKey.replace(' > ', ' › '), limit: lim, isSub: true });
    });

    const wrap = document.getElementById('budgetChartWrap');
    const empty = document.getElementById('budgetChartEmpty');

    if (budgetedEntries.length === 0 || !monthVal) {
        if (wrap) wrap.style.display = 'none';
        if (empty) empty.style.display = 'block';
        return;
    }

    if (wrap) wrap.style.display = 'block';
    if (empty) empty.style.display = 'none';

    const [yyyy, mm] = monthVal.split('-').map(Number);
    const actualMap = {};
    allExpenses.forEach(e => {
        if (e.year === yyyy && e.month === mm) {
            actualMap[e.category] = (actualMap[e.category] || 0) + e.amount;
            if (e.subcategory) {
                const sk = FS.makeSubcategoryBudgetKey(e.category, e.subcategory);
                actualMap[sk] = (actualMap[sk] || 0) + e.amount;
            }
        }
    });

    budgetedEntries.sort((a, b) => b.limit - a.limit);
    const labels = budgetedEntries.map(e => e.label);
    const budgetData = budgetedEntries.map(e => e.limit);
    const actualData = budgetedEntries.map(e => actualMap[e.key] || 0);
    const actualColors = budgetedEntries.map((_, i) => actualData[i] > budgetData[i] ? '#ff6b6b' : '#4ecb71');

    const ctx = document.getElementById('budgetVsActualChart').getContext('2d');
    chartInstances.budget = new Chart(ctx, {
        type: 'bar',
        data: {
            labels,
            datasets: [
                {
                    label: 'Budget Limit',
                    data: budgetData,
                    backgroundColor: 'rgba(102, 126, 234, 0.55)',
                    borderColor: '#667eea',
                    borderWidth: 1,
                    borderRadius: 5
                },
                {
                    label: 'Actual Spend',
                    data: actualData,
                    backgroundColor: actualColors,
                    borderRadius: 5
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { labels: { color: '#9d9db5', font: { size: 11 } } },
                tooltip: {
                    ...COMMON_TOOLTIP,
                    callbacks: {
                        label: c => ` ${c.dataset.label}: ₹${c.parsed.y.toLocaleString()}`,
                        afterBody: items => {
                            if (!items || items.length === 0) return '';
                            const idx = items[0].dataIndex;
                            const rem = budgetData[idx] - actualData[idx];
                            return rem >= 0
                                ? `Remaining: ₹${rem.toLocaleString()}`
                                : `Remaining: -₹${Math.abs(rem).toLocaleString()} (Exceeded)`;
                        }
                    }
                }
            },
            scales: {
                x: { ticks: { color: '#d0d0e5', font: { size: 11 } }, grid: { display: false } },
                y: {
                    ticks: { color: '#8a8aa5', font: { size: 11 }, callback: v => '₹' + v.toLocaleString() },
                    grid: { color: 'rgba(255,255,255,0.04)' }
                }
            }
        }
    });
}
