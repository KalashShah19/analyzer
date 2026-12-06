// =============================================
//  Month vs Month Comparison (compare.js)
// =============================================

const FS = window.FinanceStore;
let allExpenses = [];

document.addEventListener('DOMContentLoaded', async () => {
    const saved = await FS.loadExpensesTextAsync();
    allExpenses = FS.parseExpenses(saved, { fallbackUncategorized: true });

    // Default to latest 2 months in dataset if available, else previous vs current month
    const uniqueMonths = Array.from(new Set(allExpenses.map(e => `${e.year}-${String(e.month).padStart(2, '0')}`))).sort();
    if (uniqueMonths.length >= 2) {
        document.getElementById('monthA').value = uniqueMonths[uniqueMonths.length - 2];
        document.getElementById('monthB').value = uniqueMonths[uniqueMonths.length - 1];
    } else {
        const now = new Date();
        const curMonth = String(now.getMonth() + 1).padStart(2, '0');
        const curYear = now.getFullYear();
        let prevM = now.getMonth();
        let prevY = curYear;
        if (prevM === 0) { prevM = 12; prevY--; }
        const prevMonth = String(prevM).padStart(2, '0');
        document.getElementById('monthA').value = `${prevY}-${prevMonth}`;
        document.getElementById('monthB').value = `${curYear}-${curMonth}`;
    }

    generateComparison();
});

// =============================================
//  CSV EXPORT
// =============================================

function exportCSV() {
    if (allExpenses.length === 0) {
        FS.showToast("No data to export!");
        return;
    }

    let csv = "Date,Description,Category,Subcategory,Amount\n";
    allExpenses.forEach(e => {
        const dd = String(e.day).padStart(2, '0');
        const mm = String(e.month).padStart(2, '0');
        const dateStr = `${dd}/${mm}/${e.year}`;
        const label = e.label.includes(',') ? `"${e.label.replace(/"/g, '""')}"` : e.label;
        csv += `${dateStr},${label},${e.category},${e.subcategory || ''},${e.amount}\n`;
    });

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", "finance_analyzer_export.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    FS.showToast("CSV Export downloaded!");
}

// =============================================
//  COMPARISON LOGIC
// =============================================

function calculateStatsForMonth(yyyy, mm) {
    const y = parseInt(yyyy, 10);
    const m = parseInt(mm, 10);
    const filtered = allExpenses.filter(e => e.year === y && e.month === m);

    let total = 0;
    const categoryMap = {};

    filtered.forEach(e => {
        total += e.amount;
        categoryMap[e.category] = (categoryMap[e.category] || 0) + e.amount;
    });

    let topCat = "None";
    let topCatAmount = 0;
    for (const [cat, amt] of Object.entries(categoryMap)) {
        if (amt > topCatAmount) {
            topCatAmount = amt;
            topCat = cat;
        }
    }

    return {
        total,
        count: filtered.length,
        avg: filtered.length > 0 ? (total / filtered.length).toFixed(0) : 0,
        topCat,
        topCatAmount,
        categoryMap
    };
}

function generateComparison() {
    const mA = document.getElementById('monthA').value;
    const mB = document.getElementById('monthB').value;

    if (!mA || !mB) return;

    const [yearA, monthA] = mA.split('-');
    const [yearB, monthB] = mB.split('-');

    const statsA = calculateStatsForMonth(yearA, monthA);
    const statsB = calculateStatsForMonth(yearB, monthB);

    renderMonthCard('cardA', `Month A: ${monthA}/${yearA}`, statsA);
    renderMonthCard('cardB', `Month B: ${monthB}/${yearB}`, statsB);
    renderDiffCard(statsA, statsB);
    renderCategoryComparisonTable(mA, mB, statsA, statsB);

    document.getElementById('comparisonGrid').style.display = 'grid';
    document.getElementById('diffCard').style.display = 'block';
    document.getElementById('catCompareSection').style.display = 'block';
}

function renderMonthCard(containerId, title, stats) {
    const container = document.getElementById(containerId);
    container.innerHTML = `
        <h3 style="margin-bottom: 15px; color: var(--accent-1); text-align: center;">${FS.escapeHtml(title)}</h3>
        <div class="report-stat-row">
            <span>Total Expenses:</span>
            <strong>₹${stats.total.toLocaleString()}</strong>
        </div>
        <div class="report-stat-row">
            <span>Transactions:</span>
            <strong>${stats.count}</strong>
        </div>
        <div class="report-stat-row">
            <span>Average / Txn:</span>
            <strong>₹${stats.avg}</strong>
        </div>
        <div class="report-stat-row">
            <span>Top Category:</span>
            <strong>${FS.escapeHtml(stats.topCat)} (₹${stats.topCatAmount.toLocaleString()})</strong>
        </div>
    `;
}

