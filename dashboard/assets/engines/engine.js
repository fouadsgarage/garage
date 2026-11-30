const THEME_KEY = 'garage-theme';
const MOBILE_QUERY = '(max-width: 640px)';
const header = document.querySelector('header');
const themeToggle = document.getElementById('theme-toggle');
const menuToggle = document.getElementById('menu-toggle');
const siteNav = document.getElementById('site-nav');
const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
const mobileView = window.matchMedia(MOBILE_QUERY);

function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;

    if (themeToggle) {
        const dark = theme === 'dark';
        themeToggle.setAttribute('aria-pressed', String(dark));
        themeToggle.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
    }
}

function storedTheme() {
    try {
        const value = localStorage.getItem(THEME_KEY);
        return value === 'light' || value === 'dark' ? value : null;
    } catch (err) {
        return null;
    }
}

function setMenu(open) {
    if (!header || !menuToggle) return;

    header.classList.toggle('menu-open', open);
    menuToggle.setAttribute('aria-expanded', String(open));
    menuToggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
}

function menuIsOpen() {
    return header ? header.classList.contains('menu-open') : false;
}

applyTheme(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

if (themeToggle) {
    themeToggle.addEventListener('click', () => {
        const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
        applyTheme(next);

        try {
            localStorage.setItem(THEME_KEY, next);
        } catch (err) {}
    });
}

if (menuToggle && siteNav) {
    menuToggle.addEventListener('click', () => {
        setMenu(!menuIsOpen());
    });

    siteNav.addEventListener('click', (e) => {
        if (e.target.closest('a')) setMenu(false);
    });

    document.addEventListener('click', (e) => {
        if (menuIsOpen() && !header.contains(e.target)) setMenu(false);
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && menuIsOpen()) {
            setMenu(false);
            menuToggle.focus();
        }
    });

    mobileView.addEventListener('change', (e) => {
        if (!e.matches) setMenu(false);
    });
}

systemTheme.addEventListener('change', (e) => {
    if (!storedTheme()) applyTheme(e.matches ? 'dark' : 'light');
});
