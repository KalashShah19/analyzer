# Personal Finance Analyzer

A **client-side personal finance toolkit** built with vanilla HTML, CSS, and JavaScript. The project consists of three independent modules for entering, categorizing, and analyzing personal expenses — all running entirely in the browser with zero backend dependencies.

---

## Table of Contents

- [Overview](#overview)
- [Project Structure](#project-structure)
- [Modules](#modules)
  - [1. Expense Entry (`exp.html`)](#1-expense-entry-exphtml)
  - [2. Expense Categorizer (`cat.html`)](#2-expense-categorizer-cathtml)
  - [3. Basic Finance Analyzer (`index.html`)](#3-basic-finance-analyzer-indexhtml)
  - [4. Category-Wise Analyzer (`cat_analyzer.html`)](#4-category-wise-analyzer-cat_analyzerhtml)
- [Data Formats](#data-formats)
- [Architecture](#architecture)
- [Tech Stack](#tech-stack)
- [How to Run](#how-to-run)
- [Future Enhancements](#future-enhancements)

---

## Overview

The project provides a complete personal expense tracking workflow:

1. **Enter** individual expenses via a form → get a formatted string auto-copied to clipboard.
2. **Categorize** a batch of raw expenses by assigning categories (with keyword-based auto-detection).
3. **Analyze** pasted expense data to produce monthly, yearly, label-wise, and category-wise statistics, growth trends, and insights.

There is no server, database, or build step. Everything runs as static HTML files opened directly in a browser.

---

## Project Structure

```
analyzer/
├── index.html              # Basic Finance Analyzer (label-based, no categories)
├── exp.html                # Expense Entry Form
├── cat.html                # Expense Categorizer (assign categories to raw lines)
├── cat_analyzer.html       # Category-Wise Analyzer (full stats with categories)
├── enhancements.txt        # Planned enhancements (currently empty)
├── project.md              # This file
├── css/
│   ├── styles.css          # Styles for index.html
│   ├── exp.css             # Styles for exp.html
│   └── cat.css             # Styles for cat.html
└── js/
    ├── app.js              # Logic for index.html (basic analyzer)
    ├── exp.js              # Logic for exp.html (expense entry)
    └── cat.js              # Logic for cat.html (categorizer)
```

> **Note:** `cat_analyzer.html` has its CSS and JS embedded inline (no external files).

---

## Modules

### 1. Expense Entry (`exp.html`)

**Purpose:** Quickly create a formatted expense string and copy it to the clipboard.

| Field    | Type       | Details                                                                          |
| -------- | ---------- | -------------------------------------------------------------------------------- |
| Name     | Text input | Description of the expense (e.g., "pizza")                                       |
| Date     | Date input | Auto-filled with today's date                                                    |
| Category | Select     | Food, Shokh, Entertainment, Gadgets, Fuel, Bills, Shopping, Chocolates, Travel, Miscellaneous |
| Amount   | Number     | Expense amount                                                                   |

**Output format:** `<amount> - <name>, <category> ( <dd/mm/yy> )`
Example: `200 - pizza, Food ( 21/02/25 )`

- On submit, the formatted string is displayed and **silently copied** to clipboard via `navigator.clipboard.writeText()`.
- Styled with a modern gradient background, glassmorphism card, and smooth fade-in animation.

**Files:** [`exp.html`](file:///c:/Kalash/Github/analyzer/exp.html) · [`js/exp.js`](file:///c:/Kalash/Github/analyzer/js/exp.js) · [`css/exp.css`](file:///c:/Kalash/Github/analyzer/css/exp.css)

---

### 2. Expense Category Manager (`cat.html`)

**Purpose:** Comprehensive interactive manager for viewing, searching, and updating categories of all saved expenses in memory (`localStorage`).

**Features:**
- **Auto-Sync:** Auto-loads saved expenses from browser memory on open.
- **Real-Time Search:** Search dynamically across description, category, amount, and date with instant visual highlights.
- **Filter & Sort:** Filter by specific categories; sort by date, amount, or label name.
- **In-Place Category Changing:** Select any of the 11 categories via styled dropdowns. Changes immediately update in memory and persist across pages.
- **Add / Paste Drawer:** Easily paste batches of raw or categorized lines; auto-detects categories using keywords.
- **Deletion:** Remove individual rows with instant memory update.

**Files:** [`cat.html`](file:///c:/Kalash/Github/analyzer/cat.html) · [`js/cat.js`](file:///c:/Kalash/Github/analyzer/js/cat.js) · [`css/cat.css`](file:///c:/Kalash/Github/analyzer/css/cat.css)

---

### 3. Personal Finance Analyzer (`index.html`)

**Purpose:** Complete financial intelligence dashboard with interactive charts, date range filtering, auto-categorization, in-place category management, and auto-restoration from memory.

**Key Capabilities:**
- **Auto-Restore on Open:** Automatically reads saved expenses from `localStorage` and immediately renders statistics and charts without requiring manual clicks.
- **Memory Indicator:** Shows current count of expenses stored in memory with a one-click Clear option.
- **All Expenses Table with Live Search:** View all expenses, filter in real-time, and change any category on the fly. Changing a category immediately recalibrates all statistics and charts!
- **Interactive Visuals:** Monthly Expense Trend line chart and Category Breakdown doughnut chart (Chart.js with fallback).
- **Date Range Filter:** Dynamic filtering from / to dates with quick clear and count feedback.
- **5 Detailed Statistics Tables:** Category-wise, Monthly, Yearly, Label-wise, and Month-over-Month Growth.

**Files:** [`index.html`](file:///c:/Kalash/Github/analyzer/index.html) · [`js/app.js`](file:///c:/Kalash/Github/analyzer/js/app.js) · [`css/styles.css`](file:///c:/Kalash/Github/analyzer/css/styles.css)

---

### 4. Category-Wise Analyzer (`cat_analyzer.html`)

**Purpose:** Extended analyzer that parses expenses **with categories** and adds category-level breakdowns.

**Expected input format (one per line):**
```
<amount> - <label>, <category> (<dd/mm/yy>)
```
Example:
```
200 - pizza, Food (21/02/25)
150 - petrol, Fuel (22/02/25)
```

**Regex pattern:** `^\s*(\d+(?:\.\d+)?)\s*-\s*([a-zA-Z0-9 ]+),\s*([a-zA-Z0-9 ]+)\s*\(\s*(\d{2})\/(\d{2})\/(\d{2})\s*\)\s*$`

**Statistics generated:** Everything from the Basic Analyzer **plus:**

| Section                     | Details                                       |
| --------------------------- | --------------------------------------------- |
| Category-wise Statistics    | Total, monthly breakdown, yearly breakdown per category |

**Keyboard shortcut:** `Ctrl + Enter` triggers analysis.

**File:** [`cat_analyzer.html`](file:///c:/Kalash/Github/analyzer/cat_analyzer.html) (self-contained — inline CSS and JS)

---

## Data Formats

The project uses two text-based expense formats:

### Without Category (for `index.html`)
```
<amount> - <label> (<dd/mm/yy>)
```

### With Category (for `cat_analyzer.html`)
```
<amount> - <label>, <category> (<dd/mm/yy>)
```

The **Expense Entry** form (`exp.html`) outputs the **with-category** format.
The **Categorizer** (`cat.html`) converts the **without-category** format to the **with-category** format.

**Data flow:**
```
exp.html  ──────────────────────────────────► cat_analyzer.html
                                                  (with category)

Manual text  ──► cat.html (add categories) ──► cat_analyzer.html

Manual text  ──────────────────────────────► index.html
                                                  (without category)
```

---

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│                     Browser (Client-Side Only)           │
│                                                         │
│  ┌──────────┐    ┌──────────────┐    ┌───────────────┐  │
│  │ exp.html │    │   cat.html   │    │  index.html   │  │
│  │ (Entry)  │    │ (Categorize) │    │  (Analyze)    │  │
│  └──────────┘    └──────────────┘    └───────────────┘  │
│                                                         │
│                  ┌──────────────────┐                    │
│                  │ cat_analyzer.html│                    │
│                  │ (Full Analysis)  │                    │
│                  └──────────────────┘                    │
│                                                         │
│  No server • No database • No build step • Copy/Paste   │
└─────────────────────────────────────────────────────────┘
```

- **No inter-page navigation** — each module is independent.
- **Data transfer** between modules is done via **clipboard copy/paste**.
- All parsing, statistics, and rendering happen in the browser via vanilla JS.

---

## Tech Stack

| Layer  | Technology          |
| ------ | ------------------- |
| Markup | HTML5               |
| Style  | Vanilla CSS         |
| Logic  | Vanilla JavaScript  |
| Server | None (static files) |

---

## How to Run

1. Clone the repository:
   ```bash
   git clone https://github.com/KalashShah19/analyzer.git
   ```
2. Open any `.html` file directly in a browser — no server required.
3. Typical workflow:
   - Use `exp.html` to format individual expenses → clipboard
   - Paste batch into `cat.html` to assign categories → copy output
   - Paste categorized data into `cat_analyzer.html` for full analysis
   - Or paste raw data into `index.html` for basic analysis

---

## Future Enhancements

> The `enhancements.txt` file is currently empty. Potential improvements include:

- **Unified single-page app** — combine all modules into one tabbed interface
- **Persistent storage** — save expenses to `localStorage` or IndexedDB
- **Chart visualizations** — integrate a charting library (Chart.js / D3.js) for graphs
- **CSV/JSON export** — download analyzed data
- **Date range filtering** — analyze specific time periods
- **Budget tracking** — set monthly budgets per category and track progress
- **Dark mode** — toggle between light and dark themes
- **Mobile-first redesign** — improve UX on smaller screens
