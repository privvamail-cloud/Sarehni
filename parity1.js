/* parity1.js — chat list parity: archive, mute, pin, unread, delete chat, row menu */
(function(){
  var W = window.__W; if (!W) return;
  var ST = W.ST, BASE = W.BASE, P = window.__P = window.__P || {};
  var me = function(){ return ST.user; };
  P.prefs = {}; P.unread = {}; P.arch = false; P.loadedFor = null;

  function prefPath(){ return BASE + "/users/" + me() + "/chats.json"; }
  P.savePref = function(other, patch){
    var cur = P.prefs[other] || {};
    for (var k in patch){ if (patch[k] === null) delete cur[k]; else cur[k] = patch[k]; }
    if (!Object.keys(cur).length) cur = null;
    P.prefs[other] = cur;
    var obj = {}; Object.keys(P.prefs).forEach(function(o){ if (P.prefs[o]) obj[o] = P.prefs[o]; });
    W.jput(prefPath(), Object.keys(obj).length ? obj : null).catch(function(){});
  };
  P.loadPrefs = function(){
    if (!me()) return;
    if (P.loadedFor === me()) return;
    P.loadedFor = me();
    W.jget(BASE + "/users/" + me() + "/chats.json").catch(function(){ return null; }).then(function(v){
      P.prefs = v || {};
      P.refresh();
    });
    W.jget(BASE + "/unread/" + me() + ".json").catch(function(){ return null; }).then(function(v){
      P.unread = v || {};
      P.refresh();
    });
  };
  setInterval(P.loadPrefs, 6000);

  function otherOf(row){
    var key = row.getAttribute("data-thread") || "";
    if (key.indexOf("d:") === 0) return key.slice(2);
    return null;
  }

  /* ---- paint the list: archive filter, mute, pin order, persisted unread ---- */
  var painting = false;
  P.refresh = function(){
    var box = document.getElementById("ibList"); if (!box || painting) return;
    painting = true;
    lastPaint = Date.now();
    try {
      var rows = [].slice.call(box.querySelectorAll(".crow[data-thread]"));
      var pinnedRows = [], rest = [];
      rows.forEach(function(row){
        var o = otherOf(row); if (!o){ rest.push(row); return; }
        var pr = P.prefs[o] || {};
        var side = row.querySelector(".side");
        if (side && !side.querySelector(".muico")){
          var sp = document.createElement("span");
          sp.className = "muico";
          sp.style.cssText = "font-size:12px;color:var(--dim);margin-inline-start:4px";
          sp.textContent = "";
          side.insertBefore(sp, side.firstChild);
        }
        var ic = side && side.querySelector(".muico");
        if (ic) ic.textContent = pr.m ? "🔕" : "";
        if (pr.a && !P.arch){ row.style.display = "none"; }
        else row.style.display = "";
        if (P.arch && !pr.a){ row.style.display = "none"; }
        var bdg = side && side.querySelector(".bdg");
        if (!bdg && P.unread[o] && !pr.a){
          var b = document.createElement("span"); b.className = "bdg"; b.textContent = "1";
          if (side) side.appendChild(b);
        } else if (bdg && !row.classList.contains("unread") && !P.unread[o] && bdg.getAttribute("data-auto") === "1"){
          bdg.parentNode.removeChild(bdg);
        }
        if (pr.p) pinnedRows.push(row); else rest.push(row);
      });
      var list = [].slice.call(box.querySelectorAll(".crow[data-thread]"));
      if (list.length){
        var want = pinnedRows.concat(rest).map(function(r){ return r.getAttribute("data-thread"); }).join("|");
        var have = list.map(function(r){ return r.getAttribute("data-thread"); }).join("|");
        if (want !== have) pinnedRows.concat(rest).forEach(function(r){ box.appendChild(r); });
      }
      if (P.arch){
        var any = pinnedRows.concat(rest).some(function(r){ return r.style.display !== "none"; });
        if (!any && !box.querySelector(".parchempty")){
          var d = document.createElement("div"); d.className = "empty parchempty";
          d.innerHTML = "مفيش محادثات مؤرشفة.<br>اضغط مطوّل على أي محادثة واختار «أرشفة».";
          box.appendChild(d);
        }
      }
    } catch(e){}
    painting = false;
  };
  var lastPaint = 0;
  var mo = new MutationObserver(function(){
    if (painting) return;
    if (Date.now() - lastPaint < 250) return;   /* our own repaint must not trigger another */
    setTimeout(P.refresh, 40);
  });
  var ib = document.getElementById("ibList");
  if (ib) mo.observe(ib, {childList:true});

  /* ---- archive chip ---- */
  function addChip(){
    var row = document.getElementById("chipsRow"); if (!row || document.getElementById("chipArch")) return;
    var b = document.createElement("button");
    b.className = "chip2"; b.id = "chipArch"; b.setAttribute("data-chip", "arch");
    b.textContent = "المؤرشفة";
    b.addEventListener("click", function(ev){
      ev.preventDefault(); ev.stopPropagation();
      P.arch = !P.arch;
      b.classList.toggle("on", P.arch);
      [].slice.call(document.querySelectorAll("#chipsRow .chip2")).forEach(function(c){
        if (c !== b) c.classList.remove("on");
      });
      if (!P.arch){ var all = document.querySelector('#chipsRow [data-chip="all"]'); if (all) all.classList.add("on"); }
      P.refresh();
    });
    row.appendChild(b);
  }
  setInterval(function(){ addChip(); if (me()) P.loadPrefs(); }, 1500);

  /* ---- long press on a chat row -> parity row menu ---- */
  var lp = null, fired = false;
  function rowFrom(ev){
    var t = ev.target;
    if (!t || !t.closest) return null;
    if (t.closest("#rowOfficial")) return null;
    return t.closest(".crow[data-thread]");
  }
  function start(ev){
    var row = rowFrom(ev); if (!row) return;
    var o = otherOf(row); if (!o) return;
    fired = false;
    lp = setTimeout(function(){
      fired = true;
      if (navigator.vibrate) try { navigator.vibrate(12); } catch(e){}
      P.openRowMenu(o, row);
    }, 430);
  }
  function stop(){ if (lp){ clearTimeout(lp); lp = null; } }
  if (ib){
    ib.addEventListener("touchstart", function(ev){ start(ev); }, true);
    ["touchend","touchmove","touchcancel"].forEach(function(e){ ib.addEventListener(e, stop, true); });
    ib.addEventListener("mousedown", start, true);
    ["mouseup","mouseleave"].forEach(function(e){ ib.addEventListener(e, stop, true); });
    ib.addEventListener("contextmenu", function(ev){
      var row = rowFrom(ev); if (!row) return;
      var o = otherOf(row); if (!o) return;
      ev.preventDefault(); ev.stopPropagation();
      P.openRowMenu(o, row);
    }, true);
    ib.addEventListener("click", function(ev){
      if (fired){ fired = false; ev.preventDefault(); ev.stopPropagation(); }
    }, true);
  }

  /* ---- the sheet ---- */
  P.openRowMenu = function(o, row){
    var name = W.displayName(o) || o;
    var pr = P.prefs[o] || {};
    var favs = ST.favs || {};
    var h = "";
    h += '<button class="sbtn" data-pinfo="1">معلومات جهة الاتصال</button>';
    h += '<button class="sbtn" data-punread="1">تمييز كغير مقروءة</button>';
    h += '<button class="sbtn" data-ppin="1">' + (pr.p ? "إلغاء التثبيت" : "تثبيت في الأعلى") + '</button>';
    h += '<button class="sbtn" data-pmute="1">' + (pr.m ? "إلغاء كتم الإشعارات" : "كتم الإشعارات") + '</button>';
    h += '<button class="sbtn" data-parch="1">' + (pr.a ? "إلغاء الأرشفة" : "أرشفة") + '</button>';
    h += '<button class="sbtn" data-pfav="1">' + (favs[o] ? "إزالة من المفضلة" : "إضافة إلى المفضلة") + '</button>';
    h += '<button class="sbtn danger" data-pclear="1">مسح محتوى الدردشة</button>';
    h += '<button class="sbtn danger" data-pdel="1">حذف الدردشة</button>';
    document.getElementById("msgSheetT").textContent = name;
    document.getElementById("msgSheetBody").innerHTML = h;
    W.openSheet("msgSheet");
    P.menuOther = o;
  };
  var body = document.getElementById("msgSheetBody");
  if (body) body.addEventListener("click", function(ev){
    var b = ev.target.closest ? ev.target.closest("[data-pinfo],[data-punread],[data-ppin],[data-pmute],[data-parch],[data-pfav],[data-pclear],[data-pdel]") : null;
    if (!b) return;
    var o = P.menuOther; if (!o) return;
    if (b.getAttribute("data-pinfo")){ W.closeSheets(); W.openContact(o); return; }
    if (b.getAttribute("data-punread")){
      W.closeSheets();
      P.unread[o] = 1;
      W.jput(BASE + "/unread/" + me() + "/" + o + ".json", 1).catch(function(){});
      W.renderList(); setTimeout(P.refresh, 60);
      W.toast("اتعلمت كغير مقروءة");
      return;
    }
    if (b.getAttribute("data-ppin")){
      W.closeSheets();
      var pr = P.prefs[o] || {};
      P.savePref(o, {p: pr.p ? null : 1});
      W.renderList(); setTimeout(P.refresh, 60);
      W.toast(pr.p ? "اتلغى التثبيت" : "اتثبتت في الأول 📌");
      return;
    }
    if (b.getAttribute("data-pmute")){
      W.closeSheets();
      var pr2 = P.prefs[o] || {};
      P.savePref(o, {m: pr2.m ? null : 1});
      setTimeout(P.refresh, 60);
      W.toast(pr2.m ? "الإشعارات رجعت" : "اتكتمت الإشعارات 🔕");
      return;
    }
    if (b.getAttribute("data-parch")){
      W.closeSheets();
      var pr3 = P.prefs[o] || {};
      P.savePref(o, {a: pr3.a ? null : 1});
      setTimeout(P.refresh, 60);
      W.toast(pr3.a ? "رجعت للقائمة" : "اتأرشفت");
      return;
    }
    if (b.getAttribute("data-pfav")){
      W.closeSheets();
      var on = !(ST.favs && ST.favs[o]);
      ST.favs = ST.favs || {};
      if (on) ST.favs[o] = 1; else delete ST.favs[o];
      /* the thread objects cache this flag, so the «المفضلة» chip would stay empty until a reload */
      (ST.threads || []).forEach(function(t){ if (t && t.key === "d:" + o) t.fav = !!on; });
      W.jput(BASE + "/fav/" + me() + "/" + o + ".json", on ? 1 : null).catch(function(){});
      W.renderList(); setTimeout(P.refresh, 60);
      W.toast(on ? "اتضافت للمفضلة ⭐" : "اتشالت من المفضلة");
      return;
    }
    if (b.getAttribute("data-pclear")){
      W.closeSheets();
      W.askConfirm("تمسح محتوى الدردشة من عندك؟", function(){ W.clearChat(o); }, true);
      return;
    }
    if (b.getAttribute("data-pdel")){
      W.closeSheets();
      W.askConfirm("تحذف الدردشة من قائمتك؟ الرسايل مش هتتمسح عند الطرف التاني.", function(){ P.deleteChat(o); }, true);
    }
  });

  /* ---------- deleting a chat ----------
     one implementation, used by both menus. A deleted chat stays hidden until a
     message newer than the delete arrives — otherwise the refresh put the row
     straight back and the button looked like it did nothing. */
  function hideDeletedChats(){
    var box = document.getElementById("ibList"); if (!box) return;
    [].slice.call(box.querySelectorAll(".crow[data-thread]")).forEach(function(row){
      var o = otherOf(row); if (!o) return;
      var pr = P.prefs[o] || {};
      if (!pr.del){ if (row.style.display === "none") row.style.display = ""; return; }
      var t = null;
      (ST.threads || []).forEach(function(x){ if (x && x.key === "d:" + o) t = x; });
      var newest = (t && t.lastTs) || 0;
      row.style.display = (newest > pr.del) ? "" : "none";
    });
  }
  P.hideDeletedChats = hideDeletedChats;
  P.deleteChat = function(o){
    if (!o || !me()) return;
    var now = Date.now();
    W.jput(BASE + "/dmCleared/" + W.pairOf(me(), o) + "/" + me() + ".json", now).catch(function(){});
    ST.cleared = ST.cleared || {}; ST.cleared[W.pairOf(me(), o)] = now;
    P.savePref(o, {del: now});
    ST.threads = (ST.threads || []).filter(function(t){ return t.key !== "d:" + o; });
    if (ST.thread && ST.thread.other === o) ST.thread = null;
    W.show("inbox"); W.renderList(); W.loadInbox();
    hideDeletedChats(); setTimeout(hideDeletedChats, 250); setTimeout(hideDeletedChats, 900);
    W.toast("اتحذفت من قائمتك");
  };

  var origRefresh = P.refresh;
  P.refresh = function(){
    var r = origRefresh();
    setTimeout(hideDeletedChats, 120);
    setTimeout(hideDeletedChats, 600);
    return r;
  };

  /* muted chats never buzz: suppress the title flash the app does */
  P.isMuted = function(o){ return !!(P.prefs[o] && P.prefs[o].m); };
})();
