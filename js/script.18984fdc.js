// Theme toggle handler (detection is inline in <head> to prevent flash).
// No stored value = follow the system. A click flips what is on screen; the choice is
// stored only when it differs from the system setting, so clicking back returns to "system".
const themeToggle = document.getElementById('theme-toggle');
const systemDark = window.matchMedia('(prefers-color-scheme: dark)');

function renderedTheme() {
    const attr = document.documentElement.getAttribute('data-theme');
    if (attr === 'light' || attr === 'dark') return attr;
    return systemDark.matches ? 'dark' : 'light';
}

function applyTheme(stored) {
    if (stored === 'light' || stored === 'dark') {
        document.documentElement.setAttribute('data-theme', stored);
    } else {
        document.documentElement.removeAttribute('data-theme');
    }
}

function toggleTheme() {
    const target = renderedTheme() === 'dark' ? 'light' : 'dark';
    const system = systemDark.matches ? 'dark' : 'light';
    try {
        if (target === system) localStorage.removeItem('theme');
        else localStorage.setItem('theme', target);
    } catch (e) { /* storage blocked: still switch for this page */ }
    applyTheme(target === system ? null : target);
}

if (themeToggle) {
    themeToggle.addEventListener('click', toggleTheme);
}

// Keep other open tabs in step with a change made in this tab
window.addEventListener('storage', (event) => {
    if (event.key === 'theme') applyTheme(event.newValue);
});

// Smooth scrolling for navigation links
document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', function (e) {
        const href = this.getAttribute('href');
        if (!href || href === '#') return;
        const target = document.querySelector(href);
        if (target) {
            e.preventDefault();
            const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            target.scrollIntoView({
                behavior: reduceMotion ? 'auto' : 'smooth',
                block: 'start'
            });
            // Move keyboard focus too, so the next Tab starts inside the target (skip links)
            if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
            target.focus({ preventScroll: true });
        }
    });
});

// Header background change on scroll
const header = document.querySelector('.header');
const scrollThreshold = 100;

if (header) {
    window.addEventListener('scroll', () => {
        if (window.scrollY > scrollThreshold) {
            header.classList.add('scrolled');
        } else {
            header.classList.remove('scrolled');
        }
    }, { passive: true });
}

// Upgraded Mobile Menu (Escape close, outside-click close, focus management, animated icon)
const mobileMenuBtn = document.querySelector('.mobile-menu-btn');
const navLinks = document.querySelector('.nav-links');

function setMobileMenu(open, returnFocus) {
    if (!mobileMenuBtn || !navLinks) return;
    navLinks.classList.toggle('nav-links-open', open);
    mobileMenuBtn.setAttribute('aria-expanded', String(open));
    mobileMenuBtn.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
    if (open) {
        const firstLink = navLinks.querySelector('.nav-link');
        if (firstLink && document.activeElement === mobileMenuBtn && returnFocus === 'keyboard') {
            firstLink.focus();
        }
    } else if (returnFocus === true) {
        mobileMenuBtn.focus();
    }
}

if (mobileMenuBtn && navLinks) {
    if (!mobileMenuBtn.querySelector('.hamburger-lines')) {
        mobileMenuBtn.innerHTML = '<span class="hamburger-lines" aria-hidden="true"><span></span><span></span><span></span></span>';
    }
    mobileMenuBtn.addEventListener('click', (e) => {
        const isOpen = !navLinks.classList.contains('nav-links-open');
        const viaKeyboard = e.detail === 0;
        setMobileMenu(isOpen, viaKeyboard ? 'keyboard' : false);
    });

    navLinks.querySelectorAll('a').forEach(link => {
        link.addEventListener('click', () => setMobileMenu(false, false));
    });

    const closeIfOutside = (e) => {
        if (!navLinks.classList.contains('nav-links-open')) return;
        if (!e.target.closest('.nav')) {
            setMobileMenu(false, false);
        }
    };
    document.addEventListener('pointerdown', closeIfOutside);
    document.addEventListener('click', closeIfOutside);

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && navLinks.classList.contains('nav-links-open')) {
            setMobileMenu(false, true);
        }
    });

    window.addEventListener('resize', () => {
        if (window.innerWidth > 768 && navLinks.classList.contains('nav-links-open')) {
            setMobileMenu(false, false);
        }
    });
}

