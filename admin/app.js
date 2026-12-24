// CapraFlo Sites admin. One hub for every client site. Owner switches sites; a client is locked to theirs.
(function () {
  "use strict";
  var C = window.CAPRAFLO_SITES || {};
  var S = window.CFScope;
  var R = window.CFRender;
  var PROJ = null; // admin/projects.js, made on first use
  var SERV = null; // admin/services.js, made on first use
  var BILL = null; // admin/billing.js, made on first use
  var SIL = null; // admin/signin-log.js, made on first use
  var PRS = null; // admin/prospects.js, made on first use
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var params = new URLSearchParams(location.search);
  var demoFlag = params.get("demo");
  var API = String(C.API_BASE_URL || "").replace(/\/$/, "");
  var DEMO = !API || demoFlag != null;
  var SESSION_KEY = "capraflo.session";

  var state = { analytics: null, liveSort: null, refresh: null, liveF: null, devF: null, settingsData: null, devTab: "active", devSites: null, devMsg: "", actor: null, sites: [], leads: [], subscribers: [], templates: [], log: [], settings: [], team: [], requests: [], active: "all", token: "" };

  function toast(m) {
    var t = $("#toast");
    t.textContent = m;
    t.classList.add("show");
    clearTimeout(t._h);
    t._h = setTimeout(function () { t.classList.remove("show"); }, 2800);
  }
  function dt(v) {
    if (!v) return "";
    try { return new Date(v).toLocaleString("en-US", { timeZone: C.TZ || "America/Los_Angeles", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); }
    catch (e) { return String(v); }
  }
  function siteName(id) {
    var s = state.sites.find(function (x) { return x.id === id; });
    return s ? s.name : id;
  }
  function activeSiteId() {
    if (state.actor && state.actor.isOwner) return state.active === "all" ? null : state.active;
    return state.active;
  }
  function scoped(rows) {
    var id = activeSiteId();
    if (!id) return rows;
    return rows.filter(function (r) { return r.site_id === id; });
  }
  function unreadFor(id) {
    return state.leads.filter(function (l) { return l.site_id === id && !l.archived && l.status === "new"; }).length;
  }
  function sitesWithUnread() {
    return state.sites.map(function (s) { return Object.assign({}, s, { unread: unreadFor(s.id) }); });
  }

  function setNav(open) {
    $("#sidebar").classList.toggle("open", open);
    $("#navBackdrop").hidden = !open;
    $("#menuBtn").setAttribute("aria-expanded", open ? "true" : "false");
    document.body.classList.toggle("nav-open", open);
  }

  function showLogin(msg) {
    $("#app").classList.add("hidden");
    $("#login").classList.remove("hidden");
    $("#loginMsg").textContent = msg || "";
  }

  var DASH_PAGES = { overview: 1, sites: 1, "dev-sites": 1, "sign-in-log": 1, security: 1, prospects: 1 };
  var BILL_PAGES = { clients: "Clients", invoices: "Invoices", recurring: "Recurring" };
  function bill() {
    if (!BILL) BILL = window.CFBilling({ api: api, toast: toast, R: R, $: $, $$: $$, dt: dt, route: route, demo: DEMO });
    return BILL;
  }
  function proj() {
    if (!PROJ) PROJ = window.CFProjects({ api: api, toast: toast, R: R, $: $, $$: $$, route: route, rowLinks: rowLinks, demo: DEMO });
    return PROJ;
  }
  function serv() {
    if (!SERV) SERV = window.CFServices({ api: api, toast: toast, R: R, $: $, $$: $$, rowLinks: rowLinks, demo: DEMO });
    return SERV;
  }
  var ICON_REFRESH = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9"/><path d="M13.5 2.5v3h-3"/></svg>';
  function paintShell(title, name) {
    var model = S.switcherModel(state.actor, sitesWithUnread(), state.active);
    state.active = model.activeId || state.active;
    $("#pageTitle").textContent = title;
    $("#pageSub").textContent = "";
    var dash = !!DASH_PAGES[name];
    $("#switcher").innerHTML = (dash || BILL_PAGES[name] || name === "in-progress" || name === "services") && model.mode === "owner" ? "" : R.renderSwitcher(model);
    $("#tbRight").innerHTML = dash ? '<span class="tb-meta tnum" id="tbMeta"></span><button class="btn sm" id="tbRefresh" type="button">' + ICON_REFRESH + "<span>Refresh</span></button>" : "";
    $("#nav").innerHTML = R.renderNav(S.navItems(state.actor), name === "leads" || name === "templates" ? name : (location.hash || "#/overview").replace(/^#\/?/, "").split("/")[0] || "overview");
    var email = state.actor ? state.actor.email : "";
    $("#whoAv").textContent = (email.charAt(0) || "?").toUpperCase();
    $("#whoami").innerHTML = '<span class="who-e" title="' + R.esc(email) + '">' + R.esc(email) + '</span><span class="who-r">' + (state.actor && state.actor.isOwner ? "Owner" : "Site admin") + "</span>";
    var sw = $("#siteSwitcher");
    if (sw) sw.onchange = function () { state.active = sw.value; route(); };
    var rb = $("#tbRefresh");
    if (rb) rb.onclick = function () {
      if (!state.refresh) return;
      rb.disabled = true; rb.classList.add("spin");
      Promise.resolve(state.refresh()).catch(function (e) { toast(e.message || String(e)); }).then(function () { var b = $("#tbRefresh"); if (b) { b.disabled = false; b.classList.remove("spin"); } });
    };
    $("#app").classList.remove("hidden");
    $("#login").classList.add("hidden");
  }
  function setMeta(text) { var m = $("#tbMeta"); if (m) m.textContent = text || ""; }
  function setSub(text) { var m = $("#pageSub"); if (m) m.textContent = text || ""; }
  function sil() {
    if (!SIL) SIL = window.CFSignInLog({ api: api, toast: toast, R: R, $: $, $$: $$, demo: DEMO, searchIcon: SEARCH, setSub: setSub, setMeta: setMeta, getSites: function () { return state.sites; } });
    return SIL;
  }
  function prs() {
    if (!PRS) PRS = window.CFProspects({ api: api, apiBase: API, toast: toast, R: R, $: $, $$: $$, demo: DEMO, searchIcon: SEARCH, setSub: setSub, setMeta: setMeta });
    return PRS;
  }
  function liveRefresh() { return DEMO ? Promise.resolve(route()) : reloadLive().then(route); }
  function checkedAt(list) {
    var t = 0;
    list.forEach(function (s) { var v = Date.parse((s.hosting && s.hosting.checked_at) || (s.health && s.health.checked_at) || ""); if (v > t) t = v; });
    if (!t) return "";
    try { return "Checked " + new Date(t).toLocaleTimeString("en-US", { timeZone: C.TZ || "America/Los_Angeles", hour: "numeric", minute: "2-digit", timeZoneName: "short" }); } catch (e) { return ""; }
  }

  function route() {
    if (!state.actor) return;
    var parts = (location.hash || "#/overview").replace(/^#\/?/, "").split("/");
    var name = parts[0] || "overview";
    var id = decodeURIComponent(parts[1] || "");
    if ((name === "sites" || name === "dev-sites" || name === "in-progress" || name === "services" || name === "sign-in-log" || name === "security" || name === "prospects" || BILL_PAGES[name]) && !state.actor.isOwner) name = "overview";
    var titles = { overview: "Overview", leads: "Leads", subscribers: "Subscribers", templates: "Templates", "email-log": "Email log", settings: "Settings", team: "Team", sites: "Live Sites", "dev-sites": "Dev Sites", "in-progress": "In Progress", services: "Client services", clients: "Clients", invoices: "Invoices", recurring: "Recurring", "sign-in-log": "Sign-In Log", security: "Sign-In Log", prospects: "Prospects" };
    state.refresh = null;
    paintShell(titles[name] || "Overview", id && name === "sites" ? "site-detail" : name);
    var view = $("#view");
    view.className = (DASH_PAGES[name] || BILL_PAGES[name] || name === "in-progress" || name === "services") && !id ? "wide" : "";
    if (name === "leads" && id) leadDetail(id);
    else if (name === "templates" && id) templateEditor(id);
    else if (name === "sites" && id) siteDetail(view, id);
    else if (name === "overview") overview(view);
    else if (name === "leads") leads(view);
    else if (name === "subscribers") subscribers(view);
    else if (name === "templates") templates(view);
    else if (name === "email-log") emailLog(view);
    else if (name === "settings") settings(view, id);
    else if (name === "team") team(view);
    else if (name === "sign-in-log" || name === "security") { var subTab = parts[1] || ""; state.refresh = function () { return sil().refresh(view, state.actor, subTab); }; sil().render(view, state.actor, subTab); }
    else if (name === "prospects") { state.refresh = function () { return prs().refresh(view, state.actor); }; prs().render(view, state.actor); }
    else if (name === "sites") liveSites(view);
    else if (name === "dev-sites") devSites(view);
    else if (name === "in-progress") proj().route(parts, view);
    else if (name === "services") serv().route(parts, view);
    else if (BILL_PAGES[name]) bill().route(parts, view);
    else overview(view);
    setNav(false);
  }

  // ---------- Shared helpers for Overview, Live Sites and Dev Sites (all values come from the admin API) ----------
  var PALETTE = { "Cloudflare Pages": "#f38020", "Cloudflare (proxied)": "#f6a85a", "Cloudflare DNS": "#f38020", Kinsta: "#6e56cf", "GitHub Pages": "#57606a", Squarespace: "#27272a", "Squarespace DNS": "#27272a", "AWS Route 53": "#0284c7", "Domain.com": "#0d9488", "Google Domains / Squarespace": "#4285f4", "No A record": "#cbd5e1", "custom-domain": "#16a34a", "github-pages": "#57606a", "cloudflare-pages": "#f38020", external: "#6e56cf", "repo-only": "#cbd5e1" };
  var SPARE = ["#2563eb", "#a855f7", "#db2777", "#65a30d", "#94a3b8", "#0891b2"];
  function colorFor(label) {
    if (PALETTE[label]) return PALETTE[label];
    var h = 0; String(label).split("").forEach(function (c) { h = (h * 31 + c.charCodeAt(0)) >>> 0; });
    return SPARE[h % SPARE.length];
  }
  function tally(list, fn) {
    var m = {};
    list.forEach(function (x) { var k = fn(x) || "Unknown"; m[k] = (m[k] || 0) + 1; });
    return Object.keys(m).map(function (k) { return { label: k, n: m[k], color: colorFor(k) }; }).sort(function (a, b) { return b.n - a.n || a.label.localeCompare(b.label); });
  }
  function pct(n, d) { return d ? Math.round((n / d) * 100) + "%" : "0%"; }
  function hostOf(s) { return s.hosting ? s.hosting.web_host : "Not checked"; }
  function dnsOf(s) { return s.hosting ? s.hosting.dns_host : "Not checked"; }
  function okCode(c) { return c >= 200 && c < 400; }
  function migrated(s) { return !!(s.hosting && s.hosting.on_cloudflare); }
  function bareUrl(u) { return String(u || "").replace(/^https?:\/\//, "").replace(/\/$/, ""); }
  function initials(name) {
    var w = String(name || "").replace(/[^A-Za-z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
    return ((w[0] || "?").charAt(0) + (w[1] ? w[1].charAt(0) : "")).toUpperCase();
  }
  function fav(name, color, domain, small) {
    var mono = '<span class="fav' + (color ? "" : " fav-n") + (small ? " fav-s" : "") + '"' + (color ? ' style="--c:' + R.esc(color) + '"' : "") + ' aria-hidden="true">' + R.esc(initials(name)) + "</span>";
    if (!domain) return mono;
    return '<span class="favw' + (small ? " fav-s" : "") + '" aria-hidden="true">' + mono + '<img class="favi" alt="" loading="lazy" referrerpolicy="no-referrer" src="https://www.google.com/s2/favicons?domain=' + encodeURIComponent(domain) + '&amp;sz=64" onload="if(this.naturalWidth&lt;24){this.remove()}else{this.parentNode.classList.add(\'has-img\')}" onerror="this.remove()"></span>';
  }
  var SVI = function (p) { return '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + "</svg>"; };
  var I_CF = SVI('<path d="M4.6 12.5h7.9a2.5 2.5 0 0 0 .3-5 3.9 3.9 0 0 0-7.4-1.1A3 3 0 0 0 4.6 12.5Z"/>');
  var I_DNS = SVI('<circle cx="7" cy="7" r="4.5"/><path d="m10.4 10.4 3.1 3.1"/><path d="M2.5 7h9M7 2.5c1.2 1.2 1.8 2.7 1.8 4.5S8.2 10.3 7 11.5C5.8 10.3 5.2 8.8 5.2 7S5.8 3.7 7 2.5Z"/>');
  var I_DETAILS = SVI('<rect x="2.5" y="2.5" width="11" height="11" rx="2"/><path d="M5.5 6h5M5.5 8.5h5M5.5 11h3"/>');
  function pill(label, display) { return '<span class="badge pill"><i style="background:' + colorFor(label) + '"></i>' + R.esc(display || label) + "</span>"; }
  var ARROW = '<svg class="ext" viewBox="0 0 12 12" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 2.5h5v5"/><path d="M9.5 2.5 3 9"/></svg>';
  var SEARCH = '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="7" cy="7" r="4.75"/><path d="m10.5 10.5 3 3"/></svg>';
  function ext(url, text, cls) { return '<a class="lnk' + (cls ? " " + cls : "") + '" href="' + R.esc(url) + '" target="_blank" rel="noopener">' + text + ARROW + "</a>"; }
  function searchBox(id, ph, val) { return '<label class="search">' + SEARCH + '<input id="' + id + '" type="search" placeholder="' + R.esc(ph) + '" aria-label="' + R.esc(ph) + '" value="' + R.esc(val || "") + '" autocomplete="off" spellcheck="false"></label>'; }
  function statusDot(kind, text, tip) { return '<span class="st st-' + kind + '"' + (tip ? ' data-tip="' + R.esc(tip) + '"' : "") + "><i></i>" + R.esc(text) + "</span>"; }
  function code(v) { return v == null ? "–" : v === 0 ? "no response" : String(v); }
  function siteStatus(s) {
    var h = s.health || {};
    var k = s.status || "live";
    return statusDot(k, k === "live" ? "Live" : k === "degraded" ? "Degraded" : "Down", "Live domain " + code(h.domain_status) + " · Preview " + code(h.preview_status) + " · Backend " + (h.api_ok ? "healthy" : code(h.api_status)));
  }
  function httpStatus(c) {
    if (c == null) return statusDot("pending", "Checking");
    if (c === 0) return statusDot("down", "No response");
    return statusDot(okCode(c) ? "live" : "down", String(c), "HTTP " + c);
  }
  function httpDot(c) {
    var k = c == null ? "pending" : okCode(c) ? "live" : "down";
    var t = c == null ? "Not checked yet" : c === 0 ? "No response" : "HTTP " + c;
    return '<span class="st st-' + k + ' st-only" data-tip="' + t + '" aria-label="' + t + '"><i></i><span class="st-c tnum">' + (c == null ? "–" : c === 0 ? "ERR" : c) + "</span></span>";
  }
  function chipRow(group, label, rows, cur, total, labelFn) {
    return '<div class="chipgroup" role="group" aria-label="Filter by ' + R.esc(label) + '"><span class="cg-l">' + R.esc(label) + '</span><button class="chip' + (!cur ? " on" : "") + '" data-f="' + group + '" data-v="" type="button" aria-pressed="' + !cur + '">All <span class="n">' + total + "</span></button>" + rows.map(function (r) {
      var on = cur === r.label;
      return '<button class="chip' + (on ? " on" : "") + '" data-f="' + group + '" data-v="' + R.esc(r.label) + '" type="button" aria-pressed="' + on + '">' + (r.color ? '<i style="background:' + r.color + '"></i>' : "") + R.esc(labelFn ? labelFn(r.label) : r.label) + ' <span class="n">' + r.n + "</span></button>";
    }).join("") + "</div>";
  }
  function rowLinks(root) {
    $$("tr[data-href]", root).forEach(function (tr) {
      tr.onclick = function (e) { if (e.target.closest("a,button,input,select")) return; location.hash = tr.getAttribute("data-href"); };
    });
  }
  function emptyRow(text) { return '<div class="empty"><p>' + R.esc(text) + "</p></div>"; }

  // ---------- Charts (inline SVG) ----------
  function goAttr(go, label) { return go ? ' data-go="' + R.esc(go + "|" + label) + '" tabindex="0" role="link"' : ""; }
  function donut(rows, total, center, go) {
    var r = 54, C = 2 * Math.PI * r, off = 0, gap = rows.length > 1 ? 2.5 : 0;
    var segs = rows.map(function (x) {
      var len = total ? (x.n / total) * C : 0;
      var s = '<circle class="seg' + (go ? " go" : "") + '" r="' + r + '" cx="70" cy="70" fill="none" stroke="' + x.color + '" stroke-width="14" stroke-dasharray="' + Math.max(0.01, len - gap).toFixed(2) + " " + C.toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) + '" data-tip="' + R.esc(x.label + " · " + x.n + " of " + total + " (" + pct(x.n, total) + ")" + (go ? " · click to filter" : "")) + '"' + (go ? ' data-go="' + R.esc(go + "|" + x.label) + '"' : "") + "></circle>";
      off += len; return s;
    }).join("");
    return '<svg class="donut" viewBox="0 0 140 140" role="img" aria-label="' + R.esc(rows.map(function (x) { return x.label + " " + x.n; }).join(", ")) + '"><circle r="' + r + '" cx="70" cy="70" fill="none" class="track" stroke-width="14"></circle><g transform="rotate(-90 70 70)">' + segs + '</g><text x="70" y="69" class="dn-v" text-anchor="middle">' + total + '</text><text x="70" y="88" class="dn-l" text-anchor="middle">' + R.esc(center) + "</text></svg>";
  }
  function legend(rows, total, go) {
    return '<ul class="legend">' + rows.map(function (x) {
      return '<li class="' + (go ? "go" : "") + '"' + goAttr(go, x.label) + ' data-tip="' + R.esc(x.label + " · " + x.n + " of " + total + (go ? " · click to filter Live Sites" : "")) + '"><i style="background:' + x.color + '"></i><span class="lg-l">' + R.esc(x.label) + '</span><b class="tnum">' + x.n + '</b><em class="tnum">' + pct(x.n, total) + "</em></li>";
    }).join("") + "</ul>";
  }
  function bars(rows, total, frac, go) {
    return '<ul class="bars">' + rows.map(function (x) {
      var w = total ? Math.max(x.n ? 3 : 0, (x.n / total) * 100) : 0;
      return '<li class="' + (go ? "go" : "") + '"' + goAttr(go, x.label) + ' data-tip="' + R.esc(x.label + " · " + x.n + " of " + total + " (" + pct(x.n, total) + ")" + (go ? " · click to filter Live Sites" : "")) + '"><div class="bar-top"><span class="bar-l">' + (frac ? "" : '<i style="background:' + x.color + '"></i>') + R.esc(x.label) + '</span><span class="tnum bar-v">' + (frac ? "<b>" + x.n + "</b>/" + total : "<b>" + x.n + "</b> · " + pct(x.n, total)) + '</span></div><div class="bar-track"><span class="bar-fill" style="width:' + w.toFixed(1) + "%;background:" + x.color + '"></span></div></li>';
    }).join("") + "</ul>";
  }
  function wireGo(root) {
    $$("[data-go]", root).forEach(function (el) {
      var go = function () { var v = el.getAttribute("data-go").split("|"); state.liveF = { q: "", host: v[0] === "host" ? v[1] : "", dns: v[0] === "dns" ? v[1] : "" }; location.hash = "#/sites"; };
      el.addEventListener("click", go);
      el.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
    });
  }
  function nfmt(n) { return Number(n || 0).toLocaleString("en-US"); }
  function nshort(n) { n = Number(n || 0); return n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, "") + "M" : n >= 1e4 ? Math.round(n / 1e3) + "k" : n >= 1e3 ? (n / 1e3).toFixed(1).replace(/\.0$/, "") + "k" : String(n); }
  function sparkline(vals, days, w, h, color, label) {
    var max = Math.max.apply(null, vals.concat([1])), n = vals.length, step = n > 1 ? (w - 4) / (n - 1) : 0;
    var pts = vals.map(function (v, i) { return [2 + i * step, h - 3 - (v / max) * (h - 8)]; });
    var line = pts.map(function (p, i) { return (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1); }).join("");
    var area = line + "L" + pts[n - 1][0].toFixed(1) + " " + h + "L" + pts[0][0].toFixed(1) + " " + h + "Z";
    var dots = pts.map(function (p, i) { return '<circle class="sp-dot" cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="2.6" fill="' + color + '" data-tip="' + R.esc((days[i] || "") + " · " + nfmt(vals[i]) + " " + label) + '"></circle><rect class="sp-hit" x="' + (p[0] - step / 2).toFixed(1) + '" y="0" width="' + Math.max(step, 6).toFixed(1) + '" height="' + h + '" data-tip="' + R.esc(dayLabel(days[i]) + " · " + nfmt(vals[i]) + " " + label) + '"></rect>'; }).join("");
    return '<svg class="spark" viewBox="0 0 ' + w + " " + h + '" preserveAspectRatio="none" role="img" aria-label="' + R.esc(label + " per day: " + vals.join(", ")) + '"><path d="' + area + '" fill="' + color + '" opacity=".09"></path><path d="' + line + '" fill="none" stroke="' + color + '" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"></path>' + dots + "</svg>";
  }
  function dayLabel(d) { try { return new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }); } catch (e) { return d; } }
  function chartCard(title, sub, body, cls) { return '<section class="card chart' + (cls ? " " + cls : "") + '"><header class="ch-h"><h2>' + R.esc(title) + "</h2>" + (sub ? '<span class="ch-s">' + R.esc(sub) + "</span>" : "") + "</header>" + body + "</section>"; }
  function kpi(label, value, sub, tone) { return '<div class="kpi"><div class="kpi-l">' + (tone ? '<i class="tone tone-' + tone + '"></i>' : "") + R.esc(label) + '</div><div class="kpi-v tnum">' + value + '</div><div class="kpi-s">' + sub + "</div></div>"; }
  var CHECK = '<svg viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m2.5 6.2 2.3 2.3 4.7-5"/></svg>';
  var CROSS = '<svg viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 6h6"/></svg>';
  function ck(v, text) { return '<span class="ck ck-' + (v ? "y" : "n") + '"><span class="ck-i">' + (v ? CHECK : CROSS) + "</span>" + R.esc(text) + "</span>"; }

  function attentionItems(list, an) {
    var out = [];
    list.forEach(function (s) {
      var h = s.health || {}, issues = [];
      var z = an && an.sites ? an.sites.find(function (x) { return x.site_id === s.id && x.state === "ok"; }) : null;
      if (z && z.totals.s5xx >= 50 && z.totals.s5xx / Math.max(1, z.totals.requests) >= 0.02) issues.push({ tone: "bad", text: nfmt(z.totals.s5xx) + " 5xx errors in 7 days (" + pct(z.totals.s5xx, z.totals.requests) + " of requests)" });
      if (!migrated(s)) issues.push({ tone: "warn", text: "Still on " + hostOf(s) + " · DNS " + dnsOf(s) });
      if (!okCode(h.domain_status)) issues.push({ tone: "bad", text: "Live domain " + code(h.domain_status) });
      if (!okCode(h.preview_status)) issues.push({ tone: "bad", text: "Preview " + code(h.preview_status) });
      if (!h.api_ok) issues.push({ tone: "bad", text: "Backend " + code(h.api_status) });
      if (!s.admin_login_url) issues.push({ tone: "muted", text: "No /admin/ built" });
      if (issues.length) out.push({ site: s, issues: issues, rank: issues.some(function (i) { return i.tone === "bad"; }) ? 0 : !migrated(s) ? 1 : 2 });
    });
    return out.sort(function (a, b) { return a.rank - b.rank || a.site.name.localeCompare(b.site.name); });
  }
  function attentionCard(list, an) {
    var items = attentionItems(list, an), h = function (s) { return s.health || {}; };
    var d = list.filter(function (s) { return okCode(h(s).domain_status); }).length, p = list.filter(function (s) { return okCode(h(s).preview_status); }).length, a = list.filter(function (s) { return !!h(s).api_ok; }).length, t = list.length;
    var body = items.length ? '<ul class="attn">' + items.map(function (it) {
      var s = it.site;
      var acts = '<a class="ibtn" href="#/sites/' + R.esc(s.id) + '" data-tip="Open backend details" aria-label="Open ' + R.esc(s.name) + ' backend">' + I_DETAILS + "</a>" +
        (!migrated(s) ? '<a class="ibtn" href="https://dnschecker.org/#NS/' + R.esc(s.domain) + '" target="_blank" rel="noopener" data-tip="Check nameserver propagation" aria-label="Check DNS for ' + R.esc(s.domain) + '">' + I_DNS + "</a>" : "") +
        (s.cf_dash_url ? '<a class="ibtn" href="' + R.esc(s.cf_dash_url) + '" target="_blank" rel="noopener" data-tip="Open Cloudflare zone" aria-label="Open Cloudflare zone for ' + R.esc(s.domain) + '">' + I_CF + "</a>" : "");
      return '<li><div class="cell-site">' + fav(s.name, s.brand_color, s.domain) + '<div class="cs-t"><span class="dev-name">' + R.esc(s.name) + '</span><span class="attn-i">' + it.issues.map(function (i) { return '<span class="ai ai-' + i.tone + '">' + R.esc(i.text) + "</span>"; }).join("") + '</span></div></div><div class="row-acts">' + acts + "</div></li>";
    }).join("") + "</ul>" : '<div class="allclear"><span class="ck-i ck-y-i">' + CHECK + "</span>Nothing needs attention. Every site is on Cloudflare, healthy and has its own admin.</div>";
    return '<section class="card chart attention"><header class="ch-h"><h2>Needs attention</h2><span class="ch-s">' + (items.length ? items.length + (items.length === 1 ? " site" : " sites") + " with open items" : "All clear") + '</span></header>' + body +
      '<footer class="attn-f tnum"><span data-tip="Live domains returning 2xx/3xx">' + ck(d === t, "Domains " + d + "/" + t) + '</span><span data-tip="Cloudflare Pages previews returning 2xx/3xx">' + ck(p === t, "Previews " + p + "/" + t) + '</span><span data-tip="Site backends reporting healthy">' + ck(a === t, "Backends " + a + "/" + t) + "</span></footer></section>";
  }

  function overview(view) {
    var list = state.actor.isOwner ? state.sites.slice() : state.sites.filter(function (s) { return s.id === state.active; });
    var total = list.length;
    var onCf = list.filter(migrated).length;
    var rest = list.filter(function (s) { return !migrated(s); });
    var hosts = tally(list, hostOf), dns = tally(list, dnsOf);
    var restHosts = tally(rest, hostOf).map(function (r) { return r.label + " " + r.n; }).join(" · ");
    state.refresh = function () { state.analytics = null; return liveRefresh(); };
    setSub(total + (total === 1 ? " live site" : " live sites"));
    setMeta(checkedAt(list));
    if (!total) { view.innerHTML = '<section class="card">' + emptyRow("No live sites yet.") + "</section>"; return; }
    var go = state.actor.isOwner;
    var html = '<div class="kpis">' +
      kpi("Live sites", total, "Client sites on CapraFlo") +
      kpi("On Cloudflare Pages", onCf, pct(onCf, total) + " migrated", "ok") +
      kpi("Other hosts", rest.length, rest.length ? R.esc(restHosts) : "Nothing left to move", rest.length ? "warn" : "ok") +
      kpi("Requests · 7 days", '<span id="kReq">–</span>', '<span id="kReqS">Cloudflare zones, loading…</span>', "blue") +
      "</div>";
    html += '<div class="charts">' +
      chartCard("Web host", "Where each domain is served" + (go ? " · click to filter" : ""), '<div class="donut-wrap">' + donut(hosts, total, total === 1 ? "site" : "sites", go ? "host" : "") + legend(hosts, total, go ? "host" : "") + "</div>") +
      chartCard("DNS provider", "Authoritative nameservers" + (go ? " · click to filter" : ""), bars(dns, total, false, go ? "dns" : "")) +
      attentionCard(list) + "</div>";
    if (activeSiteId() === "onecalltoday") html += '<div id="octProStats"><section class="card" style="margin-top:16px"><p class="muted">Loading One Call Today Pro Performance…</p></section></div>';
    html += '<section class="card chart traffic" id="traffic"><header class="ch-h"><div><h2>Cloudflare traffic &amp; errors</h2><span class="ch-s">Last 7 days (UTC) · requests, 4xx and 5xx per zone</span></div><span class="ch-s" id="trMeta"></span></header><div id="trBody"><div class="tr-skel"><span></span><span></span><span></span><span></span></div></div></section>';
    view.innerHTML = html;
    wireGo(view);
    if (activeSiteId() === "onecalltoday") {
      api("/api/admin/pro-stats").then(function (ps) {
        var box = $("#octProStats", view);
        if (box) box.innerHTML = renderProStatsCard(ps);
      }).catch(function () {});
    }
    loadAnalytics().then(function (d) { drawTraffic(d); var c = view.querySelector(".attention"); if (c) { c.outerHTML = attentionCard(list, d); } }).catch(function (e) {
      var b = $("#trBody"); if (b) b.innerHTML = '<p class="muted tr-err">' + R.esc(e.message || "Could not load Cloudflare analytics.") + "</p>";
      var k = $("#kReq"), ks = $("#kReqS"); if (k) k.textContent = "–"; if (ks) ks.textContent = "Analytics unavailable";
    });
  }
  function loadAnalytics() {
    if (state.analytics) return Promise.resolve(state.analytics);
    if (DEMO) return Promise.reject(new Error("Cloudflare analytics load from the admin API once you are signed in."));
    return api("/api/admin/analytics").then(function (d) { state.analytics = d; return d; });
  }
  function drawTraffic(d) {
    var b = $("#trBody"); if (!b) return;
    var ok = d.sites.filter(function (s) { return s.state === "ok"; });
    var f = d.fleet || { totals: { requests: 0, s4xx: 0, s5xx: 0 }, days: [] };
    var k = $("#kReq"), ks = $("#kReqS");
    if (k) k.textContent = nshort(f.totals.requests);
    if (ks) ks.textContent = "Across " + ok.length + " Cloudflare zone" + (ok.length === 1 ? "" : "s");
    var m = $("#trMeta"); if (m) m.textContent = d.error ? d.error : "Cloudflare GraphQL Analytics";
    var days = d.days || [];
    var fleet = '<div class="tr-fleet"><div class="tr-l">Fleet total</div><div class="tr-v tnum">' + nfmt(f.totals.requests) + '</div><div class="tr-s">requests across ' + ok.length + " zones</div>" + sparkline(f.days.map(function (x) { return x.requests; }), days, 240, 56, "#2563eb", "requests") +
      '<div class="tr-err-row tnum"><span data-tip="Client errors (mostly 404s and blocked bots)"><i class="e4"></i>4xx <b>' + nfmt(f.totals.s4xx) + '</b></span><span data-tip="Server and origin errors"><i class="e5"></i>5xx <b class="' + (f.totals.s5xx ? "bad-t" : "") + '">' + nfmt(f.totals.s5xx) + "</b></span></div></div>";
    var order = d.sites.slice().sort(function (a, c) { return (c.state === "ok") - (a.state === "ok") || ((c.totals && c.totals.requests) || 0) - ((a.totals && a.totals.requests) || 0) || a.name.localeCompare(c.name); });
    var tiles = order.map(function (s) {
      var site = state.sites.find(function (x) { return x.id === s.site_id; }) || { name: s.name, domain: s.domain };
      var head = '<div class="tt-h">' + fav(s.name, site.brand_color, s.domain, true) + '<span class="tt-n">' + R.esc(s.name) + "</span></div>";
      if (s.state !== "ok") return '<div class="tt tt-off">' + head + '<div class="tt-off-b"><span class="tt-off-t">' + (s.state === "unavailable" ? "No analytics data" : "Not on Cloudflare") + '</span><span class="tt-off-s">' + R.esc(s.state === "unavailable" ? "Cloudflare returned nothing for this zone" : (s.web_host || "Other host") + " · DNS " + (s.dns_host || "unknown")) + "</span></div></div>";
      var t = s.totals;
      return '<div class="tt">' + head + '<div class="tt-v tnum">' + nfmt(t.requests) + '<span>req</span></div>' + sparkline(s.days.map(function (x) { return x.requests; }), days, 160, 34, "#2563eb", "requests") + '<div class="tt-e tnum"><span data-tip="4xx client errors, 7 days"><i class="e4"></i>' + nfmt(t.s4xx) + '</span><span data-tip="5xx server errors, 7 days"><i class="e5"></i><b class="' + (t.s5xx ? "bad-t" : "") + '">' + nfmt(t.s5xx) + "</b></span></div></div>";
    }).join("");
    b.innerHTML = '<div class="tr-grid">' + fleet + '<div class="tr-tiles">' + tiles + "</div></div>";
  }
  function leads(view) {
    var rows = scoped(state.leads);
    var q = "";
    view.innerHTML = '<div class="card"><div class="filters"><input id="lq" type="search" placeholder="Search leads" aria-label="Search leads"><select id="ls" aria-label="Status"><option value="">All but spam</option><option>new</option><option>open</option><option>replied</option><option>converted</option><option>closed</option><option>spam</option></select></div><div id="ll"></div></div>';
    function draw() {
      var status = $("#ls").value;
      var list = rows.filter(function (r) {
        return (status ? r.status === status : r.status !== "spam") && (!q || (r.name + r.email + r.message + r.topic).toLowerCase().indexOf(q) >= 0);
      });
      $("#ll").innerHTML = list.length ? '<table class="t"><thead><tr><th>From</th><th>Site</th><th>Status</th><th>When</th></tr></thead><tbody>' + list.map(function (r) {
        return '<tr class="click" data-href="#/leads/' + R.esc(r.id) + '"><td data-label="From"><b>' + R.esc(r.name || "") + "</b><br>" + R.esc(r.email) + "</td><td data-label=\"Site\">" + R.esc(siteName(r.site_id)) + "</td><td data-label=\"Status\">" + R.badge(r.status) + (r.archived ? " " + R.badge("archived") : "") + "</td><td data-label=\"When\">" + R.esc(dt(r.created_at)) + "</td></tr>";
      }).join("") + "</tbody></table>" : '<p class="muted">No leads yet.</p>';
      $$("[data-href]", view).forEach(function (tr) { tr.onclick = function () { location.hash = tr.getAttribute("data-href"); }; });
    }
    $("#lq").oninput = function () { q = $("#lq").value.toLowerCase(); draw(); };
    $("#ls").onchange = draw;
    draw();
  }

  function leadDetail(id) {
    var lead = state.leads.find(function (l) { return l.id === id; });
    var view = $("#view");
    if (!lead || (activeSiteId() && lead.site_id !== activeSiteId())) { view.innerHTML = '<p class="muted">That lead is not on this site.</p>'; return; }
    $("#pageTitle").textContent = "Lead";

    var showApprove = state.admin && state.admin.isOwner && (lead.site_id === "onecalltoday" || lead.package_name || lead.form_type === "website-package" || lead.form_type === "pro-inquiry");
    var approveHtml = "";
    if (showApprove) {
      if (lead.conversion) {
        var cv = lead.conversion;
        approveHtml = '<div class="card"><h2>Approved into CapraFlo</h2>' +
          '<p>' + R.badge("converted") + ' Converted ' + R.esc(dt(cv.converted_at)) + (cv.converted_by ? " by " + R.esc(cv.converted_by) : "") + '</p>' +
          '<div class="row">' +
            '<a class="btn primary" href="#/projects">Open Projects</a>' +
            '<a class="btn" href="#/billing">Open Billing' + (cv.invoice_number ? " (" + R.esc(cv.invoice_number) + ")" : "") + '</a>' +
            (cv.invoice_url ? '<a class="btn" href="' + R.esc(cv.invoice_url) + '" target="_blank" rel="noopener">Preview Draft Invoice</a>' : '') +
          '</div>' +
          (cv.plan_id ? '<p class="muted" style="margin-top:8px">Draft monthly billing plan created — review &amp; activate in Billing &rarr; Plans.</p>' : '<p class="muted" style="margin-top:8px">Invoice is saved as a draft (not sent yet). Review and send from Billing.</p>') +
        '</div>';
      } else {
        var defPkg = lead.package_name || (lead.topic && lead.topic.indexOf("Package") >= 0 ? lead.topic : "Growth Website");
        var defPrice = lead.package_price || (/starter.*intro/i.test(defPkg) ? "997" : /starter/i.test(defPkg) ? "1497" : /full\s*seo/i.test(defPkg) ? "4997" : /featured\+/i.test(defPkg) ? "49" : /featured/i.test(defPkg) ? "29" : /growth/i.test(defPkg) ? "2997" : "");
        var defBilling = lead.package_billing || (/featured|monthly|\/mo/i.test(defPkg) ? "monthly" : "one-time");
        approveHtml = '<div class="card"><h2>Approve &rarr; Client + Project + Draft Invoice</h2>' +
          '<p class="muted">1-click creates or links the Client, opens an In Progress Project, and drafts a hosted CapraFlo invoice (not auto-sent).</p>' +
          '<div class="grid g2">' +
            '<label>Business name<input id="apBiz" value="' + R.esc(lead.business || lead.name || "") + '"></label>' +
            '<label>Billing email<input id="apEmail" type="email" value="' + R.esc((lead.email && lead.email.indexOf("@") > 0) ? lead.email : "") + '"></label>' +
            '<label>Package<input id="apPkg" value="' + R.esc(defPkg) + '"></label>' +
            '<label>Amount ($ USD)<input id="apAmt" type="number" min="0" step="1" value="' + R.esc(defPrice) + '"></label>' +
            '<label>Billing type<select id="apBill"><option value="one-time"' + (defBilling !== "monthly" ? " selected" : "") + '>One-time build</option><option value="monthly"' + (defBilling === "monthly" ? " selected" : "") + '>Monthly recurring</option></select></label>' +
            '<label>Current website / domain<input id="apWeb" placeholder="https://example.com" value="' + R.esc(lead.current_website || "") + '"></label>' +
          '</div>' +
          '<div class="row" style="margin-top:10px"><button class="btn primary" id="approvePkg" type="button">Approve &rarr; Client + Project + Invoice</button></div>' +
        '</div>';
      }
    }
    var matchBanner = lead.suggested_match ? '<div class="card" style="border-left:4px solid #0B7285"><strong>Suggested First Match:</strong> ' + R.esc(lead.suggested_match) + '</div>' : '';

    view.innerHTML = '<p><a href="#/leads">Back to leads</a></p>' + matchBanner + approveHtml + '<div class="card"><h2>' + R.esc(lead.topic || "General") + "</h2><p>" + R.esc(lead.name || "") + " · <a href=\"mailto:" + R.esc(lead.email) + "\">" + R.esc(lead.email) + "</a></p><p>" + R.badge(lead.status) + " · " + R.esc(siteName(lead.site_id)) + " · " + R.esc(dt(lead.created_at)) + "</p><div class=\"pre\">" + R.esc(lead.message) + "</div>" +
      '<label>Status<select id="st">' + ["new", "open", "replied", "converted", "closed", "spam"].map(function (s) { return '<option' + (s === lead.status ? " selected" : "") + ">" + s + "</option>"; }).join("") + "</select></label>" +
      '<label>Internal notes<textarea id="notes">' + R.esc(lead.notes || "") + "</textarea></label>" +
      '<div class="row"><button class="btn primary" id="saveLead" type="button">Save</button><button class="btn" id="arc" type="button">' + (lead.archived ? "Unarchive" : "Archive") + "</button></div></div>" +
      '<div class="card"><h2>Reply</h2><p class="muted">Replies are logged and the lead is marked replied.</p><label>Message<textarea id="reply"></textarea></label><button class="btn primary" id="sendReply" type="button">Send reply</button>' +
      (lead.replied_at ? '<p class="muted">Last reply ' + R.esc(dt(lead.replied_at)) + " by " + R.esc(lead.replied_by || "") + " · " + (lead.reply_count || 0) + " sent</p>" : "") + "</div>";
    $("#saveLead").onclick = function () { act({ action: "leads.update", site_id: lead.site_id, id: lead.id, status: $("#st").value, notes: $("#notes").value }); };
    $("#arc").onclick = function () { act({ action: "leads.archive", site_id: lead.site_id, id: lead.id, archived: !lead.archived }); };
    $("#sendReply").onclick = function () { act({ action: "leads.reply", site_id: lead.site_id, id: lead.id, reply: $("#reply").value }); };
    var apBtn = $("#approvePkg");
    if (apBtn) apBtn.onclick = function () {
      apBtn.disabled = true;
      apBtn.textContent = "Creating...";
      act({
        action: "leads.approve_package",
        site_id: lead.site_id,
        id: lead.id,
        business: $("#apBiz").value,
        contact_name: lead.name || "",
        email: $("#apEmail").value,
        phone: lead.phone || "",
        package_name: $("#apPkg").value,
        amount_dollars: $("#apAmt").value,
        billing_type: $("#apBill").value,
        current_website: $("#apWeb").value
      });
    };
  }

  function subscribers(view) {
    var rows = scoped(state.subscribers);
    view.innerHTML = rows.length ? '<div class="card"><table class="t"><thead><tr><th>Email</th><th>Site</th><th>Status</th><th>Source</th><th></th></tr></thead><tbody>' + rows.map(function (r) {
      return "<tr><td data-label=\"Email\">" + R.esc(r.email) + "</td><td data-label=\"Site\">" + R.esc(siteName(r.site_id)) + "</td><td data-label=\"Status\">" + R.badge(r.status) + "</td><td data-label=\"Source\">" + R.esc(r.source || "") + "</td><td data-label=\"\">" + (r.status !== "unsubscribed" ? '<button class="btn sm" data-unsub="' + R.esc(r.id) + '" data-site="' + R.esc(r.site_id) + '" type="button">Unsubscribe</button>' : "") + "</td></tr>";
    }).join("") + "</tbody></table></div>" : '<p class="muted">No subscribers yet.</p>';
    $$("[data-unsub]").forEach(function (b) { b.onclick = function () { act({ action: "subscribers.update", site_id: b.getAttribute("data-site"), id: b.getAttribute("data-unsub"), status: "unsubscribed" }); }; });
  }

  function templates(view) {
    var rows = scoped(state.templates);
    view.innerHTML = rows.length ? '<div class="card"><table class="t"><thead><tr><th>Template</th><th>Site</th><th>Subject</th><th>On</th></tr></thead><tbody>' + rows.map(function (t) {
      return '<tr class="click" data-href="#/templates/' + encodeURIComponent(t.site_id + ":" + t.slug) + '"><td data-label="Template"><b>' + R.esc(t.name) + "</b><br><span class=\"muted\">" + R.esc(t.slug) + "</span></td><td data-label=\"Site\">" + R.esc(siteName(t.site_id)) + "</td><td data-label=\"Subject\">" + R.esc(t.subject) + "</td><td data-label=\"On\">" + (t.enabled ? "Yes" : "No") + "</td></tr>";
    }).join("") + "</tbody></table></div>" : '<p class="muted">No templates.</p>';
    $$("[data-href]", view).forEach(function (tr) { tr.onclick = function () { location.hash = tr.getAttribute("data-href"); }; });
  }

  function templateEditor(key) {
    var bits = key.split(":");
    var t = state.templates.find(function (row) { return row.site_id === bits[0] && row.slug === bits[1]; });
    var view = $("#view");
    if (!t) { view.innerHTML = '<p class="muted">Template not found.</p>'; return; }
    var layout = (state.settings.find(function (s) { return s.site_id === t.site_id && s.key === "email_layout_html"; }) || {}).value || "{{content}}";
    var site = state.sites.find(function (s) { return s.id === t.site_id; }) || { name: t.site_id, domain: "", brand_color: "#1F6B4A", notify_email: "" };
    $("#pageTitle").textContent = t.name;
    view.innerHTML = '<p><a href="#/templates">Back to templates</a></p><div class="split"><div class="card"><label>Subject<input id="sub" value="' + R.esc(t.subject) + '"></label><label>Preheader<input id="pre" value="' + R.esc(t.preheader || "") + '"></label><label>Body HTML<textarea id="body">' + R.esc(t.html_body) + '</textarea></label><label class="row"><input id="on" type="checkbox"' + (t.enabled ? " checked" : "") + ' style="width:auto"> Enabled</label><p class="muted">Variables: ' + R.esc((t.variables || []).join(", ")) + '</p><button class="btn primary" id="saveT" type="button">Save</button></div><div class="card"><h2>Preview</h2><iframe class="preview" id="pv" sandbox="" title="Email preview"></iframe></div></div>';
    function draw() {
      var vars = { site_name: site.name, site_name_upper: String(site.name).toUpperCase(), brand_color: site.brand_color, storefront_url: "https://" + site.domain, storefront_host: site.domain, support_email: site.notify_email, admin_url: S.hubAdminUrl(site.id), contact_name: "Jordan Sample", contact_email: "jordan@example.com", contact_topic: "General", contact_message: "Sample message.", signin_url: S.hubAdminUrl(site.id), req_name: "Jordan Sample", req_email: "jordan@example.com", requested_role: "staff" };
      var rendered = R.renderEmail({ subject: $("#sub").value, preheader: $("#pre").value, html_body: $("#body").value }, layout, vars);
      $("#pv").srcdoc = rendered.html;
    }
    ["sub", "pre", "body"].forEach(function (id) { $("#" + id).addEventListener("input", draw); });
    $("#saveT").onclick = function () { act({ action: "templates.update", site_id: t.site_id, slug: t.slug, subject: $("#sub").value, preheader: $("#pre").value, html_body: $("#body").value, enabled: $("#on").checked }); };
    draw();
  }

  function emailLog(view) {
    var rows = scoped(state.log);
    view.innerHTML = rows.length ? '<div class="card"><table class="t"><thead><tr><th>When</th><th>To</th><th>Template</th><th>Status</th></tr></thead><tbody>' + rows.map(function (e) {
      return "<tr><td data-label=\"When\">" + R.esc(dt(e.created_at)) + "</td><td data-label=\"To\">" + R.esc(e.recipient) + "</td><td data-label=\"Template\">" + R.esc(e.template_slug || "") + "<br><span class=\"muted\">" + R.esc(e.subject || "") + "</span></td><td data-label=\"Status\">" + R.badge(e.status) + (e.error ? "<br><span class=\"muted\">" + R.esc(e.error) + "</span>" : "") + "</td></tr>";
    }).join("") + "</tbody></table></div>" : '<p class="muted">Nothing sent yet.</p>';
  }

  function fieldHtml(f, grp) {
    var id = "f_" + grp + "_" + f.key, v = f.value == null ? "" : String(f.value);
    var help = f.help ? '<span class="help">' + R.esc(f.help) + "</span>" : "";
    var ctl;
    if (f.type === "select") ctl = '<select id="' + id + '" data-grp="' + grp + '" data-k="' + R.esc(f.key) + '" data-orig="' + R.esc(v) + '" data-danger="' + R.esc(f.danger || "") + '">' + (f.options || []).map(function (o) { return "<option" + (o === v ? " selected" : "") + ">" + R.esc(o) + "</option>"; }).join("") + "</select>";
    else if (f.type === "textarea") ctl = '<textarea id="' + id + '" data-grp="' + grp + '" data-k="' + R.esc(f.key) + '" data-orig="' + R.esc(v) + '">' + R.esc(v) + "</textarea>";
    else ctl = '<input id="' + id + '" data-grp="' + grp + '" data-k="' + R.esc(f.key) + '" data-orig="' + R.esc(v) + '" value="' + R.esc(v) + '" type="' + (f.type === "email" ? "email" : f.type === "url" ? "url" : "text") + '" autocomplete="off">';
    return "<label>" + R.esc(f.label) + (f.required ? " *" : "") + ctl + help + "</label>";
  }

  function collect(scopeEl, grp) {
    var out = {};
    $$('[data-grp="' + grp + '"]', scopeEl).forEach(function (el) { if (el.value !== el.getAttribute("data-orig")) out[el.getAttribute("data-k")] = el.value; });
    return out;
  }

  function postSettings(body, done) {
    api("/api/admin/settings", { method: "POST", body: body }).then(function (r) { state.settingsData = null; toast(r.changed && r.changed.length ? "Saved: " + r.changed.join(", ") : (r.applied ? "Applied to " + r.applied.length + " sites" : "Nothing changed")); if (done) done(r); }).catch(function (e) { toast(e.message || String(e)); });
  }

  function settings(view, focusId) {
    view.innerHTML = '<div class="card"><p class="muted">Loading settings…</p></div>';
    var load = state.settingsData ? Promise.resolve(state.settingsData) : api("/api/admin/settings").then(function (d) { state.settingsData = d; return d; });
    load.then(function (d) { drawSettings(view, d, focusId); }).catch(function (e) { view.innerHTML = '<div class="card"><p class="muted">' + R.esc(e.message || "Could not load settings.") + "</p></div>"; });
  }

  function drawSettings(view, d, focusId) {
    var html = "";
    if (d.global) {
      html += '<div class="card" id="gcard"><div class="sect"><h2>Global defaults</h2><span class="muted">Cloudflare account ' + R.esc(d.account_id) + '</span></div><div class="fieldgrid">' + d.global.fields.map(function (f) { return fieldHtml(f, "g"); }).join("") + '</div><div class="row"><button class="btn primary" id="saveG" type="button">Save global settings</button><button class="btn" id="applyG" type="button">Apply default sender to all sites</button></div>' +
        '<h3>Spam &amp; Turnstile</h3><p class="muted">' + R.esc(d.spam.note) + '</p><div class="pillrow">' + (d.turnstile || []).map(function (t) { return '<span class="badge ' + (t.turnstile ? "b-ok" : "b-pending") + '">' + R.esc(t.name) + ": Turnstile " + (t.turnstile ? "on" : t.turnstile === false ? "off" : "n/a") + "</span>"; }).join("") + '</div>' +
        '<h3>Cloudflare quick links</h3><div class="actions">' + d.links.map(function (l) { return '<a class="btn sm" target="_blank" rel="noopener" href="' + R.esc(l.url) + '">' + R.esc(l.label) + "</a>"; }).join("") + "</div></div>";
    }
    var ids = d.sites.map(function (s) { return s.id; });
    var sid = focusId && ids.indexOf(focusId) >= 0 ? focusId : (activeSiteId() && ids.indexOf(activeSiteId()) >= 0 ? activeSiteId() : ids[0]);
    var site = d.sites.find(function (s) { return s.id === sid; });
    html += '<div class="chips">' + d.sites.map(function (s) { return '<button class="chip' + (s.id === sid ? " on" : "") + '" data-pick="' + R.esc(s.id) + '" type="button">' + R.esc(s.name) + "</button>"; }).join("") + "</div>";
    if (site) {
      html += '<div class="card" id="scard"><div class="sect"><h2>' + R.esc(site.name) + ' settings</h2><a href="#/sites/' + R.esc(site.id) + '">Open backend</a></div>' + (site.info ? '<p class="muted">' + R.esc(site.info) + "</p>" : '<p class="muted">Saved straight to this site\'s Cloudflare D1 settings table. The site Worker reads it on every request, so changes apply immediately.</p>');
      site.groups.forEach(function (g) { html += "<h3>" + R.esc(g.title) + '</h3><div class="fieldgrid">' + g.fields.map(function (f) { return fieldHtml(f, "v"); }).join("") + "</div>"; });
      html += '<h3>Analytics &amp; tracking notes</h3><p class="muted">Kept in CapraFlo so you can see what should be installed. These do not change the site. The Live Sites backend shows what is actually detected.</p><div class="fieldgrid">' + site.notes.map(function (f) { return fieldHtml(f, "n"); }).join("") + "</div>";
      html += site.can_edit ? '<div class="row"><button class="btn primary" id="saveS" type="button">Save ' + R.esc(site.name) + "</button></div>" : '<p class="muted">Only owners and site admins can save.</p>';
      html += "</div>";
    }
    view.innerHTML = html;
    $$("[data-pick]", view).forEach(function (c) { c.onclick = function () { location.hash = "#/settings/" + c.getAttribute("data-pick"); }; });
    var sg = $("#saveG"); if (sg) sg.onclick = function () { postSettings({ scope: "global", values: collect($("#gcard"), "g") }, function () { settings(view, sid); }); };
    var ag = $("#applyG"); if (ag) ag.onclick = function () { if (confirm("Set the From address on every site to the default sender? Each site must already allow that sender domain.")) postSettings({ scope: "global", apply: "sender" }, function () { settings(view, sid); }); };
    var ss = $("#saveS"); if (ss) ss.onclick = function () {
      var el = $("#scard"), vals = collect(el, "v"), notes = collect(el, "n"), live = false;
      var risky = $$('[data-grp="v"]', el).filter(function (x) { return x.getAttribute("data-danger") && x.value === x.getAttribute("data-danger") && x.value !== x.getAttribute("data-orig"); });
      if (risky.length) { if (!confirm("Switch " + risky[0].getAttribute("data-k") + " to '" + risky[0].value + "'? Real recipients will start getting this site's mail.")) return; live = true; }
      if (!Object.keys(vals).length && !Object.keys(notes).length) { toast("Nothing changed"); return; }
      postSettings({ scope: "site", site_id: sid, values: vals, notes: notes, confirm_live: live }, function () { settings(view, sid); });
    };
  }

  function staffLocked() {
    if (!state.actor || state.actor.isOwner) return false;
    return state.actor.memberships.every(function (m) { return m.role === "staff"; });
  }

  function team(view) {
    if (staffLocked()) { view.innerHTML = '<p class="muted">Staff can read leads and subscribers. Team changes are limited to owners and site admins.</p>'; return; }
    var siteId = activeSiteId();
    var people = state.team.filter(function (a) { return state.actor.isOwner ? (!siteId || a.site_id === siteId || !a.site_id) : a.site_id === siteId; });
    var reqs = state.requests.filter(function (r) { return !siteId || r.site_id === siteId; });
    view.innerHTML = '<div class="card"><h2>People</h2>' + (people.length ? '<table class="t"><thead><tr><th>Email</th><th>Role</th><th>Site</th></tr></thead><tbody>' + people.map(function (a) {
      return "<tr><td data-label=\"Email\">" + R.esc(a.email) + "</td><td data-label=\"Role\">" + R.badge(a.role) + "</td><td data-label=\"Site\">" + R.esc(a.site_id ? siteName(a.site_id) : "All sites") + "</td></tr>";
    }).join("") + "</tbody></table>" : '<p class="muted">No one else is on this site yet.</p>') +
      (siteId ? '<h2>Add someone</h2><div class="row"><label class="grow">Email<input id="addEmail" type="email"></label><label>Role<select id="addRole"><option>staff</option><option>admin</option>' + (state.actor.isOwner ? "<option>owner</option>" : "") + '</select></label><button class="btn primary" id="addBtn" type="button">Add</button></div>' : '<p class="muted">Choose a site before adding a site admin or staff member. Owners cover every site.</p>') +
      "</div><div class=\"card\"><h2>Access requests</h2>" + (reqs.length ? reqs.map(function (r) {
        return '<div class="row"><b class="grow">' + R.esc(r.name) + " · " + R.esc(r.email) + "</b>" + R.badge(r.status) + "<span>" + R.esc(siteName(r.site_id)) + "</span>" + (r.status === "pending" ? '<button class="btn sm" data-ok="' + R.esc(r.id) + '" data-site="' + R.esc(r.site_id) + '" type="button">Approve as staff</button><button class="btn sm danger" data-no="' + R.esc(r.id) + '" data-site="' + R.esc(r.site_id) + '" type="button">Deny</button>' : "") + "</div>";
      }).join("") : '<p class="muted">No requests.</p>') + "</div>";
    var add = $("#addBtn");
    if (add) add.onclick = function () { act({ action: "team.add", site_id: siteId, email: $("#addEmail").value, role: $("#addRole").value }); };
    $$("[data-ok]").forEach(function (b) { b.onclick = function () { act({ action: "requests.approve", site_id: b.getAttribute("data-site"), id: b.getAttribute("data-ok"), role: "staff" }); }; });
    $$("[data-no]").forEach(function (b) { b.onclick = function () { act({ action: "requests.deny", site_id: b.getAttribute("data-site"), id: b.getAttribute("data-no") }); }; });
  }

  var SORTERS = {
    site: function (s) { return s.name.toLowerCase(); },
    status: function (s) { return { down: 0, degraded: 1, live: 2 }[s.status || "live"]; },
    host: function (s) { return hostOf(s).toLowerCase(); },
    dns: function (s) { return dnsOf(s).toLowerCase(); },
  };
  function sortTh(key, label, cur) {
    var on = cur.key === key, dir = on ? cur.dir : "";
    return '<th aria-sort="' + (on ? (dir === "asc" ? "ascending" : "descending") : "none") + '"><button type="button" class="sort' + (on ? " on" : "") + '" data-sort="' + key + '">' + label + '<svg viewBox="0 0 10 12" width="9" height="11" aria-hidden="true"><path class="up" d="M5 1.5 8.5 5h-7z"/><path class="dn" d="M5 10.5 1.5 7h7z"/></svg></button></th>';
  }
  function liveSites(view) {
    if (!state.actor.isOwner) return sites(view);
    var h = location.hash;
    view.innerHTML = '<div class="card"><p class="muted">Loading sites…</p></div>';
    proj().ready().then(function () { if (location.hash === h) sites(view); });
  }
  function sites(view) {
    var all = (state.actor.isOwner ? state.sites.filter(function (s) { return !proj().movedAway("site_id", s.id, "live"); }) : state.sites.filter(function (s) { return s.id === state.active; })).slice();
    var f = state.liveF || (state.liveF = { q: "", host: "", dns: "" });
    var srt = state.liveSort || (state.liveSort = { key: "site", dir: "asc" });
    var hosts = tally(all, hostOf), dns = tally(all, dnsOf);
    if (f.host && !hosts.some(function (r) { return r.label === f.host; })) f.host = "";
    if (f.dns && !dns.some(function (r) { return r.label === f.dns; })) f.dns = "";
    state.refresh = liveRefresh;
    setSub(all.length + (all.length === 1 ? " site" : " sites") + " · " + all.filter(migrated).length + " on Cloudflare Pages");
    setMeta(checkedAt(all));
    view.innerHTML = (state.actor.isOwner ? proj().extraCard("live", "site_id", state.sites.map(function (s) { return s.id; })) : "") + '<section class="panel"><div class="toolbar"><div class="tb-row">' + searchBox("sq", "Search sites or domains", f.q) + '<span class="tb-sp"></span><span class="tb-count tnum" id="sc"></span></div><div class="tb-row">' + chipRow("host", "Host", hosts, f.host, all.length) + chipRow("dns", "DNS", dns, f.dns, all.length) + '</div></div><div class="tbl" id="sl"></div></section>';
    function draw() {
      var needle = f.q.trim().toLowerCase();
      var rows = all.filter(function (s) {
        if (f.host && hostOf(s) !== f.host) return false;
        if (f.dns && dnsOf(s) !== f.dns) return false;
        return !needle || (s.name + " " + s.domain + " " + s.id + " " + hostOf(s) + " " + dnsOf(s)).toLowerCase().indexOf(needle) >= 0;
      });
      var by = SORTERS[srt.key] || SORTERS.site, mul = srt.dir === "desc" ? -1 : 1;
      rows.sort(function (a, b) { var x = by(a), y = by(b); return (x < y ? -1 : x > y ? 1 : 0) * mul || a.name.localeCompare(b.name); });
      $("#sc").textContent = rows.length === all.length ? all.length + " sites" : rows.length + " of " + all.length;
      $("#sl").innerHTML = rows.length ? '<table class="t live"><thead><tr>' + sortTh("site", "Site", srt) + sortTh("status", "Status", srt) + sortTh("host", "Host", srt) + sortTh("dns", "DNS", srt) + '<th>Live site</th><th>Admin</th><th class="r">Quick actions</th>' + (state.actor.isOwner ? '<th class="r mvc">Move</th>' : "") + '</tr></thead><tbody>' + rows.map(function (s) {
        var qa = (s.cf_dash_url ? '<a class="ibtn" href="' + R.esc(s.cf_dash_url) + '" target="_blank" rel="noopener" data-tip="Cloudflare zone dashboard' + (migrated(s) || dnsOf(s) === "Cloudflare DNS" ? "" : " (zone pending, nameservers not moved yet)") + '" aria-label="Open Cloudflare zone for ' + R.esc(s.domain) + '">' + I_CF + "</a>" : '<span class="ibtn off" data-tip="No Cloudflare zone for this domain">' + I_CF + "</span>") +
          (s.repo_url ? '<a class="ibtn" href="' + R.esc(s.repo_url) + '" target="_blank" rel="noopener" data-tip="GitHub repo · ' + R.esc(s.repo_url.replace("https://github.com/", "")) + '" aria-label="Open GitHub repo for ' + R.esc(s.name) + '">' + I_REPO + "</a>" : '<span class="ibtn off" data-tip="No Luckygoats33 repo mapped to this site">' + I_REPO + "</span>") +
          '<a class="ibtn" href="https://dnschecker.org/#A/' + R.esc(s.domain) + '" target="_blank" rel="noopener" data-tip="Live DNS check · ' + R.esc((s.hosting && s.hosting.a || []).join(", ") || s.domain) + '" aria-label="Live DNS check for ' + R.esc(s.domain) + '">' + I_DNS + "</a>" +
          '<a class="ibtn" href="#/sites/' + R.esc(s.id) + '" data-tip="Backend details" aria-label="Backend details for ' + R.esc(s.name) + '">' + I_DETAILS + "</a>";
        var u = s.usage, pulse = "";
        if (u) {
          if (u.sign_ins_30d > 0) {
            var ago = u.last_sign_in_at ? R.ago(u.last_sign_in_at) : "";
            pulse = '<span class="pulse pulse-on" data-tip="' + R.esc((u.unique_users_30d || 1) + " unique user(s) in 30d" + (u.last_sign_in_email ? " · Last: " + u.last_sign_in_email : "")) + '"><i></i>Active · ' + u.sign_ins_30d + (u.sign_ins_30d === 1 ? " login" : " logins") + " (30d)" + (ago ? " · Last " + R.esc(ago) : "") + "</span>";
          } else {
            pulse = '<span class="pulse pulse-off" data-tip="No admin logins recorded in the last 30 days"><i></i>Quiet · No logins (30d)</span>';
          }
        }
        return '<tr class="click" data-href="#/sites/' + R.esc(s.id) + '"><td data-label="Site"><div class="cell-site">' + fav(s.name, s.brand_color, s.domain) + '<div class="cs-t"><a class="dev-name" href="#/sites/' + R.esc(s.id) + '">' + R.esc(s.name) + '</a><span class="dev-sub mono">' + R.esc(s.domain) + "</span>" + pulse + "</div></div></td>" +
          '<td data-label="Status">' + siteStatus(s) + "</td>" +
          '<td data-label="Host">' + pill(hostOf(s)) + "</td>" +
          '<td data-label="DNS">' + pill(dnsOf(s)) + "</td>" +
          '<td data-label="Live site">' + ext(s.live_url, "Open site") + "</td>" +
          '<td data-label="Admin">' + (s.admin_login_url ? ext(s.admin_login_url, "Admin login") : '<span class="dash" data-tip="This site has no /admin/ of its own yet">—</span>') + "</td>" +
          '<td data-label="Quick actions" class="r"><div class="row-acts">' + qa + "</div></td>" + (state.actor.isOwner ? '<td data-label="Move" class="r mvc">' + proj().moveSelect("site:" + s.id, s.name, "live") + "</td>" : "") + "</tr>";
      }).join("") + "</tbody></table>" : emptyRow("No sites match these filters.");
      rowLinks(view);
      if (state.actor.isOwner) proj().wireMoves(view);
      $$("[data-sort]", view).forEach(function (b) { b.onclick = function () { var k = b.getAttribute("data-sort"); state.liveSort = { key: k, dir: srt.key === k && srt.dir === "asc" ? "desc" : "asc" }; srt = state.liveSort; draw(); }; });
    }
    $("#sq").oninput = function () { f.q = $("#sq").value; draw(); };
    $$("[data-f]", view).forEach(function (c) { c.onclick = function () { f[c.getAttribute("data-f")] = c.getAttribute("data-v"); sites(view); }; });
    draw();
  }

  function kvRows(rows) {
    return '<table class="kv"><tbody>' + rows.filter(function (r) { return r; }).map(function (r) { return "<tr><td>" + R.esc(r[0]) + "</td><td>" + (r[2] ? r[1] : R.esc(r[1] == null || r[1] === "" ? "—" : r[1])) + "</td></tr>"; }).join("") + "</tbody></table>";
  }
  function yn(v, yes, no) { return v == null ? '<span class="muted">Not exposed</span>' : v ? '<span class="ok-t">' + R.esc(yes || "Yes") + "</span>" : '<span class="bad-t">' + R.esc(no || "No") + "</span>"; }
  function adminBtn(url, big) {
    var c = "btn" + (big ? "" : " sm");
    if (url) return '<a class="' + c + '" target="_blank" rel="noopener" href="' + R.esc(url) + '" title="Opens this site\'s own backend: ' + R.esc(url) + '">Admin Login</a>';
    return '<span class="badge b-skipped" title="This site\'s own /admin/ has not been built yet (its repo is separate and was not touched).">Admin not built yet</span>';
  }
  function hostPills(h) {
    if (!h) return '<div class="pillrow"><span class="badge pill">Host: checking…</span></div>';
    return '<div class="pillrow hostrow" title="Live DNS-over-HTTPS lookup of ' + R.esc(h.domain) + " at " + R.esc(h.checked_at || "") + '">' + pill(h.web_host, "Host: " + h.web_host) + pill(h.dns_host, "DNS: " + h.dns_host) + "</div>";
  }
  function link(url, text) { return '<a href="' + R.esc(url) + '" target="_blank" rel="noopener">' + R.esc(text || url) + "</a>"; }

  function demoSiteDetail(s) {
    return {
      site: s,
      hosting: { pages_project: s.id, preview_url: "https://" + s.id + ".pages.dev/", live_domain: s.domain, live_url: "https://" + s.domain + "/", worker: { name: null, note: "Demo", healthy: true }, d1: { name: s.id, id: "demo" }, dns: { host: "Cloudflare DNS", ns: [] }, preview_status: 200, live_status: 200, live_server: "cloudflare", live_on_cloudflare: true },
      hosting_live: { domain: s.domain, web_host: "Cloudflare Pages", dns_host: "Cloudflare DNS", ns: [], a: [] },
      email: { service_binding: true, from: "noreply@" + s.domain, mode: "demo", mode_label: "routing", recipients: "leads@" + s.domain, spam_filter: null, lead_total: 0, spam_total: 0, recent_leads: [], recent_email: [] },
      analytics: { preview: { status: 200, scripts_scanned: 0, essential: [], other: [] }, live: { status: 200, scripts_scanned: 0, essential: [], other: [] }, notes: {} },
      commerce: { kind: "lead-gen", summary: "Demo site.", counts: {}, extra: null, forms: { preview: 0, live: 0, pages: [] }, integrations: [] },
      quick: { live_url: "https://" + s.domain + "/", preview_url: "https://" + s.id + ".pages.dev/", settings_hash: "#/settings/" + s.id, admin_login_url: null, own_admin: { exists: false }, cf: { pages: "#", d1: "#", email: "#" } },
      seo: { status: "fail", fail_count: 1, warn_count: 1, checked_at: new Date().toISOString(), mode: "full", note: "Read-only. This check does not change the client site.", findings: [
        { id: "preview_noindex", status: "fail", detail: "Preview https://" + s.id + ".pages.dev/ is indexable (no X-Robots-Tag noindex). *.pages.dev copies must send X-Robots-Tag: noindex." },
        { id: "canonicals", status: "warn", detail: "Demo warning: a relative canonical would be reported here." },
        { id: "live_indexable", status: "pass", detail: "Custom domain homepage is indexable." }
      ] }
    };
  }
  function siteDetail(view, id) {
    var s = state.sites.find(function (x) { return x.id === id; });
    if (!s) { view.innerHTML = '<p class="muted">That site is not on your account.</p>'; return; }
    $("#pageTitle").textContent = s.name;
    if (DEMO) { drawSiteDetail(view, demoSiteDetail(s)); return; }
    view.innerHTML = '<p><a href="#/sites">Back to Live Sites</a></p><div class="card"><p class="muted">Reading ' + R.esc(s.name) + " live from Cloudflare…</p></div>";
    api("/api/admin/site-detail?site_id=" + encodeURIComponent(id)).then(function (d) { drawSiteDetail(view, d); }).catch(function (e) { view.innerHTML = '<p><a href="#/sites">Back to Live Sites</a></p><div class="card"><p class="muted">' + R.esc(e.message || "Could not load this site.") + "</p></div>"; });
  }

  function trackRows(t) {
    return t.essential.map(function (e) { return e; });
  }


  function renderProStatsCard(ps) {
    var t = (ps && ps.totals) || { call_clicks_7d: 0, quote_clicks_7d: 0, profile_views_7d: 0, call_clicks_30d: 0, quote_clicks_30d: 0, profile_views_30d: 0, call_clicks: 0, quote_clicks: 0, profile_views: 0 };
    var pros = (ps && ps.pros) || [];
    var kpis = '<div class="kpis" style="margin-bottom:14px">' +
      kpi("Calls · 7d / 30d", t.call_clicks_7d + " / " + t.call_clicks_30d, t.call_clicks + " all-time Call Now clicks", "ok") +
      kpi("Quotes · 7d / 30d", t.quote_clicks_7d + " / " + t.quote_clicks_30d, t.quote_clicks + " all-time Request Quote clicks", "blue") +
      kpi("Profile views · 30d", t.profile_views_30d, t.profile_views + " all-time /pros/ views") +
      "</div>";
    var body = pros.length
      ? '<div class="table-wrap"><table class="tbl"><thead><tr><th>Pro</th><th>Calls (7d / 30d / All)</th><th>Quotes (7d / 30d / All)</th><th>Profile Views (30d / All)</th><th>Last Activity</th></tr></thead><tbody>' +
        pros.map(function (p) {
          return '<tr><td><strong>' + R.esc(p.pro_name) + '</strong> <span class="muted">(' + R.esc(p.pro_slug) + ')</span></td>' +
            '<td class="tnum">' + p.call_clicks_7d + ' / ' + p.call_clicks_30d + ' / <strong>' + p.call_clicks + '</strong></td>' +
            '<td class="tnum">' + p.quote_clicks_7d + ' / ' + p.quote_clicks_30d + ' / <strong>' + p.quote_clicks + '</strong></td>' +
            '<td class="tnum">' + p.profile_views_30d + ' / <strong>' + p.profile_views + '</strong></td>' +
            '<td class="muted tnum">' + (p.last_event_at ? R.esc(dt(p.last_event_at)) : "–") + '</td></tr>';
        }).join("") +
        '</tbody></table></div>'
      : emptyRow("No Call Now, Quote, or Profile View clicks recorded yet. Live clicks from onecalltoday.com appear here automatically.");
    return '<section class="card" style="margin-top:16px"><header class="ch-h"><div><h2>Pro Performance (Calls &amp; Quotes)</h2><span class="ch-s">Live per-pro Call Now clicks, Request Quote clicks, and /pros/ profile views on onecalltoday.com</span></div></header>' + kpis + body + '</section>';
  }

  function drawSiteDetail(view, d) {
    var s = d.site, hs = d.hosting, em = d.email, an = d.analytics, cm = d.commerce, q = d.quick, h = s.health || {};
    var own = q.own_admin && q.own_admin.exists;
    var out = '<p><a href="#/sites">Back to Live Sites</a></p><div class="card site-card"><div class="sect"><div><p class="eyebrow">Site backend</p><div class="name">' + R.esc(s.name) + '</div></div><div class="tagrow">' + R.badge(s.status) + "</div></div>" +
      hostPills(d.hosting_live) + '<div class="actions"><a class="btn primary" target="_blank" rel="noopener" href="' + R.esc(q.live_url) + '">Live Site</a>' + adminBtn(own ? q.own_admin.url : q.admin_login_url, true) + '<a class="btn" target="_blank" rel="noopener" href="' + R.esc(q.preview_url) + '">Preview</a><a class="btn" href="' + R.esc(q.settings_hash) + '">Settings</a></div>' +
      (own || q.admin_login_url ? "" : '<p class="muted">This site has no separate /admin/ yet. Its repo is separate, so nothing was added there. Leads and settings are still available in this backend.</p>') + "</div>";
    if (d.pro_stats) out += renderProStatsCard(d.pro_stats);
    out += '<div class="grid g2"><div class="card"><h2>Hosting &amp; infrastructure</h2>' + kvRows([
      ["Cloudflare Pages project", hs.pages_project],
      ["Preview", link(hs.preview_url) + ' <span class="muted">HTTP ' + R.esc(hs.preview_status) + "</span>", 1],
      ["Live domain", link(hs.live_url, hs.live_domain) + ' <span class="muted">HTTP ' + R.esc(hs.live_status) + (hs.live_server ? " · server " + R.esc(hs.live_server) : "") + "</span>", 1],
      hs.worker.name ? ["Worker", R.esc(hs.worker.name) + " " + (hs.worker.healthy ? '<span class="ok-t">/health OK</span>' : '<span class="bad-t">/health ' + R.esc(hs.worker.health_status) + "</span>"), 1] : ["Runtime", R.esc(hs.worker.note) + (hs.worker.functions_probe != null ? " Functions probe: HTTP " + R.esc(hs.worker.functions_probe) + "." : ""), 1],
      ["D1 database", hs.d1.name + " (" + hs.d1.id + ")"],
      ["DNS host", (d.hosting_live ? d.hosting_live.dns_host : hs.dns.host) + ((d.hosting_live ? d.hosting_live.ns : hs.dns.ns).length ? " · " + (d.hosting_live ? d.hosting_live.ns : hs.dns.ns).slice(0, 2).join(", ") : "")],
      ["Live web host", d.hosting_live ? d.hosting_live.web_host + (d.hosting_live.a.length ? " · " + d.hosting_live.a.join(", ") : "") : "Unknown"],
      ["Cloudflare", yn(hs.live_on_cloudflare, "Live domain is served through Cloudflare", "Live domain is not on Cloudflare yet"), 1],
    ]) + "</div>";
    var sf = em.spam_filter;
    out += '<div class="card"><h2>Emails &amp; spam</h2>' + kvRows([
      ["Cloudflare Email Service", em.service_binding == null ? '<span class="warn-t">No EMAIL binding on this site yet. Notices are logged as pending provider.</span>' : yn(em.service_binding, "Bound", "Missing"), 1],
      ["From address", em.from],
      [em.mode_label === "email_mode" ? "Email mode" : em.mode_label === "route_mode" ? "Route mode" : "Routing", em.mode],
      ["Recipients", em.recipients],
      ["Spam filter", sf ? Object.keys(sf).map(function (k) { return (sf[k] ? "✓ " : "✗ ") + k.replace(/_/g, " "); }).join(" · ") : "Not exposed by this site"],
      ["Leads / spam held", (em.lead_total != null ? em.lead_total : 0) + " leads · " + (em.spam_total || 0) + " spam"],
    ]) + "</div></div>";

    out += seoCard(s, d.seo);

    function trackCol(t, label) {
      return '<td data-label="' + label + '">' + (t.status >= 200 && t.status < 400 ? "" : '<span class="warn-t">Could not read page (HTTP ' + R.esc(t.status) + ")</span><br>") + t.essential.map(function (e) { return (e.detected ? '<span class="ok-t">✓ ' + R.esc(e.id || "installed") + '</span> <span class="muted">' + R.esc(e.where) + "</span>" : '<span class="muted">Not detected</span>'); }).join("<br>") + "</td>";
    }
    var names = an.preview.essential.map(function (e) { return e.name; });
    out += '<div class="card"><h2>Analytics &amp; tracking</h2><p class="muted">Detected by reading the real page HTML and its own scripts (' + an.preview.scripts_scanned + " on preview, " + an.live.scripts_scanned + ' on live). Nothing is guessed.</p><table class="t"><thead><tr><th>Tracker</th><th>Preview</th><th>Live domain</th></tr></thead><tbody>' + an.preview.essential.map(function (e, i) {
      var l = an.live.essential[i];
      function cell(x, label) { return '<td data-label="' + label + '">' + (x.detected ? '<span class="ok-t">✓ ' + R.esc(x.id || "installed") + '</span> <span class="muted">' + R.esc(x.where) + "</span>" : '<span class="muted">Not detected</span>') + "</td>"; }
      return '<tr><td data-label="Tracker"><b>' + R.esc(e.name) + "</b></td>" + cell(e, "Preview") + cell(l, "Live domain") + "</tr>";
    }).join("") + "</tbody></table>" + (an.preview.status >= 400 || an.live.status >= 400 ? '<p class="warn-t">Preview HTTP ' + R.esc(an.preview.status) + " · Live HTTP " + R.esc(an.live.status) + "</p>" : "") +
      ((an.preview.other.length || an.live.other.length) ? '<p><b>Also detected:</b> ' + an.preview.other.map(function (o) { return R.esc(o.name) + (o.id ? " (" + R.esc(o.id) + ")" : "") + " on preview"; }).concat(an.live.other.map(function (o) { return R.esc(o.name) + (o.id ? " (" + R.esc(o.id) + ")" : "") + " on live"; })).join(" · ") + "</p>" : "") +
      (Object.keys(an.notes).length ? '<h3>Your notes</h3>' + kvRows(Object.keys(an.notes).filter(function (k) { return an.notes[k]; }).map(function (k) { return [k.replace(/^tracking_/, "").replace(/_/g, " "), an.notes[k]]; })) : "") + "</div>";

    var c = cm.counts || {}, ctab = Object.keys(c).filter(function (k) { return k !== "by_status" && c[k] != null; }).map(function (k) { return [k.replace(/_/g, " "), c[k]]; });
    out += '<div class="card"><h2>' + (cm.kind === "commerce" ? "Shop &amp; commerce" : cm.kind === "shop" ? "Shop &amp; integrations" : "Lead capture &amp; integrations") + "</h2><p class=\"muted\">" + R.esc(cm.summary) + "</p>" + kvRows(ctab.concat([
      ["Forms found on the page", "Preview " + cm.forms.preview + " · Live " + cm.forms.live + " &lt;form&gt; tags", 1],
      ["Form / shop pages linked", cm.forms.pages.join(", ") || "None found"],
      cm.extra ? ["Store status", (cm.extra.orders_open ? "Orders open" : "Orders closed") + " · " + (cm.extra.storefront_url || ""), 0] : null,
      ["Integrations detected", cm.integrations.length ? cm.integrations.map(function (i) { return i.name + (i.id ? " (" + i.id + ")" : "") + " on " + i.on; }).join(", ") : "None detected (no Stripe, Shopify, Klaviyo or Mailchimp found)"],
    ])) + "</div>";

    out += '<div class="grid g2"><div class="card"><h2>Recent leads</h2>' + (em.recent_leads.length ? '<table class="t"><tbody>' + em.recent_leads.map(function (l) { return '<tr><td>' + R.esc(l.name || "(no name)") + "</td><td>" + R.badge(l.status) + "</td><td>" + R.esc(dt(l.created_at)) + "</td></tr>"; }).join("") + "</tbody></table>" : '<p class="muted">No leads yet.</p>') + '<p><a href="#/leads" data-jump="' + R.esc(s.id) + '">Open leads</a></p></div>' +
      '<div class="card"><h2>Recent email log</h2>' + (em.recent_email.length ? '<table class="t"><tbody>' + em.recent_email.map(function (e) { return "<tr><td>" + R.esc(e.recipient) + "<br><span class=\"muted\">" + R.esc(e.subject || e.template || "") + "</span></td><td>" + R.badge(e.status) + "</td><td>" + R.esc(dt(e.created_at)) + "</td></tr>"; }).join("") + "</tbody></table>" : '<p class="muted">Nothing sent yet.</p>') + "</div></div>";

    out += '<div class="card"><h2>Quick actions</h2><div class="actions"><a class="btn primary" target="_blank" rel="noopener" href="' + R.esc(q.live_url) + '">Live Domain</a>' + adminBtn(own ? q.own_admin.url : q.admin_login_url, true) + '<a class="btn" target="_blank" rel="noopener" href="' + R.esc(q.preview_url) + '">Live Preview</a><a class="btn" href="' + R.esc(q.settings_hash) + '">Jump to Settings</a>' +
      (q.cf.worker ? '<a class="btn" target="_blank" rel="noopener" href="' + R.esc(q.cf.worker) + '">Cloudflare Worker</a>' : "") + '<a class="btn" target="_blank" rel="noopener" href="' + R.esc(q.cf.pages) + '">Cloudflare Pages</a><a class="btn" target="_blank" rel="noopener" href="' + R.esc(q.cf.d1) + '">Cloudflare D1</a><a class="btn" target="_blank" rel="noopener" href="' + R.esc(q.cf.email) + '">Email Service</a></div></div>';
    view.innerHTML = out;
    $$("[data-jump]", view).forEach(function (a) { a.onclick = function () { if (state.actor.isOwner) state.active = a.getAttribute("data-jump"); }; });
    var runBtn = $("#seoRun", view);
    if (runBtn) runBtn.onclick = function () {
      runBtn.disabled = true;
      runBtn.textContent = "Checking…";
      var done = function (seo) { d.seo = seo; drawSiteDetail(view, d); };
      if (DEMO) { done(demoSiteDetail(s).seo); return; }
      api("/api/admin/seo-check", { method: "POST", body: { site_id: s.id } }).then(function (r) { done(r.result); toast(r.result && r.result.status === "pass" ? "SEO check passed" : "SEO check finished"); }).catch(function (e) { runBtn.disabled = false; runBtn.textContent = "Run SEO check"; toast(e.message || String(e)); });
    };
  }

  function seoCard(s, seo) {
    var html = '<div class="card" id="seoCard"><h2>SEO indexing checks</h2><p class="muted">Read-only. These checks report Search Console risks and never change the client site. *.pages.dev previews must send X-Robots-Tag: noindex; the custom domain must stay indexable.</p>';
    html += '<div class="actions"><button class="btn primary" type="button" id="seoRun">Run SEO check</button></div>';
    if (!seo) return html + '<p class="muted">No check has been stored yet. Run one now, or wait for the scheduled check.</p></div>';
    var tone = seo.status === "pass" ? "ok-t" : seo.status === "warn" ? "warn-t" : "bad-t";
    html += '<p><span class="' + tone + '">' + R.esc((seo.status || "unknown").toUpperCase()) + "</span> · " + (seo.fail_count || 0) + " fail · " + (seo.warn_count || 0) + " warn · " + R.esc(seo.mode || "") + (seo.checked_at ? " · " + R.esc(dt(seo.checked_at)) : "") + "</p>";
    html += '<table class="t"><thead><tr><th>Check</th><th>Result</th><th>Detail</th></tr></thead><tbody>' + (seo.findings || []).map(function (f) {
      var cls = f.status === "pass" ? "ok-t" : f.status === "fail" ? "bad-t" : f.status === "warn" ? "warn-t" : "muted";
      return "<tr><td>" + R.esc(String(f.id || "").replace(/_/g, " ")) + '</td><td class="' + cls + '">' + R.esc(f.status) + "</td><td>" + R.esc(f.detail || "") + "</td></tr>";
    }).join("") + "</tbody></table></div>";
    return html;
  }

  function loadDevSites(force) {
    if (DEMO) {
      state.devSites = [
        { repo: "cats-meow-rescue", name: "Cat's Meow Cat Rescue", repo_url: "https://github.com/Luckygoats33/cats-meow-rescue", live_url: "https://luckygoats33.github.io/cats-meow-rescue/", kind: "github-pages", private: false, pushed_at: new Date().toISOString(), http_status: 200, state: "active" },
        { repo: "callunc", name: "Call Unc Cards", repo_url: "https://github.com/Luckygoats33/callunc", live_url: "https://cards.callunc.com/", custom_domain: "cards.callunc.com", kind: "custom-domain", private: false, pushed_at: new Date().toISOString(), http_status: 200, state: "active" },
      ];
      return Promise.resolve();
    }
    if (state.devSites && !force) return Promise.resolve();
    return api("/api/admin/dev-sites").then(function (d) {
      state.devSites = d.dev_sites || [];
      state.devMsg = d.pending_checks ? "Checking " + d.pending_checks + " sites in the background. Hit Refresh in a moment." : "";
    });
  }

  function devSites(view) {
    view.innerHTML = '<div class="card"><p class="muted">Loading your GitHub sites…</p></div>';
    var h = location.hash;
    Promise.all([loadDevSites(false), proj().ready()]).then(function () { if (location.hash === h) drawDevSites(view); }).catch(function (e) { view.innerHTML = '<div class="card"><p class="muted">' + R.esc(e.message || "Could not load dev sites.") + "</p></div>"; });
  }

  function setDevState(view, d, action) {
    if (action === "delete" && !confirm("Remove " + d.name + " from Dev Sites? This only removes it from the admin portal and does NOT delete the GitHub repo.")) return;
    var done = function () { d.state = action === "archive" ? "archived" : action === "restore" ? "active" : "deleted"; if (action === "delete") state.devSites = state.devSites.filter(function (x) { return x.repo !== d.repo; }); toast(action === "archive" ? "Archived" : action === "restore" ? "Restored" : "Removed from Dev Sites"); drawDevSites(view); };
    if (DEMO) { done(); return; }
    api("/api/admin/dev-sites/state", { method: "POST", body: { repo: d.repo, action: action } }).then(done).catch(function (e) { toast(e.message || String(e)); });
  }

  var SV = function (p) { return '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + "</svg>"; };
  var I_REPO = SV('<path d="M6 12.5c-2.5.8-2.5-1.3-3.5-1.5"/><path d="M10 14v-2.2c0-.7.1-1.1-.4-1.5 1.7-.2 3.4-.8 3.4-3.6 0-.8-.3-1.5-.8-2 .1-.3.3-1.1-.1-2 0 0-.6-.2-2.1.8a7 7 0 0 0-3.8 0C4.7 2.5 4 2.7 4 2.7c-.4.9-.2 1.7-.1 2-.5.5-.8 1.2-.8 2 0 2.8 1.7 3.4 3.4 3.6-.4.4-.4.8-.4 1.5V14"/>');
  var I_ARCHIVE = SV('<rect x="2" y="3" width="12" height="3" rx="1"/><path d="M3 6v6.5a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V6"/><path d="M6.5 9h3"/>');
  var I_RESTORE = SV('<path d="M3 8a5 5 0 1 0 1.5-3.5"/><path d="M3 2.5V5h2.5"/>');
  var I_TRASH = SV('<path d="M2.5 4.5h11"/><path d="M6 4.5V3a.5.5 0 0 1 .5-.5h3a.5.5 0 0 1 .5.5v1.5"/><path d="M4 4.5l.6 8.1a1 1 0 0 0 1 .9h4.8a1 1 0 0 0 1-.9l.6-8.1"/></svg>'.replace("</svg>", ""));
  function drawDevSites(view) {
    var listed = (state.devSites || []).map(function (d) { return d.repo; });
    var all = (state.devSites || []).filter(function (d) { return !proj().movedAway("repo", d.repo, "dev"); });
    var urls = {}; all.forEach(function (d) { urls[d.repo] = d.live_url || ""; });
    var tab = state.devTab || "active";
    var f = state.devF || (state.devF = { q: "", kind: "", vis: "" });
    var active = all.filter(function (d) { return d.state !== "archived"; }), archived = all.filter(function (d) { return d.state === "archived"; });
    var list = tab === "archived" ? archived : active;
    var kinds = tally(list, function (d) { return d.kind; });
    if (f.kind && !kinds.some(function (r) { return r.label === f.kind; })) f.kind = "";
    var pub = list.filter(function (d) { return !d.private; }).length;
    var vis = [{ label: "public", n: pub }, { label: "private", n: list.length - pub }].filter(function (r) { return r.n; });
    state.refresh = function () { setMeta("Refreshing…"); return loadDevSites(true).then(function () { drawDevSites(view); }); };
    setSub(active.length + " active · " + active.filter(function (d) { return d.kind === "custom-domain"; }).length + " on custom domains");
    setMeta(state.devMsg || "GitHub · Luckygoats33");
    view.innerHTML = proj().extraCard("dev", "repo", listed) + '<section class="panel"><div class="toolbar"><div class="tb-row"><div class="segctl" role="tablist" aria-label="Dev site state"><button type="button" role="tab" data-tab="active" aria-selected="' + (tab === "active") + '" class="' + (tab === "active" ? "on" : "") + '">Active <span class="n">' + active.length + '</span></button><button type="button" role="tab" data-tab="archived" aria-selected="' + (tab === "archived") + '" class="' + (tab === "archived" ? "on" : "") + '">Archived <span class="n">' + archived.length + "</span></button></div>" +
      searchBox("dq", "Search name, repo or domain", f.q) + '<span class="tb-sp"></span><span class="tb-count tnum" id="dc"></span></div><div class="tb-row">' + chipRow("kind", "Type", kinds, f.kind, list.length, R.kindLabel) + chipRow("vis", "Visibility", vis, f.vis, list.length, function (v) { return v === "public" ? "Public" : "Private"; }) +
      '</div></div><div class="tbl" id="dl"></div></section>';
    function draw() {
      var rows = R.filterDevSites(list, f.q, f.kind, f.vis);
      $("#dc").textContent = rows.length === list.length ? list.length + " sites" : rows.length + " of " + list.length;
      $("#dl").innerHTML = rows.length ? '<table class="t"><thead><tr><th>Site</th><th>Type</th><th>Live preview</th><th class="r">Updated</th><th class="r"><span class="sr">Actions</span></th><th class="r mvc">Move</th></tr></thead><tbody>' + rows.map(function (d) {
        var title = d.live_url ? '<a class="dev-name" href="' + R.esc(d.live_url) + '" target="_blank" rel="noopener">' + R.esc(d.name) + "</a>" : '<span class="dev-name">' + R.esc(d.name) + "</span>";
        var acts = '<a class="ibtn" href="' + R.esc(d.repo_url) + '" target="_blank" rel="noopener" data-tip="Open GitHub repo" aria-label="Open GitHub repo for ' + R.esc(d.name) + '">' + I_REPO + "</a>" + (tab === "archived" ? '<button class="ibtn" data-act="restore" data-repo="' + R.esc(d.repo) + '" type="button" data-tip="Restore" aria-label="Restore ' + R.esc(d.name) + '">' + I_RESTORE + "</button>" : '<button class="ibtn" data-act="archive" data-repo="' + R.esc(d.repo) + '" type="button" data-tip="Archive" aria-label="Archive ' + R.esc(d.name) + '">' + I_ARCHIVE + "</button>") + '<button class="ibtn danger" data-act="delete" data-repo="' + R.esc(d.repo) + '" type="button" data-tip="Remove from Dev Sites (keeps the repo)" aria-label="Remove ' + R.esc(d.name) + ' from Dev Sites">' + I_TRASH + "</button>";
        return "<tr><td data-label=\"Site\"><div class=\"cell-site\">" + fav(d.name) + '<div class="cs-t">' + title + '<span class="dev-sub mono">' + R.esc(d.repo) + (d.private ? ' <span class="tag tag-n">Private</span>' : "") + "</span></div></div></td>" +
                    '<td data-label="Type">' + pill(d.kind, R.kindLabel(d.kind)) + "</td>" +
          '<td data-label="Live preview" class="cell-url">' + (d.live_url ? '<div class="url-st">' + httpDot(d.http_status) + ext(d.live_url, '<span class="trunc mono">' + R.esc(bareUrl(d.live_url)) + "</span>") + "</div>" : '<span class="muted">Repo only, no preview</span>') + "</td>" +
          '<td data-label="Updated" class="r tnum" data-tip="' + R.esc(dt(d.pushed_at)) + '">' + R.esc(R.ago(d.pushed_at)) + "</td>" +
          '<td data-label="Actions" class="r"><div class="row-acts">' + acts + '</div></td><td data-label="Move" class="r mvc">' + (tab === "archived" ? "" : proj().moveSelect("repo:" + d.repo, d.name, "dev")) + "</td></tr>";
      }).join("") + "</tbody></table>" : emptyRow(tab === "archived" ? "Nothing archived." : "No sites match these filters.");
      rowLinks(view);
      proj().wireMoves(view, urls);
      $$("[data-act]", view).forEach(function (b) { b.onclick = function () { var d = all.find(function (x) { return x.repo === b.getAttribute("data-repo"); }); if (d) setDevState(view, d, b.getAttribute("data-act")); }; });
    }
    $$("[data-tab]", view).forEach(function (c) { c.onclick = function () { state.devTab = c.getAttribute("data-tab"); drawDevSites(view); }; });
    $("#dq").oninput = function () { f.q = $("#dq").value; draw(); };
    $$("[data-f]", view).forEach(function (c) { c.onclick = function () { f[c.getAttribute("data-f")] = c.getAttribute("data-v"); drawDevSites(view); }; });
    draw();
  }

  function api(path, options) {
    var opts = options || {};
    var headers = { "content-type": "application/json" };
    if (state.token) headers.authorization = "Bearer " + state.token;
    return fetch(API + path, { method: opts.method || "GET", headers: headers, body: opts.body ? JSON.stringify(opts.body) : undefined }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) throw new Error(data.error || (data.errors && data.errors.join(" ")) || "Request failed");
        return data;
      });
    });
  }

  function act(body, silent) {
    var done = function () { if (!silent) { toast("Saved"); route(); } };
    if (DEMO) { applyDemo(body); done(); return; }
    api("/api/admin/action", { method: "POST", body: body }).then(function () { return reloadLive(); }).then(function () { if (!silent) toast("Saved"); route(); }).catch(function (e) { toast(e.message || String(e)); });
  }

  function applyDemo(body) {
    if (body.action === "leads.update" || body.action === "leads.archive") {
      state.leads.forEach(function (l) {
        if (l.id !== body.id || l.site_id !== body.site_id) return;
        if (body.status) l.status = body.status;
        if (body.notes != null) l.notes = body.notes;
        if (body.archived != null) l.archived = body.archived;
      });
    } else if (body.action === "leads.reply") {
      state.leads.forEach(function (l) {
        if (l.id !== body.id) return;
        l.status = "replied"; l.replied_at = new Date().toISOString(); l.replied_by = state.actor.email; l.reply_count = (l.reply_count || 0) + 1;
      });
      state.log.unshift({ site_id: body.site_id, recipient: "visitor@example.com", template_slug: "lead_reply", subject: "Re: your message", status: "pending_provider", created_at: new Date().toISOString() });
    } else if (body.action === "subscribers.update") {
      state.subscribers.forEach(function (s) { if (s.id === body.id && s.site_id === body.site_id) s.status = body.status; });
    } else if (body.action === "templates.update") {
      state.templates.forEach(function (t) {
        if (t.site_id === body.site_id && t.slug === body.slug) { t.subject = body.subject; t.preheader = body.preheader; t.html_body = body.html_body; t.enabled = body.enabled; }
      });
    } else if (body.action === "settings.set") {
      var hit = false;
      state.settings.forEach(function (s) { if (s.site_id === body.site_id && s.key === body.key) { s.value = body.value; hit = true; } });
      if (!hit) state.settings.push({ site_id: body.site_id, key: body.key, value: body.value });
    } else if (body.action === "team.add") {
      state.team.push({ id: "new-" + state.team.length, email: String(body.email || "").toLowerCase(), role: body.role, site_id: body.role === "owner" ? null : body.site_id });
    } else if (body.action === "requests.approve") {
      state.requests.forEach(function (r) { if (r.id === body.id) { r.status = "approved"; state.team.push({ id: "ap-" + r.id, email: r.email, role: body.role, site_id: r.site_id }); } });
    } else if (body.action === "requests.deny") {
      state.requests.forEach(function (r) { if (r.id === body.id) r.status = "denied"; });
    } else if (body.action === "sites.update") {
      state.sites.forEach(function (s) {
        if (s.id !== body.site_id) return;
        ["domain", "email_from", "notify_email", "name"].forEach(function (k) { if (body[k]) s[k] = body[k]; });
        s.admin_url = S.HUB_ADMIN_URL;
      });
    }
  }

  function seedDemo() {
    var defs = [
      ["goatarma", "Goat Arma", "goatarma.com", "#1F4D3A"],
      ["tru-north", "Tru-North Construction", "tru-northconstructionllc.com", "#1B3A4B"],
      ["brothers-gutters", "Brothers Gutters Oregon", "brothersguttersoregon.com", "#3D4F2F"],
      ["tad-oliphant", "Tad Oliphant Construction", "tadoliphantconstruction.com", "#6B3A2A"],
      ["reeds-painting", "Reeds Painting Inc", "reedspaintinginc.com", "#1E3A5F"],
      ["ballast-gym", "Ballast Gym", "ballast-gym.com", "#22262E"],
    ];
    state.sites = defs.map(function (d) {
      var demoU = d[0] === "goatarma" ? { sign_ins_30d: 12, unique_users_30d: 2, last_sign_in_at: new Date(Date.now() - 2 * 3600e3).toISOString(), last_sign_in_email: "admin@goatarma.example" } : d[0] === "ballast-gym" ? { sign_ins_30d: 4, unique_users_30d: 1, last_sign_in_at: new Date(Date.now() - 2 * 864e5).toISOString(), last_sign_in_email: "gym@example.com" } : { sign_ins_30d: 0, unique_users_30d: 0, last_sign_in_at: null, last_sign_in_email: null };
      return { id: d[0], name: d[1], domain: d[2], brand_color: d[3], is_active: true, admin_url: S.HUB_ADMIN_URL, email_from: "noreply@" + d[2], notify_email: "leads@" + d[2], notify_cc: [], allowed_origins: ["https://" + d[2], "https://www." + d[2], S.HUB_ORIGIN, S.HUB_ORIGIN_WWW], usage: demoU };
    });
    state.leads = [
      { id: "l1", site_id: "goatarma", name: "Alex Rivera", email: "alex@example.com", topic: "General", message: "Do you service the coast?", status: "new", archived: false, created_at: new Date().toISOString(), notes: "", reply_count: 0 },
      { id: "l2", site_id: "ballast-gym", name: "Sam Lee", email: "sam@example.com", topic: "Membership", message: "What are drop-in hours?", status: "new", archived: false, created_at: new Date(Date.now() - 86400000).toISOString(), notes: "", reply_count: 0 },
      { id: "l3", site_id: "goatarma", name: "Jordan Sample", email: "jordan@example.com", topic: "Quote", message: "Looking for a spring start.", status: "replied", archived: false, created_at: new Date(Date.now() - 172800000).toISOString(), notes: "Called back.", reply_count: 1, replied_by: "owner@example.com" },
    ];
    state.subscribers = [{ id: "s1", site_id: "goatarma", email: "list@example.com", status: "subscribed", source: "footer" }];
    state.templates = [];
    state.settings = [];
    state.sites.forEach(function (s) {
      state.settings.push({ site_id: s.id, key: "storefront_url", value: "https://" + s.domain });
      state.settings.push({ site_id: s.id, key: "email_layout_html", value: "<html><body><div style=\"padding:24px;background:{{brand_color}};color:#fff\">{{site_name}}</div><div style=\"padding:24px\">{{content}}</div></body></html>" });
      ["contact_notification", "contact_auto_reply", "subscriber_welcome", "admin_signin", "access_request"].forEach(function (slug) {
        state.templates.push({ site_id: s.id, slug: slug, name: slug.replace(/_/g, " "), subject: slug + " for {{site_name}}", preheader: "", html_body: "<p>Hello from {{site_name}}.</p>", enabled: true, variables: ["site_name"] });
      });
    });
    state.log = [{ site_id: "goatarma", recipient: "leads@goatarma.com", template_slug: "contact_notification", subject: "New message", status: "pending_provider", created_at: new Date().toISOString() }];
    state.team = [{ id: "o1", email: "owner@example.com", role: "owner", site_id: null }, { id: "a1", email: "admin@goatarma.com", role: "admin", site_id: "goatarma" }];
    state.requests = [{ id: "r1", site_id: "goatarma", name: "Casey Nguyen", email: "casey@example.com", status: "pending", requested_role: "staff" }];
    var clientSite = params.get("site") || "goatarma";
    if (demoFlag === "client" || demoFlag === "staff") {
      state.actor = { id: "demo-client", email: demoFlag === "staff" ? "staff@example.com" : "admin@" + clientSite + ".example", isOwner: false, memberships: [{ role: demoFlag === "staff" ? "staff" : "admin", site_id: clientSite }] };
      state.active = clientSite;
    } else {
      state.actor = { id: "demo-owner", email: "owner@example.com", isOwner: true, memberships: [{ role: "owner", site_id: null }] };
      state.active = params.get("site") || "all";
    }
  }

  function applySession(data) {
    state.actor = data.admin;
    state.sites = data.sites || [];
    state.leads = data.leads || [];
    state.subscribers = data.subscribers || [];
    state.templates = data.templates || [];
    state.log = data.email_log || [];
    state.settings = data.settings || [];
    state.team = data.team || [];
    state.requests = data.requests || [];
    if (!state.actor || !state.actor.memberships || !state.actor.memberships.length) throw new Error("This account is not on the team.");
    var model = S.switcherModel(state.actor, sitesWithUnread(), params.get("site"));
    state.active = model.activeId;
  }

  function reloadLive() {
    var site = state.actor && state.actor.isOwner && state.active && state.active !== "all" ? state.active : (params.get("site") || "");
    var query = site ? "?site_id=" + encodeURIComponent(site) : "";
    return api("/api/admin/bootstrap" + query).then(applySession);
  }

  function remember(token) {
    state.token = token;
    try { sessionStorage.setItem(SESSION_KEY, token); } catch (e) { /* private mode */ }
  }

  function bootLive() {
    $("#loginForm").onsubmit = function (e) {
      e.preventDefault();
      var site = params.get("site") || "";
      fetch(API + "/api/admin/signin-link", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: $("#loginEmail").value.trim(), site_id: site || undefined }),
      }).then(function (r) { return r.json(); }).then(function (b) { $("#loginMsg").textContent = b.message || b.error || "Check your email."; }).catch(function (err) { $("#loginMsg").textContent = err.message; });
    };
    $("#reqForm").onsubmit = function (e) {
      e.preventDefault();
      fetch(API + "/api/admin/request-access", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: $("#reqName").value, email: $("#reqEmail").value, site_id: $("#reqSite").value.trim(), requested_role: $("#reqRole").value, website: $("#reqWebsite").value }),
      }).then(function (r) { return r.json(); }).then(function (b) { $("#reqMsg").textContent = b.message || b.error || "Sent."; }).catch(function (err) { $("#reqMsg").textContent = err.message; });
    };
    var magic = params.get("token");
    if (magic) {
      api("/api/admin/verify-token", { method: "POST", body: { token: magic } }).then(function (data) {
        remember(data.token);
        params.delete("token");
        history.replaceState(null, "", location.pathname + (params.toString() ? "?" + params.toString() : "") + location.hash);
        return reloadLive();
      }).then(route).catch(function (e) { showLogin(e.message || "This sign-in link is invalid or has expired."); });
      return;
    }
    try { state.token = sessionStorage.getItem(SESSION_KEY) || ""; } catch (e) { state.token = ""; }
    if (!state.token) return showLogin("");
    reloadLive().then(route).catch(function () { state.token = ""; showLogin("Sign in again to continue."); });
  }

  $("#reqOpen").onclick = function () { $("#loginForm").classList.add("hidden"); $("#reqForm").classList.remove("hidden"); };
  $("#reqBack").onclick = function () { $("#reqForm").classList.add("hidden"); $("#loginForm").classList.remove("hidden"); };
  $("#logoutBtn").onclick = function () {
    var finish = function () {
      state.token = "";
      state.actor = null;
      try { sessionStorage.removeItem(SESSION_KEY); } catch (e) { /* private mode */ }
      if (DEMO) { params.delete("demo"); history.replaceState(null, "", location.pathname); }
      showLogin("Signed out.");
    };
    if (!DEMO && state.token) api("/api/admin/logout", { method: "POST", body: {} }).then(finish, finish);
    else finish();
  };
  var tip = document.createElement("div");
  tip.id = "tip"; tip.setAttribute("role", "tooltip");
  document.body.appendChild(tip);
  document.addEventListener("mouseover", function (e) {
    var t = e.target && e.target.closest ? e.target.closest("[data-tip]") : null;
    if (!t) { tip.classList.remove("show"); return; }
    tip.textContent = t.getAttribute("data-tip"); tip.classList.add("show");
  });
  document.addEventListener("mousemove", function (e) {
    if (!tip.classList.contains("show")) return;
    var x = e.clientX + 14, y = e.clientY + 16, w = tip.offsetWidth, hgt = tip.offsetHeight;
    if (x + w > window.innerWidth - 8) x = e.clientX - w - 12;
    if (y + hgt > window.innerHeight - 8) y = e.clientY - hgt - 12;
    tip.style.transform = "translate(" + x + "px," + y + "px)";
  });
  document.addEventListener("scroll", function () { tip.classList.remove("show"); }, true);
  $("#menuBtn").onclick = function () { setNav(true); };
  $("#navClose").onclick = function () { setNav(false); };
  $("#navBackdrop").onclick = function () { setNav(false); };
  window.addEventListener("hashchange", route);
  if (params.get("site")) $("#reqSite").value = params.get("site");

  if (DEMO) {
    seedDemo();
    route();
  } else {
    showLogin("");
    bootLive();
  }
})();
