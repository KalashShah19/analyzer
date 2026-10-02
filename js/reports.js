// =============================================
//  Detailed Reports & Comparison (reports.js)
// =============================================

const STORAGE_KEY = 'analyzer_expenses_data';
let allExpenses = [];

// =============================================
//  PARSING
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
                amount: parseFloat(match[1]),
                label: match[2].trim(),
                category: match[3].trim(),
                day: parseInt(match[4]),
                month: parseInt(match[5]),
                year: 2000 + parseInt(match[6])
            });
            continue;
        }

        match = trimmed.match(withoutCatPattern);
        if (match) {
            results.push({
                amount: parseFloat(match[1]),
                label: match[2].trim(),
                category: "Miscellaneous",
                day: parseInt(match[3]),
                month: parseInt(match[4]),
                year: 2000 + parseInt(match[5])
            });
        }
    }
    return results;
}

// =============================================
//  INIT
// =============================================

document.addEventListener('DOMContentLoaded', () => {
    const saved = localStorage.getItem(STORAGE_KEY) || "";
    allExpenses = parseRawLines(saved);

    // Set default months
    const now = new Date();
    const curMonth = String(now.getMonth() + 1).padStart(2, '0');
    const curYear = now.getFullYear();
    
    // Last month
    let prevM = now.getMonth();
    let prevY = curYear;
    if (prevM === 0) { prevM = 12; prevY--; }
    const prevMonth = String(prevM).padStart(2, '0');
    
    document.getElementById('monthA').value = `${prevY}-${prevMonth}`;
    document.getElementById('monthB').value = `${curYear}-${curMonth}`;

    generateComparison();
});

// =============================================
//  CSV EXPORT
// =============================================

function exportCSV() {
    if (allExpenses.length === 0) {
        showToast("No data to export!");
        return;
    }
    
    let csv = "Date,Description,Category,Amount\n";
    allExpenses.forEach(e => {
        const dd = String(e.day).padStart(2, '0');
        const mm = String(e.month).padStart(2, '0');
        const dateStr = `${dd}/${mm}/${e.year}`;
        // Escape quotes if label contains commas
        const label = e.label.includes(',') ? `"${e.label}"` : e.label;
        csv += `${dateStr},${label},${e.category},${e.amount}\n`;
    });

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", "finance_analyzer_export.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast("CSV Export downloaded!");
}

// =============================================
//  COMPARISON LOGIC
// =============================================

function calculateStatsForMonth(yyyy, mm) {
    const y = parseInt(yyyy);
    const m = parseInt(mm);
    const filtered = allExpenses.filter(e => e.year === y && e.month === m);
    
    let total = 0;
    let categoryMap = {};
    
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

    document.getElementById('comparisonGrid').style.display = 'grid';
    document.getElementById('diffCard').style.display = 'block';
}

function renderMonthCard(containerId, title, stats) {
    const container = document.getElementById(containerId);
    container.innerHTML = `
        <h3 style="margin-bottom: 15px; color: var(--accent-1); text-align: center;">${title}</h3>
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
            <strong>${stats.topCat} (₹${stats.topCatAmount.toLocaleString()})</strong>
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
        diffClass = "diff-up"; // Spent more
        diffText = `₹${diffAmount.toLocaleString()} more`;
        diffArrow = "▲";
    } else if (diffAmount < 0) {
        diffClass = "diff-down"; // Spent less (savings)
        diffText = `₹${Math.abs(diffAmount).toLocaleString()} less`;
        diffArrow = "▼";
    }

    const diffCount = statsB.count - statsA.count;
    let countText = diffCount > 0 ? `+${diffCount}` : diffCount;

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

// =============================================
//  TOAST
// =============================================
function showToast(message) {
    const toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("visible");
    setTimeout(() => {
        toast.classList.remove("visible");
    }, 3000);
}
