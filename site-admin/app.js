/* Shared admin for CapraFlo client sites. Each site's own /admin/ page sets window.SITE_ADMIN (name, logo, colours, pages)
 * and loads this file, so one change here reaches every site. Data comes from the capraflo-admin-api Worker, which decides
 * what the signed-in person may see: hiding a page here is only for tidiness. */
(() => {
"use strict";
const CFG = window.SITE_ADMIN, HAS = (p) => CFG.pages.includes(p);
const LEADS = CFG.leads || { many: "messages", title: "Messages" };
const KEY = "capraflo_admin_session_" + CFG.site;
const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const money = (c) => (c / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
const plural = (n, one) => n + " " + one + (n === 1 ? "" : "s");
const date = (v) => { const s = String(v || ""); return new Date(/T|Z$/.test(s) ? s : s.replace(" ", "T") + "Z"); };
const when = (v) => { const d = date(v); return isNaN(d) ? "" : d.toLocaleString("en-US", { timeZone: "America/Los_Angeles", month: "short", day: "numeric", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric", hour: "numeric", minute: "2-digit" }) + " PT"; };
const within = (v, days) => Date.now() - date(v).getTime() < days * 864e5;
const badge = (k, label) => `<span class="badge b-${esc(k)}">${esc(label || String(k).replace(/_/g, " "))}</span>`;
const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v || "");
const tel = (v) => String(v || "").replace(/[^\d+]/g, "");

const ICON = {
  dashboard: '<rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="5" rx="1.5"/><rect x="13" y="10" width="8" height="11" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/>',
  messages: '<path d="M4 5h16v11H9l-5 4z"/>',
  orders: '<path d="M5 8h14l-1 12H6zM9 8a3 3 0 0 1 6 0"/>',
  subscribers: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>',
  emails: '<path d="M4 6h16M4 12h16M4 18h10"/>',
  settings: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.5"/><circle cx="8" cy="17" r="2.5"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M3 20c.6-3.5 3-5.5 6-5.5s5.4 2 6 5.5M16 5a3.5 3.5 0 0 1 0 6.5M18 15c1.7.8 2.7 2.5 3 5"/>',
};
const TITLES = { dashboard: "Dashboard", messages: LEADS.title, orders: "Orders", subscribers: "Subscribers", emails: "Email log", settings: "Site settings", users: "Users" };
const ORDER_WORD = { new: "New", ready: "Ready", picked_up: "Picked up", cancelled: "Cancelled" };
const LEAD_STATUSES = ["new", "open", "replied", "closed", "spam"];
let token = null, DATA = null, STORE = null;
const F = { messages: { q: "", status: "active" }, orders: { q: "", status: "open" }, subscribers: { q: "", status: "on" } };

/* ---------- page frame ---------- */
for (const [k, v] of Object.entries(CFG.colors || {})) document.documentElement.style.setProperty("--" + k, v);
document.title = CFG.name + " · Admin";
document.body.innerHTML = `
<div id="login" class="login hidden"><form id="loginForm" class="login-card">
  <div class="logo-band"><img src="${esc(CFG.logo)}" alt="${esc(CFG.name)}"></div>
  <p class="brand-sub">Admin</p>
  <label>Email<input type="email" id="loginEmail" required autocomplete="email"></label>
  <button class="btn primary" type="submit" id="loginBtn">Email me a sign-in link</button>
  <p class="muted" style="margin:10px 0 0">The link works once and expires in 15 minutes. No password needed.</p>
  <p id="loginMsg" class="msg" role="status"></p></form></div>
<div id="app" class="hidden">
  <aside id="sidebar" aria-label="Admin navigation">
    <div class="brand"><button type="button" id="navClose" class="nav-close" aria-label="Close menu">✕</button><img src="${esc(CFG.logo)}" alt="${esc(CFG.name)}"><small>Admin</small></div>
    <nav aria-label="Admin sections">${CFG.pages.map((p) => `<a href="#/${p}" data-r="${p}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[p]}</svg>${esc(TITLES[p])}<span class="n hidden"></span></a>`).join("")}</nav>
    <div class="side-foot"><span id="whoami"></span><a class="btn ghost sm" href="/" target="_blank" rel="noopener">View website</a><button class="btn ghost sm" id="logoutBtn" type="button">Sign out</button></div>
  </aside>
  <div id="navBackdrop" class="nav-backdrop" aria-hidden="true"></div>
  <div id="main"><header id="topbar"><button id="menuBtn" class="btn ghost sm" type="button" aria-label="Open menu" aria-controls="sidebar" aria-expanded="false"><span class="burger" aria-hidden="true"></span></button><h1 id="pageTitle" tabindex="-1"></h1><button class="btn sm" id="refreshBtn" type="button">Refresh</button></header><main id="view"></main></div>
</div>
<div id="toast" role="status" aria-live="polite"></div>`;
const view = $("#view");

function toast(m, ms = 3200) { const t = $("#toast"); t.textContent = m; t.classList.add("show"); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), ms); }
/* Runs one action from a button: no double clicks, and errors are shown instead of lost. */
async function busy(btn, fn) {
  if (btn.disabled) return;
  btn.disabled = true;
  try { await fn(); } catch (e) { if (e.message !== "signed out") toast(e.message, 6000); } finally { btn.disabled = false; }
}
async function api(path, body, anon) {
  let r;
  try {
    r = await fetch(CFG.api + path, { method: body ? "POST" : "GET", cache: "no-store", body: body ? JSON.stringify(body) : undefined,
      headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(token && !anon ? { Authorization: "Bearer " + token } : {}) } });
  } catch { throw new Error("Could not reach the server. Check your connection and try again."); }
  const d = await r.json().catch(() => ({}));
  if (r.status === 401 && !anon) { signedOut("Your session ended. Sign in again."); throw new Error("signed out"); }
  if (!r.ok || d.ok === false) throw new Error((d.errors && d.errors.join(" ")) || d.error || "Something went wrong (" + r.status + ").");
  return d;
}
const act = (b) => api("/api/admin/action", { site_id: CFG.site, ...b });

/* ---------- sign-in ---------- */
const keep = (t) => { token = t; try { t ? sessionStorage.setItem(KEY, t) : sessionStorage.removeItem(KEY); } catch { /* private mode */ } };
function signedOut(note = "", bad = false) {
  keep(null); DATA = STORE = null; $$(".o-ov").forEach((x) => x.remove()); document.body.classList.remove("modal-open"); view.innerHTML = "";
  $("#app").classList.add("hidden"); $("#login").classList.remove("hidden");
  $("#loginMsg").textContent = note; $("#loginMsg").classList.toggle("err", bad);
}
$("#loginForm").onsubmit = (e) => {
  e.preventDefault();
  const b = $("#loginBtn"), m = $("#loginMsg"); b.disabled = true; m.classList.remove("err"); m.textContent = "Sending…";
  api("/api/admin/signin-link", { email: $("#loginEmail").value.trim(), site_id: CFG.site, return_to: location.origin + "/admin/" }, true)
    .then((d) => { m.textContent = d.message; }).catch((x) => { m.classList.add("err"); m.textContent = x.message; }).finally(() => { b.disabled = false; });
};
async function load() {
  const [d, s] = await Promise.all([api("/api/admin/bootstrap"), HAS("orders") || HAS("subscribers") ? api("/api/admin/store?site_id=" + encodeURIComponent(CFG.site)) : null]);
  if (!d.sites.some((x) => x.id === CFG.site)) throw new Error("This account has no access to " + CFG.name + ".");
  DATA = d; STORE = s;
  DATA.leads = d.leads.filter((l) => l.site_id === CFG.site); DATA.email_log = d.email_log.filter((l) => l.site_id === CFG.site);
  $("#whoami").textContent = d.admin.email; $("#login").classList.add("hidden"); $("#app").classList.remove("hidden");
  const n = { messages: DATA.leads.filter((l) => l.status === "new" && !l.archived).length, orders: STORE ? STORE.orders.filter((o) => o.status === "new").length : 0 };
  for (const k of ["messages", "orders"]) { const el = $(`#sidebar a[data-r="${k}"] .n`); if (el) { el.textContent = n[k]; el.classList.toggle("hidden", !n[k]); } }
}
const reload = async (msg) => { await load(); route(); if (msg) toast(msg); };
const canManage = () => DATA.admin.isOwner || DATA.admin.memberships.some((m) => m.site_id === CFG.site && m.role === "admin");
$("#refreshBtn").onclick = () => busy($("#refreshBtn"), async () => { if (await keepDraft()) await reload("Up to date"); });
/* Leaving a page with unsaved settings asks first (the browser's own question, also when the tab is closed). */
addEventListener("beforeunload", (e) => { if (settingsDirty()) e.preventDefault(); });
$("#logoutBtn").onclick = async () => { setNav(false); try { await api("/api/admin/logout", {}); } catch { /* the session is dropped here either way */ } signedOut("Signed out."); };

/* ---------- phone menu ---------- */
const MQ = matchMedia("(max-width: 900px)"), sidebar = $("#sidebar"), menuBtn = $("#menuBtn");
let navOpen = false;
function setNav(open, focusTitle) {
  const was = navOpen; navOpen = !!open && MQ.matches;
  sidebar.classList.toggle("open", navOpen); $("#navBackdrop").classList.toggle("show", navOpen); document.body.classList.toggle("nav-open", navOpen);
  menuBtn.setAttribute("aria-expanded", String(navOpen)); sidebar.inert = MQ.matches && !navOpen; $("#main").inert = navOpen;
  if (navOpen && !was) ($("#sidebar nav a.active") || $("#sidebar nav a")).focus({ preventScroll: true });
  else if (was && !navOpen) (focusTitle ? $("#pageTitle") : menuBtn).focus({ preventScroll: true });
}
menuBtn.onclick = () => setNav(!navOpen);
$("#navClose").onclick = $("#navBackdrop").onclick = () => setNav(false);
MQ.addEventListener("change", () => setNav(false));
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && navOpen) setNav(false); });
$$("#sidebar nav a").forEach((a) => a.addEventListener("click", () => { if (a.getAttribute("href") === location.hash) route(); }));

/* ---------- routing ---------- */
addEventListener("hashchange", () => DATA && route());
function route() {
  let [, r, id] = location.hash.split("/");
  if (!HAS(r)) { r = CFG.pages[0]; id = null; }
  $$("#sidebar nav a").forEach((a) => { const on = a.dataset.r === r; a.classList.toggle("active", on); on ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"); });
  $("#pageTitle").textContent = TITLES[r]; document.title = TITLES[r] + " · " + CFG.name + " Admin";
  setNav(false, true);
  if (r === "messages" && id) message(id); else if (r === "orders" && id) order(id); else ({ dashboard, messages, orders, subscribers, emails, settings, users })[r]();
  labelTables();
}
/* On phones each table row becomes a card, labelled from the table's headings (see app.css). */
function labelTables() {
  $$("table.t", view).forEach((t) => {
    const th = $$("thead th", t).map((x) => x.textContent.trim());
    $$("tbody tr", t).forEach((tr) => [...tr.children].forEach((td, i) => { td.dataset.label = th[i] || ""; if (!th[i]) td.classList.add("t-act"); else if (!i) td.classList.add("t-h"); }));
    $$("tr.click", t).forEach((tr) => { tr.onclick = (e) => { if (!e.target.closest("a,button,select")) location.hash = tr.dataset.href; }; });
  });
}
const table = (heads, rows, empty) => rows.length ? `<table class="t"><thead><tr>${heads.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table>` : `<p class="muted" style="margin:0">${esc(empty)}</p>`;
const stat = (l, v, sub, href) => `<div class="card stat">${href ? `<a href="${href}">` : ""}<div class="l">${esc(l)}</div><div class="v">${esc(v)}</div><div class="muted">${esc(sub || "")}</div>${href ? "</a>" : ""}</div>`;
const back = (href, label) => `<div class="row" style="margin-bottom:14px"><a class="btn sm" href="${href}">‹ ${esc(label)}</a></div>`;
const missing = (href, label) => back(href, label) + '<div class="card"><p class="muted" style="margin:0">This one could not be found.</p></div>';
const head = (title, right) => `<div class="row" style="margin-bottom:12px"><h2 class="grow" style="margin:0">${esc(title)}</h2>${right}</div>`;

/* Search box, drop-down and export above a list. Only the list is redrawn, so typing is never interrupted. */
const listPage = (f, placeholder, opts) => `<div class="filters"><input type="search" id="fQ" aria-label="${esc(placeholder)}" placeholder="${esc(placeholder)}" value="${esc(f.q)}"><select id="fS" aria-label="Show">${opts.map(([v, l]) => `<option value="${v}"${f.status === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select><button class="btn" type="button" id="fCsv">Export CSV</button></div><div class="card" id="list"></div>`;
function bindList(f, draw, exportRows) {
  $("#fQ").oninput = (e) => { f.q = e.target.value; draw(); labelTables(); };
  $("#fS").onchange = (e) => { f.status = e.target.value; draw(); labelTables(); };
  $("#fCsv").onclick = exportRows;
  draw();
}
const hit = (q, ...parts) => parts.join(" ").toLowerCase().includes(q.trim().toLowerCase());
function csv(name, heads, rows) {
  if (!rows.length) return toast("Nothing to export");
  // A leading = + - @ would run as a formula in a spreadsheet, so those cells get a quote mark in front.
  const cell = (v) => { let s = String(v ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["﻿" + [heads, ...rows].map((r) => r.map(cell).join(",")).join("\r\n")], { type: "text/csv" }));
  a.download = CFG.site + "-" + name + "-" + new Date().toLocaleDateString("en-CA") + ".csv"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
/* Resolves to null when cancelled, otherwise to the values of the named fields inside. */
function modal({ title, html, ok = "Confirm", danger = false }) {
  return new Promise((done) => {
    const prev = document.activeElement, ov = document.createElement("div"); ov.className = "o-ov";
    ov.innerHTML = `<form class="o-dlg" role="dialog" aria-modal="true" aria-labelledby="dlgT"><h2 id="dlgT">${esc(title)}</h2><div class="o-dlg-b">${html}</div><div class="o-dlg-f"><button class="btn" type="button" data-x>Cancel</button><button class="btn ${danger ? "danger-solid" : "primary"}" type="submit">${esc(ok)}</button></div></form>`;
    const end = (v) => { document.removeEventListener("keydown", key); ov.remove(); document.body.classList.remove("modal-open"); prev?.focus?.(); done(v); };
    const key = (e) => {
      if (e.key === "Escape") return end(null);
      if (e.key !== "Tab") return;
      const f = $$("button,input,select,textarea", ov), i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    };
    document.body.append(ov); document.body.classList.add("modal-open"); document.addEventListener("keydown", key);
    $("[data-x]", ov).onclick = () => end(null); ov.onmousedown = (e) => { if (e.target === ov) end(null); };
    $("form", ov).onsubmit = (e) => { e.preventDefault(); end(Object.fromEntries($$("input,textarea,select", ov).map((x) => [x.name, x.type === "checkbox" ? x.checked : x.value]))); };
    ($("input:not([type=checkbox]),textarea", ov) || $("[type=submit]", ov)).focus();
  });
}

/* ---------- dashboard ---------- */
/* Signup forms ask for an email only, so that stands in for the name. */
const who = (l) => l.name || (isEmail(l.email) ? l.email : l.phone) || "No name";
const leadRows = (list) => list.map((l) => { const href = "#/messages/" + encodeURIComponent(l.id); return `<tr class="click${l.archived ? " is-archived" : ""}" data-href="${href}"><td><a href="${href}"><b>${esc(who(l))}</b></a></td><td>${esc(l.topic)}</td><td>${esc(isEmail(l.email) ? l.email : l.phone)}</td><td>${badge(l.archived ? "archived" : l.status)}</td><td class="muted nowrap">${esc(when(l.created_at))}</td></tr>`; });
const LEAD_HEADS = ["Name", "About", "Contact", "Status", "Received"];
const payBadge = (o) => o.paid ? badge("paid") : o.status === "cancelled" ? "" : badge("due", "not paid");
const orderRows = (list) => list.map((o) => `<tr class="click" data-href="#/orders/${o.id}"><td><a href="#/orders/${o.id}"><b>${esc(o.order_number)}</b></a></td><td>${esc(o.name)}</td><td>${money(o.total_cents)}</td><td>${badge(o.status, ORDER_WORD[o.status])}</td><td>${payBadge(o) || "-"}</td><td class="muted nowrap">${esc(when(o.created_at))}</td></tr>`);
const ORDER_HEADS = ["Order", "Customer", "Total", "Status", "Payment", "Placed"];
function dashboard() {
  const L = DATA.leads.filter((l) => l.status !== "spam" && !l.archived), fresh = L.filter((l) => l.status === "new").length;
  const stats = [stat("New " + LEADS.many, fresh, fresh ? "waiting for an answer" : "all caught up", "#/messages")];
  if (STORE) {
    const O = STORE.orders, due = O.filter((o) => !o.paid && o.status !== "cancelled"), subs = STORE.subscribers.filter((s) => !s.unsubscribed_at);
    stats.push(stat("Orders to prepare", O.filter((o) => o.status === "new").length, O.filter((o) => o.status === "ready").length + " ready for pickup", "#/orders"),
      stat("Still to be paid", money(due.reduce((a, o) => a + o.total_cents, 0)), plural(due.length, "order")),
      stat("Subscribers", subs.length, subs.filter((s) => within(s.created_at, 30)).length + " in the last 30 days", "#/subscribers"));
  } else {
    stats.push(stat("In progress", L.filter((l) => l.status === "open" || l.status === "replied").length, "open or replied"),
      stat("Last 7 days", L.filter((l) => within(l.created_at, 7)).length, LEADS.many), stat("Last 30 days", L.filter((l) => within(l.created_at, 30)).length, LEADS.many));
  }
  const bad = DATA.email_log.filter((e) => e.status !== "sent" && within(e.created_at, 7)).length;
  view.innerHTML = (bad ? `<div class="banner warn">${plural(bad, "email")} did not go out in the last 7 days. <a href="#/emails">See the email log</a></div>` : "") +
    `<div class="grid g4">${stats.join("")}</div>` +
    (STORE ? `<div class="card">${head("Latest orders", '<a class="btn sm" href="#/orders">All orders</a>')}${table(ORDER_HEADS, orderRows(STORE.orders.slice(0, 5)), "No orders yet.")}</div>` : "") +
    `<div class="card">${head("Latest " + LEADS.many, '<a class="btn sm" href="#/messages">See all</a>')}${table(LEAD_HEADS, leadRows(L.slice(0, STORE ? 5 : 8)), "No " + LEADS.many + " yet.")}</div>`;
}

/* ---------- messages ---------- */
/* True when there is no half-written reply or unsaved setting, or the person agrees to lose it. */
async function keepDraft() {
  const r = $("#rep");
  if (settingsDirty()) return !!(await modal({ title: "Your changes have not been saved", ok: "Discard changes", danger: true, html: "<p>Going on will put the settings back as they were.</p>" }));
  return !r || !r.value.trim() || !!(await modal({ title: "Your reply has not been sent", ok: "Discard reply", danger: true, html: "<p>Going on will throw away what you wrote.</p>" }));
}
function messages() {
  const f = F.messages;
  const show = (l) => f.status === "archived" ? l.archived : !l.archived && (f.status === "active" ? l.status !== "spam" : l.status === f.status);
  const list = () => DATA.leads.filter((l) => show(l) && hit(f.q, l.name, l.email, l.phone, l.topic, l.body, l.zip, l.notes, ...(l.details || []).flat()));
  view.innerHTML = listPage(f, "Search " + LEADS.many, [["active", "All current"], ["new", "New"], ["open", "Open"], ["replied", "Replied"], ["closed", "Closed"], ["spam", "Spam"], ["archived", "Archived"]]);
  bindList(f, () => { $("#list").innerHTML = table(LEAD_HEADS, leadRows(list()), DATA.leads.length ? "Nothing matches." : "No " + LEADS.many + " yet."); },
    () => csv(LEADS.many.replace(/\s+/g, "-"), ["Received", "Name", "Email", "Phone", "ZIP", "About", "Message", "Status", "Notes"], list().map((l) => [when(l.created_at), l.name, isEmail(l.email) ? l.email : "", l.phone, l.zip, l.topic, l.body, l.status, l.notes])));
}
function message(id) {
  const l = DATA.leads.find((x) => x.id === id);
  if (!l) { view.innerHTML = missing("#/messages", TITLES.messages); return; }
  const mail = isEmail(l.email), first = (l.name || "").split(/\s+/)[0], phone = tel(l.phone);
  const kv = [["Name", esc(l.name || "Not given")], mail && ["Email", `<a href="mailto:${esc(l.email)}">${esc(l.email)}</a>`], l.phone && ["Phone", `<a href="tel:${esc(phone)}">${esc(l.phone)}</a>`], l.zip && ["ZIP", esc(l.zip)], ["About", esc(l.topic)], ...(l.details || []).map(([k, v]) => [esc(k), esc(v)]), l.page && ["Sent from", esc(l.page)], ["Received", esc(when(l.created_at))], l.replied_at && ["Replied", esc(when(l.replied_at)) + (l.replied_by ? " by " + esc(l.replied_by) : "")]].filter(Boolean);
  view.innerHTML = back("#/messages", TITLES.messages) + `<div class="grid g3"><div>
    <div class="card">${head(who(l), badge(l.archived ? "archived" : l.status))}<div class="pre">${esc(l.body || "No message was written.")}</div></div>
    ${mail ? `<div class="card"><h2>Reply by email</h2><label>Your reply${first ? " to " + esc(first) : ""}<textarea id="rep" class="txt" maxlength="4000"></textarea></label><p class="muted" style="margin:0 0 12px">Sent from ${esc(CFG.name)}. Their answer goes to ${esc(CFG.inbox)}.</p><button class="btn primary" id="repBtn" type="button">Send reply</button></div>` : ""}
    </div><div><div class="card"><h2>Details</h2><div class="kv">${kv.map(([k, v]) => `<div>${k}</div><div>${v}</div>`).join("")}</div>${phone ? `<div class="act"><a class="btn" href="tel:${esc(phone)}">Call</a><a class="btn" href="sms:${esc(phone)}">Text</a></div>` : ""}</div>
    <div class="card"><h2>Follow-up</h2><label>Status<select id="st">${LEAD_STATUSES.map((s) => `<option value="${s}"${s === l.status ? " selected" : ""}>${cap(s)}</option>`).join("")}</select></label><label>Private notes<textarea id="nt" class="txt" maxlength="4000">${esc(l.notes || "")}</textarea></label><div class="act" style="margin-top:4px"><button class="btn primary" id="svBtn" type="button">Save</button><button class="btn" id="arBtn" type="button">${l.archived ? "Move back" : "Archive"}</button></div></div></div></div>`;
  $("#svBtn").onclick = () => busy($("#svBtn"), async () => {
    const b = { action: "leads.update", id: l.id, status: $("#st").value, notes: $("#nt").value };
    if (!(await keepDraft())) return;
    await act(b); await reload("Saved");
  });
  $("#arBtn").onclick = () => busy($("#arBtn"), async () => {
    if (!(await keepDraft())) return;
    await act({ action: "leads.archive", id: l.id, archived: !l.archived }); await load(); location.hash = "#/messages"; toast(l.archived ? "Moved back" : "Archived");
  });
  if (mail) $("#repBtn").onclick = () => busy($("#repBtn"), async () => {
    const reply = $("#rep").value.trim(), notes = $("#nt").value;
    if (reply.length < 2) { $("#rep").focus(); throw new Error("Write a reply first."); }
    if (!(await modal({ title: "Send this reply to " + l.email + "?", ok: "Send reply", html: `<div class="pre">${esc(reply)}</div>` }))) return;
    if (notes !== (l.notes || "")) await act({ action: "leads.update", id: l.id, status: l.status, notes });
    await act({ action: "leads.reply", id: l.id, reply }); await reload("Reply sent");
  });
}

/* ---------- orders ---------- */
function orders() {
  const f = F.orders;
  const show = (o) => f.status === "all" || (f.status === "open" ? o.status === "new" || o.status === "ready" : f.status === "unpaid" ? !o.paid && o.status !== "cancelled" : o.status === f.status);
  const list = () => STORE.orders.filter((o) => show(o) && hit(f.q, o.order_number, o.name, o.email, o.phone, o.notes, ...o.items.map((i) => i.title + " " + i.variant)));
  view.innerHTML = listPage(f, "Search orders", [["open", "Open orders"], ["new", "New"], ["ready", "Ready for pickup"], ["unpaid", "Not paid"], ["picked_up", "Picked up"], ["cancelled", "Cancelled"], ["all", "All orders"]]);
  bindList(f, () => { $("#list").innerHTML = table(ORDER_HEADS, orderRows(list()), STORE.orders.length ? "Nothing matches." : "No orders yet. Merch orders from the website will show up here."); },
    () => csv("orders", ["Order", "Placed", "Name", "Email", "Phone", "Items", "Total", "Status", "Paid", "Notes"], list().map((o) => [o.order_number, when(o.created_at), o.name, o.email, o.phone, o.items.map((i) => i.qty + " x " + i.title + " (" + i.variant + ")").join("; "), (o.total_cents / 100).toFixed(2), ORDER_WORD[o.status], o.paid ? "yes" : "no", o.notes])));
}
function order(id) {
  const o = STORE.orders.find((x) => String(x.id) === id);
  if (!o) { view.innerHTML = missing("#/orders", "Orders"); return; }
  const btn = (k, label, cls = "") => `<button class="btn ${cls}" type="button" data-do="${k}">${label}</button>`;
  const acts = [o.status === "new" && btn("ready", "Mark ready", "primary"), o.status === "ready" && btn("picked", "Mark picked up", "primary"), o.status === "ready" && btn("email", "Email customer again"),
    o.status !== "cancelled" && btn("paid", o.paid ? "Mark not paid" : "Mark paid"), o.status !== "new" && btn("reopen", "Back to new"), (o.status === "new" || o.status === "ready") && btn("cancel", "Cancel order", "danger")].filter(Boolean);
  view.innerHTML = back("#/orders", "Orders") + `<div class="grid g3"><div><div class="card">${head("Order " + o.order_number, badge(o.status, ORDER_WORD[o.status]) + payBadge(o))}
    ${table(["Item", "Option", "Quantity", "Price"], o.items.map((i) => `<tr><td><b>${esc(i.title)}</b></td><td>${esc(i.variant)}</td><td>${i.qty}</td><td>${money(i.unit_cents * i.qty)}</td></tr>`), "No items.")}
    <p class="right" style="font-size:16px;margin:14px 0 0"><b>Total ${money(o.total_cents)}</b></p></div>
    ${o.notes ? `<div class="card"><h2>Customer notes</h2><div class="pre">${esc(o.notes)}</div></div>` : ""}</div>
    <div><div class="card"><h2>Next step</h2><div class="act" style="margin-top:0">${acts.join("")}</div></div>
    <div class="card"><h2>Customer</h2><div class="kv"><div>Name</div><div>${esc(o.name)}</div><div>Email</div><div><a href="mailto:${esc(o.email)}">${esc(o.email)}</a></div><div>Phone</div><div><a href="tel:${esc(tel(o.phone))}">${esc(o.phone)}</a></div><div>Placed</div><div>${esc(when(o.created_at))}</div></div></div></div></div>`;
  /* Sends the status on screen along, so two people cannot change the same order at once without noticing. */
  const save = async (b, msg) => {
    let r;
    try { r = await act({ action: "orders.update", id: String(o.id), from: o.status, ...b }); }
    catch (e) { if (/someone else/.test(e.message)) { await reload(); throw new Error("Someone else just changed this order. Here is the latest."); } throw e; }
    await reload(); toast(r.email === "failed" ? "Marked ready, but the email did not go out. Try “Email customer again”." : r.email === "sent" ? "Marked ready, and the customer was emailed" : msg, r.email === "failed" ? 7000 : undefined);
  };
  const DO = {
    ready: async () => { const r = await modal({ title: `Is order ${o.order_number} ready?`, ok: "Mark ready", html: `<label class="o-chk"><input type="checkbox" name="mail" checked><span>Email ${esc(o.email)} that it can be picked up</span></label>` }); if (r) await save({ status: "ready", notify: r.mail }, "Marked ready. No email was sent."); },
    picked: async () => { const r = await modal({ title: `Was order ${o.order_number} picked up?`, ok: "Mark picked up", html: o.paid ? "<p>It is already marked paid.</p>" : `<label class="o-chk"><input type="checkbox" name="paid" checked><span>They paid ${money(o.total_cents)}</span></label>` }); if (r) await save({ status: "picked_up", ...(r.paid ? { paid: true } : {}) }, "Marked picked up"); },
    email: async () => { if (!(await modal({ title: "Email the customer again?", ok: "Send email", html: `<p>${esc(o.email)} will get another “order is ready” email.</p>` }))) return; const r = await act({ action: "orders.email_ready", id: String(o.id) }); await reload(r.email === "sent" ? "Email sent" : "The email did not go out. Try again in a few minutes."); },
    paid: () => save({ paid: !o.paid }, o.paid ? "Marked not paid" : "Marked paid"),
    reopen: async () => { if (await modal({ title: `Move ${o.order_number} back to new?`, ok: "Move back", html: "<p>No email is sent.</p>" })) await save({ status: "new" }, "Moved back to new"); },
    cancel: async () => { if (await modal({ title: `Cancel order ${o.order_number}?`, ok: "Yes, cancel it", danger: true, html: "<p>The customer is not emailed, so let them know yourself.</p>" })) await save({ status: "cancelled" }, "Order cancelled"); },
  };
  $$("[data-do]", view).forEach((b) => { b.onclick = () => busy(b, DO[b.dataset.do]); });
}

/* ---------- subscribers ---------- */
function subscribers() {
  const f = F.subscribers;
  const list = () => STORE.subscribers.filter((s) => !s.unsubscribed_at === (f.status === "on") && hit(f.q, s.email, s.source));
  view.innerHTML = listPage(f, "Search emails", [["on", "Subscribed"], ["off", "Unsubscribed"]]);
  bindList(f, () => {
    const on = f.status === "on";
    $("#list").innerHTML = table(["Email", "Joined from", "Joined", on ? "" : "Left"], list().map((s) => `<tr><td><b>${esc(s.email)}</b></td><td>${esc(s.source || "website")}</td><td class="muted nowrap">${esc(when(s.created_at))}</td><td${on ? ' class="right"' : ""}>${on ? `<button class="btn sm" type="button" data-un="${esc(s.email)}">Unsubscribe</button>` : esc(when(s.unsubscribed_at))}</td></tr>`), STORE.subscribers.length ? "Nothing matches." : "No subscribers yet.");
    $$("[data-un]").forEach((b) => { b.onclick = () => busy(b, async () => {
      if (!(await modal({ title: "Unsubscribe " + b.dataset.un + "?", ok: "Unsubscribe", danger: true, html: "<p>They can join again on the website. You cannot add them back from here.</p>" }))) return;
      await act({ action: "subscribers.unsubscribe", email: b.dataset.un }); await reload("Unsubscribed");
    }); });
  }, () => csv("subscribers", ["Email", "Joined from", "Joined", "Unsubscribed"], list().map((s) => [s.email, s.source, when(s.created_at), when(s.unsubscribed_at)])));
}

/* ---------- email log and users ---------- */
const MAIL_KIND = { admin_signin: "Sign-in link", lead_reply: "Reply", order_ready: "Order ready", lead_notification: "Website email" };
function emails() {
  view.innerHTML = `<p class="muted" style="margin-top:0">The latest emails sent by the website and by this admin.</p><div class="card">${table(["To", "Type", "Subject", "Result", "Sent"], DATA.email_log.map((e) => `<tr><td><b>${esc(e.recipient)}</b></td><td>${esc(MAIL_KIND[e.template_slug] || "Email")}</td><td>${e.error === e.subject ? "" : esc(e.subject)}${e.error ? `<div class="muted">${esc(e.error)}</div>` : ""}</td><td>${badge(e.status === "pending_provider" ? "pending" : e.status)}</td><td class="muted nowrap">${esc(when(e.created_at))}</td></tr>`), "No emails yet.")}</div>`;
}
const ROLE = { staff: "Staff", admin: "Manager" };
function users() {
  if (!canManage()) { view.innerHTML = `<div class="card"><h2>Who can sign in</h2><p style="margin:0">You are signed in as <b>${esc(DATA.admin.email)}</b>. To add or remove someone, contact CapraFlo.</p></div>`; return; }
  const me = DATA.admin.email.toLowerCase(), team = DATA.team.filter((t) => t.site_id === CFG.site);
  view.innerHTML = `<div class="card">${head("Who can sign in", '<button class="btn primary" id="addBtn" type="button">Add someone</button>')}
    ${table(["Email", "Access", ""], team.map((t) => `<tr><td><b>${esc(t.email)}</b></td><td>${esc(ROLE[t.role] || t.role)}</td><td class="right">${t.email.toLowerCase() === me ? "" : `<button class="btn sm danger" type="button" data-rm="${esc(t.email)}">Remove</button>`}</td></tr>`), "Nobody from " + CFG.name + " has been added yet.")}
    <p class="muted" style="margin:14px 0 0">CapraFlo can always sign in and is not listed. Staff can use every page. Managers can also add and remove people.</p></div>`;
  $("#addBtn").onclick = () => busy($("#addBtn"), async () => {
    const r = await modal({ title: "Add someone", ok: "Add", html: `<p>They will be able to sign in to the ${esc(CFG.name)} admin with this email. No email is sent now.</p><label>Email<input type="email" name="email" required maxlength="200"></label><label>Access<select name="role"><option value="staff">Staff</option><option value="admin">Manager</option></select></label>` });
    if (r) { await act({ action: "team.add", email: r.email.trim(), role: r.role }); await reload("Added"); }
  });
  $$("[data-rm]").forEach((b) => { b.onclick = () => busy(b, async () => {
    if (!(await modal({ title: "Remove " + b.dataset.rm + "?", ok: "Remove", danger: true, html: "<p>They are signed out right away and cannot sign in again.</p>" }))) return;
    await act({ action: "team.remove", email: b.dataset.rm }); await reload("Removed");
  }); });
}

/* ---------- site settings ---------- */
const settingInputs = () => $$("#setForm [data-k]"), settingsDirty = () => settingInputs().some((x) => x.value !== x.dataset.was);
async function settings() {
  view.innerHTML = '<div class="card"><p class="muted" style="margin:0">Loading…</p></div>';
  let s;
  try { s = (await api("/api/admin/settings")).sites.find((x) => x.id === CFG.site); if (!s) throw new Error("No settings are available for this site."); }
  catch (e) { if (e.message !== "signed out" && location.hash.startsWith("#/settings")) view.innerHTML = `<div class="card"><p style="margin:0">${esc(e.message)}</p></div>`; return; }
  if (!location.hash.startsWith("#/settings")) return; // they moved on while it loaded
  const field = (f, grp) => {
    const a = `data-k="${esc(f.key)}" data-grp="${grp}" data-was="${esc(f.value)}" data-label="${esc(f.label)}" data-danger="${esc(f.danger || "")}"${f.required ? " required" : ""}${s.can_edit ? "" : " disabled"}`;
    const box = f.type === "select" ? `<select ${a}>${f.options.map((o) => `<option${o === f.value ? " selected" : ""}>${esc(o)}</option>`).join("")}</select>` : f.type === "textarea" ? `<textarea class="txt" ${a}>${esc(f.value)}</textarea>` : `<input type="${f.type === "email" || f.type === "url" ? f.type : "text"}" value="${esc(f.value)}" autocomplete="off" ${a}>`;
    return `<label>${esc(f.label)}${f.required ? "" : ' <span class="opt">optional</span>'}${box}${f.help ? `<span class="help">${esc(f.help)}</span>` : ""}</label>`;
  };
  const card = (title, fields, grp, note) => `<div class="card"><h2>${esc(title)}</h2>${note ? `<p class="muted">${esc(note)}</p>` : ""}<div class="fields">${fields.map((f) => field(f, grp)).join("")}</div></div>`;
  view.innerHTML = (s.can_edit ? "" : '<div class="banner warn">You can see these settings but not change them. Contact CapraFlo for changes.</div>') + (s.info ? `<p class="muted" style="margin-top:0">${esc(s.info)}</p>` : "") +
    `<form id="setForm">${s.groups.map((g) => card(g.title, g.fields, "values")).join("")}${s.notes.length ? card("Tracking and notes", s.notes, "notes", "Reminders only. They do not change the website.") : ""}${s.can_edit ? '<button class="btn primary" type="submit" id="setBtn">Save settings</button>' : ""}</form>`;
  $("#setForm").onsubmit = (e) => { e.preventDefault(); busy($("#setBtn"), async () => {
    const ch = settingInputs().filter((x) => x.value !== x.dataset.was), mail = ch.filter((x) => x.dataset.grp === "values");
    if (!ch.length) return toast("Nothing changed");
    const live = mail.some((x) => x.dataset.danger && x.value === x.dataset.danger);
    if (mail.length && !(await modal({ title: "Save these changes?", ok: "Save", html: `<p>They take effect right away.</p>${mail.map((x) => `<p><b>${esc(x.dataset.label)}</b><br>${esc(x.value || "(empty)")}</p>`).join("")}${live ? '<p class="o-warn">Real recipients will start getting this site’s email.</p>' : ""}` }))) return;
    const pick = (g) => Object.fromEntries(ch.filter((x) => x.dataset.grp === g).map((x) => [x.dataset.k, x.value]));
    await api("/api/admin/settings", { scope: "site", site_id: CFG.site, values: pick("values"), notes: pick("notes"), confirm_live: live });
    ch.forEach((x) => { x.dataset.was = x.value; }); await settings(); toast("Settings saved");
  }); };
}

/* ---------- start ---------- */
(async () => {
  const u = new URL(location.href), link = u.searchParams.get("token");
  try { token = sessionStorage.getItem(KEY); } catch { /* private mode */ }
  if (link) {
    history.replaceState(null, "", u.pathname + u.hash); // keep the one-time link out of the address bar
    try { keep((await api("/api/admin/verify-token", { token: link }, true)).token); } catch (e) { return signedOut(e.message + " Ask for a new one below.", true); }
  }
  if (!token) return signedOut();
  document.body.insertAdjacentHTML("beforeend", '<p id="boot" class="muted" style="padding:40px;text-align:center">Loading…</p>');
  try { await load(); route(); } catch (e) { if (e.message !== "signed out") signedOut(e.message, true); } finally { $("#boot").remove(); }
})();
})();
