(function () {
    'use strict';

    const STORAGE_KEY = 'garage-gym-data';
    const THEME_KEY = 'garage-gym-theme';
    const DAY_KEY = 'garage-gym-day';
    const FILE_VERSION = 1;
    const MAX_SETS = 6;

    const $ = (sel, root = document) => root.querySelector(sel);

    const mobileView = window.matchMedia('(max-width: 640px)');

    const THEMES = {
        light: {
            label: 'Light',
            mode: 'light',
            swatchBg: '#fafafa',
            swatchText: '#18181b',
            colors: ['#4f7bff', '#22c55e', '#e8a317', '#dc3a3a', '#8250df']
        },
        dark: {
            label: 'Dark',
            mode: 'dark',
            swatchBg: '#0b0b0d',
            swatchText: '#f4f4f5',
            colors: ['#7a9cff', '#4ade80', '#f59e0b', '#f87171', '#bc8cff']
        },
        dracula: {
            label: 'Dracula',
            mode: 'dark',
            swatchBg: '#282a36',
            swatchText: '#f8f8f2',
            colors: ['#8be9fd', '#50fa7b', '#ffb86c', '#ff79c6', '#bd93f9']
        },
        nord: {
            label: 'Nord',
            mode: 'dark',
            swatchBg: '#2e3440',
            swatchText: '#eceff4',
            colors: ['#88c0d0', '#81a1c1', '#a3be8c', '#ebcb8b', '#b48ead']
        },
        monokai: {
            label: 'Monokai',
            mode: 'dark',
            swatchBg: '#272822',
            swatchText: '#f8f8f2',
            colors: ['#f92672', '#a6e22e', '#66d9ef', '#fd971f', '#ae81ff']
        },
        'solarized-dark': {
            label: 'Solarized Dark',
            mode: 'dark',
            swatchBg: '#002b36',
            swatchText: '#93a1a1',
            colors: ['#b58900', '#cb4b16', '#dc322f', '#d33682', '#268bd2']
        },
        'solarized-light': {
            label: 'Solarized Light',
            mode: 'light',
            swatchBg: '#fdf6e3',
            swatchText: '#586e75',
            colors: ['#b58900', '#cb4b16', '#dc322f', '#d33682', '#268bd2']
        }
    };

    const els = {
        header: $('header'),
        menuToggle: $('#menu-toggle'),
        siteNav: $('#site-nav'),
        form: $('#create-form'),
        name: $('#name'),
        date: $('#date'),
        reps: $('#reps'),
        unit: $('#unit'),
        setCount: $('#set-count'),
        filterText: $('#filter-text'),
        filterStatus: $('#filter-status'),
        daySelect: $('#day-select'),
        dayMeta: $('#day-meta'),
        table: $('#workout-table'),
        tbody: $('#workout-table tbody'),
        summary: $('#summary'),
        emptyMsg: $('#empty-msg'),
        exportBtn: $('#export-btn'),
        importInput: $('#import-input'),
        resetBtn: $('#reset-btn'),
        themeToggle: $('#theme-toggle'),
        shareBtn: $('#share-btn'),
        toast: $('#toast'),
        dialog: $('#confirm-dialog'),
        paletteOptions: $('#palette-options'),
        resetThemeBtn: $('#reset-theme')
    };

    let state = { version: FILE_VERSION, exercises: [] };
    let editingId = null;
    let confirmResolve = null;
    let activeDay = null;

    function uid() {
        return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
    }

    function pad(n) {
        return String(n).padStart(2, '0');
    }

    function todayISO() {
        const d = new Date();
        return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    }

    function normalizeUnit(unit) {
        return unit === 'minutes' ? 'minutes' : 'reps';
    }

    function normalizeSetCount(n) {
        const v = Number(n);
        if (!Number.isFinite(v)) return 3;
        return Math.min(MAX_SETS, Math.max(1, Math.round(v)));
    }

    function setKeys(count) {
        const keys = [];
        for (let i = 1; i <= count; i++) keys.push('set' + i);
        return keys;
    }

    function totalSets(ex) {
        const count = normalizeSetCount(ex.setCount);
        let done = 0;
        setKeys(count).forEach((k) => { if (ex[k]) done++; });
        return done;
    }

    function loadState() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) return;
            const parsed = JSON.parse(raw);
            if (parsed && Array.isArray(parsed.exercises)) {
                state.exercises = parsed.exercises.map((ex) => ({
                    ...ex,
                    unit: normalizeUnit(ex.unit),
                    setCount: normalizeSetCount(ex.setCount)
                }));
            }
        } catch (e) {}
    }

    function saveState() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        } catch (e) {}
    }

    function loadSavedDay() {
        try {
            return localStorage.getItem(DAY_KEY) || null;
        } catch (e) {
            return null;
        }
    }

    function saveSavedDay(day) {
        try {
            if (day) localStorage.setItem(DAY_KEY, day);
            else localStorage.removeItem(DAY_KEY);
        } catch (e) {}
    }

    function setMenu(open) {
        if (!els.header || !els.menuToggle) return;

        els.header.classList.toggle('menu-open', open);
        els.menuToggle.setAttribute('aria-expanded', String(open));
        els.menuToggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    }

    function menuIsOpen() {
        return els.header ? els.header.classList.contains('menu-open') : false;
    }

    function showToast(msg) {
        if (!els.toast) return;
        els.toast.textContent = msg;
        els.toast.classList.add('show');
        clearTimeout(showToast._t);
        showToast._t = setTimeout(() => {
            els.toast.classList.remove('show');
        }, 2200);
    }

    function askConfirm(message) {
        if (!els.dialog || typeof els.dialog.showModal !== 'function') {
            return Promise.resolve(window.confirm(message));
        }
        return new Promise((resolve) => {
            confirmResolve = resolve;
            $('.dialog-message', els.dialog).textContent = message;
            els.dialog.showModal();
        });
    }

    function closeDialog(result) {
        if (!els.dialog) return;
        els.dialog.close();
        if (confirmResolve) {
            confirmResolve(result);
            confirmResolve = null;
        }
    }

    function formatDateLong(iso) {
        if (!iso) return '';
        const d = new Date(iso + 'T00:00:00');
        if (isNaN(d.getTime())) return iso;
        return d.toLocaleDateString('en-US', {
            weekday: 'long',
            year: 'numeric',
            month: 'short',
            day: 'numeric',
        });
    }

    function formatDateShort(iso) {
        if (!iso) return '';
        const d = new Date(iso + 'T00:00:00');
        if (isNaN(d.getTime())) return iso;
        return d.toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
        });
    }

    function relativeDayLabel(iso) {
        if (!iso) return '';
        const today = todayISO();
        if (iso === today) return 'Today';
        const y = new Date();
        y.setDate(y.getDate() - 1);
        const yesterday = y.getFullYear() + '-' + pad(y.getMonth() + 1) + '-' + pad(y.getDate());
        if (iso === yesterday) return 'Yesterday';
        return '';
    }

    function getAllDays() {
        const set = new Set(state.exercises.map((ex) => ex.date).filter(Boolean));
        set.add(todayISO());
        return Array.from(set).sort((a, b) => (a < b ? 1 : -1));
    }

    function rebuildDaySelect() {
        if (!els.daySelect) return;
        const days = getAllDays();
        els.daySelect.innerHTML = '';

        days.forEach((day) => {
            const opt = document.createElement('option');
            opt.value = day;
            const rel = relativeDayLabel(day);
            opt.textContent = rel ? `${rel} — ${formatDateShort(day)}` : formatDateLong(day);
            els.daySelect.appendChild(opt);
        });

        if (!activeDay || !days.includes(activeDay)) {
            const saved = loadSavedDay();
            if (saved && days.includes(saved)) activeDay = saved;
            else activeDay = todayISO();
        }

        els.daySelect.value = activeDay;
    }

    function getFilteredExercises() {
        if (!els.filterText || !els.filterStatus) return [];
        const text = els.filterText.value.trim().toLowerCase();
        const status = els.filterStatus.value;

        return state.exercises
            .filter((ex) => {
                if (ex.date !== activeDay) return false;
                if (text && !ex.name.toLowerCase().includes(text)) return false;
                if (status !== '' && totalSets(ex) !== Number(status)) return false;
                return true;
            })
            .sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
    }

    function updateDayMeta() {
        if (!els.dayMeta) return;
        const dayExercises = state.exercises.filter((ex) => ex.date === activeDay);
        if (dayExercises.length === 0) {
            els.dayMeta.innerHTML = '';
            return;
        }
        const setsDone = dayExercises.reduce((sum, ex) => sum + totalSets(ex), 0);
        const totalPossible = dayExercises.reduce((sum, ex) => sum + normalizeSetCount(ex.setCount), 0);
        els.dayMeta.innerHTML =
            `<strong>${dayExercises.length}</strong> exercise${dayExercises.length === 1 ? '' : 's'} · ` +
            `<strong>${setsDone}</strong> / ${totalPossible} sets done`;
    }

    function render() {
        if (!els.tbody) return;

        rebuildDaySelect();
        updateDayMeta();

        const rows = getFilteredExercises();
        els.tbody.innerHTML = '';

        if (rows.length === 0) {
            if (els.emptyMsg) els.emptyMsg.style.display = 'block';
            if (els.summary) els.summary.innerHTML = '';
            if (els.table) els.table.style.display = 'none';
            return;
        }

        if (els.emptyMsg) els.emptyMsg.style.display = 'none';
        if (els.table) els.table.style.display = '';

        rows.forEach((ex, index) => {
            const tr = document.createElement('tr');
            tr.dataset.id = ex.id;
            const count = normalizeSetCount(ex.setCount);
            const unit = normalizeUnit(ex.unit);
            const repsLabel = ex.reps != null
                ? escapeHtml(String(ex.reps)) + ' ' + (unit === 'minutes' ? 'min' : 'reps')
                : '—';

            let setCells = '';
            for (let i = 1; i <= MAX_SETS; i++) {
                if (i <= count) {
                    setCells += `<td class="cell-set"><input type="checkbox" data-set="set${i}" ${ex['set' + i] ? 'checked' : ''} aria-label="Set ${i} done"></td>`;
                } else {
                    setCells += `<td class="cell-set cell-set-empty"></td>`;
                }
            }

            tr.innerHTML = `
                <td>${index + 1}</td>
                <td class="cell-name" title="${escapeAttr(ex.name)}">${escapeHtml(ex.name)}</td>
                <td class="cell-reps">${repsLabel}</td>
                ${setCells}
                <td class="cell-actions">
                    <div class="row-buttons">
                        <button type="button" class="btn-row btn-edit" data-action="edit">Edit</button>
                        <button type="button" class="btn-row btn-delete" data-action="delete">Delete</button>
                    </div>
                </td>
            `;
            els.tbody.appendChild(tr);
        });

        updateSummary(rows);
    }

    function updateSummary(rows) {
        if (!els.summary) return;
        const total = rows.length;
        const totalS = rows.reduce((sum, ex) => sum + totalSets(ex), 0);
        const totalPossible = rows.reduce((sum, ex) => sum + normalizeSetCount(ex.setCount), 0);
        const doneAll = rows.filter((ex) => totalSets(ex) === normalizeSetCount(ex.setCount)).length;

        els.summary.innerHTML =
            `<strong>${total}</strong> exercise${total === 1 ? '' : 's'} on this day · ` +
            `<strong>${totalS}</strong> of ${totalPossible} sets done · ` +
            `<strong>${doneAll}</strong> completed`;
    }

    function escapeHtml(str) {
        return String(str).replace(/[&<>"']/g, (c) => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
        }[c]));
    }

    function escapeAttr(str) {
        return escapeHtml(str);
    }

    function handleCreate(e) {
        e.preventDefault();

        const name = els.name.value.trim();
        const date = els.date.value;
        const repsRaw = els.reps.value.trim();
        const unit = normalizeUnit(els.unit.value);
        const setCount = normalizeSetCount(els.setCount.value);

        if (!name) {
            showToast('Please enter an exercise name');
            els.name.focus();
            return;
        }
        if (!date) {
            showToast('Please choose a date');
            els.date.focus();
            return;
        }

        let reps = null;
        if (repsRaw !== '') {
            const n = Number(repsRaw);
            if (!Number.isFinite(n) || n <= 0) {
                showToast(unit === 'minutes' ? 'Minutes must be positive' : 'Reps must be positive');
                els.reps.focus();
                return;
            }
            reps = unit === 'minutes' ? n : Math.round(n);
        }

        if (editingId) {
            const ex = state.exercises.find((x) => x.id === editingId);
            if (ex) {
                ex.name = name;
                ex.date = date;
                ex.reps = reps;
                ex.unit = unit;
                ex.setCount = setCount;
                for (let i = setCount + 1; i <= MAX_SETS; i++) ex['set' + i] = false;
                activeDay = date;
                saveSavedDay(activeDay);
            }
            editingId = null;
            els.form.classList.remove('editing');
            els.form.querySelector('button[type="submit"]').textContent = 'Add exercise';
            showToast('Exercise updated');
        } else {
            const ex = {
                id: uid(),
                name,
                date,
                reps,
                unit,
                setCount,
                createdAt: new Date().toISOString(),
            };
            for (let i = 1; i <= MAX_SETS; i++) ex['set' + i] = false;
            state.exercises.push(ex);
            activeDay = date;
            saveSavedDay(activeDay);
            showToast('Exercise added');
        }

        saveState();
        render();
        resetForm();
        els.name.focus();
    }

    function resetForm() {
        if (!els.form) return;
        els.form.reset();
        editingId = null;
        els.form.classList.remove('editing');
        els.form.querySelector('button[type="submit"]').textContent = 'Add exercise';
        if (els.unit) els.unit.value = 'reps';
        if (els.setCount) els.setCount.value = '3';
        if (els.date) els.date.value = activeDay || todayISO();
    }

    function handleTbodyChange(e) {
        const target = e.target;
        const tr = target.closest('tr');
        if (!tr) return;
        const id = tr.dataset.id;
        const ex = state.exercises.find((x) => x.id === id);
        if (!ex) return;

        if (target.matches('input[type="checkbox"][data-set]')) {
            const key = target.dataset.set;
            ex[key] = target.checked;
            saveState();
            render();
        }
    }

    function handleTbodyClick(e) {
        const btn = e.target.closest('button[data-action]');
        if (!btn) return;
        const tr = btn.closest('tr');
        if (!tr) return;
        const id = tr.dataset.id;
        const action = btn.dataset.action;
        const ex = state.exercises.find((x) => x.id === id);
        if (!ex) return;

        if (action === 'edit') {
            editingId = id;
            els.name.value = ex.name;
            els.date.value = ex.date;
            els.reps.value = ex.reps != null ? String(ex.reps) : '';
            els.unit.value = normalizeUnit(ex.unit);
            els.setCount.value = String(normalizeSetCount(ex.setCount));
            els.form.classList.add('editing');
            els.form.querySelector('button[type="submit"]').textContent = 'Save exercise';
            els.name.focus();
            els.form.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }

        if (action === 'delete') {
            askConfirm(`Delete "${ex.name}"? This cannot be undone.`).then((ok) => {
                if (!ok) return;
                state.exercises = state.exercises.filter((x) => x.id !== id);
                if (editingId === id) resetForm();
                saveState();
                render();
                showToast('Exercise deleted');
            });
        }
    }

    function handleDayChange() {
        activeDay = els.daySelect.value;
        saveSavedDay(activeDay);
        render();
    }

    function handleExport() {
        const payload = {
            version: FILE_VERSION,
            project: {
                name: 'Garage GYM',
                updated_at: new Date().toISOString(),
            },
            exercises: state.exercises.map((ex) => {
                const out = {
                    id: ex.id,
                    name: ex.name,
                    date: ex.date,
                    reps: ex.reps,
                    unit: normalizeUnit(ex.unit),
                    setCount: normalizeSetCount(ex.setCount),
                    createdAt: ex.createdAt,
                };
                for (let i = 1; i <= MAX_SETS; i++) out['set' + i] = !!ex['set' + i];
                return out;
            }),
        };

        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `garage-gym-${todayISO()}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        showToast('Exported Garage GYM JSON');
    }

    function validateExercise(raw) {
        if (!raw || typeof raw !== 'object') return null;
        const name = typeof raw.name === 'string' ? raw.name.trim() : '';
        const date = typeof raw.date === 'string' ? raw.date.trim() : '';
        if (!name || !date) return null;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;

        let reps = null;
        if (raw.reps !== null && raw.reps !== undefined) {
            const n = Number(raw.reps);
            if (Number.isFinite(n) && n > 0) reps = n;
        }

        const unit = normalizeUnit(raw.unit);
        const setCount = normalizeSetCount(raw.setCount);

        const out = {
            id: typeof raw.id === 'string' && raw.id ? raw.id : uid(),
            name,
            date,
            reps,
            unit,
            setCount,
            createdAt: typeof raw.createdAt === 'string' && raw.createdAt
                ? raw.createdAt
                : new Date().toISOString(),
        };
        for (let i = 1; i <= MAX_SETS; i++) out['set' + i] = !!raw['set' + i];
        return out;
    }

    function handleImportFile(file) {
        const reader = new FileReader();
        reader.onload = () => {
            let parsed;
            try {
                parsed = JSON.parse(String(reader.result));
            } catch (e) {
                showToast('Invalid JSON file');
                return;
            }

            const list = Array.isArray(parsed)
                ? parsed
                : (parsed && Array.isArray(parsed.exercises) ? parsed.exercises : null);

            if (!list) {
                showToast('No exercises list in file');
                return;
            }

            const incoming = [];
            let skipped = 0;
            const seen = new Set();

            list.forEach((raw) => {
                const ex = validateExercise(raw);
                if (!ex || seen.has(ex.id)) {
                    skipped++;
                    return;
                }
                seen.add(ex.id);
                incoming.push(ex);
            });

            if (incoming.length === 0) {
                showToast(`Nothing to import${skipped ? ` (skipped ${skipped})` : ''}`);
                return;
            }

            const merge = () => {
                const byId = new Map(state.exercises.map((e) => [e.id, e]));
                incoming.forEach((ex) => byId.set(ex.id, ex));
                state.exercises = Array.from(byId.values());
                saveState();
                render();
                showToast(`Merged ${incoming.length}${skipped ? `, skipped ${skipped}` : ''}`);
            };

            const replace = () => {
                state.exercises = incoming.slice();
                saveState();
                render();
                showToast(`Replaced with ${incoming.length}${skipped ? `, skipped ${skipped}` : ''}`);
            };

            if (state.exercises.length === 0) {
                replace();
                return;
            }

            askConfirm(
                `Import ${incoming.length} exercise${incoming.length === 1 ? '' : 's'}? ` +
                `Confirm = merge with current data. Cancel = abort.`
            ).then((ok) => {
                if (ok) merge();
            });
        };
        reader.onerror = () => showToast('Could not read file');
        reader.readAsText(file);
    }

    function handleImportInput(e) {
        const file = e.target.files && e.target.files[0];
        if (file) handleImportFile(file);
        e.target.value = '';
    }

    function handleReset() {
        if (state.exercises.length === 0) {
            showToast('Nothing to reset');
            return;
        }
        askConfirm('Remove all exercises from this browser? This cannot be undone.').then((ok) => {
            if (!ok) return;
            state.exercises = [];
            activeDay = todayISO();
            saveSavedDay(activeDay);
            saveState();
            resetForm();
            render();
            showToast('All exercises removed');
        });
    }

    function applyTheme(theme) {
        const key = Object.prototype.hasOwnProperty.call(THEMES, theme) ? theme : 'light';
        document.documentElement.dataset.theme = key;

        if (els.themeToggle) {
            const isDark = THEMES[key].mode === 'dark';
            els.themeToggle.setAttribute('aria-pressed', String(isDark));
            els.themeToggle.setAttribute('aria-label', isDark ? 'Switch to light theme' : 'Switch to dark theme');
        }

        document.querySelectorAll('.palette-option').forEach((btn) => {
            btn.setAttribute('aria-pressed', String(btn.dataset.theme === key));
        });
    }

    function storedTheme() {
        try {
            const value = localStorage.getItem(THEME_KEY);
            return value && Object.prototype.hasOwnProperty.call(THEMES, value) ? value : null;
        } catch (e) {
            return null;
        }
    }

    function saveTheme(theme) {
        try { localStorage.setItem(THEME_KEY, theme); } catch (e) {}
    }

    function handleThemeToggle() {
        const current = document.documentElement.dataset.theme;
        const currentMode = (THEMES[current] && THEMES[current].mode) || 'light';
        const next = currentMode === 'dark' ? 'light' : 'dark';
        applyTheme(next);
        saveTheme(next);
    }

    function handleShare() {
        const url = window.location.href;
        const done = () => showToast('Link copied to clipboard');

        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(url).then(done).catch(() => fallbackCopy(url, done));
        } else {
            fallbackCopy(url, done);
        }
    }

    function fallbackCopy(text, done) {
        try {
            const input = document.createElement('input');
            input.value = text;
            document.body.appendChild(input);
            input.select();
            document.execCommand('copy');
            document.body.removeChild(input);
            done();
        } catch (e) {
            showToast('Could not copy link');
        }
    }

    function buildPaletteOptions() {
        if (!els.paletteOptions) return;

        Object.keys(THEMES).forEach((name) => {
            const theme = THEMES[name];

            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'palette-option';
            button.dataset.theme = name;
            button.style.setProperty('--swatch-bg', theme.swatchBg);
            button.style.setProperty('--swatch-text', theme.swatchText);
            button.setAttribute('aria-pressed', String(document.documentElement.dataset.theme === name));

            const dots = document.createElement('span');
            dots.className = 'palette-dots';
            theme.colors.slice(0, 3).forEach((color) => {
                const dot = document.createElement('span');
                dot.style.backgroundColor = color;
                dots.appendChild(dot);
            });

            const label = document.createElement('span');
            label.textContent = theme.label;

            button.append(dots, label);

            button.addEventListener('click', () => {
                applyTheme(name);
                saveTheme(name);
            });

            els.paletteOptions.appendChild(button);
        });

        if (els.resetThemeBtn) {
            els.resetThemeBtn.addEventListener('click', () => {
                try { localStorage.removeItem(THEME_KEY); } catch (e) {}
                const system = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
                applyTheme(system);
                showToast('Theme reset to system default');
            });
        }
    }

    function handleMenuToggle() {
        setMenu(!menuIsOpen());
    }

    function handleDocumentClick(e) {
        if (menuIsOpen() && !els.header.contains(e.target)) setMenu(false);
    }

    function handleMobileChange(e) {
        if (!e.matches) setMenu(false);
    }

    function handleDialogClick(e) {
        const btn = e.target.closest('button[data-action]');
        if (!btn) return;
        closeDialog(btn.dataset.action === 'confirm');
    }

    function handleDialogCancel(e) {
        e.preventDefault();
        closeDialog(false);
    }

    function bindHeaderEvents() {
        if (els.themeToggle) {
            els.themeToggle.addEventListener('click', handleThemeToggle);
        }

        if (els.shareBtn) {
            els.shareBtn.addEventListener('click', (e) => {
                e.preventDefault();
                handleShare();
            });
        }

        if (els.menuToggle && els.siteNav) {
            els.menuToggle.addEventListener('click', handleMenuToggle);
            document.addEventListener('click', handleDocumentClick);
            mobileView.addEventListener('change', handleMobileChange);
        }

        document.addEventListener('keydown', (e) => {
            if (e.key !== 'Escape') return;getAllDays
            if (menuIsOpen()) {
                setMenu(false);
                els.menuToggle.focus();
            }
        });

        window.addEventListener('storage', (e) => {
            if (e.key === THEME_KEY && e.newValue && THEMES[e.newValue]) {
                applyTheme(e.newValue);
            }
        });
    }

    function bindBoardEvents() {
        els.form.addEventListener('submit', handleCreate);
        els.tbody.addEventListener('change', handleTbodyChange);
        els.tbody.addEventListener('click', handleTbodyClick);
        els.filterText.addEventListener('input', render);
        els.filterStatus.addEventListener('change', render);
        els.daySelect.addEventListener('change', handleDayChange);
        els.exportBtn.addEventListener('click', handleExport);
        els.importInput.addEventListener('change', handleImportInput);
        els.resetBtn.addEventListener('click', handleReset);

        if (els.dialog) {
            els.dialog.addEventListener('click', handleDialogClick);
            els.dialog.addEventListener('cancel', handleDialogCancel);
        }

        document.addEventListener('keydown', (e) => {
            if (e.key !== 'Escape') return;
            if (editingId) {
                resetForm();
                els.name.blur();
            }
        });
    }

    function init() {
        loadState();

        const saved = loadSavedDay();
        activeDay = saved || todayISO();

        buildPaletteOptions();
        applyTheme(storedTheme() || (document.documentElement.dataset.theme || 'light'));
        bindHeaderEvents();

        if (els.form) {
            bindBoardEvents();
            if (els.date) els.date.value = activeDay;
            render();
        }
    }

    init();
})();
