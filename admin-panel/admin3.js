/* Wasi Control Center · reports, punishments, appeals.
   Supersedes the earlier read-only reports screen; same data, real actions. */
(function () {
  var W = window.__WASI; if (!W) return;
  var S = W.S, $ = W.$, esc = W.esc, api = W.api, apiOr = W.apiOr;
  var put = W.put, del = W.del, post = W.post, toast = W.toast, confirmBox = W.confirmBox;

  var TYPES = { spam: "سبام", abuse: "إساءة", impersonation: "انتحال شخصية", scam: "نصب", message: "رسالة", user: "حساب", other: "تاني" };
  var ST = { "new": ["جديد", "bad"], reviewing: ["تحت المراجعة", "warn"], actioned: ["اتصرف", "ok"], dismissed: ["اتجاهل", "mute"] };
  var PUN = {
    warn: { l: "تحذير", days: 0 },
    restrict: { l: "تقييد ميزات", days: 7 },
    tempban: { l: "حظر مؤقت", days: 3 },
    permban: { l: "حظر دائم", days: -1 }
  };

  function badge(t, k) { return '<span class="badge ' + (k || "") + '">' + esc(t) + "</span>"; }
  function head(t, s, right) { return '<div class="pagehead"><div><h1>' + esc(t) + "</h1><p>" + s + '</p></div><div class="right">' + (right || "") + "</div></div>"; }
  function nameOf(u) { var x = (S.users || {})[u] || {}; return x.name || u || "—"; }

  async function reload() {
    S.reports = await apiOr("/reports", {}) || {};
    S.punishments = await apiOr("/punishments", {}) || {};
    S.appeals = await apiOr("/appeals", {}) || {};
  }

  async function log(action, target, note) { try { await W.logAction(action, target, note); } catch (e) { } }

  async function approvalRow(action, decision, reason) {
    try {
      await post("/approvals", { at: Date.now(), mod: S.admin.id, modName: S.admin.name, action: action, decision: decision, reason: reason || "" });
    } catch (e) { }
  }

  async function punish(user, type, reason, reportId) {
    var p = PUN[type] || PUN.warn;
    var rec = { type: type, reason: reason, by: S.admin.id, at: Date.now(), status: "active" };
    if (p.days > 0) rec.until = Date.now() + p.days * 86400000;
    if (type === "permban") rec.until = null;
    if (type === "warn") rec.until = null;
    var id = "p" + Math.random().toString(36).slice(2, 10);
    await put("/punishments/" + user + "/" + id, rec);
    if (type === "permban" || type === "tempban") await put("/users/" + user + "/banned", true);
    await approvalRow("punish:" + type + ":" + user, "approved", reason);
    await log("punish." + type, user, reason + (reportId ? " · report " + reportId : ""));
    toast("اتنفذت العقوبة: " + p.l);
  }

  async function lift(user, id) {
    await del("/punishments/" + user + "/" + id);
    await put("/users/" + user + "/banned", null);
    await approvalRow("punish.lift:" + user, "approved", "رفع العقوبة");
    await log("punish.lift", user, id);
    toast("اترفعت العقوبة");
  }

  /* ================= reports ================= */
  W.setScreen("reports", function () {
    var all = Object.keys(S.reports || {}).map(function (id) { return { id: id, r: S.reports[id] || {} }; })
      .sort(function (a, b) { return (b.r.ts || 0) - (a.r.ts || 0); });
    var f = S.ui.reportFilter || "new";
    var counts = { all: all.length, "new": 0, reviewing: 0, actioned: 0, dismissed: 0 };
    all.forEach(function (o) { var k = o.r.status || "new"; counts[k] = (counts[k] || 0) + 1; });
    var rows = all.filter(function (o) { return f === "all" ? true : (o.r.status || "new") === f; });
    var tab = function (k, l) { return '<button data-rf="' + k + '" class="' + (f === k ? "on" : "") + '">' + l + " (" + (counts[k] || 0) + ")</button>"; };

    var body = rows.length ? rows.map(function (o) {
      var r = o.r, st = ST[r.status || "new"] || ST["new"];
      var target = r.target || r.against || "";
      var notes = r.notes ? Object.keys(r.notes).length : 0;
      return '<div class="card" style="margin-bottom:10px"><div class="hd">' +
        '<div><h2>' + esc(TYPES[r.type] || r.kind || "بلاغ") + " · " + esc(nameOf(target)) + "</h2>" +
        '<div class="s">#' + esc(o.id.slice(0, 8)) + " · " + esc(W.dt(r.ts)) + (r.reporter || r.by ? " · من " + esc(r.reporter || r.by) : "") +
        (r.msgId ? " · رسالة " + esc(String(r.msgId).slice(0, 8)) : "") + (notes ? " · " + notes + " ملاحظة" : "") + "</div></div>" +
        '<div class="right">' + badge(st[0], st[1]) + "</div></div>" +
        '<div class="bd"><div style="font-size:13px;line-height:1.7">' + esc(r.reason || "مفيش تفاصيل") + "</div>" +
        (r.decision && r.decision.reason ? '<div class="note" style="margin-top:8px">قرار: ' + esc(r.decision.reason) + "</div>" : "") +
        '<div class="btnrow" style="margin-top:11px">' +
        '<button class="btn ghost sm" data-open="' + esc(o.id) + '">فتح</button>' +
        (target ? '<button class="btn sm" data-pun="' + esc(target) + '|' + esc(o.id) + '">عقوبة</button>' : "") +
        "</div></div></div>";
    }).join("") : '<div class="card"><div class="empty">مفيش بلاغات في الفلتر ده</div></div>';

    return head("البلاغات", counts["new"] + " جديد · " + counts.all + " إجمالي", '<button class="btn ghost" id="rpReload">تحديث</button>') +
      '<div class="card" style="margin-bottom:12px"><div class="hd"><div class="tabs">' +
      tab("new", "جديد") + tab("reviewing", "تحت المراجعة") + tab("actioned", "اتصرف") + tab("dismissed", "اتجاهل") + tab("all", "الكل") +
      "</div></div></div>" + body;
  });

  W.setScreen("_reports", function () {
    var rel = $("rpReload");
    if (rel) rel.onclick = async function () { await reload(); W.route(); toast("اتحدث"); };
    Array.prototype.forEach.call(document.querySelectorAll("[data-rf]"), function (b) {
      b.onclick = function () { S.ui.reportFilter = b.getAttribute("data-rf"); W.route(); };
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-open]"), function (b) {
      b.onclick = function () { openReport(b.getAttribute("data-open")); };
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-pun]"), function (b) {
      b.onclick = function () {
        var parts = b.getAttribute("data-pun").split("|");
        openPunish(parts[0], parts[1]);
      };
    });
  });

  function openReport(id) {
    var r = (S.reports || {})[id] || {};
    var target = r.target || r.against || "";
    var notes = r.notes || {};
    var noteRows = Object.keys(notes).sort(function (a, b) { return (notes[a].at || 0) - (notes[b].at || 0); })
      .map(function (k) { return '<div style="font-size:12.5px;padding:6px 0;border-bottom:1px solid #eee"><b>' + esc(notes[k].by || "") + "</b> · " + esc(W.dt(notes[k].at)) + "<br>" + esc(notes[k].text || "") + "</div>"; }).join("");
    var drawer = document.getElementById("drawerBody");
    if (!drawer) return;
    drawer.innerHTML =
      '<div class="field"><label>الحساب المبلّغ عنه</label><div><b>' + esc(nameOf(target)) + '</b> · @' + esc(target) + "</div></div>" +
      '<div class="field"><label>السبب</label><div>' + esc(r.reason || "—") + "</div></div>" +
      (r.msgId ? '<div class="field"><label>مرجع الرسالة</label><div class="mono">' + esc(r.msgId) + "</div></div>" : "") +
      '<div class="field"><label>ملاحظات داخلية</label>' + (noteRows || '<div class="s">مفيش</div>') +
      '<textarea id="rpNote" rows="3" placeholder="اكتب ملاحظة داخلية" style="width:100%;margin-top:8px;border:1px solid #ddd;border-radius:10px;padding:8px"></textarea>' +
      '<button class="btn ghost sm" id="rpAddNote" style="margin-top:6px">أضف ملاحظة</button></div>' +
      '<div class="field"><label>تحويل لمشرف</label><select id="rpAssign"><option value="">—</option>' +
      Object.keys(S.team || {}).map(function (uid) { var m = S.team[uid] || {}; return '<option value="' + esc(uid) + '">' + esc(m.name || uid) + "</option>"; }).join("") +
      '</select><button class="btn ghost sm" id="rpDoAssign" style="margin-top:6px">حوّل</button></div>' +
      '<div class="field"><label>القرار</label>' +
      '<div class="btnrow"><button class="btn sm" id="rpAction">اتصرف</button><button class="btn ghost sm" id="rpDismiss">تجاهل</button>' +
      '<button class="btn sm" id="rpPunish">عقوبة</button></div>' +
      '<div class="s" style="margin-top:6px">العقوبات الحساسة (حظر دائم) بتتسجل في سجل الموافقات باسم اللي نفذها.</div></div>';
    document.getElementById("drawerTitle").textContent = "بلاغ #" + id.slice(0, 8);
    document.getElementById("drawer").classList.add("on");

    $("rpAddNote").onclick = async function () {
      var t = ($("rpNote").value || "").trim(); if (!t) { toast("اكتب الملاحظة", "bad"); return; }
      var nid = "n" + Date.now();
      await put("/reports/" + id + "/notes/" + nid, { by: S.admin.id, at: Date.now(), text: t });
      await log("report.note", id, "");
      toast("اتضافت"); await reload(); openReport(id);
    };
    $("rpDoAssign").onclick = async function () {
      var to = $("rpAssign").value; if (!to) { toast("اختار مشرف", "bad"); return; }
      await put("/reports/" + id + "/assignee", to);
      await put("/reports/" + id + "/status", "reviewing");
      await log("report.transfer", id, to);
      toast("اتحول"); await reload(); W.route();
    };
    $("rpAction").onclick = async function () {
      await put("/reports/" + id + "/status", "actioned");
      await put("/reports/" + id + "/decision", { by: S.admin.id, at: Date.now(), reason: "اتصرف" });
      await approvalRow("report.actioned:" + id, "approved", "");
      await log("report.actioned", id, "");
      toast("اتقفل"); await reload(); W.route();
    };
    $("rpDismiss").onclick = async function () {
      var reason = window.prompt("سبب التجاهل (هيتسجل)") || "";
      if (!reason) { toast("التجاهل محتاج سبب", "bad"); return; }
      await put("/reports/" + id + "/status", "dismissed");
      await put("/reports/" + id + "/decision", { by: S.admin.id, at: Date.now(), reason: reason });
      await approvalRow("report.dismissed:" + id, "rejected", reason);
      await log("report.dismissed", id, reason);
      toast("اتجاهل"); await reload(); W.route();
    };
    $("rpPunish").onclick = function () { openPunish(target, id); };
  }

  function openPunish(user, reportId) {
    var drawer = document.getElementById("drawerBody");
    drawer.innerHTML =
      '<div class="field"><label>الحساب</label><div><b>' + esc(nameOf(user)) + "</b> · @" + esc(user) + "</div></div>" +
      '<div class="field"><label>نوع العقوبة</label><select id="puType">' +
      Object.keys(PUN).map(function (k) { return '<option value="' + k + '">' + PUN[k].l + "</option>"; }).join("") + "</select></div>" +
      '<div class="field"><label>السبب (هيتسجل ويظهر للمستخدم)</label><textarea id="puReason" rows="3" style="width:100%;border:1px solid #ddd;border-radius:10px;padding:8px"></textarea></div>' +
      '<div class="btnrow"><button class="btn danger" id="puGo">نفّذ العقوبة</button></div>' +
      '<div class="s" style="margin-top:10px">الحظر المؤقت ٣ أيام، والتقييد أسبوع. الحظر الدائم بيتسجل في سجل الموافقات.</div>';
    document.getElementById("drawerTitle").textContent = "عقوبة";
    document.getElementById("drawer").classList.add("on");
    $("puGo").onclick = async function () {
      var type = $("puType").value, reason = ($("puReason").value || "").trim();
      if (reason.length < 5) { toast("اكتب سبب واضح", "bad"); return; }
      if (type === "permban" && !(await confirmBox("حظر دائم", "الحساب هيتوقف نهائي. متأكد؟", "احظر", true))) return;
      await punish(user, type, reason, reportId);
      if (reportId) { await put("/reports/" + reportId + "/status", "actioned"); await reload(); }
      W.route();
    };
  }

  /* ================= punishments + appeals ================= */
  W.setScreen("punishments", function () {
    var p = S.punishments || {}, users = Object.keys(p);
    var rows = [];
    users.forEach(function (u) {
      var list = p[u] || {};
      Object.keys(list).forEach(function (id) {
        var x = list[id] || {};
        var expired = x.until && x.until < Date.now();
        rows.push({ u: u, id: id, x: x, expired: expired });
      });
    });
    rows.sort(function (a, b) { return (b.x.at || 0) - (a.x.at || 0); });
    var appeals = S.appeals || {};
    var apRows = Object.keys(appeals).sort(function (a, b) { return (appeals[b].at || 0) - (appeals[a].at || 0); }).map(function (k) {
      var a = appeals[k] || {};
      return '<tr><td>' + esc(nameOf(a.user)) + '</td><td style="max-width:300px;font-size:12.5px">' + esc(a.text || "") + "</td><td>" + esc(W.dt(a.at)) +
        "</td><td>" + (a.status === "resolved" ? badge("اتحل", "ok") : badge("مستني", "warn")) +
        '</td><td><button class="btn sm" data-apok="' + esc(k) + '">ارفع العقوبة</button></td></tr>';
    }).join("");

    var table = rows.length ? '<table class="tbl"><thead><tr><th>الحساب</th><th>العقوبة</th><th>السبب</th><th>من</th><th>لحد</th><th>الحالة</th><th></th></tr></thead><tbody>' +
      rows.map(function (r) {
        var t = PUN[r.x.type] || { l: r.x.type };
        return "<tr><td><b>" + esc(nameOf(r.u)) + "</b></td><td>" + esc(t.l) + '</td><td style="font-size:12.5px">' + esc(r.x.reason || "") +
          "</td><td>" + esc(r.x.by || "") + "</td><td>" + (r.x.until ? esc(W.dt(r.x.until)) : "—") +
          "</td><td>" + (r.expired ? badge("منتهية", "mute") : badge("شغالة", "bad")) +
          '</td><td><button class="btn ghost sm" data-lift="' + esc(r.u) + "|" + esc(r.id) + '">رفع</button></td></tr>';
      }).join("") + "</tbody></table>" : '<div class="empty">مفيش عقوبات</div>';

    return head("العقوبات والاستئنافات", rows.length + " عقوبة · " + Object.keys(appeals).length + " استئناف", "") +
      '<div class="card"><div class="hd"><b>العقوبات</b></div>' + table + "</div>" +
      '<div class="card" style="margin-top:14px"><div class="hd"><b>الاستئنافات</b></div>' +
      (apRows ? '<table class="tbl"><thead><tr><th>الحساب</th><th>الاستئناف</th><th>الوقت</th><th>الحالة</th><th></th></tr></thead><tbody>' + apRows + "</tbody></table>" : '<div class="empty">مفيش استئنافات</div>') + "</div>";
  });

  W.setScreen("_punishments", function () {
    Array.prototype.forEach.call(document.querySelectorAll("[data-lift]"), function (b) {
      b.onclick = async function () {
        var p = b.getAttribute("data-lift").split("|");
        if (!(await confirmBox("رفع العقوبة", "الحساب هيرجع يشتغل.", "ارفع"))) return;
        await lift(p[0], p[1]);
        await reload(); W.route();
      };
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-apok]"), function (b) {
      b.onclick = async function () {
        var id = b.getAttribute("data-apok");
        var a = (S.appeals || {})[id] || {};
        await put("/appeals/" + id + "/status", "resolved");
        await put("/appeals/" + id + "/decidedBy", S.admin.id);
        if (a.user) { try { await put("/users/" + a.user + "/banned", null); } catch (e) { } }
        await approvalRow("appeal.accept:" + id, "approved", a.text || "");
        await log("appeal.accept", a.user || id, "");
        toast("اتقبل الاستئناف");
        await reload(); W.route();
      };
    });
  });

  var origLoad = W.loadAll;
  W.loadAll = async function () {
    var r = await origLoad.apply(null, arguments);
    try { await reload(); } catch (e) { }
    return r;
  };

  function addNav() {
    var nav = document.getElementById("nav");
    if (!nav || document.getElementById("nav-pun")) return;
    nav.insertAdjacentHTML("beforeend", '<a data-nav="punishments" id="nav-pun"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3.2 19 6v5.4c0 4.1-2.8 7.5-7 9.4-4.2-1.9-7-5.3-7-9.4V6Z" stroke-linejoin="round"/><path d="M9.5 12.2 11.4 14l3.3-3.4" stroke-linecap="round" stroke-linejoin="round"/></svg><span>العقوبات والاستئنافات</span></a>');
  }
  var tries = 0, iv = setInterval(function () { addNav(); if (document.getElementById("nav-pun") || ++tries > 20) clearInterval(iv); }, 400);
})();
