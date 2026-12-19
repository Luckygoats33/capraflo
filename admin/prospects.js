// CapraFlo Sites admin: Prospects (Oregon Coast contractor lead list). Owners only.
(function (root) {
  "use strict";
  root.CFProspects = function (o) {
    var api = o.api, toast = o.toast, R = o.R, $ = o.$, $$ = o.$$;
    var esc = R.esc;
    var API = String(o.apiBase || "").replace(/\/$/, "");
    var LIMIT = 50;
    var f = { q: "", county: "", trade: "", tier: "", site_status: "", outreach_status: "", sort: "tier_asc", page: 1 };
    var last = null;
    var seq = 0;
    var STATUSES = [["new", "New"], ["contacted", "Contacted"], ["replied", "Replied"], ["meeting", "Meeting"], ["won", "Won"], ["skip", "Skip"]];
    var TIERS = { 1: ["Tier 1", "No site / social only"], 2: ["Tier 2", "Broken / insecure / not mobile"], 3: ["Tier 3", "Outdated / leaking leads"], 4: ["Tier 4", "Solid"] };
    var SORTS = [["tier_asc", "Best prospects first (tier, score)"], ["reviews_desc", "Most reviews"], ["name_asc", "Business name A–Z"], ["city_asc", "City A–Z"]];

    function fmt(n) { return Number(n || 0).toLocaleString("en-US"); }
    function kpi(label, value, sub, tone) { return '<div class="kpi"><div class="kpi-l">' + (tone ? '<i class="tone tone-' + tone + '"></i>' : "") + esc(label) + '</div><div class="kpi-v tnum">' + fmt(value) + '</div><div class="kpi-s">' + esc(sub) + "</div></div>"; }
    function params(extra) {
      var p = new URLSearchParams();
      ["q", "county", "trade", "tier", "site_status", "outreach_status", "sort"].forEach(function (k) { if (f[k]) p.set(k, f[k]); });
      if (extra) Object.keys(extra).forEach(function (k) { p.set(k, extra[k]); });
      return p;
    }
    function load() { return api("/api/admin/prospects?" + params({ page: String(f.page), limit: String(LIMIT) }).toString()); }
    function token() { try { return sessionStorage.getItem("capraflo.session") || ""; } catch (e) { return ""; } }

    function opts(list, value, allLabel, labelFn) {
      return '<option value="">' + esc(allLabel) + "</option>" + (list || []).map(function (x) {
        var v = typeof x === "string" ? x : x.value;
        var lab = labelFn ? labelFn(x) : (typeof x === "string" ? x : x.value + (x.n != null ? " (" + fmt(x.n) + ")" : ""));
        return '<option value="' + esc(v) + '"' + (String(v) === String(value) ? " selected" : "") + ">" + esc(lab) + "</option>";
      }).join("");
    }
    function tierChips(sum) {
      var items = [["", "All", sum.total], ["1", "Tier 1", sum.tier1], ["2", "Tier 2", sum.tier2], ["3", "Tier 3", sum.tier3], ["4", "Tier 4", sum.tier4]];
      return '<div class="chipgroup" role="group" aria-label="Filter by tier"><span class="cg-l">Tier</span>' + items.map(function (x) {
        var on = f.tier === x[0];
        return '<button class="chip' + (on ? " on" : "") + '" data-pr-tier="' + x[0] + '" type="button" aria-pressed="' + on + '">' + x[1] + ' <span class="n">' + fmt(x[2]) + "</span></button>";
      }).join("") + "</div>";
    }
    function tierBadge(t) {
      return '<span class="pr-tier pr-t' + esc(t) + '" title="' + esc((TIERS[t] || ["", ""])[1]) + '">Tier ' + esc(t) + "</span>";
    }
    function safeUrl(u) { return /^https?:\/\//i.test(String(u || "")) ? String(u) : ""; }
    function host(u) { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return u; } }
    function issuePills(p) {
      var g = p.site_status_group || "";
      var cls = g === "No website found" ? "b-new" : g === "Social/directory only" ? "b-open" : g === "Live website" ? "b-sent" : g === "Broken / down / SSL error" ? "b-failed" : "b-private";
      var out = g ? '<span class="badge ' + cls + '">' + esc(g) + "</span>" : "";
      var iss = String(p.audit_issues || "").replace(/\s*\((https?:\/\/[^)]+)\)/g, "").replace(/\s{2,}/g, " ").trim();
      if (iss && iss !== "No issues found" && !/^none/i.test(iss)) {
        var short = iss.length > 120 ? iss.slice(0, 117) + "…" : iss;
        out += '<span class="pr-issues" title="' + esc(iss) + '">' + esc(short) + "</span>";
      } else if (p.site_status && g === "Live website") {
        out += '<span class="pr-issues">' + esc(p.site_status) + "</span>";
      }
      return out;
    }
    function statusSelect(p) {
      return '<select class="pr-status pr-s-' + esc(p.outreach_status) + '" data-pr-status="' + p.id + '" aria-label="Outreach status for ' + esc(p.business_name) + '">' + STATUSES.map(function (s) {
        return '<option value="' + s[0] + '"' + (s[0] === p.outreach_status ? " selected" : "") + ">" + s[1] + "</option>";
      }).join("") + "</select>";
    }
    function telHref(ph) { var d = String(ph || "").replace(/[^\d+]/g, ""); return d ? "tel:" + d : ""; }

    function row(p) {
      var site = safeUrl(p.website), fb = safeUrl(p.facebook_url);
      var web = site ? '<a class="pr-web" href="' + esc(site) + '" target="_blank" rel="noopener noreferrer">' + esc(host(site)) + "</a>"
        : fb ? '<a class="pr-web" href="' + esc(fb) + '" target="_blank" rel="noopener noreferrer">Facebook</a>'
        : '<span class="muted">No website</span>';
      var tel = telHref(p.phone);
      var phone = p.phone ? (tel ? '<a class="pr-tel" href="' + esc(tel) + '">' + esc(p.phone) + "</a>" : esc(p.phone)) : '<span class="muted">No phone</span>';
      if (p.email) phone += '<a class="dev-sub" href="mailto:' + esc(p.email) + '">' + esc(p.email) + "</a>";
      var reviews = p.review_count ? '<span class="dev-sub">' + (p.rating ? esc(p.rating) + "★ · " : "") + fmt(p.review_count) + (p.review_count === 1 ? " review" : " reviews") + "</span>" : "";
      var notes = String(p.notes || "").trim();
      return "<tr data-pr-row=\"" + p.id + "\">" +
        '<td data-label="Business"><span class="pr-name">' + esc(p.business_name) + "</span>" + (p.ccb_number ? '<span class="dev-sub mono">CCB ' + esc(p.ccb_number) + "</span>" : '<span class="dev-sub">No CCB # on file</span>') + reviews + "</td>" +
        '<td data-label="City / County"><span>' + esc(p.city || "—") + '</span><span class="dev-sub">' + esc(p.county || "") + (p.county ? " County" : "") + "</span></td>" +
        '<td data-label="Trade">' + esc(p.trade || "—") + "</td>" +
        '<td data-label="Tier">' + tierBadge(p.tier) + "</td>" +
        '<td data-label="Website" class="pr-webcell">' + web + '<span class="pr-pills">' + issuePills(p) + "</span></td>" +
        '<td data-label="Phone">' + phone + "</td>" +
        '<td data-label="Outreach">' + statusSelect(p) + "</td>" +
        '<td data-label="Notes"><button type="button" class="pr-note' + (notes ? " has" : "") + '" data-pr-notes="' + p.id + '" title="' + esc(notes || "Add notes") + '">' + (notes ? esc(notes.length > 60 ? notes.slice(0, 57) + "…" : notes) : "+ Add note") + "</button></td>" +
        "</tr>";
    }
    function table(list) {
      if (!list.length) return '<div class="empty"><p>No prospects match these filters.</p></div>';
      return '<table class="t pr-table"><thead><tr><th>Business</th><th>City / County</th><th>Trade</th><th>Tier</th><th>Website &amp; audit</th><th>Phone</th><th>Outreach</th><th>Notes</th></tr></thead><tbody>' + list.map(row).join("") + "</tbody></table>";
    }
    function pager(d) {
      var pages = d.pages || 1, page = d.page || 1;
      var from = d.total ? (page - 1) * d.limit + 1 : 0, to = Math.min(d.total, page * d.limit);
      return '<div class="pr-pager"><span class="muted tnum">' + (d.total ? fmt(from) + "–" + fmt(to) + " of " + fmt(d.total) : "0") + " prospects</span><span class=\"grow\"></span>" +
        '<button class="btn sm" type="button" data-pr-page="' + (page - 1) + '"' + (page <= 1 ? " disabled" : "") + ">Previous</button>" +
        '<span class="tnum pr-pg">Page ' + fmt(page) + " of " + fmt(pages) + "</span>" +
        '<button class="btn sm" type="button" data-pr-page="' + (page + 1) + '"' + (page >= pages ? " disabled" : "") + ">Next</button></div>";
    }

    function shell(d) {
      var s = d.summary || {}, fa = d.facets || {};
      return '<div class="kpis pr-kpis">' +
        kpi("Total prospects", s.total, "Oregon Coast contractors") +
        kpi("Tier 1", s.tier1, "No website or social only", "bad") +
        kpi("Tier 2", s.tier2, "Broken, insecure, not mobile", "warn") +
        kpi("Tier 3", s.tier3, "Outdated or leaking leads") +
        kpi("Tier 4", s.tier4, "Solid websites", "ok") +
        kpi("Contacted", s.contacted, fmt((s.replied || 0)) + " replied · " + fmt(s.meeting || 0) + " meeting") +
        kpi("Won", s.won, "Became clients", "ok") +
        '</div><section class="panel"><div class="toolbar pr-toolbar">' +
        '<div class="tb-row"><label class="search">' + (o.searchIcon || "") + '<input id="prQ" type="search" placeholder="Search business, city, county, phone, CCB #, website, issues, notes" aria-label="Search prospects" value="' + esc(f.q) + '" autocomplete="off" spellcheck="false"></label><span class="tb-sp"></span>' +
        '<button class="btn sm" type="button" id="prExport">Export CSV</button><button class="btn sm primary" type="button" id="prAdd">+ Add Prospect</button></div>' +
        '<div class="tb-row pr-filters">' +
        '<select id="prCounty" aria-label="County">' + opts(fa.counties, f.county, "All counties") + "</select>" +
        '<select id="prTrade" aria-label="Trade">' + opts(fa.trades, f.trade, "All trades") + "</select>" +
        '<select id="prSite" aria-label="Site status">' + opts(fa.site_statuses, f.site_status, "All site statuses") + "</select>" +
        '<select id="prOut" aria-label="Outreach status">' + opts(STATUSES.map(function (x) { return x[0]; }), f.outreach_status, "All outreach statuses", function (v) { return (STATUSES.find(function (x) { return x[0] === v; }) || [v, v])[1]; }) + "</select>" +
        '<select id="prSort" aria-label="Sort">' + SORTS.map(function (x) { return '<option value="' + x[0] + '"' + (f.sort === x[0] ? " selected" : "") + ">" + esc(x[1]) + "</option>"; }).join("") + "</select>" +
        '<button class="btn sm ghost" type="button" id="prClear">Clear filters</button></div>' +
        '<div class="tb-row">' + tierChips(s) + "</div></div>" +
        '<div class="tbl" id="prT">' + table(d.prospects || []) + "</div>" +
        '<div id="prP">' + pager(d) + "</div></section>";
    }

    function findRow(id) { return ((last && last.prospects) || []).find(function (p) { return String(p.id) === String(id); }); }

    function refreshTable(view) {
      var my = ++seq;
      return load().then(function (d) {
        if (my !== seq) return;
        last = d;
        var t = $("#prT", view), p = $("#prP", view);
        if (!t) { paint(view, d); return; }
        t.innerHTML = table(d.prospects || []);
        if (p) p.innerHTML = pager(d);
        wireRows(view); wirePager(view);
        o.setMeta(fmt(d.total) + (d.total === 1 ? " prospect" : " prospects") + " match");
      }).catch(function (e) { toast(e.message || String(e)); });
    }

    function dialog(title, html, okLabel, onSubmit) {
      var wrap = document.createElement("div");
      wrap.className = "bl-modal";
      wrap.innerHTML = '<form class="card bl-dlg" role="dialog" aria-modal="true" aria-label="' + esc(title) + '" novalidate><h2>' + esc(title) + "</h2>" + html +
        '<p class="bl-err" role="alert"></p><div class="row"><span class="grow"></span><button type="button" class="btn" data-x>Cancel</button><button type="submit" class="btn primary">' + esc(okLabel) + "</button></div></form>";
      document.body.appendChild(wrap);
      var form = wrap.querySelector("form"), lastEl = document.activeElement;
      function close() { wrap.remove(); document.removeEventListener("keydown", onKey); if (lastEl && lastEl.focus) lastEl.focus(); }
      function onKey(e) { if (e.key === "Escape") close(); }
      document.addEventListener("keydown", onKey);
      wrap.querySelector("[data-x]").onclick = close;
      wrap.addEventListener("mousedown", function (e) { if (e.target === wrap) close(); });
      var first = form.querySelector("input, textarea, select"); if (first) first.focus();
      form.onsubmit = function (e) {
        e.preventDefault();
        var btn = form.querySelector("[type=submit]"); btn.disabled = true;
        Promise.resolve(onSubmit(form)).then(function () { close(); }).catch(function (err) { form.querySelector(".bl-err").textContent = err.message || String(err); btn.disabled = false; });
      };
    }
    function field(label, name, value, type, attrs) {
      return '<label class="pr-f">' + esc(label) + '<input name="' + name + '" type="' + (type || "text") + '" value="' + esc(value || "") + '" ' + (attrs || "") + "></label>";
    }

    function notesDialog(view, id) {
      var p = findRow(id); if (!p) return;
      dialog("Notes · " + p.business_name,
        '<label class="pr-f">Notes<textarea name="notes" rows="6" maxlength="4000" placeholder="Call notes, follow-up date, who you spoke with…">' + esc(p.notes || "") + "</textarea></label>" +
        (p.pitch_hook ? '<p class="bl-note"><b>Pitch hook:</b> ' + esc(p.pitch_hook) + "</p>" : "") +
        '<div class="bl-g3 pr-edit"><label class="pr-f">Tier<select name="tier">' + [1, 2, 3, 4].map(function (t) { return '<option value="' + t + '"' + (Number(p.tier) === t ? " selected" : "") + ">Tier " + t + " · " + esc(TIERS[t][1]) + "</option>"; }).join("") + "</select></label>" +
        field("Phone", "phone", p.phone, "tel", 'maxlength="40"') + field("Email", "email", p.email, "email", 'maxlength="200"') + "</div>" +
        field("Website", "website", p.website, "url", 'maxlength="300" placeholder="https://"'),
        "Save", function (form) {
          var body = { notes: form.notes.value, tier: Number(form.tier.value), phone: form.phone.value.trim(), email: form.email.value.trim(), website: form.website.value.trim() };
          return api("/api/admin/prospects/" + id, { method: "PATCH", body: body }).then(function () { toast("Saved"); return refreshAll(view); });
        });
    }

    function addDialog(view, d) {
      var fa = (d && d.facets) || {};
      var counties = (fa.counties || []).map(function (c) { return '<option value="' + esc(c.value) + '">'; }).join("");
      var trades = (fa.trades || []).map(function (c) { return '<option value="' + esc(c.value) + '">'; }).join("");
      dialog("Add prospect",
        field("Business name", "business_name", "", "text", 'required maxlength="160"') +
        '<div class="bl-g3 pr-edit">' + field("CCB #", "ccb_number", "", "text", 'maxlength="40"') +
        '<label class="pr-f">Trade<input name="trade" list="prTrades" maxlength="120"><datalist id="prTrades">' + trades + "</datalist></label>" +
        '<label class="pr-f">Tier<select name="tier"><option value="1">Tier 1 · No site / social only</option><option value="2">Tier 2 · Broken / insecure</option><option value="3">Tier 3 · Outdated</option><option value="4">Tier 4 · Solid</option></select></label></div>' +
        '<div class="bl-g3 pr-edit">' + field("City", "city", "", "text", 'maxlength="80"') + '<label class="pr-f">County<input name="county" list="prCounties" maxlength="60"><datalist id="prCounties">' + counties + "</datalist></label>" + field("Phone", "phone", "", "tel", 'maxlength="40"') + "</div>" +
        '<div class="bl-g3 pr-edit">' + field("Email", "email", "", "email", 'maxlength="200"') + field("Website", "website", "", "url", 'maxlength="300" placeholder="https://"') + field("Facebook", "facebook_url", "", "url", 'maxlength="300" placeholder="https://facebook.com/…"') + "</div>" +
        '<label class="pr-f">Notes<textarea name="notes" rows="3" maxlength="4000"></textarea></label>',
        "Add prospect", function (form) {
          var body = {};
          ["business_name", "ccb_number", "trade", "city", "county", "phone", "email", "website", "facebook_url", "notes"].forEach(function (k) { body[k] = form[k].value.trim(); });
          body.tier = Number(form.tier.value);
          if (body.business_name.length < 2) return Promise.reject(new Error("Business name is required."));
          return api("/api/admin/prospects", { method: "POST", body: body }).then(function () { toast("Prospect added"); return refreshAll(view); });
        });
    }

    function exportCsv() {
      var btn = $("#prExport"); if (btn) btn.disabled = true;
      return fetch(API + "/api/admin/prospects/export?" + params().toString(), { headers: { authorization: "Bearer " + token() } }).then(function (res) {
        if (!res.ok) return res.json().catch(function () { return {}; }).then(function (d) { throw new Error(d.error || "Export failed"); });
        return res.blob();
      }).then(function (blob) {
        var a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "capraflo-prospects.csv";
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
        toast("CSV exported");
      }).catch(function (e) { toast(e.message || String(e)); }).then(function () { var b = $("#prExport"); if (b) b.disabled = false; });
    }

    function wireRows(view) {
      $$("[data-pr-status]", view).forEach(function (sel) {
        sel.onchange = function () {
          var id = sel.getAttribute("data-pr-status"), val = sel.value;
          sel.disabled = true;
          api("/api/admin/prospects/" + id, { method: "PATCH", body: { outreach_status: val } }).then(function (r) {
            var p = findRow(id); if (p && r.prospect) Object.assign(p, r.prospect);
            sel.className = "pr-status pr-s-" + val;
            toast("Marked " + ((STATUSES.find(function (s) { return s[0] === val; }) || [val, val])[1]).toLowerCase());
            if (last) { var keep = f.outreach_status; if (keep) return refreshAll(view); }
            return api("/api/admin/prospects?" + params({ page: "1", limit: "1" }).toString()).then(function (d) { if (last) { last.summary = d.summary; paintKpis(view, d.summary); } });
          }).catch(function (e) { toast(e.message || String(e)); if (last) refreshTable(view); }).then(function () { sel.disabled = false; });
        };
      });
      $$("[data-pr-notes]", view).forEach(function (b) { b.onclick = function () { notesDialog(view, b.getAttribute("data-pr-notes")); }; });
    }
    function paintKpis(view, s) {
      var k = $(".pr-kpis", view); if (!k || !s) return;
      var tmp = document.createElement("div"); tmp.innerHTML = '<div class="kpis pr-kpis">' +
        kpi("Total prospects", s.total, "Oregon Coast contractors") + kpi("Tier 1", s.tier1, "No website or social only", "bad") + kpi("Tier 2", s.tier2, "Broken, insecure, not mobile", "warn") +
        kpi("Tier 3", s.tier3, "Outdated or leaking leads") + kpi("Tier 4", s.tier4, "Solid websites", "ok") + kpi("Contacted", s.contacted, fmt(s.replied || 0) + " replied · " + fmt(s.meeting || 0) + " meeting") + kpi("Won", s.won, "Became clients", "ok") + "</div>";
      k.replaceWith(tmp.firstChild);
    }

    function wireShell(view) {
      var inp = $("#prQ", view), timer = null;
      if (inp) inp.oninput = function () { f.q = inp.value; f.page = 1; clearTimeout(timer); timer = setTimeout(function () { refreshTable(view); }, 250); };
      [["prCounty", "county"], ["prTrade", "trade"], ["prSite", "site_status"], ["prOut", "outreach_status"], ["prSort", "sort"]].forEach(function (x) {
        var el = $("#" + x[0], view);
        if (el) el.onchange = function () { f[x[1]] = el.value; f.page = 1; refreshTable(view); };
      });
      $$("[data-pr-tier]", view).forEach(function (b) { b.onclick = function () { f.tier = b.getAttribute("data-pr-tier"); f.page = 1; refreshAll(view); }; });
      var clr = $("#prClear", view);
      if (clr) clr.onclick = function () { f = { q: "", county: "", trade: "", tier: "", site_status: "", outreach_status: "", sort: "tier_asc", page: 1 }; refreshAll(view); };
      var ex = $("#prExport", view); if (ex) ex.onclick = exportCsv;
      var add = $("#prAdd", view); if (add) add.onclick = function () { addDialog(view, last); };
    }
    function wirePager(view) {
      $$("[data-pr-page]", view).forEach(function (b) {
        b.onclick = function () { f.page = Number(b.getAttribute("data-pr-page")) || 1; refreshTable(view).then(function () { var t = $("#prT", view); if (t) t.scrollIntoView({ block: "start", behavior: "smooth" }); }); };
      });
    }
    function paint(view, d) {
      view.innerHTML = shell(d);
      wireShell(view); wireRows(view); wirePager(view);
    }
    function refreshAll(view) {
      var my = ++seq;
      return load().then(function (d) {
        if (my !== seq || !/^#\/prospects/.test(location.hash)) return;
        last = d; f.page = d.page || 1;
        paint(view, d);
        o.setMeta(fmt(d.total) + (d.total === 1 ? " prospect" : " prospects") + " match");
      });
    }

    function render(view, actor) {
      view.className = "wide";
      if (!actor || !actor.isOwner) { view.innerHTML = '<section class="card"><p class="muted">Prospects are for CapraFlo owners only.</p></section>'; return Promise.resolve(); }
      o.setSub("Oregon Coast contractor lead list · Astoria to Brookings");
      if (o.demo) { view.innerHTML = '<section class="card"><p class="muted">Prospects load from the live admin API. Turn off demo mode to see them.</p></section>'; return Promise.resolve(); }
      if (!view.querySelector(".pr-kpis")) view.innerHTML = '<section class="card"><p class="muted">Loading prospects…</p></section>';
      return refreshAll(view).catch(function (e) {
        view.innerHTML = '<section class="card"><p class="muted">' + esc(e.message || "Could not load prospects.") + "</p></section>";
      });
    }
    return { render: render, refresh: render };
  };
})(typeof window !== "undefined" ? window : globalThis);
