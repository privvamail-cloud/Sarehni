/* Wasi Control Center · user management by search (section 10) + owner dashboard counters (13) */
(function () {
  var W = window.__WASI; if (!W) return;
  var S = W.S, $ = W.$, esc = W.esc, apiOr = W.apiOr, put = W.put, del = W.del, post = W.post, toast = W.toast, confirmBox = W.confirmBox;

  function badge(t, k) { return '<span class="badge ' + (k || "") + '">' + esc(t) + "</span>"; }
  function nameOf(u) { var x = (S.users || {})[u] || {}; return x.name || u; }

  W.setScreen("users", function () {
    var q = (S.ui.userQ || "").trim().toLowerCase();
    var users = S.users || {};
    var hits = q ? Object.keys(users).filter(function (u) {
      return u.toLowerCase().indexOf(q) >= 0 || String((users[u] || {}).name || "").toLowerCase().indexOf(q) >= 0;
    }).slice(0, 20) : [];

    var rows = hits.map(function (u) {
      var x = users[u] || {};
      var pun = ((S.punishments || {})[u]) || {};
      var active = Object.keys(pun).filter(function (k) { return pun[k] && pun[k].status === "active"; }).length;
      return "<tr><td><b>" + esc(x.name || u) + '</b><div class="s" style="font-size:12px;color:#777">@' + esc(u) + "</div></td>" +
        "<td>" + (x.verified ? badge("موثّق", "ok") : badge("عادي", "mute")) + "</td>" +
        "<td>" + (x.banned ? badge("محظور", "bad") : badge("نشط", "ok")) + "</td>" +
        "<td>" + (active ? badge(active + " عقوبة", "bad") : "—") + "</td>" +
        "<td>" + esc(x.created ? W.dt(x.created) : "—") + "</td>" +
        '<td><button class="btn ghost sm" data-u="' + esc(u) + '">فتح</button></td></tr>';
    }).join("");

    return '<div class="pagehead"><div><h1>إدارة المستخدمين</h1><p>ابدأ بالبحث باسم المستخدم — مفيش قائمة كاملة هنا</p></div></div>' +
      '<div class="card"><div class="hd"><div class="searchbox" style="flex:1"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4" stroke-linecap="round"/></svg>' +
      '<input type="search" id="uSearch" placeholder="اسم المستخدم" value="' + esc(S.ui.userQ || "") + '" /></div></div>' +
      (q ? (hits.length ? '<table class="tbl"><thead><tr><th>الحساب</th><th>التوثيق</th><th>الحالة</th><th>العقوبات</th><th>التسجيل</th><th></th></tr></thead><tbody>' + rows + "</tbody></table>"
        : '<div class="empty">مفيش حساب بالاسم ده</div>') : '<div class="empty">اكتب اسم مستخدم فوق عشان تبدأ</div>') +
      "</div>";
  });

  W.setScreen("_users", function () {
    var el = $("uSearch");
    if (el) {
      el.addEventListener("input", function () {
        S.ui.userQ = el.value;
        var host = el.closest(".card");
        W.route();
        var again = $("uSearch");
        if (again) { again.focus(); again.setSelectionRange(again.value.length, again.value.length); }
      });
    }
    Array.prototype.forEach.call(document.querySelectorAll("[data-u]"), function (b) {
      b.onclick = function () { openUserPanel(b.getAttribute("data-u")); };
    });
  });

  function openUserPanel(u) {
    var x = (S.users || {})[u] || {};
    var pun = ((S.punishments || {})[u]) || {};
    var punIds = Object.keys(pun);
    var reps = Object.keys(S.reports || {}).filter(function (id) { return (S.reports[id] || {}).target === u; });
    var d = document.getElementById("drawerBody");
    d.innerHTML = '<div class="field"><label>الحساب</label><div><b>' + esc(x.name || u) + "</b> · @" + esc(u) + "</div></div>" +
      '<div class="field"><label>الحالة</label><div>' + (x.verified ? badge("موثّق", "ok") : badge("غير موثّق", "mute")) + " " + (x.banned ? badge("محظور", "bad") : badge("نشط", "ok")) + "</div></div>" +
      '<div class="field"><label>التسجيل</label><div>' + esc(x.created ? W.dt(x.created) : "—") + "</div></div>" +
      '<div class="field"><label>البلاغات ضده</label><div>' + (reps.length || 0) + "</div></div>" +
      '<div class="field"><label>العقوبات</label>' + (punIds.length ? punIds.map(function (k) {
        return '<div style="font-size:12.5px;padding:4px 0">' + esc((pun[k] || {}).type) + " · " + esc((pun[k] || {}).reason || "") + "</div>";
      }).join("") : '<div class="s">مفيش</div>') + "</div>" +
      '<div class="field"><label>إجراءات</label><div class="btnrow">' +
      '<button class="btn sm" id="uvT">' + (x.verified ? "شيل التوثيق" : "وثّق") + "</button>" +
      '<button class="btn danger sm" id="uvB">' + (x.banned ? "ارفع الحظر" : "احظر") + "</button>" +
      "</div></div>";
    document.getElementById("drawerTitle").textContent = "الحساب · " + u;
    document.getElementById("drawer").classList.add("on");
    $("uvT").onclick = async function () {
      await put("/users/" + u + "/verified", x.verified ? null : true);
      await W.logAction(x.verified ? "verify.remove" : "verify.approve", u, "from user search");
      toast(x.verified ? "اتشال التوثيق" : "اتوثّق");
      await W.loadAll(); W.route();
    };
    $("uvB").onclick = async function () {
      if (!(await confirmBox(x.banned ? "رفع الحظر" : "حظر", x.banned ? "الحساب هيرجع." : "الحساب هيتوقف عن الدخول.", x.banned ? "ارفع" : "احظر", !x.banned))) return;
      await put("/users/" + u + "/banned", x.banned ? null : true);
      await W.logAction(x.banned ? "user.unban" : "user.ban", u, "from user search");
      toast(x.banned ? "اترفع" : "اتحظر");
      await W.loadAll(); W.route();
    };
  }

  /* ---------- owner dashboard counters (section 13) ---------- */
  var origOverview = W.SCREENS.overview;
  W.SCREENS.overview = function () {
    var base = origOverview.apply(null, arguments);
    var users = S.users || {};
    var verPending = Object.keys(S.verifyReqs || {}).filter(function (k) { return (S.verifyReqs[k] || {}).status === "new"; }).length;
    var banned = Object.keys(users).filter(function (u) { return (users[u] || {}).banned; }).length;
    var verified = Object.keys(users).filter(function (u) { return (users[u] || {}).verified; }).length;
    var supportOpen = 0;
    Object.keys(S.support || {}).forEach(function (u) {
      var list = S.support[u] || {};
      Object.keys(list).forEach(function (id) { if ((list[id] || {}).status !== "closed") supportOpen++; });
    });
    var teamActive = Object.keys(S.team || {}).filter(function (k) { return (S.team[k] || {}).active; }).length;
    var offSent = Object.keys(S.official || {}).filter(function (k) { return (S.official[k] || {}).status === "sent"; }).length;
    var card = '<div class="kpis" style="margin-bottom:14px">' +
      kpiCard("طلبات توثيق معلقة", verPending, "green") +
      kpiCard("حسابات موثقة", verified, "green") +
      kpiCard("طلبات دعم مفتوحة", supportOpen, "amber") +
      kpiCard("حسابات محظورة", banned, "red") +
      kpiCard("إداريين نشطين", teamActive, "green") +
      kpiCard("إشعارات رسمية مرسلة", offSent, "green") +
      "</div>";
    return card + base;
  };
  function kpiCard(label, n, tone) {
    return '<div class="kpi ' + (tone || "") + '"><div class="lb">' + esc(label) + '</div><div class="v">' + n + "</div></div>";
  }
})();
