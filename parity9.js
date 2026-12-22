/* parity9.js — view-once media, save media, media gallery per chat */
(function(){
  var W = window.__W; if (!W) return;
  var ST = W.ST, BASE = W.BASE, P = window.__P = window.__P || {};
  var me = function(){ return ST.user; };
  function pair(){ return ST.thread && ST.thread.dm ? W.pairOf(me(), ST.thread.other) : null; }
  function esc(s){ return W.esc(s); }

  /* ---------- save an image to the device ---------- */
  function save(src, name){
    try {
      var a = document.createElement("a");
      a.href = src;
      a.download = name || ("wasi-" + Date.now() + ".jpg");
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      W.toast("اتحفظت على جهازك");
    } catch(e){ W.toast("مقدرتش أحفظ"); }
  }

  /* ---------- view-once ---------- */
  function openOnce(src, id){
    var d = document.createElement("div");
    d.style.cssText = "position:fixed;inset:0;z-index:95;background:#000;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff";
    d.innerHTML = '<div style="position:absolute;top:14px;left:0;right:0;text-align:center;font-size:13px;opacity:.85">عرض لمرة واحدة</div>' +
      '<img src="' + src + '" style="max-width:100%;max-height:86%;object-fit:contain" />' +
      '<button style="position:absolute;bottom:22px;border:0;background:#fff;color:#111;border-radius:22px;padding:10px 22px;font:inherit">إغلاق</button>';
    d.querySelector("button").onclick = function(){
      d.parentNode.removeChild(d);
      if (id && pair()) W.jput(BASE + "/media/" + pair() + "/" + id + "/opened/" + me() + ".json", 1).catch(function(){});
    };
    document.body.appendChild(d);
  }

  /* ---------- gallery ---------- */
  P.openGallery = function(){
    var t = ST.thread; if (!t || !t.dm) { W.toast("المعرض في المحادثات الفردية"); return; }
    var p = pair();
    var items = (t.msgs || []).filter(function(m){ return m.media; });
    if (!items.length){ W.toast("مفيش صور أو صوت في المحادثة دي"); return; }
    Promise.all(items.slice(-40).map(function(m){
      return W.jget(BASE + "/media/" + p + "/" + m.media + ".json").catch(function(){ return null; })
        .then(function(v){ return v && v.data ? {m:m, v:v} : null; });
    })).then(function(list){
      list = list.filter(Boolean);
      var h = '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;padding:10px">' +
        list.map(function(x, i){
          if (x.v.type === "voice") return '<div style="aspect-ratio:1;border-radius:8px;background:var(--panel2);display:flex;align-items:center;justify-content:center;font-size:22px">🎤</div>';
          return '<img data-gi="' + i + '" src="' + x.v.data + '" style="width:100%;aspect-ratio:1;object-fit:cover;border-radius:8px;cursor:pointer" />';
        }).join("") + '</div>';
      if (P.overlay) P.overlay("الصور والملفات", h);
      var host = document.getElementById("pOverlay"); if (!host) return;
      [].slice.call(host.querySelectorAll("[data-gi]")).forEach(function(img){
        img.onclick = function(){
          var x = list[parseInt(img.getAttribute("data-gi"), 10)];
          if (x) openOnce(x.v.data, x.m.media);
        };
      });
    });
  };

  /* ---------- add gallery + save into the message menu ---------- */
  var body = document.getElementById("msgSheetBody");
  if (body) body.addEventListener("click", function(ev){
    var b = ev.target.closest ? ev.target.closest("[data-pmsave]") : null;
    if (!b) return;
    var mid = b.getAttribute("data-pmsave");
    var t = ST.thread; if (!t) return;
    W.jget(BASE + "/media/" + pair() + "/" + mid + ".json").catch(function(){ return null; }).then(function(v){
      if (!v || !v.data){ W.toast("مفيش حاجة أحفظها"); return; }
      if (v.type === "voice"){
        var a = document.createElement("a"); a.href = v.data; a.download = "wasi-voice.webm";
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        W.toast("اتحفظ الصوت");
        return;
      }
      save(v.data);
    });
  }, true);

  /* inject the save row whenever the menu opens on a media message */
  setInterval(function(){
    var sheet = document.getElementById("msgSheetBody");
    var act = P.act;
    if (!sheet || !act || !act.m) return;
    if (!act.m.media) return;
    if (sheet.querySelector("[data-pmsave]")) return;
    var b = document.createElement("button");
    b.className = "sbtn"; b.setAttribute("data-pmsave", act.m.media); b.textContent = "حفظ في الجهاز";
    var danger = sheet.querySelector(".sbtn.danger");
    if (danger) sheet.insertBefore(b, danger); else sheet.appendChild(b);
  }, 700);

  /* chat header menu: gallery entry */
  var chMenu = document.getElementById("chMenu");
  if (chMenu) chMenu.addEventListener("click", function(){
    setTimeout(function(){
      var sheet = document.getElementById("msgSheetBody");
      if (!sheet || sheet.querySelector("[data-gallery]")) return;
      var b = document.createElement("button");
      b.className = "sbtn"; b.setAttribute("data-gallery", "1"); b.textContent = "الصور والملفات";
      sheet.insertBefore(b, sheet.firstChild);
      b.onclick = function(){ W.closeSheets(); P.openGallery(); };
    }, 60);
  }, true);

  /* view-once send: a small toggle next to the attach button */
  var once = false;
  setInterval(function(){
    var row = document.querySelector("#chat .cmprow .field");
    if (!row || document.getElementById("chOnce")) return;
    if (!P.MEDIA_ON){ var o = document.getElementById("chOnce"); if (o) o.parentNode.removeChild(o); return; }
    var b = document.createElement("button");
    b.className = "cbtn"; b.id = "chOnce"; b.setAttribute("aria-label", "عرض لمرة واحدة");
    b.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="3.2"/><path d="M2.8 12S6.4 5.8 12 5.8 21.2 12 21.2 12 17.6 18.2 12 18.2 2.8 12 2.8 12Z"/></svg>';
    b.style.opacity = ".55";
    b.onclick = function(){
      once = !once;
      b.style.opacity = once ? "1" : ".55";
      b.style.color = once ? "#00a884" : "";
      W.toast(once ? "الصورة الجاية تفتح لمرة واحدة" : "اتلغى العرض لمرة واحدة");
    };
    row.insertBefore(b, row.firstChild);
  }, 1600);

  /* hook image uploads so a view-once flag travels with the record */
  var origAttach = P.attachImage;
  if (origAttach){
    P.attachImage = function(){ P._once = once; return origAttach.apply(null, arguments); };
  }
  P.onceMode = function(){ return once; };
  P.openOnce = openOnce;
})();
