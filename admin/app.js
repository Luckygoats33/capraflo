// CapraFlo Sites admin. One hub for every client site. Owner switches sites; a client is locked to theirs.
(function () {
  "use strict";
  var C = window.CAPRAFLO_SITES || {};
  var S = window.CFScope;
  var R = window.CFRender;
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var params = new URLSearchParams(location.search);
  var demoFlag = params.get("demo");
  var API = String(C.API_BASE_URL || "").replace(/\/$/, "");
  var DEMO = !API || demoFlag != null;
  var SESSION_KEY = "capraflo.session";

  var state = { settingsData: null, devTab: "active", devSites: null, devMsg: "", actor: null, sites: [], leads: [], subscribers: [], templates: [], log: [], settings: [], team: [], requests: [], active: "all", token: "" };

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

  function paintShell(title) {
    var model = S.switcherModel(state.actor, sitesWithUnread(), state.actor && state.actor.isOwner ? state.active : state.active);
    state.active = model.activeId || state.active;
    $("#pageTitle").textContent = title;
    $("#switcher").innerHTML = R.renderSwitcher(model);
    $("#nav").innerHTML = R.renderNav(S.navItems(state.actor), (location.hash || "#/overview").split("/")[1] || "overview");
    $("#whoami").textContent = state.actor ? state.actor.email + (state.actor.isOwner ? " · owner" : "") : "";
    var sw = $("#siteSwitcher");
    if (sw) sw.onchange = function () { state.active = sw.value; route(); };
    $("#app").classList.remove("hidden");
    $("#login").classList.add("hidden");
  }

  function route() {
    if (!state.actor) return;
    var parts = (location.hash || "#/overview").replace(/^#\/?/, "").split("/");
    var name = parts[0] || "overview";
    var id = decodeURIComponent(parts[1] || "");
    if ((name === "sites" || name === "dev-sites") && !state.actor.isOwner) name = "overview";
    var titles = { overview: "Overview", leads: "Leads", subscribers: "Subscribers", templates: "Templates", "email-log": "Email log", settings: "Settings", team: "Team", sites: "Live Sites", "dev-sites": "Dev Sites" };
    paintShell(titles[name] || "CapraFlo");
    var view = $("#view");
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
    else if (name === "sites") sites(view);
    else if (name === "dev-sites") devSites(view);
    else overview(view);
    setNav(false);
  }

  function overview(view) {
    var rows = state.actor.isOwner && state.active === "all" ? state.sites : state.sites.filter(function (s) { return s.id === state.active; });
    view.innerHTML = '<div class="grid g3">' + rows.map(function (s) {
      var n = unreadFor(s.id);
      var h = s.health || {};
      var status = s.status || (DEMO ? "live" : "");
      var spam = s.spam_total != null ? s.spam_total : state.leads.filter(function (l) { return l.site_id === s.id && l.status === "spam"; }).length;
      var total = s.lead_total != null ? s.lead_total : state.leads.filter(function (l) { return l.site_id === s.id; }).length;
      return '<div class="card stat site-card"><div class="name"><a href="#/sites/' + R.esc(s.id) + '">' + R.esc(s.name) + '</a></div><div class="tagrow">' + (status ? R.badge(status) : "") + (h.api_ok === false ? "" : "") + (s.kind === "commerce" ? R.badge("storefront") : "") + '</div>' +
        '<div class="nums"><div><b>' + n + "</b><span>new leads</span></div><div><b>" + total + "</b><span>total</span></div><div><b>" + spam + "</b><span>spam held</span></div></div>" +
        '<div class="muted">API ' + (h.api_status != null ? R.esc(h.api_status) : "–") + " · preview " + (h.preview_status != null ? R.esc(h.preview_status) : "–") + " · domain " + (h.domain_status != null ? R.esc(h.domain_status) : "–") + "</div>" +
        '<div class="links"><a href="#/sites/' + R.esc(s.id) + '">Backend</a><a href="#/leads" data-jump="' + R.esc(s.id) + '">Leads</a>' + (s.preview_url ? '<a href="' + R.esc(s.preview_url) + '" target="_blank" rel="noopener">Preview</a>' : "") + '<a href="https://' + R.esc(s.domain) + '" target="_blank" rel="noopener">' + R.esc(s.domain) + "</a></div></div>";
    }).join("") + "</div>" + (state.actor.isOwner ? '<p class="muted">All sites use the same admin at capraflo.com/admin/. Pick a site in the switcher to work inside it. Your GitHub dev sites are on the Dev Sites tab.</p>' : '<p class="muted">You are signed in to ' + R.esc(siteName(state.active)) + " only.</p>");
    $$("[data-jump]").forEach(function (a) {
      a.onclick = function () { if (state.actor.isOwner) state.active = a.getAttribute("data-jump"); };
    });
  }

  function leads(view) {
    var rows = scoped(state.leads);
    var q = "";
    view.innerHTML = '<div class="card"><div class="filters"><input id="lq" type="search" placeholder="Search leads" aria-label="Search leads"><select id="ls" aria-label="Status"><option value="">All statuses</option><option>new</option><option>open</option><option>replied</option><option>closed</option><option>spam</option></select></div><div id="ll"></div></div>';
    function draw() {
      var status = $("#ls").value;
      var list = rows.filter(function (r) {
        return (!status || r.status === status) && (!q || (r.name + r.email + r.message + r.topic).toLowerCase().indexOf(q) >= 0);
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
    view.innerHTML = '<p><a href="#/leads">Back to leads</a></p><div class="card"><h2>' + R.esc(lead.topic || "General") + "</h2><p>" + R.esc(lead.name || "") + " · <a href=\"mailto:" + R.esc(lead.email) + "\">" + R.esc(lead.email) + "</a></p><p>" + R.badge(lead.status) + " · " + R.esc(siteName(lead.site_id)) + " · " + R.esc(dt(lead.created_at)) + "</p><div class=\"pre\">" + R.esc(lead.message) + "</div>" +
      '<label>Status<select id="st">' + ["new", "open", "replied", "closed", "spam"].map(function (s) { return '<option' + (s === lead.status ? " selected" : "") + ">" + s + "</option>"; }).join("") + "</select></label>" +
      '<label>Internal notes<textarea id="notes">' + R.esc(lead.notes || "") + "</textarea></label>" +
      '<div class="row"><button class="btn primary" id="saveLead" type="button">Save</button><button class="btn" id="arc" type="button">' + (lead.archived ? "Unarchive" : "Archive") + "</button></div></div>" +
      '<div class="card"><h2>Reply</h2><p class="muted">Replies are logged and the lead is marked replied.</p><label>Message<textarea id="reply"></textarea></label><button class="btn primary" id="sendReply" type="button">Send reply</button>' +
      (lead.replied_at ? '<p class="muted">Last reply ' + R.esc(dt(lead.replied_at)) + " by " + R.esc(lead.replied_by || "") + " · " + (lead.reply_count || 0) + " sent</p>" : "") + "</div>";
    $("#saveLead").onclick = function () { act({ action: "leads.update", site_id: lead.site_id, id: lead.id, status: $("#st").value, notes: $("#notes").value }); };
    $("#arc").onclick = function () { act({ action: "leads.archive", site_id: lead.site_id, id: lead.id, archived: !lead.archived }); };
    $("#sendReply").onclick = function () { act({ action: "leads.reply", site_id: lead.site_id, id: lead.id, reply: $("#reply").value }); };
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

  function sites(view) {
    var list = state.actor.isOwner ? state.sites : state.sites.filter(function (s) { return s.id === state.active; });
    view.innerHTML = '<p class="muted">Every Cloudflare-hosted client site. Open a site to see its backend, or jump straight to its admin login.</p><div class="grid g2">' + list.map(function (s) {
      var h = s.health || {};
      return '<div class="card site-card"><div class="name"><a href="#/sites/' + R.esc(s.id) + '">' + R.esc(s.name) + '</a></div><div class="domainline"><a href="' + R.esc(s.live_url) + '" target="_blank" rel="noopener">' + R.esc(s.live_url.replace(/^https?:\/\//, "").replace(/\/$/, "")) + ' ↗</a></div><div class="tagrow">' + R.badge(s.status || "live") + (s.kind === "commerce" ? R.badge("storefront") : "") + '<span class="badge b-open">' + R.esc(s.kind === "pages-fn" ? "Pages Functions" : s.kind === "commerce" ? "Worker + D1 store" : "Worker + D1") + '</span></div>' +
        '<div class="nums"><div><b>' + (s.new_leads || 0) + '</b><span>new leads</span></div><div><b>' + (s.lead_total != null ? s.lead_total : 0) + '</b><span>total</span></div><div><b>' + (s.spam_total || 0) + '</b><span>spam held</span></div></div>' +
        '<div class="muted">API ' + R.esc(h.api_status != null ? h.api_status : "–") + " · preview " + R.esc(h.preview_status != null ? h.preview_status : "–") + " · domain " + R.esc(h.domain_status != null ? h.domain_status : "–") + '</div>' +
        hostPills(s.hosting) + '<div class="actions"><a class="btn primary sm" target="_blank" rel="noopener" href="' + R.esc(s.live_url) + '" title="Opens the real live domain">Live Site</a><a class="btn sm" href="#/sites/' + R.esc(s.id) + '">Backend Details</a>' + adminBtn(s.admin_login_url, false) + (s.preview_url ? '<a class="btn sm" target="_blank" rel="noopener" href="' + R.esc(s.preview_url) + '">Preview</a>' : "") + "</div></div>";
    }).join("") + "</div>";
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
    if (!h) return '<div class="pillrow"><span class="badge">Host: checking…</span></div>';
    var cls = h.on_cloudflare ? "b-hcf" : (h.on_kinsta ? "b-hold" : "");
    return '<div class="pillrow hostrow" title="Live DNS-over-HTTPS lookup of ' + R.esc(h.domain) + ' at ' + R.esc(h.checked_at || "") + '"><span class="badge ' + cls + '">Host: ' + R.esc(h.web_host) + '</span><span class="badge">DNS: ' + R.esc(h.dns_host) + "</span></div>";
  }
  function link(url, text) { return '<a href="' + R.esc(url) + '" target="_blank" rel="noopener">' + R.esc(text || url) + "</a>"; }

  function siteDetail(view, id) {
    var s = state.sites.find(function (x) { return x.id === id; });
    if (!s) { view.innerHTML = '<p class="muted">That site is not on your account.</p>'; return; }
    $("#pageTitle").textContent = s.name;
    view.innerHTML = '<p><a href="#/sites">Back to Live Sites</a></p><div class="card"><p class="muted">Reading ' + R.esc(s.name) + " live from Cloudflare…</p></div>";
    api("/api/admin/site-detail?site_id=" + encodeURIComponent(id)).then(function (d) { drawSiteDetail(view, d); }).catch(function (e) { view.innerHTML = '<p><a href="#/sites">Back to Live Sites</a></p><div class="card"><p class="muted">' + R.esc(e.message || "Could not load this site.") + "</p></div>"; });
  }

  function trackRows(t) {
    return t.essential.map(function (e) { return e; });
  }

  function drawSiteDetail(view, d) {
    var s = d.site, hs = d.hosting, em = d.email, an = d.analytics, cm = d.commerce, q = d.quick, h = s.health || {};
    var own = q.own_admin && q.own_admin.exists;
    var out = '<p><a href="#/sites">Back to Live Sites</a></p><div class="card site-card"><div class="sect"><div><p class="eyebrow">Site backend</p><div class="name">' + R.esc(s.name) + '</div></div><div class="tagrow">' + R.badge(s.status) + "</div></div>" +
      hostPills(d.hosting_live) + '<div class="actions"><a class="btn primary" target="_blank" rel="noopener" href="' + R.esc(q.live_url) + '">Live Site</a>' + adminBtn(own ? q.own_admin.url : q.admin_login_url, true) + '<a class="btn" target="_blank" rel="noopener" href="' + R.esc(q.preview_url) + '">Preview</a><a class="btn" href="' + R.esc(q.settings_hash) + '">Settings</a></div>' +
      (own || q.admin_login_url ? "" : '<p class="muted">This site has no separate /admin/ yet. Its repo is separate, so nothing was added there. Leads and settings are still available in this backend.</p>') + "</div>";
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
    loadDevSites(false).then(function () { drawDevSites(view); }).catch(function (e) { view.innerHTML = '<div class="card"><p class="muted">' + R.esc(e.message || "Could not load dev sites.") + "</p></div>"; });
  }

  function setDevState(view, d, action) {
    if (action === "delete" && !confirm("Remove " + d.name + " from Dev Sites? This only removes it from the admin portal and does NOT delete the GitHub repo.")) return;
    var done = function () { d.state = action === "archive" ? "archived" : action === "restore" ? "active" : "deleted"; if (action === "delete") state.devSites = state.devSites.filter(function (x) { return x.repo !== d.repo; }); toast(action === "archive" ? "Archived" : action === "restore" ? "Restored" : "Removed from Dev Sites"); drawDevSites(view); };
    if (DEMO) { done(); return; }
    api("/api/admin/dev-sites/state", { method: "POST", body: { repo: d.repo, action: action } }).then(done).catch(function (e) { toast(e.message || String(e)); });
  }

  function drawDevSites(view) {
    var all = state.devSites || [];
    var tab = state.devTab || "active";
    var q = "", kind = "", vis = "";
    var active = all.filter(function (d) { return d.state !== "archived"; }), archived = all.filter(function (d) { return d.state === "archived"; });
    var list = tab === "archived" ? archived : active;
    var counts = { total: active.length, custom: active.filter(function (d) { return d.kind === "custom-domain"; }).length, pages: active.filter(function (d) { return d.kind === "github-pages"; }).length };
    view.innerHTML = '<div class="grid g3"><div class="card stat"><div class="l">GitHub sites</div><div class="v">' + counts.total + '</div><div class="muted">active under Luckygoats33</div></div><div class="card stat"><div class="l">Custom domains</div><div class="v">' + counts.custom + '</div><div class="muted">live on their own domain</div></div><div class="card stat"><div class="l">GitHub Pages</div><div class="v">' + counts.pages + '</div><div class="muted">github.io previews</div></div></div>' +
      '<div class="card"><div class="chips"><button class="chip' + (tab === "active" ? " on" : "") + '" data-tab="active" type="button">Active (' + active.length + ')</button><button class="chip' + (tab === "archived" ? " on" : "") + '" data-tab="archived" type="button">Archived (' + archived.length + ')</button></div>' +
      '<div class="filters"><input id="dq" type="search" placeholder="Search name, repo or domain" aria-label="Search dev sites"><select id="dk" aria-label="Type"><option value="">All types</option><option value="custom-domain">Custom domain</option><option value="github-pages">GitHub Pages</option><option value="cloudflare-pages">Cloudflare Pages</option><option value="external">External host</option><option value="repo-only">Repo only</option></select><select id="dv" aria-label="Visibility"><option value="">Public + private</option><option value="public">Public</option><option value="private">Private</option></select><button class="btn sm" id="dr" type="button">Refresh</button></div><p class="muted" id="dm">' + R.esc(state.devMsg || "") + '</p><div id="dl"></div></div>';
    function draw() {
      var rows = R.filterDevSites(list, q, kind, vis);
      $("#dl").innerHTML = rows.length ? '<table class="t"><thead><tr><th>Site</th><th>Live preview</th><th>Type</th><th>Status</th><th>Updated</th><th>Links &amp; actions</th></tr></thead><tbody>' + rows.map(function (d) {
        var title = d.live_url ? '<a class="dev-name" href="' + R.esc(d.live_url) + '" target="_blank" rel="noopener">' + R.esc(d.name) + "</a>" : '<span class="dev-name">' + R.esc(d.name) + "</span>";
        var live = d.live_url ? '<a class="btn primary sm" href="' + R.esc(d.live_url) + '" target="_blank" rel="noopener">Live Preview</a><span class="dev-sub">' + R.esc(d.live_url.replace(/^https?:\/\//, "").replace(/\/$/, "")) + "</span>" : '<span class="badge b-repo-only">Repo only (no preview)</span>';
        var acts = '<a class="btn sm" href="' + R.esc(d.repo_url) + '" target="_blank" rel="noopener">GitHub Repo</a> ' + (tab === "archived" ? '<button class="btn sm" data-act="restore" data-repo="' + R.esc(d.repo) + '" type="button">Restore</button> ' : '<button class="btn sm" data-act="archive" data-repo="' + R.esc(d.repo) + '" type="button">Archive</button> ') + '<button class="btn sm danger" data-act="delete" data-repo="' + R.esc(d.repo) + '" type="button">Delete</button>';
        return '<tr><td data-label="Site">' + title + '<span class="dev-sub">' + R.esc(d.repo) + (d.in_cloudflare_tab ? " · also on Live Sites tab" : "") + '</span></td><td data-label="Live preview">' + live + '</td><td data-label="Type">' + R.kindBadge(d.kind) + (d.private ? " " + R.badge("private") : "") + '</td><td data-label="Status">' + (d.live_url ? R.httpBadge(d.http_status) : "") + '</td><td data-label="Updated" title="' + R.esc(dt(d.pushed_at)) + '">' + R.esc(R.ago(d.pushed_at)) + '<br><span class="muted">' + R.esc(dt(d.pushed_at)) + '</span></td><td data-label="Actions"><div class="actions" style="margin:0">' + acts + "</div></td></tr>";
      }).join("") + "</tbody></table>" : '<p class="muted">' + (tab === "archived" ? "Nothing archived." : "No sites match.") + "</p>";
      $$("[data-act]", view).forEach(function (b) { b.onclick = function () { var d = all.find(function (x) { return x.repo === b.getAttribute("data-repo"); }); if (d) setDevState(view, d, b.getAttribute("data-act")); }; });
    }
    $$("[data-tab]", view).forEach(function (c) { c.onclick = function () { state.devTab = c.getAttribute("data-tab"); drawDevSites(view); }; });
    $("#dq").oninput = function () { q = $("#dq").value; draw(); };
    $("#dk").onchange = function () { kind = $("#dk").value; draw(); };
    $("#dv").onchange = function () { vis = $("#dv").value; draw(); };
    $("#dr").onclick = function () { $("#dm").textContent = "Refreshing…"; loadDevSites(true).then(function () { drawDevSites(view); }).catch(function (e) { toast(e.message || String(e)); }); };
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
      return { id: d[0], name: d[1], domain: d[2], brand_color: d[3], is_active: true, admin_url: S.HUB_ADMIN_URL, email_from: "noreply@" + d[2], notify_email: "leads@" + d[2], notify_cc: [], allowed_origins: ["https://" + d[2], "https://www." + d[2], S.HUB_ORIGIN, S.HUB_ORIGIN_WWW] };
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
