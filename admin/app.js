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

  var state = { devSites: null, devMsg: "", actor: null, sites: [], leads: [], subscribers: [], templates: [], log: [], settings: [], team: [], requests: [], active: "all", token: "" };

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
    var titles = { overview: "Overview", leads: "Leads", subscribers: "Subscribers", templates: "Templates", "email-log": "Email log", settings: "Settings", team: "Team", sites: "Sites", "dev-sites": "Dev Sites" };
    paintShell(titles[name] || "CapraFlo");
    var view = $("#view");
    if (name === "leads" && id) leadDetail(id);
    else if (name === "templates" && id) templateEditor(id);
    else if (name === "overview") overview(view);
    else if (name === "leads") leads(view);
    else if (name === "subscribers") subscribers(view);
    else if (name === "templates") templates(view);
    else if (name === "email-log") emailLog(view);
    else if (name === "settings") settings(view);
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
      return '<div class="card stat site-card"><div class="name">' + R.esc(s.name) + '</div><div class="tagrow">' + (status ? R.badge(status) : "") + (h.api_ok === false ? "" : "") + (s.kind === "commerce" ? R.badge("storefront") : "") + '</div>' +
        '<div class="nums"><div><b>' + n + "</b><span>new leads</span></div><div><b>" + total + "</b><span>total</span></div><div><b>" + spam + "</b><span>spam held</span></div></div>" +
        '<div class="muted">API ' + (h.api_status != null ? R.esc(h.api_status) : "–") + " · preview " + (h.preview_status != null ? R.esc(h.preview_status) : "–") + " · domain " + (h.domain_status != null ? R.esc(h.domain_status) : "–") + "</div>" +
        '<div class="links"><a href="#/leads" data-jump="' + R.esc(s.id) + '">Leads</a>' + (s.preview_url ? '<a href="' + R.esc(s.preview_url) + '" target="_blank" rel="noopener">Preview</a>' : "") + '<a href="https://' + R.esc(s.domain) + '" target="_blank" rel="noopener">' + R.esc(s.domain) + "</a></div></div>";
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

  function settings(view) {
    var rows = scoped(state.settings).filter(function (s) { return s.key !== "email_layout_html"; });
    var siteId = activeSiteId();
    view.innerHTML = '<div class="card"><h2>Site settings</h2>' + (siteId ? "" : '<p class="muted">Choose one site to edit settings. The email layout is edited with its template variables on the Templates screen.</p>') +
      (rows.length ? '<table class="t"><thead><tr><th>Key</th><th>Value</th></tr></thead><tbody>' + rows.map(function (s) {
        return "<tr><td data-label=\"Key\">" + R.esc(s.key) + "</td><td data-label=\"Value\">" + (s.readonly ? R.esc(s.value) : "<input data-set=\"" + R.esc(s.site_id) + ":" + R.esc(s.key) + "\" value=\"" + R.esc(s.value) + "\">") + "</td></tr>";
      }).join("") + "</tbody></table>" : "") +
      (siteId && state.actor && !staffLocked() && rows.some(function (s) { return !s.readonly; }) ? '<div class="row"><button class="btn primary" id="saveSet" type="button">Save settings</button></div>' : "") + "</div>";
    var btn = $("#saveSet");
    if (btn) btn.onclick = function () {
      $$("[data-set]").forEach(function (input) {
        var bits = input.getAttribute("data-set").split(":");
        act({ action: "settings.set", site_id: bits[0], key: bits[1], value: input.value }, true);
      });
      toast("Settings saved");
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
    if (!state.actor.isOwner) { view.innerHTML = ""; return; }
    view.innerHTML = '<div class="card"><p class="muted">Every site’s admin address stays <b>https://capraflo.com/admin/</b>. Hub origins stay on the allow list so this portal can call the admin functions.</p><table class="t"><thead><tr><th>Site</th><th>Domain</th><th>From</th><th>Notify</th><th>Status</th></tr></thead><tbody>' + state.sites.map(function (s) {
      return "<tr><td data-label=\"Site\"><b>" + R.esc(s.name) + "</b><br><span class=\"muted\">" + R.esc(s.id) + "</span></td><td data-label=\"Domain\"><input data-f=\"domain\" data-id=\"" + R.esc(s.id) + "\" value=\"" + R.esc(s.domain) + "\"></td><td data-label=\"From\"><input data-f=\"email_from\" data-id=\"" + R.esc(s.id) + "\" value=\"" + R.esc(s.email_from) + "\"></td><td data-label=\"Notify\"><input data-f=\"notify_email\" data-id=\"" + R.esc(s.id) + "\" value=\"" + R.esc(s.notify_email) + "\"></td><td data-label=\"Status\">" + R.badge(s.status || (s.is_active ? "live" : "off")) + (s.preview_url ? '<br><a href="' + R.esc(s.preview_url) + '" target="_blank" rel="noopener">Preview</a>' : "") + "</td></tr>";
    }).join("") + '</tbody></table><button class="btn primary" id="saveSites" type="button">Save sites</button></div>';
    $("#saveSites").onclick = function () {
      state.sites.forEach(function (s) {
        var patch = { action: "sites.update", site_id: s.id, allowed_origins: s.allowed_origins, notify_cc: s.notify_cc || [] };
        $$('[data-id="' + s.id + '"]').forEach(function (input) { patch[input.getAttribute("data-f")] = input.value; });
        act(patch, true);
      });
      toast("Sites saved");
    };
  }

  function loadDevSites(force) {
    if (DEMO) {
      state.devSites = [
        { repo: "cats-meow-rescue", name: "Cat's Meow Cat Rescue", repo_url: "https://github.com/Luckygoats33/cats-meow-rescue", live_url: "https://luckygoats33.github.io/cats-meow-rescue/", kind: "github-pages", private: false, pushed_at: new Date().toISOString(), http_status: 200 },
        { repo: "callunc", name: "Call Unc Cards", repo_url: "https://github.com/Luckygoats33/callunc", live_url: "https://cards.callunc.com/", custom_domain: "cards.callunc.com", kind: "custom-domain", private: false, pushed_at: new Date().toISOString(), http_status: 200 },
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

  function drawDevSites(view) {
    var list = state.devSites || [];
    var q = "", kind = "", vis = "";
    var counts = { total: list.length, custom: list.filter(function (d) { return d.kind === "custom-domain"; }).length, pages: list.filter(function (d) { return d.kind === "github-pages"; }).length };
    view.innerHTML = '<div class="grid g3"><div class="card stat"><div class="l">GitHub sites</div><div class="v">' + counts.total + '</div><div class="muted">under Luckygoats33</div></div><div class="card stat"><div class="l">Custom domains</div><div class="v">' + counts.custom + '</div><div class="muted">live on their own domain</div></div><div class="card stat"><div class="l">GitHub Pages</div><div class="v">' + counts.pages + '</div><div class="muted">github.io previews</div></div></div>' +
      '<div class="card"><div class="filters"><input id="dq" type="search" placeholder="Search name, repo or domain" aria-label="Search dev sites"><select id="dk" aria-label="Type"><option value="">All types</option><option value="custom-domain">Custom domain</option><option value="github-pages">GitHub Pages</option><option value="external">External host</option><option value="repo-only">Repo only</option></select><select id="dv" aria-label="Visibility"><option value="">Public + private</option><option value="public">Public</option><option value="private">Private</option></select><button class="btn sm" id="dr" type="button">Refresh</button></div><p class="muted" id="dm">' + R.esc(state.devMsg || "") + '</p><div id="dl"></div></div>';
    function draw() {
      var rows = R.filterDevSites(list, q, kind, vis);
      $("#dl").innerHTML = rows.length ? '<table class="t"><thead><tr><th>Site</th><th>Live site</th><th>Type</th><th>Status</th><th>Updated</th><th>Repo</th></tr></thead><tbody>' + rows.map(function (d) {
        var live = d.live_url ? '<a href="' + R.esc(d.live_url) + '" target="_blank" rel="noopener">Open site</a><span class="dev-sub">' + R.esc(d.live_url.replace(/^https?:\/\//, "").replace(/\/$/, "")) + "</span>" : '<span class="muted">No live URL</span>';
        return '<tr><td data-label="Site"><span class="dev-name">' + R.esc(d.name) + '</span><span class="dev-sub">' + R.esc(d.repo) + (d.in_cloudflare_tab ? " · also on Cloudflare tab" : "") + '</span></td><td data-label="Live site">' + live + '</td><td data-label="Type">' + R.kindBadge(d.kind) + (d.private ? " " + R.badge("private") : "") + '</td><td data-label="Status">' + (d.live_url ? R.httpBadge(d.http_status) : "") + '</td><td data-label="Updated" title="' + R.esc(dt(d.pushed_at)) + '">' + R.esc(R.ago(d.pushed_at)) + '<br><span class="muted">' + R.esc(dt(d.pushed_at)) + '</span></td><td data-label="Repo"><a href="' + R.esc(d.repo_url) + '" target="_blank" rel="noopener">GitHub</a></td></tr>';
      }).join("") + "</tbody></table>" : '<p class="muted">No sites match.</p>';
    }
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
        if (!res.ok) throw new Error(data.error || "Request failed");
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
