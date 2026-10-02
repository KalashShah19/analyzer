// =============================================
//  Budget Goals & Tracking (budget.js)
// =============================================

const EXPENSES_KEY = 'analyzer_expenses_data';
const BUDGET_KEY = 'analyzer_budgets';

const categories = [
    "Food", "Football", "Shokh", "Entertainment", "Gadgets", 
    "Fuel", "Bills", "Shopping", "Chocolates", "Travel", "Miscellaneous"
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
    "Miscellaneous": "#95A5A6",
    "Others":        "#9d9db5"
};

let allExpenses = [];
let budgets = {
    overallLimit: 17000,
    categories: {}
};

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
                category: match[3].trim(),
                month: parseInt(match[5]),
                year: 2000 + parseInt(match[6])
            });
            continue;
        }

        match = trimmed.match(withoutCatPattern);
        if (match) {
            // Uncategorized if using without pattern, shouldn't happen much since memory has categories
            results.push({
                amount: parseFloat(match[1]),
                category: "Miscellaneous",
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
    // Load expenses
    const expText = localStorage.getItem(EXPENSES_KEY) || "";
    allExpenses = parseRawLines(expText);

    // Load budgets
    const bText = localStorage.getItem(BUDGET_KEY);
    if (bText) {
        try {
            budgets = JSON.parse(bText);
        } catch(e) {}
    }
    if (!budgets.overallLimit) budgets.overallLimit = 17000;
    if (!budgets.categories) budgets.categories = {};

    document.getElementById("overallLimit").value = budgets.overallLimit;

    // Default to current month
    const now = new Date();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const yyyy = now.getFullYear();
    document.getElementById("monthSelect").value = `${yyyy}-${mm}`;

    renderBudgetInputs();
    renderBudgets();
});

// =============================================
//  UI
// =============================================

function renderBudgetInputs() {
    const container = document.getElementById("categoryBudgetInputs");
    container.innerHTML = "";

    categories.forEach(cat => {
        const val = budgets.categories[cat] || "";
        const div = document.createElement("div");
        div.className = "budget-row";
        div.innerHTML = `
            <span style="font-size: 14px; font-weight: 500;">${cat}</span>
            <input type="number" class="cat-budget-input" data-cat="${cat}" placeholder="₹0" value="${val}" oninput="validateBudgets()">
        `;
        container.appendChild(div);
    });
    validateBudgets();
}

function validateBudgets() {
    const overall = parseFloat(document.getElementById("overallLimit").value) || 0;
    let totalSet = 0;
    
    document.querySelectorAll(".cat-budget-input").forEach(input => {
        totalSet += parseFloat(input.value) || 0;
    });

    const totalEl = document.getElementById("totalSetBudget");
    totalEl.textContent = `₹${totalSet.toLocaleString()}`;

    const warning = document.getElementById("budgetWarning");
    if (totalSet > overall) {
        totalEl.style.color = "var(--red)";
        warning.style.display = "block";
    } else {
        totalEl.style.color = "var(--green)";
        warning.style.display = "none";
    }
}

function saveBudgets() {
    const overall = parseFloat(document.getElementById("overallLimit").value) || 0;
    let totalSet = 0;
    const newCats = {};

    document.querySelectorAll(".cat-budget-input").forEach(input => {
        const val = parseFloat(input.value);
        if (val > 0) {
            newCats[input.dataset.cat] = val;
            totalSet += val;
        }
    });

    if (totalSet > overall) {
        showToast("Cannot save: Total category budgets exceed overall limit!");
        return;
    }

    budgets.overallLimit = overall;
    budgets.categories = newCats;
    localStorage.setItem(BUDGET_KEY, JSON.stringify(budgets));
    
    showToast("Budgets saved successfully!");
    renderBudgets();
}

function renderBudgets() {
    const monthVal = document.getElementById("monthSelect").value; // "YYYY-MM"
    if (!monthVal) return;

    const [yyyy, mm] = monthVal.split('-');
    const year = parseInt(yyyy);
    const month = parseInt(mm);

    const monthNames = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
    document.getElementById("currentMonthLabel").textContent = `${monthNames[month-1]} ${year}`;

    // Filter expenses
    const monthlyExp = allExpenses.filter(e => e.month === month && e.year === year);
    
    const catSpent = {};
    let totalSpent = 0;
    monthlyExp.forEach(e => {
        catSpent[e.category] = (catSpent[e.category] || 0) + e.amount;
        totalSpent += e.amount;
    });

    const container = document.getElementById("budgetProgressContainer");
    container.innerHTML = "";

    let totalBudgeted = 0;

    // Render Overall
    container.appendChild(createProgressHTML("Overall (Max Limit)", totalSpent, budgets.overallLimit, "var(--accent-1)"));

    // Render individual budgeted categories
    const sortedCats = Object.keys(budgets.categories).sort((a,b) => budgets.categories[b] - budgets.categories[a]);
    
    sortedCats.forEach(cat => {
        const limit = budgets.categories[cat];
        totalBudgeted += limit;
        const spent = catSpent[cat] || 0;
        const color = categoryColors[cat] || "#fff";
        container.appendChild(createProgressHTML(cat, spent, limit, color));
    });

    // Calculate Others / Extras
    const othersLimit = budgets.overallLimit - totalBudgeted;
    let othersSpent = 0;
    
    for (const cat in catSpent) {
        if (!budgets.categories[cat]) {
            othersSpent += catSpent[cat];
        }
    }

    container.appendChild(createProgressHTML("Others / Extras", othersSpent, othersLimit, categoryColors["Others"]));
}

function createProgressHTML(label, spent, limit, baseColor) {
    const div = document.createElement("div");
    div.className = "budget-item";

    const percent = limit > 0 ? Math.min((spent / limit) * 100, 100) : (spent > 0 ? 100 : 0);
    
    let barColor = baseColor;
    if (percent > 90) barColor = "var(--red)";
    else if (percent > 75) barColor = "var(--yellow)";

    const overLimit = spent > limit && limit > 0;
    const overText = overLimit ? `<span style="color:var(--red); font-size:11px; margin-left: 8px;">(Exceeded by ₹${(spent - limit).toLocaleString()})</span>` : "";

    div.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center;">
            <span style="font-weight:600; font-size:14px; display:flex; align-items:center; gap:8px;">
                <span style="display:inline-block; width:10px; height:10px; border-radius:50%; background:${baseColor};"></span>
                ${label} ${overText}
            </span>
            <span style="font-size:14px;"><strong>₹${spent.toLocaleString()}</strong> / ₹${limit.toLocaleString()}</span>
        </div>
        <div class="progress-container">
            <div class="progress-bar" style="width: ${percent}%; background: ${barColor};"></div>
        </div>
        <div class="progress-text">
            <span>${percent.toFixed(1)}% Used</span>
            <span>₹${Math.max(limit - spent, 0).toLocaleString()} left</span>
        </div>
    `;
    return div;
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
