# Personal Finance Analyzer — Project Reference (`project.md`)

> **Audience:** Developers & AI coding agents. Concise, authoritative map of architecture, file responsibilities, data schemas, APIs, and UI structure.
>
> **⚠️ MANDATORY MAINTENANCE RULE:** Whenever **any** code, schema, UI, API, keyword, or architectural change is made to this project, **ALWAYS update both `info/project.md` and `info/memory.md`** in the same task so these context files stay accurate and up to date at all times.

---

## 1. Quick Context

- **What it is:** Client-side personal finance tracker & analyzer (vanilla HTML5, CSS3, ES6+ JS). Zero build step, zero npm/Node, zero backend.
- **Persistence:** `localStorage` shared across all 6 pages, with automatic **IndexedDB** (`FinanceAnalyzerDB`) overflow when expense data exceeds `localStorage` (~5 MB).
- **Currency & Formats:** Indian Rupee (`₹`), text date format `dd/mm/yy` (4-digit `dd/mm/yyyy` also parsed), month key `YYYY-MM`, HTML date inputs `YYYY-MM-DD`.
- **External CDNs:** Google Fonts (`Inter`) on all pages; Chart.js (`cdn.jsdelivr.net/npm/chart.js`) **only** on `reports.html` (degrades gracefully offline).
- **Local Server:** `.\serve.ps1` (default `http://localhost:1904/`) or `python -m http.server <port>`.

---

## 2. File Map & Script Load Order

Every active HTML page shares the same top nav (collapsing into a fixed bottom tab bar at `<= 768px`) and loads scripts in strict dependency order:

| Page | Purpose | CSS | JS Load Order |
| --- | --- | --- | --- |
| `index.html` | Main Analyzer dashboard: input, modal categorizer, soft budget alerts, KPIs, 7 paginated tables | `css/styles.css` | `shared.js` → `table.js` → `app.js` |
| `cat.html` | Category & Subcategory manager: inline/bulk edit, search, sort, delete, subcategory manager | `css/styles.css`, `css/cat.css` | `shared.js` → `cat.js` |
| `reports.html` | Visual Reports: 7 Chart.js charts + date/category filters + KPIs | `css/styles.css` | `Chart.js (CDN)` → `shared.js` → `reports.js` |
| `compare.html` | Month A vs Month B comparison + category delta table + CSV export + print | `css/styles.css` | `shared.js` → `table.js` → `compare.js` |
| `budget.html` | Monthly budget config + clickable progress bars + drill-down expense table | `css/styles.css` | `shared.js` → `table.js` → `budget.js` |
| `exp.html` | Quick single-expense entry form + subcategory selector + clipboard copy + budget alert | `css/styles.css` | `shared.js` → `exp.js` |

**Other files in repo:**
- `data.txt` — Real personal expense log (~847 lines, `01/09/24` – `06/12/26`, raw uncategorized format).
- `enhancements.txt` — Active feature backlog (currently empty).
- `serve.ps1` — PowerShell static HTTP server (`http://localhost:1904/`).
- `cat_analyzer.html`, `css/exp.css`, root `project.md` — Legacy/unused artifacts kept for reference.

---

## 3. Data Schemas & Text Formats

### 3.1 Storage Keys
| Key | Store | Format |
| --- | --- | --- |
| `analyzer_expenses_data` | `localStorage` (spills to IndexedDB `FinanceAnalyzerDB` / store `kv` if quota exceeded) | Newline-delimited expense lines |
| `analyzer_expenses_in_idb` | `localStorage` | `'1'` when expense data is stored in IndexedDB |
| `analyzer_subcategories` | `localStorage` | JSON `{ [category: string]: string[] }` |
| `analyzer_budgets` | `localStorage` | JSON `{ overallLimit: number, categories: { [category: string]: number }, subcategories: { ["Category > Subcategory"]: number } }` |

### 3.2 Canonical Expense Line Format
```text
# With category & subcategory (canonical when subcategory is set):
335 - Football Jersey, Football > Jersey (07/11/26)

# With category only:
200 - Pizza, Food (21/02/25)

# Raw uncategorized input (auto-detected on parse):
90 - Football turf ( 05/12/26 )
```
- **Regexes (`js/shared.js`):**
  - With category: `/^\s*(\d+(?:\.\d+)?)\s*-\s*([^,]+),\s*([^()]+)\s*\(\s*(\d{1,2})\/(\d{1,2})\/(\d{2,4})\s*\)\s*$/`
  - Without category: `/^\s*(\d+(?:\.\d+)?)\s*-\s*([^()]+)\s*\(\s*(\d{1,2})\/(\d{1,2})\/(\d{2,4})\s*\)\s*$/`
