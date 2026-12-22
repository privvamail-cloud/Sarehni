/* parity17.js — «تواصل مع مجهول»: random anonymous chat with a 3-minute limit and a mutual heart */
(function(){
  var W = window.__W; if (!W) return;
  var ST = W.ST, BASE = W.BASE, P = window.__P = window.__P || {};
  var me = function(){ return ST.user; };
  function esc(s){ return W.esc(s); }
  var A = {waiting:false, tid:null, poll:null, offset:0, hearted:false, endsAt:0, other:null, tick:null};

  /* ---------- server time ---------- */
  function serverNow(){
    return W.jput(BASE + "/anonLobby/" + me() + "/at.json", {".sv":"timestamp"}).then(function(v){
      var t = (typeof v === "number") ? v : (v && v.at) || 0;
      if (t){ A.offset = t - Date.now(); }
      return Date.now() + A.offset;
    }).catch(function(){ return Date.now() + A.offset; });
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
    serverNow().then(function(){
      return W.jput(BASE + "/anonLobby/" + me() + ".json", {at: Date.now() + A.offset, name: (ST.me && ST.me.name) || me()});
    }).catch(function(){});
    if (A.poll) clearInterval(A.poll);
    A.poll = setInterval(scan, 2200);
    scan();
  }
  function stopWaiting(){
    A.waiting = false;
    if (A.poll){ clearInterval(A.poll); A.poll = null; }
    hideWaiting();
    W.jdel(BASE + "/anonLobby/" + me() + ".json").catch(function(){});
  }
  function scan(){
    if (!A.waiting) return;
    W.jget(BASE + "/anonLobby.json").catch(function(){ return null; }).then(function(lobby){
      if (!lobby || !A.waiting) return;
      var others = Object.keys(lobby).filter(function(u){ return u !== me(); });
      if (!others.length) return;
      others.sort(function(a, b){ return ((lobby[a] && lobby[a].at) || 0) - ((lobby[b] && lobby[b].at) || 0); });
      var other = others[0];
      var key = [me(), other].sort().join("__");
      /* atomic claim: the rules only allow a create, so a second racer is refused */
      W.jput(BASE + "/anonPair/" + key + ".json", {a: me(), b: other, at: Date.now() + A.offset}).then(function(){
        return makeThread(key, other);
      }).catch(function(){
        /* lost the race: look for the winner's thread */
        W.jget(BASE + "/anonPair/" + key + ".json").catch(function(){ return null; }).then(function(pair){
          if (pair && pair.tid) enterThread(pair.tid, other);
        });
      });
    });
  }
  function makeThread(key, other){
    var tid = "t" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    var ends = Date.now() + A.offset + 180000;
    return W.jput(BASE + "/anonThread/" + tid + ".json", {a: me(), b: other, at: Date.now() + A.offset, endsAt: ends})
      .then(function(){ return W.jput(BASE + "/anonPair/" + key + "/tid.json", tid).catch(function(){}); })
      .then(function(){
        return Promise.all([
          W.jput(BASE + "/anonIndex/" + me() + "/" + tid + ".json", 1).catch(function(){}),
          W.jput(BASE + "/anonIndex/" + other + "/" + tid + ".json", 1).catch(function(){})
        ]);
      })
      .then(function(){ return W.jdel(BASE + "/anonLobby/" + me() + ".json").catch(function(){}); })
      .then(function(){ enterThread(tid, other, true); });
  }

  /* ---------- the anonymous conversation ---------- */
  function enterThread(tid, other, mine){
    A.waiting = false;
    if (A.poll){ clearInterval(A.poll); A.poll = null; }
    hideWaiting();
    A.tid = tid; A.other = other; A.hearted = false;
    W.jget(BASE + "/anonThread/" + tid + ".json").catch(function(){ return null; }).then(function(t){
      if (!t){ W.toast("المحادثة خلصت"); return; }
      A.endsAt = t.endsAt || (Date.now() + 180000);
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
      var left = Math.max(0, A.endsAt - (Date.now() + A.offset));
      var m = Math.floor(left / 60000), s = Math.floor((left % 60000) / 1000);
      var el = document.getElementById("anonTimer");
      if (el) el.textContent = m + ":" + (s < 10 ? "0" : "") + s;
      if (left <= 0) endAnon("انتهى الوقت — المحادثة اتمسحت");
    }, 1500);
  }

  function loadAnon(){
    if (!A.tid) return;
    W.jget(BASE + "/anonThread/" + A.tid + ".json").catch(function(){ return null; }).then(function(t){
      if (!t){ endAnon("المحادثة انتهت"); return; }
      if (t.gone){ endAnon("المحادثة اتمسحت"); return; }
      if (t.endsAt) A.endsAt = t.endsAt;
      var hearts = t.hearts || {};
      var hb = document.getElementById("anonHeart");
      if (hb) hb.textContent = hearts[me()] ? "❤️" : "🤍";
      if (hearts[me()] && hearts[A.other] && !t.converted){
        convert(t);
        return;
      }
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
    W.jpost(BASE + "/anonThread/" + A.tid + "/msgs.json", {from: me(), text: txt, ts: Date.now() + A.offset})
      .then(loadAnon).catch(function(){ W.toast("مبعتتش، جرب تاني"); });
  }

  function pressHeart(){
    if (!A.tid) return;
    W.jput(BASE + "/anonThread/" + A.tid + "/hearts/" + me() + ".json", 1).then(function(){
      W.toast("لو الطرف التاني داس كمان، المحادثة تبقى عادية");
      loadAnon();
    }).catch(function(){ W.toast("مقدرتش أسجل الإعجاب"); });
  }

  /* both pressed: turn it into a normal chat with the real accounts */
  function convert(t){
    W.jput(BASE + "/anonThread/" + A.tid + "/converted.json", true).catch(function(){});
    var other = (t.a === me()) ? t.b : t.a;
    Promise.all([
      W.jput(BASE + "/dmIndex/" + me() + "/" + other + ".json", true).catch(function(){}),
      W.jput(BASE + "/dmIndex/" + other + "/" + me() + ".json", true).catch(function(){})
    ]).then(function(){
      return W.jpost(BASE + "/dm/" + W.pairOf(me(), other) + ".json", {from: me(), sys: 1, text: "اتعرفتوا في محادثة مجهولة", ts: Date.now()}).catch(function(){});
    }).then(function(){
      cleanupThread();
      closeAnon();
      W.toast("بقت محادثة عادية ❤️");
      try { W.loadInbox(); } catch(e){}
      setTimeout(function(){ W.openDM(other); }, 600);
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
    if (msg) W.toast(msg);
  }
  function leaveAnon(){
    if (A.tid){
      W.jput(BASE + "/anonThread/" + A.tid + "/gone.json", true).catch(function(){});
      cleanupThread();
    }
    closeAnon();
  }
  function closeAnon(){
    if (A.tick){ clearInterval(A.tick); A.tick = null; }
    var host = document.getElementById("anonChat");
    if (host) host.style.display = "none";
    A.tid = null;
  }

  P.openAnon = function(){
    if (!me()) return;
    if (A.tid){ openAnonChat(); return; }
    joinQueue();
  };
})();
