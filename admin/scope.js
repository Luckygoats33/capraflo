// Site switcher and hub URL rules. Classic script so it drops into capraflo.com/admin/ unbundled.
(function (root) {
  "use strict";
  var HUB_ORIGIN = "https://capraflo.com";
  var HUB_ORIGIN_WWW = "https://www.capraflo.com";
  var HUB_ADMIN_URL = "https://capraflo.com/admin/";

  function hubAdminUrl(siteSlug) {
    var url = new URL(HUB_ADMIN_URL);
    if (siteSlug) url.searchParams.set("site", siteSlug);
    return url.toString();
  }

  // www.capraflo.com is a valid Origin, but every sign-in link uses the apex admin URL.
  function adminRedirectFor(origin, siteSlug, allowLocal) {
    var value = String(origin || "").toLowerCase();
    var base = HUB_ADMIN_URL;
    if (allowLocal && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(value)) {
      base = value.replace(/\/$/, "") + "/admin/";
    }
    var url = new URL(base);
    if (siteSlug) url.searchParams.set("site", siteSlug);
    return url.toString();
  }

  function isOwner(actor) {
    return !!(actor && actor.memberships.some(function (m) { return m.role === "owner" && !m.site_id; }));
  }

  function actorFromRows(user, rows) {
    var email = String((user && user.email) || "").toLowerCase();
    var id = user && user.id;
    var memberships = (rows || []).filter(function (row) {
      return row.user_id === id || String(row.email || "").toLowerCase() === email;
    }).map(function (row) { return { role: row.role, site_id: row.site_id || null }; });
    return { id: id, email: email, isOwner: memberships.some(function (m) { return m.role === "owner" && !m.site_id; }), memberships: memberships };
  }

  function switcherModel(actor, sites, requestedId) {
    var list = sites || [];
    if (!actor) return { mode: "signedout", locked: true, activeId: null, site: null, options: [] };
    if (isOwner(actor)) {
      var known = requestedId && (requestedId === "all" || list.some(function (s) { return s.id === requestedId; }));
      var active = known ? requestedId : "all";
      var unread = list.reduce(function (n, s) { return n + (s.unread || 0); }, 0);
      return {
        mode: "owner",
        locked: false,
        activeId: active,
        site: active === "all" ? null : list.find(function (s) { return s.id === active; }) || null,
        options: [{ id: "all", name: "All sites", unread: unread }].concat(list),
      };
    }
    var allowed = list.filter(function (s) {
      return actor.memberships.some(function (m) { return m.site_id === s.id; });
    });
    var site = allowed.find(function (s) { return s.id === requestedId; }) || allowed[0] || null;
    return { mode: "client", locked: true, activeId: site ? site.id : null, site: site, options: site ? [site] : [] };
  }

  function navItems(actor) {
    var owner = isOwner(actor);
    var items = [["overview", "Overview", "Sites"]];
    if (owner) { items.push(["in-progress", "In Progress", "Sites"]); items.push(["dev-sites", "Dev Sites", "Sites"]); items.push(["sites", "Live Sites", "Sites"]); }
    // Client billing is for CapraFlo owners only. A client signed in to their own site never sees it.
    if (owner) { items.push(["prospects", "Prospects", "Clients"]); }
    if (owner) { items.push(["services", "Client services", "Clients"]); items.push(["clients", "Clients", "Billing"]); items.push(["invoices", "Invoices", "Billing"]); items.push(["recurring", "Recurring", "Billing"]); }
    return items.concat([
      ["leads", "Leads", "Inbox"],
      ["subscribers", "Subscribers", "Inbox"],
      ["templates", "Templates", "Email"],
      ["email-log", "Email log", "Email"],
      ["settings", "Settings", "Workspace"],
      ["team", "Team", "Workspace"],
    ].concat(owner ? [["sign-in-log", "Sign-In Log", "Workspace"]] : []));
  }

  root.CFScope = {
    HUB_ORIGIN: HUB_ORIGIN,
    HUB_ORIGIN_WWW: HUB_ORIGIN_WWW,
    HUB_ORIGINS: [HUB_ORIGIN, HUB_ORIGIN_WWW],
    HUB_ADMIN_URL: HUB_ADMIN_URL,
    hubAdminUrl: hubAdminUrl,
    adminRedirectFor: adminRedirectFor,
    isOwner: isOwner,
    actorFromRows: actorFromRows,
    switcherModel: switcherModel,
    navItems: navItems,
  };
})(typeof window !== "undefined" ? window : globalThis);