- **Parsed Expense Object Shape:**
  ```js
  {
    amount: number,       // e.g. 335
    label: string,        // e.g. "Football Jersey"
    category: string|null,// e.g. "Football" (null if unmatched & fallbackUncategorized=false)
    subcategory: string,  // e.g. "Jersey" or ""
    day: number,          // 1..31
    month: number,        // 1..12
    year: number,         // 4-digit, e.g. 2026
    dateStr: string,      // "dd/mm/yy"
    dateNum: number,      // YYYYMMDD integer for fast timezone-safe sorting & filtering
    raw: string           // original trimmed line
  }
  ```

### 3.3 Categories & Subcategories
- **10 Categories:** `Food`, `Football`, `Shokh`, `Entertainment`, `Gadgets`, `Fuel`, `Bills`, `Shopping`, `Chocolates`, `Travel` (`Miscellaneous` was removed).
- **Colors:** Always 6-digit hex in `FinanceStore.CATEGORY_COLORS` (required because badge backgrounds append alpha `${color}18`).
- **Default Subcategories:** `DEFAULT_SUBCATEGORIES = { "Football": ["Jersey", "Turf"] }`.
- **Auto-Detection Order:** `Football` → `Chocolates` → `Fuel` → `Bills` → `Travel` → `Gadgets` → `Entertainment` → `Shokh` → `Shopping` → `Food` → fallback (`null` in `app.js` triggers modal; `"Uncategorized"` in `cat.js`/`budget.js`/`reports.js`/`compare.js`). Subcategories match explicit `SUBCATEGORY_KEYWORDS` first, then case-insensitive substring match against any custom subcategory name.

---

## 4. Shared Module APIs

### 4.1 `window.FinanceStore` (`js/shared.js`)
| Symbol | Signature / Purpose |
| --- | --- |
| Constants | `STORAGE_KEY`, `BUDGET_KEY`, `SUBCATEGORIES_KEY`, `CATEGORIES`, `CATEGORY_COLORS`, `CATEGORY_KEYWORDS`, `DEFAULT_SUBCATEGORIES`, `SUBCATEGORY_KEYWORDS` |
| Subcategories | `getSubcategoriesMap()`, `getSubcategories(cat)`, `addSubcategory(cat, name) -> {ok, name, exists?, error?}`, `removeSubcategory(cat, name) -> bool`, `ensureSubcategoryRegistered(cat, name)` |
| Detection | `detectCategory(label) -> string\|null`, `detectCategoryOrUncategorized(label) -> string`, `detectSubcategory(label, cat) -> string` |
| Parse / Format | `parseExpenses(text, { fallbackUncategorized?, autoDetectSubcategoryOnCategorized? }) -> Expense[]`, `formatExpenseLine(exp, spaceInParens?) -> string`, `serializeExpenses(expenses) -> string` |
| Storage | `saveExpensesText(text) -> true\|'idb'`, `loadExpensesText() -> string`, `loadExpensesTextAsync() -> Promise<string>`, `clearExpensesStorage()`, `getBudgets()`, `saveBudgetsData(budgets)` |
| Budget Alerts | `makeSubcategoryBudgetKey(cat, sub)`, `parseSubcategoryBudgetKey(key)`, `computeTotalAllocatedBudget(budgets)`, `getSurpassedBudgets(expenses, explicitMonthKey?) -> { monthKey, alerts: [{ category, spent, limit, exceededBy, monthKey, isOverall, isSubcategory }] }` |
| Utilities | `safeMin(nums)`, `safeMax(nums)`, `safeSum(nums)`, `getExpenseDateNum(e)`, `parseLocalDateInput(yyyyMmDd) -> YYYYMMDD`, `escapeHtml(str)`, `getCategoryColor(cat)`, `showToast(msg)` |

