/* parity13.js — usernames are always lowercase, and bots are easy to find and open */
(function(){
  var W = window.__W; if (!W) return;
  var ST = W.ST, BASE = W.BASE, P = window.__P = window.__P || {};
  function esc(s){ return W.esc(s); }
  function lower(v){ return String(v == null ? "" : v).toLowerCase(); }

  /* ---------- 1. force lowercase while typing a username ---------- */
  function bindLower(id){
    var el = document.getElementById(id);
    if (!el || el.getAttribute("data-low")) return;
    el.setAttribute("data-low", "1");
    el.style.textTransform = "lowercase";
    el.addEventListener("input", function(){
      var v = this.value || "";
      var low = lower(v);
      if (v !== low){
        var pos = this.selectionStart;
        this.value = low;
        try { this.setSelectionRange(pos, pos); } catch(e){}
      }
    });
  }
  setInterval(function(){
    ["suUser", "liUser", "findUser", "gateUser"].forEach(bindLower);
  }, 1200);

  /* ---------- 2. display and search are case-insensitive ---------- */
  var seen = {};
  function normaliseDisplay(){
    var nodes = document.querySelectorAll(".crow .mid .nm, .uprow div, #ctUser, #pUser");
    [].slice.call(nodes).forEach(function(n){
      if (n.querySelector && n.querySelector("span")) return;   /* leave badges alone */
      var t = n.textContent || "";
      if (t.indexOf("@") === 0){
        var low = "@" + lower(t.slice(1));
        if (t !== low) n.textContent = low;
        return;
      }
      var m = /@([A-Za-z0-9_]+)/.exec(t);
      if (m && m[1] !== lower(m[1])) n.textContent = t.replace("@" + m[1], "@" + lower(m[1]));
    });
  }
  setInterval(normaliseDisplay, 2500);

  /* ---------- 3. bots in the new-chat control ---------- */
  function botRow(u, cfg){
    var name = (cfg && cfg.name) || u;
    return '<div class="uprow" data-botopen="' + esc(u) + '" style="cursor:pointer">' +
      '<div class="av" style="width:46px;height:46px;font-size:18px;background:#1DAA61;color:#fff;display:flex;align-items:center;justify-content:center">' +
      (cfg && cfg.avatar ? '<img src="' + esc(cfg.avatar) + '" style="width:100%;height:100%;object-fit:cover;border-radius:50%" />' : esc(name.slice(0, 1))) + '</div>' +
      '<div style="flex:1;min-width:0"><div style="font-size:16px;font-weight:600">' + esc(name) +
      ' <span style="font-size:10px;background:#1DAA61;color:#fff;border-radius:5px;padding:1px 5px">بوت</span></div>' +
      '<div style="font-size:13px;color:var(--dim);direction:ltr;text-align:right">@' + esc(u) + '</div></div></div>';
  }
  function paintBotSheet(){
    var sheet = document.getElementById("newSheet");
    if (!sheet) return;
    var host = sheet.querySelector("#botPick");
    var bots = P.bots || {};
    var ids = Object.keys(bots);
    if (!host){
      if (!ids.length) return;
      host = document.createElement("div");
      host.id = "botPick";
      host.style.cssText = "padding:0 12px 10px";
      var find = sheet.querySelector("#findList");
      if (find && find.parentNode) find.parentNode.insertBefore(host, find);
      else sheet.appendChild(host);
      host.innerHTML = '<div style="font-size:12.5px;color:var(--dim);padding:8px 6px 4px">البوتات</div>' + ids.map(function(b){ return botRow(b, bots[b]); }).join("");
      [].slice.call(host.querySelectorAll("[data-botopen]")).forEach(function(r){
        r.onclick = function(){
          W.closeSheets();
          W.openDM(r.getAttribute("data-botopen"));
        };
      });
    }
  }
  setInterval(paintBotSheet, 1800);

  /* a dedicated «البوتات» entry in the + control */
  setInterval(function(){
    var sheet = document.getElementById("newSheet");
    if (!sheet || document.getElementById("botEntry")) return;
    if (!Object.keys(P.bots || {}).length) return;
    var b = document.createElement("button");
    b.className = "sbtn"; b.id = "botEntry"; b.textContent = "البوتات";
    b.style.cssText = "background:#e7f8ee;color:#0b7a43;font-weight:600";
    b.onclick = function(){
      W.closeSheets();
      var bots = P.bots || {}, ids = Object.keys(bots);
      if (!ids.length){ W.toast("مفيش بوتات لسه"); return; }
      document.getElementById("msgSheetT").textContent = "البوتات";
      document.getElementById("msgSheetBody").innerHTML = ids.map(function(u){ return botRow(u, bots[u]); }).join("");
      W.openSheet("msgSheet");
      [].slice.call(document.querySelectorAll("#msgSheetBody [data-botopen]")).forEach(function(r){
        r.onclick = function(){ W.closeSheets(); W.openDM(r.getAttribute("data-botopen")); };
      });
    };
    var first = sheet.querySelector(".sbtn, .shT");
    if (first && first.parentNode) first.parentNode.insertBefore(b, first.nextSibling);
  }, 2000);

  /* ---------- 4. search finds bots by username, labelled ---------- */
  var findList = document.getElementById("findList");
  if (findList) new MutationObserver(function(){
    var inp = document.getElementById("findUser");
    var q = lower((inp && inp.value) || "").trim().replace(/^@/, "");
    if (!q) return;
    Object.keys(P.bots || {}).forEach(function(b){
      if (lower(b).indexOf(q) !== 0) return;
      if (findList.querySelector('[data-find="' + b + '"]')) return;
      var d = document.createElement("div");
      d.className = "uprow"; d.setAttribute("data-find", b);
      d.innerHTML = '<div class="av" style="width:46px;height:46px;background:#1DAA61;color:#fff;display:flex;align-items:center;justify-content:center">' +
        esc(((P.bots[b] && P.bots[b].name) || b).slice(0, 1)) + '</div>' +
        '<div style="flex:1"><div style="font-size:16px;font-weight:600">' + esc((P.bots[b] && P.bots[b].name) || b) +
        ' <span style="font-size:10px;background:#1DAA61;color:#fff;border-radius:5px;padding:1px 5px">بوت</span></div>' +
        '<div style="font-size:13px;color:var(--dim);direction:ltr;text-align:right">@' + esc(b) + '</div></div>';
      findList.appendChild(d);
    });
  }).observe(findList, {childList:true});

  /* ---------- 5. «افتح المحادثة» right after saving a bot in the panel ---------- */
  if (/admin-panel/.test(location.pathname)){
    setInterval(function(){
      var save = document.getElementById("bSave");
      if (!save || save.getAttribute("data-open-added")) return;
      save.setAttribute("data-open-added", "1");
      var host = save.parentNode;
      var b = document.createElement("button");
      b.className = "btn ghost"; b.id = "bOpenChat"; b.textContent = "افتح المحادثة";
      b.onclick = function(){
        var u = lower((document.getElementById("bU") && document.getElementById("bU").value || "").trim());
        if (!u) return;
        window.open(location.origin + location.pathname.replace(/admin-panel\/.*$/, "") + "?bot=" + encodeURIComponent(u), "_blank");
      };
      host.insertBefore(b, save.nextSibling);
    }, 1000);
  }
  /* the app opens that bot directly when the panel hands it over */
  var m = /[?&]bot=([A-Za-z0-9_]+)/.exec(location.search || "");
  if (m && !/admin-panel/.test(location.pathname)){
    var want = lower(m[1]);
    var tries = 0;
    var t = setInterval(function(){
      tries++;
      if (ST.user && P.bots && P.bots[want]){ clearInterval(t); W.openDM(want); }
      if (tries > 40) clearInterval(t);
    }, 800);
  }

  P.lowercase = lower;
})();
