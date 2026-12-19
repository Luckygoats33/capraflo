// CapraFlo Sites admin: Security & Sign-In Log (Sign-Ins | Active Sessions | Audit Trail). Owners only.
(function (root) {
  "use strict";
  root.CFSignInLog = function (o) {
    var api = o.api, toast = o.toast, R = o.R, $ = o.$, $$ = o.$$, demo = o.demo;
    var esc = R.esc;
    var f = { q: "", status: "" };
    var af = { q: "", site_id: "" };
    var activeTab = "sign-ins"; // "sign-ins" | "sessions" | "audit"
    var demoSessions = null;
    var demoAudit = null;

    var EVENTS = {
      sign_in_success: "Signed in",
      sign_in_failed: "Sign-in failed",
      magic_link_requested: "Link requested",
      sign_out: "Signed out",
      session_rejected: "Session rejected",
      access_requested: "Access requested",
    };
    var DETAILS = {
      magic_link: "Magic link", password: "Password", invalid_token: "Invalid link", used_link: "Link already used",
      expired_link: "Link expired", invalid_or_expired_link: "Invalid or expired link", invalid_credentials: "Wrong password",
      missing_token: "No token", wrong_site: "Link belongs to another site", unauthorized_email: "Email not on the team",
      rate_limited: "Too many requests", invalid_email: "Invalid email", invalid_return_to: "Invalid return address",
      email_send_failed: "Sign-in email failed to send", invalid_or_expired_session: "Expired or invalid session",
      request_access: "Access request", hub: "CapraFlo admin",
    };
    var AUDIT_ACTIONS = {
      lead_replied: ["Replied to lead", "b-sent"],
      lead_status_changed: ["Lead updated", "b-open"],
      lead_archived: ["Lead archived", "b-private"],
      lead_unarchived: ["Lead unarchived", "b-open"],
      settings_updated: ["Settings updated", "b-open"],
      user_added: ["User added", "b-sent"],
      user_removed: ["User removed", "b-failed"],
      access_request_approved: ["Access approved", "b-sent"],
      access_request_denied: ["Access denied", "b-failed"],
      session_revoked: ["Session revoked", "b-failed"],
    };

    function detailText(d) {
      if (!d) return "";
      return String(d).split(" · ").map(function (p) {
        if (DETAILS[p]) return DETAILS[p];
        if (/ admin$/.test(p)) return p.replace(/ admin$/, "") + " admin";
        if (/^\/api\//.test(p)) return "";
        return p;
      }).filter(Boolean).join(" · ");
    }

    function parseUA(ua) {
      if (!ua) return { device: "Unknown", os: "" };
      var b = "Browser", os = "", m;
      if (/Edg(e|A|iOS)?\//.test(ua)) b = "Edge";
      else if (/OPR\/|Opera/.test(ua)) b = "Opera";
      else if (/SamsungBrowser\//.test(ua)) b = "Samsung Internet";
      else if (/Firefox\/|FxiOS\//.test(ua)) b = "Firefox";
      else if (/Chrome\/|CriOS\//.test(ua)) b = "Chrome";
      else if (/Safari\//.test(ua)) b = "Safari";
      else if (/curl\//.test(ua)) b = "curl";
      else if (/bot|crawler|spider/i.test(ua)) b = "Bot";
      if (/Windows NT/.test(ua)) os = "Windows";
      else if (/iPhone/.test(ua)) os = "iPhone";
      else if (/iPad/.test(ua)) os = "iPad";
      else if (/Android/.test(ua)) os = "Android";
      else if (/Mac OS X|Macintosh/.test(ua)) os = "macOS";
      else if (/CrOS/.test(ua)) os = "ChromeOS";
      else if (/Linux/.test(ua)) os = "Linux";
      if ((m = ua.match(/(?:Chrome|CriOS|Firefox|Edg|Version)\/(\d+)/))) b += " " + m[1];
      return { device: b, os: os };
    }

    function tzName() { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) { return ""; } }
    function whenLocal(v) {
      var d = new Date(v);
      if (isNaN(d)) return String(v || "");
      try { return d.toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }); }
      catch (e) { return d.toString(); }
    }
    function utc(v) { var d = new Date(v); return isNaN(d) ? String(v || "") : d.toISOString().replace("T", " ").replace(/\.\d+Z$/, " UTC"); }
    function rel(v) {
      var t = Date.parse(v); if (!t) return "";
      var s = Math.round((Date.now() - t) / 1000);
      if (s < 0) {
        var fsec = -s, fm = Math.round(fsec / 60), fh = Math.round(fm / 60), fd = Math.round(fh / 24);
        if (fd >= 1) return "in " + fd + (fd === 1 ? " day" : " days");
        if (fh >= 1) return "in " + fh + (fh === 1 ? " hr" : " hrs");
        return "soon";
      }
      if (s < 45) return "just now";
      var m = Math.round(s / 60); if (m < 60) return m + " min ago";
      var h = Math.round(m / 60); if (h < 24) return h + (h === 1 ? " hr ago" : " hrs ago");
      var dd = Math.round(h / 24); if (dd < 30) return dd + (dd === 1 ? " day ago" : " days ago");
      return "";
    }
    function flag(cc) {
      cc = String(cc || "").toUpperCase();
      if (!/^[A-Z]{2}$/.test(cc) || cc === "XX" || cc === "T1") return "";
      return String.fromCodePoint(0x1f1e6 + cc.charCodeAt(0) - 65, 0x1f1e6 + cc.charCodeAt(1) - 65) + " ";
    }
    function countryName(cc) {
      if (!cc) return "";
      try { return new Intl.DisplayNames(["en"], { type: "region" }).of(String(cc).toUpperCase()) || cc; } catch (e) { return cc; }
    }
    function place(r) {
      var parts = [r.city, r.region, countryName(r.country)].filter(function (x, i, a) { return x && a.indexOf(x) === i; });
      return parts.length ? flag(r.country) + parts.join(", ") : "Unknown location";
    }
    function portalName(p) {
      if (!p) return "";
      try { return new URL(p).hostname.replace(/^www\./, ""); } catch (e) { return p; }
    }
    function pill(r) {
      var label = EVENTS[r.event] || r.event;
      var cls = r.status === "success" ? "b-sent" : r.status === "failed" ? "b-failed" : r.event === "sign_out" ? "b-private" : "b-open";
      return '<span class="badge ' + cls + '">' + esc(label) + "</span>";
    }
    function auditPill(action) {
      var info = AUDIT_ACTIONS[action] || [action.replace(/_/g, " "), "b-private"];
      return '<span class="badge ' + info[1] + '">' + esc(info[0]) + "</span>";
    }
    function kpi(label, value, sub, tone) { return '<div class="kpi"><div class="kpi-l">' + (tone ? '<i class="tone tone-' + tone + '"></i>' : "") + esc(label) + '</div><div class="kpi-v tnum">' + value + '</div><div class="kpi-s">' + sub + "</div></div>"; }
    function siteLabel(sid) {
      if (!sid) return "CapraFlo Hub";
      var sites = (o.getSites && o.getSites()) || [];
      var found = sites.find(function (s) { return s.id === sid; });
      return found ? found.name : sid;
    }

    function tabBar() {
      var tabs = [
        ["sign-ins", "Sign-Ins", "#/sign-in-log"],
        ["sessions", "Active Sessions", "#/sign-in-log/sessions"],
        ["audit", "Audit Trail", "#/sign-in-log/audit"],
      ];
      return '<div class="sec-tabs" role="tablist">' + tabs.map(function (t) {
        var on = activeTab === t[0];
        return '<a class="sec-tab' + (on ? " on" : "") + '" href="' + t[2] + '" role="tab" aria-selected="' + on + '">' + esc(t[1]) + "</a>";
      }).join("") + "</div>";
    }

    // ---------- Demo data ----------
    function demoSignIns() {
      var now = Date.now(), ua1 = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36", ua2 = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
      var mk = function (mins, email, event, status, detail, ip, city, region, country, isp, asn, ua, portal, sid) { return { id: "d" + mins, email: email, event: event, status: status, detail: detail, ip: ip, city: city, region: region, country: country, isp: isp, asn: asn, user_agent: ua, portal: portal, site_id: sid || null, created_at: new Date(now - mins * 60000).toISOString() }; };
      var logs = [
        mk(4, "owner@example.com", "sign_in_success", "success", "magic_link · hub", "203.0.113.24", "Newport", "Oregon", "US", "Example ISP", "64500", ua1, "https://capraflo.com"),
        mk(18, "store@pacificcoastchems.com", "sign_in_success", "success", "password · pacific-coast-chems admin", "198.51.100.42", "Lincoln City", "Oregon", "US", "Example Fiber", "64501", ua1, "https://pacificcoastchems.com", "pacific-coast-chems"),
        mk(95, "admin@goatarma.example", "sign_in_success", "success", "magic_link · goatarma admin", "198.51.100.8", "Lincoln City", "Oregon", "US", "Example Mobile", "64501", ua2, "https://goatarma.com", "goatarma"),
        mk(300, null, "sign_in_failed", "failed", "invalid_token", "192.0.2.55", "Ashburn", "Virginia", "US", "Example Cloud", "64502", "curl/8.5.0", "https://capraflo.com"),
        mk(1500, "stranger@example.com", "magic_link_requested", "failed", "unauthorized_email", "192.0.2.90", "Frankfurt", "Hesse", "DE", "Example Hosting", "64503", ua1, "https://beacapra.com", "beacapra"),
        mk(1600, "owner@example.com", "sign_out", "info", "hub", "203.0.113.24", "Newport", "Oregon", "US", "Example ISP", "64500", ua1, "https://capraflo.com"),
      ];
      var dayAgo = now - 864e5;
      return { ok: true, logs: logs.filter(function (r) {
        if (f.status === "success" && r.status !== "success") return false;
        if (f.status === "failed" && r.status !== "failed") return false;
        if (f.status === "requests" && r.status !== "info") return false;
        var q = f.q.trim().toLowerCase();
        return !q || [r.email, r.ip, r.city, r.region, r.country, r.isp, r.site_id].join(" ").toLowerCase().indexOf(q) >= 0;
      }), summary: { total: logs.length, last_24h: logs.filter(function (r) { return Date.parse(r.created_at) >= dayAgo; }).length, signins_24h: 3, unique_emails: 4, failed_24h: 1, by_status: { success: 3, failed: 2, info: 1 } } };
    }
    function ensureDemoSessions() {
      if (demoSessions) return;
      var now = Date.now(), ua1 = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36", ua2 = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1) Version/18.1 Mobile Safari/604.1";
      demoSessions = [
        { id: "sess-1", email: "owner@example.com", role: "owner", site_id: null, portal: "https://capraflo.com", ip: "203.0.113.24", city: "Newport", region: "Oregon", country: "US", user_agent: ua1, created_at: new Date(now - 3600e3).toISOString(), last_seen_at: new Date(now - 60e3).toISOString(), expires_at: new Date(now + 6 * 864e5).toISOString(), is_current: true },
        { id: "sess-2", email: "owner@example.com", role: "owner", site_id: null, portal: "https://capraflo.com", ip: "198.51.100.12", city: "Lincoln City", region: "Oregon", country: "US", user_agent: ua2, created_at: new Date(now - 864e5).toISOString(), last_seen_at: new Date(now - 7200e3).toISOString(), expires_at: new Date(now + 5 * 864e5).toISOString(), is_current: false },
        { id: "sess-3", email: "admin@goatarma.example", role: "admin", site_id: "goatarma", portal: "https://goatarma.com", ip: "198.51.100.8", city: "Portland", region: "Oregon", country: "US", user_agent: ua1, created_at: new Date(now - 5400e3).toISOString(), last_seen_at: new Date(now - 1800e3).toISOString(), expires_at: new Date(now + 6.9 * 864e5).toISOString(), is_current: false },
      ];
    }
    function ensureDemoAudit() {
      if (demoAudit) return;
      var now = Date.now();
      demoAudit = [
        { id: "a1", actor_email: "owner@example.com", actor_role: "owner", site_id: "goatarma", portal: "https://capraflo.com", action: "user_added", target_type: "user", target_id: "staff@goatarma.example", summary: "Added staff@goatarma.example as staff on GoatArma", ip: "203.0.113.24", city: "Newport", region: "Oregon", country: "US", created_at: new Date(now - 12 * 60000).toISOString() },
        { id: "a2", actor_email: "owner@example.com", actor_role: "owner", site_id: "ballast-gym", portal: "https://capraflo.com", action: "lead_replied", target_type: "lead", target_id: "l2", summary: "Replied to lead sam@example.com on Ballast Gym", ip: "203.0.113.24", city: "Newport", region: "Oregon", country: "US", created_at: new Date(now - 90 * 60000).toISOString() },
        { id: "a3", actor_email: "owner@example.com", actor_role: "owner", site_id: null, portal: "https://capraflo.com", action: "settings_updated", target_type: "global_settings", target_id: "global", summary: "Updated global settings: default_sender_name", ip: "203.0.113.24", city: "Newport", region: "Oregon", country: "US", created_at: new Date(now - 4 * 3600e3).toISOString() },
        { id: "a4", actor_email: "owner@example.com", actor_role: "owner", site_id: "goatarma", portal: "https://capraflo.com", action: "session_revoked", target_type: "session", target_id: "sess-old", summary: "Revoked session for old@goatarma.example (goatarma)", ip: "203.0.113.24", city: "Newport", region: "Oregon", country: "US", created_at: new Date(now - 26 * 3600e3).toISOString() },
      ];
    }

    // ---------- Tab 1: Sign-Ins ----------
    function loadSignIns() {
      if (demo) return Promise.resolve(demoSignIns());
      var p = new URLSearchParams({ limit: "500" });
      if (f.q.trim()) p.set("q", f.q.trim());
      if (f.status) p.set("status", f.status);
      return api("/api/admin/sign-in-logs?" + p.toString());
    }
    function chips(sum) {
      var c = (sum && sum.by_status) || {};
      var opts = [["", "All", sum ? sum.total : 0], ["success", "Success", c.success || 0], ["failed", "Failed", c.failed || 0], ["requests", "Requests", c.info || 0]];
      return '<div class="chipgroup" role="group" aria-label="Filter by status"><span class="cg-l">Status</span>' + opts.map(function (x) {
        var on = f.status === x[0];
        return '<button class="chip' + (on ? " on" : "") + '" data-sl-status="' + x[0] + '" type="button" aria-pressed="' + on + '">' + x[1] + ' <span class="n">' + x[2] + "</span></button>";
      }).join("") + "</div>";
    }
    function signInTable(logs) {
      if (!logs.length) return '<div class="empty"><p>' + (f.q || f.status ? "No sign-in activity matches these filters." : "No sign-ins logged yet. New sign-ins, link requests, failed attempts and sign-outs appear here.") + "</p></div>";
      return '<table class="t sil"><thead><tr><th>Who</th><th>Event / Status</th><th>When</th><th>Where</th><th>Device</th></tr></thead><tbody>' + logs.map(function (r) {
        var ua = parseUA(r.user_agent), det = detailText(r.detail), pn = portalName(r.portal);
        var who = r.email ? '<span class="sil-who">' + esc(r.email) + "</span>" : '<span class="muted">Unknown</span>';
        return "<tr>" +
          '<td data-label="Who">' + who + (pn ? '<span class="dev-sub">on ' + esc(pn) + "</span>" : "") + "</td>" +
          '<td data-label="Event / Status">' + pill(r) + (det ? '<span class="dev-sub' + (r.status === "failed" ? " sil-fail" : "") + '">' + esc(det) + "</span>" : "") + "</td>" +
          '<td data-label="When"><span class="sil-when" title="' + esc(utc(r.created_at)) + '">' + esc(whenLocal(r.created_at)) + '</span><span class="dev-sub">' + esc(rel(r.created_at)) + "</span></td>" +
          '<td data-label="Where"><span>' + esc(place(r)) + '</span><span class="dev-sub mono">' + esc(r.ip || "No IP") + (r.isp ? " · " + esc(r.isp) + (r.asn ? " (AS" + esc(r.asn) + ")" : "") : "") + "</span></td>" +
          '<td data-label="Device"><span title="' + esc(r.user_agent || "") + '">' + esc(ua.device) + (ua.os ? " · " + esc(ua.os) : "") + "</span></td>" +
          "</tr>";
      }).join("") + "</tbody></table>";
    }
    function renderSignIns(view, actor) {
      var h = location.hash;
      return loadSignIns().then(function (d) {
        if (location.hash !== h) return;
        var s = d.summary || {}, logs = d.logs || [];
        o.setSub("Who signed in, when, and from where · Instant security alerts active");
        o.setMeta(logs.length ? logs.length + (logs.length === 1 ? " entry" : " entries") + " shown" : "");
        view.innerHTML = tabBar() + '<div class="kpis">' +
          kpi("Total logged", s.total || 0, "All sign-in activity") +
          kpi("Sign-ins last 24h", s.signins_24h || 0, (s.last_24h || 0) + " events in the last 24h", "ok") +
          kpi("Failed attempts 24h", s.failed_24h || 0, "Bad links, unknown emails, dead sessions", s.failed_24h ? "bad" : "ok") +
          kpi("Unique users", s.unique_emails || 0, "Distinct emails in the log") +
          '</div><section class="panel"><div class="toolbar"><div class="tb-row"><label class="search">' + o.searchIcon + '<input id="silQ" type="search" placeholder="Search email, IP, location, ISP" aria-label="Search email, IP, location, ISP" value="' + esc(f.q) + '" autocomplete="off" spellcheck="false"></label><span class="tb-sp"></span><span class="tb-count muted">Times in ' + esc(tzName()) + "</span></div><div class=\"tb-row\">" + chips(s) + "</div></div><div class=\"tbl\" id=\"silT\">" + signInTable(logs) + "</div></section>";
        var inp = $("#silQ", view), timer = null;
        inp.oninput = function () { f.q = inp.value; clearTimeout(timer); timer = setTimeout(function () {
          loadSignIns().then(function (nd) {
            if (location.hash !== h) return;
            var t = $("#silT", view); if (t) t.innerHTML = signInTable(nd.logs || []);
            o.setMeta(nd.logs && nd.logs.length ? nd.logs.length + (nd.logs.length === 1 ? " entry" : " entries") + " shown" : "");
          }).catch(function (e) { toast(e.message || String(e)); });
        }, 250); };
        $$("[data-sl-status]", view).forEach(function (b) { b.onclick = function () { f.status = b.getAttribute("data-sl-status"); renderSignIns(view, actor); }; });
      });
    }

    // ---------- Tab 2: Active Sessions ----------
    function loadSessions() {
      if (demo) {
        ensureDemoSessions();
        var users = new Set(demoSessions.map(function (s) { return s.email; }));
        return Promise.resolve({ ok: true, sessions: demoSessions.slice(), summary: { total: demoSessions.length, unique_users: users.size } });
      }
      return api("/api/admin/sessions");
    }
    function revokeSession(body, view, actor) {
      if (demo) {
        ensureDemoSessions();
        ensureDemoAudit();
        if (body.session_id) {
          var target = demoSessions.find(function (s) { return s.id === body.session_id; });
          demoSessions = demoSessions.filter(function (s) { return s.id !== body.session_id; });
          if (target) demoAudit.unshift({ id: "a-" + Date.now(), actor_email: actor.email, actor_role: "owner", site_id: target.site_id, portal: "https://capraflo.com", action: "session_revoked", summary: "Revoked session for " + target.email, ip: "203.0.113.24", city: "Newport", region: "Oregon", country: "US", created_at: new Date().toISOString() });
        } else if (body.email) {
          var before = demoSessions.length;
          demoSessions = demoSessions.filter(function (s) { return s.email.toLowerCase() !== body.email.toLowerCase(); });
          demoAudit.unshift({ id: "a-" + Date.now(), actor_email: actor.email, actor_role: "owner", site_id: null, portal: "https://capraflo.com", action: "session_revoked", summary: "Signed " + body.email + " out everywhere (" + (before - demoSessions.length) + " sessions)", ip: "203.0.113.24", city: "Newport", region: "Oregon", country: "US", created_at: new Date().toISOString() });
        }
        toast("Session revoked");
        return renderSessions(view, actor);
      }
      return api("/api/admin/sessions/revoke", { method: "POST", body: body }).then(function (res) {
        toast(res.revoked === 1 ? "1 session revoked" : (res.revoked || 0) + " sessions revoked");
        return renderSessions(view, actor);
      }).catch(function (e) { toast(e.message || String(e)); });
    }
    function renderSessions(view, actor) {
      var h = location.hash;
      return loadSessions().then(function (d) {
        if (location.hash !== h) return;
        var list = d.sessions || [], s = d.summary || {};
        var scopedCount = list.filter(function (x) { return !!x.site_id; }).length;
        var perUser = {};
        list.forEach(function (x) { var k = (x.email || "").toLowerCase(); perUser[k] = (perUser[k] || 0) + 1; });
        o.setSub("Active admin sessions · Revoke any device immediately");
        o.setMeta(list.length + (list.length === 1 ? " active session" : " active sessions"));
        var rowsHtml = list.length ? '<table class="t sil"><thead><tr><th>User</th><th>Portal / Scope</th><th>Location &amp; IP</th><th>Device</th><th>Activity</th><th class="r">Actions</th></tr></thead><tbody>' + list.map(function (x) {
          var ua = parseUA(x.user_agent), em = (x.email || "").toLowerCase();
          var curPill = x.is_current ? ' <span class="badge b-sent">Current</span>' : "";
          var rolePill = ' <span class="badge b-private">' + esc(x.role || "member") + "</span>";
          var acts = '<button class="btn xs danger" type="button" data-rev-id="' + esc(x.id) + '" data-rev-cur="' + (x.is_current ? "1" : "") + '" data-rev-em="' + esc(x.email) + '">Revoke</button>';
          if ((perUser[em] || 0) > 1 || !x.is_current) {
            acts += ' <button class="btn xs ghost" type="button" data-rev-all="' + esc(x.email) + '" title="Sign ' + esc(x.email) + ' out of all devices">Sign out all</button>';
          }
          return "<tr>" +
            '<td data-label="User"><span class="sil-who">' + esc(x.email) + "</span>" + curPill + '<span class="dev-sub">' + rolePill + "</span></td>" +
            '<td data-label="Portal / Scope"><span>' + esc(siteLabel(x.site_id)) + "</span>" + (x.portal ? '<span class="dev-sub mono">' + esc(portalName(x.portal)) + "</span>" : "") + "</td>" +
            '<td data-label="Location &amp; IP"><span>' + esc(place(x)) + '</span><span class="dev-sub mono">' + esc(x.ip || "No IP recorded") + "</span></td>" +
            '<td data-label="Device"><span title="' + esc(x.user_agent || "") + '">' + esc(ua.device) + (ua.os ? " · " + esc(ua.os) : "") + "</span></td>" +
            '<td data-label="Activity"><span class="sil-when" title="' + esc(utc(x.last_seen_at)) + '">Seen ' + esc(rel(x.last_seen_at) || whenLocal(x.last_seen_at)) + '</span><span class="dev-sub">Signed in ' + esc(rel(x.created_at) || whenLocal(x.created_at)) + " · Expires " + esc(rel(x.expires_at)) + "</span></td>" +
            '<td data-label="Actions" class="r"><div class="row-acts">' + acts + "</div></td>" +
            "</tr>";
        }).join("") + "</tbody></table>" : '<div class="empty"><p>No active sessions.</p></div>';
        view.innerHTML = tabBar() + '<div class="kpis">' +
          kpi("Active sessions", s.total || 0, "Non-expired sessions in D1", "ok") +
          kpi("Signed-in users", s.unique_users || 0, "Distinct accounts currently active") +
          kpi("Client portal sessions", scopedCount, "Scoped to a single client site") +
          kpi("Hub sessions", (s.total || 0) - scopedCount, "Full CapraFlo admin sessions") +
          '</div><section class="panel"><div class="toolbar"><div class="tb-row"><span class="muted">Revoking a session invalidates its token immediately and writes to the Audit Trail.</span><span class="tb-sp"></span><span class="tb-count muted">Times in ' + esc(tzName()) + '</span></div></div><div class="tbl">' + rowsHtml + "</div></section>";
        $$("[data-rev-id]", view).forEach(function (btn) {
          btn.onclick = function () {
            var sid = btn.getAttribute("data-rev-id"), isCur = btn.getAttribute("data-rev-cur") === "1", em = btn.getAttribute("data-rev-em");
            var msg = isCur ? "This is YOUR current session. Revoking it will sign you out immediately. Continue?" : "Revoke this session for " + em + "?";
            if (!window.confirm(msg)) return;
            revokeSession({ session_id: sid }, view, actor);
          };
        });
        $$("[data-rev-all]", view).forEach(function (btn) {
          btn.onclick = function () {
            var em = btn.getAttribute("data-rev-all");
            if (!window.confirm("Sign " + em + " out of EVERY active device?")) return;
            revokeSession({ email: em }, view, actor);
          };
        });
      });
    }

    // ---------- Tab 3: Audit Trail ----------
    function loadAudit() {
      if (demo) {
        ensureDemoAudit();
        var filtered = demoAudit.filter(function (r) {
          if (af.site_id && r.site_id !== af.site_id) return false;
          var q = af.q.trim().toLowerCase();
          return !q || [r.actor_email, r.action, r.summary, r.site_id, r.ip, r.city].join(" ").toLowerCase().indexOf(q) >= 0;
        });
        var dayAgo = Date.now() - 864e5;
        return Promise.resolve({
          ok: true,
          logs: filtered,
          summary: {
            total: demoAudit.length,
            last_24h: demoAudit.filter(function (r) { return Date.parse(r.created_at) >= dayAgo; }).length,
            unique_actors: new Set(demoAudit.map(function (r) { return r.actor_email; })).size,
            sites_touched: new Set(demoAudit.map(function (r) { return r.site_id; }).filter(Boolean)).size,
          },
        });
      }
      var p = new URLSearchParams({ limit: "250" });
      if (af.q.trim()) p.set("q", af.q.trim());
      if (af.site_id) p.set("site_id", af.site_id);
      return api("/api/admin/audit-logs?" + p.toString());
    }
    function auditTable(logs) {
      if (!logs.length) return '<div class="empty"><p>' + (af.q || af.site_id ? "No audit entries match these filters." : "No admin actions logged yet. Lead replies, team changes, settings updates, and session revocations appear here.") + "</p></div>";
      return '<table class="t sil"><thead><tr><th>Who</th><th>Action</th><th>Site</th><th>Summary</th><th>When</th><th>Where</th></tr></thead><tbody>' + logs.map(function (r) {
        return "<tr>" +
          '<td data-label="Who"><span class="sil-who">' + esc(r.actor_email) + '</span><span class="dev-sub">' + esc(r.actor_role || "member") + "</span></td>" +
          '<td data-label="Action">' + auditPill(r.action) + "</td>" +
          '<td data-label="Site">' + esc(r.site_id ? siteLabel(r.site_id) : "Global") + "</td>" +
          '<td data-label="Summary">' + esc(r.summary) + "</td>" +
          '<td data-label="When"><span class="sil-when" title="' + esc(utc(r.created_at)) + '">' + esc(whenLocal(r.created_at)) + '</span><span class="dev-sub">' + esc(rel(r.created_at)) + "</span></td>" +
          '<td data-label="Where"><span>' + esc(place(r)) + '</span><span class="dev-sub mono">' + esc(r.ip || "No IP") + "</span></td>" +
          "</tr>";
      }).join("") + "</tbody></table>";
    }
    function renderAudit(view, actor) {
      var h = location.hash;
      return loadAudit().then(function (d) {
        if (location.hash !== h) return;
        var s = d.summary || {}, logs = d.logs || [];
        var sites = (o.getSites && o.getSites()) || [];
        var siteOpts = '<option value="">All sites</option>' + sites.map(function (st) {
          return '<option value="' + esc(st.id) + '"' + (af.site_id === st.id ? " selected" : "") + ">" + esc(st.name) + "</option>";
        }).join("");
        o.setSub("Who changed what across CapraFlo Admin");
        o.setMeta(logs.length ? logs.length + (logs.length === 1 ? " action" : " actions") + " shown" : "");
        view.innerHTML = tabBar() + '<div class="kpis">' +
          kpi("Total actions", s.total || 0, "All audited admin mutations") +
          kpi("Last 24h", s.last_24h || 0, "Recent admin changes", "ok") +
          kpi("Unique actors", s.unique_actors || 0, "Distinct admins who made changes") +
          kpi("Sites touched", s.sites_touched || 0, "Client sites with logged changes") +
          '</div><section class="panel"><div class="toolbar"><div class="tb-row"><label class="search">' + o.searchIcon + '<input id="audQ" type="search" placeholder="Search actor, action, summary, IP" aria-label="Search audit log" value="' + esc(af.q) + '" autocomplete="off" spellcheck="false"></label><select id="audSite" class="aud-sel" aria-label="Filter by site">' + siteOpts + '</select><span class="tb-sp"></span><span class="tb-count muted">Times in ' + esc(tzName()) + '</span></div></div><div class="tbl" id="audT">' + auditTable(logs) + "</div></section>";
        var inp = $("#audQ", view), sel = $("#audSite", view), timer = null;
        inp.oninput = function () { af.q = inp.value; clearTimeout(timer); timer = setTimeout(function () {
          loadAudit().then(function (nd) {
            if (location.hash !== h) return;
            var t = $("#audT", view); if (t) t.innerHTML = auditTable(nd.logs || []);
            o.setMeta(nd.logs && nd.logs.length ? nd.logs.length + (nd.logs.length === 1 ? " action" : " actions") + " shown" : "");
          }).catch(function (e) { toast(e.message || String(e)); });
        }, 250); };
        sel.onchange = function () { af.site_id = sel.value; renderAudit(view, actor); };
      });
    }

    function render(view, actor, subTab) {
      view.className = "wide";
      if (!actor || !actor.isOwner) { view.innerHTML = '<section class="card"><p class="muted">The sign-in log is for CapraFlo owners only.</p></section>'; return Promise.resolve(); }
      activeTab = subTab === "sessions" ? "sessions" : subTab === "audit" ? "audit" : "sign-ins";
      var p = activeTab === "sessions" ? renderSessions(view, actor) : activeTab === "audit" ? renderAudit(view, actor) : renderSignIns(view, actor);
      return p.catch(function (e) {
        view.innerHTML = tabBar() + '<section class="card"><p class="muted">' + esc(e.message || "Could not load security data.") + "</p></section>";
      });
    }
    return {
      render: function (view, actor, subTab) { return render(view, actor, subTab); },
      refresh: function (view, actor, subTab) { return render(view, actor, subTab); },
    };
  };
})(typeof window !== "undefined" ? window : globalThis);
