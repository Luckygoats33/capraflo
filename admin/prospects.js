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

    var IC_PAGE = '<svg class="pr-ci" viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" focusable="false"><path d="M4 1.5h5.2L12.5 4.8V14.5H4z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><path d="M9 1.7V5h3.3M6 8h4.5M6 10.5h4.5" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>';
    var IC_FORM = '<svg class="pr-ci" viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" focusable="false"><rect x="2" y="3" width="12" height="10" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M4.8 6.3h6.4M4.8 8.6h6.4M4.8 10.8h3.2" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>';
    function emailsOf(p) { return String(p.email || "").split(/[,;\s]+/).map(function (x) { return x.trim(); }).filter(function (x) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x); }); }
    function contactCell(p) {
      var tel = telHref(p.phone), out = "";
      var em = emailsOf(p);
      var top = '';
      var EM = em.length ? '<a class="pr-mail" href="mailto:' + esc(em.join(",")) + '" title="' + esc(String(p.email)) + '">' + esc(em[0]) + (em.length > 1 ? " +" + (em.length - 1) : "") + "</a>" : '<span class="muted pr-none" title="No email on file">No email</span>';
      var fb = safeUrl(p.facebook_url);
      out += '<span class="pr-cline">';
      out += EM;
      if (fb) out += '<span class="pr-sep"> · </span><a class="pr-fb" href="' + esc(fb) + '" target="_blank" rel="noopener noreferrer" title="' + esc(fb) + '">Facebook</a>';
      out += "</span>";
      var cp = safeUrl(p.contact_page), cf = safeUrl(p.contact_form_url), links = [];
      if (cp) links.push('<a class="pr-cp" href="' + esc(cp) + '" target="_blank" rel="noopener noreferrer" title="Contact page: ' + esc(cp) + '" aria-label="Contact page">' + IC_PAGE + '</a>');
      if (cf && cf !== cp) links.push('<a class="pr-cf" href="' + esc(cf) + '" target="_blank" rel="noopener noreferrer" title="Contact form: ' + esc(cf) + '" aria-label="Contact form">' + IC_FORM + '</a>');
      top = '<span class="pr-cline pr-topline">' + (p.phone ? (tel ? '<a class="pr-tel" href="' + esc(tel) + '">' + esc(p.phone) + "</a>" : '<span class="pr-tel">' + esc(p.phone) + "</span>") : '<span class="muted pr-none">No phone</span>') +
        (links.length ? '<span class="pr-clinks">' + links.join('') + "</span>" : "") + "</span>";
      return top + out;
    }
    function issueLine(p) {
      var g = p.site_status_group || "";
      var cls = g === "No website found" ? "b-new" : g === "Social/directory only" ? "b-open" : g === "Live website" ? "b-sent" : g === "Broken / down / SSL error" ? "b-failed" : "b-private";
      var iss = String(p.audit_issues || "").replace(/\s*\((https?:\/\/[^)]+)\)/g, "").replace(/\s{2,}/g, " ").trim();
      var full = [p.site_status, iss].filter(Boolean).join(" · ");
      var SHORT = { "No website found": "No website", "Social/directory only": "Social only", "Live website": "Live site", "Broken / down / SSL error": "Broken / SSL", "Live (HTTP only or not mobile)": "HTTP / not mobile" };
      return { badge: g ? '<span class="badge ' + cls + '" title="' + esc(g + (p.site_status && p.site_status !== g ? " · " + p.site_status : "")) + '">' + esc(SHORT[g] || g) + "</span>" : "", issues: iss, full: full };
    }
    function row(p) {
      var site = safeUrl(p.website), fb = safeUrl(p.facebook_url);
      var web = site ? '<a class="pr-web" href="' + esc(site) + '" target="_blank" rel="noopener noreferrer" title="' + esc(site) + '">' + esc(host(site)) + "</a>"
        : fb ? '<a class="pr-web" href="' + esc(fb) + '" target="_blank" rel="noopener noreferrer">Facebook</a>'
        : '<span class="muted">No website</span>';
      var il = issueLine(p);
      var showIss = il.issues && il.issues !== "No issues found" && !/^none/i.test(il.issues);
      var meta = [p.ccb_number ? "CCB " + p.ccb_number : "No CCB #", p.review_count ? (p.rating ? p.rating + "★ · " : "") + fmt(p.review_count) + (p.review_count === 1 ? " review" : " reviews") : ""].filter(Boolean).join(" · ");
      var notes = String(p.notes || "").trim();
      var place = (p.city || "—") + (p.county ? " · " + p.county : "");
      var tradeShort = String(p.trade || "").split(" / ")[0] || "—";
      return "<tr data-pr-row=\"" + p.id + "\">" +
        '<td data-label="Business" class="pr-biz"><span class="pr-name" title="' + esc(p.business_name) + '">' + esc(p.business_name) + '</span><span class="pr-meta">' + esc(meta) + "</span></td>" +
        '<td data-label="City / County"><span class="pr-place" title="' + esc(place + (p.county ? " County" : "")) + '">' + esc(place) + "</span></td>" +
        '<td data-label="Trade"><span class="pr-trade" title="' + esc(p.trade || "") + '">' + esc(p.trade || "—") + "</span></td>" +
        '<td data-label="Tier">' + tierBadge(p.tier) + "</td>" +
        '<td data-label="Website" class="pr-webcell" title="' + esc(il.full) + '"><span class="pr-webrow">' + web + il.badge + "</span>" + (showIss ? '<span class="pr-issues">' + esc(il.issues) + "</span>" : "") + "</td>" +
        '<td data-label="Contact" class="pr-contact">' + contactCell(p) + "</td>" +
        '<td data-label="Outreach">' + statusSelect(p) + "</td>" +
        '<td data-label="Email / Notes"><div class="pr-acts"><button type="button" class="btn xs pr-email" data-pr-email="' + p.id + '" title="Create a draft email to ' + esc(p.business_name) + ' (nothing is sent)">Email</button>' +
        '<button type="button" class="pr-note' + (notes ? " has" : "") + '" data-pr-notes="' + p.id + '" title="' + esc(notes || "Add notes") + '">' + (notes ? esc(notes.length > 40 ? notes.slice(0, 37) + "…" : notes) : "Note") + "</button></div></td>" +
        "</tr>";
    }
    function table(list) {
      if (!list.length) return '<div class="empty"><p>No prospects match these filters.</p></div>';
      return '<table class="t pr-table"><thead><tr><th>Business</th><th>City / County</th><th>Trade</th><th>Tier</th><th>Website &amp; audit</th><th>Contact</th><th>Outreach</th><th>Email / Notes</th></tr></thead><tbody>' + list.map(row).join("") + "</tbody></table>";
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
        '</div><section class="panel pr-panel"><div class="toolbar pr-toolbar">' +
        '<div class="tb-row pr-bar pr-filters"><label class="search">' + (o.searchIcon || "") + '<input id="prQ" type="search" placeholder="Search business, city, county, phone, email, CCB #, website, issues, notes" aria-label="Search prospects" value="' + esc(f.q) + '" autocomplete="off" spellcheck="false"></label>' +
        '<select id="prCounty" aria-label="County">' + opts(fa.counties, f.county, "All counties") + "</select>" +
        '<select id="prTrade" aria-label="Trade">' + opts(fa.trades, f.trade, "All trades") + "</select>" +
        '<select id="prSite" aria-label="Site status">' + opts(fa.site_statuses, f.site_status, "All site statuses") + "</select>" +
        '<select id="prOut" aria-label="Outreach status">' + opts(STATUSES.map(function (x) { return x[0]; }), f.outreach_status, "All outreach statuses", function (v) { return (STATUSES.find(function (x) { return x[0] === v; }) || [v, v])[1]; }) + "</select>" +
        '<select id="prSort" aria-label="Sort">' + SORTS.map(function (x) { return '<option value="' + x[0] + '"' + (f.sort === x[0] ? " selected" : "") + ">" + esc(x[1]) + "</option>"; }).join("") + "</select>" +
        '<button class="btn sm ghost" type="button" id="prClear">Clear filters</button><span class="tb-sp"></span>' +
        '<button class="btn sm" type="button" id="prExport">Export CSV</button><button class="btn sm primary" type="button" id="prAdd">+ Add Prospect</button></div>' +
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

    // ---------- Email draft (never sends; Will reviews, edits, and sends from his own email app) ----------
    var AUDIT_URL = "https://capraflo.com/audit/";
    var TRADE_WORDS = { "Concrete / Masonry": "concrete and masonry", "Electrical": "electrical", "Excavation / Septic / Site": "excavation and septic", "General Contractor / Construction (trade not stated)": "construction", "General Contractor / Remodel / Building": "remodeling and building", "Gutters / Siding / Exteriors": "gutter and siding", "HVAC / Heating & Air": "heating and cooling", "Handyman / Home Repair": "handyman", "Landscaping / Tree Service": "landscaping and tree service", "Painting": "painting", "Plumbing": "plumbing", "Roofing": "roofing" };
    function tradeWords(t) { t = String(t || "").trim(); if (!t) return ""; return TRADE_WORDS[t] || t.toLowerCase(); }
    function hostOf2(u) { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return String(u || "").replace(/^https?:\/\//, "").replace(/\/.*$/, ""); } }
    function joinList(a) { return a.length <= 1 ? (a[0] || "") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]; }
    // Turn the stored audit findings into plain, friendly phrases. Only findings that were actually recorded are used.
    function issuePhrases(p) {
      var txt = String(p.audit_issues || "") + " ; " + String(p.site_status || "");
      var rules = [
        [/does not load|NXDOMAIN|no A\/AAAA|empty reply/i, "the site listed for you doesn't load"],
        [/Coming Soon|placeholder|parked|suspended|not published|SITE NOT FOUND|Site Currently Unavailable|HTTP 50\d/i, "the site listed for you is showing a placeholder, parked, or unavailable page"],
        [/certificate invalid|certificate is for|security warning/i, "browsers show a security warning because of the site's SSL certificate"],
        [/TLS error|HTTPS connection fails/i, "the secure (HTTPS) version of the site doesn't work"],
        [/plain HTTP only/i, "the site isn't served over a secure HTTPS connection"],
        [/HTTP does not redirect to HTTPS/i, "visitors who type the address without https aren't sent to the secure version"],
        [/no mobile viewport/i, "the site isn't set up to fit phone screens"],
        [/no tap-to-call/i, "there's no tap-to-call phone link on the homepage"],
        [/no contact\/quote form/i, "there's no quote or contact form on the homepage"],
        [/slow server response/i, "the site is slow to respond"],
        [/older\/template site builder/i, "it's built on an older site-builder template"],
        [/generic page title/i, "the page title is a generic \"Home\""],
        [/missing <title>/i, "the homepage has no page title"],
        [/no meta description/i, "there's no meta description for search results"],
        [/no H1 heading/i, "there's no main heading (H1) on the homepage"],
        [/table-based layout/i, "it uses an older table-based layout"],
        [/Flash content/i, "it still uses Flash content"],
        [/footer copyright year/i, "the footer copyright year is out of date"],
        [/blogspot|wixsite|free site-builder subdomain/i, "it's on a free site-builder address rather than your own domain"],
        [/\/contacts\/ URL returns/i, "the contact page link returns an error"]
      ];
      var out = [];
      rules.forEach(function (r) { if (r[0].test(txt) && out.indexOf(r[1]) < 0) out.push(r[1]); });
      // "isn't served over HTTPS" already covers the redirect note
      if (out.indexOf("the secure (HTTPS) version of the site doesn't work") >= 0) out = out.filter(function (x) { return x !== "the site isn't served over a secure HTTPS connection"; });
      if (out.indexOf("the site isn't served over a secure HTTPS connection") >= 0) out = out.filter(function (x) { return x !== "visitors who type the address without https aren't sent to the secure version"; });
      if (out.indexOf("the site listed for you doesn't load") >= 0) out = out.filter(function (x) { return !/placeholder/.test(x); });
      if (out.some(function (x) { return /doesn't load|placeholder/.test(x); })) out = out.filter(function (x) { return !/tap-to-call|quote or contact form|meta description|heading|copyright|page title/.test(x); });
      return out;
    }
    function situation(p) {
      var t = Number(p.tier), g = String(p.site_status_group || ""), st = String(p.site_status || "");
      if (t === 1) return /social|facebook|directory/i.test(g + " " + st) || (safeUrl(p.facebook_url) && !safeUrl(p.website)) ? "social" : "nosite";
      if (t === 2) return "broken";
      if (t === 3) return "outdated";
      return "solid";
    }
    function buildDraft(p) {
      var name = String(p.business_name || "your business").trim();
      var city = String(p.city || "").trim();
      var tw = tradeWords(p.trade);
      var where = city ? " in " + city : " on the Oregon Coast";
      var site = safeUrl(p.website), host = site ? hostOf2(site) : "";
      var fb = safeUrl(p.facebook_url);
      var kind = situation(p);
      var issues = issuePhrases(p);
      var subject, body = [];
      var searchFor = tw ? "search for " + tw + " help" + where : "search for a contractor" + where;
      body.push("Hi " + name + " team,");
      body.push("");
      if (kind === "nosite") {
        subject = "A website for " + name;
        body.push("I'm Will with CapraFlo. I build websites for contractors on the Oregon Coast, and I was looking up " + (tw ? tw + " businesses" : "contractors") + where + ".");
        body.push("");
        body.push("I couldn't find a website for " + name + ". That means people who " + searchFor + " don't have a site of yours where they can see your work or request a quote.");
        body.push("");
        body.push("I can put together a clean, mobile-friendly site for you with your services, photos of your work, your phone number up front, and an easy way to request a quote. If you'd like, I can send over a free check of how " + name + " shows up online: " + AUDIT_URL);
      } else if (kind === "social") {
        subject = "A website of your own for " + name;
        var fbWord = /group post/i.test(String(p.site_status)) ? "a Facebook group post" : /directory/i.test(String(p.site_status)) && !fb ? "a directory or social profile" : "a Facebook page";
        body.push("I'm Will with CapraFlo. I build websites for contractors on the Oregon Coast, and I came across " + name + where + ".");
        body.push("");
        body.push("It looks like " + fbWord + " is the main place people find you online" + (fb ? " (" + fb + ")" : "") + ". That's a good start, but a Facebook page doesn't give you a website you own that shows up well when people " + searchFor + ", or that captures quote requests in one place.");
        body.push("");
        body.push("I can build you a simple site you own, with your services, photos of your work, your phone number up front, and a quote request form, and link it with your Facebook page. If you'd like, I can send over a free check of how " + name + " shows up online: " + AUDIT_URL);
      } else if (kind === "broken") {
        subject = "Your website" + (host ? " (" + host + ")" : "") + "";
        body.push("I'm Will with CapraFlo. I build and fix websites for contractors on the Oregon Coast, and I was looking at " + (host ? host : "your website") + " for " + name + where + ".");
        body.push("");
        var hard = issues.filter(function (x) { return /doesn't load|placeholder/.test(x); });
        if (hard.length) {
          body.push("When I checked, " + joinList(hard) + ". Anyone who clicks through to see your work or ask for a quote hits a dead end.");
        } else if (issues.length) {
          body.push("When I checked, I noticed " + joinList(issues.slice(0, 4)) + ". That can make it harder for people on their phones to trust the site and get in touch.");
        } else {
          body.push("When I checked, the site had a problem loading or displaying properly (" + String(p.site_status || "see the free audit") + ").");
        }
        body.push("");
        body.push("I can help get it fixed or rebuild it so it loads securely, works well on phones, and makes it easy to call or request a quote. Here's a free check of the site if you want the details: " + AUDIT_URL);
      } else if (kind === "outdated") {
        subject = "A few website ideas for " + name;
        body.push("I'm Will with CapraFlo. I build and improve websites for contractors on the Oregon Coast, and I was looking at " + (host ? host : "your website") + " for " + name + where + ".");
        body.push("");
        if (issues.length) body.push("Your site is up and working, but I noticed " + joinList(issues.slice(0, 4)) + ". Small things like these can cost you calls and quote requests from people who are ready to hire.");
        else body.push("Your site is up and working, but a few things could make it easier for visitors to call or request a quote.");
        body.push("");
        body.push("I can help tighten those up without starting over. Here's a free check of the site if you'd like to see what I saw: " + AUDIT_URL);
      } else {
        subject = "Your website for " + name;
        body.push("I'm Will with CapraFlo. I build and improve websites for contractors on the Oregon Coast, and I came across " + (host ? host : "your website") + " for " + name + where + ".");
        body.push("");
        body.push("Your site looks to be in good shape. If you ever want a second set of eyes on ways to get more calls and quote requests from it, I'm happy to share a few ideas. You can also run a free check here: " + AUDIT_URL);
      }
      body.push("");
      body.push("Would you be open to a quick chat?");
      body.push("");
      body.push("Thanks,");
      body.push("Will Wiedenmann");
      body.push("CapraFlo · https://capraflo.com");
      var em = emailsOf(p);
      return { to: em.join(", "), subject: subject, body: body.join("\n"), kind: kind, facebook: fb, phone: p.phone || "" };
    }
    function mailtoHref(to, subject, body) {
      return "mailto:" + String(to || "").split(/,\s*/).map(encodeURIComponent).join(",") + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
    }
    function copyText(text, label) {
      function fallback() {
        var ta = document.createElement("textarea"); ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select(); var ok = false; try { ok = document.execCommand("copy"); } catch (e) {} ta.remove();
        toast(ok ? label + " copied" : "Couldn't copy. Select the text and copy it.");
      }
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { toast(label + " copied"); }, fallback);
      else fallback();
    }
    function emailDialog(id) {
      var p = findRow(id); if (!p) return;
      var d = buildDraft(p);
      var wrap = document.createElement("div");
      wrap.className = "bl-modal";
      var noEmail = !d.to;
      var alt = [];
      if (d.phone) alt.push("call " + esc(d.phone));
      if (d.facebook) alt.push('<a href="' + esc(d.facebook) + '" target="_blank" rel="noopener noreferrer">message them on Facebook</a>');
      var cf = safeUrl(p.contact_form_url), cp = safeUrl(p.contact_page);
      if (cf) alt.push('<a href="' + esc(cf) + '" target="_blank" rel="noopener noreferrer">use their contact form</a>');
      else if (cp) alt.push('<a href="' + esc(cp) + '" target="_blank" rel="noopener noreferrer">use their contact page</a>');
      var reach = [];
      if (d.phone) reach.push('<a href="tel:' + esc(String(d.phone).replace(/[^\d+]/g, "")) + '">' + esc(d.phone) + "</a>");
      if (d.facebook) reach.push('<a href="' + esc(d.facebook) + '" target="_blank" rel="noopener noreferrer">Facebook</a>');
      if (cp) reach.push('<a href="' + esc(cp) + '" target="_blank" rel="noopener noreferrer">Contact page</a>');
      if (cf && cf !== cp) reach.push('<a href="' + esc(cf) + '" target="_blank" rel="noopener noreferrer">Contact form</a>');
      wrap.innerHTML = '<form class="card bl-dlg pr-draft" role="dialog" aria-modal="true" aria-label="Email draft" novalidate onsubmit="return false"><h2>Email draft · ' + esc(p.business_name) + "</h2>" +
        '<p class="pr-draft-note">Draft only. Nothing is sent from here. Edit anything below, then open it in your email app or copy it.</p>' +
        '<div class="pr-to-row"><label class="pr-f">To<input name="to" type="text" value="' + esc(d.to) + '" placeholder="No email on file. Add one here" autocomplete="off" spellcheck="false"></label><button type="button" class="btn sm" data-copy="to" style="margin-bottom:10px">Copy</button></div>' +
        (noEmail ? '<p class="pr-noemail">No email on file for ' + esc(p.business_name) + ". The draft is ready below" + (alt.length ? "; you could also " + alt.join(" or ") : "") + ".</p>" : "") +
        (!noEmail && reach.length ? '<p class="pr-draft-note pr-reach">Other ways to reach them: ' + reach.join(" · ") + "</p>" : "") +
        '<div class="pr-subj-row"><label class="pr-f">Subject<input name="subject" type="text" value="' + esc(d.subject) + '" maxlength="200"></label><button type="button" class="btn sm" data-copy="subject" style="margin-bottom:10px">Copy subject</button></div>' +
        '<label class="pr-f">Message<textarea name="body" rows="14">' + esc(d.body) + "</textarea></label>" +
        '<div class="row"><button type="button" class="btn sm" data-copy="body">Copy body</button><button type="button" class="btn sm" data-copy="all">Copy all</button><span class="grow"></span>' +
        '<button type="button" class="btn" data-x>Close</button><a class="btn primary" data-mailto href="' + esc(mailtoHref(d.to, d.subject, d.body)) + '">Open in email app</a></div></form>';
      document.body.appendChild(wrap);
      var form = wrap.querySelector("form"), lastEl = document.activeElement;
      function close() { wrap.remove(); document.removeEventListener("keydown", onKey); if (lastEl && lastEl.focus) lastEl.focus(); }
      function onKey(e) { if (e.key === "Escape") close(); }
      document.addEventListener("keydown", onKey);
      wrap.querySelector("[data-x]").onclick = close;
      wrap.addEventListener("mousedown", function (e) { if (e.target === wrap) close(); });
      function sync() { wrap.querySelector("[data-mailto]").href = mailtoHref(form.to.value.trim(), form.subject.value, form.body.value); }
      ["to", "subject", "body"].forEach(function (n) { form[n].addEventListener("input", sync); });
      wrap.querySelectorAll("[data-copy]").forEach(function (b) {
        b.onclick = function () {
          var k = b.getAttribute("data-copy");
          if (k === "all") copyText("To: " + form.to.value.trim() + "\nSubject: " + form.subject.value + "\n\n" + form.body.value, "Draft");
          else copyText(form[k].value, k === "to" ? "Recipient" : k === "subject" ? "Subject" : "Body");
        };
      });
      form.subject.focus();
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
      $$("[data-pr-email]", view).forEach(function (b) { b.onclick = function () { emailDialog(b.getAttribute("data-pr-email")); }; });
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
