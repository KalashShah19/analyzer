# AI Working Memory & Guardrails (`memory.md`)

> **Purpose:** Fast-load operational context for AI sessions working in `c:\Kalash\Github\analyzer`. Read this alongside `info/project.md` before making changes.
>
> **⚠️ MANDATORY RULE — ALWAYS KEEP DOCS UP TO DATE:** Whenever **any** change is made to this codebase (new features, bug fixes, refactors, schema/API/UI/nav changes, or completed `enhancements.txt` items), **ALWAYS update `info/project.md` and `info/memory.md`** before finishing your response. Never leave these files stale.

---

## 1. Environment & Testing Setup

- **OS:** Windows (`powershell`).
- **Runtimes available:**
  - `python` (`Python 3.10.11`) with **`selenium`** installed.
  - **Chrome** (`C:\Program Files\Google\Chrome\Application\chrome.exe`) and **Edge** installed.
  - **`node` / `npm` are NOT installed** — do not attempt `node`, `npx`, or npm commands.
- **How to run end-to-end tests:**
  1. Start a local static server: `python -m http.server 1905 --bind 127.0.0.1` (daemon) or `.\serve.ps1`.
  2. Run headless Chrome via Python `selenium` (`--headless=new`, `--window-size=1280,900`, `page_load_strategy='eager'` when not testing CDN assets, default strategy when testing Chart.js on `reports.html`).
  3. Always assert zero `SEVERE` browser console logs (`driver.get_log("browser")`, ignoring `favicon`).
  4. Test with both synthetic edge cases and real `data.txt` (~847 lines).

---

## 2. Hard Rules & Guardrails (DO / DON'T)

Follow these invariants to avoid breaking existing features or reintroducing fixed bugs:

1. **ALWAYS update `info/project.md` and `info/memory.md` after every change** — treat updating both files as a required final step of every task so future AI sessions always have exact, current context.
2. **DO use `window.FinanceStore` (`js/shared.js`)** for all parsing, serialization, category/subcategory lists, colors, keywords, storage, budget checks, and toasts. **DON'T** duplicate constants or regexes in page scripts, and **DON'T** overwrite the user's curated `CATEGORY_KEYWORDS` in `js/shared.js` without preserving all existing entries.
3. **DO use `await FinanceStore.loadExpensesTextAsync()`** when loading expenses on page init (not raw `localStorage.getItem`), because >5 MB datasets spill over into IndexedDB (`FinanceAnalyzerDB`).
4. **DON'T use `Math.max(...arr)` or `Math.min(...arr)`** on expense arrays — spread throws `RangeError: Maximum call stack size exceeded` past ~65k items. Always use `FinanceStore.safeMax`, `safeMin`, `safeSum`.
5. **DON'T use `new Date("YYYY-MM-DD")` for local date comparisons** — it parses as UTC midnight and causes off-by-one bugs in IST (`+05:30`). Always compare integer `YYYYMMDD` via `FinanceStore.getExpenseDateNum(e)` and `FinanceStore.parseLocalDateInput(str)`.
6. **DON'T put CSS named colors (like `"orange"`, `"red"`) in `CATEGORY_COLORS`** — badge rendering uses `${color}18` (8-digit hex alpha), which requires 6-digit `#RRGGBB` hex values.
7. **DON'T use `.toast.show`** — `css/styles.css` defines `.toast.visible`. Always call `FinanceStore.showToast(msg)`.
8. **DO preserve backward compatibility in expense text serialization:**
   - With subcategory: `amount - label, Category > Subcategory (dd/mm/yy)`
   - Without subcategory: `amount - label, Category (dd/mm/yy)`
   - Never break parsing of older lines lacking `> Subcategory` or containing spaces inside parens `( dd/mm/yy )`.
9. **DO use `SmartTable` (`js/table.js`)** for any new data table so it automatically gets search, dropdown filters, column sorting, filtered `<tfoot>` totals, and pagination (max 10 rows on `index.html`, descending date order by default).
10. **DO keep navigation consistent across all 6 active HTML pages** (`index.html`, `cat.html`, `reports.html`, `compare.html`, `budget.html`, `exp.html`) whenever modifying `.top-nav` links, and bump `?v=N` cache-busting query params when shipping significant JS/CSS updates.
11. **DO escape user text via `FinanceStore.escapeHtml()`** before injecting into `innerHTML`.
12. **DON'T put charts back on `index.html`** — the user explicitly separated tabular analysis (`index.html`), visual charts (`reports.html`), and month comparison (`compare.html`).
13. **DON'T double-count subcategories in category totals or budget allocations:**
    - In `Category-wise Statistics`, render subcategories as pills inside the parent row so `<tfoot>` grand totals equal exact total spend.
    - In `budget.js` / `shared.js`, use `FinanceStore.computeTotalAllocatedBudget(budgets)`: subcategory budgets inside a budgeted parent act as sub-limits (`sum <= parentLimit`) without adding to `overallLimit`, whereas standalone subcategory budgets count toward `Total Set` and are excluded from `Others / Extras`.

---

## 3. User Preferences & Domain Context

