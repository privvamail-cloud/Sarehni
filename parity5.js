/* parity5.js — bot accounts: directory, badge, rule-based replies, owner log */
(function(){
  var W = window.__W; if (!W) return;
  var ST = W.ST, BASE = W.BASE, P = window.__P = window.__P || {};
  var me = function(){ return ST.user; };
  P.bots = P.bots || {};
  P.isBot = function(u){ return !!(u && P.bots[u]); };

  /* ---------- load the bot directory ---------- */
  function injectUsers(){
    Object.keys(P.bots).forEach(function(b){
      var cfg = P.bots[b] || {};
      ST.users = ST.users || {};
      ST.users[b] = {name:cfg.name || b, avatar:cfg.avatar || "", bot:true, verified:!!cfg.verified, about:cfg.about || "حساب بوت"};
    });
  }
  P.loadBots = function(){
    return W.jget(BASE + "/bots.json").catch(function(){ return null; }).then(function(v){
      P.bots = v || {};
      injectUsers();
      return P.bots;
    });
  };
  setInterval(function(){ if (me()) P.loadBots(); }, 20000);
  setTimeout(function(){ if (me()) P.loadBots(); }, 2500);

  /* keep injected bot identities alive when the app refreshes the user table */
  var usersTick = setInterval(injectUsers, 4000);

  /* ---------- bot badge on rows and in chat ---------- */
  function tag(el){
    if (!el || el.getAttribute("data-btag")) return;
    el.setAttribute("data-btag", "1");
    var b = document.createElement("span");
    b.textContent = "بوت";
    b.style.cssText = "font-size:10px;background:#1DAA61;color:#fff;border-radius:5px;padding:1px 5px;margin-inline-start:5px;vertical-align:middle";
    el.appendChild(b);
  }
  var ib = document.getElementById("ibList");
  if (ib) new MutationObserver(function(){
    [].slice.call(ib.querySelectorAll('.crow[data-thread^="d:"]')).forEach(function(row){
      var u = row.getAttribute("data-thread").slice(2);
      if (P.isBot(u)){ var nm = row.querySelector(".nm"); if (nm) tag(nm); }
    });
  }).observe(ib, {childList:true});

  /* ---------- answering ---------- */
  function pick(cfg, text){
    var t = String(text || "").trim().toLowerCase();
    var rules = cfg.rules || {};
    var keys = Object.keys(rules);
    for (var i = 0; i < keys.length; i++){
      var k = String(keys[i] || "").trim().toLowerCase();
      if (!k) continue;
      if (t.indexOf(k) >= 0){
        var r = rules[keys[i]];
        return typeof r === "string" ? r : ((r && (r.answer || r.text)) || "");
      }
    }
    return null;
  }
  P.botAnswer = function(botU, text, ctx){
    var cfg = P.bots[botU] || {};
    if (cfg.enabled === false) return Promise.resolve(null);
    var inGroup = !!(ctx && ctx.group);
    var mentioned = false;
    if (inGroup){
      var low = String(text || "").toLowerCase();
      mentioned = low.indexOf("@" + String(botU).toLowerCase()) >= 0 ||
                  (cfg.name && low.indexOf(String(cfg.name).toLowerCase()) >= 0);
    }
    var ans = pick(cfg, text);
    if (inGroup && !ans && !mentioned) return Promise.resolve(null);
    if (!ans && cfg.menu && cfg.menu.length){
      var t = String(text || "").trim();
      var hit = cfg.menu.filter(function(m){ return String((m && (m.label || m.key)) || "").trim() === t; })[0];
      if (hit) ans = hit.answer || hit.text || "";
    }
    if (!ans){
      var isFirst = !!(ctx && ctx.first);
      if (inGroup){
        ans = cfg.greeting || "";
        if (!mentioned) return Promise.resolve(null);
      } else {
        ans = (isFirst && cfg.greeting) ? cfg.greeting : (cfg.fallback || cfg.greeting || "");
      }
    }
    if (!ans) return Promise.resolve(null);
    if (cfg.menu && cfg.menu.length && !ctx.disableMenu){
      var lines = cfg.menu.map(function(m, i){ return (i + 1) + ") " + (m.label || m.key || ""); }).filter(Boolean);
      if (lines.length) ans = ans + "\n\n" + lines.join("\n");
    }
    return Promise.resolve(ans);
  };

  function logBot(botU, pairKey, payload){
    W.jpost(BASE + "/botLog/" + botU + "/" + pairKey + ".json", payload).catch(function(){});
  }

  /* ---------- reply when a user messages a bot (1:1) ---------- */
  var seenReplyFor = {};
  function maybeReply(){
    var t = ST.thread;
    if (!t || !t.dm || !P.isBot(t.other) || !me()) return;
    var msgs = t.msgs || [];
    if (!msgs.length) return;
    var last = msgs[msgs.length - 1];
    if (!last || last.from !== me()) return;
    if (seenReplyFor[last.id]) return;
    seenReplyFor[last.id] = 1;
    var first = msgs.filter(function(m){ return m.from === me(); }).length === 1;
    var pairKey = W.pairOf(me(), t.other);
    logBot(t.other, pairKey, {from:me(), text:last.text || "", ts:last.ts || Date.now()});
    P.botAnswer(t.other, last.text || "", {first:first}).then(function(ans){
      if (!ans) return;
      return W.jpost(BASE + "/dm/" + pairKey + ".json", {from:t.other, text:ans, ts:Date.now(), bot:1}).then(function(){
        logBot(t.other, pairKey, {from:t.other, text:ans, ts:Date.now(), bot:1});
        return W.jget(BASE + "/dm/" + pairKey + ".json").catch(function(){ return null; });
      }).then(function(v){
        if (!v) return;
        var arr = Object.keys(v).map(function(k){ var m = v[k] || {}; m.id = k; return m; });
        arr.sort(function(a,b){ return (a.ts||0)-(b.ts||0); });
        t.msgs = arr;
        if (ST.screen === "chat" && ST.thread === t) P.renderGroup ? W.renderList() : null;
        var box = document.getElementById("chMsgs");
        if (box && ST.screen === "chat"){ try { W.loadInbox(true); } catch(e){} }
      });
    }).catch(function(){});
  }
  setInterval(maybeReply, 2500);
  var chBox = document.getElementById("chMsgs");
  if (chBox) new MutationObserver(function(){ setTimeout(maybeReply, 300); }).observe(chBox, {childList:true});

  /* ---------- bot profile: show the badge and a note in the contact screen ---------- */
  var ctName = document.getElementById("ctName");
  if (ctName) new MutationObserver(function(){
    var u = ST.ctUser; if (!u || !P.isBot(u)) return;
    var el = document.getElementById("ctName");
    if (el && !el.querySelector(".botpill")){
      var s = document.createElement("span");
      s.className = "botpill"; s.textContent = "بوت";
      s.style.cssText = "font-size:11px;background:#1DAA61;color:#fff;border-radius:6px;padding:1px 6px;margin-inline-start:6px;vertical-align:middle";
      el.appendChild(s);
    }
  }).observe(ctName, {childList:true});

  /* ---------- bot rows in the new-chat search ---------- */
  var findList = document.getElementById("findList");
  if (findList) new MutationObserver(function(){
    var q = (document.getElementById("findUser") && document.getElementById("findUser").value || "").trim().toLowerCase().replace(/^@/, "");
    if (!q || !Object.keys(P.bots).length) return;
    var hits = Object.keys(P.bots).filter(function(b){
      var cfg = P.bots[b] || {};
      return b.indexOf(q) === 0 || String(cfg.name || "").toLowerCase().indexOf(q) >= 0;
    });
    hits.forEach(function(b){
      if (findList.querySelector('[data-find="' + b + '"]')) return;
      var cfg = P.bots[b] || {};
      var row = document.createElement("div");
      row.className = "uprow"; row.setAttribute("data-find", b);
      row.innerHTML = '<div class="av" style="width:46px;height:46px;font-size:18px;background:#1DAA61;color:#fff;display:flex;align-items:center;justify-content:center">' +
        (cfg.avatar ? '<img src="' + W.esc(cfg.avatar) + '" style="width:100%;height:100%;object-fit:cover;border-radius:50%" />' : W.esc((cfg.name || b).slice(0,1))) + '</div>' +
        '<div style="flex:1;min-width:0"><div style="font-size:16px;font-weight:600;color:var(--txt)">' + W.esc(cfg.name || b) +
        ' <span style="font-size:10px;background:#1DAA61;color:#fff;border-radius:5px;padding:1px 5px">بوت</span></div>' +
        '<div style="font-size:13px;color:var(--dim);margin-top:2px;direction:ltr;text-align:right">@' + W.esc(b) + '</div></div>';
      findList.appendChild(row);
    });
  }).observe(findList, {childList:true});

  P.botLogPath = function(b){ return BASE + "/botLog/" + b; };
})();
