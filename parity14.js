/* parity14.js — a clear group-creation flow: full screen, visible people list, tick to add */
(function(){
  var W = window.__W; if (!W) return;
  var ST = W.ST, BASE = W.BASE, P = window.__P = window.__P || {};
  var me = function(){ return ST.user; };
  function esc(s){ return W.esc(s); }
  var picked = {};

  function people(){
    var out = [], seen = {};
    Object.keys(ST.contacts || {}).forEach(function(u){
      seen[u] = 1;
      out.push({u:u, n:(ST.contacts[u] && ST.contacts[u].name) || W.displayName(u) || u});
    });
    (ST.threads || []).forEach(function(t){
      if (t.dm && t.other && !seen[t.other]){
        seen[t.other] = 1;
        out.push({u:t.other, n:W.displayName(t.other) || t.other});
      }
    });
    Object.keys(P.bots || {}).forEach(function(b){
      if (!seen[b]){ seen[b] = 1; out.push({u:b, n:(P.bots[b] && P.bots[b].name) || b, bot:true}); }
    });
    return out;
  }

  P.openCreateGroup = function(){
    picked = {};
    var list = people();
    var rows = list.length ? list.map(function(x){
      return '<div class="wrow" data-pick="' + esc(x.u) + '" style="cursor:pointer">' +
        '<div style="width:42px;height:42px;border-radius:50%;background:#1DAA61;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;flex:0 0 auto">' + esc((x.n || x.u).slice(0,1)) + '</div>' +
        '<div class="txt" style="flex:1;min-width:0"><div class="t">' + esc(x.n || x.u) + (x.bot ? ' <span style="font-size:10px;background:#1DAA61;color:#fff;border-radius:5px;padding:1px 5px">بوت</span>' : '') + '</div>' +
        '<div class="s" style="direction:ltr;text-align:right">@' + esc(x.u) + '</div></div>' +
        '<div class="tick" data-tick="' + esc(x.u) + '" style="width:24px;height:24px;border-radius:50%;border:2px solid #cfd8dd;flex:0 0 auto"></div></div>';
    }).join("") : '<div style="padding:20px;text-align:center;color:var(--dim);font-size:14px;line-height:1.9">مفيش ناس في قايمتك لسه.<br>ابدأ محادثة مع حد باسم المستخدم، وبعدها هيظهر هنا.</div>';

    var h = '<div style="padding:14px 16px 6px">' +
      '<input id="grpName2" placeholder="اسم المجموعة" style="width:100%;box-sizing:border-box;border:1px solid #d0d7de;border-radius:12px;padding:12px;font:inherit;font-size:16px" />' +
      '<div style="font-size:13px;color:var(--dim);margin:14px 0 4px">اختار الأعضاء <span id="grpCount">(٠)</span></div></div>' +
      '<div class="wgroup" style="margin:0">' + rows + '</div>' +
      '<div style="padding:18px 16px 30px"><button class="btn" id="grpGo" style="width:100%;background:#1DAA61;color:#fff;border-radius:24px;padding:14px;font:inherit;font-size:16px;border:0">إنشاء المجموعة</button></div>';

    P.overlay("مجموعة جديدة", h);
    var host = document.getElementById("pOverlay"); if (!host) return;
    var count = document.getElementById("grpCount");
    function upd(){
      var n = Object.keys(picked).length;
      if (count) count.textContent = "(" + n + ")";
    }
    [].slice.call(host.querySelectorAll("[data-pick]")).forEach(function(r){
      r.onclick = function(){
        var u = r.getAttribute("data-pick");
        var tick = host.querySelector('[data-tick="' + u + '"]');
        if (picked[u]){ delete picked[u]; if (tick){ tick.style.background = "transparent"; tick.innerHTML = ""; } }
        else { picked[u] = 1; if (tick){ tick.style.background = "#1DAA61"; tick.style.borderColor = "#1DAA61"; tick.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#fff" stroke-width="3"><path d="m5 13 4 4 10-10" stroke-linecap="round" stroke-linejoin="round"/></svg>'; tick.style.display = "flex"; tick.style.alignItems = "center"; tick.style.justifyContent = "center"; } }
        upd();
      };
    });
    document.getElementById("grpGo").onclick = function(){
      var nm = (document.getElementById("grpName2").value || "").trim();
      if (!nm){ W.toast("اكتب اسم المجموعة"); return; }
      var mem = Object.keys(picked);
      if (!mem.length){ W.toast("اختار عضو واحد على الأقل"); return; }
      P.closeOverlay();
      P.createGroup(nm, mem);
    };
  };

  /* a clear chooser behind the + control: chat or group */
  function chooser(){
    var sheet = document.getElementById("msgSheetT");
    if (!sheet) return;
    document.getElementById("msgSheetT").textContent = "جديد";
    document.getElementById("msgSheetBody").innerHTML =
      '<button class="sbtn" data-newdm="1" style="background:#e7f8ee;color:#0b7a43;font-weight:600">محادثة جديدة</button>' +
      '<button class="sbtn" data-newgrp="1" style="background:#e7f8ee;color:#0b7a43;font-weight:600">مجموعة جديدة</button>' +
      (Object.keys(P.bots || {}).length ? '<button class="sbtn" data-newbot="1">البوتات</button>' : '');
    W.openSheet("msgSheet");
  }
  var body = document.getElementById("msgSheetBody");
  if (body) body.addEventListener("click", function(ev){
    var b = ev.target.closest ? ev.target.closest("[data-newdm],[data-newgrp],[data-newbot]") : null;
    if (!b) return;
    if (b.getAttribute("data-newdm")){ W.closeSheets(); W.openSheet("newSheet"); return; }
    if (b.getAttribute("data-newgrp")){ W.closeSheets(); P.openCreateGroup(); return; }
    if (b.getAttribute("data-newbot")){
      W.closeSheets();
      var bots = P.bots || {}, ids = Object.keys(bots);
      document.getElementById("msgSheetT").textContent = "البوتات";
      document.getElementById("msgSheetBody").innerHTML = ids.map(function(u){
        return '<button class="sbtn" data-openbot="' + esc(u) + '">' + esc((bots[u] && bots[u].name) || u) + ' <span style="color:var(--dim);font-size:12px">@' + esc(u) + '</span></button>';
      }).join("");
      W.openSheet("msgSheet");
      [].slice.call(document.querySelectorAll("[data-openbot]")).forEach(function(x){
        x.onclick = function(){ W.closeSheets(); W.openDM(x.getAttribute("data-openbot")); };
      });
    }
  }, true);

  ["fabNew", "chipNew"].forEach(function(id){});
  var fab = document.getElementById("fabNew");
  if (fab) fab.addEventListener("click", function(ev){ ev.stopPropagation(); ev.preventDefault(); chooser(); }, true);
  var chips = document.getElementById("chipsRow");
  if (chips) chips.addEventListener("click", function(ev){
    var plus = ev.target.closest ? ev.target.closest('[data-chip="new"]') : null;
    if (!plus) return;
    ev.stopPropagation(); ev.preventDefault();
    chooser();
  }, true);

  P.openChooser = chooser;
})();