// Inject Header Search Button & Nav Actions wrapper when needed
function initNavSearchButton() {
    const nav = document.querySelector('.nav');
    if (!nav) return null;

    let searchBtn = document.getElementById('cmdk-trigger');
    if (!searchBtn) {
        searchBtn = document.createElement('button');
        searchBtn.id = 'cmdk-trigger';
        searchBtn.type = 'button';
        searchBtn.className = 'nav-search-btn';
        searchBtn.setAttribute('aria-label', 'Search site (Ctrl+K)');
        const isMac = /Mac|iPhone|iPad/i.test(navigator.platform || '');
        searchBtn.innerHTML = `
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <circle cx="11" cy="11" r="8"></circle>
                <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
            </svg>
            <span class="nav-search-label">Search</span>
            <kbd class="nav-kbd">${isMac ? '⌘K' : 'Ctrl+K'}</kbd>
        `;
        let actions = nav.querySelector('.nav-actions');
        if (!actions && themeToggle) {
            actions = document.createElement('div');
            actions.className = 'nav-actions';
            nav.insertBefore(actions, themeToggle);
            actions.appendChild(searchBtn);
            actions.appendChild(themeToggle);
            if (mobileMenuBtn) actions.appendChild(mobileMenuBtn);
        } else if (actions) {
            actions.prepend(searchBtn);
        } else {
            nav.appendChild(searchBtn);
        }
    }
    return searchBtn;
}

// Global Search / Command Palette (Ctrl+K / Cmd+K)
const STATIC_SEARCH_ITEMS = [
    // Pages
    { group: 'Pages', title: 'Home', sub: 'Portfolio overview & latest updates', url: '/', badge: 'Page', keywords: 'home portfolio diwakar' },
    { group: 'Pages', title: 'Projects', sub: 'Nepal AI Gateway, SystemCleaner Pro, File Organizer & Three.js builds', url: '/projects/', badge: 'Page', keywords: 'projects work builds portfolio' },
    { group: 'Pages', title: 'About Diwakar', sub: 'Background, Springbase AI, experience, education & skills', url: '/about/', badge: 'Page', keywords: 'about bio resume cv skills springbase' },
    { group: 'Pages', title: 'Blog', sub: 'Articles on AI models, prompting, tools & building in public', url: '/blog/', badge: 'Page', keywords: 'blog articles posts writing' },
    { group: 'Pages', title: 'Contact', sub: 'Send a message or connect on social links', url: '/contact/', badge: 'Page', keywords: 'contact email hire message' },
    { group: 'Pages', title: 'DiwakarOS (Interactive Desktop)', sub: 'Explore portfolio as a macOS-inspired web OS', url: 'https://www.os.diwakaryadav.com.np/', badge: 'External', external: true, keywords: 'os desktop interactive' },
    { group: 'Pages', title: 'Privacy & Cookies', sub: 'What this site counts and stores', url: '/privacy/', badge: 'Page', keywords: 'privacy cookies analytics' },
    { group: 'Pages', title: 'RSS Feed', sub: 'Subscribe to blog posts in any RSS reader', url: '/feed.xml', badge: 'XML', keywords: 'rss feed atom xml' },
    { group: 'Pages', title: 'llms.txt', sub: 'Structured site guide for AI assistants and agents', url: '/llms.txt', badge: 'TXT', keywords: 'llms txt ai index' },
    // Projects
    { group: 'Projects', title: 'Nepal AI Gateway', sub: 'Free OpenAI-compatible AI API for Nepali developers (no international card)', url: '/projects/#nepal-ai-gateway', badge: 'Live', keywords: 'nepal ai gateway api diwakar stealth' },
    { group: 'Projects', title: 'SystemCleaner Pro', sub: 'Windows cleanup automation script for caches and temp files', url: '/projects/#systemcleaner-pro', badge: 'GitHub', keywords: 'windows cleanup powershell script' },
    { group: 'Projects', title: 'File Organizer', sub: 'Automated file sorting utility by file type', url: '/projects/#file-organizer', badge: 'GitHub', keywords: 'file organizer automation' },
    { group: 'Projects', title: 'Kathmandu, Above the Rooftops', sub: 'Three.js view of the city, made with GPT-6.3 Astra', url: '/projects/#kathmandu', badge: '3D Build', keywords: 'kathmandu nepal stupa rooftop three.js gpt-6.3 astra' },
    { group: 'Projects', title: 'Elephant Stunt Velodrome', sub: 'Three.js stunt game, made with an Antigravity swarm', url: '/projects/#elephant-velodrome', badge: 'Game', keywords: 'elephant bicycle stunt velodrome game three.js antigravity swarm' },
    { group: 'Projects', title: 'Burg Falkenrast', sub: 'Three.js procedural castle built stone by stone in one HTML file', url: '/projects/#burg-falkenrast', badge: '3D Build', keywords: 'threejs castle 3d' },
    { group: 'Projects', title: 'Olympus', sub: 'Procedural Greco-Roman acropolis in pure code', url: '/projects/#olympus', badge: '3D Build', keywords: 'threejs olympus procedural' },
    { group: 'Projects', title: 'Endless Rail', sub: 'Procedural infinite train ride across shifting biomes', url: '/projects/#endless-rail', badge: '3D Build', keywords: 'threejs train procedural' },
    { group: 'Projects', title: 'Desert Storm', sub: 'Browser-based first-person shooter in Three.js', url: '/projects/#desert-storm', badge: 'Game', keywords: 'threejs game fps' },
];

