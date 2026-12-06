// =============================================
//  Quick Add Expense (exp.js)
// =============================================

const FS = window.FinanceStore;

const nameInput = document.getElementById("name");
const amountInput = document.getElementById("amount");
const dateInput = document.getElementById("date");
const categorySelect = document.getElementById("category");
const subcategorySelect = document.getElementById("subcategory");
const inlineAddBox = document.getElementById("inlineAddSubcat");
const newSubcatInput = document.getElementById("newExpSubcatInput");
const confirmAddBtn = document.getElementById("confirmAddExpSubcatBtn");
const cancelAddBtn = document.getElementById("cancelAddExpSubcatBtn");
const outputBox = document.getElementById("output");

// Auto-fill today's date
const now = new Date();
const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
dateInput.value = today;

function populateSubcategories(cat, preselect = "") {
    subcategorySelect.innerHTML = '<option value="">None</option>';
    if (inlineAddBox) inlineAddBox.style.display = "none";

    if (!cat) return;

    const subs = FS.getSubcategories(cat);
    subs.forEach(sub => {
        const opt = document.createElement("option");
        opt.value = sub;
        opt.textContent = sub;
        subcategorySelect.appendChild(opt);
    });

    const addOpt = document.createElement("option");
    addOpt.value = "__ADD_NEW__";
    addOpt.textContent = "➕ Add New Subcategory...";
    subcategorySelect.appendChild(addOpt);

    if (preselect && subs.includes(preselect)) {
        subcategorySelect.value = preselect;
    } else {
        const autoSub = FS.detectSubcategory(nameInput.value, cat);
        if (autoSub && subs.includes(autoSub)) {
            subcategorySelect.value = autoSub;
        }
    }
}

categorySelect.addEventListener("change", () => {
    populateSubcategories(categorySelect.value);
});

nameInput.addEventListener("input", () => {
    const desc = nameInput.value.trim();
    if (!desc) return;
    if (categorySelect.value) {
        const autoSub = FS.detectSubcategory(desc, categorySelect.value);
        if (autoSub && subcategorySelect.value === "") {
            subcategorySelect.value = autoSub;
        }
    }
});

subcategorySelect.addEventListener("change", () => {
    if (subcategorySelect.value === "__ADD_NEW__") {
        inlineAddBox.style.display = "flex";
        newSubcatInput.value = "";
        newSubcatInput.focus();
    } else {
        inlineAddBox.style.display = "none";
    }
});

function handleConfirmAddSubcat() {
    const cat = categorySelect.value;
    const subName = newSubcatInput.value.trim();
    if (!cat) {
        FS.showToast("Please select a category first.");
        return;
    }
    const res = FS.addSubcategory(cat, subName);
    if (!res.ok && !res.exists) {
        FS.showToast(res.error || "Invalid subcategory name.");
        return;
    }
    populateSubcategories(cat, res.name);
    inlineAddBox.style.display = "none";
    FS.showToast(`✅ Added subcategory "${res.name}" under ${cat}!`);
}

confirmAddBtn.addEventListener("click", handleConfirmAddSubcat);
newSubcatInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
        e.preventDefault();
        handleConfirmAddSubcat();
    }
});
cancelAddBtn.addEventListener("click", () => {
    inlineAddBox.style.display = "none";
    subcategorySelect.value = "";
});

// Convert yyyy-mm-dd → dd/mm/yy
function formatDate(dateString) {
    const [year, month, day] = dateString.split("-");
    const shortYear = year.slice(-2);
    return `${day}/${month}/${shortYear}`;
}

document.getElementById("expenses").addEventListener("submit", function (e) {
    e.preventDefault();

    const name = nameInput.value.trim();
    const date = formatDate(dateInput.value);
    const category = categorySelect.value;
    const rawSub = subcategorySelect.value;
    const subcategory = rawSub && rawSub !== "__ADD_NEW__" ? rawSub : "";
    const amount = amountInput.value;

    const catPart = subcategory ? `${category} > ${subcategory}` : category;
    const formatted = `${amount} - ${name}, ${catPart} ( ${date} )`;

    // Display output
    outputBox.textContent = formatted;
    outputBox.style.display = "block";

    // Silent clipboard copy (ignore permission errors in headless/http)
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(formatted).catch(() => {});
    }

    // Save to shared localStorage memory
    const existing = FS.loadExpensesText();
    const updated = existing.trim() ? existing.trim() + '\n' + formatted : formatted;
    FS.saveExpensesText(updated);

    // Check if this new expense surpassed any budget for its month
    const addedMonthKey = dateInput.value.slice(0, 7); // YYYY-MM
    const parsedAll = FS.parseExpenses(updated, { fallbackUncategorized: true });
    const { alerts } = FS.getSurpassedBudgets(parsedAll, addedMonthKey);
    const alertBox = document.getElementById("expBudgetAlerts");
    if (alertBox) {
        if (alerts.length > 0) {
            alertBox.innerHTML = "";
            alerts.forEach(a => {
                const href = `budget.html?month=${encodeURIComponent(addedMonthKey)}&category=${encodeURIComponent(a.category)}`;
                const div = document.createElement("div");
                div.className = "budget-soft-alert";
                div.onclick = () => { window.location.href = href; };
                div.innerHTML = `
                    <div class="budget-soft-alert-main">
                        <span>⚠️</span>
                        <span><strong>${FS.escapeHtml(a.category)}</strong> budget exceeded (${addedMonthKey}): ₹${a.spent.toLocaleString()} / ₹${a.limit.toLocaleString()}</span>
                    </div>
                    <span class="budget-soft-alert-cta">Budgets →</span>
                `;
                alertBox.appendChild(div);
            });
            alertBox.style.display = "flex";
        } else {
            alertBox.style.display = "none";
        }
    }

    FS.showToast("✅ Expense added to memory & copied to clipboard!");

    // Clear name & amount (keep date, category, subcategory for quick repeat entries)
    nameInput.value = "";
    amountInput.value = "";
    nameInput.focus();
});
