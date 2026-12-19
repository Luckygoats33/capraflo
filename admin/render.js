// Client-side render helpers, including the email preview filler. Keep variable rules aligned with functions/_shared/email.ts.
(function (root) {
  "use strict";
  var RAW = { content: 1, unsubscribe_block: 1 };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function fill(tpl, vars, escape) {
    return String(tpl || "").replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, function (_m, k) {
      var v = vars[k] == null ? "" : String(vars[k]);
      return escape && !RAW[k] ? esc(v) : v;
    });
  }

  function renderEmail(template, layout, vars) {
    var all = Object.assign({ unsubscribe_block: "" }, vars || {});
    var subject = fill(template.subject, all, false);
    var preheader = fill(template.preheader || "", all, false);
    var content = fill(template.html_body, all, true);
    var html = fill(layout || "{{content}}", Object.assign({}, all, { subject: esc(subject), preheader: esc(preheader), content: content }), true);
    return { subject: subject, html: html };
  }

  function renderSwitcher(model) {
    if (!model || model.mode === "signedout") return "";
    if (model.locked) {
      var name = (model.site && model.site.name) || "Your site";
      return '<span class="site-lock" data-locked="true">' + esc(name) + "</span>";
    }
    var opts = model.options.map(function (o) {
      var badge = o.unread ? " (" + o.unread + ")" : "";
      var sel = o.id === model.activeId ? " selected" : "";
      return '<option value="' + esc(o.id) + '"' + sel + ">" + esc(o.name) + badge + "</option>";
    }).join("");
    return '<label class="switcher">Site <select id="siteSwitcher" aria-label="Switch site">' + opts + "</select></label>";
  }

  var ICONS = {
    overview: '<path d="M2.5 13.5h11"/><path d="M4 11V7.5"/><path d="M8 11V4"/><path d="M12 11V9"/>',
    sites: '<circle cx="8" cy="8" r="5.75"/><path d="M2.25 8h11.5"/><path d="M8 2.25c1.6 1.6 2.4 3.5 2.4 5.75S9.6 12.15 8 13.75C6.4 12.15 5.6 10.25 5.6 8S6.4 3.85 8 2.25Z"/>',
    "dev-sites": '<path d="m5.5 5-3 3 3 3"/><path d="m10.5 5 3 3-3 3"/><path d="m9 3.5-2 9"/>',
    leads: '<path d="M2.5 4.5h11v7h-11z"/><path d="m2.5 5 5.5 4 5.5-4"/>',
    subscribers: '<circle cx="6" cy="6" r="2.25"/><path d="M2.25 13c.4-2 1.9-3.25 3.75-3.25S9.35 11 9.75 13"/><path d="M10.5 4a2.25 2.25 0 0 1 0 4.25"/><path d="M12 9.9c.95.5 1.55 1.6 1.75 3.1"/>',
    templates: '<rect x="3" y="2.5" width="10" height="11" rx="1.5"/><path d="M5.5 5.5h5M5.5 8h5M5.5 10.5h3"/>',
    "email-log": '<path d="M3 3.5h10M3 6.5h10M3 9.5h6M3 12.5h4"/>',
    settings: '<circle cx="8" cy="8" r="2"/><path d="M8 1.75v1.5M8 12.75v1.5M1.75 8h1.5M12.75 8h1.5M3.6 3.6l1.05 1.05M11.35 11.35l1.05 1.05M3.6 12.4l1.05-1.05M11.35 4.65l1.05-1.05"/>',
    team: '<circle cx="8" cy="5.75" r="2.5"/><path d="M3.25 13.5c.5-2.4 2.4-3.75 4.75-3.75s4.25 1.35 4.75 3.75"/>',
    "in-progress": '<path d="M9.5 3.5l3 3"/><path d="M2.5 13.5l.75-3.25 7.5-7.5a1.4 1.4 0 0 1 2 0l.5.5a1.4 1.4 0 0 1 0 2l-7.5 7.5z"/>',
    services: '<path d="M6.5 4h7M6.5 8h7M6.5 12h7"/><path d="m2.25 4 1 1 1.5-2M2.25 8l1 1 1.5-2M2.25 12l1 1 1.5-2"/>',
    prospects: '<circle cx="8" cy="8" r="5.75"/><circle cx="8" cy="8" r="3"/><circle cx="8" cy="8" r=".6"/>',
    clients: '<rect x="2.5" y="4.5" width="11" height="9" rx="1.5"/><path d="M5.5 4.5V3a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v1.5"/><path d="M2.5 8.5h11"/>',
    invoices: '<path d="M4 1.75h8v12.5l-2-1.25-2 1.25-2-1.25-2 1.25z"/><path d="M6 5.5h4M6 8h4M6 10.5h2"/>',
    "sign-in-log": '<circle cx="7" cy="5.5" r="2.25"/><path d="M2.75 13c.4-2.2 2-3.5 4.25-3.5 1 0 1.9.3 2.6.85"/><path d="M9.5 11.5h4.25"/><path d="m12 9.75 1.75 1.75L12 13.25"/>',
    recurring: '<path d="M13 6.5A5 5 0 0 0 3.6 5"/><path d="M3.25 2.5V5.25H6"/><path d="M3 9.5A5 5 0 0 0 12.4 11"/><path d="M12.75 13.5v-2.75H10"/>',
  };
  function navIcon(id) { return '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[id] || "") + "</svg>"; }
  function renderNav(items, active) {
    var out = "", group = null;
    items.forEach(function (item) {
      var g = item[2] || "";
      if (g !== group) { if (group !== null) out += "</div>"; out += '<div class="nav-group">' + (g ? '<div class="nav-label">' + esc(g) + "</div>" : ""); group = g; }
      var on = item[0] === active ? ' class="active" aria-current="page"' : "";
      out += '<a href="#/' + item[0] + '" data-nav="' + item[0] + '"' + on + ">" + navIcon(item[0]) + "<span>" + esc(item[1]) + "</span></a>";
    });
    return out + (group !== null ? "</div>" : "");
  }

  function badge(status) {
    var key = String(status || "").toLowerCase().replace(/[^a-z0-9_]+/g, "-");
    return '<span class="badge b-' + esc(key) + '">' + esc(status || "") + "</span>";
  }

  function ago(v) {
    if (!v) return "";
    var t = Date.parse(v); if (!t) return "";
    var d = Math.max(0, Date.now() - t), m = Math.floor(d / 60000);
    if (m < 60) return (m || 1) + "m ago";
    var h = Math.floor(m / 60); if (h < 48) return h + "h ago";
    var days = Math.floor(h / 24); if (days < 60) return days + "d ago";
    return Math.floor(days / 30) + "mo ago";
  }

  function httpBadge(code) {
    if (code == null) return '<span class="badge b-pending">checking</span>';
    if (code >= 200 && code < 400) return '<span class="badge b-ok">' + esc(code) + " OK</span>";
    if (code === 0) return '<span class="badge b-down">no response</span>';
    return '<span class="badge b-down">' + esc(code) + "</span>";
  }

  var KIND = { "custom-domain": "Custom domain", "github-pages": "GitHub Pages", external: "External host", "cloudflare-pages": "Cloudflare Pages", "repo-only": "Repo only" };
  function kindLabel(kind) { return KIND[kind] || kind; }
  function kindBadge(kind) { return '<span class="badge b-' + esc(kind) + '">' + esc(KIND[kind] || kind) + "</span>"; }

  function filterDevSites(list, q, kind, vis) {
    var needle = String(q || "").toLowerCase();
    return (list || []).filter(function (d) {
      if (kind && d.kind !== kind) return false;
      if (vis === "private" && !d.private) return false;
      if (vis === "public" && d.private) return false;
      if (!needle) return true;
      return (d.name + " " + d.repo + " " + (d.custom_domain || "") + " " + (d.live_url || "") + " " + (d.description || "")).toLowerCase().indexOf(needle) >= 0;
    });
  }

  root.CFRender = { ago: ago, httpBadge: httpBadge, kindBadge: kindBadge, kindLabel: kindLabel, filterDevSites: filterDevSites, esc: esc, fill: fill, renderEmail: renderEmail, renderSwitcher: renderSwitcher, renderNav: renderNav, badge: badge };
})(typeof window !== "undefined" ? window : globalThis);
