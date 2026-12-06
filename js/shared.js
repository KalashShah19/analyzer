// =============================================
//  Shared Core Store & Utilities (shared.js)
//  Single source of truth across all pages
// =============================================

(function (global) {
    'use strict';

    const STORAGE_KEY = 'analyzer_expenses_data';
    const BUDGET_KEY = 'analyzer_budgets';
    const SUBCATEGORIES_KEY = 'analyzer_subcategories';

    const CATEGORIES = [
        "Food",
        "Football",
        "Shokh",
        "Entertainment",
        "Gadgets",
        "Fuel",
        "Bills",
        "Shopping",
        "Chocolates",
        "Travel"
    ];

    const CATEGORY_COLORS = {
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
        "Uncategorized": "#95A5A6",
        "Others":        "#9d9db5"
    };

    // Priority-ordered keywords (first match wins)
    const CATEGORY_KEYWORDS = {
        "Football": [
            "football", "turf", "jersey", "jerseys", "shin guard", "boots", "studs", "soccer"
        ],
        "Chocolates": [
            "chocolate", "icecream", "ice cream", "chocos", "coco", "kitkat", "dairy milk",
            "oreo", "cookies", "candy", "5star", "silk", "brownie", "cadbury", "nutella",
            "pastry", "waffle", "thickshake", "dessert", "muesli", "biscuit", "biscuits"
        ],
        "Fuel": [
            "petrol", "diesel", "fuel", "cng", "pump"
        ],
        "Bills": [
            "bill", "recharge", "electricity", "electric", "wifi", "internet", "rent", "emi",
            "insurance", "premium", "maintenance", "repair", "mummy", "papa", "society",
            "gtpl", "airtel", "jio", "vi", "data", "bad debt", "haircut", "trim", "membership",
            "puncture", "mendate", "deposit", "report", "x-ray", "xray", "root canal", "fees",
            "licence", "medicine", "tyres", "air", "hosting", "web", "banner", "print", "shelf"
        ],
        "Travel": [
            "ticket", "train", "uber", "auto", "rickshaw", "rikshaw", "flight", "rental", "cab",
            "travel", "trip", "hotel", "booking", "airbnb", "toll", "parking", "highway",
            "rapido", "irctc", "bus", "fastag", "van", "pass"
        ],
        "Gadgets": [
            "phone", "mobile", "laptop", "earphones", "headphones", "charger", "cable", "adapter",
            "gadget", "electronic", "screen guard", "mouse", "cover", "keyboard", "speaker",
            "powerbank", "pendrive", "tablet", "watch", "smartwatch", "strap", "cleaning",
            "trimmer", "neckband", "tws", "refrigerator", "tv", "monitor", "calculator", "mould",
            "bottle", "brush", "stappler", "stapler"
        ],
        "Entertainment": [
            "movie", "gaming", "game"
        ],
        "Shokh": [
            "perfume", "gloves", "keychain", "shokh", "sunglasses", "bracelet", "8 ball pool", "pool", 
            "swimming", "pickleball", "toy", "ring", "so2", "gift", "bowling", "book", "badminton", "bgmi"
        ],
        "Shopping": [
            "clothes", "pant", "shirt", "tshirt", "t-shirt", "jeans", "shoes", "sneakers",
            "shopping", "dress", "kurta", "blazer", "jacket", "shorts", "hoodie", "sweater",
            "socks", "slippers", "sliders", "slides", "bag", "dmart", "crocs", "facewash", "face wash", 
            "cream", "skincare", "diary", "pen", "mojdi", "soap", "shampoo"
        ],
        "Food": [
            "pizza", "burger", "restaurant", "food", "lunch", "dinner", "breakfast", "snack",
            "nasto", "pav bhaji", "vada pav", "vadapav", "samosa", "tea", "chai", "coffee",
            "juice", "dosa", "idli", "thali", "nasta", "meal", "maggi", "noodles", "sandwich",
            "milkshake", "cake", "tiramisu", "bakery", "sweets", "pani puri", "momos", "fries",
            "pasta", "manchurian", "soup", "lassi", "puff", "dabeli", "poha", "kachori", "jalebi",
            "cafe", "starbucks", "dominos", "zomato", "swiggy", "biryani", "frankie", "chinese",
            "fried rice", "spring roll", "coconut", "cold drink", "cold drinks", "soda", "grocery",
            "groceries", "water", "milk", "pav", "fruits", "vegitables", "vegetables", "mango",
            "curd", "cheese", "butter"
        ]
    };

    // Built-in default subcategories
    const DEFAULT_SUBCATEGORIES = {
        "Football": ["Jersey", "Turf"]
    };

    // Built-in subcategory keyword hints (in addition to automatic subcategory-name matching)
    const SUBCATEGORY_KEYWORDS = {
        "Football": {
            "Jersey": ["jersey", "jerseys"],
            "Turf": ["turf"]
        }
    };

    // =============================================
    //  SUBCATEGORY STORAGE & MANAGEMENT
    // =============================================

    function getSubcategoriesMap() {
        const map = {};
        CATEGORIES.forEach(cat => {
            map[cat] = DEFAULT_SUBCATEGORIES[cat] ? [...DEFAULT_SUBCATEGORIES[cat]] : [];
        });

        try {
            const raw = localStorage.getItem(SUBCATEGORIES_KEY);
            if (raw) {
                const saved = JSON.parse(raw);
                if (saved && typeof saved === 'object') {
                    for (const [cat, list] of Object.entries(saved)) {
                        if (!Array.isArray(list)) continue;
                        if (!map[cat]) map[cat] = [];
                        list.forEach(sub => {
                            const cleaned = String(sub || '').trim();
                            if (cleaned && !map[cat].some(s => s.toLowerCase() === cleaned.toLowerCase())) {
                                map[cat].push(cleaned);
                            }
                        });
                    }
                }
            }
        } catch (e) {
            console.warn('Could not load subcategories:', e);
        }

        return map;
    }

    function saveSubcategoriesMap(map) {
        try {
            localStorage.setItem(SUBCATEGORIES_KEY, JSON.stringify(map));
        } catch (e) {
            console.warn('Could not save subcategories:', e);
        }
    }

    function getSubcategories(category) {
        const map = getSubcategoriesMap();
        return map[category] ? [...map[category]] : [];
    }

    function addSubcategory(category, subName) {
        const cat = String(category || '').trim();
        const cleaned = String(subName || '').trim().replace(/[(),>]/g, '');

        if (!cat || !CATEGORIES.includes(cat)) {
            return { ok: false, error: 'Invalid category.' };
        }
        if (!cleaned) {
            return { ok: false, error: 'Subcategory name cannot be empty.' };
        }

        const map = getSubcategoriesMap();
        if (!map[cat]) map[cat] = [];

        const existing = map[cat].find(s => s.toLowerCase() === cleaned.toLowerCase());
        if (existing) {
            return { ok: false, exists: true, name: existing, error: `Subcategory "${existing}" already exists under ${cat}.` };
        }

        map[cat].push(cleaned);
        saveSubcategoriesMap(map);
        return { ok: true, name: cleaned };
    }

    function removeSubcategory(category, subName) {
        const map = getSubcategoriesMap();
        if (!map[category]) return false;
        const defaults = DEFAULT_SUBCATEGORIES[category] || [];
        if (defaults.some(d => d.toLowerCase() === String(subName).toLowerCase())) {
            return false; // keep default seeded subcategories intact
        }
        const before = map[category].length;
        map[category] = map[category].filter(s => s.toLowerCase() !== String(subName).toLowerCase());
        if (map[category].length !== before) {
            saveSubcategoriesMap(map);
            return true;
        }
        return false;
    }

    function ensureSubcategoryRegistered(category, subName) {
        const cleaned = String(subName || '').trim();
        if (!category || !cleaned) return;
        const map = getSubcategoriesMap();
        if (!map[category]) return;
        if (!map[category].some(s => s.toLowerCase() === cleaned.toLowerCase())) {
            map[category].push(cleaned);
            saveSubcategoriesMap(map);
        }
    }

    // =============================================
    //  AUTO-DETECTION
    // =============================================

    function detectCategory(text) {
        const lower = String(text || '').toLowerCase();
        for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
            for (const keyword of keywords) {
                if (lower.includes(keyword.toLowerCase())) {
                    return category;
                }
            }
        }
        return null;
    }

    function detectCategoryOrUncategorized(text) {
        return detectCategory(text) || 'Uncategorized';
    }

    function detectSubcategory(text, category) {
        if (!category) return '';
        const lower = String(text || '').toLowerCase();
        const subs = getSubcategories(category);
        if (subs.length === 0) return '';

        const catHints = SUBCATEGORY_KEYWORDS[category] || {};

        // 1. Check explicit keyword hints first
        for (const sub of subs) {
            const hints = catHints[sub];
            if (hints && hints.some(kw => lower.includes(kw))) {
                return sub;
            }
        }

        // 2. Fallback: match subcategory name directly in label (supports custom subcategories)
        for (const sub of subs) {
            if (sub.length >= 2 && lower.includes(sub.toLowerCase())) {
                return sub;
            }
        }

        return '';
    }

    // =============================================
    //  PARSING & SERIALIZATION
    // =============================================

    // Supports:
    //   200 - pizza, Food (21/02/25)
    //   335 - Football Jersey, Football > Jersey (07/11/26)
    //   150 - Football Turf (25/11/26)
    const WITH_CAT_PATTERN = /^\s*(\d+(?:\.\d+)?)\s*-\s*([^,]+),\s*([^()]+)\s*\(\s*(\d{1,2})\/(\d{1,2})\/(\d{2,4})\s*\)\s*$/;
    const WITHOUT_CAT_PATTERN = /^\s*(\d+(?:\.\d+)?)\s*-\s*([^()]+)\s*\(\s*(\d{1,2})\/(\d{1,2})\/(\d{2,4})\s*\)\s*$/;

    function parseYear(rawYear) {
        const y = parseInt(rawYear, 10);
        return rawYear.length === 4 ? y : 2000 + y;
    }

    function splitCategoryField(rawCatField) {
        const cleaned = String(rawCatField || '').trim();
        const sepIdx = cleaned.indexOf('>');
        if (sepIdx !== -1) {
            return {
                category: cleaned.slice(0, sepIdx).trim(),
                subcategory: cleaned.slice(sepIdx + 1).trim()
            };
        }
        return { category: cleaned, subcategory: '' };
    }

    function parseExpenses(inputText, options = {}) {
        const {
            fallbackUncategorized = false,
            autoDetectSubcategoryOnCategorized = false
        } = options;

        if (!inputText) return [];
        const lines = String(inputText).split(/\r?\n/);
        const expenses = [];

        for (let i = 0; i < lines.length; i++) {
            const trimmed = lines[i].trim();
            if (!trimmed) continue;

            let match = trimmed.match(WITH_CAT_PATTERN);
            if (match) {
                const amount = parseFloat(match[1]);
                const label = match[2].trim();
                let { category, subcategory } = splitCategoryField(match[3]);
                const day = parseInt(match[4], 10);
                const month = parseInt(match[5], 10);
                const year = parseYear(match[6]);

                if (subcategory) {
                    ensureSubcategoryRegistered(category, subcategory);
                } else if (autoDetectSubcategoryOnCategorized) {
                    subcategory = detectSubcategory(label, category);
                }

                const dd = String(day).padStart(2, '0');
                const mm = String(month).padStart(2, '0');
                const yy = String(year).slice(-2);

                expenses.push({
                    amount,
                    label,
                    category,
                    subcategory,
                    day,
                    month,
                    year,
                    dateStr: `${dd}/${mm}/${yy}`,
                    dateNum: year * 10000 + month * 100 + day,
                    raw: trimmed
                });
                continue;
            }

            match = trimmed.match(WITHOUT_CAT_PATTERN);
            if (match) {
                const amount = parseFloat(match[1]);
                const label = match[2].trim();
                const detectedCat = fallbackUncategorized ? detectCategoryOrUncategorized(label) : detectCategory(label);
                const detectedSub = detectedCat && detectedCat !== 'Uncategorized' ? detectSubcategory(label, detectedCat) : '';
                const day = parseInt(match[3], 10);
                const month = parseInt(match[4], 10);
                const year = parseYear(match[5]);

                const dd = String(day).padStart(2, '0');
                const mm = String(month).padStart(2, '0');
                const yy = String(year).slice(-2);

                expenses.push({
                    amount,
                    label,
                    category: detectedCat,
                    subcategory: detectedSub,
                    day,
                    month,
                    year,
                    dateStr: `${dd}/${mm}/${yy}`,
                    dateNum: year * 10000 + month * 100 + day,
                    raw: trimmed
                });
            }
        }

        return expenses;
    }

    function formatExpenseLine(exp, spaceInParens = false) {
        const dd = String(exp.day).padStart(2, '0');
        const mm = String(exp.month).padStart(2, '0');
        const yy = String(exp.year).slice(-2);
        const catPart = exp.subcategory ? `${exp.category} > ${exp.subcategory}` : exp.category;
        const datePart = spaceInParens ? `( ${dd}/${mm}/${yy} )` : `(${dd}/${mm}/${yy})`;
        return `${exp.amount} - ${exp.label}, ${catPart} ${datePart}`;
    }

    function serializeExpenses(expenses) {
        const out = new Array(expenses.length);
        for (let i = 0; i < expenses.length; i++) {
            out[i] = formatExpenseLine(expenses[i], false);
        }
        return out.join('\n');
    }

    // =============================================
    //  STORAGE HELPERS (localStorage + IndexedDB fallback for unlimited lines)
    // =============================================

    const IDB_NAME = 'FinanceAnalyzerDB';
    const IDB_STORE = 'kv';
    const IDB_OVERFLOW_FLAG = 'analyzer_expenses_in_idb';

    function openIDB() {
        return new Promise((resolve, reject) => {
            if (typeof indexedDB === 'undefined') {
                reject(new Error('IndexedDB unavailable'));
                return;
            }
            const req = indexedDB.open(IDB_NAME, 1);
            req.onupgradeneeded = () => {
                const db = req.result;
                if (!db.objectStoreNames.contains(IDB_STORE)) {
                    db.createObjectStore(IDB_STORE);
                }
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
        });
    }

    async function idbSet(key, value) {
        const db = await openIDB();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(IDB_STORE, 'readwrite');
            tx.objectStore(IDB_STORE).put(value, key);
            tx.oncomplete = () => { db.close(); resolve(true); };
            tx.onerror = () => { db.close(); reject(tx.error); };
        });
    }

    async function idbGet(key) {
        const db = await openIDB();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(IDB_STORE, 'readonly');
            const req = tx.objectStore(IDB_STORE).get(key);
            req.onsuccess = () => { db.close(); resolve(req.result || ''); };
            req.onerror = () => { db.close(); reject(req.error); };
        });
    }

    async function idbDelete(key) {
        const db = await openIDB();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(IDB_STORE, 'readwrite');
            tx.objectStore(IDB_STORE).delete(key);
            tx.oncomplete = () => { db.close(); resolve(true); };
            tx.onerror = () => { db.close(); reject(tx.error); };
        });
    }

    function saveExpensesText(rawText) {
        try {
            localStorage.setItem(STORAGE_KEY, rawText);
            localStorage.removeItem(IDB_OVERFLOW_FLAG);
            idbDelete(STORAGE_KEY).catch(() => {});
            return true;
        } catch (e) {
            // QuotaExceededError for very large datasets -> spill to IndexedDB
            console.warn('localStorage quota exceeded, falling back to IndexedDB:', e);
            try {
                localStorage.removeItem(STORAGE_KEY);
                localStorage.setItem(IDB_OVERFLOW_FLAG, '1');
            } catch (_) {}
            idbSet(STORAGE_KEY, rawText).catch(err => console.warn('IndexedDB save failed:', err));
            return 'idb';
        }
    }

    function loadExpensesText() {
        try {
            return localStorage.getItem(STORAGE_KEY) || '';
        } catch (e) {
            console.warn('Could not load expenses from localStorage:', e);
            return '';
        }
    }

    async function loadExpensesTextAsync() {
        const ls = loadExpensesText();
        if (ls) return ls;
        try {
            if (localStorage.getItem(IDB_OVERFLOW_FLAG) === '1') {
                return await idbGet(STORAGE_KEY);
            }
        } catch (e) {
            console.warn('IndexedDB load failed:', e);
        }
        return '';
    }

    function clearExpensesStorage() {
        try {
            localStorage.removeItem(STORAGE_KEY);
            localStorage.removeItem(IDB_OVERFLOW_FLAG);
        } catch (_) {}
        idbDelete(STORAGE_KEY).catch(() => {});
    }

    function getBudgets() {
        let budgets = { overallLimit: 17000, categories: {} };
        try {
            const raw = localStorage.getItem(BUDGET_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && typeof parsed === 'object') {
                    budgets = parsed;
                }
            }
        } catch (e) {
            console.warn('Could not parse budgets:', e);
        }
        if (typeof budgets.overallLimit !== 'number' || isNaN(budgets.overallLimit)) {
            budgets.overallLimit = 17000;
        }
        if (!budgets.categories || typeof budgets.categories !== 'object') {
            budgets.categories = {};
        }
        if (!budgets.subcategories || typeof budgets.subcategories !== 'object') {
            budgets.subcategories = {};
        }
        // Clean up any legacy removed category keys (e.g., Miscellaneous)
        Object.keys(budgets.categories).forEach(k => {
            if (!CATEGORIES.includes(k)) delete budgets.categories[k];
        });
        Object.keys(budgets.subcategories).forEach(k => {
            const p = parseSubcategoryBudgetKey(k);
            if (!p || !CATEGORIES.includes(p.category)) delete budgets.subcategories[k];
        });
        return budgets;
    }

    function saveBudgetsData(budgets) {
        try {
            localStorage.setItem(BUDGET_KEY, JSON.stringify(budgets));
            return true;
        } catch (e) {
            console.warn('Could not save budgets:', e);
            return false;
        }
    }

    function makeSubcategoryBudgetKey(cat, sub) {
        return `${cat} > ${sub}`;
    }

    function parseSubcategoryBudgetKey(key) {
        const idx = String(key || '').indexOf('>');
        if (idx === -1) return null;
        return {
            category: key.slice(0, idx).trim(),
            subcategory: key.slice(idx + 1).trim()
        };
    }

    function computeTotalAllocatedBudget(budgets) {
        const catLimits = budgets.categories || {};
        const subLimits = budgets.subcategories || {};
        let total = 0;

        for (const [, limit] of Object.entries(catLimits)) {
            if (limit > 0) total += limit;
        }

        // Only add subcategory limits to overall allocation when parent category itself is NOT budgeted
        for (const [subKey, limit] of Object.entries(subLimits)) {
            if (!(limit > 0)) continue;
            const parsed = parseSubcategoryBudgetKey(subKey);
            if (!parsed) continue;
            if (!(catLimits[parsed.category] > 0)) {
                total += limit;
            }
        }

        return total;
    }

    function getSurpassedBudgets(expenses, explicitMonthKey = null) {
        if (!expenses || expenses.length === 0) return { monthKey: null, alerts: [] };
        const budgets = getBudgets();
        const catLimits = budgets.categories || {};
        const subLimits = budgets.subcategories || {};

        let monthKey = explicitMonthKey;
        if (!monthKey) {
            const now = new Date();
            const curKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
            const hasCurrent = expenses.some(e => `${e.year}-${String(e.month).padStart(2, '0')}` === curKey);
            if (hasCurrent) {
                monthKey = curKey;
            } else {
                let latest = '';
                for (let i = 0; i < expenses.length; i++) {
                    const k = `${expenses[i].year}-${String(expenses[i].month).padStart(2, '0')}`;
                    if (k > latest) latest = k;
                }
                monthKey = latest;
            }
        }

        if (!monthKey) return { monthKey: null, alerts: [] };
        const [yyyy, mm] = monthKey.split('-').map(Number);

        const catSpent = {};
        const subSpent = {};
        let totalSpent = 0;
        let othersSpent = 0;

        for (let i = 0; i < expenses.length; i++) {
            const e = expenses[i];
            if (e.year === yyyy && e.month === mm) {
                catSpent[e.category] = (catSpent[e.category] || 0) + e.amount;
                totalSpent += e.amount;

                const subKey = e.subcategory ? makeSubcategoryBudgetKey(e.category, e.subcategory) : null;
                if (subKey) {
                    subSpent[subKey] = (subSpent[subKey] || 0) + e.amount;
                }

                const coveredByCat = catLimits[e.category] > 0;
                const coveredBySub = subKey && subLimits[subKey] > 0;
                if (!coveredByCat && !coveredBySub) {
                    othersSpent += e.amount;
                }
            }
        }

        const alerts = [];

        // Check each configured category budget
        for (const [cat, limit] of Object.entries(catLimits)) {
            if (limit > 0) {
                const spent = catSpent[cat] || 0;
                if (spent > limit) {
                    alerts.push({
                        category: cat,
                        spent,
                        limit,
                        exceededBy: spent - limit,
                        monthKey,
                        isOverall: false,
                        isSubcategory: false
                    });
                }
            }
        }

        // Check each configured subcategory budget
        for (const [subKey, limit] of Object.entries(subLimits)) {
            if (limit > 0) {
                const spent = subSpent[subKey] || 0;
                if (spent > limit) {
                    alerts.push({
                        category: subKey,
                        spent,
                        limit,
                        exceededBy: spent - limit,
                        monthKey,
                        isOverall: false,
                        isSubcategory: true
                    });
                }
            }
        }

        // Check Others / Extras bucket
        const totalAllocated = computeTotalAllocatedBudget(budgets);
        const othersLimit = budgets.overallLimit - totalAllocated;
        if (othersLimit > 0 && othersSpent > othersLimit) {
            alerts.push({
                category: 'Others / Extras',
                spent: othersSpent,
                limit: othersLimit,
                exceededBy: othersSpent - othersLimit,
                monthKey,
                isOverall: false,
                isSubcategory: false
            });
        }

        // Check Overall limit
        if (budgets.overallLimit > 0 && totalSpent > budgets.overallLimit) {
            alerts.push({
                category: 'Overall',
                spent: totalSpent,
                limit: budgets.overallLimit,
                exceededBy: totalSpent - budgets.overallLimit,
                monthKey,
                isOverall: true,
                isSubcategory: false
            });
        }

        return { monthKey, alerts };
    }

    // =============================================
    //  SAFE MATH, DATE & UI UTILITIES
    // =============================================

    function safeMin(numbers) {
        if (!numbers || numbers.length === 0) return 0;
        let min = numbers[0];
        for (let i = 1; i < numbers.length; i++) {
            if (numbers[i] < min) min = numbers[i];
        }
        return min;
    }

    function safeMax(numbers) {
        if (!numbers || numbers.length === 0) return 0;
        let max = numbers[0];
        for (let i = 1; i < numbers.length; i++) {
            if (numbers[i] > max) max = numbers[i];
        }
        return max;
    }

    function safeSum(numbers) {
        if (!numbers || numbers.length === 0) return 0;
        let total = 0;
        for (let i = 0; i < numbers.length; i++) {
            total += numbers[i];
        }
        return total;
    }

    function getExpenseDateNum(e) {
        return e.dateNum || (e.year * 10000 + e.month * 100 + e.day);
    }

    function parseLocalDateInput(yyyyMmDd) {
        if (!yyyyMmDd) return null;
        const parts = yyyyMmDd.split('-').map(Number);
        if (parts.length !== 3 || parts.some(isNaN)) return null;
        return parts[0] * 10000 + parts[1] * 100 + parts[2];
    }

    function escapeHtml(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function getCategoryColor(cat) {
        return CATEGORY_COLORS[cat] || '#95A5A6';
    }

    let _toastTimer = null;
    function showToast(message) {
        const toast = document.getElementById('toast');
        if (!toast) return;
        toast.textContent = message;
        toast.classList.add('visible');
        if (_toastTimer) clearTimeout(_toastTimer);
        _toastTimer = setTimeout(() => {
            toast.classList.remove('visible');
        }, 3000);
    }

    global.FinanceStore = {
        STORAGE_KEY,
        BUDGET_KEY,
        SUBCATEGORIES_KEY,
        CATEGORIES,
        CATEGORY_COLORS,
        CATEGORY_KEYWORDS,
        DEFAULT_SUBCATEGORIES,
        SUBCATEGORY_KEYWORDS,
        getSubcategoriesMap,
        saveSubcategoriesMap,
        getSubcategories,
        addSubcategory,
        removeSubcategory,
        ensureSubcategoryRegistered,
        detectCategory,
        detectCategoryOrUncategorized,
        detectSubcategory,
        parseExpenses,
        formatExpenseLine,
        serializeExpenses,
        saveExpensesText,
        loadExpensesText,
        loadExpensesTextAsync,
        clearExpensesStorage,
        getBudgets,
        saveBudgetsData,
        makeSubcategoryBudgetKey,
        parseSubcategoryBudgetKey,
        computeTotalAllocatedBudget,
        getSurpassedBudgets,
        safeMin,
        safeMax,
        safeSum,
        getExpenseDateNum,
        parseLocalDateInput,
        escapeHtml,
        getCategoryColor,
        showToast
    };
})(window);
