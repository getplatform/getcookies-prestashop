(function () {
    'use strict';

    var VALID_POSITIONS = [
        'bottom-left',
        'bottom-right',
        'bottom-center',
        'bottom-bar',
        'top-left',
        'top-right',
        'top-center',
        'top-bar',
        'center',
        'center-modal'
    ];

    var SAMPLE_COOKIES = [
        { name: 'PHPSESSID', domain: 'your-store.com', category_label: 'Necessary', duration: 'Session', description: 'Preserves visitor session state across page requests.', visible: true },
        { name: 'PrestaShop-*', domain: 'your-store.com', category_label: 'Necessary', duration: '20 days', description: 'Stores shopping cart and storefront preferences.', visible: true },
        { name: '_ga', domain: '.your-store.com', category_label: 'Analytics', duration: '2 years', description: 'Used by Google Analytics to distinguish unique visitors.', visible: true },
        { name: '_fbp', domain: '.your-store.com', category_label: 'Marketing', duration: '90 days', description: 'Used by Meta to deliver relevant ad measurements.', visible: false }
    ];

    function esc(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function normalizeHex(val, fallback) {
        var s = String(val || '').trim();
        return /^#[0-9a-f]{6}$/i.test(s) ? s.toLowerCase() : fallback;
    }

    function cookieKey(c) {
        if (c && c.visibility_key) return String(c.visibility_key);
        return String((c && c.name) || '') + '|' + String((c && c.domain) || '');
    }

    function copyText(text, btn) {
        var orig = btn.textContent;
        function done() {
            btn.textContent = 'Copied!';
            setTimeout(function () { btn.textContent = orig; }, 1600);
        }
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(done).catch(function () {
                fallbackCopy(text);
                done();
            });
        } else {
            fallbackCopy(text);
            done();
        }
    }

    function fallbackCopy(text) {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); } catch (e) {}
        document.body.removeChild(ta);
    }

    function apiFetch(url, options, token) {
        var headers = { 'Content-Type': 'application/json' };
        if (token) {
            headers['Authorization'] = 'Bearer ' + token;
        }
        var opts = Object.assign({ method: 'GET', headers: headers }, options || {});
        if (options && options.headers) {
            opts.headers = Object.assign({}, headers, options.headers);
        }
        return fetch(url, opts).then(function (res) {
            return res.json().catch(function () { return {}; }).then(function (data) {
                if (!res.ok) {
                    var msg = (data && (data.detail || data.message || data.error)) || ('HTTP ' + res.status);
                    throw new Error(msg);
                }
                return data;
            });
        });
    }

    function initStudio() {
        var root = document.getElementById('getcookies-paid-studio-root');
        if (!root) return;

        var domainId = (root.getAttribute('data-domain-id') || '').trim();
        var token = (root.getAttribute('data-plugin-token') || '').trim();
        var apiBase = (root.getAttribute('data-api-base') || 'https://getcookies.co').replace(/\/+$/, '');
        var shopUrl = root.getAttribute('data-shop-url') || '';
        var connectUrl = root.getAttribute('data-connect-url') || 'https://getcookies.co/connect-site?platform=prestashop';
        var clearCacheUrl = root.getAttribute('data-clear-cache-url') || '';
        var hookSnippet = root.getAttribute('data-hook-snippet') || "{hook h='displayGetCookiesDeclaration'}";

        var state = {
            loading: false,
            error: '',
            status: null,
            cookies: [],
            filterText: '',
            feedback: { target: '', type: '', text: '' }
        };

        function readLiveInputs() {
            var domInp = document.getElementById('GETCOOKIE_DOMAIN_ID') || document.querySelector('input[name="GETCOOKIE_DOMAIN_ID"]');
            var tokInp = document.getElementById('GETCOOKIE_PLUGIN_TOKEN') || document.querySelector('input[name="GETCOOKIE_PLUGIN_TOKEN"]');
            if (domInp && domInp.value.trim()) {
                var m = domInp.value.trim().match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
                if (m) domainId = m[0].toLowerCase();
            }
            if (tokInp && tokInp.value.trim()) {
                token = tokInp.value.trim();
            }
        }

        function setFeedback(target, type, text) {
            state.feedback = { target: target, type: type, text: text };
            render();
        }

        function loadStatus() {
            readLiveInputs();
            if (!domainId) {
                state.status = null;
                state.loading = false;
                render();
                return;
            }
            state.loading = true;
            state.error = '';
            render();

            apiFetch(apiBase + '/api/v1/plugin/domains/' + encodeURIComponent(domainId) + '/status', { method: 'GET' }, token)
                .then(function (data) {
                    state.status = data;
                    state.cookies = (data.declaration && Array.isArray(data.declaration.cookies)) ? data.declaration.cookies.slice() : [];
                    state.loading = false;
                    render();
                })
                .catch(function (err) {
                    state.error = err.message || 'Unable to load domain status.';
                    state.loading = false;
                    render();
                });
        }

        function renderFeedback(target) {
            if (!state.feedback.text || state.feedback.target !== target) return '';
            var cls = state.feedback.type === 'error' ? 'gc-alert-err' : 'gc-alert-ok';
            return '<div class="gc-alert ' + cls + '">' + esc(state.feedback.text) + '</div>';
        }

        function renderLockedPreview(status) {
            var urls = (status && status.urls) || {};
            var upgradeUrl = urls.upgrade || (domainId ? apiBase + '/billing?domain=' + encodeURIComponent(domainId) + '&utm_source=cms_plugin' : apiBase + '/billing?utm_source=cms_plugin');
            var cookies = (status && status.declaration && Array.isArray(status.declaration.cookies) && status.declaration.cookies.length > 0)
                ? status.declaration.cookies
                : SAMPLE_COOKIES;
            var isRealList = !!(status && status.declaration && Array.isArray(status.declaration.cookies) && status.declaration.cookies.length > 0);
            var totalCount = isRealList ? (status.declaration.total_detected_cookies || cookies.length) : cookies.length;

            var cookieRows = cookies.slice(0, 6).map(function (c) {
                return '<label class="gc-cookie-row gc-locked-row">'
                    + '<input type="checkbox" disabled ' + (c.visible !== false ? 'checked' : '') + ' />'
                    + '<div class="gc-cookie-meta">'
                    + '<div class="gc-cookie-title"><strong>' + esc(c.name) + '</strong> <span class="gc-pill">' + esc(c.category_label || c.category || 'Cookie') + '</span> <span class="gc-muted">' + esc(c.domain || '') + '</span></div>'
                    + '<div class="gc-muted gc-small">' + esc(c.duration || 'Session') + (c.description ? ' — ' + esc(c.description) : '') + '</div>'
                    + '</div></label>';
            }).join('');

            return '<div class="gc-card gc-preview-card">'
                + '<div class="gc-header-row">'
                + '<div>'
                + '<span class="gc-badge gc-badge-preview">Paid Mode Preview</span>'
                + '<h3 class="gc-title">Always-Updated Legal Cookie List on Your Cookie Page</h3>'
                + '<p class="gc-subtitle">Automatically publish a live, legally compliant list of active cookies on your store\'s Cookie Policy page—zero manual upkeep, plus 1-click theme matching.</p>'
                + '</div>'
                + '<a href="' + esc(domainId ? upgradeUrl : connectUrl) + '" target="_blank" rel="noopener noreferrer" class="gc-btn gc-btn-cta">'
                + (domainId ? 'Activate Paid Mode on GetCookies.co &rarr;' : 'Connect &amp; Activate Paid Mode &rarr;')
                + '</a>'
                + '</div>'
                + '<div class="gc-grid">'
                + '<div class="gc-subcard">'
                + '<div class="gc-subcard-head"><span class="gc-lock" aria-hidden="true">&#128274;</span> <strong>1. Dynamic Cookie Page &amp; Per-Cookie Visibility</strong></div>'
                + '<p class="gc-muted gc-small">Embed once with <code>' + esc(hookSnippet) + '</code>. Choose accordion, table, cards, or flat layout and pick which detected cookies appear publicly.</p>'
                + '<div class="gc-count-bar gc-tabular">' + (isRealList ? ('Detected on your store: ' + totalCount + ' cookies') : ('Preview: ' + totalCount + ' sample cookies')) + '</div>'
                + '<div class="gc-cookie-list gc-locked-area">' + cookieRows + '</div>'
                + '</div>'
                + '<div class="gc-subcard">'
                + '<div class="gc-subcard-head"><span class="gc-lock" aria-hidden="true">&#128274;</span> <strong>2. 1-Click Match Store Design &amp; Styling</strong></div>'
                + '<p class="gc-muted gc-small">Match your PrestaShop theme colors, typography, and corner radius in one click, then fine-tune layout and colors right here.</p>'
                + '<div class="gc-locked-area">'
                + '<button type="button" class="gc-btn gc-btn-secondary" disabled style="margin-bottom:12px;">Match My Store\'s Design (1 Click)</button>'
                + '<div class="gc-swatch-row">'
                + '<span class="gc-swatch" style="background:#1976d2;" title="Primary"></span>'
                + '<span class="gc-swatch" style="background:#ffffff;" title="Background"></span>'
                + '<span class="gc-swatch" style="background:#111827;" title="Text"></span>'
                + '<span class="gc-swatch" style="background:#1565c0;" title="Accent"></span>'
                + '<span class="gc-muted gc-small">Box / Banner / Bar &bull; Position &bull; Radius</span>'
                + '</div>'
                + '</div>'
                + '<div style="margin-top:14px;">'
                + '<a href="' + esc(upgradeUrl) + '" target="_blank" rel="noopener noreferrer" class="gc-btn gc-btn-cta" style="width:100%;justify-content:center;">Activate Paid Mode on GetCookies.co &rarr;</a>'
                + '</div>'
                + '</div>'
                + '</div>'
                + '</div>';
        }

        function renderPaidStudio(status) {
            var urls = status.urls || {};
            var app = status.appearance || {};
            var decl = status.declaration || {};
            var declSummary = status.declaration_summary || {};
            var tier = String(status.plan_tier || 'starter').toUpperCase();
            var isAuth = Boolean(status.authenticated);

            if (!isAuth) {
                return '<div class="gc-card">'
                    + '<div class="gc-header-row">'
                    + '<div><span class="gc-badge gc-badge-paid">Paid Mode Active (' + esc(tier) + ')</span>'
                    + '<h3 class="gc-title">Connect Plugin Token to Unlock In-Admin Controls</h3>'
                    + '<p class="gc-subtitle">Your domain has Paid Mode enabled! Reconnect in 1 click above or paste your <code>gcpat_...</code> Plugin API Token below and click Save to unlock 1-Click Design Match, Banner Customizer, and Per-Cookie Visibility right here.</p>'
                    + '</div>'
                    + '<div style="display:flex;gap:8px;flex-wrap:wrap;">'
                    + (urls.widget_editor ? '<a href="' + esc(urls.widget_editor) + '" target="_blank" rel="noopener noreferrer" class="gc-btn gc-btn-secondary">Open Visual Editor &rarr;</a>' : '')
                    + (urls.declaration_editor ? '<a href="' + esc(urls.declaration_editor) + '" target="_blank" rel="noopener noreferrer" class="gc-btn gc-btn-primary">Cookie Declaration &rarr;</a>' : '')
                    + '</div>'
                    + '</div></div>';
            }

            var layoutVal = app.layout || 'box';
            var posVal = app.position || 'bottom-left';
            var radiusVal = app.border_radius != null ? app.border_radius : 8;
            var primaryColor = normalizeHex(app.primary_color, '#1976d2');
            var bgColor = normalizeHex(app.background_color, '#ffffff');
            var textColor = normalizeHex(app.text_color, '#111827');
            var btnColor = normalizeHex(app.button_color || app.primary_color, '#1976d2');
            var btnTextColor = normalizeHex(app.button_text_color, '#ffffff');

            var declLayout = decl.layout || declSummary.layout || 'accordion';
            var filter = state.filterText.trim().toLowerCase();
            var totalCount = state.cookies.length;
            var visibleCount = state.cookies.filter(function (c) { return c.visible !== false; }).length;

            var filteredCookies = state.cookies.filter(function (c) {
                if (!filter) return true;
                var hay = ((c.name || '') + ' ' + (c.domain || '') + ' ' + (c.category_label || c.category || '') + ' ' + (c.provider || '')).toLowerCase();
                return hay.indexOf(filter) !== -1;
            });

            var cookieRowsHtml = filteredCookies.length === 0
                ? '<div class="gc-muted gc-small" style="padding:12px;">No cookies match your filter. Run a scan on GetCookies.co if your list is empty.</div>'
                : filteredCookies.map(function (c) {
                    var key = cookieKey(c);
                    return '<label class="gc-cookie-row">'
                        + '<input type="checkbox" class="gc-cookie-cb" data-key="' + esc(key) + '" ' + (c.visible !== false ? 'checked' : '') + ' />'
                        + '<div class="gc-cookie-meta">'
                        + '<div class="gc-cookie-title"><strong>' + esc(c.name) + '</strong> <span class="gc-pill">' + esc(c.category_label || c.category || 'Cookie') + '</span> <span class="gc-muted">' + esc(c.domain || '') + '</span></div>'
                        + '<div class="gc-muted gc-small">' + esc(c.duration || 'Session') + (c.description ? ' — ' + esc(c.description) : '') + '</div>'
                        + '</div></label>';
                }).join('');

            var positionOpts = VALID_POSITIONS.map(function (p) {
                return '<option value="' + esc(p) + '"' + (p === posVal ? ' selected' : '') + '>' + esc(p) + '</option>';
            }).join('');

            var declLayoutOpts = ['accordion', 'table', 'cards', 'flat'].map(function (l) {
                return '<option value="' + esc(l) + '"' + (l === declLayout ? ' selected' : '') + '>' + esc(l.charAt(0).toUpperCase() + l.slice(1)) + '</option>';
            }).join('');

            return '<div class="gc-card">'
                + '<div class="gc-header-row">'
                + '<div>'
                + '<span class="gc-badge gc-badge-paid">Paid Mode Active &bull; ' + esc(tier) + '</span>'
                + '<h3 class="gc-title">GetCookies Paid Mode Studio</h3>'
                + '<p class="gc-subtitle">Keep an <strong>always-updated legal list of active cookies</strong> on your Cookie Policy page and match your banner to your PrestaShop theme in 1 click.</p>'
                + '</div>'
                + '<button type="button" id="gc-refresh-status-btn" class="gc-btn gc-btn-secondary">Refresh Status</button>'
                + '</div>'

                + '<div class="gc-grid">'
                // Left column: Dynamic Cookie Declaration & Visibility
                + '<div class="gc-subcard">'
                + '<div class="gc-subcard-head"><strong>Always-Updated Legal Cookie Page</strong></div>'
                + '<p class="gc-muted gc-small">Add this Smarty hook to your Cookie Policy CMS template or page so detected cookies stay legally up to date automatically:</p>'
                + '<div class="gc-snippet-box">'
                + '<code>' + esc(hookSnippet) + '</code>'
                + '<button type="button" id="gc-copy-hook-btn" class="gc-btn gc-btn-secondary gc-btn-sm">Copy</button>'
                + '</div>'
                + '<div class="gc-row-2" style="margin-top:12px;">'
                + '<div class="gc-field">'
                + '<label for="gc-decl-layout">Cookie Page Layout</label>'
                + '<select id="gc-decl-layout" class="gc-control">' + declLayoutOpts + '</select>'
                + '</div>'
                + '<div class="gc-field">'
                + '<label>Active Cookie Visibility</label>'
                + '<div class="gc-count-bar gc-tabular" id="gc-cookie-counter">Showing ' + visibleCount + ' of ' + totalCount + ' detected cookies</div>'
                + '</div>'
                + '</div>'
                + '<div class="gc-toolbar">'
                + '<input type="search" id="gc-cookie-filter" class="gc-control" placeholder="Filter cookies by name, domain, category..." value="' + esc(state.filterText) + '" />'
                + '<button type="button" id="gc-select-all-cookies" class="gc-btn gc-btn-secondary gc-btn-sm">Show All</button>'
                + '<button type="button" id="gc-hide-all-cookies" class="gc-btn gc-btn-secondary gc-btn-sm">Hide All</button>'
                + '</div>'
                + '<div class="gc-cookie-list" id="gc-cookie-list">' + cookieRowsHtml + '</div>'
                + renderFeedback('declaration')
                + '<div class="gc-actions-row">'
                + '<button type="button" id="gc-save-declaration-btn" class="gc-btn gc-btn-primary">Save Cookie Page &amp; Visibility</button>'
                + (urls.declaration_editor ? '<a href="' + esc(urls.declaration_editor) + '" target="_blank" rel="noopener noreferrer" class="gc-btn gc-btn-secondary">Open Cookie Declaration Editor &rarr;</a>' : '')
                + '</div>'
                + '</div>'

                // Right column: 1-Click Match Store Design + Banner Customizer
                + '<div class="gc-subcard">'
                + '<div class="gc-subcard-head"><strong>1-Click Design Match &amp; Banner Customizer</strong></div>'
                + '<p class="gc-muted gc-small">Analyze <code>' + esc(shopUrl) + '</code> to extract your store\'s colors, font, and corner radius, or customize manually below.</p>'
                + '<div style="margin-bottom:12px;">'
                + '<button type="button" id="gc-match-style-btn" class="gc-btn gc-btn-cta">Match My Store\'s Design (1 Click)</button>'
                + '</div>'
                + renderFeedback('appearance')
                + '<div class="gc-row-3">'
                + '<div class="gc-field"><label for="gc-app-layout">Layout</label><select id="gc-app-layout" class="gc-control">'
                + '<option value="box"' + (layoutVal === 'box' ? ' selected' : '') + '>Box</option>'
                + '<option value="banner"' + (layoutVal === 'banner' ? ' selected' : '') + '>Banner</option>'
                + '<option value="bar"' + (layoutVal === 'bar' ? ' selected' : '') + '>Bar</option>'
                + '</select></div>'
                + '<div class="gc-field"><label for="gc-app-position">Position</label><select id="gc-app-position" class="gc-control">' + positionOpts + '</select></div>'
                + '<div class="gc-field"><label for="gc-app-radius">Border Radius (px)</label><input type="number" id="gc-app-radius" class="gc-control gc-tabular" min="0" max="50" value="' + esc(radiusVal) + '" /></div>'
                + '</div>'
                + '<div class="gc-color-grid">'
                + renderColorField('gc-col-primary', 'Primary', primaryColor)
                + renderColorField('gc-col-bg', 'Background', bgColor)
                + renderColorField('gc-col-text', 'Text', textColor)
                + renderColorField('gc-col-btn', 'Button', btnColor)
                + renderColorField('gc-col-btntext', 'Button Text', btnTextColor)
                + '</div>'
                + '<div class="gc-actions-row">'
                + '<button type="button" id="gc-save-appearance-btn" class="gc-btn gc-btn-primary">Save Banner Appearance</button>'
                + (urls.widget_editor ? '<a href="' + esc(urls.widget_editor) + '" target="_blank" rel="noopener noreferrer" class="gc-btn gc-btn-secondary">Open Full Visual Editor &rarr;</a>' : '')
                + '</div>'
                + '</div>'
                + '</div>'
                + '</div>';
        }

        function renderColorField(id, label, value) {
            return '<div class="gc-field">'
                + '<label for="' + id + '">' + esc(label) + '</label>'
                + '<div class="gc-color-wrap">'
                + '<input type="color" id="' + id + '" value="' + esc(value) + '" />'
                + '<code class="gc-tabular">' + esc(value) + '</code>'
                + '</div>'
                + '</div>';
        }

        function render() {
            var html = '<style>'
                + '#getcookies-paid-studio-root{margin:16px 0;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#0f172a;}'
                + '#getcookies-paid-studio-root *{box-sizing:border-box;}'
                + '.gc-card{background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:18px;box-shadow:0 1px 2px rgba(15,23,42,.05),0 6px 18px rgba(15,23,42,.05);}'
                + '.gc-preview-card{background:linear-gradient(180deg,#ffffff 0%,#f8fafc 100%);}'
                + '.gc-header-row{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap;margin-bottom:16px;}'
                + '.gc-title{margin:6px 0 4px;font-size:18px;font-weight:700;color:#0f172a;}'
                + '.gc-subtitle{margin:0;font-size:13px;color:#475569;max-width:760px;line-height:1.5;}'
                + '.gc-badge{display:inline-flex;align-items:center;padding:3px 10px;border-radius:999px;font-size:11px;font-weight:700;letter-spacing:.02em;text-transform:uppercase;}'
                + '.gc-badge-paid{background:#dcfce7;color:#166534;}'
                + '.gc-badge-preview{background:#e0f2fe;color:#075985;}'
                + '.gc-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:16px;}'
                + '.gc-subcard{background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:14px;}'
                + '.gc-subcard-head{display:flex;align-items:center;gap:6px;font-size:14px;margin-bottom:6px;color:#0f172a;}'
                + '.gc-muted{color:#64748b;}'
                + '.gc-small{font-size:12px;line-height:1.45;}'
                + '.gc-tabular{font-variant-numeric:tabular-nums;}'
                + '.gc-btn{min-height:40px;padding:8px 14px;border-radius:6px;border:1px solid transparent;font-size:13px;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;gap:6px;text-decoration:none;transition:transform 120ms ease-out,background-color 150ms ease,border-color 150ms ease;}'
                + '.gc-btn:active:not(:disabled){transform:scale(0.96);}'
                + '.gc-btn:disabled{opacity:.6;cursor:not-allowed;}'
                + '.gc-btn-sm{min-height:40px;padding:6px 12px;font-size:12px;}'
                + '.gc-btn-primary{background:#2563eb;color:#fff;}'
                + '.gc-btn-primary:hover:not(:disabled){background:#1d4ed8;color:#fff;}'
                + '.gc-btn-cta{background:#0f172a;color:#fff;}'
                + '.gc-btn-cta:hover:not(:disabled){background:#1e293b;color:#fff;}'
                + '.gc-btn-secondary{background:#fff;color:#0f172a;border-color:#cbd5e1;}'
                + '.gc-btn-secondary:hover:not(:disabled){background:#f1f5f9;color:#0f172a;}'
                + '.gc-control{width:100%;min-height:40px;padding:8px 10px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;font-size:13px;color:#0f172a;}'
                + '.gc-snippet-box{display:flex;align-items:center;justify-content:space-between;gap:8px;background:#fff;border:1px solid #cbd5e1;border-radius:6px;padding:6px 8px;margin-top:8px;}'
                + '.gc-snippet-box code{font-size:12px;overflow-wrap:anywhere;}'
                + '.gc-row-2{display:grid;grid-template-columns:1fr 1fr;gap:10px;}'
                + '.gc-row-3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-bottom:12px;}'
                + '.gc-field label{display:block;font-size:12px;font-weight:600;color:#334155;margin-bottom:4px;}'
                + '.gc-count-bar{min-height:40px;display:flex;align-items:center;padding:6px 10px;background:#fff;border:1px solid #e2e8f0;border-radius:6px;font-size:12px;font-weight:600;color:#1e293b;}'
                + '.gc-toolbar{display:flex;gap:8px;margin:10px 0 8px;flex-wrap:wrap;}'
                + '.gc-toolbar input{flex:1 1 180px;}'
                + '.gc-cookie-list{max-height:240px;overflow-y:auto;background:#fff;border:1px solid #e2e8f0;border-radius:6px;margin-bottom:10px;}'
                + '.gc-cookie-row{min-height:40px;padding:8px 10px;display:flex;align-items:flex-start;gap:10px;border-bottom:1px solid #f1f5f9;margin:0;cursor:pointer;font-weight:400;transition:background-color 150ms ease;}'
                + '.gc-cookie-row:last-child{border-bottom:none;}'
                + '.gc-cookie-row:hover{background:#f8fafc;}'
                + '.gc-cookie-row input{margin-top:3px;width:16px;height:16px;flex:0 0 auto;}'
                + '.gc-cookie-title{font-size:13px;display:flex;flex-wrap:wrap;gap:6px;align-items:center;}'
                + '.gc-pill{background:#e2e8f0;color:#334155;border-radius:999px;padding:1px 7px;font-size:11px;font-weight:600;}'
                + '.gc-color-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px;margin-bottom:12px;}'
                + '.gc-color-wrap{display:flex;align-items:center;gap:6px;min-height:40px;padding:4px 8px;background:#fff;border:1px solid #cbd5e1;border-radius:6px;}'
                + '.gc-color-wrap input[type="color"]{width:28px;height:28px;padding:0;border:none;background:none;cursor:pointer;}'
                + '.gc-actions-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:8px;}'
                + '.gc-alert{padding:8px 12px;border-radius:6px;font-size:12px;margin:8px 0;}'
                + '.gc-alert-ok{background:#dcfce7;color:#166534;border:1px solid #bbf7d0;}'
                + '.gc-alert-err{background:#fee2e2;color:#991b1b;border:1px solid #fecaca;}'
                + '.gc-locked-area{opacity:.78;position:relative;}'
                + '.gc-locked-row{cursor:default;}'
                + '.gc-swatch-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}'
                + '.gc-swatch{width:24px;height:24px;border-radius:6px;border:1px solid #cbd5e1;display:inline-block;}'
                + '</style>';

            if (state.loading) {
                html += '<div class="gc-card"><p class="gc-muted" style="margin:0;">Loading GetCookies Paid Mode status...</p></div>';
            } else if (state.error) {
                html += '<div class="gc-card"><div class="gc-alert gc-alert-err">Could not load GetCookies status: ' + esc(state.error) + '</div>'
                    + '<button type="button" id="gc-refresh-status-btn" class="gc-btn gc-btn-secondary">Retry</button></div>';
            } else if (state.status && state.status.paid_mode) {
                html += renderPaidStudio(state.status);
            } else {
                html += renderLockedPreview(state.status);
            }

            root.innerHTML = html;
            bindEvents();
        }

        function bindEvents() {
            var refreshBtn = document.getElementById('gc-refresh-status-btn');
            if (refreshBtn) refreshBtn.addEventListener('click', loadStatus);

            var copyHookBtn = document.getElementById('gc-copy-hook-btn');
            if (copyHookBtn) {
                copyHookBtn.addEventListener('click', function () {
                    copyText(hookSnippet, copyHookBtn);
                });
            }

            var filterInput = document.getElementById('gc-cookie-filter');
            if (filterInput) {
                filterInput.addEventListener('input', function () {
                    state.filterText = filterInput.value;
                    var pos = filterInput.selectionStart;
                    render();
                    var next = document.getElementById('gc-cookie-filter');
                    if (next) {
                        next.focus();
                        if (typeof pos === 'number') next.setSelectionRange(pos, pos);
                    }
                });
            }

            root.querySelectorAll('.gc-cookie-cb').forEach(function (cb) {
                cb.addEventListener('change', function () {
                    var key = cb.getAttribute('data-key');
                    state.cookies.forEach(function (c) {
                        if (cookieKey(c) === key) c.visible = cb.checked;
                    });
                    var counter = document.getElementById('gc-cookie-counter');
                    if (counter) {
                        var visibleCount = state.cookies.filter(function (c) { return c.visible !== false; }).length;
                        counter.textContent = 'Showing ' + visibleCount + ' of ' + state.cookies.length + ' detected cookies';
                    }
                });
            });

            var showAllBtn = document.getElementById('gc-select-all-cookies');
            if (showAllBtn) {
                showAllBtn.addEventListener('click', function () {
                    state.cookies.forEach(function (c) { c.visible = true; });
                    render();
                });
            }

            var hideAllBtn = document.getElementById('gc-hide-all-cookies');
            if (hideAllBtn) {
                hideAllBtn.addEventListener('click', function () {
                    state.cookies.forEach(function (c) { c.visible = false; });
                    render();
                });
            }

            root.querySelectorAll('.gc-color-wrap input[type="color"]').forEach(function (inp) {
                inp.addEventListener('input', function () {
                    var code = inp.parentNode.querySelector('code');
                    if (code) code.textContent = inp.value.toLowerCase();
                });
            });

            var matchBtn = document.getElementById('gc-match-style-btn');
            if (matchBtn) {
                matchBtn.addEventListener('click', function () {
                    matchBtn.disabled = true;
                    matchBtn.textContent = 'Matching store design...';
                    apiFetch(apiBase + '/api/v1/plugin/domains/' + encodeURIComponent(domainId) + '/match-style', {
                        method: 'POST',
                        body: JSON.stringify({ url: shopUrl, palette_source: 'page', apply: true })
                    }, token).then(function (data) {
                        if (state.status && data.appearance) {
                            state.status.appearance = data.appearance;
                        }
                        setFeedback('appearance', 'ok', 'Matched and applied style from ' + (data.analyzed_url || shopUrl) + '!');
                    }).catch(function (err) {
                        setFeedback('appearance', 'error', err.message || 'Style match failed.');
                    });
                });
            }

            var saveAppBtn = document.getElementById('gc-save-appearance-btn');
            if (saveAppBtn) {
                saveAppBtn.addEventListener('click', function () {
                    saveAppBtn.disabled = true;
                    var payload = {
                        layout: document.getElementById('gc-app-layout').value,
                        position: document.getElementById('gc-app-position').value,
                        border_radius: Math.max(0, Math.min(50, parseInt(document.getElementById('gc-app-radius').value, 10) || 0)),
                        primary_color: document.getElementById('gc-col-primary').value,
                        background_color: document.getElementById('gc-col-bg').value,
                        text_color: document.getElementById('gc-col-text').value,
                        button_color: document.getElementById('gc-col-btn').value,
                        button_text_color: document.getElementById('gc-col-btntext').value
                    };
                    apiFetch(apiBase + '/api/v1/plugin/domains/' + encodeURIComponent(domainId) + '/appearance', {
                        method: 'PATCH',
                        body: JSON.stringify(payload)
                    }, token).then(function (data) {
                        if (state.status && data.appearance) {
                            state.status.appearance = data.appearance;
                        }
                        setFeedback('appearance', 'ok', 'Banner appearance saved to GetCookies.');
                    }).catch(function (err) {
                        setFeedback('appearance', 'error', err.message || 'Could not save banner appearance.');
                    });
                });
            }

            var saveDeclBtn = document.getElementById('gc-save-declaration-btn');
            if (saveDeclBtn) {
                saveDeclBtn.addEventListener('click', function () {
                    saveDeclBtn.disabled = true;
                    var layout = document.getElementById('gc-decl-layout').value;
                    var hiddenCookies = state.cookies
                        .filter(function (c) { return c.visible === false; })
                        .map(cookieKey)
                        .filter(Boolean);

                    apiFetch(apiBase + '/api/v1/plugin/domains/' + encodeURIComponent(domainId) + '/declaration', {
                        method: 'PUT',
                        body: JSON.stringify({ enabled: true, layout: layout, hidden_cookies: hiddenCookies })
                    }, token).then(function (data) {
                        if (Array.isArray(data.cookies)) {
                            state.cookies = data.cookies.slice();
                        }
                        if (state.status && state.status.declaration) {
                            state.status.declaration.layout = layout;
                            state.status.declaration.hidden_cookies = hiddenCookies;
                        }
                        var psLayout = document.getElementById('GETCOOKIE_DECLARATION_LAYOUT');
                        if (psLayout) psLayout.value = layout;
                        if (clearCacheUrl) {
                            fetch(clearCacheUrl, { method: 'POST', credentials: 'same-origin' }).catch(function () {});
                        }
                        setFeedback('declaration', 'ok', 'Cookie Page layout & visibility saved (' + (data.visible_cookies_count != null ? data.visible_cookies_count : state.cookies.length - hiddenCookies.length) + ' visible).');
                    }).catch(function (err) {
                        setFeedback('declaration', 'error', err.message || 'Could not save Cookie Declaration settings.');
                    });
                });
            }
        }

        loadStatus();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initStudio);
    } else {
        initStudio();
    }
})();
