// =============================================
//  Reusable Interactive Table Engine (table.js)
//  Supports: search filter, dropdown filters,
//  column sorting, dynamic filtered footer totals,
//  and pagination (default 10 rows).
// =============================================

(function (global) {
    'use strict';

    const instances = {};

    function escapeHtml(str) {
        if (global.FinanceStore && global.FinanceStore.escapeHtml) {
            return global.FinanceStore.escapeHtml(str);
        }
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function create(config) {
        const id = config.id || config.containerId;
        const prev = instances[id];

        const state = {
            id,
            containerId: config.containerId,
            columns: config.columns || [],
            rows: config.rows || [],
            pageSize: config.pageSize !== undefined ? config.pageSize : 10,
            searchable: config.searchable !== false,
            searchPlaceholder: config.searchPlaceholder || 'Filter rows...',
            searchFields: config.searchFields || null,
            dropdownFilters: config.dropdownFilters || [],
            showFooterTotal: config.showFooterTotal !== false,
            footerLabel: config.footerLabel || 'Total',
            customFooter: config.customFooter || null,
            emptyMessage: config.emptyMessage || 'No matching records found.',
            // Preserve user's active filter/sort/page across re-renders if requested
            searchQuery: config.preserveState && prev ? prev.searchQuery : '',
            filterValues: config.preserveState && prev ? { ...prev.filterValues } : {},
            sortKey: (config.preserveState && prev && prev.sortKey)
                ? prev.sortKey
                : (config.defaultSort ? config.defaultSort.key : null),
            sortDir: (config.preserveState && prev && prev.sortDir)
                ? prev.sortDir
                : (config.defaultSort ? config.defaultSort.dir : 'desc'),
            currentPage: config.preserveState && prev ? prev.currentPage : 1
        };

        // Ensure dropdown filter defaults
        state.dropdownFilters.forEach(f => {
            if (!(f.key in state.filterValues)) {
                state.filterValues[f.key] = 'ALL';
            } else {
                // Validate existing option still exists
                const validVals = new Set(['ALL', ...f.options.map(o => typeof o === 'object' ? o.value : o)]);
                if (!validVals.has(state.filterValues[f.key])) {
                    state.filterValues[f.key] = 'ALL';
                }
            }
        });

        instances[id] = state;
        render(id);
        return state;
    }

    function getFilteredAndSorted(state) {
        const q = (state.searchQuery || '').trim().toLowerCase();

        let result = state.rows.filter(row => {
            // Dropdown filters
            for (let i = 0; i < state.dropdownFilters.length; i++) {
                const f = state.dropdownFilters[i];
                const val = state.filterValues[f.key];
                if (val && val !== 'ALL') {
                    if (typeof f.predicate === 'function') {
                        if (!f.predicate(row, val)) return false;
                    } else if (String(row[f.key] ?? '') !== val) {
                        return false;
                    }
                }
            }

            // Text search
            if (q) {
                let target = '';
                if (typeof state.searchFields === 'function') {
                    target = String(state.searchFields(row) || '').toLowerCase();
                } else {
                    target = state.columns.map(c => row[c.key] ?? '').join(' ').toLowerCase();
                }
                if (!target.includes(q)) return false;
            }

            return true;
        });

        // Sort
        if (state.sortKey) {
            const col = state.columns.find(c => c.key === state.sortKey);
            const dirMul = state.sortDir === 'asc' ? 1 : -1;
            const sortType = col && col.sortType ? col.sortType : 'auto';
            const sortValFn = col && typeof col.sortValue === 'function' ? col.sortValue : null;

            result = [...result].sort((a, b) => {
                const va = sortValFn ? sortValFn(a) : a[state.sortKey];
                const vb = sortValFn ? sortValFn(b) : b[state.sortKey];

                if (va == null && vb == null) return 0;
                if (va == null) return 1;
                if (vb == null) return -1;

                if (sortType === 'number' || (sortType === 'auto' && typeof va === 'number' && typeof vb === 'number')) {
                    return (Number(va) - Number(vb)) * dirMul;
                }
                return String(va).localeCompare(String(vb), undefined, { numeric: true, sensitivity: 'base' }) * dirMul;
            });
        }

        return result;
    }

    function computeFooterHtml(state, filteredRows) {
        if (!state.showFooterTotal || filteredRows.length === 0) return '';

        if (typeof state.customFooter === 'function') {
            return `<tfoot><tr class="table-total-row">${state.customFooter(filteredRows, state)}</tr></tfoot>`;
        }

        const isFiltered = Boolean((state.searchQuery || '').trim()) ||
            state.dropdownFilters.some(f => state.filterValues[f.key] && state.filterValues[f.key] !== 'ALL');
        const label = isFiltered ? `${state.footerLabel} (Filtered)` : state.footerLabel;

        let cells = '';
        state.columns.forEach((col, idx) => {
            if (idx === 0) {
                cells += `<td><strong>${escapeHtml(label)} (${filteredRows.length})</strong></td>`;
            } else if (col.footer === 'sum') {
                let sum = 0;
                for (let i = 0; i < filteredRows.length; i++) {
                    const v = Number(filteredRows[i][col.key]);
                    if (!isNaN(v)) sum += v;
                }
                const txt = col.formatFooter ? col.formatFooter(sum, filteredRows) : sum.toLocaleString();
                cells += `<td><strong>${txt}</strong></td>`;
            } else if (col.footer === 'max') {
                let max = -Infinity;
                for (let i = 0; i < filteredRows.length; i++) {
                    const v = Number(filteredRows[i][col.key]);
                    if (!isNaN(v) && v > max) max = v;
                }
                const txt = max === -Infinity ? '—' : (col.formatFooter ? col.formatFooter(max, filteredRows) : max.toLocaleString());
                cells += `<td><strong>${txt}</strong></td>`;
            } else if (col.footer === 'min') {
                let min = Infinity;
                for (let i = 0; i < filteredRows.length; i++) {
                    const v = Number(filteredRows[i][col.key]);
                    if (!isNaN(v) && v < min) min = v;
                }
                const txt = min === Infinity ? '—' : (col.formatFooter ? col.formatFooter(min, filteredRows) : min.toLocaleString());
                cells += `<td><strong>${txt}</strong></td>`;
            } else if (col.footer === 'avg') {
                let sum = 0, cnt = 0;
                for (let i = 0; i < filteredRows.length; i++) {
                    const v = Number(filteredRows[i][col.key]);
                    if (!isNaN(v)) { sum += v; cnt++; }
                }
                const avg = cnt > 0 ? sum / cnt : 0;
                const txt = col.formatFooter ? col.formatFooter(avg, filteredRows) : avg.toFixed(0);
                cells += `<td><strong>${txt}</strong></td>`;
            } else if (typeof col.footer === 'function') {
                cells += `<td><strong>${col.footer(filteredRows)}</strong></td>`;
            } else {
                cells += `<td></td>`;
            }
        });

        return `<tfoot><tr class="table-total-row">${cells}</tr></tfoot>`;
    }

    function render(id) {
        const state = instances[id];
        if (!state) return;

        const container = document.getElementById(state.containerId);
        if (!container) return;

        // Preserve focus & cursor position in search input if re-rendering on keystroke
        const activeEl = document.activeElement;
        const wasSearchFocused = activeEl && activeEl.dataset && activeEl.dataset.stSearch === id;
        const selStart = wasSearchFocused ? activeEl.selectionStart : null;
        const selEnd = wasSearchFocused ? activeEl.selectionEnd : null;

        const filtered = getFilteredAndSorted(state);
        const totalFiltered = filtered.length;
        const pageSize = state.pageSize > 0 ? state.pageSize : Math.max(totalFiltered, 1);
        const totalPages = Math.ceil(totalFiltered / pageSize) || 1;
        if (state.currentPage > totalPages) state.currentPage = totalPages;
        if (state.currentPage < 1) state.currentPage = 1;

        const startIdx = (state.currentPage - 1) * pageSize;
        const pageRows = state.pageSize > 0 ? filtered.slice(startIdx, startIdx + pageSize) : filtered;

        // Toolbar HTML
        let toolbarHtml = '';
        if (state.searchable || state.dropdownFilters.length > 0) {
            const searchHtml = state.searchable ? `
                <div class="search-box st-search-box">
                    <span class="search-icon">🔍</span>
                    <input type="text" data-st-search="${escapeHtml(id)}" placeholder="${escapeHtml(state.searchPlaceholder)}" value="${escapeHtml(state.searchQuery)}" oninput="SmartTable._onSearch('${escapeHtml(id)}', this.value)">
                    <button type="button" class="search-clear" style="display:${state.searchQuery ? 'block' : 'none'};" onclick="SmartTable._clearSearch('${escapeHtml(id)}')">✕</button>
                </div>
            ` : '';

            const selectsHtml = state.dropdownFilters.map(f => {
                const curVal = state.filterValues[f.key] || 'ALL';
                let optsHtml = `<option value="ALL">${escapeHtml(f.label || 'All')}</option>`;
                f.options.forEach(o => {
                    const v = typeof o === 'object' ? o.value : o;
                    const l = typeof o === 'object' ? o.label : o;
                    const sel = String(v) === String(curVal) ? 'selected' : '';
                    optsHtml += `<option value="${escapeHtml(v)}" ${sel}>${escapeHtml(l)}</option>`;
                });
                return `<select class="toolbar-select" data-st-filter="${escapeHtml(id)}:${escapeHtml(f.key)}" onchange="SmartTable._onFilter('${escapeHtml(id)}', '${escapeHtml(f.key)}', this.value)">${optsHtml}</select>`;
            }).join('');

            const badgeHtml = `<span class="toolbar-stat-badge">Showing <strong>${totalFiltered.toLocaleString()}</strong> of ${state.rows.length.toLocaleString()}</span>`;

            toolbarHtml = `
                <div class="table-toolbar st-toolbar">
                    ${searchHtml}
                    <div class="toolbar-controls">
                        ${selectsHtml}
                        ${badgeHtml}
                    </div>
                </div>
            `;
        }

        // Header HTML
        let theadHtml = '<thead><tr>';
        state.columns.forEach(col => {
            const sortable = col.sortable !== false;
            const isSorted = state.sortKey === col.key;
            const arrow = isSorted ? (state.sortDir === 'asc' ? '▲' : '▼') : '⇅';
            const cls = sortable ? `st-sortable${isSorted ? ' st-sorted' : ''}` : '';
            const onclick = sortable ? `onclick="SmartTable._onSort('${escapeHtml(id)}', '${escapeHtml(col.key)}')"` : '';
            const styleAttr = col.width ? `style="width:${col.width};"` : '';
            theadHtml += `<th class="${cls}" ${styleAttr} ${onclick}>${escapeHtml(col.label)}${sortable ? ` <span class="sort-indicator">${arrow}</span>` : ''}</th>`;
        });
        theadHtml += '</tr></thead>';

        // Body HTML
        let tbodyHtml = '<tbody>';
        if (pageRows.length === 0) {
            tbodyHtml += `<tr><td colspan="${state.columns.length}" style="text-align:center;padding:22px;color:var(--text-muted);">${escapeHtml(state.emptyMessage)}</td></tr>`;
        } else {
            pageRows.forEach((row, idx) => {
                const rowClass = row._rowClass ? ` class="${escapeHtml(row._rowClass)}"` : '';
                tbodyHtml += `<tr${rowClass}>`;
                state.columns.forEach(col => {
                    const content = typeof col.render === 'function'
                        ? col.render(row, startIdx + idx, state)
                        : escapeHtml(row[col.key] ?? '');
                    const tdClass = col.tdClass ? ` class="${escapeHtml(col.tdClass)}"` : '';
                    tbodyHtml += `<td${tdClass}>${content}</td>`;
                });
                tbodyHtml += '</tr>';
            });
        }
        tbodyHtml += '</tbody>';

        // Footer Total HTML (computed over ALL filtered rows)
        const tfootHtml = computeFooterHtml(state, filtered);

        // Pagination HTML
        let paginationHtml = '';
        if (state.pageSize > 0 && totalFiltered > state.pageSize) {
            const fromRow = startIdx + 1;
            const toRow = Math.min(startIdx + state.pageSize, totalFiltered);
            paginationHtml = `
                <div class="pagination-controls st-pagination" style="display:flex;">
                    <button type="button" class="btn-secondary btn-sm" onclick="SmartTable._goPage('${escapeHtml(id)}', 1)" ${state.currentPage === 1 ? 'disabled' : ''}>« First</button>
                    <button type="button" class="btn-secondary btn-sm" onclick="SmartTable._goPage('${escapeHtml(id)}', ${state.currentPage - 1})" ${state.currentPage === 1 ? 'disabled' : ''}>Prev</button>
                    <span class="st-page-info">Page <strong>${state.currentPage}</strong> of ${totalPages} <span style="color:var(--text-muted);font-size:12px;">(${fromRow}–${toRow} of ${totalFiltered.toLocaleString()})</span></span>
                    <button type="button" class="btn-secondary btn-sm" onclick="SmartTable._goPage('${escapeHtml(id)}', ${state.currentPage + 1})" ${state.currentPage === totalPages ? 'disabled' : ''}>Next</button>
                    <button type="button" class="btn-secondary btn-sm" onclick="SmartTable._goPage('${escapeHtml(id)}', ${totalPages})" ${state.currentPage === totalPages ? 'disabled' : ''}>Last »</button>
                </div>
            `;
        }

        container.innerHTML = `
            ${toolbarHtml}
            <div class="table-scroll">
                <table class="stats-table st-table" data-st-id="${escapeHtml(id)}">
                    ${theadHtml}
                    ${tbodyHtml}
                    ${tfootHtml}
                </table>
            </div>
            ${paginationHtml}
        `;

        // Restore focus in search box
        if (wasSearchFocused) {
            const input = container.querySelector(`input[data-st-search="${id}"]`);
            if (input) {
                input.focus();
                if (selStart !== null && selEnd !== null) {
                    try { input.setSelectionRange(selStart, selEnd); } catch (_) {}
                }
            }
        }
    }

    function _onSearch(id, value) {
        const state = instances[id];
        if (!state) return;
        state.searchQuery = value;
        state.currentPage = 1;
        render(id);
    }

    function _clearSearch(id) {
        const state = instances[id];
        if (!state) return;
        state.searchQuery = '';
        state.currentPage = 1;
        render(id);
    }

    function _onFilter(id, key, value) {
        const state = instances[id];
        if (!state) return;
        state.filterValues[key] = value;
        state.currentPage = 1;
        render(id);
    }

    function _onSort(id, key) {
        const state = instances[id];
        if (!state) return;
        if (state.sortKey === key) {
            state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
        } else {
            state.sortKey = key;
            state.sortDir = 'desc';
        }
        state.currentPage = 1;
        render(id);
    }

    function _goPage(id, page) {
        const state = instances[id];
        if (!state) return;
        state.currentPage = page;
        render(id);
    }

    function getState(id) {
        return instances[id] || null;
    }

    global.SmartTable = {
        create,
        render,
        getState,
        _onSearch,
        _clearSearch,
        _onFilter,
        _onSort,
        _goPage
    };
})(window);

