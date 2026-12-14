// Client billing pages for the CapraFlo hub admin (capraflo.com/admin): Invoices, Clients, Recurring. Owners only.
// Data comes from the hub Worker (capraflo-admin-api, src/billing.js):
//   GET /api/admin/billing, GET /api/admin/billing/invoice?id=, POST /api/admin/billing { action, ... }
// Payment is always marked by hand. Zelle, Venmo and PayPal do not report back to this admin.
(function (root) {
  "use strict";
  root.CFBilling = function (ctx) {
    var R = ctx.R, $ = ctx.$, $$ = ctx.$$;
    var B = null;
    var F = { q: "", st: "open" }, CQ = { q: "" };
    var PAGES = { invoices: "Invoices", clients: "Clients", recurring: "Recurring" };
    var PER = { monthly: 1, quarterly: 3, yearly: 12 };
    var SHORT = { monthly: "/mo", quarterly: "/qtr", yearly: "/yr" };

    /* ---------- helpers ---------- */
    function esc(s) { return R.esc(s == null ? "" : s); }
    function money(c) {
      var cur = (B && B.settings && B.settings.currency) || "USD";
      try { return new Intl.NumberFormat("en-US", { style: "currency", currency: cur }).format((Number(c) || 0) / 100); }
      catch (e) { return "$" + ((Number(c) || 0) / 100).toFixed(2); }
    }
    function price(c) { return Number(c) ? (Number(c) / 100).toFixed(2) : ""; }
    function toCents(v) { var n = Math.round(parseFloat(String(v == null ? "" : v).replace(/[$,\s]/g, "")) * 100); return isFinite(n) && n > 0 ? n : 0; }
    function dshort(ymd) {
      if (!ymd) return "";
      var d = new Date(String(ymd).slice(0, 10) + "T12:00:00Z");
      return isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });
    }
    function addDays(ymd, n) { var d = new Date(ymd + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
    function hq() { var h = location.hash, i = h.indexOf("?"); return new URLSearchParams(i < 0 ? "" : h.slice(i + 1)); }
    function sum(list) { return list.reduce(function (n, x) { return n + (Number(x.total_cents) || 0); }, 0); }
    function perMonth(p) { return Math.round((Number(p.total_cents) || 0) / (PER[p.interval] || 1)); }
    function clientById(id) { return (B && id && B.clients.filter(function (c) { return c.id === id; })[0]) || null; }
    function siteById(id) { return (B && id && B.sites.filter(function (s) { return s.id === id; })[0]) || null; }
    function real(list) { return list.filter(function (i) { return !Number(i.is_test); }); }
    function load() { return ctx.api("/api/admin/billing").then(function (d) { B = d; return d; }); }
    function post(body) { return ctx.api("/api/admin/billing", { method: "POST", body: body }); }
    function fail(e) { ctx.toast((e && e.message) || String(e)); }
    function refresh() { ctx.route(); }
    function emailNote(r, ok) { return r && r.email && r.email.status !== "sent" ? "Saved, but the email did not send: " + (r.email.error || r.email.status) : ok; }

    // Load fresh data, then draw, unless the person has moved to another page in the meantime.
    function page(view, draw) {
      if (ctx.demo) { view.innerHTML = '<div class="card empty"><p>Billing needs the live admin. The offline demo has no billing data.</p></div>'; return; }
      var h = location.hash;
      if (!B) view.innerHTML = '<div class="card"><p class="muted">Loading billing…</p></div>';
      load().then(function (d) { if (location.hash === h) draw(d); })
        .catch(function (e) { if (location.hash === h) view.innerHTML = '<div class="card"><p class="muted">' + esc(e.message || String(e)) + "</p></div>"; });
    }
    function kpis(list) {
      return '<div class="kpis">' + list.map(function (k) {
        return '<div class="kpi"><div class="kpi-l">' + esc(k[0]) + '</div><div class="kpi-v tnum">' + esc(k[1]) + '</div><div class="kpi-s">' + esc(k[2]) + "</div></div>";
      }).join("") + "</div>";
    }
    function statusOf(i) {
      if (i.status === "paid") return ["b-live", "Paid"];
      if (i.status === "void") return ["", "Void"];
      if (i.status === "draft") return ["", "Draft"];
      return i.overdue ? ["b-closed", "Overdue"] : ["b-open", "Unpaid"];
    }
    function badge(i) { var s = statusOf(i); return '<span class="badge ' + s[0] + '">' + s[1] + "</span>" + (Number(i.is_test) ? ' <span class="tag tag-n">Test</span>' : ""); }
    function clickRows(scope) {
      $$("tr[data-go]", scope).forEach(function (tr) {
        tr.onclick = function (e) { if (e.target.closest("a,button")) return; location.hash = tr.getAttribute("data-go"); };
      });
    }
    function invoiceRows(list, showClient) {
      if (!list.length) return '<div class="empty"><p>No invoices here yet.</p></div>';
      return '<table class="t"><thead><tr><th>Invoice</th>' + (showClient ? "<th>Client</th>" : "") + '<th>Issued</th><th>Due</th><th class="num">Total</th><th>Status</th></tr></thead><tbody>' + list.map(function (i) {
        return '<tr class="click" data-go="#/invoices/' + esc(i.id) + '"><td data-label="Invoice"><a href="#/invoices/' + esc(i.id) + '"><b>' + esc(i.invoice_number) + "</b></a></td>" +
          (showClient ? '<td data-label="Client">' + esc(i.bill_org || i.bill_name) + '<br><span class="muted">' + esc(i.bill_email) + "</span></td>" : "") +
          '<td data-label="Issued">' + esc(dshort(i.issue_date)) + '</td><td data-label="Due">' + esc(i.due_date ? dshort(i.due_date) : "On receipt") + '</td><td data-label="Total" class="num tnum">' + esc(money(i.total_cents)) + '</td><td data-label="Status">' + badge(i) + "</td></tr>";
      }).join("") + "</tbody></table>";
    }

    // A small dialog. `submit(values)` may return a promise; on error the message shows in the dialog and it stays open.
    function modal(title, html, ok, opts) {
      opts = opts || {};
      return new Promise(function (resolve) {
        var wrap = document.createElement("div");
        wrap.className = "bl-modal";
        wrap.innerHTML = '<form class="card bl-dlg" role="dialog" aria-modal="true" aria-label="' + esc(title) + '" novalidate><h2>' + esc(title) + "</h2>" + html +
          '<p class="bl-err" role="alert"></p><div class="row"><span class="grow"></span><button type="button" class="btn" data-x>Cancel</button><button type="submit" class="btn ' + (opts.danger ? "danger" : "primary") + '">' + esc(ok) + "</button></div></form>";
        document.body.appendChild(wrap);
        var form = wrap.querySelector("form"), last = document.activeElement;
        function close(v) { wrap.remove(); document.removeEventListener("keydown", onKey); if (last && last.focus) last.focus(); resolve(v); }
        function onKey(e) { if (e.key === "Escape") close(null); }
        document.addEventListener("keydown", onKey);
        wrap.querySelector("[data-x]").onclick = function () { close(null); };
        wrap.addEventListener("mousedown", function (e) { if (e.target === wrap) close(null); });
        if (opts.wire) opts.wire(form);
        form.onsubmit = function (e) {
          e.preventDefault();
          var v = {};
          $$("[name]", form).forEach(function (el) { v[el.name] = el.type === "checkbox" ? el.checked : el.value; });
          if (!opts.submit) return close(v);
          var btn = form.querySelector('button[type="submit"]');
          btn.disabled = true;
          Promise.resolve(opts.submit(v, form)).then(function (r) { close(r === undefined ? v : r); })
            .catch(function (err) { btn.disabled = false; form.querySelector(".bl-err").textContent = (err && err.message) || String(err); });
        };
        var f = form.querySelector("input:not([type=hidden]),select,textarea");
        if (f) f.focus();
      });
    }
    function field(name, label, value, type, ph, help) {
      return "<label>" + esc(label) + '<input name="' + name + '" type="' + (type || "text") + '" value="' + esc(value == null ? "" : value) + '" placeholder="' + esc(ph || "") + '" autocomplete="off">' + (help ? '<span class="help">' + esc(help) + "</span>" : "") + "</label>";
    }
    function area(name, label, value, ph) { return "<label>" + esc(label) + '<textarea name="' + name + '" placeholder="' + esc(ph || "") + '">' + esc(value || "") + "</textarea></label>"; }
    function check(name, label, on) { return '<label class="bl-check"><input type="checkbox" name="' + name + '"' + (on ? " checked" : "") + "> " + esc(label) + "</label>"; }
    function svcList() { return '<datalist id="blSvc">' + (B ? B.services : []).filter(function (s) { return Number(s.active); }).map(function (s) { return '<option value="' + esc(s.name) + '">'; }).join("") + "</datalist>"; }
    // Typing a saved service fills in its usual price when the price is still empty.
    function svcPrice(input) {
      var svc = (B ? B.services : []).filter(function (s) { return s.name === input.value; })[0];
      var p = input.closest(".bl-line").querySelector('[data-f="p"]');
      if (svc && Number(svc.unit_price_cents) && !toCents(p.value)) p.value = price(svc.unit_price_cents);
    }

    /* ---------- Invoices ---------- */
    function invoicesPage(view) {
      page(view, function (d) {
        var all = real(d.invoices);
        var open = all.filter(function (i) { return i.status === "sent"; }), late = open.filter(function (i) { return i.overdue; });
        var since = Date.now() - 30 * 864e5;
        var paid = all.filter(function (i) { return i.status === "paid" && Date.parse(i.paid_at) >= since; });
        var drafts = all.filter(function (i) { return i.status === "draft"; });
        var opts = [["open", "Unpaid"], ["overdue", "Overdue"], ["draft", "Drafts"], ["paid", "Paid"], ["void", "Void"], ["all", "All"], ["test", "Test invoices"]];
        view.innerHTML = kpis([["Outstanding", money(sum(open)), open.length + " unpaid"], ["Overdue", money(sum(late)), late.length + " past due"], ["Paid, last 30 days", money(sum(paid)), paid.length + " paid"], ["Drafts", String(drafts.length), "not sent yet"]]) +
          '<div class="panel"><div class="toolbar bl-tb"><input id="blQ" type="search" placeholder="Search number, client, email" aria-label="Search invoices" value="' + esc(F.q) + '" autocomplete="off">' +
          '<select id="blSt" aria-label="Show">' + opts.map(function (o) { return '<option value="' + o[0] + '"' + (F.st === o[0] ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select>" +
          '<span class="grow"></span><a class="btn primary sm" href="#/invoices/new">New invoice</a></div><div id="blRows"></div></div>' + settingsCard(d);
        function draw() {
          var q = F.q.trim().toLowerCase();
          var list = d.invoices.filter(function (i) {
            if (F.st === "test") { if (!Number(i.is_test)) return false; }
            else if (Number(i.is_test)) return false;
            else if (F.st === "open" && i.status !== "sent") return false;
            else if (F.st === "overdue" && !i.overdue) return false;
            else if (["draft", "paid", "void"].indexOf(F.st) >= 0 && i.status !== F.st) return false;
            return !q || [i.invoice_number, i.bill_name, i.bill_org, i.bill_email].join(" ").toLowerCase().indexOf(q) >= 0;
          });
          $("#blRows").innerHTML = invoiceRows(list, true);
          clickRows($("#blRows"));
        }
        $("#blQ").oninput = function () { F.q = this.value; draw(); };
        $("#blSt").onchange = function () { F.st = this.value; draw(); };
        draw();
        wireSettings(view);
      });
    }

    function settingsCard(d) {
      var s = d.settings;
      var f = function (k, label, ph, help, type) { return "<label>" + esc(label) + '<input data-set="' + k + '" type="' + (type || "text") + '" value="' + esc(s[k]) + '" placeholder="' + esc(ph || "") + '" autocomplete="off">' + (help ? '<span class="help">' + esc(help) + "</span>" : "") + "</label>"; };
      var t = function (k, label, ph) { return "<label>" + esc(label) + '<textarea data-set="' + k + '" placeholder="' + esc(ph || "") + '">' + esc(s[k]) + "</textarea></label>"; };
      return '<details class="card bl-set"><summary><b>Invoice settings</b> <span class="muted">how clients pay, who invoices come from, numbering</span></summary>' +
        '<h3>Ways to pay</h3><p class="muted">Each one you fill in shows on every unpaid invoice and in the invoice email. Leave one empty to not offer it. None of these services tells this admin when money arrives, so you mark each invoice paid yourself.</p>' +
        '<div class="fieldgrid">' + f("zelle", "Zelle (email or phone)", "you@example.com") + f("venmo", "Venmo username", "@yourname") + f("paypal", "PayPal.Me name or PayPal email", "paypal.me/yourname") + "</div>" +
        t("payment_instructions", "Other payment instructions (optional)", "Checks payable to ...") +
        '<h3>Sender</h3><div class="fieldgrid">' + f("business_name", "Business name on invoices", "CapraFlo") + f("from_name", "From name", "CapraFlo Billing") +
        f("from_email", "From address", d.sender.email, "Empty uses the hub sender (" + d.sender.email + "). The domain must be set up for Cloudflare Email.", "email") +
        f("reply_to", "Reply-to address", "", "Where client replies go.", "email") + "</div>" +
        '<h3>Numbering and terms</h3><div class="fieldgrid">' + f("invoice_prefix", "Invoice number prefix", "CF-") + f("default_due_days", "Default days to pay", "15", "0 means due on receipt.") +
        f("currency", "Currency", "USD") + f("site_url", "Invoice link address", "https://capraflo.com", "Client links open at this address followed by /invoice/.") + "</div>" +
        t("footer", "Footer on invoices and emails (optional)") +
        '<div class="row"><span class="grow"></span><button class="btn primary sm" type="button" id="blSetSave">Save settings</button></div></details>';
    }
    function wireSettings(view) {
      var btn = $("#blSetSave", view);
      if (!btn) return;
      btn.onclick = function () {
        var values = {};
        $$("[data-set]", view).forEach(function (el) { values[el.getAttribute("data-set")] = el.value; });
        btn.disabled = true;
        post({ action: "settings.save", values: values }).then(function () { ctx.toast("Settings saved"); refresh(); }).catch(function (e) { btn.disabled = false; fail(e); });
      };
    }

    function detailPage(view, id) {
      if (ctx.demo) return page(view);
      var h = location.hash;
      if (!B) view.innerHTML = '<div class="card"><p class="muted">Loading invoice…</p></div>';
      Promise.all([load(), ctx.api("/api/admin/billing/invoice?id=" + encodeURIComponent(id))]).then(function (r) { if (location.hash === h) drawDetail(view, r[0], r[1]); })
        .catch(function (e) { if (location.hash === h) view.innerHTML = '<p><a href="#/invoices">Back to invoices</a></p><div class="card"><p class="muted">' + esc(e.message || String(e)) + "</p></div>"; });
    }
    function drawDetail(view, d, x) {
      var inv = x.invoice, st = inv.status, cl = clientById(inv.client_id);
      $("#pageTitle").textContent = "Invoice " + inv.invoice_number;
      var preview = String(x.url).replace("/invoice/#", "/invoice/?preview=1#");
      var kv = [
        ["Bill to", esc(inv.bill_name) + (inv.bill_org ? '<br><span class="muted">' + esc(inv.bill_org) + "</span>" : "")],
        ["Email", esc(inv.bill_email)],
        cl ? ["Client", '<a href="#/clients/' + esc(cl.id) + '">' + esc(cl.name) + "</a>"] : null,
        ["Issued", esc(dshort(inv.issue_date))],
        ["Due", esc(inv.due_date ? dshort(inv.due_date) : "On receipt")],
        ["Terms", esc(inv.terms || "-")],
        inv.sent_at ? ["Sent", esc(ctx.dt(inv.sent_at))] : null,
        inv.viewed_at ? ["Opened by client", esc(ctx.dt(inv.viewed_at))] : null,
        inv.last_reminder_at ? ["Last reminder", esc(ctx.dt(inv.last_reminder_at))] : null,
        st === "paid" ? ["Paid", esc((inv.paid_method || "") + " on " + ctx.dt(inv.paid_at)) + (inv.paid_reference ? '<br><span class="muted">Ref ' + esc(inv.paid_reference) + "</span>" : "")] : null,
        st === "void" ? ["Voided", esc(ctx.dt(inv.voided_at)) + (inv.void_reason ? '<br><span class="muted">' + esc(inv.void_reason) + "</span>" : "")] : null,
        inv.plan_id ? ["Recurring", "Made by a recurring plan"] : null,
      ].filter(Boolean);
      var A = function (a, label, cls) { return '<button class="btn sm' + (cls ? " " + cls : "") + '" type="button" data-a="' + a + '">' + label + "</button>"; };
      var edit = '<a class="btn sm" href="#/invoices/' + esc(inv.id) + '/edit">Edit</a>';
      var acts = st === "draft" ? A("send", "Send", "primary") + A("paid", "Mark paid") + edit + A("mark_sent", "Mark as sent") + A("test", "Send me a test copy") + A("dup", "Duplicate") + A("delete", "Delete", "danger")
        : st === "sent" ? A("paid", "Mark paid", "primary") + A("remind", "Send reminder") + A("resend", "Resend") + edit + A("test", "Send me a test copy") + A("dup", "Duplicate") + A("void", "Void", "danger") + (Number(inv.is_test) ? A("delete", "Delete", "danger") : "")
        : st === "paid" ? A("unpaid", "Mark unpaid") + A("dup", "Duplicate") + (Number(inv.is_test) ? A("delete", "Delete", "danger") : "")
        : A("dup", "Duplicate") + (Number(inv.is_test) ? A("delete", "Delete", "danger") : "");
      var tot = function (l, v, big) { return '<div class="row' + (big ? " big" : "") + '"><span>' + l + '</span><span class="tnum">' + v + "</span></div>"; };
      view.innerHTML = '<p><a href="' + (cl ? "#/clients/" + esc(cl.id) : "#/invoices") + '">' + (cl ? "Back to " + esc(cl.name) : "Back to invoices") + "</a></p>" +
        '<div class="bl-cols"><div>' +
        '<div class="card"><div class="sect"><div><p class="eyebrow">Invoice ' + esc(inv.invoice_number) + '</p><div class="bl-big tnum">' + esc(money(inv.total_cents)) + "</div></div><div>" + badge(inv) + "</div></div>" +
        '<div class="bl-acts">' + acts + '</div><p class="bl-link muted"><a href="' + esc(preview) + '" target="_blank" rel="noopener">Open what the client sees</a> · <button class="linkbtn" type="button" data-a="copy">Copy the client link</button></p></div>' +
        '<div class="card"><h2>Lines</h2><table class="t"><thead><tr><th>Description</th><th class="num">Qty</th><th class="num">Price</th><th class="num">Amount</th></tr></thead><tbody>' + x.items.map(function (i) {
          return '<tr><td data-label="Description"><b>' + esc(i.description) + "</b>" + (i.detail ? '<br><span class="muted">' + esc(i.detail) + "</span>" : "") + '</td><td data-label="Qty" class="num tnum">' + esc(i.qty) + '</td><td data-label="Price" class="num tnum">' + esc(money(i.unit_price_cents)) + '</td><td data-label="Amount" class="num tnum">' + esc(money(i.line_total_cents)) + "</td></tr>";
        }).join("") + '</tbody></table><div class="bl-tot">' + tot("Subtotal", esc(money(inv.subtotal_cents))) +
        (Number(inv.discount_cents) ? tot(esc(inv.discount_label || "Discount"), "-" + esc(money(inv.discount_cents))) : "") +
        (Number(inv.tax_cents) ? tot("Tax", esc(money(inv.tax_cents))) : "") + tot(st === "paid" ? "Total paid" : "Total due", esc(money(inv.total_cents)), true) + "</div></div>" +
        (inv.notes || inv.internal_notes || inv.payment_instructions ? '<div class="card"><h2>Notes</h2>' +
          (inv.notes ? '<p class="eyebrow">To the client</p><p class="bl-pre">' + esc(inv.notes) + "</p>" : "") +
          (inv.payment_instructions ? '<p class="eyebrow">Payment instructions</p><p class="bl-pre">' + esc(inv.payment_instructions) + "</p>" : "") +
          (inv.internal_notes ? '<p class="eyebrow">Internal (the client never sees this)</p><p class="bl-pre">' + esc(inv.internal_notes) + "</p>" : "") + "</div>" : "") +
        '</div><div><div class="card"><h2>Details</h2><dl class="bl-kv">' + kv.map(function (r) { return "<dt>" + r[0] + "</dt><dd>" + r[1] + "</dd>"; }).join("") + "</dl></div>" +
        '<div class="card"><h2>History</h2>' + (x.events.length ? '<ul class="bl-hist">' + x.events.map(function (e) {
          return "<li><span>" + esc(e.message || e.type) + '</span><span class="muted">' + esc(ctx.dt(e.created_at)) + (e.actor ? " · " + esc(e.actor) : "") + "</span></li>";
        }).join("") + "</ul>" : '<p class="muted">Nothing yet.</p>') + "</div></div></div>";

      $$("[data-a]", view).forEach(function (b) { b.onclick = function () { act(b.getAttribute("data-a")); }; });
      function done(p, ok, after) {
        p.then(function (r) { ctx.toast(emailNote(r, ok)); if (after) after(r); else refresh(); }).catch(fail);
      }
      function act(a) {
        var id = inv.id;
        if (a === "copy") {
          var ok = function () { ctx.toast("Link copied"); };
          if (navigator.clipboard) navigator.clipboard.writeText(x.url).then(ok, function () { window.prompt("Copy the client link", x.url); });
          else window.prompt("Copy the client link", x.url);
          return;
        }
        if (a === "send" || a === "resend") { if (confirm((a === "send" ? "Email invoice " : "Email invoice ") + inv.invoice_number + " to " + inv.bill_email + (a === "resend" ? " again?" : "?"))) done(post({ action: "invoice.send", id: id }), "Invoice sent"); return; }
        if (a === "test") return done(post({ action: "invoice.send", id: id, to_me: true }), "Test copy sent to you");
        if (a === "remind") { if (confirm("Email a payment reminder to " + inv.bill_email + "?")) done(post({ action: "invoice.remind", id: id }), "Reminder sent"); return; }
        if (a === "mark_sent") { if (confirm("Mark as sent without emailing it? Use this when you gave the client the invoice another way.")) done(post({ action: "invoice.mark_sent", id: id }), "Marked as sent"); return; }
        if (a === "unpaid") { if (confirm("Remove the payment and make this invoice unpaid again?")) done(post({ action: "invoice.mark_unpaid", id: id }), "Marked unpaid"); return; }
        if (a === "dup") return done(post({ action: "invoice.duplicate", id: id }), "Copied to a new draft", function (r) { B = null; location.hash = "#/invoices/" + r.id + "/edit"; });
        if (a === "delete") { if (confirm("Delete invoice " + inv.invoice_number + "? This cannot be undone.")) done(post({ action: "invoice.delete", id: id }), "Invoice deleted", function () { location.hash = cl ? "#/clients/" + cl.id : "#/invoices"; }); return; }
        if (a === "void") {
          return modal("Void invoice " + inv.invoice_number, '<p class="muted">The client link will show the invoice as void. Its number is not reused.</p>' + field("reason", "Reason (optional, internal)", "", "text", "Billed twice"), "Void invoice", {
            danger: true, submit: function (v) { return post({ action: "invoice.void", id: id, reason: v.reason }); },
          }).then(function (r) { if (r) { ctx.toast("Invoice voided"); refresh(); } });
        }
        if (a === "paid") {
          return modal("Mark " + inv.invoice_number + " paid", '<p class="muted">' + esc(money(inv.total_cents)) + " from " + esc(inv.bill_org || inv.bill_name) + '.</p><div class="fieldgrid"><label>How they paid<select name="method">' +
            d.paid_methods.map(function (m) { return "<option>" + esc(m) + "</option>"; }).join("") + "</select></label>" + field("paid_on", "Date received", d.today, "date") + "</div>" +
            field("reference", "Reference (optional)", "", "text", "Transaction or check number") + check("notify", "Email a receipt to " + inv.bill_email, false), "Mark paid", {
            submit: function (v) { return post({ action: "invoice.mark_paid", id: id, method: v.method, paid_on: v.paid_on, reference: v.reference, notify: v.notify }); },
          }).then(function (r) { if (r) { ctx.toast(emailNote(r, "Marked paid")); refresh(); } });
        }
      }
    }

    function editorPage(view, id) {
      if (ctx.demo) return page(view);
      var h = location.hash;
      if (!B) view.innerHTML = '<div class="card"><p class="muted">Loading…</p></div>';
      Promise.all([load(), id ? ctx.api("/api/admin/billing/invoice?id=" + encodeURIComponent(id)) : null]).then(function (r) {
        if (location.hash !== h) return;
        if (r[1] && r[1].invoice.status !== "draft" && r[1].invoice.status !== "sent") { view.innerHTML = '<p><a href="#/invoices/' + esc(id) + '">Back</a></p><div class="card"><p class="muted">Paid and void invoices cannot be edited.</p></div>'; return; }
        drawEditor(view, r[0], r[1]);
      }).catch(function (e) { if (location.hash === h) view.innerHTML = '<div class="card"><p class="muted">' + esc(e.message || String(e)) + "</p></div>"; });
    }
    function drawEditor(view, d, x) {
      var inv = x ? x.invoice : null, s = d.settings, q = hq();
      var cl = clientById(inv ? inv.client_id : q.get("client"));
      var days = Number(s.default_due_days) || 0;
      var v = inv || {
        client_id: cl ? cl.id : "", bill_name: cl ? cl.contact_name || cl.name : "", bill_org: cl && cl.contact_name ? cl.name : "", bill_email: cl ? cl.email : "",
        bill_phone: cl ? cl.phone || "" : "", bill_address: cl ? cl.address || "" : "", issue_date: d.today, due_date: days ? addDays(d.today, days) : "",
        terms: days ? "Net " + days : "Due on receipt", discount_cents: 0, discount_label: "", tax_cents: 0, notes: "", internal_notes: "", payment_instructions: "", is_test: 0,
      };
      var items = x && x.items.length ? x.items : [{ description: "", detail: "", qty: 1, unit_price_cents: 0 }];
      var back = inv ? "#/invoices/" + inv.id : cl ? "#/clients/" + cl.id : "#/invoices";
      $("#pageTitle").textContent = inv ? "Edit " + inv.invoice_number : "New invoice";
      var inp = function (k, label, type, ph) { return "<label>" + esc(label) + '<input id="iv_' + k + '" type="' + (type || "text") + '" value="' + esc(v[k] == null ? "" : v[k]) + '" placeholder="' + esc(ph || "") + '" autocomplete="off"></label>'; };
      var txt = function (k, label, ph) { return "<label>" + esc(label) + '<textarea id="iv_' + k + '" placeholder="' + esc(ph || "") + '">' + esc(v[k] || "") + "</textarea></label>"; };
      view.innerHTML = '<p><a href="' + esc(back) + '">Back</a></p>' +
        '<div class="card"><h2>Bill to</h2><label>Client<select id="iv_client"><option value="">One-off (not a saved client)</option>' + d.clients.map(function (c) {
          return '<option value="' + esc(c.id) + '"' + (c.id === v.client_id ? " selected" : "") + ">" + esc(c.name) + (Number(c.active) ? "" : " (inactive)") + "</option>";
        }).join("") + '</select></label><div class="fieldgrid">' + inp("bill_name", "Name") + inp("bill_org", "Business (optional)") + inp("bill_email", "Email", "email") + inp("bill_phone", "Phone (optional)") + "</div>" + txt("bill_address", "Address (optional)") + "</div>" +
        '<div class="card"><h2>Dates</h2><div class="fieldgrid bl-g3">' + inp("issue_date", "Invoice date", "date") + inp("due_date", "Due date (empty means due on receipt)", "date") + inp("terms", "Terms", "text", "Net 15") + "</div></div>" +
        '<div class="card"><h2>Lines</h2><div class="bl-line bl-lh" aria-hidden="true"><span>Description</span><span>Detail</span><span>Qty</span><span>Price</span><span class="num">Amount</span><span></span></div><div id="ivLines"></div>' +
        '<button class="btn sm" type="button" id="ivAdd">Add line</button><div class="bl-tot">' +
        '<div class="row"><span>Subtotal</span><span id="ivSub" class="tnum"></span></div>' +
        '<div class="row bl-adj"><input id="iv_discount_label" value="' + esc(v.discount_label || "") + '" placeholder="Discount" aria-label="Discount label"><input id="iv_discount" inputmode="decimal" value="' + esc(price(v.discount_cents)) + '" placeholder="0.00" aria-label="Discount amount"></div>' +
        '<div class="row bl-adj"><span>Tax</span><input id="iv_tax" inputmode="decimal" value="' + esc(price(v.tax_cents)) + '" placeholder="0.00" aria-label="Tax amount"></div>' +
        '<div class="row big"><span>Total</span><span id="ivTotal" class="tnum"></span></div></div></div>' +
        '<div class="card"><h2>Notes</h2>' + txt("notes", "Note to the client (shows on the invoice)") + txt("payment_instructions", "Extra payment instructions for this invoice (optional)", s.payment_instructions) +
        txt("internal_notes", "Internal notes (the client never sees these)") + '<label class="bl-check"><input type="checkbox" id="iv_test"' + (Number(v.is_test) ? " checked" : "") + "> Test invoice (left out of totals, and can be deleted)</label></div>" +
        '<div class="row bl-save"><span class="grow"></span><a class="btn" href="' + esc(back) + '">Cancel</a><button class="btn" type="button" id="ivSave">' + (inv ? "Save changes" : "Save draft") + "</button>" +
        (!inv || inv.status === "draft" ? '<button class="btn primary" type="button" id="ivSend">Save and send</button>' : "") + "</div>" + svcList();

      var lines = $("#ivLines", view);
      function row(l) {
        return '<div class="bl-line"><input data-f="d" list="blSvc" value="' + esc(l.description) + '" placeholder="Service" aria-label="Description">' +
          '<input data-f="x" value="' + esc(l.detail || "") + '" placeholder="Detail (optional)" aria-label="Detail">' +
          '<input data-f="q" type="number" min="1" step="1" value="' + esc(l.qty || 1) + '" aria-label="Quantity">' +
          '<input data-f="p" inputmode="decimal" value="' + esc(price(l.unit_price_cents)) + '" placeholder="0.00" aria-label="Price">' +
          '<span class="num tnum" data-f="t"></span><button class="ibtn danger" type="button" data-rm aria-label="Remove line">✕</button></div>';
      }
      lines.innerHTML = items.map(row).join("");
      function read() {
        return $$(".bl-line", lines).map(function (r) {
          return { description: r.querySelector('[data-f="d"]').value.trim(), detail: r.querySelector('[data-f="x"]').value.trim(), qty: parseInt(r.querySelector('[data-f="q"]').value, 10) || 1, unit_price_cents: toCents(r.querySelector('[data-f="p"]').value) };
        }).filter(function (l) { return l.description || l.unit_price_cents; });
      }
      function recalc() {
        var sub = 0;
        $$(".bl-line", lines).forEach(function (r) {
          var t = (parseInt(r.querySelector('[data-f="q"]').value, 10) || 0) * toCents(r.querySelector('[data-f="p"]').value);
          r.querySelector('[data-f="t"]').textContent = money(t);
          sub += t;
        });
        var disc = Math.min(sub, toCents($("#iv_discount").value));
        $("#ivSub").textContent = money(sub);
        $("#ivTotal").textContent = money(sub - disc + toCents($("#iv_tax").value));
      }
      lines.oninput = function (e) { if (e.target.getAttribute("data-f") === "d") svcPrice(e.target); recalc(); };
      lines.onclick = function (e) {
        var b = e.target.closest("[data-rm]");
        if (!b) return;
        if ($$(".bl-line", lines).length > 1) b.closest(".bl-line").remove();
        else $$("input", b.closest(".bl-line")).forEach(function (i) { i.value = i.getAttribute("data-f") === "q" ? "1" : ""; });
        recalc();
      };
      $("#ivAdd").onclick = function () { lines.insertAdjacentHTML("beforeend", row({ qty: 1 })); recalc(); lines.lastElementChild.querySelector("input").focus(); };
      $("#iv_discount").oninput = recalc;
      $("#iv_tax").oninput = recalc;
      $("#iv_client").onchange = function () {
        var c = clientById(this.value);
        if (!c) return;
        $("#iv_bill_name").value = c.contact_name || c.name;
        $("#iv_bill_org").value = c.contact_name ? c.name : "";
        $("#iv_bill_email").value = c.email;
        $("#iv_bill_phone").value = c.phone || "";
        $("#iv_bill_address").value = c.address || "";
      };
      recalc();
      var val = function (k) { return $("#iv_" + k).value; };
      function save(send) {
        var body = {
          action: "invoice.save", id: inv ? inv.id : undefined, client_id: $("#iv_client").value || null,
          bill_name: val("bill_name"), bill_org: val("bill_org"), bill_email: val("bill_email"), bill_phone: val("bill_phone"), bill_address: val("bill_address"),
          issue_date: val("issue_date"), due_date: val("due_date"), terms: val("terms"), items: read(),
          discount_cents: toCents(val("discount")), discount_label: val("discount_label"), tax_cents: toCents(val("tax")),
          notes: val("notes"), payment_instructions: val("payment_instructions"), internal_notes: val("internal_notes"), is_test: $("#iv_test").checked,
        };
        if (send && !confirm("Save and email this invoice to " + body.bill_email + "?")) return;
        var btns = $$(".bl-save button", view);
        btns.forEach(function (b) { b.disabled = true; });
        post(body).then(function (r) {
          if (!send) { ctx.toast("Saved"); return r; }
          return post({ action: "invoice.send", id: r.id }).then(function (sr) { ctx.toast(emailNote(sr, "Invoice sent")); return r; });
        }).then(function (r) { B = null; location.hash = "#/invoices/" + r.id; })
          .catch(function (e) { btns.forEach(function (b) { b.disabled = false; }); fail(e); });
      }
      $("#ivSave").onclick = function () { save(false); };
      var sb = $("#ivSend");
      if (sb) sb.onclick = function () { save(true); };
    }

    /* ---------- Clients ---------- */
    function clientStats(d, c) {
      var inv = real(d.invoices).filter(function (i) { return i.client_id === c.id; });
      var plans = d.plans.filter(function (p) { return p.client_id === c.id && Number(p.active); });
      var open = inv.filter(function (i) { return i.status === "sent"; });
      return { inv: inv, plans: plans, owes: sum(open), late: open.filter(function (i) { return i.overdue; }), open: open,
        paid: sum(inv.filter(function (i) { return i.status === "paid"; })), paidN: inv.filter(function (i) { return i.status === "paid"; }).length,
        month: plans.reduce(function (n, p) { return n + perMonth(p); }, 0), next: nextBill(plans) };
    }
    // The client's next recurring bill: the earliest date among their active plans, and what is billed that day.
    function nextBill(plans) {
      if (!plans.length) return null;
      var date = plans.map(function (p) { return p.next_date; }).sort()[0];
      var on = plans.filter(function (p) { return p.next_date === date; });
      return { date: date, cents: sum(on), draft: on.every(function (p) { return p.mode === "draft"; }), names: on.map(function (p) { return p.name; }).join(", ") };
    }
    function nextCell(st) {
      if (!st.next) return '<span class="muted">No recurring plan</span>';
      var due = B && st.next.date <= B.today;
      return '<b class="tnum">' + esc(money(st.next.cents)) + "</b> on " + esc(dshort(st.next.date)) + (due ? ' <span class="badge b-new">Due</span>' : "") +
        '<br><span class="muted">' + esc(st.next.names) + (st.next.draft ? " · draft for review" : "") + "</span>";
    }
    function owesCell(st) {
      if (!st.owes) return '<span class="muted">Nothing outstanding</span>';
      return '<b class="tnum">' + esc(money(st.owes)) + "</b> on " + st.open.length + " invoice" + (st.open.length === 1 ? "" : "s") +
        (st.late.length ? '<br><span class="bad-t">' + esc(money(sum(st.late))) + " overdue</span>" : '<br><span class="muted">none overdue</span>');
    }
    function clientsPage(view) {
      page(view, function (d) {
        var act = d.clients.filter(function (c) { return Number(c.active); });
        var plans = d.plans.filter(function (p) { return Number(p.active) && act.some(function (c) { return c.id === p.client_id; }); });
        var open = real(d.invoices).filter(function (i) { return i.status === "sent"; }), late = open.filter(function (i) { return i.overdue; });
        view.innerHTML = kpis([["Active clients", String(act.length), d.clients.length + " in total"], ["Recurring per month", money(plans.reduce(function (n, p) { return n + perMonth(p); }, 0)), plans.length + " active plans"],
          ["Outstanding", money(sum(open)), open.length + " unpaid invoices"], ["Overdue", money(sum(late)), late.length + " past due"]]) +
          '<div class="panel"><div class="toolbar bl-tb"><input id="blCQ" type="search" placeholder="Search clients" aria-label="Search clients" value="' + esc(CQ.q) + '" autocomplete="off"><span class="grow"></span><button class="btn primary sm" type="button" id="blNewC">New client</button></div><div id="blCRows"></div></div>' +
          unbilledCard(d) + servicesCard(d);
        function draw() {
          var q = CQ.q.trim().toLowerCase();
          var list = d.clients.filter(function (c) { return !q || [c.name, c.contact_name, c.email, c.website, (siteById(c.site_id) || {}).name].join(" ").toLowerCase().indexOf(q) >= 0; });
          // Overdue first, then anything owed, then by the date of the next bill.
          list.sort(function (a, b) {
            var x = clientStats(d, a), y = clientStats(d, b);
            return (Number(b.active) - Number(a.active)) || (sum(y.late) - sum(x.late)) || (y.owes - x.owes) || String(x.next ? x.next.date : "9999").localeCompare(y.next ? y.next.date : "9999") || a.name.localeCompare(b.name);
          });
          $("#blCRows").innerHTML = !d.clients.length ? '<div class="empty"><p>No clients yet. Add the businesses you host or maintain sites for, live or new, then give each a recurring plan or send a one-off invoice.</p></div>'
            : !list.length ? '<div class="empty"><p>No clients match.</p></div>'
            : '<table class="t"><thead><tr><th>Client</th><th>Live site</th><th>Next bill</th><th>Outstanding</th><th>Status</th></tr></thead><tbody>' + list.map(function (c) {
              var st = clientStats(d, c), site = siteById(c.site_id);
              return '<tr class="click" data-go="#/clients/' + esc(c.id) + '"><td data-label="Client"><a href="#/clients/' + esc(c.id) + '"><b>' + esc(c.name) + "</b></a><br><span class=\"muted\">" + esc(c.contact_name ? c.contact_name + " · " + c.email : c.email) + "</span></td>" +
                '<td data-label="Site">' + (site ? esc(site.name) + (site.domain ? '<br><span class="muted">' + esc(site.domain) + "</span>" : "") : '<span class="muted">No live site yet</span>') + "</td>" +
                '<td data-label="Next bill">' + (Number(c.active) ? nextCell(st) : '<span class="muted">Paused</span>') + "</td>" +
                '<td data-label="Outstanding">' + owesCell(st) + "</td>" +
                '<td data-label="Status">' + (Number(c.active) ? '<span class="badge b-live">Active</span>' : '<span class="badge">Inactive</span>') + "</td></tr>";
            }).join("") + "</tbody></table>";
          clickRows($("#blCRows"));
        }
        $("#blCQ").oninput = function () { CQ.q = this.value; draw(); };
        $("#blNewC").onclick = function () { clientDialog(null).then(function (r) { if (r && r.id) { B = null; location.hash = "#/clients/" + r.id; } }); };
        $$("[data-bill]", view).forEach(function (b) {
          b.onclick = function () {
            var s = siteById(b.getAttribute("data-bill"));
            clientDialog(null, s).then(function (r) { if (r && r.id) { B = null; location.hash = "#/clients/" + r.id; } });
          };
        });
        draw();
        wireServices(view, d);
      });
    }
    // Live sites on the hub that no billing client is tied to yet, so none of them is left unbilled by accident.
    function unbilledCard(d) {
      var tied = {};
      d.clients.forEach(function (c) { if (c.site_id) tied[c.site_id] = 1; });
      var open = d.sites.filter(function (s) { return !tied[s.id]; });
      if (!open.length) return "";
      return '<div class="card"><h2>Live sites with no billing yet</h2><p class="muted">These sites are on Live Sites but no client here is tied to them, so nothing bills them for hosting.</p>' +
        '<table class="t"><tbody>' + open.map(function (s) {
          return '<tr><td data-label="Site"><b>' + esc(s.name) + "</b>" + (s.domain ? '<br><span class="muted">' + esc(s.domain) + "</span>" : "") + '</td><td class="num"><button class="btn xs" type="button" data-bill="' + esc(s.id) + '">Set up billing</button></td></tr>';
        }).join("") + "</tbody></table></div>";
    }
    function servicesCard(d) {
      return '<div class="card"><div class="sect"><h2>Saved services</h2><button class="btn sm" type="button" id="blNewS">Add service</button></div><p class="muted">The lines you bill most, with their usual price. Typing one on an invoice or plan fills in the price.</p>' +
        (d.services.length ? '<table class="t"><thead><tr><th>Service</th><th class="num">Usual price</th><th></th></tr></thead><tbody>' + d.services.map(function (s) {
          return '<tr><td data-label="Service"><b>' + esc(s.name) + "</b>" + (s.detail ? '<br><span class="muted">' + esc(s.detail) + "</span>" : "") + (Number(s.active) ? "" : ' <span class="tag tag-n">Hidden</span>') + "</td>" +
            '<td data-label="Usual price" class="num tnum">' + (Number(s.unit_price_cents) ? esc(money(s.unit_price_cents)) : '<span class="warn-t">Not set</span>') + "</td>" +
            '<td class="num"><span class="row-acts"><button class="btn xs" type="button" data-es="' + esc(s.id) + '">Edit</button><button class="btn xs danger" type="button" data-ds="' + esc(s.id) + '">Delete</button></span></td></tr>';
        }).join("") + "</tbody></table>" : '<p class="muted">None yet.</p>') + "</div>";
    }
    function wireServices(view, d) {
      var find = function (id) { return d.services.filter(function (s) { return s.id === id; })[0]; };
      $("#blNewS", view).onclick = function () { serviceDialog(null).then(function (r) { if (r) refresh(); }); };
      $$("[data-es]", view).forEach(function (b) { b.onclick = function () { serviceDialog(find(b.getAttribute("data-es"))).then(function (r) { if (r) refresh(); }); }; });
      $$("[data-ds]", view).forEach(function (b) {
        b.onclick = function () {
          var s = find(b.getAttribute("data-ds"));
          if (s && confirm('Delete the saved service "' + s.name + '"? Invoices and plans that use it keep their lines.')) post({ action: "service.delete", id: s.id }).then(function () { ctx.toast("Service deleted"); refresh(); }).catch(fail);
        };
      });
    }

    function clientPage(view, id) {
      page(view, function (d) {
        var c = clientById(id);
        if (!c) { view.innerHTML = '<p><a href="#/clients">Back to clients</a></p><div class="card"><p class="muted">That client was not found.</p></div>'; return; }
        $("#pageTitle").textContent = c.name;
        var st = clientStats(d, c), site = siteById(c.site_id);
        var plans = d.plans.filter(function (p) { return p.client_id === c.id; });
        var invs = d.invoices.filter(function (i) { return i.client_id === c.id; });
        var kv = [["Contact", esc(c.contact_name || "-")], ["Billing email", esc(c.email)], c.phone ? ["Phone", esc(c.phone)] : null,
          ["Live site", site ? '<a href="#/sites/' + esc(site.id) + '">' + esc(site.name) + "</a>" : '<span class="muted">No live site yet</span>'],
          c.website ? ["Website", esc(c.website)] : null, c.address ? ["Address", '<span class="bl-pre">' + esc(c.address) + "</span>"] : null,
          ["Status", Number(c.active) ? "Active" : "Inactive (plans paused)"], c.notes ? ["Notes", '<span class="bl-pre">' + esc(c.notes) + "</span>"] : null].filter(Boolean);
        view.innerHTML = '<p><a href="#/clients">Back to clients</a></p>' +
          kpis([["Owes now", money(st.owes), st.open.length + " unpaid"], ["Overdue", money(sum(st.late)), st.late.length + " past due"], ["Paid to date", money(st.paid), st.paidN + " invoices"], st.next ? ["Next bill", money(st.next.cents), "on " + dshort(st.next.date)] : ["Next bill", "None", "no active plan"]]) +
          '<div class="bl-cols"><div><div class="card"><div class="sect"><h2>Recurring plans</h2><button class="btn sm primary" type="button" id="blNewP">New plan</button></div>' + planTable(plans, false) + "</div>" +
          '<div class="card"><div class="sect"><h2>Invoices</h2><a class="btn sm" href="#/invoices/new?client=' + esc(c.id) + '">New invoice</a></div>' + invoiceRows(invs, false) + "</div></div>" +
          '<div><div class="card"><h2>Client</h2><dl class="bl-kv">' + kv.map(function (r) { return "<dt>" + r[0] + "</dt><dd>" + r[1] + "</dd>"; }).join("") + '</dl><div class="bl-acts"><button class="btn sm" type="button" id="blEditC">Edit client</button><button class="btn sm danger" type="button" id="blDelC">Delete</button></div></div></div></div>';
        clickRows(view);
        wirePlans(view, d, c.id);
        $("#blNewP").onclick = function () { planDialog(null, c.id).then(function (r) { if (r) refresh(); }); };
        $("#blEditC").onclick = function () { clientDialog(c).then(function (r) { if (r) refresh(); }); };
        $("#blDelC").onclick = function () {
          if (invs.length) return ctx.toast("This client has invoices. Edit the client and untick Active instead, so the history stays.");
          if (confirm("Delete " + c.name + " and their recurring plans? This cannot be undone.")) post({ action: "client.delete", id: c.id }).then(function () { ctx.toast("Client deleted"); B = null; location.hash = "#/clients"; }).catch(fail);
        };
      });
    }

    function planTable(plans, showClient) {
      if (!plans.length) return '<div class="empty"><p>No recurring plans. Add one and its invoice is made on its date, then every month, quarter or year after.</p></div>';
      return '<table class="t"><thead><tr><th>Plan</th>' + (showClient ? "<th>Client</th>" : "") + '<th class="num">Amount</th><th>Next invoice</th><th></th></tr></thead><tbody>' + plans.map(function (p) {
        var c = clientById(p.client_id), due = Number(p.active) && B && p.next_date <= B.today;
        return "<tr><td data-label=\"Plan\"><b>" + esc(p.name) + '</b><br><span class="muted">' + esc(p.items.map(function (i) { return i.description; }).join(", ")) + "</span></td>" +
          (showClient ? '<td data-label="Client">' + (c ? '<a href="#/clients/' + esc(c.id) + '">' + esc(c.name) + "</a>" + (Number(c.active) ? "" : ' <span class="tag tag-n">Inactive</span>') : "-") + "</td>" : "") +
          '<td data-label="Amount" class="num tnum">' + esc(money(p.total_cents)) + '<span class="muted">' + (SHORT[p.interval] || "") + "</span></td>" +
          '<td data-label="Next invoice">' + (Number(p.active) ? esc(dshort(p.next_date)) + (due ? ' <span class="badge b-new">Due</span>' : "") + '<br><span class="muted">' + (p.mode === "draft" ? "draft for you to review" : "emailed automatically") + "</span>" : '<span class="badge">Paused</span>') + "</td>" +
          '<td class="num"><span class="row-acts"><button class="btn xs" type="button" data-rp="' + esc(p.id) + '">Invoice now</button><button class="btn xs" type="button" data-ep="' + esc(p.id) + '">Edit</button><button class="btn xs danger" type="button" data-dp="' + esc(p.id) + '">Delete</button></span></td></tr>';
      }).join("") + "</tbody></table>";
    }
    function wirePlans(view, d, fixedClient) {
      var find = function (id) { return d.plans.filter(function (p) { return p.id === id; })[0]; };
      $$("[data-ep]", view).forEach(function (b) { b.onclick = function () { planDialog(find(b.getAttribute("data-ep")), fixedClient).then(function (r) { if (r) refresh(); }); }; });
      $$("[data-dp]", view).forEach(function (b) {
        b.onclick = function () {
          var p = find(b.getAttribute("data-dp"));
          if (p && confirm('Delete the plan "' + p.name + '"? Invoices it already made stay.')) post({ action: "plan.delete", id: p.id }).then(function () { ctx.toast("Plan deleted"); refresh(); }).catch(fail);
        };
      });
      $$("[data-rp]", view).forEach(function (b) {
        b.onclick = function () {
          var p = find(b.getAttribute("data-rp")), c = p && clientById(p.client_id);
          if (!p) return;
          var msg = "Make the invoice for " + dshort(p.next_date) + " now" + (p.mode === "send" ? " and email it to " + (c ? c.email : "the client") : " as a draft") + "? The plan then moves on to its next date.";
          if (!confirm(msg)) return;
          b.disabled = true;
          post({ action: "plan.run", id: p.id }).then(function (r) { ctx.toast(emailNote(r, p.mode === "send" ? "Invoice made and sent" : "Draft invoice made")); B = null; location.hash = "#/invoices/" + r.id; })
            .catch(function (e) { b.disabled = false; fail(e); });
        };
      });
    }

    /* ---------- Recurring ---------- */
    function recurringPage(view) {
      page(view, function (d) {
        var live = d.plans.filter(function (p) { var c = clientById(p.client_id); return Number(p.active) && c && Number(c.active); });
        var month = live.reduce(function (n, p) { return n + perMonth(p); }, 0);
        var in30 = addDays(d.today, 30);
        var soon = live.filter(function (p) { return p.next_date <= in30; }), due = live.filter(function (p) { return p.next_date <= d.today; });
        view.innerHTML = kpis([["Recurring per month", money(month), live.length + " active plans"], ["Per year", money(month * 12), "at today's plans"], ["Next 30 days", money(sum(soon)), soon.length + " invoices coming"], ["Due now", String(due.length), due.length ? "waiting for the next run" : "nothing waiting"]]) +
          '<div class="panel"><div class="toolbar bl-tb"><b class="grow">Recurring plans</b>' + (due.length ? '<button class="btn sm" type="button" id="blRun">Run due plans now</button>' : "") +
          '<button class="btn primary sm" type="button" id="blNewP">New plan</button></div>' + planTable(d.plans, true) + "</div>" +
          '<p class="muted bl-note">Plans are checked every 30 minutes. A plan whose date has arrived makes its invoice once, emails it if the plan is set to, then moves on to its next date. An invoice made by a plan is a normal invoice: it shows under Invoices, and you mark it paid when the money arrives.</p>';
        wirePlans(view, d, null);
        $("#blNewP").onclick = function () {
          if (!d.clients.length) { ctx.toast("Add a client first."); location.hash = "#/clients"; return; }
          planDialog(null, null).then(function (r) { if (r) refresh(); });
        };
        var run = $("#blRun");
        if (run) run.onclick = function () {
          if (!confirm("Make the invoices for the " + due.length + " plan" + (due.length === 1 ? "" : "s") + " due now? Plans set to email will email their clients.")) return;
          run.disabled = true;
          post({ action: "run_due" }).then(function (r) { ctx.toast("Made " + r.made + " invoice" + (r.made === 1 ? "" : "s") + (r.failed ? ", " + r.failed + " failed" : "")); refresh(); })
            .catch(function (e) { run.disabled = false; fail(e); });
        };
      });
    }

    /* ---------- dialogs ---------- */
    function clientDialog(c, site) {
      var v = c || { active: 1, name: site ? site.name : "", website: site ? site.domain : "", site_id: site ? site.id : "" };
      var sites = '<label>Live site (optional)<select name="site_id"><option value="">No live site yet</option>' + B.sites.map(function (s) {
        return '<option value="' + esc(s.id) + '"' + (s.id === v.site_id ? " selected" : "") + ">" + esc(s.name) + (s.domain ? " (" + esc(s.domain) + ")" : "") + "</option>";
      }).join("") + "</select></label>";
      return modal(c ? "Edit " + c.name : "New client", field("name", "Business name", v.name) + '<div class="fieldgrid">' + field("contact_name", "Contact person (optional)", v.contact_name) +
        field("email", "Billing email (invoices go here)", v.email, "email") + field("phone", "Phone (optional)", v.phone) + field("website", "Website (optional)", v.website, "text", "example.com") + "</div>" +
        sites + area("address", "Billing address (optional)", v.address) + area("notes", "Internal notes (the client never sees these)", v.notes) + (c ? check("active", "Active (untick to pause their plans)", Number(v.active)) : ""), c ? "Save client" : "Add client", {
        submit: function (f) { return post({ action: "client.save", id: c ? c.id : undefined, name: f.name, contact_name: f.contact_name, email: f.email, phone: f.phone, website: f.website, site_id: f.site_id, address: f.address, notes: f.notes, active: c ? f.active : true }); },
      });
    }
    function serviceDialog(s) {
      var v = s || { active: 1 };
      return modal(s ? "Edit service" : "Add a saved service", field("name", "Service", v.name, "text", "Website hosting") + field("detail", "Detail (optional)", v.detail) +
        '<div class="fieldgrid">' + field("price", "Usual price", price(v.unit_price_cents), "text", "0.00") + field("sort", "Order in lists", v.sort || 0, "number") + "</div>" + (s ? check("active", "Show in the service list", Number(v.active)) : ""), "Save service", {
        submit: function (f) { return post({ action: "service.save", id: s ? s.id : undefined, name: f.name, detail: f.detail, unit_price_cents: toCents(f.price), sort: f.sort, active: s ? f.active : true }); },
      });
    }
    function planDialog(p, fixedClient) {
      var v = p || { interval: "monthly", next_date: B.today, due_days: Number(B.settings.default_due_days) || 0, mode: "send", active: 1, items: [] };
      var items = v.items.slice();
      while (items.length < 3) items.push({ description: "", qty: 1, unit_price_cents: 0 });
      var cid = p ? p.client_id : fixedClient;
      var who = cid ? '<input type="hidden" name="client_id" value="' + esc(cid) + '"><p class="muted">For <b>' + esc((clientById(cid) || {}).name || "") + "</b></p>"
        : '<label>Client<select name="client_id">' + B.clients.filter(function (c) { return Number(c.active); }).map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.name) + "</option>"; }).join("") + "</select></label>";
      var sel = function (name, label, opts, cur) { return "<label>" + esc(label) + '<select name="' + name + '">' + opts.map(function (o) { return '<option value="' + o[0] + '"' + (String(cur) === o[0] ? " selected" : "") + ">" + esc(o[1]) + "</option>"; }).join("") + "</select></label>"; };
      var lines = '<div class="bl-pl bl-plh" aria-hidden="true"><span>What to bill each time</span><span>Qty</span><span>Price</span></div>' + items.map(function (it, n) {
        return '<div class="bl-pl bl-line"><input name="d' + n + '" list="blSvc" value="' + esc(it.description) + '" placeholder="' + (n ? "Another line (optional)" : "Service, e.g. Website hosting") + '" aria-label="Line ' + (n + 1) + ' description">' +
          '<input name="x' + n + '" type="hidden" value="' + esc(it.detail || "") + '"><input name="q' + n + '" type="number" min="1" value="' + esc(it.qty || 1) + '" aria-label="Line ' + (n + 1) + ' quantity">' +
          '<input data-f="p" name="p' + n + '" inputmode="decimal" value="' + esc(price(it.unit_price_cents)) + '" placeholder="0.00" aria-label="Line ' + (n + 1) + ' price"></div>';
      }).join("");
      return modal(p ? "Edit plan" : "New recurring plan", who + field("name", "Plan name (optional)", p ? p.name : "", "text", "Uses the first line when empty") + lines +
        '<div class="fieldgrid">' + sel("interval", "How often", [["monthly", "Monthly"], ["quarterly", "Every 3 months"], ["yearly", "Yearly"]], v.interval) + field("next_date", "Next invoice date", v.next_date, "date") +
        field("due_days", "Days to pay (0 means due on receipt)", v.due_days, "number") + sel("mode", "On that date", [["send", "Email the invoice"], ["draft", "Make a draft to review"]], v.mode) + "</div>" +
        (p ? check("active", "Active", Number(v.active)) : "") + '<p class="muted">After that date the plan repeats on the same day. Each invoice shows the period it covers.</p>' + svcList(), p ? "Save plan" : "Add plan", {
        wire: function (form) { form.addEventListener("input", function (e) { if (e.target.getAttribute("list") === "blSvc") svcPrice(e.target); }); },
        submit: function (f) {
          var its = [];
          for (var n = 0; n < items.length; n++) {
            var desc = (f["d" + n] || "").trim();
            if (desc) its.push({ description: desc, detail: items[n].description === desc ? items[n].detail || "" : "", qty: parseInt(f["q" + n], 10) || 1, unit_price_cents: toCents(f["p" + n]) });
          }
          return post({ action: "plan.save", id: p ? p.id : undefined, client_id: f.client_id, name: f.name, items: its, interval: f.interval, next_date: f.next_date, due_days: f.due_days, mode: f.mode, active: p ? f.active : true });
        },
      });
    }

    function route(parts, view) {
      var name = parts[0], id = decodeURIComponent(String(parts[1] || "").split("?")[0]);
      if (name === "invoices") {
        if (id === "new") return editorPage(view, null);
        if (id && parts[2] === "edit") return editorPage(view, id);
        if (id) return detailPage(view, id);
        return invoicesPage(view);
      }
      if (name === "clients") return id ? clientPage(view, id) : clientsPage(view);
      return recurringPage(view);
    }
    return { pages: PAGES, route: route };
  };
})(typeof window !== "undefined" ? window : globalThis);