- **Personal categories (10):** `Food`, `Football`, `Shokh` (hobbies/treats/gifts), `Entertainment`, `Gadgets`, `Fuel`, `Bills`, `Shopping`, `Chocolates`, `Travel`. (`Miscellaneous` was intentionally removed; unmatched items prompt via modal on `index.html` or fall back to `"Uncategorized"`).
- **Subcategories:** Started with `Football → Jersey, Turf`; user wants the ability to create custom subcategories for any category.
- **Curated keywords:** `FinanceStore.CATEGORY_KEYWORDS` incorporates the user's personalized Indian spending vocabulary from `data.txt` (e.g., `icecream` → `Chocolates`; `haircut`, `medicine`, `mummy`, `papa`, `gtpl`, `bad debt`, `puncture`, `tyres` → `Bills`; `nasto`, `vada pav`, `frankie`, `dabeli`, `cold drinks`, `vegitables` → `Food`; `pickleball`, `badminton`, `swimming`, `bowling`, `so2` → `Shokh`). Preserve these when editing keywords.
- **Default monthly budget:** `₹17,000` overall limit.
- **UI style:** Premium dark glassmorphism (`#0a0a1a` / `#111128`, purple-indigo gradient accents, `Inter` font, mobile bottom tab bar at `<= 768px`).
- **Workflow preference:**
  - When given a checklist in `enhancements.txt`, implement items one by one, test each thoroughly, remove completed items from `enhancements.txt`, and **update `info/project.md` and `info/memory.md`** after every change.

---

## 4. Current Project State & History

- **All 12 enhancements from `enhancements.txt` are completed, E2E-tested, and cleared:**
  1. Subcategories (`Football → Jersey, Turf` + custom add UI across `index.html`, `cat.html`, `exp.html`, `budget.html`)
  2. Unlimited input lines on `index.html` (stack-safe math + IndexedDB overflow, tested at 120,000 lines)
  3. Filters, sorting, and dynamic filtered `<tfoot>` totals on all tables (`SmartTable` + `#allExpensesTable` + `#catTable`)
  4. Month-wise totals for all categories & subcategories (`#monthwiseCategoryStats`)
  5. Pagination (max 10 rows) for all 7 tables on `index.html`
  6. Default descending date order on all date/month/year tables on `index.html`
  7. Dedicated Compare page (`compare.html` + `js/compare.js`) separated from Reports
  8. Visual Reports page (`reports.html` + `js/reports.js`) with 7 Chart.js charts (moved from `index.html` + 5 new charts)
  9. Soft budget-surpassed alerts on `index.html` (on load, analysis, inline edit) & `exp.html` (on add), supporting both categories and subcategories; clicking redirects to `budget.html?month=...&category=...`
  10. Clickable budget cards on `budget.html` opening a `SmartTable` drill-down of that category or subcategory's expenses in descending date order (supports alert deep-links)
  11. Remaining budget display on every budget card (`Remaining: ₹X` / `-₹X` color-coded pills), `Remaining to Allocate` counter in `Set Budgets`, and remaining/exceeded info in Reports' Budget vs Actual tooltip
  12. Subcategory budgets (`budgets.subcategories`: standalone or nested sub-limits under parent categories, inline quick-add subcategory on `budget.html`, progress bars, clickable drill-downs, soft alerts, and Reports chart integration)

---

## 5. Things to Keep in Mind

> Quick checklist of gotchas, nuances, and reminders for every future change. Append new learnings here whenever discovered.

### Auto-Categorization & Keywords
- **Substring matching & priority order:** `FinanceStore.detectCategory()` uses `lower.includes(kw)` in the exact key order of `CATEGORY_KEYWORDS` (`Football` → `Chocolates` → `Fuel` → `Bills` → `Travel` → `Gadgets` → `Entertainment` → `Shokh` → `Shopping` → `Food`).
- **Watch out for short keywords in higher-priority categories:** Because `Bills` runs before `Gadgets` and `Entertainment`, short substrings like `"vi"`, `"air"`, or `"repair"` in `Bills` can match words in later categories (e.g., `"Phone Repair"` matches `Bills` via `"repair"`, `"Movie"` could collide if `"vi"` is checked earlier). Always test keyword changes against `data.txt`.
- **Always lowercase keywords:** `detectCategory()` lowercases the expense label (`text.toLowerCase()`), so all entries inside `CATEGORY_KEYWORDS` and `SUBCATEGORY_KEYWORDS` must be lowercase (otherwise uppercase keywords won't match).
- **Never overwrite user keywords:** The user actively curates `CATEGORY_KEYWORDS` in `js/shared.js`. Always read the latest `js/shared.js` before editing it.

### Storage, Caching & Browser Behavior
- **Browser cache busting:** HTML pages load CSS/JS with `?v=4`. When making JS/CSS edits, hard-refresh (`Ctrl+Shift+R`) or bump `?v=N` across HTML files if the browser serves stale scripts.
- **Re-categorizing already-saved data:** `localStorage` stores categorized lines (`amount - label, Category (dd/mm/yy)`). Editing `CATEGORY_KEYWORDS` only affects *uncategorized* lines when parsed — to re-run keyword auto-detection on old data, clear memory and re-paste raw uncategorized lines (e.g., from `data.txt`).
- **No cross-tab auto-refresh yet:** `window.addEventListener('storage', ...)` is not wired up, so changes made in one open browser tab require a refresh in other already-open tabs.
- **Serve over HTTP, not `file://`:** Use `.\serve.ps1` (`http://localhost:1904/`) so `localStorage`, IndexedDB, URL params, and `navigator.clipboard` work consistently across all 6 pages.

### Data & Legacy Files
- **`data.txt` line 64 typo:** `90 - Cold Drinks ( 26/10/20 )` has year `20` (`2020`) instead of `26` (`2026`).
- **Legacy artifacts kept for reference:** `cat_analyzer.html`, `css/exp.css`, and root `project.md` are no longer part of the active app; do not confuse root `project.md` with the up-to-date `info/project.md`.
- **Keep docs synced:** Always update `info/project.md` and `info/memory.md` at the end of every change.
