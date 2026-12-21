/* parity7.js — media in chats: image attach, upload to /media, inline render, full-screen viewer */
(function(){
  var W = window.__W; if (!W) return;
  var ST = W.ST, BASE = W.BASE, P = window.__P = window.__P || {};
  var me = function(){ return ST.user; };
  function pair(){ return ST.thread && ST.thread.dm ? W.pairOf(me(), ST.thread.other) : null; }
  var cache = {};

  /* ---------- attach button in the composer ---------- */
  setInterval(function(){
    var row = document.querySelector("#chat .cmprow");
    if (!row || document.getElementById("chAttach")) return;
    var b = document.createElement("button");
    b.className = "cbtn"; b.id = "chAttach"; b.setAttribute("aria-label", "إرفاق صورة");
    b.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 5v14M5 12h14" stroke-linecap="round"/></svg>';
    var field = row.querySelector(".field");
    if (field) field.insertBefore(b, field.firstChild);
    b.onclick = pick;
  }, 1500);

  function pick(){
    if (!ST.thread || !ST.thread.dm){ W.toast("المرفقات في المحادثات الفردية بس دلوقتي"); return; }
    var inp = document.createElement("input");
    inp.type = "file"; inp.accept = "image/*";
    inp.onchange = function(){
      var f = inp.files && inp.files[0]; if (!f) return;
      var rd = new FileReader();
      rd.onload = function(){ shrink(rd.result, send); };
      rd.readAsDataURL(f);
    };
    inp.click();
  }

  function shrink(dataUrl, done){
    var img = new Image();
    img.onload = function(){
      var max = 1000;
      var s = Math.min(1, max / Math.max(img.width, img.height));
      var c = document.createElement("canvas");
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      var out = c.toDataURL("image/jpeg", 0.68);
      done(out);
    };
    img.onerror = function(){ done(dataUrl); };
    img.src = dataUrl;
  }

  function send(dataUrl){
    var t = ST.thread; if (!t || !t.dm) return;
    var mid = "m" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    var p = pair();
    W.toast("بنرفع الصورة…");
    W.jput(BASE + "/media/" + p + "/" + mid + ".json", {type:"img", data:dataUrl, ts:Date.now(), by:me()}).then(function(){
      return W.jpost(BASE + "/dm/" + p + ".json", {from:me(), ts:Date.now(), media:mid});
    }).then(function(){
      return W.jget(BASE + "/dm/" + p + ".json").catch(function(){ return null; });
    }).then(function(v){
      if (v){
        var arr = Object.keys(v).map(function(k){ var m = v[k] || {}; m.id = k; return m; });
        arr.sort(function(a,b){ return (a.ts||0)-(b.ts||0); });
        t.msgs = arr;
        if (ST.screen === "chat" && ST.thread === t) { try { W.loadInbox(true); } catch(e){} }
      }
      W.toast("اتبعتت ✅");
    }).catch(function(){
      W.toast("الرفع مش متاح لحد ما قواعد /media تتنشر");
    });
  }

  /* ---------- render media inside bubbles ---------- */
  function mediaUrl(p, id){ return BASE + "/media/" + p + "/" + id + ".json"; }
  function paint(){
    var box = document.getElementById("chMsgs"); if (!box || !ST.thread || !ST.thread.dm) return;
    var p = pair();
    [].slice.call(box.querySelectorAll(".msg")).forEach(function(el){
      var mid = el.getAttribute("data-msg"); if (!mid) return;
      var m = null;
      (ST.thread.msgs || []).forEach(function(x){ if (x.id === mid) m = x; });
      if (!m || !m.media) return;
      if (el.querySelector(".mmedia")) return;
      var key = p + "|" + m.media;
      var draw = function(src){
        var im = document.createElement("img");
        im.className = "mmedia";
        im.style.cssText = "display:block;max-width:230px;max-height:300px;border-radius:8px;margin:2px 0 4px;cursor:pointer";
        im.src = src;
        im.onclick = function(ev){ ev.stopPropagation(); view(src); };
        el.insertBefore(im, el.firstChild);
      };
      if (cache[key]) { draw(cache[key]); return; }
      W.jget(mediaUrl(p, m.media)).catch(function(){ return null; }).then(function(v){
        if (!v || !v.data) return;
        cache[key] = v.data;
        draw(v.data);
      });
    });
  }
  var box = document.getElementById("chMsgs");
  if (box) new MutationObserver(function(){ setTimeout(paint, 60); }).observe(box, {childList:true, subtree:true});
  setInterval(paint, 4000);

  function view(src){
    var d = document.createElement("div");
    d.style.cssText = "position:fixed;inset:0;z-index:90;background:#000;display:flex;align-items:center;justify-content:center";
    d.innerHTML = '<img src="' + src + '" style="max-width:100%;max-height:100%;object-fit:contain" />';
    d.onclick = function(){ d.parentNode.removeChild(d); };
    document.body.appendChild(d);
  }

  P.attachImage = pick;
})();