const ACTION_SEARCH_ITEMS = [
    { group: 'Quick Actions', title: 'Toggle Dark / Light Theme', sub: 'Switch appearance immediately', badge: 'Action', keywords: 'theme dark light mode', action: toggleTheme },
    { group: 'Quick Actions', title: 'Get New Posts by Email', sub: 'Open newsletter subscribe panel', badge: 'Action', keywords: 'subscribe newsletter email', action: () => { if (window.diwakarSubscribe) window.diwakarSubscribe.open(); } },
    { group: 'Quick Actions', title: 'Cookie & Analytics Settings', sub: 'Manage Google Analytics consent preference', badge: 'Action', keywords: 'cookies consent privacy settings', action: () => { if (window.diwakarConsent && window.diwakarConsent.open) window.diwakarConsent.open(); } }
];

function initCommandPalette() {
    const triggerBtn = initNavSearchButton();
    let backdrop = null;
    let input = null;
    let resultsBox = null;
    let activeIndex = 0;
    let renderedItems = [];
    let openerEl = null;
    let postItems = [];

    function escapeHtml(str) {
        return String(str).replace(/[&<>"']/g, s => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[s]));
    }

    function ensureModal() {
        if (backdrop) return;
        backdrop = document.createElement('div');
        backdrop.className = 'cmdk-backdrop';
        backdrop.hidden = true;
        backdrop.innerHTML = `
            <div class="cmdk-dialog" role="dialog" aria-modal="true" aria-label="Search site">
                <div class="cmdk-input-wrap">
                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <circle cx="11" cy="11" r="8"></circle>
                        <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
                    </svg>
                    <input type="search" class="cmdk-input" placeholder="Search pages, projects, and posts" aria-label="Search site">
                    <button type="button" class="cmdk-close" aria-label="Close search">Esc</button>
                </div>
                <div class="cmdk-results" role="listbox"></div>
                <div class="cmdk-footer">
                    <span>Arrow keys to move, Enter to open, Esc to close</span>
                </div>
            </div>
        `;
        document.body.appendChild(backdrop);
        input = backdrop.querySelector('.cmdk-input');
        resultsBox = backdrop.querySelector('.cmdk-results');

        backdrop.addEventListener('click', (e) => {
            if (e.target === backdrop) closePalette();
        });
        backdrop.querySelector('.cmdk-close').addEventListener('click', closePalette);
        // Keep Tab inside the dialog. Arrow keys move through the results.
        backdrop.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                closePalette();
            } else if (e.key === 'Tab') {
                e.preventDefault();
                const closeBtn = backdrop.querySelector('.cmdk-close');
                (document.activeElement === input ? closeBtn : input).focus();
            }
        });
        input.addEventListener('input', () => {
            activeIndex = 0;
            renderResults(input.value);
        });
        input.addEventListener('keydown', (e) => {
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                if (renderedItems.length) {
                    activeIndex = (activeIndex + 1) % renderedItems.length;
                    updateActiveRow();
                }
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                if (renderedItems.length) {
                    activeIndex = (activeIndex - 1 + renderedItems.length) % renderedItems.length;
                    updateActiveRow();
                }
            } else if (e.key === 'Enter') {
                const item = renderedItems[activeIndex];
                if (item) {
                    e.preventDefault();
                    activateItem(item);
                }
            }
        });
    }

    // The feed always lists every published post
    function loadPosts() {
        if (postItems.length) return;
        fetch('/feed.xml')
            .then(r => (r.ok ? r.text() : ''))
            .then(xml => {
                const items = new DOMParser().parseFromString(xml, 'text/xml').querySelectorAll('item');
                const text = (item, tag) => item.querySelector(tag)?.textContent.trim() || '';
                postItems = Array.from(items, item => ({
                    group: 'Blog Posts',
                    title: text(item, 'title'),
                    sub: text(item, 'description'),
                    url: new URL(text(item, 'link')).pathname,
                    badge: text(item, 'category'),
                    keywords: ''
                }));
                if (backdrop && !backdrop.hidden) renderResults(input.value);
            })
            .catch(() => { /* the other results stay available */ });
    }

    function getPool() {
        return STATIC_SEARCH_ITEMS.concat(postItems, ACTION_SEARCH_ITEMS);
    }

    function renderResults(query) {
        const q = (query || '').trim().toLowerCase();
        const pool = getPool();
        // Every word must match. Title matches come first, and groups stay together.
        const words = q.split(/\s+/);
        const score = item => {
            const title = item.title.toLowerCase();
            const all = `${title} ${item.sub} ${item.keywords || ''} ${item.group}`.toLowerCase();
            if (!words.every(w => all.includes(w))) return 0;
            return title.includes(q) ? 3 : words.every(w => title.includes(w)) ? 2 : 1;
        };
        let matches = pool.slice(0, 12);
        if (q) {
            const best = {};
            matches = pool.map(item => ({ item, s: score(item) })).filter(m => m.s);
            matches.forEach(m => { best[m.item.group] = Math.max(best[m.item.group] || 0, m.s); });
            const order = Object.keys(best).sort((x, y) => best[y] - best[x]);
            matches = matches
                .sort((x, y) => order.indexOf(x.item.group) - order.indexOf(y.item.group) || y.s - x.s)
                .map(m => m.item);
        }

        renderedItems = matches.slice(0, 24);
        if (!renderedItems.length) {
            resultsBox.innerHTML = `<div class="cmdk-empty">No results for "<strong>${escapeHtml(query)}</strong>". Try "agents", "projects", or "contact".</div>`;
            return;
        }

        let lastGroup = '';
        let html = '';
        renderedItems.forEach((item, idx) => {
            if (item.group !== lastGroup) {
                lastGroup = item.group;
                html += `<div class="cmdk-group-label">${escapeHtml(item.group)}</div>`;
            }
            const activeCls = idx === activeIndex ? ' is-active' : '';
            html += `
                <button type="button" class="cmdk-item${activeCls}" data-idx="${idx}" role="option" aria-selected="${idx === activeIndex}">
                    <div class="cmdk-item-main">
                        <div class="cmdk-item-title">${escapeHtml(item.title)}</div>
                        <div class="cmdk-item-sub">${escapeHtml(item.sub)}</div>
                    </div>
                    <span class="cmdk-item-badge">${escapeHtml(item.badge)}</span>
                </button>
            `;
        });
        resultsBox.innerHTML = html;
        resultsBox.querySelectorAll('.cmdk-item').forEach(btn => {
            btn.addEventListener('click', () => {
                const idx = Number(btn.getAttribute('data-idx'));
                if (renderedItems[idx]) activateItem(renderedItems[idx]);
            });
        });
    }

    function updateActiveRow() {
        const rows = resultsBox.querySelectorAll('.cmdk-item');
        rows.forEach((row, idx) => {
            const active = idx === activeIndex;
            row.classList.toggle('is-active', active);
            row.setAttribute('aria-selected', String(active));
            if (active) row.scrollIntoView({ block: 'nearest' });
        });
    }

    function activateItem(item) {
        closePalette();
        if (typeof item.action === 'function') {
            item.action();
            return;
        }
        if (item.external) {
            window.open(item.url, '_blank', 'noopener,noreferrer');
        } else {
            window.location.href = item.url;
        }
    }

    function openPalette() {
        ensureModal();
        openerEl = document.activeElement;
        backdrop.hidden = false;
        document.documentElement.classList.add('search-open');
        activeIndex = 0;
        input.value = '';
        renderResults('');
        loadPosts();
        setTimeout(() => input.focus(), 10);
    }

    function closePalette() {
        if (!backdrop || backdrop.hidden) return;
        backdrop.hidden = true;
        document.documentElement.classList.remove('search-open');
        if (openerEl && openerEl.focus) openerEl.focus();
    }

    if (triggerBtn) {
        triggerBtn.addEventListener('click', openPalette);
    }
    document.querySelectorAll('[data-open-search]').forEach(el => {
        el.addEventListener('click', openPalette);
    });

    document.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
            e.preventDefault();
            if (backdrop && !backdrop.hidden) closePalette();
            else openPalette();
        } else if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
            const tag = document.activeElement && document.activeElement.tagName;
            if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT' && !document.activeElement?.isContentEditable) {
                e.preventDefault();
                openPalette();
            }
        }
    });

    window.diwakarSearch = { open: openPalette, close: closePalette };
}

