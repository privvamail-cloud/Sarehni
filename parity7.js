/* parity7.js — media in chats: image attach, upload to /media, inline render, full-screen viewer */
(function(){
  var W = window.__W; if (!W) return;
  var ST = W.ST, BASE = W.BASE, P = window.__P = window.__P || {};
  var me = function(){ return ST.user; };
  function pair(){ return ST.thread && ST.thread.dm ? W.pairOf(me(), ST.thread.other) : null; }
  var cache = {};
  /* user-to-user media is OFF by default (his 10:16 PM decision: admin only for now).
     The owner account gets it; everyone else stays text-only until he says otherwise. */
  P.MEDIA_ON = (typeof P.MEDIA_ON === "boolean") ? P.MEDIA_ON : false;
  function ownerCheck(){
    if (P.MEDIA_ON || !ST.uid) return;
    /* /adminUids/$uid is readable by that same account only, so this is a self-check, not a list */
    W.jget(BASE + "/adminUids/" + ST.uid + ".json").then(function(v){
      if (v === true){ P.MEDIA_ON = true; }
    }).catch(function(){});
  }
  setInterval(ownerCheck, 5000);
  ownerCheck();

  /* ---------- attach button in the composer ---------- */
  setInterval(function(){
    var row = document.querySelector("#chat .cmprow");
    if (!row || document.getElementById("chAttach")) return;
    if (!P.MEDIA_ON){
      var old = document.getElementById("chAttach"); if (old) old.parentNode.removeChild(old);
      var oldMic = document.getElementById("chMic"); if (oldMic) oldMic.parentNode.removeChild(oldMic);
      return;
    }
    var b = document.createElement("button");
    b.className = "cbtn"; b.id = "chAttach"; b.setAttribute("aria-label", "إرفاق صورة");
    b.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 5v14M5 12h14" stroke-linecap="round"/></svg>';
    var field = row.querySelector(".field");
    if (field) field.insertBefore(b, field.firstChild);
    b.onclick = pick;
    var mic = document.createElement("button");
    mic.className = "cbtn"; mic.id = "chMic"; mic.setAttribute("aria-label", "تسجيل صوتي");
    mic.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M12 14.5a3.2 3.2 0 0 0 3.2-3.2V6.2a3.2 3.2 0 1 0-6.4 0v5.1a3.2 3.2 0 0 0 3.2 3.2Z"/><path d="M18 11.3a6 6 0 0 1-12 0H4.4a7.6 7.6 0 0 0 6.8 7.5v2.4h1.6v-2.4a7.6 7.6 0 0 0 6.8-7.5H18Z"/></svg>';
    mic.onclick = recToggle;
    if (field) field.insertBefore(mic, field.firstChild);
  }, 1500);

  /* ---------- voice notes ---------- */
  var rec = {mr:null, chunks:[], t0:0, on:false, timer:null};
  function recToggle(){
    if (!P.MEDIA_ON){ W.toast("الرسايل الصوتية مقفولة دلوقتي"); return; }
    if (!ST.thread || !ST.thread.dm){ W.toast("الصوت في المحادثات الفردية بس دلوقتي"); return; }
    if (rec.on){ stopRec(); return; }
    if (!navigator.mediaDevices || !window.MediaRecorder){ W.toast("الجهاز ده مش بيسجل صوت"); return; }
    navigator.mediaDevices.getUserMedia({audio:true}).then(function(stream){
      var mr = new MediaRecorder(stream);
      rec.mr = mr; rec.chunks = []; rec.on = true; rec.t0 = Date.now();
      mr.ondataavailable = function(e){ if (e.data && e.data.size) rec.chunks.push(e.data); };
      mr.onstop = function(){
        try { stream.getTracks().forEach(function(t){ t.stop(); }); } catch(e){}
        var dur = Math.round((Date.now() - rec.t0) / 1000);
        var blob = new Blob(rec.chunks, {type: mr.mimeType || "audio/webm"});
        var rd = new FileReader();
        rd.onload = function(){ sendVoice(rd.result, dur); };
        rd.readAsDataURL(blob);
      };
      mr.start();
      var mic = document.getElementById("chMic");
      if (mic) mic.style.color = "#e53935";
      var n = 0;
      rec.timer = setInterval(function(){
        n++;
        var inp = document.getElementById("chInput");
        if (inp && !inp.value) inp.placeholder = "بيسجل… " + n + " ث";
      }, 1000);
    }).catch(function(){ W.toast("محتاج إذن المايك"); });
  }
  function stopRec(){
    if (rec.timer){ clearInterval(rec.timer); rec.timer = null; }
    var inp = document.getElementById("chInput"); if (inp) inp.placeholder = "مراسلة";
    var mic = document.getElementById("chMic"); if (mic) mic.style.color = "";
    rec.on = false;
    try { if (rec.mr && rec.mr.state !== "inactive") rec.mr.stop(); } catch(e){}
  }
  function sendVoice(dataUrl, dur){
    var t = ST.thread; if (!t || !t.dm) return;
    var mid = "v" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    var p = pair();
    W.toast("بنرفع الرسالة الصوتية…");
    W.jput(BASE + "/media/" + p + "/" + mid + ".json", {type:"voice", data:dataUrl, dur:dur, ts:Date.now(), by:me()}).then(function(){
      return W.jpost(BASE + "/dm/" + p + ".json", {from:me(), ts:Date.now(), media:mid, voice:1, dur:dur});
    }).then(function(){ return W.jget(BASE + "/dm/" + p + ".json").catch(function(){ return null; }); })
      .then(function(v){
        if (v){
          var arr = Object.keys(v).map(function(k){ var m = v[k] || {}; m.id = k; return m; });
          arr.sort(function(a,b){ return (a.ts||0)-(b.ts||0); });
          t.msgs = arr;
          if (ST.screen === "chat" && ST.thread === t) { try { W.loadInbox(true); } catch(e){} }
        }
        W.toast("اتبعتت ✅");
      }).catch(function(){ W.toast("الرفع مش متاح لحد ما قواعد /media تتنشر"); });
  }

  function pick(){
    if (!P.MEDIA_ON){ W.toast("المرفقات مقفولة دلوقتي"); return; }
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
    W.jput(BASE + "/media/" + p + "/" + mid + ".json", {type:"img", data:dataUrl, ts:Date.now(), by:me(), once:(P.onceMode && P.onceMode()) ? 1 : 0}).then(function(){
      return W.jpost(BASE + "/dm/" + p + ".json", {from:me(), ts:Date.now(), media:mid, once:(P.onceMode && P.onceMode()) ? 1 : 0});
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
        if (v.once && v.opened && v.opened[me()]){
          var done = document.createElement("div");
          done.style.cssText = "font-size:13px;opacity:.7;padding:6px 2px";
          done.textContent = "📷 صورة عرض لمرة واحدة — اتفتحت";
          el.insertBefore(done, el.firstChild);
          return;
        }
        if (v.once){
          var tile = document.createElement("div");
          tile.style.cssText = "display:flex;align-items:center;gap:6px;background:rgba(0,0,0,.06);border-radius:8px;padding:10px 12px;margin:2px 0 4px;cursor:pointer;font-size:14px";
          tile.textContent = "1️⃣ صورة عرض لمرة واحدة — اضغط للعرض";
          tile.onclick = function(ev){ ev.stopPropagation(); if (P.openOnce) P.openOnce(v.data, m.media); };
          el.insertBefore(tile, el.firstChild);
          return;
        }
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
        if (v.type === "voice" || m.voice){
          if (el.querySelector(".mvoice")) return;
          var au = document.createElement("audio");
          au.className = "mvoice"; au.controls = true; au.preload = "none"; au.src = v.data;
          au.style.cssText = "display:block;width:220px;margin:2px 0 4px";
          el.insertBefore(au, el.firstChild);
          return;
        }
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
