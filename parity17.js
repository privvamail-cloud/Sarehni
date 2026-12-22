/* parity17.js — «تواصل مع مجهول»: random anonymous chat with a 3-minute limit and a mutual heart */
(function(){
  var W = window.__W; if (!W) return;
  var ST = W.ST, BASE = W.BASE, P = window.__P = window.__P || {};
  var me = function(){ return ST.user; };
  function esc(s){ return W.esc(s); }
  var A = {waiting:false, tid:null, poll:null, offset:0, hearted:false, endsAt:0, other:null, tick:null,
           holdLobby:false, converting:false, pingAt:0};

  /* ---------- helpers ---------- */
  /* jget/jput resolve with the server's error object on a refused write; treat that as a failure */
  function ok(v){ return !!v && !(v.error && typeof v.error === "string"); }
  function rget(u){ return W.jget(u).then(function(v){ return ok(v) ? v : null; }).catch(function(){ return null; }); }
  function now(){ return Date.now() + A.offset; }
  function newTid(){ return "t" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function pairKey(other){ return [me(), other].sort().join("__"); }
  function myName(){ return (ST.me && ST.me.name) || me(); }
  function lobbyPut(extra){
    var o = {at: now(), name: myName()};
    if (extra) for (var k in extra) o[k] = extra[k];
    return W.jput(BASE + "/anonLobby/" + me() + ".json", o);
  }
  function lobbyDel(){ return W.jdel(BASE + "/anonLobby/" + me() + ".json").catch(function(){}); }

  /* ---------- server time ---------- */
  function serverNow(){
    return W.jput(BASE + "/anonLobby/" + me() + "/at.json", {".sv":"timestamp"}).then(function(v){
      var t = (typeof v === "number") ? v : (v && v.at) || 0;
      if (t){ A.offset = t - Date.now(); }
      return now();
    }).catch(function(){ return now(); });
  }

  /* ---------- nav control next to the calls tab ---------- */
  setInterval(function(){
    var nav = document.getElementById("nav");
    if (!nav || document.getElementById("tab_anon")) return;
    var b = document.createElement("button");
    b.id = "tab_anon";
    b.className = "nt";
    b.innerHTML = '<span class="ic"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="9"/><path d="M8.5 14.5c1-1.4 2.1-2.1 3.5-2.1s2.5.7 3.5 2.1" stroke-linecap="round"/><circle cx="9.4" cy="9.8" r="1.1" fill="currentColor" stroke="none"/><circle cx="14.6" cy="9.8" r="1.1" fill="currentColor" stroke="none"/></svg></span><span>مجهول</span>';

    b.onclick = function(){ if (P.openAnon) P.openAnon(); };
    nav.appendChild(b);
  }, 1500);

  /* ---------- waiting screen ---------- */
  function waitingScreen(){
    var host = document.getElementById("anonWait");
    if (!host){
      host = document.createElement("div");
      host.id = "anonWait";
      host.style.cssText = "position:fixed;inset:0;z-index:85;background:linear-gradient(160deg,#075e54,#0b7a43);color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;max-width:520px;margin:0 auto;gap:18px";
      host.innerHTML =
        '<div id="anonSpin" style="width:86px;height:86px;border-radius:50%;border:4px solid rgba(255,255,255,.25);border-top-color:#fff;animation:anonSpin 1s linear infinite"></div>' +
        '<div style="font-size:19px;font-weight:600">بندور على حد يرد عليك…</div>' +
        '<div style="font-size:13.5px;opacity:.85;text-align:center;line-height:1.9;padding:0 30px">محادثة مجهولة: محدش هيشوف اسمك ولا صورتك.<br>المحادثة بتقفل لوحدها بعد ٣ دقايق.</div>' +
        '<button id="anonCancel" style="margin-top:10px;border:1px solid rgba(255,255,255,.6);background:transparent;color:#fff;border-radius:24px;padding:11px 26px;font:inherit;font-size:15px">إلغاء</button>' +
        '<style>@keyframes anonSpin{to{transform:rotate(360deg)}}</style>';
      document.body.appendChild(host);
      document.getElementById("anonCancel").onclick = function(){ stopWaiting(); };
    }
    host.style.display = "flex";
  }
  function hideWaiting(){ var h = document.getElementById("anonWait"); if (h) h.style.display = "none"; }

  /* ---------- queue ---------- */
  function joinQueue(){
    if (!me()) return;
    A.waiting = true;
    waitingScreen();
    serverNow().then(function(){ return lobbyPut().catch(function(){}); }).catch(function(){});
    if (A.poll) clearInterval(A.poll);
    A.poll = setInterval(scan, 2000);
    scan();
  }
  function stopWaiting(){
    A.waiting = false;
    if (A.poll){ clearInterval(A.poll); A.poll = null; }
    hideWaiting();
    lobbyDel();
  }

  function scan(){
    if (!A.waiting) return;
    /* keep my own lobby row fresh so others do not treat it as abandoned */
    if (now() - A.pingAt > 60000){ A.pingAt = now(); lobbyPut().catch(function(){}); }
    rget(BASE + "/anonLobby.json").then(function(lobby){
      if (!A.waiting || !lobby) return;
      var t = now();
      var others = Object.keys(lobby).filter(function(u){
        if (u === me()) return false;
        var e = lobby[u] || {};
        return typeof e === "object" && (t - (e.at || 0)) < 180000;
      });
      if (!others.length) return;
      others.sort(function(a, b){ return ((lobby[a] || {}).at || 0) - ((lobby[b] || {}).at || 0); });
      step(0);
      function step(i){
        if (!A.waiting || i >= others.length) return;
        var other = others[i], e = lobby[other] || {};
        var busy = e.busy || "";
        /* 1) their match is in flight with someone else: leave them alone */
        if (busy && busy.indexOf("__") >= 0) return step(i + 1);
        /* 2) they published a thread for me to join (works even when the pair record is old) */
        if (busy){
          rget(BASE + "/anonThread/" + busy + ".json").then(function(t){
            if (!A.waiting) return;
            if (t && !t.gone && (!t.endsAt || t.endsAt > now()) && (t.a === other || t.b === other)){ enterThread(busy, other, false); return; }
            step(i + 1);
          });
          return;
        }
        /* 3) already matched through the pair record */
        joinIfPaired(other, function(joined){
          if (joined || !A.waiting) return;
          /* 4) claim them */
          claim(other, function(){ step(i + 1); });
        });
      }
    });
  }

  function joinIfPaired(other, cb){
    rget(BASE + "/anonPair/" + pairKey(other) + ".json").then(function(p){
      if (!p || !p.tid) return cb(false);
      rget(BASE + "/anonThread/" + p.tid + ".json").then(function(t){
        if (!t || t.gone) return cb(false);
        enterThread(p.tid, other, false);
        cb(true);
      });
    });
  }

  function claim(other, done){
    var key = pairKey(other), tid = newTid(), at = now();
    A.holdLobby = true;
    A.pingAt = now();
    /* the pair record is a one-shot marker: if it already exists (the two of us met before, or an
       old match was abandoned) the write is refused by rule, and that must not stop a new match.
       The thread id also goes into my lobby row, which is always writable by me. */
    W.jput(BASE + "/anonPair/" + key + ".json", {a: me(), b: other, at: at, tid: tid}).catch(function(){});
    makeThread(tid, other).then(function(made){ if (!made) done(); });
  }

  function makeThread(tid, other){
    var at = now();
    return W.jput(BASE + "/anonThread/" + tid + ".json", {a: me(), b: other, at: at, endsAt: at + 180000})
      .then(function(v){
        if (!ok(v)) throw new Error("thread refused");
        return W.jput(BASE + "/anonIndex/" + me() + "/" + tid + ".json", 1).catch(function(){});
      })
      .then(function(){ return lobbyPut({busy: tid}).catch(function(){}); })
      .then(function(){ enterThread(tid, other, true); reconcile(tid, other); return true; })
      .catch(function(){ A.holdLobby = false; lobbyDel(); return false; });
  }

  /* both sides can create a thread at the same instant. Both publish their thread id in the lobby
     row, so whoever published the larger id drops its duplicate and joins the smaller one. */
  function reconcile(tid, other){
    setTimeout(function(){
      rget(BASE + "/anonLobby/" + other + ".json").then(function(e){
        var busy = e && e.busy;
        if (!busy || busy === tid || busy.indexOf("__") >= 0) return;
        if (!(busy < tid)) return;
        rget(BASE + "/anonThread/" + busy + ".json").then(function(t){
          if (!t || t.gone) return;
          W.jdel(BASE + "/anonThread/" + tid + ".json").catch(function(){});
          W.jdel(BASE + "/anonIndex/" + me() + "/" + tid + ".json").catch(function(){});
          lobbyDel();
          A.holdLobby = false;
          enterThread(busy, other, false);
        });
      });
    }, 1600);
  }

  /* ---------- the anonymous conversation ---------- */
  function enterThread(tid, other, mine){
    A.waiting = false;
    if (A.poll){ clearInterval(A.poll); A.poll = null; }
    hideWaiting();
    A.tid = tid; A.other = other; A.hearted = false;
    rget(BASE + "/anonThread/" + tid + ".json").then(function(t){
      if (!t || t.gone || (t.endsAt && t.endsAt < now())){
        A.tid = null;
        W.jdel(BASE + "/anonIndex/" + me() + "/" + tid + ".json").catch(function(){});
        W.toast("المحادثة خلصت");
        if (!mine) joinQueue();
        return;
      }
      A.endsAt = t.endsAt || (now() + 180000);
      /* tell the other side I am in, so it can drop its lobby row */
      W.jput(BASE + "/anonThread/" + tid + "/joined/" + me() + ".json", true).catch(function(){});
      if (!mine){ A.holdLobby = false; lobbyDel(); }
      openAnonChat();
    });
  }

  function openAnonChat(){
    var host = document.getElementById("anonChat");
    if (!host){
      host = document.createElement("div");
      host.id = "anonChat";
      host.style.cssText = "position:fixed;inset:0;z-index:86;background:var(--bg);display:flex;flex-direction:column;max-width:520px;margin:0 auto";
      host.innerHTML =
        '<div class="hdr" style="background:#075e54;color:#fff">' +
          '<button class="hbtn" id="anonBack" style="color:#fff">✕</button>' +
          '<div class="who"><div class="av sm" style="background:rgba(255,255,255,.2);color:#fff;display:flex;align-items:center;justify-content:center">؟</div>' +
          '<div class="txts"><b style="color:#fff">مجهول</b><span id="anonTimer" style="color:rgba(255,255,255,.85)">٣:٠٠</span></div></div>' +
          '<button class="hbtn" id="anonHeart" style="color:#fff">🤍</button>' +
        '</div>' +
        '<div id="anonMsgs" class="wall" style="flex:1;overflow-y:auto;padding:10px 8px"></div>' +
        '<div class="cmp"><div class="cmprow"><div class="field"><textarea id="anonInput" rows="1" placeholder="اكتب رسالة…" style="max-height:90px"></textarea></div>' +
        '<button class="send" id="anonSend">➤</button></div></div>';
      document.body.appendChild(host);
      document.getElementById("anonBack").onclick = function(){ leaveAnon(); };
      document.getElementById("anonSend").onclick = sendAnon;
      document.getElementById("anonHeart").onclick = pressHeart;
      document.getElementById("anonInput").addEventListener("keydown", function(ev){
        if (ev.key === "Enter" && !ev.shiftKey){ ev.preventDefault(); sendAnon(); }
      });
    }
    host.style.display = "flex";
    loadAnon();
    if (A.tick) clearInterval(A.tick);
    A.tick = setInterval(function(){
      loadAnon();
      var left = Math.max(0, A.endsAt - now());
      var m = Math.floor(left / 60000), s = Math.floor((left % 60000) / 1000);
      var el = document.getElementById("anonTimer");
      if (el) el.textContent = m + ":" + (s < 10 ? "0" : "") + s;
      if (left <= 0) endAnon("انتهى الوقت — المحادثة اتمسحت");
    }, 1500);
  }

  function loadAnon(){
    if (!A.tid) return;
    var tid = A.tid;
    rget(BASE + "/anonThread/" + tid + ".json").then(function(t){
      if (A.tid !== tid) return;
      if (!t){ endAnon("المحادثة انتهت"); return; }
      if (t.gone){ endAnon("المحادثة اتمسحت"); return; }
      if (t.endsAt) A.endsAt = t.endsAt;
      var hearts = t.hearts || {};
      var hb = document.getElementById("anonHeart");
      if (hb) hb.textContent = hearts[me()] ? "❤️" : "🤍";
      if (A.holdLobby && t.joined && t.joined[A.other]){ A.holdLobby = false; lobbyDel(); }
      if (t.converted || (hearts[me()] && hearts[A.other])){ convert(t); return; }
      var msgs = t.msgs || {};
      var arr = Object.keys(msgs).map(function(k){ var m = msgs[k] || {}; m.id = k; return m; })
        .sort(function(x, y){ return (x.ts || 0) - (y.ts || 0); });
      var box = document.getElementById("anonMsgs"); if (!box) return;
      box.innerHTML = arr.length ? arr.map(function(m){
        var mine = m.from === me();
        return '<div class="msg ' + (mine ? "out" : "in") + '">' + esc(m.text || "") +
          '<div class="mt"><span>' + esc(W.clockOf(m.ts)) + '</span></div></div>';
      }).join("") : '<div class="chipday">قول أهلاً 👋</div>';
      box.scrollTop = box.scrollHeight;
    });
  }

  function sendAnon(){
    var inp = document.getElementById("anonInput");
    var txt = (inp && inp.value || "").trim();
    if (!txt || !A.tid) return;
    inp.value = "";
    W.jpost(BASE + "/anonThread/" + A.tid + "/msgs.json", {from: me(), text: txt, ts: now()})
      .then(function(v){ if (!ok(v)) W.toast("مبعتتش، جرب تاني"); loadAnon(); })
      .catch(function(){ W.toast("مبعتتش، جرب تاني"); });
  }

  function pressHeart(){
    if (!A.tid) return;
    W.jput(BASE + "/anonThread/" + A.tid + "/hearts/" + me() + ".json", 1).then(function(v){
      if (!ok(v)){ W.toast("مقدرتش أسجل الإعجاب"); return; }
      W.toast("لو الطرف التاني داس كمان، المحادثة تبقى عادية");
      loadAnon();
    }).catch(function(){ W.toast("مقدرتش أسجل الإعجاب"); });
  }

  /* both pressed: turn it into a normal chat with the real accounts */
  function convert(t){
    if (A.converting) return;
    A.converting = true;
    var tid = A.tid;
    var other = (t.a === me()) ? t.b : t.a;
    W.jput(BASE + "/anonThread/" + tid + "/converted.json", true).catch(function(){});
    Promise.all([
      W.jput(BASE + "/dmIndex/" + me() + "/" + other + ".json", true).catch(function(){}),
      W.jput(BASE + "/dmIndex/" + other + "/" + me() + ".json", true).catch(function(){})
    ]).then(function(){
      /* one centred line for the pair, never one per side: skip if the other side already wrote it */
      var pair = W.pairOf(me(), other);
      return W.jget(BASE + "/dm/" + pair + ".json").catch(function(){ return {}; }).then(function(v){
        var already = Object.keys(v || {}).some(function(k){ return v[k] && v[k].sys; });
        if (already) return null;
        return W.jpost(BASE + "/dm/" + pair + ".json", {from: me(), sys: 1, text: "اتعرفتوا في محادثة مجهولة", ts: Date.now()}).catch(function(){});
      });
    }).then(function(){
      closeAnon();
      A.holdLobby = false; lobbyDel();
      W.toast("بقت محادثة عادية ❤️");
      try { W.loadInbox(); } catch(e){}
      setTimeout(function(){ W.openDM(other); }, 600);
      /* leave the thread long enough for the other side to see converted and keep the chat too */
      setTimeout(function(){
        W.jdel(BASE + "/anonThread/" + tid + ".json").catch(function(){});
        W.jdel(BASE + "/anonIndex/" + me() + "/" + tid + ".json").catch(function(){});
      }, 6000);
    });
  }

  function cleanupThread(){
    if (!A.tid) return Promise.resolve();
    var tid = A.tid;
    return W.jdel(BASE + "/anonThread/" + tid + ".json").catch(function(){})
      .then(function(){ return W.jdel(BASE + "/anonIndex/" + me() + "/" + tid + ".json").catch(function(){}); });
  }

  function endAnon(msg){
    if (A.tick){ clearInterval(A.tick); A.tick = null; }
    cleanupThread();
    closeAnon();
    A.holdLobby = false; lobbyDel();
    if (msg) W.toast(msg);
  }
  function leaveAnon(){
    if (A.tid){
      W.jput(BASE + "/anonThread/" + A.tid + "/gone.json", true).catch(function(){});
      cleanupThread();
    }
    closeAnon();
    A.holdLobby = false; lobbyDel();
  }
  function closeAnon(){
    if (A.tick){ clearInterval(A.tick); A.tick = null; }
    var host = document.getElementById("anonChat");
    if (host) host.style.display = "none";
    A.tid = null;
    A.converting = false;
  }

  /* housekeeping: an index entry pointing at a thread that is gone or expired is dead weight */
  function tidy(){
    if (!me()) return;
    rget(BASE + "/anonIndex/" + me() + ".json").then(function(ix){
      if (!ix) return;
      Object.keys(ix).forEach(function(tid){
        rget(BASE + "/anonThread/" + tid + ".json").then(function(t){
          if (!t || t.gone || (t.endsAt && t.endsAt < now())) W.jdel(BASE + "/anonIndex/" + me() + "/" + tid + ".json").catch(function(){});
        });
      });
    });
  }

  P.openAnon = function(){
    if (!me()) return;
    tidy();
    if (A.tid){ openAnonChat(); return; }
    joinQueue();
  };
})();
