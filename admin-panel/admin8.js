/* admin8.js — bots (create, configure, watch conversations) and groups (read-only view) */
(function () {
  var W = window.__WASI; if (!W) return;
  var S = W.S, $ = W.$, esc = W.esc, apiOr = W.apiOr, put = W.put, toast = W.toast, confirmBox = W.confirmBox;
  function head(t, s) { return '<div class="pagehead"><div><h1>' + esc(t) + "</h1><p>" + s + "</p></div></div>"; }
  function badge(t, k) { return '<span class="badge ' + (k || "") + '">' + esc(t) + "</span>"; }

  S.bots = S.bots || {};
  async function reloadBots() { S.bots = await apiOr("/bots", {}) || {}; }
  async function reloadGroups() { S.groups = await apiOr("/groups", {}) || {}; }

  /* ---------------- bots ---------------- */
  W.setScreen("bots", function () {
    var bots = S.bots || {};
    var ids = Object.keys(bots);
    var cards = ids.map(function (b) {
      var x = bots[b] || {};
      var on = x.enabled !== false;
      return '<div class="card" style="margin-bottom:12px">' +
        '<div style="display:flex;align-items:center;gap:10px">' +
          '<div style="width:42px;height:42px;border-radius:50%;background:#1DAA61;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700">' + esc((x.name || b).slice(0, 1)) + '</div>' +
          '<div style="flex:1;min-width:0"><div style="font-weight:700">' + esc(x.name || b) + ' ' + (x.verified ? badge("موثّق", "ok") : badge("بوت", "mute")) + '</div>' +
          '<div style="font-size:12px;color:var(--dim);direction:ltr;text-align:right">@' + esc(b) + '</div></div>' +
          (on ? badge("شغّال", "ok") : badge("متوقف", "warn")) +
        '</div>' +
        '<div style="margin-top:8px;font-size:13px;color:var(--dim)">' + esc((x.greeting || "").slice(0, 90)) + '</div>' +
        '<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">' +
          '<button class="btn ghost" data-bot-edit="' + esc(b) + '">تعديل</button>' +
          '<button class="btn ghost" data-bot-conv="' + esc(b) + '">المحادثات</button>' +
          '<button class="btn ghost" data-bot-toggle="' + esc(b) + '">' + (on ? "إيقاف" : "تشغيل") + '</button>' +
        '</div></div>';
    }).join("");
    return head("حسابات البوت", "بوت بردّ آلي من إعدادات اللوحة — مفيش سيرفر ولا ذكاء اصطناعي في المسار الحالي، والباب مفتوح لربط واحد بعدين.") +
      '<div style="margin-bottom:14px"><button class="btn" id="botNew">بوت جديد</button></div>' +
      (cards || '<div class="card"><p style="color:var(--dim);margin:0">مفيش بوتات لسه. اعمل أول بوت وحدد ردّه.</p></div>');
  });

  W.setScreen("_bots", function () {
    var nb = $("botNew");
    if (nb) nb.onclick = function () { botForm(null); };
    Array.prototype.forEach.call(document.querySelectorAll("[data-bot-edit]"), function (b) {
      b.onclick = function () { botForm(b.getAttribute("data-bot-edit")); };
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-bot-toggle]"), function (b) {
      b.onclick = async function () {
        var id = b.getAttribute("data-bot-toggle");
        var cur = (S.bots[id] || {}).enabled !== false;
        await put("/bots/" + id + "/enabled", !cur);
        toast(cur ? "البوت اتوقف" : "البوت اتشغّل");
        await reloadBots(); W.route();
      };
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-bot-conv]"), function (b) {
      b.onclick = function () { botConvs(b.getAttribute("data-bot-conv")); };
    });
  });

  function botForm(id) {
    var x = id ? (S.bots[id] || {}) : {};
    var kw = Object.keys(x.rules || {}).map(function (k) { var v = x.rules[k]; return k + " = " + (typeof v === "string" ? v : (v.answer || "")); }).join("\n");
    var menu = (x.menu || []).map(function (m) { return (m.label || "") + " = " + (m.answer || ""); }).join("\n");
    $("modalHost").innerHTML = '<div class="modal"><div class="box" style="max-width:560px;text-align:right">' +
      '<h3>' + (id ? "تعديل البوت" : "بوت جديد") + '</h3>' +
      '<label style="display:block;font-size:13px;margin:8px 0 4px">اسم المستخدم (لاتيني)</label>' +
      '<input id="bU" value="' + esc(id || "") + '" ' + (id ? "disabled" : "") + ' style="width:100%;padding:9px;border-radius:10px;border:1px solid #d7dde3" />' +
      '<label style="display:block;font-size:13px;margin:8px 0 4px">الاسم الظاهر</label>' +
      '<input id="bN" value="' + esc(x.name || "") + '" style="width:100%;padding:9px;border-radius:10px;border:1px solid #d7dde3" />' +
      '<label style="display:block;font-size:13px;margin:8px 0 4px">رسالة الترحيب</label>' +
      '<textarea id="bG" rows="2" style="width:100%;padding:9px;border-radius:10px;border:1px solid #d7dde3">' + esc(x.greeting || "") + '</textarea>' +
      '<label style="display:block;font-size:13px;margin:8px 0 4px">كلمات مفتاحية (سطر لكل واحدة: كلمة = رد)</label>' +
      '<textarea id="bK" rows="4" style="width:100%;padding:9px;border-radius:10px;border:1px solid #d7dde3;direction:rtl">' + esc(kw) + '</textarea>' +
      '<label style="display:block;font-size:13px;margin:8px 0 4px">الرد الافتراضي</label>' +
      '<textarea id="bF" rows="2" style="width:100%;padding:9px;border-radius:10px;border:1px solid #d7dde3">' + esc(x.fallback || "") + '</textarea>' +
      '<label style="display:block;font-size:13px;margin:8px 0 4px">أزرار القائمة (سطر لكل زر: نص = رد)</label>' +
      '<textarea id="bM" rows="3" style="width:100%;padding:9px;border-radius:10px;border:1px solid #d7dde3">' + esc(menu) + '</textarea>' +
      '<label style="display:flex;align-items:center;gap:8px;margin-top:10px;font-size:13px"><input type="checkbox" id="bV" ' + (x.verified ? "checked" : "") + ' /> علامة موثّق</label>' +
      '<label style="display:flex;align-items:center;gap:8px;margin-top:6px;font-size:13px"><input type="checkbox" id="bE" ' + (x.enabled !== false ? "checked" : "") + ' /> شغّال</label>' +
      '<div class="acts" style="margin-top:14px"><button class="btn" id="bSave">حفظ</button><button class="btn ghost" id="bNo">إلغاء</button></div>' +
      '</div></div>';
    $("bNo").onclick = function () { $("modalHost").innerHTML = ""; };
    $("bSave").onclick = async function () {
      var u = ($("bU").value || "").trim().toLowerCase().replace(/^@/, "");
      if (!/^[a-z0-9_]{3,20}$/.test(u)) { toast("اسم المستخدم لازم حروف لاتينية وأرقام", "bad"); return; }
      var rules = {};
      ($("bK").value || "").split("\n").forEach(function (line) {
        var i = line.indexOf("=");
        if (i < 1) return;
        var k = line.slice(0, i).trim(), v = line.slice(i + 1).trim();
        if (k && v) rules[k] = v;
      });
      var menu = [];
      ($("bM").value || "").split("\n").forEach(function (line) {
        var i = line.indexOf("=");
        if (i < 1) return;
        var l = line.slice(0, i).trim(), v = line.slice(i + 1).trim();
        if (l) menu.push({ label: l, answer: v });
      });
      var body = {
        name: ($("bN").value || "").trim() || u,
        greeting: ($("bG").value || "").trim(),
        rules: rules, fallback: ($("bF").value || "").trim(),
        menu: menu, verified: $("bV").checked, enabled: $("bE").checked,
        badge: "bot", updatedAt: Date.now()
      };
      await put("/bots/" + u, body);
      await W.log && W.log("bot.save", u, "حفظ بوت");
      toast("اتحفظ البوت");
      $("modalHost").innerHTML = "";
      await reloadBots(); W.route();
    };
  }

  async function botConvs(b) {
    var log = await apiOr("/botLog/" + b, {}) || {};
    var pairs = Object.keys(log);
    var rows = pairs.map(function (p) {
      var msgs = log[p] || {};
      var arr = Object.keys(msgs).map(function (k) { return msgs[k]; }).sort(function (x, y) { return (x.ts || 0) - (y.ts || 0); });
      var last = arr[arr.length - 1] || {};
      return '<div class="card" style="margin-bottom:8px"><div style="font-weight:600;font-size:13px;direction:ltr;text-align:right">' + esc(p) + '</div>' +
        '<div style="font-size:12px;color:var(--dim);margin-top:4px">' + arr.length + ' رسالة · آخرها: ' + esc((last.text || "").slice(0, 70)) + '</div>' +
        '<button class="btn ghost" style="margin-top:8px" data-conv="' + esc(p) + '">افتح المحادثة</button></div>';
    }).join("");
    $("modalHost").innerHTML = '<div class="modal"><div class="box" style="max-width:600px;text-align:right;max-height:80vh;overflow:auto">' +
      '<h3>محادثات @' + esc(b) + '</h3>' + (rows || '<p style="color:var(--dim)">مفيش محادثات مسجلة لسه.</p>') +
      '<div id="convBody"></div><div class="acts"><button class="btn ghost" id="cNo">إغلاق</button></div></div></div>';
    $("cNo").onclick = function () { $("modalHost").innerHTML = ""; };
    Array.prototype.forEach.call(document.querySelectorAll("[data-conv]"), function (btn) {
      btn.onclick = function () {
        var p = btn.getAttribute("data-conv");
        var msgs = log[p] || {};
        var arr = Object.keys(msgs).map(function (k) { return msgs[k]; }).sort(function (x, y) { return (x.ts || 0) - (y.ts || 0); });
        $("convBody").innerHTML = '<div style="border-top:1px solid #e6eaee;margin-top:10px;padding-top:10px">' +
          arr.map(function (m) {
            var mine = m.bot ? "البوت" : "المستخدم";
            return '<div style="margin:6px 0"><b style="font-size:12px">' + esc(mine) + '</b>' +
              '<div style="font-size:13px;white-space:pre-wrap">' + esc(m.text || "") + '</div></div>';
          }).join("") + '</div>';
      };
    });
  }

  /* nav entries */
  function addNav() {
    var nav = $("nav"); if (!nav || nav.querySelector('[data-nav="bots"]')) return;
    nav.insertAdjacentHTML("beforeend",
      '<a data-nav="bots" id="nav-bots"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="7" width="16" height="12" rx="3"/><circle cx="9" cy="13" r="1.4" fill="currentColor" stroke="none"/><circle cx="15" cy="13" r="1.4" fill="currentColor" stroke="none"/><path d="M12 3.5v3.5M8.5 19v2M15.5 19v2" stroke-linecap="round"/></svg><span>البوتات</span></a>' +
      '<a data-nav="groups" id="nav-groups"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="8" cy="9" r="2.8"/><circle cx="16" cy="9" r="2.8"/><path d="M3 19c.4-3 2.4-4.6 5-4.6s4.6 1.6 5 4.6" stroke-linecap="round"/><path d="M13.6 14.6c.6-.2 1.3-.3 2.4-.3 2.6 0 4.6 1.6 5 4.6" stroke-linecap="round"/></svg><span>المجموعات</span></a>');
  }
  setInterval(addNav, 1200);
  setTimeout(addNav, 300);

  /* ---------------- groups (read-only oversight) ---------------- */
  W.setScreen("groups", function () {
    var gs = S.groups || {};
    var ids = Object.keys(gs);
    var rows = ids.map(function (gid) {
      var g = gs[gid] || {};
      var mem = Object.keys(g.members || {});
      return '<div class="card" style="margin-bottom:10px">' +
        '<div style="font-weight:700">' + esc(g.name || "مجموعة") + '</div>' +
        '<div style="font-size:12px;color:var(--dim);margin-top:3px">' + mem.length + ' عضو · اتعملت ' + esc(new Date(g.createdAt || Date.now()).toLocaleDateString("ar-EG")) + '</div>' +
        '<div style="font-size:12px;color:var(--dim);margin-top:3px;direction:ltr;text-align:right">' + esc(mem.join(", ")) + '</div></div>';
    }).join("");
    return head("المجموعات", "عرض للمتابعة بس — التعديل من التطبيق نفسه.") + (rows || '<div class="card"><p style="color:var(--dim);margin:0">مفيش مجموعات لسه.</p></div>');
  });
  W.setScreen("_groups", function () {
    reloadGroups().then(function () { if (S.route === "groups") W.route(); }).catch(function () {});
  });
  W.setScreen("_bots", (function (orig) {
    return function () { reloadBots().then(function () { orig(); }).catch(orig); };
  })(W.SCREENS["_bots"] || function () {}));
})();
