/* parity16.js — WhatsApp-style statuses: ring strip on the chat list, full-screen viewer, viewers list */
(function(){
  var W = window.__W; if (!W) return;
  var ST = W.ST, BASE = W.BASE, P = window.__P = window.__P || {};
  var me = function(){ return ST.user; };
  function esc(s){ return W.esc(s); }
  var all = [], mine = [], others = [];

  /* ---------- load statuses ---------- */
  function knownUsers(){
    var set = {};
    set[me()] = 1;
    Object.keys(ST.contacts || {}).forEach(function(u){ set[u] = 1; });
    (ST.threads || []).forEach(function(t){ if (t.other) set[t.other] = 1; });
    return Object.keys(set).filter(Boolean).slice(0, 40);
  }
  function load(cb){
    if (!me()) return;
    /* the status root is not readable as a whole, so read each person's node */
    Promise.all(knownUsers().map(function(u){
      return W.jget(BASE + "/status/" + u + ".json").catch(function(){ return null; }).then(function(box){
        return box ? {u:u, box:box} : null;
      });
    })).then(function(list){
      var v = {};
      list.forEach(function(x){ if (x) v[x.u] = x.box; });
      var now = Date.now(), out = [];
      Object.keys(v).forEach(function(u){
        var box = v[u] || {};
        Object.keys(box).forEach(function(id){
          var s = box[id] || {};
          if (!s.ts || now - s.ts > 86400000 || s.gone) return;
          out.push({user:u, id:id, text:s.text || "", img:s.img || "", ts:s.ts, name:s.name || u});
        });
      });
      out.sort(function(a,b){ return (a.ts||0)-(b.ts||0); });
      all = out;
      mine = out.filter(function(s){ return s.user === me(); });
      others = out.filter(function(s){ return s.user !== me(); });
      if (cb) cb();
    });
  }

  /* ---------- ring strip at the top of the chat list ---------- */
  function ringHtml(){
    var h = '<div id="stStrip" style="display:flex;gap:12px;overflow-x:auto;padding:10px 12px 6px;scrollbar-width:none">';
    h += '<div data-stmine="1" style="flex:0 0 auto;width:66px;text-align:center;cursor:pointer">' +
      '<div style="width:56px;height:56px;border-radius:50%;border:2px dashed #b7c3c9;display:flex;align-items:center;justify-content:center;font-size:24px;color:#00a884;margin:0 auto;position:relative">' +
      (mine.length ? '<span style="font-size:12px;font-weight:700;color:#00a884">' + mine.length + '</span>' : '+') + '</div>' +
      '<div style="font-size:11.5px;color:var(--dim);margin-top:4px">حالتي</div></div>';
    var byUser = {};
    others.forEach(function(s){ (byUser[s.user] = byUser[s.user] || []).push(s); });
    Object.keys(byUser).forEach(function(u){
      var list = byUser[u];
      h += '<div data-stuser="' + esc(u) + '" style="flex:0 0 auto;width:66px;text-align:center;cursor:pointer">' +
        '<div style="width:56px;height:56px;border-radius:50%;padding:2px;margin:0 auto;background:conic-gradient(#25d366 0 78%, #d7e3e8 78% 100%)">' +
        '<div style="width:100%;height:100%;border-radius:50%;background:var(--panel);display:flex;align-items:center;justify-content:center;font-weight:700;color:#0b7a43">' +
        esc(((list[list.length-1].name || u) + "").slice(0,1)) + '</div></div>' +
        '<div style="font-size:11.5px;color:var(--txt);margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' +
        esc((list[list.length-1].name || u).split(" ")[0]) + '</div></div>';
    });
    h += '</div>';
    return h;
  }
  function paintStrip(){
    var box = document.getElementById("ibList");
    if (!box || !me()) return;
    var strip = document.getElementById("stStrip");
    var want = ringHtml();
    if (strip){ strip.outerHTML = want; }
    else if (box.firstChild) box.insertAdjacentHTML("afterbegin", want);
    else box.insertAdjacentHTML("beforeend", want);
    bindStrip();
  }
  function bindStrip(){
    var strip = document.getElementById("stStrip"); if (!strip) return;
    var m = strip.querySelector("[data-stmine]");
    if (m) m.onclick = function(){ if (mine.length) openViewer(mine, 0, true); else postStatus(); };
    [].slice.call(strip.querySelectorAll("[data-stuser]")).forEach(function(el){
      el.onclick = function(){
        var u = el.getAttribute("data-stuser");
        var list = others.filter(function(s){ return s.user === u; });
        openViewer(list, 0, false);
      };
    });
  }
  var ib = document.getElementById("ibList");
  if (ib) new MutationObserver(function(){
    if (!document.getElementById("stStrip")) setTimeout(function(){ load(paintStrip); }, 60);
  }).observe(ib, {childList:true});
  setInterval(function(){ if (ST.screen === "inbox") load(paintStrip); }, 25000);

  /* ---------- post a text status ---------- */
  function postStatus(){
    var h = '<div style="padding:14px 16px"><textarea id="stText" rows="3" placeholder="اكتب حالتك…" style="width:100%;box-sizing:border-box;border:1px solid #d0d7de;border-radius:12px;padding:12px;font:inherit;font-size:16px;resize:none"></textarea>' +
      '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button class="sbtn" id="stCancel" style="width:auto;padding:8px 16px">إلغاء</button>' +
      '<button class="sbtn" id="stPost" style="width:auto;padding:8px 16px;background:#1DAA61;color:#fff">انشر</button></div>' +
      '<div style="font-size:12.5px;color:var(--dim);margin-top:10px;line-height:1.7">بتختفي لوحدها بعد ٢٤ ساعة، وتقدر تشوف مين شافها.</div></div>';
    P.overlay("حالة جديدة", h);
    document.getElementById("stCancel").onclick = function(){ P.closeOverlay(); };
    document.getElementById("stPost").onclick = function(){
      var t = (document.getElementById("stText").value || "").trim();
      if (!t){ W.toast("اكتب حاجة الأول"); return; }
      var id = "s" + Date.now().toString(36);
      W.jput(BASE + "/status/" + me() + "/" + id + ".json", {text:t, ts:Date.now(), name:(ST.me && ST.me.name) || me()})
        .then(function(){ P.closeOverlay(); W.toast("اتنشرت ✅"); load(paintStrip); })
        .catch(function(){ W.toast("مبعتتش، جرب تاني"); });
    };
  }

  /* ---------- viewer ---------- */
  var view = {list:[], i:0, timer:null, t0:0, own:false};
  function openViewer(list, idx, own){
    if (!list || !list.length) return;
    view = {list:list, i:idx || 0, timer:null, t0:0, own:!!own};
    var host = document.getElementById("stViewer");
    if (!host){
      host = document.createElement("div");
      host.id = "stViewer";
      host.style.cssText = "position:fixed;inset:0;z-index:80;background:#000;color:#fff;display:flex;flex-direction:column;max-width:520px;margin:0 auto";
      document.body.appendChild(host);
    }
    host.style.display = "flex";
    render();
    next();
  }
  function render(){
    var host = document.getElementById("stViewer"); if (!host) return;
    var s = view.list[view.i] || {};
    var segs = view.list.map(function(_, k){
      var fill = k < view.i ? 100 : (k === view.i ? 0 : 0);
      return '<div style="flex:1;height:3px;background:rgba(255,255,255,.35);border-radius:2px;overflow:hidden">' +
        '<div data-seg="' + k + '" style="height:100%;width:' + fill + '%;background:#fff"></div></div>';
    }).join("");
    host.innerHTML =
      '<div style="display:flex;gap:4px;padding:8px 10px 4px">' + segs + '</div>' +
      '<div style="display:flex;align-items:center;gap:10px;padding:6px 12px 10px">' +
        '<div style="width:36px;height:36px;border-radius:50%;background:#1DAA61;display:flex;align-items:center;justify-content:center;font-weight:700">' + esc(((s.name || s.user || "?"))[0] || "?") + '</div>' +
        '<div style="flex:1"><div style="font-size:15px;font-weight:600">' + esc(s.name || s.user || "") + '</div>' +
        '<div style="font-size:12px;opacity:.8">' + esc(W.ago(s.ts)) + '</div></div>' +
        '<button id="stClose" style="border:0;background:transparent;color:#fff;font-size:22px">✕</button></div>' +
      '<div id="stBody" style="flex:1;display:flex;align-items:center;justify-content:center;padding:20px;text-align:center;font-size:20px;line-height:1.6;white-space:pre-wrap">' +
        (s.img ? '<img src="' + s.img + '" style="max-width:100%;max-height:100%;object-fit:contain" />' : esc(s.text || "")) + '</div>' +
      (view.own ? '<div id="stViews" style="padding:12px 16px;background:rgba(255,255,255,.08);font-size:14px">مين شاف: <span id="stViewN">…</span></div>' : '') +
      '<div style="display:flex"><div id="stPrev" style="flex:1;height:70px"></div><div id="stNext" style="flex:1;height:70px"></div></div>';
    document.getElementById("stClose").onclick = closeViewer;
    document.getElementById("stPrev").onclick = function(){ if (view.i > 0){ view.i--; render(); next(); } };
    document.getElementById("stNext").onclick = function(){ if (view.i < view.list.length - 1){ view.i++; render(); next(); } else closeViewer(); };
    if (!view.own) recordView(s);
    if (view.own) showViews(s);
  }
  function recordView(s){
    if (!s || !s.user || s.user === me()) return;
    W.jput(BASE + "/statusViews/" + s.user + "/" + s.id + "/" + me() + ".json", Date.now()).catch(function(){});
  }
  function showViews(s){
    W.jget(BASE + "/statusViews/" + me() + "/" + s.id + ".json").catch(function(){ return {}; }).then(function(v){
      var n = document.getElementById("stViewN"); if (!n) return;
      /* a refused read comes back as {error:…}: that is not a viewer */
      var uids = (v && !v.error) ? Object.keys(v) : [];
      n.textContent = uids.length ? (uids.length + " — " + uids.slice(0, 3).map(function(u){ return W.displayName(u) || u; }).join("، ")) : "لسه محدش";
      n.style.cursor = "pointer";
      n.onclick = function(){
        var h = '<div class="wgroup" style="margin-top:0">' + (uids.length ? uids.map(function(u){
          return '<div class="wrow"><div class="txt"><div class="t">' + esc(W.displayName(u) || u) + '</div>' +
            '<div class="s">' + esc(W.ago(v[u])) + '</div></div></div>';
        }).join("") : '<div style="padding:16px;color:var(--dim);text-align:center">محدش شاف لسه</div>') + '</div>';
        P.overlay("مين شاف الحالة", h);
      };
    });
  }
  function next(){
    if (view.timer) clearInterval(view.timer);
    view.t0 = Date.now();
    var seg = document.querySelector('#stViewer [data-seg="' + view.i + '"]');
    view.timer = setInterval(function(){
      var pct = Math.min(100, ((Date.now() - view.t0) / 5000) * 100);
      if (seg) seg.style.width = pct + "%";
      if (pct >= 100){
        clearInterval(view.timer);
        if (view.i < view.list.length - 1){ view.i++; render(); next(); }
        else closeViewer();
      }
    }, 100);
  }
  function closeViewer(){
    if (view.timer) clearInterval(view.timer);
    var host = document.getElementById("stViewer");
    if (host) host.style.display = "none";
  }

  P.openStatusViewer = openViewer;
  P.postStatus = postStatus;
  P.paintStatusStrip = paintStrip;
})();
