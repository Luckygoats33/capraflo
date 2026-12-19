// CapraFlo Sites admin: Sign-In Log (who, when, where). Reads GET /api/admin/sign-in-logs (owners only).
(function (root) {
  "use strict";
  root.CFSignInLog = function (o) {
    var api = o.api, R = o.R, $ = o.$, $$ = o.$$, demo = o.demo;
    var esc = R.esc;
    var f = { q: "", status: "" };
    var cache = null;

    var EVENTS = {
      sign_in_success: "Signed in",
      sign_in_failed: "Sign-in failed",
      magic_link_requested: "Link requested",
      sign_out: "Signed out",
      session_rejected: "Session rejected",
      access_requested: "Access requested",
    };
    var DETAILS = {
      magic_link: "Magic link", invalid_token: "Invalid link", used_link: "Link already used", expired_link: "Link expired",
      missing_token: "No token", wrong_site: "Link belongs to another site", unauthorized_email: "Email not on the team",
      rate_limited: "Too many requests", invalid_email: "Invalid email", invalid_return_to: "Invalid return address",
      email_send_failed: "Sign-in email failed to send", invalid_or_expired_session: "Expired or invalid session",
      request_access: "Access request", hub: "CapraFlo admin",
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
      var b = "Browser", os = "";
      var m;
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
    function kpi(label, value, sub, tone) { return '<div class="kpi"><div class="kpi-l">' + (tone ? '<i class="tone tone-' + tone + '"></i>' : "") + esc(label) + '</div><div class="kpi-v tnum">' + value + '</div><div class="kpi-s">' + sub + "</div></div>"; }

    function demoData() {
      var now = Date.now(), ua1 = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36", ua2 = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
      var mk = function (mins, email, event, status, detail, ip, city, region, country, isp, asn, ua, portal) { return { id: "d" + mins, email: email, event: event, status: status, detail: detail, ip: ip, city: city, region: region, country: country, isp: isp, asn: asn, user_agent: ua, portal: portal, created_at: new Date(now - mins * 60000).toISOString() }; };
      var logs = [
        mk(4, "owner@example.com", "sign_in_success", "success", "magic_link · hub", "203.0.113.24", "Newport", "Oregon", "US", "Example ISP", "64500", ua1, "https://capraflo.com"),
        mk(6, "owner@example.com", "magic_link_requested", "info", "magic_link · hub", "203.0.113.24", "Newport", "Oregon", "US", "Example ISP", "64500", ua1, "https://capraflo.com"),
        mk(95, "admin@goatarma.example", "sign_in_success", "success", "magic_link · goatarma admin", "198.51.100.8", "Lincoln City", "Oregon", "US", "Example Mobile", "64501", ua2, "https://goatarma.com"),
        mk(300, null, "sign_in_failed", "failed", "invalid_token", "192.0.2.55", "Ashburn", "Virginia", "US", "Example Cloud", "64502", "curl/8.5.0", "https://capraflo.com"),
        mk(1500, "stranger@example.com", "magic_link_requested", "failed", "unauthorized_email", "192.0.2.90", "Frankfurt", "Hesse", "DE", "Example Hosting", "64503", ua1, "https://capraflo.com"),
        mk(1600, "owner@example.com", "sign_out", "info", "hub", "203.0.113.24", "Newport", "Oregon", "US", "Example ISP", "64500", ua1, "https://capraflo.com"),
      ];
      var dayAgo = now - 864e5;
      return { ok: true, logs: logs.filter(function (r) {
        if (f.status === "success" && r.status !== "success") return false;
        if (f.status === "failed" && r.status !== "failed") return false;
        if (f.status === "requests" && r.status !== "info") return false;
        var q = f.q.trim().toLowerCase();
        return !q || [r.email, r.ip, r.city, r.region, r.country, r.isp].join(" ").toLowerCase().indexOf(q) >= 0;
      }), summary: { total: logs.length, last_24h: logs.filter(function (r) { return Date.parse(r.created_at) >= dayAgo; }).length, signins_24h: 2, unique_emails: 3, failed_24h: 1, by_status: { success: 2, failed: 2, info: 2 } } };
    }

    function load() {
      if (demo) return Promise.resolve(demoData());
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

    function table(logs) {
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

    function render(view, actor) {
      var h = location.hash;
      view.className = "wide";
      if (!actor || !actor.isOwner) { view.innerHTML = '<section class="card"><p class="muted">The sign-in log is for CapraFlo owners only.</p></section>'; return Promise.resolve(); }
      if (!cache) view.innerHTML = '<section class="card"><p class="muted">Loading sign-in log…</p></section>';
      return load().then(function (d) {
        if (location.hash !== h) return;
        cache = d;
        var s = d.summary || {}, logs = d.logs || [];
        o.setSub("Who signed in, when, and from where");
        o.setMeta(logs.length ? logs.length + (logs.length === 1 ? " entry" : " entries") + " shown" : "");
        view.innerHTML = '<div class="kpis">' +
          kpi("Total logged", s.total || 0, "All sign-in activity") +
          kpi("Sign-ins last 24h", s.signins_24h || 0, (s.last_24h || 0) + " events in the last 24h", "ok") +
          kpi("Failed attempts 24h", s.failed_24h || 0, "Bad links, unknown emails, dead sessions", s.failed_24h ? "bad" : "ok") +
          kpi("Unique users", s.unique_emails || 0, "Distinct emails in the log") +
          '</div><section class="panel"><div class="toolbar"><div class="tb-row"><label class="search">' + o.searchIcon + '<input id="silQ" type="search" placeholder="Search email, IP, location, ISP" aria-label="Search email, IP, location, ISP" value="' + esc(f.q) + '" autocomplete="off" spellcheck="false"></label><span class="tb-sp"></span><span class="tb-count muted">Times in ' + esc(tzName()) + "</span></div><div class=\"tb-row\">" + chips(s) + "</div></div><div class=\"tbl\" id=\"silT\">" + table(logs) + "</div></section>";
        var inp = $("#silQ", view), timer = null;
        inp.oninput = function () { f.q = inp.value; clearTimeout(timer); timer = setTimeout(function () { redraw(view); }, 250); };
        $$("[data-sl-status]", view).forEach(function (b) { b.onclick = function () { f.status = b.getAttribute("data-sl-status"); render(view, actor).then(function () { var i = $("#silQ"); }); }; });
      }).catch(function (e) {
        if (location.hash !== h) return;
        view.innerHTML = '<section class="card"><p class="muted">' + esc(e.message || "Could not load the sign-in log.") + "</p></section>";
      });
    }
    function redraw(view) {
      var h = location.hash, pos = $("#silQ") ? $("#silQ").selectionStart : null;
      load().then(function (d) {
        if (location.hash !== h) return;
        var t = $("#silT", view); if (t) t.innerHTML = table(d.logs || []);
        o.setMeta(d.logs && d.logs.length ? d.logs.length + (d.logs.length === 1 ? " entry" : " entries") + " shown" : "");
      }).catch(function (e) { o.toast(e.message || String(e)); });
    }
    return { render: function (view, actor) { return render(view, actor); }, refresh: function (view, actor) { cache = null; return render(view, actor); } };
  };
})(typeof window !== "undefined" ? window : globalThis);