### 4.2 `window.SmartTable` (`js/table.js`)
Declarative client-side table engine:
```js
SmartTable.create({
  id: 'uniqueTableId',
  containerId: 'domContainerId',
  rows: Array<Object>,
  pageSize: 10,                   // 0 = no pagination
  preserveState: true,            // keep search/filter/sort/page across re-renders
  searchable: true,
  searchPlaceholder: 'Filter...',
  searchFields: (row) => string,  // optional custom searchable text
  dropdownFilters: [
    { key: 'category', label: 'All Categories', options: string[] | {value, label}[], predicate?: (row, val) => bool }
  ],
  defaultSort: { key: 'month', dir: 'desc' },
  showFooterTotal: true,          // renders <tfoot> totals over ALL filtered rows (not just current page)
  columns: [
    {
      key: 'sum', label: 'Total', sortType: 'number'|'string'|'auto',
      sortable?: true, sortValue?: (row) => any,
      render?: (row, index, state) => htmlString,
      footer?: 'sum'|'max'|'min'|'avg'|(filteredRows) => string,
      formatFooter?: (val, filteredRows) => string,
      tdClass?: string, width?: string
    }
  ]
});
```

---

## 5. Page-Specific Features & Integration Points

- **`index.html` (`js/app.js`):**
  - `#budgetAlertsContainer`: Soft budget-surpassed alerts shown on `DOMContentLoaded`, `startAnalysis()`, and inline edits; clicking redirects to `budget.html?month=YYYY-MM&category=<Category>`.
  - `#inputData` + `#inputLineCount`: Unlimited line input; `#categoryModal` groups unknown labels and offers `"Skip remaining (leave Uncategorized)"`.
  - `#indexSubcatManager`: Inline subcategory manager.
  - **7 tables** (all max **10 rows/page**, default **descending date/month/year**, all with filters, sorting & filtered `<tfoot>` totals): `#allExpensesTable`, `#categoryStats`, `#monthwiseCategoryStats`, `#monthlyStats`, `#yearlyStats`, `#labelStats`, `#growthStats`.
  - Charts are intentionally NOT on `index.html` (moved to `reports.html`).
- **`cat.html` (`js/cat.js`):**
  - Collapsible Paste Drawer (`#addDrawer`) and Manage Subcategories Drawer (`#subcatDrawer`).
  - `#catTable`: Live search + highlight, category & subcategory filters, sort dropdown + clickable column sort headers, inline Category & Subcategory dropdowns (with `+ Add New...`), bulk Category+Subcategory edit & delete, filtered `<tfoot>` total row.
- **`reports.html` (`js/reports.js`):**
  - Date From/To + Category filter bar, 4 KPI cards, and **7 Chart.js charts**: `#trendChart` (Monthly Trend + 3-mo Moving Avg), `#categoryChart` (Doughnut), `#monthlyStackedChart` (Stacked Bar), `#subcategoryChart` (Horizontal Bar + category selector), `#dayOfWeekChart` (Mon–Sun Bar), `#topLabelsChart` (Top 10 Labels Horizontal Bar), `#budgetVsActualChart` (Grouped Bar + month picker, includes both budgeted categories and budgeted subcategories with Remaining/Exceeded hover tooltip).
- **`compare.html` (`js/compare.js`):**
  - Month A vs Month B pickers (default to latest 2 months in dataset), summary & delta cards, `#categoryComparisonTable` (`SmartTable`), CSV export (`Date,Description,Category,Subcategory,Amount`), and Print.
- **`budget.html` (`js/budget.js`):**
  - Overall limit (default `₹17,000`) + per-category & per-subcategory limits (with inline quick-add subcategory) + smart non-double-counting validation (`subLimits <= parentLimit` when parent is budgeted, else standalone sub-limits count toward `overallLimit`) + `Remaining to Allocate` counter + auto-calculated `Others / Extras`.
  - Clickable `.budget-item` bars (`Overall`, budgeted categories, nested/standalone budgeted subcategories, `Others / Extras`) display color-coded `Remaining: ₹X` / `Remaining: -₹X` pills and open `#budgetDrilldownSection` (`SmartTable` sorted by `dateNum` desc, search, filters, sorting, pagination, filtered totals).
  - Supports URL deep-link `?month=YYYY-MM&category=<Category or Category > Subcategory>`.
- **`exp.html` (`js/exp.js`):**
  - Form with dynamic Subcategory dropdown (auto-suggests from description, inline `+ Add New Subcategory...`).
  - Appends formatted line to storage, copies to clipboard, and renders `#expBudgetAlerts` immediately if the new expense surpasses a monthly budget.
