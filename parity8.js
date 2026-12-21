/* parity8.js — pinned bar, tap-a-quote to jump, share contact, invite link */
(function(){
  var W = window.__W; if (!W) return;
  var ST = W.ST, BASE = W.BASE, P = window.__P = window.__P || {};
  var me = function(){ return ST.user; };
  function esc(s){ return W.esc(s); }

  /* ---------- pinned messages bar ---------- */
  function pinned(){
    var t = ST.thread; if (!t) return [];
    return (t.msgs || []).filter(function(m){ return m.pin && !m.gone; });
  }
  var pinIdx = 0;
  function paintPin(){
    var chat = document.getElementById("chat");
    var bar = document.getElementById("pinBar");
    if (!chat || !ST.thread) return;
    var list = pinned();
    if (!list.length){
      if (bar && bar.parentNode) bar.parentNode.removeChild(bar);
      return;
    }
    if (!bar){
      bar = document.createElement("div");
      bar.id = "pinBar";
      bar.style.cssText = "display:flex;align-items:center;gap:8px;padding:7px 12px;background:#fff;border-bottom:1px solid rgba(11,20,26,.08);font-size:13px;cursor:pointer";
      var wall = document.getElementById("chMsgs");
      if (wall && wall.parentNode) wall.parentNode.insertBefore(bar, wall);
    }
    if (pinIdx >= list.length) pinIdx = 0;
    var m = list[pinIdx];
    var who = m.from === me() ? "أنت" : (ST.thread.name || "رسالة");
    bar.innerHTML = '<span style="color:#00a884;font-weight:700">📌</span>' +
      '<div style="flex:1;min-width:0"><div style="font-size:12px;color:#00a884;font-weight:600">رسالة مثبتة' + (list.length > 1 ? " (" + (pinIdx + 1) + "/" + list.length + ")" : "") + '</div>' +
      '<div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#111b21">' + esc((m.text || "مرفق").slice(0, 60)) + '</div></div>' +
      '<button id="pinUn" style="border:0;background:transparent;color:#667781;font-size:12px">إلغاء</button>';
    bar.onclick = function(ev){
      if (ev.target && ev.target.id === "pinUn"){
        ev.stopPropagation();
        W.jdel(BASE + "/dm/" + W.pairOf(me(), ST.thread.other) + "/" + m.id + "/pin.json").catch(function(){});
        delete m.pin;
        paintPin();
        W.toast("اتلغى التثبيت");
        return;
      }
      if (list.length > 1) pinIdx = (pinIdx + 1) % list.length;
      jumpTo(m.id);
      paintPin();
    };
  }
  function jumpTo(id){
    var box = document.getElementById("chMsgs"); if (!box) return;
    var el = box.querySelector('.msg[data-msg="' + id + '"]');
    if (!el) return;
    el.scrollIntoView({block:"center", behavior:"smooth"});
    el.style.outline = "2px solid #1DAA61";
    el.style.outlineOffset = "-2px";
    setTimeout(function(){ el.style.outline = ""; }, 1400);
  }
  var box = document.getElementById("chMsgs");
  if (box) new MutationObserver(function(){ setTimeout(paintPin, 80); }).observe(box, {childList:true, subtree:true});
  setInterval(function(){ if (ST.screen === "chat") paintPin(); }, 3500);

  /* ---------- tap a quoted reply to jump to the original ---------- */
  if (box) box.addEventListener("click", function(ev){
    var q = ev.target.closest ? ev.target.closest(".qrep") : null;
    if (!q) return;
    var bubble = q.closest(".msg"); if (!bubble) return;
    var rid = bubble.getAttribute("data-reply");
    var mid = bubble.getAttribute("data-msg");
    var target = null;
    var t = ST.thread; if (!t) return;
    var txt = (q.querySelector("span") && q.querySelector("span").textContent || "").trim();
    (t.msgs || []).forEach(function(m){
      if (target) return;
      if (rid && m.id === rid) target = m;
      else if (txt && (m.text || "").trim() === txt) target = m;
    });
    if (!target && mid && rid && ST.replies && ST.replies[rid]) target = null;
    if (target && target.id) jumpTo(target.id);
    else W.toast("مش لاقي الرسالة الأصلية");
  }, true);

  /* ---------- share a contact ---------- */
  P.shareContact = function(u){
    var txt = "جهة اتصال على Wasi: " + (W.displayName(u) || u) + " — @" + u + "\n" + location.origin + location.pathname;
    if (navigator.share){
      navigator.share({title:"Wasi", text:txt}).catch(function(){ copy(txt); });
    } else copy(txt);
  };
  function copy(txt){
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(function(){ W.toast("اتنقلت ✅"); });
      else { var ta = document.createElement("textarea"); ta.value = txt; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); document.body.removeChild(ta); W.toast("اتنقلت ✅"); }
    } catch(e){ W.toast("مقدرتش أنسخ"); }
  }
  setInterval(function(){
    var sheet = document.getElementById("msgSheetBody");
    if (!sheet || !ST.ctUser) return;
    if (sheet.querySelector('[data-sharect]')) return;
    if (!document.getElementById("msgSheet") || document.getElementById("msgSheet").classList.contains("hide")) return;
    var b = document.createElement("button");
    b.className = "sbtn"; b.setAttribute("data-sharect", "1"); b.textContent = "مشاركة جهة الاتصال";
    sheet.appendChild(b);
    b.onclick = function(){ W.closeSheets(); P.shareContact(ST.ctUser); };
  }, 1200);

  /* ---------- invite link ---------- */
  P.openInvite = function(){
    var link = location.origin + location.pathname;
    var txt = "انضم ليّ على Wasi: " + link;
    var host = document.getElementById("pOverlay");
    if (P.overlay){
      P.overlay("دعوة صاحب", '<div class="wgroup" style="margin-top:0">' +
        '<div style="padding:16px;font-size:14px;line-height:1.9">ابعت اللينك ده لأي حد. لما يدخل ويعمل حساب باسم مستخدم، تقدر تكلمه على طول.</div>' +
        '<div style="margin:0 16px 12px;padding:12px;border-radius:10px;background:var(--panel2);font-size:12px;direction:ltr;text-align:left;word-break:break-all">' + esc(link) + '</div>' +
        '<div class="wrow" id="invCopy" style="cursor:pointer"><div class="txt"><div class="t">نسخ اللينك</div></div></div>' +
        '<div class="wrow" id="invShare" style="cursor:pointer"><div class="txt"><div class="t">مشاركة</div></div></div>' +
        '</div>');
      var c = document.getElementById("invCopy");
      if (c) c.onclick = function(){ copy(txt); };
      var s = document.getElementById("invShare");
      if (s) s.onclick = function(){
        if (navigator.share) navigator.share({title:"Wasi", text:txt}).catch(function(){ copy(txt); });
        else copy(txt);
      };
    }
  };
  setInterval(function(){
    var host = document.querySelector("#settings .pagebg");
    if (!host || document.getElementById("setInvite")) return;
    var grp = document.createElement("div");
    grp.className = "wgroup";
    grp.innerHTML = '<div class="wrow" id="setInvite"><div class="txt"><div class="t">دعوة صاحب</div><div class="s">ابعت لينك Wasi لحد تعرفه</div></div></div>';
    var logout = document.getElementById("doLogout");
    if (logout && logout.parentNode) logout.parentNode.parentNode.insertBefore(grp, logout.parentNode);
    else host.appendChild(grp);
    document.getElementById("setInvite").onclick = function(){ P.openInvite(); };
  }, 1800);

  P.paintPin = paintPin;
  P.jumpTo = jumpTo;
})();
