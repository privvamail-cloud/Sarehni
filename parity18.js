/* parity18.js — text size and per-chat wallpaper */
(function(){
  var W = window.__W; if (!W) return;
  var ST = W.ST, BASE = W.BASE, P = window.__P = window.__P || {};
  var me = function(){ return ST.user; };
  var SIZES = [{k:"s", l:"صغير", v:"14.5px"}, {k:"m", l:"عادي", v:"16px"}, {k:"l", l:"كبير", v:"17.5px"}];
  var WALLS = [
    {k:"", l:"الافتراضي", v:""},
    {k:"#efe7dd", l:"رمل", v:"#efe7dd"},
    {k:"#e6efe9", l:"نعناع", v:"#e6efe9"},
    {k:"#e8eaf6", l:"أزرق فاتح", v:"#e8eaf6"},
    {k:"#fdeee8", l:"وردي", v:"#fdeee8"},
    {k:"#111b21", l:"ليلي", v:"#111b21"}
  ];

  /* ---------- text size ---------- */
  function applySize(k){
    var s = SIZES.filter(function(x){ return x.k === k; })[0] || SIZES[1];
    document.documentElement.style.setProperty("--msg-size", s.v);
    var st = document.getElementById("waSizeStyle");
    if (!st){
      st = document.createElement("style");
      st.id = "waSizeStyle";
      document.head.appendChild(st);
    }
    st.textContent = ".msg{font-size:var(--msg-size) !important} .txthold{font-size:var(--msg-size) !important} #chInput{font-size:var(--msg-size) !important}";
    try { localStorage.setItem("wasi_size_" + me(), k); } catch(e){}
  }
  try { applySize(localStorage.getItem("wasi_size_" + me()) || "m"); } catch(e){}

  /* ---------- wallpaper ---------- */
  function applyWall(){
    var t = ST.thread;
    var box = document.getElementById("chMsgs");
    if (!box) return;
    if (!t || !t.dm){ box.style.background = ""; return; }
    var pr = (P.prefs || {})[t.other] || {};
    box.style.background = pr.wall || "";
  }
  var ch = document.getElementById("chMsgs");
  if (ch) new MutationObserver(function(){ applyWall(); }).observe(ch, {childList:true});

  P.openAppearance = function(){
    var t = ST.thread;
    var cur = t && t.dm ? ((P.prefs || {})[t.other] || {}).wall || "" : "";
    var curSize = "m";
    try { curSize = localStorage.getItem("wasi_size_" + me()) || "m"; } catch(e){}
    var h = '<div class="wgroup" style="margin-top:0">' +
      '<div style="padding:12px 16px 4px;font-size:13px;color:var(--dim)">حجم الخط</div>' +
      SIZES.map(function(s){
        return '<div class="wrow" data-size="' + s.k + '" style="cursor:pointer"><div class="txt"><div class="t">' + s.l + '</div></div>' +
          (curSize === s.k ? '<span style="margin-inline-start:auto;color:#00a884;font-weight:700">✓</span>' : '') + '</div>';
      }).join("") + '</div>';
    if (t && t.dm){
      h += '<div class="wgroup"><div style="padding:12px 16px 4px;font-size:13px;color:var(--dim)">خلفية المحادثة</div>' +
        WALLS.map(function(w){
          return '<div class="wrow" data-wall="' + w.k + '" style="cursor:pointer">' +
            '<div style="width:26px;height:26px;border-radius:8px;border:1px solid #d7dde3;background:' + (w.v || "#fff") + ';flex:0 0 auto"></div>' +
            '<div class="txt"><div class="t">' + w.l + '</div></div>' +
            (cur === w.k ? '<span style="margin-inline-start:auto;color:#00a884;font-weight:700">✓</span>' : '') + '</div>';
        }).join("") + '</div>';
    }
    P.overlay("الشكل والخط", h);
    var host = document.getElementById("pOverlay"); if (!host) return;
    [].slice.call(host.querySelectorAll("[data-size]")).forEach(function(r){
      r.onclick = function(){ applySize(r.getAttribute("data-size")); P.openAppearance(); };
    });
    [].slice.call(host.querySelectorAll("[data-wall]")).forEach(function(r){
      r.onclick = function(){
        var w = r.getAttribute("data-wall");
        if (!t || !t.dm) return;
        P.savePref(t.other, {wall: w || null});
        applyWall();
        P.openAppearance();
      };
    });
  };

  /* a real entry: الشكل in settings */
  setInterval(function(){
    var row = document.getElementById("rowTheme");
    if (!row || row.getAttribute("data-appearance")) return;
    row.setAttribute("data-appearance", "1");
    row.addEventListener("click", function(){
      setTimeout(function(){
        var sheet = document.getElementById("msgSheetBody");
        if (!sheet || sheet.querySelector("[data-app]")) return;
        var b = document.createElement("button");
        b.className = "sbtn"; b.setAttribute("data-app", "1"); b.textContent = "حجم الخط وخلفية المحادثة";
        sheet.insertBefore(b, sheet.firstChild);
        b.onclick = function(){ W.closeSheets(); P.openAppearance(); };
      }, 80);
    }, true);
  }, 1500);
})();