// Blog Post Reading Progress Bar & Copy-Link / Share Controls
function initBlogReaderTools() {
    const article = document.querySelector('article.blog-article');
    if (!article) return;

    // 1. Reading progress bar
    const barWrap = document.createElement('div');
    barWrap.className = 'reading-progress';
    barWrap.setAttribute('aria-hidden', 'true');
    const bar = document.createElement('div');
    bar.className = 'reading-progress-bar';
    barWrap.appendChild(bar);
    document.body.appendChild(barWrap);

    let ticking = false;
    function updateProgress() {
        ticking = false;
        const rect = article.getBoundingClientRect();
        const total = Math.max(rect.height - window.innerHeight * 0.65, 1);
        const passed = Math.min(Math.max(-rect.top + window.innerHeight * 0.2, 0), total);
        bar.style.transform = `scaleX(${Math.min(1, Math.max(0, passed / total)).toFixed(4)})`;
    }
    window.addEventListener('scroll', () => {
        if (!ticking) {
            ticking = true;
            requestAnimationFrame(updateProgress);
        }
    }, { passive: true });
    updateProgress();

    // 2. Copy link & share buttons inside article header
    const headerBox = article.querySelector('.blog-article-header');
    if (headerBox && !headerBox.querySelector('.article-share-row')) {
        const shareUrl = window.location.href.split('#')[0];
        const title = (article.querySelector('h1')?.textContent || document.title).trim();
        const row = document.createElement('div');
        row.className = 'article-share-row';

        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'share-btn';
        copyBtn.innerHTML = `
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
            </svg>
            <span>Copy link</span>
        `;
        copyBtn.addEventListener('click', () => {
            const finishCopy = () => {
                copyBtn.classList.add('is-copied');
                copyBtn.querySelector('span').textContent = 'Copied!';
                setTimeout(() => {
                    copyBtn.classList.remove('is-copied');
                    copyBtn.querySelector('span').textContent = 'Copy link';
                }, 2000);
            };
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(shareUrl).then(finishCopy).catch(() => {});
            } else {
                const ta = document.createElement('textarea');
                ta.value = shareUrl;
                ta.style.position = 'fixed';
                ta.style.opacity = '0';
                document.body.appendChild(ta);
                ta.select();
                try { document.execCommand('copy'); finishCopy(); } catch (e) {}
                ta.remove();
            }
        });

        const xLink = document.createElement('a');
        xLink.className = 'share-btn';
        xLink.href = `https://x.com/intent/tweet?text=${encodeURIComponent(title)}&url=${encodeURIComponent(shareUrl)}`;
        xLink.target = '_blank';
        xLink.rel = 'noopener noreferrer';
        xLink.textContent = 'Share on X';

        const rssLink = document.createElement('a');
        rssLink.className = 'share-btn';
        rssLink.href = '/feed.xml';
        rssLink.textContent = 'RSS Feed';

        row.appendChild(copyBtn);
        row.appendChild(xLink);
        row.appendChild(rssLink);
        headerBox.appendChild(row);
    }
}

// Floating Back-to-Top button across pages
function initBackToTop() {
    if (document.querySelector('.back-to-top')) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'back-to-top';
    btn.setAttribute('aria-label', 'Back to top');
    btn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="18 15 12 9 6 15"></polyline></svg>';
    document.body.appendChild(btn);

    function onScroll() {
        btn.classList.toggle('is-visible', window.scrollY > 420);
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    btn.addEventListener('click', () => {
        const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    });

    document.querySelectorAll('[data-back-to-top]').forEach(el => {
        el.addEventListener('click', () => {
            const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
        });
    });
}

function initAll() {
    initCommandPalette();
    initBlogReaderTools();
    initBackToTop();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAll);
} else {
    initAll();
}
