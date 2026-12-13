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

  root.CFRender = { esc: esc, fill: fill, renderEmail: renderEmail, renderSwitcher: renderSwitcher, renderNav: renderNav, badge: badge };
})(typeof window !== "undefined" ? window : globalThis);
