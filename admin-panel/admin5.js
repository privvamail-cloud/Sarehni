/* Wasi Control Center · official notifications (section 9) */
(function () {
  var W = window.__WASI; if (!W) return;
  var S = W.S, $ = W.$, esc = W.esc, apiOr = W.apiOr, put = W.put, post = W.post, toast = W.toast, confirmBox = W.confirmBox;

  var KINDS = [
    { k: "all", l: "كل المستخدمين", hint: "" },
    { k: "new", l: "الحسابات الجديدة (٧ أيام)", hint: "" },
    { k: "date", l: "مسجلين من تاريخ", hint: "تاريخ بصيغة YYYY-MM-DD" },
    { k: "user", l: "حساب واحد", hint: "اسم المستخدم" },
    { k: "list", l: "قائمة أسماء", hint: "أسماء مفصولة بمسافة أو فاصلة" },
    { k: "flagged", l: "حسابات عليها بلاغات", hint: "" }
  ];

  function badge(t, k) { return '<span class="badge ' + (k || "") + '">' + esc(t) + "</span>"; }
  function head(t, s) { return '<div class="pagehead"><div><h1>' + esc(t) + "</h1><p>" + s + "</p></div></div>"; }

  function matched(kind, value) {
    var users = S.users || {}, out = [];
    Object.keys(users).forEach(function (u) {
      var x = users[u] || {};
      if (kind === "all") out.push(u);
      else if (kind === "new") { if ((x.created || 0) > Date.now() - 7 * 86400000) out.push(u); }
      else if (kind === "date") { var t = Date.parse(value); if (!isNaN(t) && (x.created || 0) >= t) out.push(u); }
      else if (kind === "user") { if (u === String(value || "").trim().toLowerCase()) out.push(u); }
      else if (kind === "list") { if (String(value || "").split(/[,\s]+/).map(function (s) { return s.trim().toLowerCase(); }).filter(Boolean).indexOf(u) >= 0) out.push(u); }
      else if (kind === "flagged") { if ((x.reports || 0) > 0) out.push(u); }
    });
    return out;
  }

  async function reload() { S.official = await apiOr("/official", {}) || {}; }

  W.setScreen("official", function () {
    var list = S.official || {};
    var ids = Object.keys(list).sort(function (a, b) { return (list[b].at || 0) - (list[a].at || 0); });
    var rows = ids.map(function (id) {
      var m = list[id] || {};
      var st = m.status === "sent" ? badge("اتبعت", "ok") : (m.status === "scheduled" ? badge("مجدول", "warn") : badge("مسودة", "mute"));
      var kn = (KINDS.filter(function (k) { return k.k === (m.target && m.target.kind); })[0] || { l: "—" }).l;
      return "<tr><td><b>" + esc(m.title || "(بدون عنوان)") + '</b><div class="s" style="font-size:12px;color:#777;max-width:340px">' + esc((m.body || "").slice(0, 90)) + "</div></td>" +
        "<td>" + esc(kn) + "</td><td>" + (m.reached || 0) + "</td><td>" + esc(W.dt(m.at)) + "</td><td>" + st + "</td>" +
        '<td style="white-space:nowrap">' + (m.status !== "sent" ? '<button class="btn sm" data-send="' + esc(id) + '">ابعت</button> ' : "") +
        '<button class="btn ghost sm" data-deloff="' + esc(id) + '">حذف</button></td></tr>';
    }).join("");

    var kindOpts = KINDS.map(function (k) { return '<option value="' + k.k + '">' + k.l + "</option>"; }).join("");
    return head("الإشعارات الرسمية", "بتوصل باسم WASI Administration بعلامة التوثيق، والمستخدم مش بيقدر يرد عليها", "") +
      '<div class="card"><div class="hd"><b>إشعار جديد</b></div><div style="padding:0 16px 16px">' +
      '<div class="field"><label>العنوان</label><input id="ofTitle" placeholder="عنوان قصير" /></div>' +
      '<div class="field"><label>النص</label><textarea id="ofBody" rows="4" style="width:100%;border:1px solid #ddd;border-radius:10px;padding:8px"></textarea></div>' +
      '<div class="grid2"><label>الجمهور<select id="ofKind">' + kindOpts + "</select></label>" +
      '<label>القيمة (لو محتاجة)<input id="ofValue" placeholder="اتركه فاضي لو الكل" /></label></div>' +
      '<div class="grid2"><label>جدولة (اختياري)<input id="ofWhen" type="datetime-local" /></label>' +
      '<label>&nbsp;<button class="btn ghost" id="ofPreview">معاينة</button></label></div>' +
      '<div id="ofPrev" style="margin-top:10px"></div>' +
      '<div class="btnrow" style="margin-top:12px"><button class="btn" id="ofSend">ابعت للجمهور</button></div>' +
      "</div></div>" +
      '<div class="card" style="margin-top:14px"><div class="hd"><b>الإشعارات (' + ids.length + ")</b></div>" +
      (ids.length ? '<table class="tbl"><thead><tr><th>العنوان</th><th>الجمهور</th><th>وصل لـ</th><th>الوقت</th><th>الحالة</th><th></th></tr></thead><tbody>' + rows + "</tbody></table>" : '<div class="empty">مفيش إشعارات</div>') +
      "</div>";
  });

  W.setScreen("_official", function () {
    function current() {
      var kind = $("ofKind").value, value = ($("ofValue").value || "").trim();
      return { title: ($("ofTitle").value || "").trim(), body: ($("ofBody").value || "").trim(), kind: kind, value: value, when: $("ofWhen").value };
    }
    $("ofPreview").onclick = function () {
      var c = current();
      if (!c.body) { toast("اكتب النص", "bad"); return; }
      var n = matched(c.kind, c.value).length;
      $("ofPrev").innerHTML = '<div class="note">هيوصل لـ <b>' + n + "</b> حساب</div>" +
        '<div style="border:1px solid #eee;border-radius:12px;padding:12px;margin-top:8px;background:#fafafa">' +
        '<div style="font-weight:600;margin-bottom:4px">WASI Administration ✓</div>' +
        (c.title ? '<div style="font-weight:600">' + esc(c.title) + "</div>" : "") +
        '<div style="font-size:13px;white-space:pre-wrap">' + esc(c.body) + "</div></div>";
    };
    $("ofSend").onclick = function () {
      (async function () {
        var c = current();
        if (!c.body) { toast("اكتب النص", "bad"); return; }
        var n = matched(c.kind, c.value).length;
        if (!n) { toast("الجمهور فاضي — راجع الاختيار", "bad"); return; }
        if (!(await confirmBox("إرسال إشعار", "هيوصل لـ " + n + " حساب باسم WASI Administration. متأكد؟", "ابعت"))) return;
        var id = "o" + Date.now().toString(36);
        var scheduled = c.when ? new Date(c.when).getTime() : 0;
        await put("/official/" + id, {
          title: c.title, body: c.body, target: { kind: c.kind, value: c.value },
          at: Date.now(), by: S.admin.id, reached: n,
          status: scheduled && scheduled > Date.now() ? "scheduled" : "sent",
          scheduledAt: scheduled || null
        });
        await W.logAction("official.send", id, c.kind + " · " + n);
        toast(scheduled && scheduled > Date.now() ? "اتجدول" : "اتبعت");
        await reload(); W.route();
      })();
    };
    Array.prototype.forEach.call(document.querySelectorAll("[data-send]"), function (b) {
      b.onclick = async function () {
        var id = b.getAttribute("data-send");
        var m = (S.official || {})[id] || {};
        var n = matched((m.target && m.target.kind) || "all", (m.target && m.target.value) || "").length;
        if (!(await confirmBox("إرسال", "هيوصل لـ " + n + " حساب.", "ابعت"))) return;
        await put("/official/" + id + "/status", "sent");
        await put("/official/" + id + "/at", Date.now());
        await put("/official/" + id + "/reached", n);
        await W.logAction("official.send", id, "manual");
        toast("اتبعت"); await reload(); W.route();
      };
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-deloff]"), function (b) {
      b.onclick = async function () {
        if (!(await confirmBox("حذف إشعار", "هيختفي من التطبيق.", "احذف", true))) return;
        await put("/official/" + b.getAttribute("data-deloff"), null);
        await W.logAction("official.delete", b.getAttribute("data-deloff"), "");
        toast("اتحذف"); await reload(); W.route();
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
    if (!nav || document.getElementById("nav-off")) return;
    nav.insertAdjacentHTML("beforeend", '<a data-nav="official" id="nav-off"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 10v4a1.6 1.6 0 0 0 1.6 1.6H8l5.6 3.6V6.8L8 10.4H5.6A1.6 1.6 0 0 0 4 12Z" stroke-linejoin="round"/><path d="M17 9.2a4 4 0 0 1 0 5.6" stroke-linecap="round"/></svg><span>الإشعارات الرسمية</span></a>');
  }
  var tries = 0, iv = setInterval(function () { addNav(); if (document.getElementById("nav-off") || ++tries > 20) clearInterval(iv); }, 400);
})();
