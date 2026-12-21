/* Wasi Control Center · support centre (section 8) */
(function () {
  var W = window.__WASI; if (!W) return;
  var S = W.S, $ = W.$, esc = W.esc, apiOr = W.apiOr, put = W.put, post = W.post, toast = W.toast, confirmBox = W.confirmBox;

  var ST = { "new": ["جديد", "bad"], reviewing: ["قيد المراجعة", "warn"], waiting: ["بانتظار المستخدم", "info"], solved: ["تم الحل", "ok"], closed: ["مغلق", "mute"] };
  function badge(t, k) { return '<span class="badge ' + (k || "") + '">' + esc(t) + "</span>"; }
  function head(t, s) { return '<div class="pagehead"><div><h1>' + esc(t) + "</h1><p>" + s + "</p></div></div>"; }
  function nameOf(u) { var x = (S.users || {})[u] || {}; return x.name || u; }

  async function reload() { S.support = await apiOr("/support", {}) || {}; }

  W.setScreen("support", function () {
    var all = S.support || {};
    var rows = [];
    Object.keys(all).forEach(function (u) {
      var list = all[u] || {};
      Object.keys(list).forEach(function (id) {
        var t = list[id] || {};
        var msgs = t.msgs || {};
        var keys = Object.keys(msgs).sort(function (a, b) { return (msgs[a].ts || 0) - (msgs[b].ts || 0); });
        var last = keys.length ? msgs[keys[keys.length - 1]] : null;
        rows.push({ u: u, id: id, t: t, last: last, count: keys.length });
      });
    });
    rows.sort(function (a, b) { return ((b.last && b.last.ts) || b.t.at || 0) - ((a.last && a.last.ts) || a.t.at || 0); });
    var open = rows.filter(function (r) { return (r.t.status || "new") !== "closed"; }).length;

    var body = rows.length ? '<table class="tbl"><thead><tr><th>المستخدم</th><th>آخر رسالة</th><th>الرسايل</th><th>الحالة</th><th></th></tr></thead><tbody>' +
      rows.map(function (r) {
        var st = ST[r.t.status || "new"] || ST["new"];
        return "<tr><td><b>" + esc(nameOf(r.u)) + '</b><div class="s" style="font-size:12px;color:#777">@' + esc(r.u) + "</div></td>" +
          '<td style="max-width:320px;font-size:12.5px">' + esc((r.last && r.last.text) || "—") + "</td>" +
          "<td>" + r.count + "</td><td>" + badge(st[0], st[1]) + "</td>" +
          '<td><button class="btn ghost sm" data-sup="' + esc(r.u) + "|" + esc(r.id) + '">فتح</button></td></tr>';
      }).join("") + "</tbody></table>" : '<div class="empty">مفيش طلبات دعم</div>';

    return head("الدعم الفني", open + " طلب مفتوح · " + rows.length + " إجمالي") + '<div class="card">' + body + "</div>";
  });

  W.setScreen("_support", function () {
    Array.prototype.forEach.call(document.querySelectorAll("[data-sup]"), function (b) {
      b.onclick = function () {
        var p = b.getAttribute("data-sup").split("|");
        openTicket(p[0], p[1]);
      };
    });
  });

  function openTicket(u, id) {
    var t = ((S.support || {})[u] || {})[id] || {};
    var msgs = t.msgs || {};
    var keys = Object.keys(msgs).sort(function (a, b) { return (msgs[a].ts || 0) - (msgs[b].ts || 0); });
    var thread = keys.map(function (k) {
      var m = msgs[k] || {};
      var mine = m.from !== "user";
      return '<div style="margin:6px 0;text-align:' + (mine ? "left" : "right") + '">' +
        '<div style="display:inline-block;max-width:85%;background:' + (mine ? "#e7f6ec" : "#f3f4f6") + ';border-radius:10px;padding:7px 10px;font-size:13px">' +
        esc(m.text || "") + '<div style="font-size:10.5px;color:#888;margin-top:3px">' + esc(m.by || "") + " · " + esc(W.dt(m.ts)) + "</div></div></div>";
    }).join("") || '<div class="s">مفيش رسايل</div>';

    var d = document.getElementById("drawerBody");
    d.innerHTML = '<div class="field"><label>المستخدم</label><div><b>' + esc(nameOf(u)) + "</b> · @" + esc(u) + "</div></div>" +
      '<div class="field"><label>المحادثة</label><div style="max-height:300px;overflow:auto;background:#fafafa;border-radius:10px;padding:8px">' + thread + "</div></div>" +
      '<div class="field"><label>رد</label><textarea id="supReply" rows="3" style="width:100%;border:1px solid #ddd;border-radius:10px;padding:8px"></textarea>' +
      '<button class="btn sm" id="supSendBtn" style="margin-top:6px">ابعت الرد</button></div>' +
      '<div class="field"><label>الحالة</label><select id="supStatus">' +
      Object.keys(ST).map(function (k) { return '<option value="' + k + '"' + ((t.status || "new") === k ? " selected" : "") + ">" + ST[k][0] + "</option>"; }).join("") +
      '</select><button class="btn ghost sm" id="supSetStatus" style="margin-top:6px">حدّث الحالة</button></div>';
    document.getElementById("drawerTitle").textContent = "طلب دعم · " + nameOf(u);
    document.getElementById("drawer").classList.add("on");

    $("supSendBtn").onclick = async function () {
      var v = ($("supReply").value || "").trim();
      if (!v) { toast("اكتب الرد", "bad"); return; }
      await post("/support/" + u + "/" + id + "/msgs", { from: "staff", by: S.admin.id, text: v, ts: Date.now() });
      await put("/support/" + u + "/" + id + "/status", "waiting");
      await W.logAction("support.reply", u, "");
      toast("اتبعت");
      await reload(); openTicket(u, id);
    };
    $("supSetStatus").onclick = async function () {
      var st = $("supStatus").value;
      await put("/support/" + u + "/" + id + "/status", st);
      await W.logAction("support.status", u, st);
      toast("اتحدثت");
      await reload(); W.route();
    };
  }

  var origLoad = W.loadAll;
  W.loadAll = async function () {
    var r = await origLoad.apply(null, arguments);
    try { await reload(); } catch (e) { }
    return r;
  };

  function addNav() {
    var nav = document.getElementById("nav");
    if (!nav || document.getElementById("nav-sup")) return;
    nav.insertAdjacentHTML("beforeend", '<a data-nav="support" id="nav-sup"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7A2.5 2.5 0 0 1 17.5 16H9l-5 4V6.5Z" stroke-linejoin="round"/></svg><span>الدعم الفني</span></a>');
  }
  var tries = 0, iv = setInterval(function () { addNav(); if (document.getElementById("nav-sup") || ++tries > 20) clearInterval(iv); }, 400);
})();
