/* Wasi admin · team, permissions, approvals, invites.
   Self-contained part: uses the helpers exposed by app.js on window.__WASI. */
(function () {
  var W = window.__WASI; if (!W) return;
  var S = W.S, $ = W.$, esc = W.esc, api = W.api, apiOr = W.apiOr;
  var put = W.put, del = W.del, post = W.post, toast = W.toast, confirmBox = W.confirmBox;
  var FB_KEY = "AIzaSyDc76tMCaT-HA0JARkEjaEv_tH4LiV241w";
  var AUTH_BASE = "https://identitytoolkit.googleapis.com/v1/accounts:";

  /* create an app account from the panel: the first password is chosen here,
     and the person must change it the first time they sign in */
  async function createAccount(user, name, pass) {
    var r = await fetch(AUTH_BASE + "signUp?key=" + FB_KEY, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: user + "@wasi.app", password: pass, returnSecureToken: true })
    });
    var j = await r.json();
    if (!j || !j.localId) {
      var code = (j && j.error && j.error.message) || "AUTH_ERR";
      if (code === "EMAIL_EXISTS") throw new Error("اسم المستخدم محجوز");
      if (code === "WEAK_PASSWORD") throw new Error("كلمة السر لازم ٦ حروف على الأقل");
      throw new Error(code);
    }
    await put("/users/" + user, { name: name, uid: j.localId, created: Date.now(), lastSeen: Date.now(), mustChange: true, v: 2 });
    await put("/uids/" + j.localId, user);
    return j.localId;
  }

  var ROLES = {
    supervisor: { label: "مشرف عام", perms: { reports: 1, users: 1, verify: 1, support: 1, broadcast: 1 } },
    reports: { label: "البلاغات بس", perms: { reports: 1 } },
    support: { label: "الدعم بس", perms: { support: 1 } },
    verify: { label: "التوثيق بس", perms: { verify: 1 } }
  };
  var PERMS = [
    { k: "reports", l: "البلاغات" },
    { k: "users", l: "الحسابات" },
    { k: "verify", l: "التوثيق" },
    { k: "support", l: "الدعم" },
    { k: "broadcast", l: "الإشعارات" }
  ];
  var DURATIONS = [
    { k: "1", l: "يوم" }, { k: "7", l: "أسبوع" }, { k: "30", l: "شهر" }, { k: "0", l: "دائم" }, { k: "-2", l: "دقيقتين (اختبار الانتهاء)" }
  ];

  function isOwner() { return !!(S.admin && S.admin.role === "owner"); }
  function team() { return S.team || {}; }
  function frozen() { return !!(S.control && S.control.freeze); }

  async function loadTeam() {
    S.team = await apiOr("/adminTeam", {}) || {};
    S.control = await apiOr("/adminControl", {}) || {};
    S.approvals = await apiOr("/approvals", {}) || {};
    S.invites = await apiOr("/invites", {}) || {};
    S.verifyReqs = await apiOr("/verifyRequests", {}) || {};
  }

  function badge(txt, kind) { return '<span class="badge ' + (kind || "") + '">' + esc(txt) + "</span>"; }
  function head(title, sub, right) {
    return '<div class="pagehead"><div><h1>' + esc(title) + "</h1><p>" + sub + "</p></div><div class=\"right\">" + (right || "") + "</div></div>";
  }
  function roleLabel(r) { return (ROLES[r] && ROLES[r].label) || r || "—"; }

  /* ---------------- team screen ---------------- */
  W.setScreen("team", function () {
    var t = team(), ids = Object.keys(t);
    var rows = ids.map(function (uid) {
      var m = t[uid] || {};
      var expired = m.expiresAt && m.expiresAt < Date.now();
      var permList = PERMS.filter(function (p) { return m.perms && m.perms[p.k]; }).map(function (p) { return p.l; }).join(" · ") || "—";
      return '<tr><td><b>' + esc(m.name || uid) + '</b><div class="s" style="color:#777;font-size:12px">' + esc(uid.slice(0, 10)) + "</div></td>" +
        "<td>" + esc(roleLabel(m.role)) + "</td>" +
        '<td style="font-size:12.5px">' + esc(permList) + "</td>" +
        "<td>" + (m.expiresAt ? (expired ? badge("منتهي", "bad") : esc(W.dt(m.expiresAt))) : badge("دائم", "ok")) + "</td>" +
        "<td>" + (m.active ? badge("مفعّل", "ok") : badge("موقوف", "bad")) + "</td>" +
        '<td style="white-space:nowrap">' +
          '<button class="btn ghost sm" data-susp="' + esc(uid) + '">' + (m.active ? "إيقاف" : "تفعيل") + '</button> ' +
          '<button class="btn ghost sm" data-kick="' + esc(uid) + '">اطرد جلسته</button>' +
        '</td></tr>';
    }).join("");

    var banner = frozen()
      ? '<div class="card" style="border:1px solid #e5484d;background:#fff5f5"><div class="hd"><b style="color:#b42318">الإيقاف الطارئ شغال</b>' +
        '<div class="grow"></div><button class="btn" id="teamUnfreeze">رجّع الصلاحيات</button></div>' +
        '<div style="padding:0 16px 14px;font-size:13px;color:#666">كل صلاحيات الفريق موقوفة دلوقتي. حسابك كمالك شغال عادي.</div></div>'
      : '<div class="card"><div class="hd"><b>الإيقاف الطارئ</b><div class="grow"></div>' +
        '<button class="btn danger" id="teamFreeze">أوقف كل صلاحيات الفريق</button></div>' +
        '<div style="padding:0 16px 14px;font-size:13px;color:#666">بضغطة واحدة، كل المشرفين بيتوقفوا فورًا وأنت بتفضل شغال.</div></div>';

    var addForm = isOwner() ? '<div class="card"><div class="hd"><b>إضافة مشرف</b></div><div style="padding:0 16px 16px">' +
      '<div class="grid2">' +
      '<label>اسم المستخدم<input id="tmUser" placeholder="username" /></label>' +
      '<label>الدور<select id="tmRole">' + Object.keys(ROLES).map(function (k) { return '<option value="' + k + '">' + ROLES[k].label + "</option>"; }).join("") + "</select></label>" +
      '<label>المدة<select id="tmDur">' + DURATIONS.map(function (d) { return '<option value="' + d.k + '">' + d.l + "</option>"; }).join("") + "</select></label>" +
      '<label>الاسم الظاهر<input id="tmName" placeholder="اسم الشخص" /></label>' +
      '<label>كلمة السر الأولى<input id="tmPass" type="text" placeholder="٦ حروف على الأقل" /></label>' +
      "</div>" +
      '<div class="chips" style="margin-top:10px">' + PERMS.map(function (p) { return '<label class="chip"><input type="checkbox" data-perm="' + p.k + '" /> ' + p.l + "</label>"; }).join("") + "</div>" +
      '<div style="margin-top:12px"><button class="btn" id="tmAdd">أضف للفريق</button></div>' +
      "</div></div>" : "";

    return head("الفريق والصلاحيات", "الصلاحيات بتتنفذ في قواعد الداتا نفسها، مش في الشاشة بس", "") + banner +
      '<div class="card"><div class="hd"><b>الأعضاء (' + ids.length + ")</b></div>" +
      (ids.length ? '<table class="tbl"><thead><tr><th>الشخص</th><th>الدور</th><th>الصلاحيات</th><th>ينتهي</th><th>الحالة</th><th></th></tr></thead><tbody>' + rows + "</tbody></table>"
        : '<div class="empty">مفيش مشرفين لسه</div>') + "</div>" + addForm;
  });

  W.setScreen("_team", function () {
    var f = $("teamFreeze"), u = $("teamUnfreeze");
    if (f) f.onclick = async function () {
      if (!(await confirmBox("إيقاف طارئ", "كل صلاحيات الفريق هتتوقف فورًا. أنت بتفضل شغال. متأكد؟", "أوقف", true))) return;
      await put("/adminControl/freeze", true);
      await W.logAction("freeze.on", "team", "");
      toast("اتوقف كل الفريق");
      await loadTeam(); W.route();
    };
    if (u) u.onclick = async function () {
      await put("/adminControl/freeze", null);
      await W.logAction("freeze.off", "team", "");
      toast("الصلاحيات رجعت");
      await loadTeam(); W.route();
    };
    var add = $("tmAdd");
    if (add) add.onclick = async function () {
      var user = ($("tmUser").value || "").trim().toLowerCase();
      var name = ($("tmName").value || "").trim() || user;
      var role = $("tmRole").value, dur = parseInt($("tmDur").value, 10);
      if (!/^[a-z0-9_]{3,20}$/.test(user)) { toast("اسم مستخدم غير صالح", "bad"); return; }
      var rec = (S.users || {})[user];
      var pass = ($("tmPass").value || "").trim();
      if (!rec || !rec.uid) {
        if (!pass || pass.length < 6) { toast("الحساب مش موجود — اكتب كلمة سر أولى ٦ حروف", "bad"); return; }
        try { var newUid = await createAccount(user, name, pass); rec = { uid: newUid }; }
        catch (e) { toast(String(e.message || e), "bad"); return; }
      }
      var perms = {};
      Array.prototype.forEach.call(document.querySelectorAll("[data-perm]"), function (c) { if (c.checked) perms[c.getAttribute("data-perm")] = true; });
      if (!Object.keys(perms).length) perms = Object.assign({}, ROLES[role].perms);
      var body = { name: name, role: role, perms: perms, active: true, by: S.admin.id, grantedAt: Date.now() };
      if (dur > 0) body.expiresAt = Date.now() + dur * 86400000;
      if (dur < 0) body.expiresAt = Date.now() + 2 * 60000;
      await put("/adminTeam/" + rec.uid, body);
      await W.logAction("team.add", user, role + (dur ? " · " + dur + "d" : " · permanent"));
      toast("اتضاف للفريق");
      await loadTeam(); W.route();
    };
  });

  /* ---------------- verification queue ---------------- */
  W.setScreen("verification", function () {
    var req = S.verifyReqs || {}, ids = Object.keys(req).sort(function (a, b) { return (req[b].at || 0) - (req[a].at || 0); });
    var pend = ids.filter(function (k) { return (req[k] || {}).status === "new"; });
    var rows = ids.map(function (k) {
      var r = req[k] || {};
      var st = r.status === "new" ? badge("جديد", "warn") : r.status === "approved" ? badge("مقبول", "ok") : badge("مرفوض", "bad");
      return '<tr><td><b>' + esc(r.name || k) + '</b><div class="s" style="font-size:12px;color:#777">@' + esc(k) + "</div></td>" +
        '<td style="max-width:280px;font-size:12.5px">' + esc(r.note || "—") + "</td>" +
        "<td>" + esc(r.at ? W.dt(r.at) : "—") + "</td><td>" + st + "</td>" +
        '<td style="white-space:nowrap">' +
        (r.status === "new"
          ? '<button class="btn sm" data-vok="' + esc(k) + '">قبول</button> <button class="btn ghost sm" data-vno="' + esc(k) + '">رفض</button>'
          : '<button class="btn ghost sm" data-vun="' + esc(k) + '">إلغاء التوثيق</button>') +
        "</td></tr>";
    }).join("");
    return head("التوثيق", pend.length + " طلب مستني المراجعة · القرار بيتسجل باسم اللي أخده", "") +
      '<div class="card">' + (ids.length ? '<table class="tbl"><thead><tr><th>الحساب</th><th>سبب الطلب</th><th>الوقت</th><th>الحالة</th><th></th></tr></thead><tbody>' + rows + "</tbody></table>" : '<div class="empty">مفيش طلبات توثيق</div>') + "</div>";
  });

  W.setScreen("_verification", function () {
    function decide(user, ok) {
      (async function () {
        var reason = "";
        if (!ok) {
          reason = window.prompt("سبب الرفض (هيتسجل)") || "";
          if (!reason) { toast("الرفض محتاج سبب", "bad"); return; }
        } else if (!(await confirmBox("قبول التوثيق", "العلامة الزرقاء هتظهر للحساب ده في كل مكان في التطبيق.", "اقبل"))) return;
        await put("/users/" + user + "/verified", ok ? true : null);
        await put("/verifyRequests/" + user + "/status", ok ? "approved" : "rejected");
        await put("/verifyRequests/" + user + "/decidedAt", Date.now());
        await put("/verifyRequests/" + user + "/decidedBy", S.admin.id);
        if (reason) await put("/verifyRequests/" + user + "/reason", reason);
        await post("/approvals", { at: Date.now(), mod: S.admin.id, modName: S.admin.name, action: "verification:" + user, decision: ok ? "approved" : "rejected", reason: reason || "توثيق" });
        await W.logAction(ok ? "verify.approve" : "verify.reject", user, reason);
        toast(ok ? "اتوثّق" : "اترفض");
        await loadTeam(); W.route();
      })();
    }
    Array.prototype.forEach.call(document.querySelectorAll("[data-vok]"), function (b) { b.onclick = function () { decide(b.getAttribute("data-vok"), true); }; });
    Array.prototype.forEach.call(document.querySelectorAll("[data-vno]"), function (b) { b.onclick = function () { decide(b.getAttribute("data-vno"), false); }; });
    Array.prototype.forEach.call(document.querySelectorAll("[data-vun]"), function (b) {
      b.onclick = async function () {
        var u = b.getAttribute("data-vun");
        if (!(await confirmBox("إلغاء التوثيق", "العلامة هتختفي فورًا من كل مكان.", "ألغِ", true))) return;
        await put("/users/" + u + "/verified", null);
        await put("/verifyRequests/" + u + "/status", "rejected");
        await post("/approvals", { at: Date.now(), mod: S.admin.id, modName: S.admin.name, action: "verification-off:" + u, decision: "approved", reason: "إلغاء" });
        await W.logAction("verify.remove", u, "");
        toast("اتلغى");
        await loadTeam(); W.route();
      };
    });
  });

  /* ---------------- approvals log ---------------- */
  W.setScreen("approvals", function () {
    var a = S.approvals || {}, ids = Object.keys(a).sort(function (x, y) { return (a[y].at || 0) - (a[x].at || 0); });
    var rows = ids.map(function (id) {
      var r = a[id] || {};
      var ok = r.decision === "approved";
      return '<tr><td>' + esc(W.dt(r.at)) + "</td><td>" + esc(r.modName || r.mod || "—") + "</td><td>" + esc(r.action || "—") +
        "</td><td>" + (ok ? badge("موافق", "ok") : badge("مرفوض", "bad")) + "</td><td>" + esc(r.reason || "—") + "</td></tr>";
    }).join("");
    return head("سجل الموافقات", "كل قرار بيتسجل مرة واحدة، ومفيش حد بيعدّل سطر قديم", "") +
      '<div class="card">' + (ids.length ? '<table class="tbl"><thead><tr><th>الوقت</th><th>المشرف</th><th>الطلب</th><th>القرار</th><th>السبب</th></tr></thead><tbody>' + rows + "</tbody></table>" : '<div class="empty">مفيش قرارات لسه</div>') + "</div>";
  });

  /* ---------------- invites ---------------- */
  W.setScreen("invites", function () {
    var inv = S.invites || {}, ids = Object.keys(inv);
    var rows = ids.map(function (tok) {
      var v = inv[tok] || {};
      var dead = v.used || (v.expiresAt && v.expiresAt < Date.now());
      var link = location.origin + location.pathname + "?invite=" + tok;
      return '<tr><td><b>' + esc(v["for"] || "—") + "</b></td><td>" + esc(roleLabel(v.role)) + "</td><td>" + esc(W.dt(v.expiresAt)) +
        "</td><td>" + (dead ? badge("مستخدم/منتهي", "bad") : badge("شغال", "ok")) + "</td>" +
        '<td><button class="btn ghost sm" data-copy="' + esc(link) + '">انسخ اللينك</button></td>' +
        '<td><button class="btn ghost sm" data-revoke="' + esc(tok) + '">إلغاء</button></td></tr>';
    }).join("");
    return head("دعوات الفريق", "لينك بيشتغل مرة واحدة، ومربوط بالحساب اللي انت بتحدده، وبيخلص بعد المدة", "") +
      (isOwner() ? '<div class="card"><div class="hd"><b>دعوة جديدة</b></div><div style="padding:0 16px 16px"><div class="grid2">' +
        '<label>اسم المستخدم<input id="ivUser" placeholder="username" /></label>' +
        '<label>الدور<select id="ivRole">' + Object.keys(ROLES).map(function (k) { return '<option value="' + k + '">' + ROLES[k].label + "</option>"; }).join("") + "</select></label>" +
        '<label>تنتهي بعد (ساعات)<input id="ivHours" type="number" value="24" min="1" max="720" /></label>' +
        '</div><div style="margin-top:12px"><button class="btn" id="ivMake">اعمل دعوة</button></div></div></div>' : "") +
      '<div class="card"><div class="hd"><b>الدعوات (' + ids.length + ")</b></div>" +
      (ids.length ? '<table class="tbl"><thead><tr><th>للحساب</th><th>الدور</th><th>تنتهي</th><th>الحالة</th><th></th><th></th></tr></thead><tbody>' + rows + "</tbody></table>" : '<div class="empty">مفيش دعوات</div>') + "</div>";
  });

  W.setScreen("_invites", function () {
    var mk = $("ivMake");
    if (mk) mk.onclick = async function () {
      var user = ($("ivUser").value || "").trim().toLowerCase();
      var role = $("ivRole").value;
      var hours = Math.max(1, Math.min(720, parseInt($("ivHours").value || "24", 10)));
      if (!/^[a-z0-9_]{3,20}$/.test(user)) { toast("اسم مستخدم غير صالح", "bad"); return; }
      var tok = "inv" + Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 8);
      await put("/invites/" + tok, { "for": user, role: role, perms: ROLES[role].perms, expiresAt: Date.now() + hours * 3600000, used: false, by: S.admin.id, at: Date.now() });
      await W.logAction("invite.create", user, role);
      toast("اتعملت الدعوة");
      await loadTeam(); W.route();
    };
    Array.prototype.forEach.call(document.querySelectorAll("[data-copy]"), function (b) {
      b.onclick = function () {
        var v = b.getAttribute("data-copy");
        if (navigator.clipboard) navigator.clipboard.writeText(v).then(function () { toast("اتنسخ"); }).catch(function () { toast(v); });
        else toast(v);
      };
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-revoke]"), function (b) {
      b.onclick = async function () {
        if (!(await confirmBox("إلغاء دعوة", "اللينك ده مش هيشتغل تاني.", "ألغِ", true))) return;
        await del("/invites/" + b.getAttribute("data-revoke"));
        toast("اتلغت");
        await loadTeam(); W.route();
      };
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-susp]"), function (b) {
      b.onclick = async function () {
        var uid = b.getAttribute("data-susp");
        var m = (team()[uid] || {});
        var next = !m.active;
        if (!(await confirmBox(next ? "تفعيل" : "إيقاف", next ? "هيرجع يشتغل بصلاحياته." : "صلاحياته هتتوقف فورًا.", next ? "فعّل" : "أوقف", !next))) return;
        await put("/adminTeam/" + uid + "/active", next);
        await W.logAction(next ? "admin.activate" : "admin.suspend", uid, "");
        toast(next ? "اتفعّل" : "اتوقف");
        await loadTeam(); W.route();
      };
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-kick]"), function (b) {
      b.onclick = async function () {
        if (!(await confirmBox("طرد الجلسة", "هيخرج من اللوحة والتطبيق على كل الأجهزة.", "اطرد", true))) return;
        var uid = b.getAttribute("data-kick");
        var sessions = await apiOr("/sessions", {}) || {};
        var kills = Object.keys(sessions).filter(function (k) { return sessions[k] && sessions[k].u && sessions[k].u === uid; });
        for (var i = 0; i < kills.length; i++) { try { await del("/sessions/" + kills[i]); } catch (e) { } }
        await W.logAction("admin.kick", uid, kills.length + " sessions");
        toast(kills.length ? "اتطردت " + kills.length + " جلسة" : "مفيش جلسات مفتوحة");
      };
    });
  });

  /* ---------------- nav + boot ---------------- */
  function addNav() {
    var nav = document.getElementById("nav");
    if (!nav || document.getElementById("nav-team")) return;
    var html = '<div class="grp" id="nav-team">الفريق</div>' +
      '<a data-nav="team"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="9" cy="8" r="3.2"/><circle cx="17" cy="9.5" r="2.4"/><path d="M3 19c.5-3 2.8-4.8 6-4.8s5.5 1.8 6 4.8" stroke-linecap="round"/></svg><span>الفريق والصلاحيات</span></a>' +
      '<a data-nav="verification"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m12 3 2.3 1.6 2.8-.2.9 2.6 2.3 1.5-.8 2.7.8 2.7-2.3 1.5-.9 2.6-2.8-.2L12 20.8l-2.3-1.6-2.8.2-.9-2.6-2.3-1.5.8-2.7-.8-2.7 2.3-1.5.9-2.6 2.8.2Z" stroke-linejoin="round"/><path d="m8.9 12.1 2.1 2.1 4.2-4.3" stroke-linecap="round" stroke-linejoin="round"/></svg><span>طلبات التوثيق</span></a>' +
      '<a data-nav="approvals"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 12.5 9.5 17 19 6.5" stroke-linecap="round" stroke-linejoin="round"/></svg><span>سجل الموافقات</span></a>' +
      '<a data-nav="invites"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M10 13.5a4 4 0 0 0 5.7 0l2.6-2.6a4 4 0 1 0-5.7-5.7L11.4 6.4" stroke-linecap="round"/><path d="M14 10.5a4 4 0 0 0-5.7 0l-2.6 2.6a4 4 0 1 0 5.7 5.7l1.2-1.2" stroke-linecap="round"/></svg><span>دعوات الفريق</span></a>';
    nav.insertAdjacentHTML("beforeend", html);
  }

  var origLoad = W.loadAll;
  W.loadAll = async function () {
    var r = await origLoad.apply(null, arguments);
    try { await loadTeam(); } catch (e) { }
    return r;
  };

  var tries = 0;
  var iv = setInterval(function () {
    addNav();
    if (document.getElementById("nav-team") || ++tries > 20) clearInterval(iv);
  }, 400);
})();
