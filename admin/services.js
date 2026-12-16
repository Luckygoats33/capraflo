// Client services for the CapraFlo hub admin: what each client has and needs (store, affiliates, subscribe, bundles and more).
//   GET  /api/admin/services
//   POST /api/admin/services { action: "services.save", key, has, needs, notes }
// A record for planning and billing. Saving does not change a website, send an email or bill anyone. Owners only.
(function (root) {
  "use strict";
  root.CFServices = function (ctx) {
    var R = ctx.R, $ = ctx.$, $$ = ctx.$$;
    var show = { service: "", status: "any" };
    function esc(s) { return R.esc(s == null ? "" : s); }
    function bare(u) { return String(u || "").replace(/^https?:\/\//, "").replace(/\/$/, ""); }
    function has(a, k) { return a.indexOf(k) >= 0; }
    function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }
    function page(view, draw) {
      if (ctx.demo) { view.innerHTML = '<div class="card empty"><p>Client services need the live admin. The offline demo has none.</p></div>'; return; }
      var h = location.hash;
      view.innerHTML = '<div class="card"><p class="muted">Loading client services…</p></div>';
      ctx.api("/api/admin/services").then(function (d) { if (location.hash === h) draw(d); })
        .catch(function (e) { if (location.hash === h) view.innerHTML = '<div class="card"><p class="muted">' + esc(e.message || String(e)) + "</p></div>"; });
    }
    function link(c) { return c.project_id ? "#/in-progress/" + c.project_id : "#/services/" + encodeURIComponent(c.key); }
    function chips(d, keys, cls, none) {
      return keys.length ? '<div class="sv-chips">' + d.options.filter(function (o) { return has(keys, o.key); }).map(function (o) { return '<span class="sv-chip ' + cls + '">' + esc(o.label) + "</span>"; }).join("") + "</div>" : '<span class="muted">' + none + "</span>";
    }

    function listPage(view) {
      page(view, function (d) {
        function draw() {
          var rows = d.clients.filter(function (c) {
            var h = show.service ? has(c.has, show.service) : c.has.length > 0, n = show.service ? has(c.needs, show.service) : c.needs.length > 0;
            return show.status === "has" ? h : show.status === "needs" ? n : show.service ? h || n : true;
          });
          var seg = function (v, t) { return '<button type="button" data-st="' + v + '" aria-pressed="' + (show.status === v) + '"' + (show.status === v ? ' class="on"' : "") + ">" + t + "</button>"; };
          view.innerHTML = '<section class="panel"><div class="toolbar"><div class="tb-row"><label class="sv-pick">Service <select id="svPick"><option value="">All services</option>' +
            d.options.map(function (o) { return '<option value="' + esc(o.key) + '"' + (o.key === show.service ? " selected" : "") + ">" + esc(o.label) + "</option>"; }).join("") + '</select></label><div class="segctl" role="group" aria-label="Show">' + seg("any", "All") + seg("has", "Has it") + seg("needs", "Needs it") + '</div><span class="tb-sp"></span><span class="tb-count tnum">' + plural(rows.length, "client", "clients") + "</span></div></div>" +
            (rows.length ? '<div class="tbl"><table class="t"><thead><tr><th>Client</th><th>Has</th><th>Needs</th></tr></thead><tbody>' + rows.map(function (c) {
              return '<tr class="click" data-href="' + esc(link(c)) + '"><td data-label="Client"><a class="dev-name" href="' + esc(link(c)) + '">' + esc(c.name) + '</a><br><span class="muted">' + (c.website ? esc(bare(c.website)) : "No website yet") + "</span>" + (c.project_id ? '<br><em class="tag tag-n sv-tag">New project</em>' : !c.saved ? '<br><em class="tag tag-n sv-tag">Not confirmed</em>' : "") + "</td>" +
                '<td data-label="Has">' + chips(d, c.has, "sv-has", "Nothing yet") + '</td><td data-label="Needs">' + chips(d, c.needs, "sv-needs", "Nothing marked") + "</td></tr>";
            }).join("") + "</tbody></table></div>" : '<div class="empty"><p>No clients match. Choose another service or All.</p></div>') + "</section>" +
            '<section class="panel sv-by"><div class="toolbar"><div class="tb-row"><b>By service</b></div></div><div class="tbl"><table class="t"><thead><tr><th>Service</th><th class="r">Have it</th><th class="r">Need it</th></tr></thead><tbody>' + d.options.map(function (o) {
              var n = function (f) { return d.clients.filter(function (c) { return has(c[f], o.key); }).length; }, h = n("has"), w = n("needs");
              var b = function (v, st, t) { return v ? '<button type="button" class="sv-n tnum" data-o="' + esc(o.key) + '" data-s="' + st + '" aria-label="Show ' + esc(plural(v, "client", "clients") + " that " + t + " " + o.label) + '">' + v + "</button>" : '<span class="muted tnum">0</span>'; };
              return '<tr><td data-label="Service"><b>' + esc(o.label) + "</b>" + (has(o.build, "capraflo") ? ' <em class="tag tag-n sv-tag">Needs building</em>' : "") + '<br><span class="muted">' + esc(o.detail) + '</span></td><td data-label="Have it" class="r">' + b(h, "has", "have") + '</td><td data-label="Need it" class="r">' + b(w, "needs", "need") + "</td></tr>";
            }).join("") + "</tbody></table></div></section>" +
            '<p class="muted bl-note">Not confirmed means the list was filled in from what is on the live website. Open the client and save to confirm it. Needs building means it is not in the CapraFlo store code yet, so the first client to want it takes longer.</p>';
          ctx.rowLinks(view);
          $("#svPick").onchange = function () { show.service = this.value; draw(); $("#svPick").focus(); };
          $$("[data-st]", view).forEach(function (b) { b.onclick = function () { show.status = b.getAttribute("data-st"); draw(); $('[data-st="' + show.status + '"]').focus(); }; });
          $$(".sv-n", view).forEach(function (b) { b.onclick = function () { show = { service: b.getAttribute("data-o"), status: b.getAttribute("data-s") }; draw(); window.scrollTo(0, 0); $("#svPick").focus(); }; });
        }
        draw();
      });
    }

    function editPage(view, key) {
      page(view, function (d) {
        var c = d.clients.filter(function (x) { return x.key === key; })[0];
        if (!c || c.project_id) { view.innerHTML = '<p><a href="#/services">Back to Client services</a></p><div class="card"><p class="muted">That client was not found.</p></div>'; return; }
        $("#pageTitle").textContent = c.name;
        var groups = [];
        d.options.forEach(function (o) { if (!has(groups, o.group)) groups.push(o.group); });
        var radio = function (o, v, t) { var on = v === (has(c.has, o.key) ? "has" : has(c.needs, o.key) ? "needs" : ""); return '<label><input type="radio" name="sv_' + esc(o.key) + '" value="' + v + '"' + (on ? " checked" : "") + "><span>" + t + "</span></label>"; };
        view.innerHTML = '<form id="svForm"><p><a href="#/services">Back to Client services</a></p>' +
          '<div class="card"><div class="pj-name sv-name">' + esc(c.name) + "</div>" + (c.website ? '<p><a href="https://' + esc(bare(c.website)) + '" target="_blank" rel="noopener">' + esc(bare(c.website)) + "</a></p>" : "") +
          '<p class="muted">' + (c.saved ? "Mark what they have now and what they need next." : "This was filled in from what is on their live website. Check it, mark what they need next, then save.") + " Saving does not change their website or bill them.</p>" +
          (c.client_id ? '<a class="btn sm" href="#/clients/' + esc(c.client_id) + '">Open billing</a>' : '<p class="muted sv-nobill">Not set up as a billing client yet. <a href="#/clients">Go to Clients</a></p>') + "</div>" +
          groups.map(function (g) {
            return '<div class="card"><h2>' + esc(g) + "</h2>" + d.options.filter(function (o) { return o.group === g; }).map(function (o) {
              return '<fieldset class="sv-row"><legend class="sr-only">' + esc(o.label) + '</legend><div class="sv-what"><b>' + esc(o.label) + "</b>" + (has(o.build, "capraflo") ? ' <em class="tag tag-n sv-tag">Needs building</em>' : "") + '<br><span class="muted">' + esc(o.detail) + '</span></div><div class="sv-set">' + radio(o, "", "Not needed") + radio(o, "needs", "Needs it") + radio(o, "has", "Has it") + "</div></fieldset>";
            }).join("") + "</div>";
          }).join("") + '<div class="card"><label>Notes<textarea name="notes" maxlength="4000" placeholder="Subscription discount, bundle ideas, when they want it, price you quoted">' + esc(c.notes) + "</textarea></label></div>" +
          '<p class="bl-err" id="svErr" role="alert"></p><div class="row bl-save"><span class="pj-sum" id="svSum" aria-live="polite"></span><span class="grow"></span><a class="btn" href="#/services">Cancel</a><button class="btn primary" type="submit" id="svSave">Save services</button></div></form>';
        var form = $("#svForm"), val = function (k) { var r = form.querySelector('[name="sv_' + k + '"]:checked'); return r ? r.value : ""; };
        var set = function (k, v) { form.querySelector('[name="sv_' + k + '"][value="' + v + '"]').checked = true; };
        function picked(v) { return d.options.filter(function (o) { return val(o.key) === v; }).map(function (o) { return o.key; }); }
        function sum() { $("#svSum").textContent = "Has " + picked("has").length + ", needs " + picked("needs").length; }
        form.onchange = function (e) {
          var k = (e.target.name || "").indexOf("sv_") === 0 ? e.target.name.slice(3) : "";
          if (k) {
            var o = d.options.filter(function (x) { return x.key === k; })[0];
            // Turning a service on brings in what it depends on. Turning that off clears what relied on it.
            if (val(k) && o.needs && !val(o.needs)) { set(o.needs, "needs"); ctx.toast(d.options.filter(function (x) { return x.key === o.needs; })[0].label + " marked too, since this depends on it"); }
            if (!val(k)) d.options.forEach(function (x) { if (x.needs === k) set(x.key, ""); });
          }
          sum();
        };
        form.onsubmit = function (e) {
          e.preventDefault();
          $("#svSave").disabled = true; $("#svErr").textContent = "";
          ctx.api("/api/admin/services", { method: "POST", body: { action: "services.save", key: c.key, has: picked("has"), needs: picked("needs"), notes: form.elements.notes.value } })
            .then(function () { ctx.toast("Services saved for " + c.name); location.hash = "#/services"; })
            .catch(function (err) { $("#svSave").disabled = false; $("#svErr").textContent = err.message || String(err); });
        };
        sum();
      });
    }
    function route(parts, view) { var key = decodeURIComponent(parts[1] || ""); return key ? editPage(view, key) : listPage(view); }
    return { route: route };
  };
})(typeof window !== "undefined" ? window : globalThis);
