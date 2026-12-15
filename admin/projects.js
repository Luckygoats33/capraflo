// New client projects and the In Progress page for the CapraFlo hub admin. Owners only.
// Also draws the "Move to" control on In Progress, Dev Sites and Live Sites.
//   GET  /api/admin/projects
//   POST /api/admin/projects { action: "project.save" | "project.move" | "project.check" | "project.client" | "project.delete" | "site.move" }
// Moving changes which hub page lists a site. It does not publish, unpublish or change the site.
(function (root) {
  "use strict";
  root.CFProjects = function (ctx) {
    var R = ctx.R, $ = ctx.$, $$ = ctx.$$;
    var D = null;
    var EMPTY = { projects: [], options: [], steps: { before: [], after: [] }, stages: [], clients: [] };
    var LABEL = { progress: "In Progress", dev: "Dev", live: "Live" };
    var HOME = { progress: "#/in-progress", dev: "#/dev-sites", live: "#/sites" };

    function esc(s) { return R.esc(s == null ? "" : s); }
    function money(c) { return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format((Number(c) || 0) / 100); }
    function price(c) { return Number(c) ? (Number(c) / 100).toFixed(2) : ""; }
    function toCents(v) { var n = Math.round(parseFloat(String(v || "").replace(/[$,\s]/g, "")) * 100); return isFinite(n) && n > 0 ? n : 0; }
    function day(ymd) { var d = new Date(String(ymd || "") + "T12:00:00Z"); return isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" }); }
    function bare(u) { return String(u || "").replace(/^https?:\/\//, "").replace(/\/$/, ""); }
    function out(u) { return /^https?:\/\//i.test(u || "") ? '<a href="' + esc(u) + '" target="_blank" rel="noopener">' + esc(bare(u)) + "</a>" : esc(u); }
    function fail(e) { ctx.toast((e && e.message) || String(e)); }
    function post(b) { return ctx.api("/api/admin/projects", { method: "POST", body: b }).then(function (r) { D = null; return r; }); }
    function load() {
      if (D) return Promise.resolve(D);
      return ctx.api("/api/admin/projects").then(function (d) { D = d; return d; });
    }
    // For Dev Sites and Live Sites: those pages must still draw if projects cannot be read.
    function ready() { return ctx.demo ? Promise.resolve(EMPTY) : load().catch(function (e) { fail(e); return EMPTY; }); }
    function data() { return D || EMPTY; }
    function byId(id) { return data().projects.filter(function (p) { return p.id === id; })[0] || null; }
    function opt(k) { return data().options.filter(function (o) { return o.key === k; })[0]; }
    function chosen(p) { return p.options.map(opt).filter(Boolean); }
    function toBuild(o, platform) { return o.build.indexOf(platform) >= 0; }
    function steps(p) { return data().steps.before.concat(chosen(p).map(function (o) { return ["opt:" + o.key, o.label]; }), data().steps.after); }
    function nDone(p) { return steps(p).filter(function (s) { return p.done.indexOf(s[0]) >= 0; }).length; }
    function nextStep(p) { var s = steps(p).filter(function (x) { return p.done.indexOf(x[0]) < 0; })[0]; return s ? s[1] : "All steps done"; }
    function clientOf(p) { return data().clients.filter(function (c) { return c.id === p.client_id; })[0] || null; }

    /* ---------- moving ---------- */
    // `ref` is "project:<id>", "repo:<name>" or "site:<id>".
    function moveSelect(ref, name, stage) {
      if (ctx.demo) return "";
      return '<select class="pj-move" data-mv="' + esc(ref) + '" data-nm="' + esc(name) + '" data-from="' + stage + '" aria-label="Move ' + esc(name) + '"><option value="">Move to…</option>' +
        ["progress", "dev", "live"].filter(function (s) { return s !== stage; }).map(function (s) { return '<option value="' + s + '">' + LABEL[s] + "</option>"; }).join("") + "</select>";
    }
    function wireMoves(el, urls) {
      $$("select[data-mv]", el).forEach(function (s) {
        s.onchange = function () {
          var to = s.value, ref = s.getAttribute("data-mv"), name = s.getAttribute("data-nm"), i = ref.indexOf(":"), kind = ref.slice(0, i), key = ref.slice(i + 1);
          if (!to) return;
          if ((to === "live" || s.getAttribute("data-from") === "live") && !confirm("Move " + name + " to " + LABEL[to] + "?\n\nThis changes where it is listed here. It does not publish the site or take it down.")) { s.value = ""; return; }
          s.disabled = true;
          var b = kind === "project" ? { action: "project.move", id: key, stage: to } : { action: "site.move", stage: to };
          if (kind === "site") b.site_id = key;
          if (kind === "repo") { b.repo = key; b.name = name; b.url = (urls && urls[key]) || ""; }
          post(b).then(function () { ctx.toast(name + " moved to " + LABEL[to]); ctx.route(); }).catch(function (e) { s.disabled = false; s.value = ""; fail(e); });
        };
      });
    }
    // Was this Dev Sites repo or Live Sites entry moved to another page?
    function movedAway(col, key, home) { return data().projects.some(function (p) { return p[col] === key && p.stage !== home; }); }
    // Projects on a page that its own table does not already list.
    function extraCard(stage, col, listed) {
      var rows = data().projects.filter(function (p) { return p.stage === stage && !(p[col] && listed.indexOf(p[col]) >= 0); });
      if (!rows.length) return "";
      return '<section class="panel pj-extra"><div class="toolbar"><div class="tb-row"><b>Moved here from ' + (stage === "dev" ? "In Progress or Live" : "In Progress or Dev") + '</b><span class="tb-sp"></span><span class="tb-count tnum">' + rows.length + "</span></div></div>" + table(rows, stage) + "</section>";
    }
    function table(rows, stage) {
      return '<div class="tbl"><table class="t"><thead><tr><th>Project</th><th>Type</th><th>Website</th><th>Next step</th><th>Target</th><th class="r">Move</th></tr></thead><tbody>' + rows.map(function (p) {
        var url = p.preview_url && stage !== "live" ? p.preview_url : p.domain || p.current_url || p.preview_url;
        return '<tr class="click" data-href="#/in-progress/' + esc(p.id) + '"><td data-label="Project"><a class="dev-name" href="#/in-progress/' + esc(p.id) + '">' + esc(p.name) + "</a>" + (p.company && p.company !== p.name ? '<br><span class="muted">' + esc(p.company) + "</span>" : "") + "</td>" +
          '<td data-label="Type">' + (p.repo || p.site_id ? "Existing site" : p.kind === "rebuild" ? "Rebuild" : "New website") + "</td>" +
          '<td data-label="Website">' + (url ? out(/^https?:/i.test(url) ? url : "https://" + url) : '<span class="muted">None yet</span>') + "</td>" +
          '<td data-label="Next step">' + esc(nextStep(p)) + '<br><span class="muted tnum">' + nDone(p) + " of " + steps(p).length + " done</span></td>" +
          '<td data-label="Target">' + (p.target_date ? esc(day(p.target_date)) : '<span class="muted">Not set</span>') + "</td>" +
          '<td data-label="Move" class="r">' + moveSelect("project:" + p.id, p.name, stage) + "</td></tr>";
      }).join("") + "</tbody></table></div>";
    }

    /* ---------- In Progress ---------- */
    function page(view, draw) {
      if (ctx.demo) { view.innerHTML = '<div class="card empty"><p>Projects need the live admin. The offline demo has none.</p></div>'; return; }
      var h = location.hash;
      D = null;
      view.innerHTML = '<div class="card"><p class="muted">Loading projects…</p></div>';
      load().then(function (d) { if (location.hash === h) draw(d); }).catch(function (e) { if (location.hash === h) view.innerHTML = '<div class="card"><p class="muted">' + esc(e.message || String(e)) + "</p></div>"; });
    }
    function notFound(view) { view.innerHTML = '<p><a href="#/in-progress">Back to In Progress</a></p><div class="card"><p class="muted">That project was not found.</p></div>'; }
    function listPage(view) {
      page(view, function (d) {
        var rows = d.projects.filter(function (p) { return p.stage === "progress"; });
        view.innerHTML = '<section class="panel"><div class="toolbar"><div class="tb-row"><b>' + rows.length + (rows.length === 1 ? " project" : " projects") + ' in progress</b><span class="tb-sp"></span><a class="btn primary sm" href="#/in-progress/new">New project</a></div></div>' +
          (rows.length ? table(rows, "progress") : '<div class="empty"><p>Nothing in progress. Start a new project to describe the company and choose what to build.</p></div>') + "</section>" +
          '<p class="muted bl-note">When there is a preview to look at, move the project to Dev. When it is on its own domain, move it to Live. Moving changes where it is listed here, not the website itself.</p>';
        ctx.rowLinks(view);
        wireMoves(view);
      });
    }

    function formPage(view, id) {
      page(view, function (d) {
        var p = id ? byId(id) : null;
        if (id && !p) return notFound(view);
        var v = p || { kind: "new", platform: "capraflo", options: ["design", "seo", "forms", "admin", "hosting"] };
        var back = p ? "#/in-progress/" + p.id : "#/in-progress";
        $("#pageTitle").textContent = p ? "Edit " + p.name : "New project";
        var f = function (k, label, ph, type, val, attrs) { return "<label>" + esc(label) + '<input name="' + k + '" type="' + (type || "text") + '" value="' + esc(val == null ? v[k] : val) + '" placeholder="' + esc(ph) + '" autocomplete="off"' + (attrs || "") + "></label>"; };
        var a = function (k, label, ph) { return "<label>" + esc(label) + '<textarea name="' + k + '" placeholder="' + esc(ph) + '">' + esc(v[k]) + "</textarea></label>"; };
        var kind = function (val, title, text) { return '<label><input type="radio" name="kind" value="' + val + '"' + (v.kind === val ? " checked" : "") + "><span><b>" + title + "</b>" + text + "</span></label>"; };
        var plat = function (val, text) { return '<option value="' + val + '"' + (v.platform === val ? " selected" : "") + ">" + text + "</option>"; };
        var groups = [];
        d.options.forEach(function (o) { if (groups.indexOf(o.group) < 0) groups.push(o.group); });
        view.innerHTML = '<form id="pjForm" novalidate><p><a href="' + esc(back) + '">Back</a></p>' +
          '<div class="card"><h2>Project</h2><div class="pj-kind" role="radiogroup" aria-label="Project type">' + kind("new", "New website", "They do not have one yet") + kind("rebuild", "Rebuild", "Replace the website they have") + "</div>" +
          '<div class="fieldgrid">' + f("name", "Project name", "Riverbend Dental website") + f("company", "Company name", "Riverbend Dental") + '<div id="pjUrl">' + f("current_url", "Current website", "example.com") + "</div>" + f("domain", "Domain for the new site (if known)", "example.com") + "</div></div>" +
          '<div class="card"><h2>About the company</h2>' + a("about", "What they do", "Services or products, where they are, how long they have been in business, what makes them different") +
          '<div class="fieldgrid">' + a("audience", "Who their customers are") + a("goals", "What the site should get people to do", "Call, book, buy, ask for a quote") + a("style", "Look and feel", "Colors, mood, what to avoid") + a("inspiration", "Sites they like", "One address per line") + "</div>" + a("pages", "Pages needed", "Home, Services, About, Contact") + "</div>" +
          '<div class="card"><h2>What to build</h2><label class="pj-plat">Store platform<select name="platform">' + plat("capraflo", "CapraFlo store on Cloudflare") + plat("shopify", "Shopify") + "</select></label>" +
          groups.map(function (g) {
            return '<fieldset class="pj-set"><legend>' + esc(g) + '</legend><div class="pj-opts">' + d.options.filter(function (o) { return o.group === g; }).map(function (o) {
              return '<label class="pj-opt"><input type="checkbox" data-o="' + esc(o.key) + '"' + (v.options.indexOf(o.key) >= 0 ? " checked" : "") + "><span><b>" + esc(o.label) + '</b> <em class="tag tag-n" data-nb="' + esc(o.key) + '">Needs building</em><br>' + esc(o.detail) + "</span></label>";
            }).join("") + "</div></fieldset>";
          }).join("") + '<p class="muted">Needs building means the feature is not in our code for that platform yet, so allow extra time for it.</p>' + a("option_notes", "Details about these options", "Subscription discount, loyalty points, number of products, anything not on the list") + "</div>" +
          '<div class="card"><h2>Contact and price</h2><div class="fieldgrid"><label>Billing client<select name="client_id"><option value="">None yet</option>' + d.clients.map(function (c) { return '<option value="' + esc(c.id) + '"' + (c.id === v.client_id ? " selected" : "") + ">" + esc(c.name) + "</option>"; }).join("") + "</select></label>" +
          f("contact_name", "Contact person") + f("email", "Contact email", "", "email") + f("phone", "Phone", "", "tel") + f("build", "Build price", "0.00", "text", price(v.build_cents), ' inputmode="decimal"') + f("monthly", "Monthly price", "0.00", "text", price(v.monthly_cents), ' inputmode="decimal"') + f("target_date", "Target launch date", "", "date") + "</div></div>" +
          '<div class="card"><h2>Links and notes</h2><div class="fieldgrid">' + f("preview_url", "Preview link (once there is one)", "https://") + f("repo", "GitHub repo name (once there is one)", "riverbend-dental") + "</div>" + a("notes", "Internal notes (not included in the build brief)") + "</div>" +
          '<p class="bl-err" id="pjErr" role="alert"></p><div class="row bl-save"><span class="pj-sum" id="pjSum"></span><span class="grow"></span><a class="btn" href="' + esc(back) + '">Cancel</a><button class="btn primary" type="submit" id="pjSave">' + (p ? "Save project" : "Create project") + "</button></div></form>";
        var form = $("#pjForm"), el = function (n) { return form.elements[n]; };
        var box = function (k) { return form.querySelector('[data-o="' + k + '"]'); };
        function picked() { return $$("[data-o]", form).filter(function (b) { return b.checked; }).map(function (b) { return b.getAttribute("data-o"); }); }
        function sync() {
          var platform = el("platform").value, on = picked().map(opt), nb = on.filter(function (o) { return toBuild(o, platform); }).length;
          $("#pjUrl").hidden = el("kind").value !== "rebuild";
          $$("[data-nb]", form).forEach(function (t) { t.hidden = !toBuild(opt(t.getAttribute("data-nb")), platform); });
          $("#pjSum").textContent = on.length + (on.length === 1 ? " option" : " options") + " chosen" + (nb ? ", " + nb + " to build" : "");
        }
        form.onchange = function (e) {
          var k = e.target.getAttribute("data-o");
          if (k) {
            // Turning an option on brings in what it depends on. Turning that off removes what relied on it.
            if (e.target.checked && opt(k).needs) box(opt(k).needs).checked = true;
            if (!e.target.checked) d.options.forEach(function (o) { if (o.needs === k) box(o.key).checked = false; });
          }
          if (e.target.name === "client_id") {
            var c = d.clients.filter(function (x) { return x.id === e.target.value; })[0];
            if (c) [["contact_name", c.contact_name], ["email", c.email], ["phone", c.phone], ["company", c.name]].forEach(function (x) { if (!el(x[0]).value) el(x[0]).value = x[1] || ""; });
          }
          sync();
        };
        form.onsubmit = function (e) {
          e.preventDefault();
          var b = { action: "project.save", id: p ? p.id : undefined, kind: el("kind").value, options: picked(), build_cents: toCents(el("build").value), monthly_cents: toCents(el("monthly").value) };
          ["name", "company", "current_url", "domain", "about", "audience", "goals", "style", "inspiration", "pages", "platform", "option_notes", "client_id", "contact_name", "email", "phone", "target_date", "preview_url", "repo", "notes"].forEach(function (k) { b[k] = el(k).value; });
          $("#pjSave").disabled = true;
          $("#pjErr").textContent = "";
          post(b).then(function (r) { ctx.toast(p ? "Project saved" : "Project added to In Progress"); location.hash = "#/in-progress/" + r.id; })
            .catch(function (err) { $("#pjSave").disabled = false; $("#pjErr").textContent = err.message || String(err); });
        };
        sync();
        if (!p) el("name").focus();
      });
    }

    // Plain text to paste into Claude Code. Contact details, prices and internal notes are left out on purpose.
    function brief(p) {
      var L = [], add = function (h, t) { if (t) L.push("## " + h, t, ""); };
      var on = chosen(p), shop = p.platform === "shopify", store = p.options.indexOf("cart") >= 0;
      L.push("# " + (p.kind === "rebuild" ? "Rebuild" : "New website") + ": " + p.name, "");
      L.push("Company: " + (p.company || p.name));
      if (p.current_url) L.push("Current website: " + p.current_url);
      if (p.domain) L.push("Domain for the new site: " + p.domain);
      if (p.repo) L.push("GitHub repo: Luckygoats33/" + p.repo);
      if (p.target_date) L.push("Target launch: " + p.target_date);
      if (store) L.push("Store platform: " + (shop ? "Shopify" : "CapraFlo store on Cloudflare"));
      L.push("");
      add("About the company", p.about); add("Customers", p.audience); add("Goal of the site", p.goals); add("Look and feel", p.style); add("Sites they like", p.inspiration); add("Pages", p.pages);
      add("What to build", on.map(function (o) { return "- " + o.label + ": " + o.detail + (toBuild(o, p.platform) ? " (not in our " + (shop ? "Shopify" : "CapraFlo store") + " code yet, needs building)" : ""); }).join("\n"));
      add("Details about these options", p.option_notes);
      add("How to work", [
        p.kind === "rebuild" ? "- Read the current website first. Keep its facts, page addresses and search rankings, and list anything that looks out of date." : "",
        shop && store ? "- Shopify store: work on an unpublished theme." : "- Backend: Cloudflare Workers and D1 only, never Supabase. Reuse the CapraFlo store code (pacific-coast-chems, backend/cloudflare) for anything it already does.",
        "- Use only facts given here or on their current site. Ask for anything missing. Do not invent reviews, numbers or claims.",
        "- Write like a person, with no em dashes.",
        "- Show a plan first, then build a local preview. Ask before pushing, deploying, sending email or changing DNS.",
      ].filter(Boolean).join("\n"));
      return L.join("\n").trim() + "\n";
    }

    function detailPage(view, id) {
      page(view, function () {
        var p = byId(id);
        if (!p) return notFound(view);
        $("#pageTitle").textContent = p.name;
        var c = clientOf(p), all = steps(p);
        var kv = [["Type", p.kind === "rebuild" ? "Rebuild" : "New website"], p.company ? ["Company", esc(p.company)] : null, p.current_url ? ["Current website", out(p.current_url)] : null, p.domain ? ["Domain", esc(p.domain)] : null, p.preview_url ? ["Preview", out(p.preview_url)] : null,
          p.repo ? ["GitHub repo", out("https://github.com/Luckygoats33/" + p.repo)] : null, p.options.indexOf("cart") >= 0 ? ["Store", p.platform === "shopify" ? "Shopify" : "CapraFlo store"] : null, p.target_date ? ["Target launch", esc(day(p.target_date))] : null,
          p.contact_name ? ["Contact", esc(p.contact_name)] : null, p.email ? ["Email", esc(p.email)] : null, p.phone ? ["Phone", esc(p.phone)] : null,
          Number(p.build_cents) ? ["Build price", esc(money(p.build_cents))] : null, Number(p.monthly_cents) ? ["Monthly price", esc(money(p.monthly_cents))] : null].filter(Boolean);
        var about = [["What they do", p.about], ["Customers", p.audience], ["Goal of the site", p.goals], ["Look and feel", p.style], ["Sites they like", p.inspiration], ["Pages", p.pages], ["Details about the options", p.option_notes], ["Internal notes", p.notes]].filter(function (x) { return x[1]; });
        view.innerHTML = '<p><a href="' + HOME[p.stage] + '">Back to ' + (p.stage === "dev" ? "Dev Sites" : p.stage === "live" ? "Live Sites" : "In Progress") + "</a></p>" +
          '<div class="card"><div class="sect"><div><p class="eyebrow">Now in ' + LABEL[p.stage] + '</p><div class="pj-name">' + esc(p.name) + "</div></div>" + moveSelect("project:" + p.id, p.name, p.stage) + '</div><div class="bl-acts"><button class="btn primary sm" type="button" id="pjBrief">Copy build brief</button><a class="btn sm" href="#/in-progress/' + esc(p.id) + '/edit">Edit project</a><button class="btn sm danger" type="button" id="pjDel">Delete</button></div>' +
          '<p class="muted pj-tip">To start building, copy the brief and paste it into a new Claude Code session.</p></div>' +
          '<div class="bl-cols"><div><div class="card"><div class="sect"><h2>Checklist</h2><span class="muted tnum" id="pjN">' + nDone(p) + " of " + all.length + " done</span></div>" + all.map(function (s) {
            var o = s[0].indexOf("opt:") === 0 ? opt(s[0].slice(4)) : null;
            return '<label class="bl-check pj-step"><input type="checkbox" data-k="' + esc(s[0]) + '"' + (p.done.indexOf(s[0]) >= 0 ? " checked" : "") + "><span>" + (o ? "Build: " : "") + esc(s[1]) + "</span>" + (o && toBuild(o, p.platform) ? '<em class="tag tag-n">Needs building</em>' : "") + "</label>";
          }).join("") + "</div>" + (about.length ? '<div class="card"><h2>About the project</h2>' + about.map(function (x) { return '<p class="eyebrow">' + esc(x[0]) + '</p><p class="bl-pre">' + esc(x[1]) + "</p>"; }).join("") + "</div>" : "") + "</div>" +
          '<div><div class="card"><h2>Details</h2><dl class="bl-kv">' + kv.map(function (r) { return "<dt>" + r[0] + "</dt><dd>" + r[1] + "</dd>"; }).join("") + "</dl></div>" +
          '<div class="card"><h2>Billing</h2>' + (c ? '<p>Client: <a href="#/clients/' + esc(c.id) + '">' + esc(c.name) + '</a></p><a class="btn sm" href="#/invoices/new?client=' + esc(c.id) + '">New invoice</a>' : '<p class="muted">Not set up as a billing client yet. Nothing is emailed when you do this.</p><button class="btn sm" type="button" id="pjClient">Set up billing client</button>') + "</div></div></div>";
        wireMoves(view);
        $$("[data-k]", view).forEach(function (i) {
          i.onchange = function () {
            var on = i.checked;
            i.disabled = true;
            ctx.api("/api/admin/projects", { method: "POST", body: { action: "project.check", id: p.id, key: i.getAttribute("data-k"), on: on } }).then(function (r) { p.done = r.done; i.disabled = false; var n = $("#pjN"); if (n) n.textContent = nDone(p) + " of " + all.length + " done"; })
              .catch(function (e) { i.checked = !on; i.disabled = false; fail(e); });
          };
        });
        $("#pjBrief").onclick = function () {
          var t = brief(p), show = function () { window.prompt("Copy the build brief", t); };
          if (navigator.clipboard) navigator.clipboard.writeText(t).then(function () { ctx.toast("Build brief copied"); }, show); else show();
        };
        $("#pjDel").onclick = function () {
          if (confirm("Delete the project " + p.name + "? This cannot be undone.\n\nThe website, GitHub repo, billing client and invoices are not touched.")) post({ action: "project.delete", id: p.id }).then(function () { ctx.toast("Project deleted"); location.hash = HOME[p.stage]; }).catch(fail);
        };
        var pc = $("#pjClient");
        if (pc) pc.onclick = function () { pc.disabled = true; post({ action: "project.client", id: p.id }).then(function () { ctx.toast("Billing client added"); ctx.route(); }).catch(function (e) { pc.disabled = false; fail(e); }); };
      });
    }

    function route(parts, view) {
      var id = decodeURIComponent(parts[1] || "");
      if (id === "new") return formPage(view, null);
      if (id && parts[2] === "edit") return formPage(view, id);
      return id ? detailPage(view, id) : listPage(view);
    }
    return { route: route, ready: ready, movedAway: movedAway, extraCard: extraCard, moveSelect: moveSelect, wireMoves: wireMoves };
  };
})(typeof window !== "undefined" ? window : globalThis);