function renderDiffCard(statsA, statsB) {
    const diffContainer = document.getElementById('diffCard');
    const diffAmount = statsB.total - statsA.total;

    let diffClass = "growth-neutral";
    let diffText = "No change";
    let diffArrow = "—";

    if (diffAmount > 0) {
        diffClass = "diff-up";
        diffText = `₹${diffAmount.toLocaleString()} more`;
        diffArrow = "▲";
    } else if (diffAmount < 0) {
        diffClass = "diff-down";
        diffText = `₹${Math.abs(diffAmount).toLocaleString()} less`;
        diffArrow = "▼";
    }

    const diffCount = statsB.count - statsA.count;
    const countText = diffCount > 0 ? `+${diffCount}` : String(diffCount);

    diffContainer.innerHTML = `
        <h3 style="margin-bottom: 15px; text-align: center;">Comparison Summary (Month B vs A)</h3>
        <div class="report-stat-row" style="font-size: 1.2rem;">
            <span>Spending Difference:</span>
            <span class="${diffClass}">${diffArrow} ${diffText}</span>
        </div>
        <div class="report-stat-row">
            <span>Transactions Difference:</span>
            <strong>${countText}</strong>
        </div>
    `;
}

function renderCategoryComparisonTable(mA, mB, statsA, statsB) {
    const allCats = Array.from(new Set([
        ...Object.keys(statsA.categoryMap),
        ...Object.keys(statsB.categoryMap)
    ]));

    const rows = allCats.map(cat => {
        const amtA = statsA.categoryMap[cat] || 0;
        const amtB = statsB.categoryMap[cat] || 0;
        const diff = amtB - amtA;
        const pct = amtA > 0 ? ((diff / amtA) * 100) : (amtB > 0 ? 100 : 0);
        return { category: cat, amtA, amtB, diff, pct };
    });

    SmartTable.create({
        id: 'categoryComparisonTable',
        containerId: 'categoryComparisonTable',
        rows,
        pageSize: 0,
        searchPlaceholder: 'Filter categories...',
        defaultSort: { key: 'amtB', dir: 'desc' },
        columns: [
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
                key: 'amtA',
                label: `Month A (${mA})`,
                sortType: 'number',
                footer: 'sum',
                formatFooter: v => `₹${v.toLocaleString()}`,
                render: r => `₹${r.amtA.toLocaleString()}`
            },
            {
                key: 'amtB',
                label: `Month B (${mB})`,
                sortType: 'number',
                footer: 'sum',
                formatFooter: v => `₹${v.toLocaleString()}`,
                render: r => `₹${r.amtB.toLocaleString()}`
            },
            {
                key: 'diff',
                label: 'Difference',
                sortType: 'number',
                footer: 'sum',
                formatFooter: v => `${v >= 0 ? '+' : '-'}₹${Math.abs(v).toLocaleString()}`,
                render: r => {
                    const cls = r.diff > 0 ? 'growth-up' : r.diff < 0 ? 'growth-down' : 'growth-neutral';
                    return `<span class="${cls}">${r.diff >= 0 ? '+' : '-'}₹${Math.abs(r.diff).toLocaleString()}</span>`;
                }
            },
            {
                key: 'pct',
                label: 'Change (%)',
                sortType: 'number',
                footer: filtered => {
                    const sumA = filtered.reduce((s, r) => s + r.amtA, 0);
                    const sumB = filtered.reduce((s, r) => s + r.amtB, 0);
                    if (sumA === 0) return sumB > 0 ? '+100.0%' : '0.0%';
                    const p = ((sumB - sumA) / sumA) * 100;
                    return `${p >= 0 ? '+' : ''}${p.toFixed(1)}%`;
                },
                render: r => {
                    const cls = r.diff > 0 ? 'growth-up' : r.diff < 0 ? 'growth-down' : 'growth-neutral';
                    const arrow = r.diff > 0 ? '▲' : r.diff < 0 ? '▼' : '—';
                    return `<span class="${cls}">${arrow} ${Math.abs(r.pct).toFixed(1)}%</span>`;
                }
            }
        ]
    });
}

