/* parity10.js — failed-send retry pill, disappearing messages per chat, archived chats entry */
(function(){
  var W = window.__W; if (!W) return;
  var ST = W.ST, BASE = W.BASE, P = window.__P = window.__P || {};
  var me = function(){ return ST.user; };
  function pair(){ return ST.thread && ST.thread.dm ? W.pairOf(me(), ST.thread.other) : null; }

  /* ---------- wrap fetch: catch failed sends and offer a retry ---------- */
  var failed = [];
  var realFetch = window.fetch ? window.fetch.bind(window) : null;
  if (realFetch){
    window.fetch = function(input, init){
      var url = (typeof input === "string") ? input : (input && input.url) || "";
      var method = (init && init.method) || "GET";
      var body = (init && init.body) || null;
      var isSend = method === "POST" && /\/sarehni\/(dm|messages)\//.test(url);
      return realFetch(input, init).then(function(res){
        if (isSend && !res.ok && body){
          try { failed.push({url:url, body:body, at:Date.now()}); } catch(e){}
          paintRetry();
        }
        return res;
      }).catch(function(err){
        if (isSend && body){
          try { failed.push({url:url, body:body, at:Date.now()}); } catch(e){}
          paintRetry();
        }
        throw err;
      });
    };
  }

  function paintRetry(){
    var host = document.getElementById("retryPill");
    if (!failed.length){ if (host) host.parentNode.removeChild(host); return; }
    if (!host){
      host = document.createElement("div");
      host.id = "retryPill";
      host.style.cssText = "position:fixed;bottom:78px;left:50%;transform:translateX(-50%);z-index:70;background:#111b21;color:#fff;border-radius:22px;padding:9px 16px;font-size:13px;display:flex;gap:10px;align-items:center;box-shadow:0 4px 14px rgba(0,0,0,.28)";
      document.body.appendChild(host);
    }
    host.innerHTML = '<span>رسالة مبعتتش</span><button id="retryNow" style="border:0;background:#25d366;color:#06281a;border-radius:14px;padding:5px 12px;font:inherit;font-weight:600">إعادة المحاولة</button>' +
      '<button id="retryX" style="border:0;background:transparent;color:#8696a0;font:inherit">✕</button>';
    document.getElementById("retryNow").onclick = function(){
      var q = failed.slice();
      failed = [];
      paintRetry();
      W.toast("بنعيد الإرسال…");
      q.forEach(function(item){
        realFetch(item.url, {method:"POST", body:item.body}).catch(function(){});
      });
      setTimeout(function(){ try { W.loadInbox(true); } catch(e){} }, 1200);
    };
    document.getElementById("retryX").onclick = function(){ failed = []; paintRetry(); };
  }

  /* ---------- disappearing messages per chat ---------- */
  var TTL_OPTS = [
    {v:0, l:"مقفولة"},
    {v:86400000, l:"٢٤ ساعة"},
    {v:604800000, l:"٧ أيام"},
    {v:7776000000, l:"٩٠ يوم"}
  ];
  function ttlOf(o){ var pr = (P.prefs || {})[o] || {}; return pr.ttl || 0; }
  P.openDisappearing = function(){
    var t = ST.thread; if (!t || !t.dm) return;
    var o = t.other, cur = ttlOf(o);
    var h = '<div class="wgroup" style="margin-top:0">' + TTL_OPTS.map(function(x){
      return '<div class="wrow" data-ttl="' + x.v + '" style="cursor:pointer"><div class="txt"><div class="t">' + x.l + '</div></div>' +
        (cur === x.v ? '<span style="margin-inline-start:auto;color:#00a884;font-weight:700">✓</span>' : '') + '</div>';
    }).join("") + '</div>' +
      '<div style="padding:10px 16px;font-size:12.5px;color:var(--dim);line-height:1.7">الرسايل الأقدم من المدة دي بتتشال من العرض عندك. الرسالة نفسها بتفضل في القاعدة لحد ما تمسحها بنفسك — بنقولها صريحة بدل ما ندّعي حذف عند الطرف التاني.</div>';
    if (P.overlay) P.overlay("الرسايل المؤقتة", h);
    var host = document.getElementById("pOverlay"); if (!host) return;
    [].slice.call(host.querySelectorAll("[data-ttl]")).forEach(function(r){
      r.onclick = function(){
        var v = parseInt(r.getAttribute("data-ttl"), 10) || 0;
        P.savePref(o, {ttl: v || null});
        P.closeOverlay();
        W.toast(v ? "اتفعلت الرسايل المؤقتة" : "اتقفلت");
        if (ST.screen === "chat"){ try { W.renderList(); } catch(e){} }
        filterOld();
      };
    });
  };

  function filterOld(){
    var box = document.getElementById("chMsgs"); if (!box || !ST.thread || !ST.thread.dm) return;
    var ttl = ttlOf(ST.thread.other);
    if (!ttl) return;
    var cut = Date.now() - ttl;
    [].slice.call(box.querySelectorAll(".msg")).forEach(function(el){
      var mid = el.getAttribute("data-msg");
      var m = null;
      (ST.thread.msgs || []).forEach(function(x){ if (x.id === mid) m = x; });
      if (m && (m.ts || 0) < cut) el.style.display = "none";
    });
  }
  var box = document.getElementById("chMsgs");
  if (box) new MutationObserver(function(){ setTimeout(filterOld, 120); }).observe(box, {childList:true});

  /* menu entry */
  var body = document.getElementById("msgSheetBody");
  if (body) body.addEventListener("click", function(ev){
    var b = ev.target.closest ? ev.target.closest("[data-disap]") : null;
    if (!b) return;
    W.closeSheets();
    P.openDisappearing();
  }, true);
  var chMenu = document.getElementById("chMenu");
  if (chMenu) chMenu.addEventListener("click", function(){
    setTimeout(function(){
      var sheet = document.getElementById("msgSheetBody");
      if (!sheet || sheet.querySelector("[data-disap]")) return;
      var t = ST.thread; if (!t || !t.dm) return;
      var b = document.createElement("button");
      b.className = "sbtn"; b.setAttribute("data-disap", "1");
      b.textContent = "الرسايل المؤقتة" + (ttlOf(t.other) ? " ✓" : "");
      var first = sheet.firstChild;
      sheet.insertBefore(b, first);
    }, 60);
  }, true);

  /* ---------- archived chats entry inside the list header menu ---------- */
  setInterval(function(){
    var sheet = document.getElementById("menuSheet");
    if (!sheet || document.getElementById("mArch")) return;
    var b = document.createElement("button");
    b.className = "sbtn"; b.id = "mArch"; b.textContent = "المحادثات المؤرشفة";
    b.onclick = function(){
      W.closeSheets();
      var chip = document.getElementById("chipArch");
      if (chip){ chip.click(); }
    };
    var settings = document.getElementById("mSettings");
    if (settings && settings.parentNode) settings.parentNode.insertBefore(b, settings);
  }, 1800);
})();
