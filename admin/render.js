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

  function renderNav(items, active) {
    return items.map(function (item) {
      var on = item[0] === active ? ' class="active" aria-current="page"' : "";
      return '<a href="#/' + item[0] + '" data-nav="' + item[0] + '"' + on + ">" + esc(item[1]) + "</a>";
    }).join("");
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

  root.CFRender = { ago: ago, httpBadge: httpBadge, kindBadge: kindBadge, filterDevSites: filterDevSites, esc: esc, fill: fill, renderEmail: renderEmail, renderSwitcher: renderSwitcher, renderNav: renderNav, badge: badge };
})(typeof window !== "undefined" ? window : globalThis);
