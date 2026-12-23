/* parity3.js — privacy, lists (contacts/favourites/blocked), notifications, storage, global search */
(function(){
  var W = window.__W; if (!W) return;
  var ST = W.ST, BASE = W.BASE, P = window.__P = window.__P || {};
  var me = function(){ return ST.user; };
  function esc(s){ return W.esc(s); }

  /* ---------- a light full-screen overlay that fits the app ---------- */
  var host = null;
  function overlay(title, html){
    if (!host){
      host = document.createElement("section");
      host.id = "pOverlay";
      host.style.cssText = "position:fixed;inset:0;z-index:60;background:var(--bg);display:flex;flex-direction:column;max-width:520px;margin:0 auto";
      document.body.appendChild(host);
    }
    host.style.display = "flex";
    host.innerHTML = '<div class="hdr plain"><button class="hbtn" id="poBack" aria-label="رجوع">' +
      '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 5l7 7-7 7" stroke-linecap="round" stroke-linejoin="round"/></svg></button>' +
      '<h1>' + esc(title) + '</h1></div><div class="pagebg" style="flex:1;overflow-y:auto">' + html + '</div>';
    document.getElementById("poBack").onclick = function(){ closeOverlay(); };
    return host;
  }
  function closeOverlay(){ if (host) host.style.display = "none"; }

  function row(t, s, attrs){
    return '<div class="wrow" ' + (attrs || "") + '><div class="txt"><div class="t">' + esc(t) + '</div>' +
      (s ? '<div class="s">' + esc(s) + '</div>' : '') + '</div></div>';
  }
  function toggleRow(id, t, s, on){
    return '<div class="wrow"><div class="txt"><div class="t">' + esc(t) + '</div>' + (s ? '<div class="s">' + esc(s) + '</div>' : '') +
      '</div><label style="margin-inline-start:auto"><input type="checkbox" id="' + id + '" ' + (on ? "checked" : "") +
      ' style="width:20px;height:20px;accent-color:#1DAA61" /></label></div>';
  }

  /* ---------- read / write my own user record fields ---------- */
  function loadMe(){
    if (!me()) return Promise.resolve({});
    return W.jget(BASE + "/users/" + me() + ".json").catch(function(){ return {}; }).then(function(u){ ST.me = u || {}; return ST.me; });
  }
  function saveField(key, val){
    return W.jput(BASE + "/users/" + me() + "/" + key + ".json", val).catch(function(){ W.toast("مقدرتش أحفظ"); });
  }

  /* ---------- privacy ---------- */
  P.openPrivacy = function(){
    loadMe().then(function(u){
      var pr = u.privacy || {};
      var on = function(k, d){ return pr[k] === undefined ? d : !!pr[k]; };
      /* the two switches that used to live only on the old privacy screen are here now,
         so there is one privacy screen and nothing is lost */
      var meRec = (ST.me || {});
      var h = '<div class="wgroup" style="margin-top:0">' +
        toggleRow("pvOnline", "اظهر \"متصل الآن\"", "الناس تشوف انت متصل ولا لأ", meRec.showOnline !== false) +
        toggleRow("pvVisits", "اظهر عدد الزوار", "عدد الناس اللي فتحوا بروفايلك", meRec.showVisits !== false) +
        '</div><div class="wgroup">' +
        toggleRow("pvSeen", "آخر ظهور", "مين يقدر يشوف آخر ظهور ليك", on("lastSeen", true)) +
        toggleRow("pvPhoto", "صورة البروفايل", "مين يقدر يشوف صورتك", on("photo", true)) +
        toggleRow("pvAbout", "نبذة عنك", "مين يقدر يشوف النبذة", on("about", true)) +
        toggleRow("pvRead", "علامات القراءة", "لما تقفلها مش هتشوف ✓✓ أزرق", on("receipts", true)) +
        toggleRow("pvGroups", "إضافتي للمجموعات", "مين يقدر يضيفك لمجموعة", on("groups", true)) +
        '</div>' +
        '<div style="padding:10px 16px;font-size:12.5px;color:var(--dim);line-height:1.7">الإعدادات دي بتتحفظ في حسابك وبتحكم اللي بيتعرض للتانين في شاشة جهة الاتصال.</div>';
      overlay("الخصوصية", h);
      [["pvOnline","showOnline"],["pvVisits","showVisits"]].forEach(function(pair){
        var el = document.getElementById(pair[0]);
        if (!el) return;
        el.onchange = function(){
          var v = this.checked;
          ST.me = ST.me || {};
          ST.me[pair[1]] = v;
          if (ST.users && ST.users[me()]) ST.users[me()][pair[1]] = v;
          saveField(pair[1], v).then(function(){ W.toast("اتحفظ"); });
        };
      });
      [["pvSeen","lastSeen"],["pvPhoto","photo"],["pvAbout","about"],["pvRead","receipts"],["pvGroups","groups"]].forEach(function(pair){
        var el = document.getElementById(pair[0]);
        if (!el) return;
        el.onchange = function(){
          pr[pair[1]] = this.checked;
          /* keep the in-memory profile in step: the rest of the app reads privacy from
             there, so a stale copy means the choice only takes effect after a reload */
          if (ST.users && ST.users[me()]) ST.users[me()].privacy = pr;
          saveField("privacy", pr).then(function(){ W.toast("اتحفظ"); });
        };
      });
    });
  };

  /* ---------- lists: contacts, favourites, blocked ---------- */
  P.openLists = function(){
    var h = '<div class="wgroup" style="margin-top:0">' +
      row("جهات الاتصال", String(Object.keys(ST.contacts || {}).length) + " جهة اتصال", 'id="plContacts" style="cursor:pointer"') +
      row("المفضلة", String(Object.keys(ST.favs || {}).length) + " محادثة", 'id="plFavs" style="cursor:pointer"') +
      row("المحظورين", String(Object.keys(ST.blocks || {}).length) + " حساب", 'id="plBlocked" style="cursor:pointer"') +
      '</div>';
    overlay("القوائم", h);
    document.getElementById("plContacts").onclick = function(){ P.openContactsList("all"); };
    document.getElementById("plFavs").onclick = function(){ P.openContactsList("fav"); };
    document.getElementById("plBlocked").onclick = function(){ P.openContactsList("blocked"); };
  };
  P.openContactsList = function(tab){
    var title = tab === "fav" ? "المفضلة" : (tab === "blocked" ? "المحظورين" : "جهات الاتصال");
    var items = [];
    if (tab === "all"){
      Object.keys(ST.contacts || {}).forEach(function(u){ items.push({u:u, n:(ST.contacts[u] && ST.contacts[u].name) || W.displayName(u)}); });
    } else if (tab === "fav"){
      Object.keys(ST.favs || {}).forEach(function(u){ items.push({u:u, n:W.displayName(u)}); });
    } else {
      Object.keys(ST.blocks || {}).forEach(function(u){ items.push({u:u, n:W.displayName(u)}); });
    }
    var h = '<div class="wgroup" style="margin-top:0">' + (items.length ? items.map(function(x){
      return '<div class="wrow" data-cl="' + esc(x.u) + '" style="cursor:pointer"><div class="txt"><div class="t">' + esc(x.n || x.u) + '</div>' +
        '<div class="s" style="direction:ltr;text-align:right">@' + esc(x.u) + '</div></div>' +
        (tab === "blocked" ? '<button class="sbtn" data-unblock="' + esc(x.u) + '" style="width:auto;padding:6px 12px;font-size:12px;margin-inline-start:auto">إلغاء الحظر</button>' : '') +
        '</div>';
    }).join("") : '<div style="padding:18px;color:var(--dim);text-align:center;font-size:14px">' +
      (tab === "blocked" ? "مفيش حسابات محظورة." : (tab === "fav" ? "مفيش محادثات في المفضلة. اضغط مطوّل على محادثة واختار «إضافة إلى المفضلة»." : "مفيش جهات اتصال. ضيف من شاشة جهة اتصال جديدة.")) + '</div>') + '</div>';
    overlay(title, h);
    [].slice.call(host.querySelectorAll("[data-cl]")).forEach(function(r){
      r.onclick = function(ev){
        if (ev.target.closest && ev.target.closest("[data-unblock]")) return;
        closeOverlay();
        W.openContact(r.getAttribute("data-cl"));
      };
    });
    [].slice.call(host.querySelectorAll("[data-unblock]")).forEach(function(b){
      b.onclick = function(ev){
        ev.stopPropagation();
        var u = b.getAttribute("data-unblock");
        W.jdel(BASE + "/blocks/" + me() + "/" + u + ".json").then(function(){
          if (ST.blocks) delete ST.blocks[u];
          W.toast("اتلغى الحظر");
          P.openContactsList("blocked");
        }).catch(function(){ W.toast("مقدرتش ألغي الحظر"); });
      };
    });
  };

  /* ---------- notifications ---------- */
  P.openNotifs = function(){
    loadMe().then(function(u){
      var n = u.notif || {};
      var on = function(k, d){ return n[k] === undefined ? d : !!n[k]; };
      var h = '<div class="wgroup" style="margin-top:0">' +
        toggleRow("ntMsg", "نغمات الرسايل", "صوت لما توصلك رسالة", on("msg", true)) +
        toggleRow("ntGrp", "نغمات المجموعات", "صوت لمجموعات", on("grp", true)) +
        toggleRow("ntCall", "رنين المكالمات", "صوت للمكالمات الجاية", on("call", true)) +
        toggleRow("ntPrev", "معاينة الرسالة", "تظهر نص الرسالة في الإشعار", on("preview", true)) +
        '</div>';
      overlay("الإشعارات", h);
      [["ntMsg","msg"],["ntGrp","grp"],["ntCall","call"],["ntPrev","preview"]].forEach(function(pair){
        var el = document.getElementById(pair[0]);
        if (!el) return;
        el.onchange = function(){
          n[pair[1]] = this.checked;
          if (ST.users && ST.users[me()]) ST.users[me()].notif = n;
          saveField("notif", n).then(function(){ W.toast("اتحفظ"); });
        };
      });
    });
  };

  /* ---------- storage ---------- */
  P.openStorage = function(){
    var bytes = 0;
    try { for (var i = 0; i < localStorage.length; i++){ var k = localStorage.key(i); bytes += (k.length + (localStorage.getItem(k) || "").length); } } catch(e){}
    var msgs = 0;
    (ST.threads || []).forEach(function(t){ msgs += (t.msgs || []).length; });
    var h = '<div class="wgroup" style="margin-top:0">' +
      row("المحادثات", String((ST.threads || []).length) + " محادثة") +
      row("الرسايل", String(msgs) + " رسالة") +
      row("بيانات التطبيق", (Math.round(bytes / 1024 * 10) / 10) + " كيلوبايت") +
      '</div><div class="wgroup">' + row("مسح الكاش", "بيمسح الملفات المؤقتة بس — الرسايل مش هتتمسح", 'id="pClearCache" style="cursor:pointer"') + '</div>';
    overlay("التخزين والبيانات", h);
    document.getElementById("pClearCache").onclick = function(){
      /* this used to re-write the theme value and call it a day, so the numbers never
         moved. It now drops the real cache keys and keeps the session, the theme and
         the read marks. */
      var gone = 0;
      try {
        /* only the throwaway keys: cached sizes, per-chat read marks, device snapshots.
           The session, the theme, the seen list and the two-step device marks stay. */
        var drop = /^(wasi_size_|wasi_device_|wasi_.+_lr_)/;
        var kill = [];
        for (var i = 0; i < localStorage.length; i++){
          var k = localStorage.key(i);
          if (!k || !drop.test(k)) continue;
          kill.push(k);
        }
        kill.forEach(function(k){ try { localStorage.removeItem(k); gone++; } catch(e){} });
      } catch(e){}
      W.toast(gone ? "اتمسح الكاش" : "مفيش كاش يتمسح");
      P.openStorage();
    };
  };

  /* ---------- wire the settings rows to real screens ---------- */
  var map = {
    setPrivacy: function(){ P.openPrivacy(); },
    setLists: function(){ P.openLists(); },
    setNotifs: function(){ P.openNotifs(); },
    setStorage: function(){ P.openStorage(); },
    setChats: function(){
      overlay("الدردشات", '<div class="wgroup" style="margin-top:0">' +
        row("نسخة احتياطية", "نزّل نسخة من محادثاتك كملف", 'id="pBackup" style="cursor:pointer"') +
        row("سجل الدردشة", "افتح المحادثات من القائمة الرئيسية", "") + '</div>');
      document.getElementById("pBackup").onclick = function(){
        var data = {user:me(), at:Date.now(), threads:(ST.threads || []).map(function(t){
          return {name:t.name || t.other || t.gid, msgs:(t.msgs || []).map(function(m){ return {from:m.from, text:m.text, ts:m.ts}; })};
        })};
        var blob = new Blob([JSON.stringify(data, null, 1)], {type:"application/json"});
        var a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "wasi-backup-" + me() + ".json";
        a.click();
        W.toast("اتنزلت النسخة");
      };
    }
  };
  /* the You tab pointed at an older privacy screen with two switches and two dead rows;
     it now opens the same privacy screen the settings row opens */
  (function(){
    var yp = document.getElementById("youPrivacy");
    if (!yp) return;
    var c = yp.cloneNode(true);
    yp.parentNode.replaceChild(c, yp);
    c.onclick = function(ev){ ev.stopPropagation(); P.openPrivacy(); };
    var yl = document.getElementById("youLists");
    if (yl){
      var c2 = yl.cloneNode(true);
      yl.parentNode.replaceChild(c2, yl);
      c2.onclick = function(ev){ ev.stopPropagation(); P.openLists(); };
    }
  })();
  Object.keys(map).forEach(function(id){
    var el = document.getElementById(id);
    if (!el) return;
    var clone = el.cloneNode(true);
    el.parentNode.replaceChild(clone, el);
    clone.onclick = function(ev){ ev.stopPropagation(); map[id](); };
  });

  /* ---------- global search: chats + people + messages ---------- */
  function searchAll(q){
    q = W.norm(q || "");
    if (q.length < 2) return {threads:[], people:[], msgs:[]};
    var threads = (ST.threads || []).filter(function(t){
      return W.norm(t.name || "") .indexOf(q) >= 0 || (t.msgs || []).some(function(m){ return W.norm(m.text || "").indexOf(q) >= 0; });
    }).slice(0, 8);
    var people = [];
    Object.keys(ST.users || {}).forEach(function(u){
      if (u === me()) return;
      var nm = W.norm((ST.users[u] && ST.users[u].name) || "");
      if (u.indexOf(q) === 0 || nm.indexOf(q) >= 0) people.push(u);
    });
    people = people.slice(0, 8);
    var msgs = [];
    (ST.threads || []).forEach(function(t){
      (t.msgs || []).forEach(function(m){
        if (msgs.length > 20) return;
        if (W.norm(m.text || "").indexOf(q) >= 0) msgs.push({t:t, m:m});
      });
    });
    return {threads:threads, people:people, msgs:msgs.slice(0, 12)};
  }
  var ib = document.getElementById("ibList");
  var searchSig = "";
  if (ib) new MutationObserver(function(){
    var inp = document.getElementById("qSearch");
    var q = inp ? inp.value : "";
    if (W.norm(q).length < 2){ searchSig = ""; return; }
    var r = searchAll(q);
    if (!r.msgs.length) return;
    /* appending the results mutates this same list, so without this guard the observer
       keeps retriggering itself and the page locks up the moment a search matches a message */
    var sig = W.norm(q) + "|" + r.msgs.map(function(x){ return (x.m && (x.m.id || x.m.ts)) || ""; }).join(",");
    /* the list re-renders wipe our section, so repaint when it is gone even for the same query */
    if (sig === searchSig && ib.querySelector(".psearchres")) return;
    searchSig = sig;
    var box = ib;
    var sec = box.querySelector(".psearchres");
    if (sec) sec.parentNode.removeChild(sec);
    sec = document.createElement("div");
    sec.className = "psearchres";
    sec.innerHTML = '<div class="sect" style="padding-top:10px">رسايل فيها «' + esc(q) + '»</div>' +
      r.msgs.map(function(x, i){
        var who = x.m.from === me() ? "أنت" : (x.t.name || W.displayName(x.t.other || "") || "رسالة");
        return '<div class="crow" data-jump="' + i + '" style="cursor:pointer"><div class="av" style="background:#e7f8ee;color:#0b7a43;display:flex;align-items:center;justify-content:center">💬</div>' +
          '<div class="mid"><div class="nm">' + esc(who) + '</div><div class="pv">' + esc((x.m.text || "").slice(0, 70)) + '</div></div>' +
          '<div class="side"><div class="tm">' + esc(W.listTime(x.m.ts)) + '</div></div></div>';
      }).join("");
    box.appendChild(sec);
    [].slice.call(sec.querySelectorAll("[data-jump]")).forEach(function(row){
      row.onclick = function(){
        var x = r.msgs[parseInt(row.getAttribute("data-jump"), 10)];
        if (!x) return;
        if (inp) inp.value = "";
        W.openChat(x.t.key);
      };
    });
  }).observe(ib, {childList:true});

  P.openPrivacy = P.openPrivacy;
  P.overlay = overlay;
  P.closeOverlay = closeOverlay;
})();
