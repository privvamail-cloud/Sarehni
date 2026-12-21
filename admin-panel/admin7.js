/* Wasi Control Center · internal admin messaging + approval requests (section 11) */
(function () {
  var W = window.__WASI; if (!W) return;
  var S = W.S, $ = W.$, esc = W.esc, apiOr = W.apiOr, put = W.put, post = W.post, toast = W.toast, confirmBox = W.confirmBox;

  function me() { return (S.admin && S.admin.id) || "owner"; }
  function threadId(a, b) { return [a, b].sort().join("__"); }
  function head(t, s) { return '<div class="pagehead"><div><h1>' + esc(t) + "</h1><p>" + s + "</p></div></div>"; }
  function nameOf(u) { var x = (S.users || {})[u] || {}; return x.name || u; }

  async function reload() { S.adminChat = await apiOr("/adminChat", {}) || {}; }

  function people() {
    var out = [];
    Object.keys(S.team || {}).forEach(function (uid) {
      var m = S.team[uid] || {};
      if (m.active) out.push({ id: uid, name: m.name || uid });
    });
    return out;
  }

  W.setScreen("adminchat", function () {
    var chats = S.adminChat || {};
    var mine = people();
    var rows = mine.map(function (p) {
      var tid = threadId(me(), p.id);
      var t = chats[tid] || {};
      var msgs = t.msgs || {};
      var keys = Object.keys(msgs).sort(function (a, b) { return (msgs[a].ts || 0) - (msgs[b].ts || 0); });
      var last = keys.length ? msgs[keys[keys.length - 1]] : null;
      return '<div class="row"><div class="grow"><div class="t">' + esc(p.name) + '</div>' +
        '<div class="s">' + esc(last ? String(last.text || "").slice(0, 60) : "مفيش رسايل") + "</div></div>" +
        '<button class="btn ghost sm" data-chat="' + esc(p.id) + '">فتح</button></div>';
    }).join("") || '<div class="empty">مفيش إداريين تانيين لسه</div>';

    var threads = Object.keys(chats).filter(function (k) { return k.indexOf(me()) >= 0; });
    var inbox = threads.map(function (tid) {
      var t = chats[tid] || {}, msgs = t.msgs || {};
      var keys = Object.keys(msgs).sort(function (a, b) { return (msgs[b].ts || 0) - (msgs[a].ts || 0); });
      if (!keys.length) return "";
      var m = msgs[keys[0]] || {};
      var other = tid.split("__").filter(function (x) { return x !== me(); })[0] || "";
      return '<div class="row"><div class="grow"><div class="t">' + esc(nameOf(other)) + '</div>' +
        '<div class="s">' + esc(String(m.text || "").slice(0, 70)) + " · " + esc(W.dt(m.ts)) + "</div></div>" +
        '<button class="btn ghost sm" data-chat="' + esc(other) + '">فتح</button></div>';
    }).join("");

    return head("محادثات الإدارة", "رسايل بين الإداريين وطلبات موافقة للمالك", "") +
      '<div class="card"><div class="hd"><b>الإداريين</b></div>' + rows + "</div>" +
      (inbox ? '<div class="card" style="margin-top:14px"><div class="hd"><b>آخر الرسايل</b></div>' + inbox + "</div>" : "");
  });

  W.setScreen("_adminchat", function () {
    Array.prototype.forEach.call(document.querySelectorAll("[data-chat]"), function (b) {
      b.onclick = function () { openChat(b.getAttribute("data-chat")); };
    });
  });

  function openChat(other) {
    var tid = threadId(me(), other);
    var t = ((S.adminChat || {})[tid] || {});
    var msgs = t.msgs || {};
    var keys = Object.keys(msgs).sort(function (a, b) { return (msgs[a].ts || 0) - (msgs[b].ts || 0); });
    var thread = keys.map(function (k) {
      var m = msgs[k] || {};
      var mine = m.from === me();
      var isApproval = m.kind === "approval";
      return '<div style="margin:6px 0;text-align:' + (mine ? "left" : "right") + '">' +
        '<div style="display:inline-block;max-width:85%;background:' + (mine ? "#e7f6ec" : "#f3f4f6") + ';border-radius:10px;padding:7px 10px;font-size:13px">' +
        (isApproval ? '<b>طلب موافقة: </b>' : "") + esc(m.text || "") +
        '<div style="font-size:10.5px;color:#888;margin-top:3px">' + esc(W.dt(m.ts)) + "</div></div></div>";
    }).join("") || '<div class="s">ابدأ المحادثة</div>';

    var d = document.getElementById("drawerBody");
    d.innerHTML = '<div class="field"><label>مع</label><div><b>' + esc(nameOf(other)) + "</b></div></div>" +
      '<div class="field"><label>المحادثة</label><div style="max-height:280px;overflow:auto;background:#fafafa;border-radius:10px;padding:8px">' + thread + "</div></div>" +
      '<div class="field"><label>رسالة</label><textarea id="acText" rows="3" style="width:100%;border:1px solid #ddd;border-radius:10px;padding:8px"></textarea>' +
      '<div class="btnrow" style="margin-top:6px"><button class="btn sm" id="acSend">ابعت</button>' +
      '<button class="btn ghost sm" id="acApprove">ابعت طلب موافقة للمالك</button></div></div>';
    document.getElementById("drawerTitle").textContent = "محادثة · " + nameOf(other);
    document.getElementById("drawer").classList.add("on");

    async function send(text, kind) {
      if (!text) { toast("اكتب الرسالة", "bad"); return; }
      await post("/adminChat/" + tid + "/msgs", { from: me(), to: other, text: text, kind: kind || "msg", ts: Date.now() });
      if (kind === "approval") {
        try { await post("/approvals", { at: Date.now(), mod: me(), modName: (S.admin && S.admin.name) || me(), action: "request:" + text.slice(0, 80), decision: "pending", reason: "طلب من " + nameOf(other) }); } catch (e) { }
      }
      await W.logAction("adminchat.send", other, kind || "msg");
      toast("اتبعت");
      await reload(); openChat(other);
    }
    $("acSend").onclick = function () { send(($("acText").value || "").trim(), "msg"); };
    $("acApprove").onclick = async function () {
      var text = ($("acText").value || "").trim();
      if (!text) { toast("اكتب الطلب الأول", "bad"); return; }
      if (!(await confirmBox("طلب موافقة", "هيوصل للمالك في سجل الموافقات.", "ابعت"))) return;
      send(text, "approval");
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
    if (!nav || document.getElementById("nav-ac")) return;
    nav.insertAdjacentHTML("beforeend", '<a data-nav="adminchat" id="nav-ac"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7A2.5 2.5 0 0 1 17.5 16H9l-5 4V6.5Z" stroke-linejoin="round"/><path d="M8.5 8.5h7M8.5 11.5h4" stroke-linecap="round"/></svg><span>محادثات الإدارة</span></a>');
  }
  var tries = 0, iv = setInterval(function () { addNav(); if (document.getElementById("nav-ac") || ++tries > 20) clearInterval(iv); }, 400);
})();
