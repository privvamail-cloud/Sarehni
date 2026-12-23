/* parity4.js — group chats: create, members, roles, info, system messages, group bot replies */
(function(){
  var W = window.__W; if (!W) return;
  var ST = W.ST, BASE = W.BASE, P = window.__P = window.__P || {};
  var me = function(){ return ST.user; };
  P.groups = P.groups || {};
  function gurl(gid, child){ return BASE + "/groups/" + gid + (child ? "/" + child : "") + ".json"; }

  function esc(s){ return W.esc(s); }
  function nameOf(u){ return W.displayName(u) || u; }
  function membersOf(g){ return Object.keys((g && g.members) || {}); }
  function roleOf(g, u){ return ((g.members || {})[u] || {}).role || "member"; }
  function isAdminOf(g, u){ var r = roleOf(g, u); return r === "owner" || r === "admin"; }
  P.isGroupAdmin = isAdminOf;

  /* ---------- load my groups ---------- */
  P.loadGroups = function(){
    if (!me()) return Promise.resolve([]);
    return W.jget(BASE + "/groupIndex/" + me() + ".json").catch(function(){ return null; }).then(function(idx){
      if (!idx) return [];
      var gids = Object.keys(idx).slice(0, 60);
      if (!gids.length) return [];
      return Promise.all(gids.map(function(gid){
        return W.jget(gurl(gid)).catch(function(){ return null; }).then(function(g){ return g ? {gid:gid, g:g} : null; });
      })).then(function(list){
        var out = [];
        list.forEach(function(x){
          if (!x || !x.g) return;
          P.groups[x.gid] = x.g;
          out.push(x.gid);
        });
        P.myGids = out;
        setTimeout(function(){ if (P.addGroups) P.addGroups(); }, 0);
        return out;
      });
    }).catch(function(){ return []; });
  };

  function groupThread(gid){
    var g = P.groups[gid] || {};
    var msgs = msgsOf(gid);
    return {
      key:"g:" + gid, group:true, gid:gid, dm:false, anon:false,
      name:g.name || "مجموعة", icon:g.icon || "",
      fromUser:null, msgs:msgs, lastTs: msgs.length ? (msgs[msgs.length-1].ts || 0) : 0,
      pinned:false, unread:0,
      members:g.members || {}
    };
  }
  function msgsOf(gid){
    var g = P.groups[gid] || {};
    var v = g.msgs || {};
    var arr = Object.keys(v).map(function(k){ var m = v[k] || {}; m.id = k; return m; });
    arr.sort(function(a,b){ return (a.ts||0)-(b.ts||0); });
    return arr;
  }

  /* ---------- merge into the chat list ---------- */
  var merged = false;
  P.mergeGroups = function(){
    if (!me()) return;
    P.loadGroups().then(function(gids){
      if (!gids || !gids.length) return;
      ST.threads = (ST.threads || []).filter(function(t){ return !t.group; });
      gids.forEach(function(gid){ ST.threads.push(groupThread(gid)); });
      ST.threads.sort(function(a,b){ return (b.lastTs||0)-(a.lastTs||0); });
      try { W.renderList(); } catch(e){}
      setTimeout(function(){ if (P.refresh) P.refresh(); }, 60);
    });
  };
  setInterval(function(){ if (me() && ST.screen === "inbox" && !document.hidden) P.mergeGroups(); }, 6000);

  /* synchronous re-add of cached groups after the app rebuilds the thread list */
  P.addGroups = function(){
    if (!me() || !P.myGids || !P.myGids.length) return;
    var have = {};
    (ST.threads || []).forEach(function(t){ have[t.key] = 1; });
    var added = false;
    P.myGids.forEach(function(gid){
      if (have["g:" + gid]) return;
      ST.threads.push(groupThread(gid));
      added = true;
    });
    if (added){
      ST.threads.sort(function(a,b){ return (b.lastTs||0)-(a.lastTs||0); });
      try { W.renderList(); } catch(e){}
      setTimeout(function(){ if (P.refresh) P.refresh(); }, 50);
    }
  };

  /* ---------- avatar + row decoration for groups ---------- */
  var ib = document.getElementById("ibList");
  if (ib) new MutationObserver(function(){
    if (!P.myGids || !P.myGids.length) return;
    [].slice.call(ib.querySelectorAll('.crow[data-thread^="g:"]')).forEach(function(row){
      var gid = row.getAttribute("data-thread").slice(2);
      var g = P.groups[gid]; if (!g) return;
      var av = row.querySelector(".av");
      if (av && !av.getAttribute("data-gpainted")){
        av.setAttribute("data-gpainted", "1");
        if (g.icon){
          av.style.backgroundImage = 'url("' + g.icon + '")';
          av.style.backgroundSize = "cover";
          av.style.backgroundPosition = "center";
          av.textContent = "";
        } else {
          av.style.background = "#1DAA61"; av.style.color = "#fff";
          av.textContent = (g.name || "م").slice(0, 1);
        }
      }
      var nm = row.querySelector(".nm");
      if (nm && !nm.getAttribute("data-gname")){
        nm.setAttribute("data-gname", "1");
        nm.textContent = (g.name || "مجموعة") + " (" + membersOf(g).length + ")";
      }
    });
  }).observe(ib, {childList:true});

  /* ---------- render a group thread ---------- */
  /* one read per group: a group whose node is gone or refused used to re-enter this
     branch for ever (the loading flag was cleared before the retry), which left the
     chat spinning and fired a request every round trip */
  var gTried = {};
  P.renderGroup = function(t){
    var box = document.getElementById("chMsgs"); if (!box) return;
    var g = P.groups[t.gid] || {};
    if (!g.msgs && !gTried[t.gid] && !P.gLoading){
      gTried[t.gid] = 1;
      P.gLoading = true;
      W.jget(gurl(t.gid)).catch(function(){ return null; }).then(function(v){
        P.gLoading = false;
        if (v){ P.groups[t.gid] = v; t.msgs = msgsOf(t.gid); delete gTried[t.gid]; }
        P.renderGroup(t);
      });
      box.innerHTML = '<div class="spin" style="color:#54656f">بنجيب الرسايل…</div>';
      return;
    }
    if (!P.groups[t.gid] || !P.groups[t.gid].msgs){
      box.innerHTML = '<div class="chipday" style="background:#e9edef;color:#54656f">مش قادر أجيب رسايل المجموعة دي دلوقتي — ارجع وجرب تاني</div>';
      return;
    }
    t.msgs = msgsOf(t.gid);
    var h = "", lastDay = "", prevSide = null;
    if (!t.msgs.length) h = '<div class="chipday">ابدأ المحادثة — اكتب أول رسالة</div>';
    t.msgs.forEach(function(m){
      var day = W.dayLabel(m.ts || 0);
      if (day !== lastDay){ h += '<div class="chipday">' + esc(day) + '</div>'; lastDay = day; prevSide = null; }
      if (m.gone){
        h += '<div class="msg in" style="opacity:.7;font-style:italic">🚫 الرسالة دي اتحذفت</div>';
        prevSide = null; return;
      }
      if (m.sys){
        h += '<div class="chipday" style="background:#e9edef;color:#54656f">' + esc(m.text || "") + '</div>';
        prevSide = null; return;
      }
      var mine = m.from === me();
      var side = mine ? "out" : "in";
      var sender = mine ? "" : '<div class="sender">' + esc(nameOf(m.from)) + W.vb(m.from) + '</div>';
      var q = m.reply ? '<div class="qrep"><b>' + esc(m.reply.name || "") + '</b><span>' + esc(m.reply.text || "") + '</span></div>' : '';
      var react = (function(){
        var rx = m.rx || {}, counts = {}, order = [];
        Object.keys(rx).forEach(function(u){ var e = rx[u]; if (!e) return; if (!counts[e]){ counts[e] = 0; order.push(e); } counts[e]++; });
        return order.length ? '<span class="ract">' + esc(order.map(function(e){ return e + (counts[e] > 1 ? counts[e] : ""); }).join(" ")) + '</span>' : "";
      })();
      var tick = mine ? '<span class="tick">✓✓</span>' : "";
      var ed = m.editedAt ? '<span style="font-size:11px;opacity:.65;margin-inline-start:4px">تم التعديل</span>' : "";
      h += '<div class="msg ' + side + (react ? " hasreact" : "") + (prevSide === side ? "" : " tail") + '" data-msg="' + esc(m.id) + '">' +
        sender + q + (m.text ? esc(m.text) : "") +
        '<div class="mt">' + tick + '<span>' + esc(W.clockOf(m.ts)) + '</span>' + ed + '</div>' + react + '</div>';
      prevSide = side;
    });
    box.innerHTML = h;
    box.scrollTop = box.scrollHeight;
    if (P.decorate) setTimeout(P.decorate, 30);
  };

  P.liveGroup = function(t){
    if (document.hidden) return;
    W.jget(gurl(t.gid)).catch(function(){ return null; }).then(function(v){
      if (!v) return;
      var before = (P.groups[t.gid] && P.groups[t.gid].msgs) ? Object.keys(P.groups[t.gid].msgs).length : 0;
      P.groups[t.gid] = v;
      var after = Object.keys(v.msgs || {}).length;
      if (after !== before && ST.screen === "chat") P.renderGroup(t);
    });
  };

  /* ---------- send in a group ---------- */
  P.sendGroup = function(t){
    var inp = document.getElementById("chInput");
    var txt = (inp && inp.value || "").trim();
    if (!txt) return;
    var btn = document.getElementById("chSend");
    if (btn) btn.disabled = true;
    var body = {from:me(), text:txt, ts:Date.now()};
    if (ST.reply) body.reply = ST.reply;
    W.jpost(gurl(t.gid, "msgs"), body).then(function(){
      if (inp){ inp.value = ""; inp.style.height = "auto"; }
      ST.reply = null;
      var strip = document.getElementById("rplyStrip"); if (strip) strip.classList.add("hide");
      if (btn) btn.disabled = false;
      return W.jget(gurl(t.gid)).catch(function(){ return null; });
    }).then(function(v){
      if (v){ P.groups[t.gid] = v; P.renderGroup(t); }
      P.botReplyInGroup(t.gid, txt);
    }).catch(function(){
      if (btn) btn.disabled = false;
      W.toast("مبعتش، جرب تاني");
    });
  };

  /* ---------- group bot replies (bots that are members) ---------- */
  P.botReplyInGroup = function(gid, userText){
    var g = P.groups[gid] || {};
    var bots = membersOf(g).filter(function(u){ return P.isBot && P.isBot(u); });
    if (!bots.length || !P.botAnswer) return;
    bots.forEach(function(b){
      P.botAnswer(b, userText, {group:gid, from:me()}).then(function(ans){
        if (!ans) return;
        W.jpost(gurl(gid, "msgs"), {from:b, text:ans, ts:Date.now(), bot:1}).then(function(){
          return W.jget(gurl(gid)).catch(function(){ return null; });
        }).then(function(v){ if (v){ P.groups[gid] = v; if (ST.thread && ST.thread.gid === gid) P.renderGroup(ST.thread); } });
      });
    });
  };

  /* ---------- create a group ---------- */
  function peoplePicker(){
    var names = [];
    Object.keys(ST.contacts || {}).forEach(function(u){
      names.push({u:u, n:(ST.contacts[u] && ST.contacts[u].name) || nameOf(u)});
    });
    (ST.threads || []).forEach(function(t){
      if (t.dm && t.other && !names.some(function(x){ return x.u === t.other; })) names.push({u:t.other, n:nameOf(t.other)});
    });
    Object.keys(P.bots || {}).forEach(function(b){
      if (!names.some(function(x){ return x.u === b; })) names.push({u:b, n:(P.bots[b] && P.bots[b].name) || b, bot:true});
    });
    return names;
  }
  P.openCreateGroup = function(){
    var list = peoplePicker();
    var h = '<div style="padding:0 4px 10px">' +
      '<input id="grpName" placeholder="اسم المجموعة" style="width:100%;box-sizing:border-box;border:1px solid #d0d7de;border-radius:10px;padding:10px;font:inherit;font-size:15px;margin-bottom:10px" />' +
      '<div style="font-size:13px;color:var(--dim);margin:6px 0">اختار الأعضاء</div>' +
      '<div id="grpPick" style="max-height:240px;overflow:auto">' +
      (list.length ? list.map(function(x){
        return '<label style="display:flex;align-items:center;gap:10px;padding:8px 4px;border-bottom:1px solid rgba(0,0,0,.06)">' +
          '<input type="checkbox" data-gm="' + esc(x.u) + '" style="width:18px;height:18px" />' +
          '<span style="flex:1;font-size:15px">' + esc(x.n || x.u) + (x.bot ? ' <span style="font-size:11px;background:#1DAA61;color:#fff;border-radius:6px;padding:1px 5px">بوت</span>' : '') + '</span>' +
          '<span style="color:var(--dim);font-size:12px">@' + esc(x.u) + '</span></label>';
      }).join("") : '<div style="color:var(--dim);font-size:14px;padding:8px">مفيش جهات اتصال لسه — ضيف حد من شاشة جهة الاتصال الأول.</div>') +
      '</div>' +
      '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px">' +
      '<button class="sbtn" id="grpCancel" style="width:auto;padding:8px 16px">إلغاء</button>' +
      '<button class="sbtn" id="grpCreate" style="width:auto;padding:8px 16px;background:#1DAA61;color:#fff">إنشاء</button></div></div>';
    document.getElementById("msgSheetT").textContent = "مجموعة جديدة";
    document.getElementById("msgSheetBody").innerHTML = h;
    W.openSheet("msgSheet");
    document.getElementById("grpCancel").onclick = function(){ W.closeSheets(); };
    document.getElementById("grpCreate").onclick = function(){
      var nm = (document.getElementById("grpName").value || "").trim();
      if (!nm){ W.toast("اكتب اسم المجموعة"); return; }
      var picked = [].slice.call(document.querySelectorAll("[data-gm]")).filter(function(c){ return c.checked; }).map(function(c){ return c.getAttribute("data-gm"); });
      if (!picked.length){ W.toast("اختار عضو واحد على الأقل"); return; }
      W.closeSheets();
      P.createGroup(nm, picked);
    };
  };
  P.createGroup = function(nm, members){
    var gid = "g" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    var mem = {};
    mem[me()] = {role:"owner", joinedAt:Date.now()};
    members.forEach(function(u){ mem[u] = {role:"member", joinedAt:Date.now()}; });
    var g = {name:nm, owner:me(), createdAt:Date.now(), members:mem, icon:""};
    W.jput(gurl(gid), g).then(function(){
      return Promise.all([me()].concat(members).map(function(u){
        return W.jput(BASE + "/groupIndex/" + u + "/" + gid + ".json", 1).catch(function(){});
      }));
    }).then(function(){
      return W.jpost(gurl(gid, "msgs"), {from:me(), sys:1, text:"أنشأ " + nameOf(me()) + " المجموعة «" + nm + "»", ts:Date.now()});
    }).then(function(){
      P.groups[gid] = g;
      return W.loadInbox ? W.loadInbox() : null;
    }).then(function(){
      P.mergeGroups();
      setTimeout(function(){
        var t = null;
        (ST.threads || []).forEach(function(x){ if (x.gid === gid) t = x; });
        if (t) W.openChat(t.key);
      }, 700);
      W.toast("اتعملت المجموعة ✅");
    }).catch(function(){ W.toast("مقدرتش أعمل المجموعة — القواعد لسه مش منشورة"); });
  };

  /* ---------- group info screen ---------- */
  P.openGroupInfo = function(gid){
    var g = P.groups[gid]; if (!g) return;
    var adm = isAdminOf(g, me());
    var mem = membersOf(g);
    var h = '<div style="text-align:center;padding:4px 0 12px">' +
      '<div style="width:74px;height:74px;border-radius:50%;margin:0 auto 8px;background:#1DAA61;color:#fff;display:flex;align-items:center;justify-content:center;font-size:30px;' +
      (g.icon ? 'background-image:url(' + g.icon + ');background-size:cover;background-position:center' : '') + '">' + (g.icon ? "" : esc((g.name || "م").slice(0,1))) + '</div>' +
      '<div style="font-size:18px;font-weight:700">' + esc(g.name || "مجموعة") + '</div>' +
      '<div style="font-size:13px;color:var(--dim)">' + mem.length + ' عضو</div></div>';
    h += '<div style="font-size:13px;color:var(--dim);margin:6px 0 4px">الأعضاء</div>';
    h += mem.map(function(u){
      var r = roleOf(g, u);
      var lbl = r === "owner" ? "المالك" : (r === "admin" ? "مشرف" : "عضو");
      var isBot = P.isBot && P.isBot(u);
      return '<div style="display:flex;align-items:center;gap:8px;padding:8px 2px;border-bottom:1px solid rgba(0,0,0,.06);flex-wrap:wrap">' +
        '<div style="flex:1;min-width:0"><div style="font-size:15px">' + esc(nameOf(u)) + (isBot ? ' <span style="font-size:11px;background:#1DAA61;color:#fff;border-radius:6px;padding:1px 5px">بوت</span>' : W.vb(u)) + '</div>' +
        '<div style="font-size:12px;color:var(--dim);direction:ltr;text-align:right">@' + esc(u) + ' · ' + lbl + '</div></div>' +
        (adm && r !== "owner" ? '<button class="sbtn" data-grole="' + esc(u) + '" style="width:auto;padding:5px 10px;font-size:12px">' + (r === "admin" ? "شيل الإشراف" : "خليه مشرف") + '</button>' : '') +
        (adm && u !== me() ? '<button class="sbtn danger" data-gkick="' + esc(u) + '" style="width:auto;padding:5px 10px;font-size:12px">طرد</button>' : '') +
        '</div>';
    }).join("");
    if (adm){
      h += '<div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">' +
        '<button class="sbtn" data-grename="1" style="width:auto;padding:8px 14px">تغيير الاسم</button>' +
        '<button class="sbtn" data-gicon="1" style="width:auto;padding:8px 14px">صورة المجموعة</button>' +
        '<button class="sbtn" data-gadd="1" style="width:auto;padding:8px 14px">إضافة أعضاء</button></div>';
    }
    h += '<div style="margin-top:12px"><button class="sbtn danger" data-gleave="1">خروج من المجموعة</button></div>';
    document.getElementById("msgSheetT").textContent = "معلومات المجموعة";
    /* the rows have no side padding of their own, so long names and the action buttons
       ran off the right edge and were cut */
    document.getElementById("msgSheetBody").innerHTML = '<div style="padding:0 14px 10px">' + h + '</div>';
    W.openSheet("msgSheet");
    P.infoGid = gid;
    bindInfo();
  };

  function sysMsg(gid, text){
    return W.jpost(gurl(gid, "msgs"), {from:me(), sys:1, text:text, ts:Date.now()});
  }
  function reload(gid, cb){
    return W.jget(gurl(gid)).catch(function(){ return null; }).then(function(v){
      if (v) P.groups[gid] = v;
      /* a new name or picture has to reach the open chat header and the inbox row,
         not only the sheet that shows it */
      if (v && !v.error){
        (ST.threads || []).forEach(function(t){ if (t.key === "g:" + gid){ if (v.name) t.name = v.name; if (v.icon !== undefined) t.icon = v.icon; } });
        if (ST.thread && ST.thread.gid === gid){
          if (v.name) ST.thread.name = v.name;
          var cn = document.getElementById("chName");
          if (cn && v.name) cn.textContent = v.name;
        }
      }
      if (cb) cb();
      if (ST.thread && ST.thread.gid === gid) P.renderGroup(ST.thread);
    });
  }

  function bindInfo(){
    var body = document.getElementById("msgSheetBody"); if (!body || body.__ginfoBound) return;
    /* the sheet body is reused by every screen: a flag on the element keeps exactly one
       delegated listener, while the old attribute dance re-bound it and made every tap
       (promote, kick, rename) run twice and cancel itself out */
    body.__ginfoBound = 1;
    body.addEventListener("click", function(ev){
      var gid = P.infoGid; if (!gid) return;
      var g = P.groups[gid] || {};
      var b = ev.target.closest ? ev.target.closest("[data-grole],[data-gkick],[data-grename],[data-gicon],[data-gadd],[data-gleave]") : null;
      if (!b) return;
      var u = b.getAttribute("data-grole");
      if (u){
        var cur = roleOf(g, u);
        W.jput(BASE + "/groups/" + gid + "/members/" + u + "/role.json", cur === "admin" ? "member" : "admin").then(function(){
          return sysMsg(gid, cur === "admin" ? ("شال " + nameOf(me()) + " إشراف " + nameOf(u)) : ("خلّى " + nameOf(me()) + " " + nameOf(u) + " مشرف"));
        }).then(function(){ return reload(gid, function(){ P.openGroupInfo(gid); }); });
        return;
      }
      var k = b.getAttribute("data-gkick");
      if (k){
        W.askConfirm("تطرد " + nameOf(k) + " من المجموعة؟", function(){
          W.jdel(BASE + "/groups/" + gid + "/members/" + k + ".json").then(function(){
            return W.jdel(BASE + "/groupIndex/" + k + "/" + gid + ".json").catch(function(){});
          }).then(function(){ return sysMsg(gid, "طرد " + nameOf(me()) + " " + nameOf(k) + " من المجموعة"); })
            .then(function(){ return reload(gid, function(){ P.openGroupInfo(gid); }); });
        }, true);
        return;
      }
      if (b.getAttribute("data-grename")){
        /* a native prompt() is blocked in app webviews and looks nothing like the rest of
           the app, so the new name is typed into the same sheet */
        document.getElementById("msgSheetT").textContent = "اسم المجموعة";
        document.getElementById("msgSheetBody").innerHTML =
          '<div style="padding:2px 0 10px">' +
          '<input id="gRenInp" value="' + esc(g.name || "") + '" autocomplete="off" ' +
          'style="width:100%;box-sizing:border-box;border:1px solid #d0d7de;border-radius:10px;padding:9px 10px;font:inherit" />' +
          '<div id="gRenErr" style="font-size:12.5px;color:#e53935;margin-top:6px"></div>' +
          '<button class="sbtn" id="gRenGo" style="margin-top:8px">حفظ</button></div>';
        var saveName = function(){
          var inp = document.getElementById("gRenInp"), err = document.getElementById("gRenErr");
          var nm = (inp && inp.value || "").trim();
          if (err) err.textContent = "";
          if (!nm){ if (err) err.textContent = "اكتب اسم للمجموعة"; return; }
          if (nm === (g.name || "")){ P.openGroupInfo(gid); return; }
          if (nm.length > 40){ if (err) err.textContent = "الاسم طويل أوي"; return; }
          var go = document.getElementById("gRenGo"); if (go) go.disabled = true;
          W.jput(BASE + "/groups/" + gid + "/name.json", nm).then(function(v){
            if (v && v.error){ if (err) err.textContent = "مقدرتش أحفظ الاسم"; if (go) go.disabled = false; return; }
            return sysMsg(gid, "غيّر " + nameOf(me()) + " اسم المجموعة لـ «" + nm + "»").catch(function(){})
              .then(function(){ reload(gid, function(){ P.openGroupInfo(gid); W.loadInbox(); W.toast("اتغير الاسم"); }); });
          });
        };
        var rgo = document.getElementById("gRenGo"); if (rgo) rgo.onclick = saveName;
        var rin = document.getElementById("gRenInp");
        if (rin){
          rin.addEventListener("keydown", function(ev){ if (ev.key === "Enter"){ ev.preventDefault(); saveName(); } });
          setTimeout(function(){ try{ rin.focus(); rin.select(); }catch(e){} }, 120);
        }
        return;
      }
      if (b.getAttribute("data-gicon")){
        var inp = document.createElement("input");
        inp.type = "file"; inp.accept = "image/*";
        inp.onchange = function(){
          var f = inp.files && inp.files[0]; if (!f) return;
          var rd = new FileReader();
          rd.onload = function(){
            var img = new Image();
            img.onload = function(){
              var c = document.createElement("canvas");
              var s = Math.min(1, 220 / Math.max(img.width, img.height));
              c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
              c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
              var data = c.toDataURL("image/jpeg", 0.72);
              W.jput(BASE + "/groups/" + gid + "/icon.json", data).then(function(){
                return reload(gid, function(){ P.openGroupInfo(gid); W.loadInbox(); });
              });
            };
            img.src = rd.result;
          };
          rd.readAsDataURL(f);
        };
        inp.click();
        return;
      }
      if (b.getAttribute("data-gadd")){
        var cand = peoplePicker().filter(function(x){ return !membersOf(g).some(function(m){ return m === x.u; }); });
        /* always offer adding by username: the picker only knows people you already chat with */
        var byName = '<div style="padding:0 2px 10px">' +
          '<input id="gAddUser" placeholder="اسم المستخدم" autocomplete="off" style="width:100%;box-sizing:border-box;border:1px solid #d0d7de;border-radius:10px;padding:9px 10px;font:inherit;direction:ltr;text-align:right" />' +
          '<button class="sbtn" id="gAddGo" style="margin-top:6px">إضافة بالاسم</button>' +
          '<div id="gAddErr" style="font-size:12.5px;color:#e53935;margin-top:6px"></div></div>';
        var hh = byName + '<div style="max-height:300px;overflow:auto">' + cand.map(function(x){
          return '<button class="sbtn" data-gaddone="' + esc(x.u) + '">' + esc(x.n || x.u) + ' <span style="color:var(--dim);font-size:12px">@' + esc(x.u) + '</span></button>';
        }).join("") + '</div>';
        document.getElementById("msgSheetT").textContent = "إضافة أعضاء";
        document.getElementById("msgSheetBody").innerHTML = hh;
        var addByUser = function(){
          var inp = document.getElementById("gAddUser"), err = document.getElementById("gAddErr");
          var u = (inp && inp.value || "").trim().toLowerCase().replace(/^@/, "");
          if (err) err.textContent = "";
          if (!/^[a-z0-9_]{3,20}$/.test(u)){ if (err) err.textContent = "اسم المستخدم مش صحيح"; return; }
          if (membersOf(g).indexOf(u) >= 0){ if (err) err.textContent = "العضو ده موجود في المجموعة"; return; }
          W.jget(BASE + "/users/" + u + ".json").catch(function(){ return null; }).then(function(prof){
            if (!prof || prof.error){ if (err) err.textContent = "مفيش حساب بالاسم ده"; return; }
            /* their privacy choice is a real no, not a hint */
            if (prof.privacy && prof.privacy.groups === false){ if (err) err.textContent = "الحساب ده مش بيقبل إضافة للمجموعات"; return; }
            return W.jput(BASE + "/groups/" + gid + "/members/" + u + ".json", {role:"member", joinedAt:Date.now()}).then(function(v){
              if (v && v.error){ if (err) err.textContent = "مقدرتش أضيفه"; return; }
              return W.jput(BASE + "/groupIndex/" + u + "/" + gid + ".json", 1).catch(function(){})
                .then(function(){ return sysMsg(gid, "ضاف " + nameOf(me()) + " " + nameOf(u) + " للمجموعة").catch(function(){}); })
                .then(function(){ W.toast("اتضاف " + nameOf(u)); reload(gid, function(){ P.openGroupInfo(gid); }); });
            });
          });
        };
        var goBtn = document.getElementById("gAddGo");
        if (goBtn) goBtn.onclick = addByUser;
        var nameInp = document.getElementById("gAddUser");
        if (nameInp) nameInp.addEventListener("keydown", function(ev){ if (ev.key === "Enter"){ ev.preventDefault(); addByUser(); } });
        var addHandler = function(ev2){
          var bb = ev2.target.closest ? ev2.target.closest("[data-gaddone]") : null;
          if (!bb) return;
          var who = bb.getAttribute("data-gaddone");
          body.removeEventListener("click", addHandler);
          W.jput(BASE + "/groups/" + gid + "/members/" + who + ".json", {role:"member", joinedAt:Date.now()}).then(function(){
            return W.jput(BASE + "/groupIndex/" + who + "/" + gid + ".json", 1).catch(function(){});
          }).then(function(){ return sysMsg(gid, "ضاف " + nameOf(me()) + " " + nameOf(who) + " للمجموعة"); })
            .then(function(){ return reload(gid, function(){ P.openGroupInfo(gid); }); });
        };
        body.addEventListener("click", addHandler);
        return;
      }
      if (b.getAttribute("data-gleave")){
        W.askConfirm("تخرج من المجموعة؟", function(){
          W.jdel(BASE + "/groups/" + gid + "/members/" + me() + ".json").then(function(v){
            /* the rules only let an owner or an admin change the member list: never claim a leave that did not happen */
            if (v && v.error){
              W.toast("مقدرتش أخرج: القواعد بتسمح للمالك أو الأدمن بس يعدّلوا الأعضاء");
              return;
            }
            return W.jdel(BASE + "/groupIndex/" + me() + "/" + gid + ".json").catch(function(){})
              .then(function(){ return sysMsg(gid, "خرج " + nameOf(me()) + " من المجموعة").catch(function(){}); })
              .then(function(){
                ST.threads = (ST.threads || []).filter(function(t){ return t.key !== "g:" + gid; });
                ST.thread = null; W.show("inbox"); W.loadInbox(); W.toast("خرجت من المجموعة");
              });
          }).catch(function(){ W.toast("مبعتش، جرب تاني"); });
        }, true);
      }
    });
  }

  /* ---------- header menu for groups ---------- */
  var chMenuBtn = document.getElementById("chMenu");
  if (chMenuBtn) chMenuBtn.addEventListener("click", function(ev){
    var t = ST.thread;
    if (!t || !t.group) return;
    ev.stopPropagation(); ev.preventDefault();
    var pr = (P.prefs || {})["g:" + t.gid] || {};
    var h = '<button class="sbtn" data-ginfo="1">معلومات المجموعة</button>' +
      '<button class="sbtn" data-gsearch="1">بحث في المحادثة</button>' +
      '<button class="sbtn" data-gmute="1">' + (pr.m ? "إلغاء كتم الإشعارات" : "كتم الإشعارات") + '</button>' +
      '<button class="sbtn" data-garch="1">' + (pr.a ? "إلغاء الأرشفة" : "أرشفة") + '</button>' +
      '<button class="sbtn danger" data-gleave2="1">خروج من المجموعة</button>';
    document.getElementById("msgSheetT").textContent = t.name || "مجموعة";
    document.getElementById("msgSheetBody").innerHTML = h;
    W.openSheet("msgSheet");
    P.menuGid = t.gid;
  }, true);

  var bodyEl = document.getElementById("msgSheetBody");
  if (bodyEl) bodyEl.addEventListener("click", function(ev){
    var b = ev.target.closest ? ev.target.closest("[data-ginfo],[data-gsearch],[data-gmute],[data-garch],[data-gleave2]") : null;
    if (!b) return;
    var gid = P.menuGid; if (!gid) return;
    if (b.getAttribute("data-ginfo")){ W.closeSheets(); P.openGroupInfo(gid); return; }
    if (b.getAttribute("data-gsearch")){ W.closeSheets(); if (P.openSearch) P.openSearch(); return; }
    if (b.getAttribute("data-gmute")){
      W.closeSheets();
      var pr = (P.prefs || {})["g:" + gid] || {};
      P.savePref("g:" + gid, {m: pr.m ? null : 1});
      W.toast(pr.m ? "الإشعارات رجعت" : "اتكتمت الإشعارات 🔕");
      return;
    }
    if (b.getAttribute("data-garch")){
      W.closeSheets();
      var pr2 = (P.prefs || {})["g:" + gid] || {};
      P.savePref("g:" + gid, {a: pr2.a ? null : 1});
      W.toast(pr2.a ? "رجعت للقائمة" : "اتأرشفت");
      return;
    }
    if (b.getAttribute("data-gleave2")){ W.closeSheets(); P.openGroupInfo(gid); }
  });

  /* new-chat sheet: offer "مجموعة جديدة" at the top */
  setInterval(function(){
    var sheet = document.getElementById("newSheet");
    if (!sheet || document.getElementById("grpNewBtn")) return;
    var b = document.createElement("button");
    b.className = "sbtn"; b.id = "grpNewBtn"; b.textContent = "مجموعة جديدة";
    b.style.cssText = "background:#e7f8ee;color:#0b7a43;font-weight:600";
    b.onclick = function(){ W.closeSheets(); P.openCreateGroup(); };
    var first = sheet.querySelector(".sbtn, .shT");
    if (first && first.parentNode) first.parentNode.insertBefore(b, first.nextSibling);
  }, 2000);
})();
