/* parity2.js — in-chat parity: search, unread divider, message menu, edit/star/forward/info */
(function(){
  var W = window.__W; if (!W) return;
  var ST = W.ST, BASE = W.BASE, P = window.__P = window.__P || {};
  var me = function(){ return ST.user; };
  function pair(){ return ST.thread && ST.thread.dm ? W.pairOf(me(), ST.thread.other) : null; }
  function dmUrl(mid, child){ return BASE + "/dm/" + pair() + "/" + mid + (child ? "/" + child : "") + ".json"; }
  function lsKey(k){ return "wasi_" + (me() || "") + "_" + k; }

  /* ---------- message lookup ---------- */
  function msgOf(mid){
    var t = ST.thread; if (!t) return null;
    var hit = null;
    (t.msgs || []).forEach(function(m){ if (m.id === mid) hit = m; });
    return hit;
  }

  /* ---------- decorate bubbles after every render ---------- */
  function linkify(el, text){
    el.innerHTML = W.esc(text).replace(/((https?:\/\/|www\.)[^\s<]+)/g, function(u){
      var href = u.indexOf("http") === 0 ? u : "https://" + u;
      return '<a href="' + href + '" target="_blank" rel="noopener" style="color:#027eb5;text-decoration:underline;word-break:break-all">' + u + '</a>';
    });
  }
  function decorate(){
    var box = document.getElementById("chMsgs"); if (!box || !ST.thread) return;
    var t = ST.thread;
    [].slice.call(box.querySelectorAll(".msg")).forEach(function(el){
      var mid = el.getAttribute("data-msg"); if (!mid) return;
      var m = msgOf(mid); if (!m) return;
      if (m.gone && !el.querySelector(".gonebox")){
        el.innerHTML = '<div class="gonebox" style="display:flex;align-items:center;gap:6px;opacity:.75;font-style:italic">🚫 الرسالة دي اتحذفت</div>';
        el.classList.add("isgone");
        return;
      }
      if (el.querySelector(".gonebox")) return;
      /* text: links + long text expansion + edited mark */
      var txt = m.text || "";
      var holder = el.querySelector(".txthold");
      if (!holder && txt){
        var textNodes = [].slice.call(el.childNodes).filter(function(n){ return n.nodeType === 3 && (n.nodeValue || "").trim(); });
        if (textNodes.length){
          holder = document.createElement("div");
          holder.className = "txthold";
          holder.style.whiteSpace = "pre-wrap";
          textNodes[0].parentNode.insertBefore(holder, textNodes[0]);
          textNodes.forEach(function(n){ holder.appendChild(document.createTextNode(n.nodeValue)); n.parentNode.removeChild(n); });
        }
      }
      if (holder){
        var old = holder.getAttribute("data-t");
        if (old !== txt){
          holder.setAttribute("data-t", txt);
          linkify(holder, txt);
          if (txt.length > 380 && !el.classList.contains("expanded")){
            holder.style.maxHeight = "108px"; holder.style.overflow = "hidden";
            if (!holder.querySelector(".morelnk")){
              var a = document.createElement("span");
              a.className = "morelnk";
              a.textContent = "قراءة المزيد";
              a.style.cssText = "display:block;color:#027eb5;font-size:13px;margin-top:4px;cursor:pointer";
              a.onclick = function(ev){ ev.stopPropagation(); el.classList.add("expanded"); holder.style.maxHeight = "none"; holder.style.overflow = "visible"; };
              holder.appendChild(a);
            }
          } else if (el.classList.contains("expanded")){
            holder.style.maxHeight = "none"; holder.style.overflow = "visible";
          }
        }
      }
      if (m.editedAt && !el.querySelector(".edtag")){
        var e = document.createElement("span");
        e.className = "edtag"; e.textContent = "تم التعديل";
        e.style.cssText = "font-size:11px;opacity:.65;margin-inline-start:4px";
        var mt = el.querySelector(".mt"); if (mt) mt.appendChild(e);
      }
      if (m.star && m.star[me()] && !el.querySelector(".sttag")){
        var s = document.createElement("span");
        s.className = "sttag"; s.textContent = " ⭐";
        s.style.cssText = "font-size:11px";
        var mt2 = el.querySelector(".mt"); if (mt2) mt2.appendChild(s);
      }
    });
  }
  var chBox = document.getElementById("chMsgs");
  if (chBox) new MutationObserver(function(){ setTimeout(decorate, 0); }).observe(chBox, {childList:true, subtree:true});

  /* ---------- unread divider + last read ---------- */
  function lastReadOf(o){
    var v = parseInt(localStorage.getItem(lsKey("lr_" + o)) || "0", 10);
    return isNaN(v) ? 0 : v;
  }
  function setLastRead(o, ts){ try { localStorage.setItem(lsKey("lr_" + o), String(ts)); } catch(e){} }
  function paintDivider(){
    var box = document.getElementById("chMsgs"); if (!box || !ST.thread || !ST.thread.dm) return;
    var old = box.querySelector(".undiv"); if (old) old.parentNode.removeChild(old);
    var cut = lastReadOf(ST.thread.other);
    if (!cut) return;
    var firstNew = null;
    [].slice.call(box.querySelectorAll(".msg")).forEach(function(el){
      if (firstNew) return;
      if (el.classList.contains("out")) return;          /* my own messages never start the divider */
      var m = msgOf(el.getAttribute("data-msg"));
      if (m && m.from !== me() && (m.ts || 0) > cut) firstNew = el;
    });
    if (!firstNew) return;
    var d = document.createElement("div");
    d.className = "undiv";
    d.textContent = "رسايل غير مقروءة";
    d.style.cssText = "text-align:center;font-size:12px;color:#54656f;background:#fff8e1;border-radius:8px;margin:8px 14px;padding:5px 0;font-weight:600";
    firstNew.parentNode.insertBefore(d, firstNew);
  }
  P.markChatRead = function(){
    var t = ST.thread; if (!t || !t.dm) return;
    var newest = 0;
    (t.msgs || []).forEach(function(m){ if (m.from !== me() && (m.ts || 0) > newest) newest = m.ts || 0; });
    if (!newest) return;
    var had = lastReadOf(t.other);
    setLastRead(t.other, newest);
    if (had !== newest) setTimeout(paintDivider, 0);   /* recompute on the write, not only on first paint */
  };
  var chatMo = new MutationObserver(function(){ setTimeout(function(){ paintDivider(); P.markChatRead(); decorate(); }, 30); });
  if (chBox) chatMo.observe(chBox, {childList:true});

  /* ---------- in-chat search ---------- */
  var srch = {open:false, hits:[], i:0};
  function buildSearch(){
    if (document.getElementById("chFind")) return;
    var chat = document.getElementById("chat"); if (!chat) return;
    var bar = document.createElement("div");
    bar.id = "chFind";
    bar.className = "chfind";
    bar.style.cssText = "display:none;align-items:center;gap:8px;padding:8px 12px;background:var(--panel2);border-bottom:1px solid rgba(0,0,0,.08)";
    bar.innerHTML = '<input id="chFindIn" placeholder="ابحث في المحادثة" style="flex:1;border:0;background:#fff;border-radius:18px;padding:8px 14px;font:inherit;font-size:14px;outline:none;min-width:0" />' +
      '<span id="chFindN" style="font-size:12px;color:var(--dim);min-width:44px;text-align:center">0/0</span>' +
      '<button class="hbtn" id="chFindPrev" aria-label="السابق">▲</button>' +
      '<button class="hbtn" id="chFindNext" aria-label="التالي">▼</button>' +
      '<button class="hbtn" id="chFindX" aria-label="إغلاق">✕</button>';
    var msgs = document.getElementById("chMsgs");
    chat.insertBefore(bar, msgs);
    bar.querySelector("#chFindX").onclick = function(){ closeSearch(); };
    bar.querySelector("#chFindNext").onclick = function(){ step(1); };
    bar.querySelector("#chFindPrev").onclick = function(){ step(-1); };
    bar.querySelector("#chFindIn").addEventListener("input", function(){ runSearch(this.value); });
  }
  function openSearch(){
    buildSearch();
    var bar = document.getElementById("chFind"); if (!bar) return;
    bar.style.display = "flex"; srch.open = true; bar.classList.remove("hide");
    var inp = document.getElementById("chFindIn"); inp.value = ""; inp.focus();
    runSearch("");
  }
  function closeSearch(){
    var bar = document.getElementById("chFind"); if (bar) bar.style.display = "none";
    srch.open = false;
    var box = document.getElementById("chMsgs");
    if (box) [].slice.call(box.querySelectorAll(".findhit")).forEach(function(el){ el.classList.remove("findhit"); el.style.outline = ""; });
  }
  function runSearch(q){
    var box = document.getElementById("chMsgs"); if (!box) return;
    [].slice.call(box.querySelectorAll(".msg")).forEach(function(el){ el.style.outline = ""; el.classList.remove("findhit"); });
    srch.hits = []; srch.i = 0;
    q = W.norm(q || "");
    if (q){
      [].slice.call(box.querySelectorAll(".msg")).forEach(function(el){
        if (W.norm(el.textContent || "").indexOf(q) >= 0) srch.hits.push(el);
      });
    }
    var n = document.getElementById("chFindN");
    if (n) n.textContent = srch.hits.length ? "1/" + srch.hits.length : "0/0";
    if (srch.hits.length) jump(0);
  }
  function jump(i){
    srch.hits.forEach(function(el){ el.style.outline = ""; });
    var el = srch.hits[i]; if (!el) return;
    el.style.outline = "2px solid #1DAA61";
    el.style.outlineOffset = "-2px";
    el.scrollIntoView({block:"center", behavior:"smooth"});
    var n = document.getElementById("chFindN");
    if (n) n.textContent = (i + 1) + "/" + srch.hits.length;
  }
  function step(d){
    if (!srch.hits.length) return;
    srch.i = (srch.i + d + srch.hits.length) % srch.hits.length;
    jump(srch.i);
  }

  /* ---------- chat header menu ---------- */
  function openChatMenu2(){
    var t = ST.thread; if (!t || !t.dm) return;
    var o = t.other, pr = (P.prefs || {})[o] || {};
    var h = "";
    h += '<button class="sbtn" data-csearch="1">بحث في المحادثة</button>';
    h += '<button class="sbtn" data-cstar="1">الرسايل المميزة ⭐</button>';
    h += '<button class="sbtn" data-cmute="1">' + (pr.m ? "إلغاء كتم الإشعارات" : "كتم الإشعارات") + '</button>';
    h += '<button class="sbtn" data-carch="1">' + (pr.a ? "إلغاء الأرشفة" : "أرشفة المحادثة") + '</button>';
    h += '<button class="sbtn" data-cinfo="1">معلومات جهة الاتصال</button>';
    h += '<button class="sbtn" data-cclr="1">مسح المحادثة</button>';
    h += '<button class="sbtn" data-cexp="1">تصدير المحادثة</button>';
    h += '<button class="sbtn" data-creport="1">إبلاغ</button>';
    h += '<button class="sbtn danger" data-cblock="1">حظر وإبلاغ</button>';
    h += '<button class="sbtn danger" data-cdel="1">حذف الدردشة</button>';
    document.getElementById("msgSheetT").textContent = t.name || o;
    document.getElementById("msgSheetBody").innerHTML = h;
    W.openSheet("msgSheet");
    P.chatMenuOther = o;
  }
  /* a report the panel can actually read: /reports/{id} is the node the admin panel lists */
  function sendReport(o, why){
    var id = (W.rndHex ? W.rndHex(12) : ("r" + Date.now().toString(36)));
    return W.jpost(BASE + "/reports/" + id + ".json", {ts: Date.now(), target: o, type: "user", reporter: me(), reason: why || "إبلاغ عن حساب", status: "new"})
      .then(function(v){ if (v && v.error) throw new Error(v.error); W.toast("تم الإبلاغ، هنراجعه"); })
      .catch(function(){ W.toast("البلاغ مبعتش، جرب تاني"); });
  }

  var chMenuBtn = document.getElementById("chMenu");
  if (chMenuBtn) chMenuBtn.addEventListener("click", function(ev){
    if (!ST.thread || !ST.thread.dm) return;
    ev.stopPropagation(); ev.preventDefault();
    openChatMenu2();
  }, true);

  var body = document.getElementById("msgSheetBody");
  if (body) body.addEventListener("click", function(ev){
    var b = ev.target.closest ? ev.target.closest("[data-csearch],[data-cstar],[data-cmute],[data-carch],[data-cinfo],[data-cclr],[data-cexp],[data-creport],[data-cblock],[data-cdel]") : null;
    if (!b) return;
    var o = P.chatMenuOther; if (!o) return;
    if (b.getAttribute("data-csearch")){ W.closeSheets(); openSearch(); return; }
    if (b.getAttribute("data-cstar")){ W.closeSheets(); openStarred(o); return; }
    if (b.getAttribute("data-cmute")){
      W.closeSheets();
      var pr = (P.prefs || {})[o] || {};
      P.savePref(o, {m: pr.m ? null : 1});
      W.toast(pr.m ? "الإشعارات رجعت" : "اتكتمت الإشعارات 🔕");
      return;
    }
    if (b.getAttribute("data-carch")){
      W.closeSheets();
      var pr2 = (P.prefs || {})[o] || {};
      P.savePref(o, {a: pr2.a ? null : 1});
      W.toast(pr2.a ? "رجعت للقائمة" : "اتأرشفت");
      return;
    }
    if (b.getAttribute("data-cinfo")){ W.closeSheets(); W.openContact(o); return; }
    if (b.getAttribute("data-cclr")){
      W.closeSheets();
      W.askConfirm("تمسح المحادثة من عندك بس؟ الرسايل هتفضل موجودة عند " + (ST.thread.name || o) + ".", function(){
        var now = Date.now();
        W.jput(BASE + "/dmCleared/" + W.pairOf(me(), o) + "/" + me() + ".json", now).catch(function(){});
        ST.cleared = ST.cleared || {}; ST.cleared[W.pairOf(me(), o)] = now;
        if (ST.thread && ST.thread.other === o){ ST.thread.msgs = []; }
        var box = document.getElementById("chMsgs");
        if (box) box.innerHTML = "";
        W.toast("اتمسحت من عندك");
        W.loadInbox();
      }, true);
      return;
    }
    if (b.getAttribute("data-cexp")){
      W.closeSheets();
      exportChat(ST.thread);
      return;
    }
    if (b.getAttribute("data-creport")){
      W.closeSheets();
      sendReport(o, "إبلاغ عن حساب");
      return;
    }
    if (b.getAttribute("data-cblock")){
      W.closeSheets();
      W.askConfirm("تحظر " + (ST.thread.name || o) + "؟", function(){
        W.jput(BASE + "/blocks/" + me() + "/" + o + ".json", 1).catch(function(){});
        ST.blocks = ST.blocks || {}; ST.blocks[o] = 1;
        W.show("inbox"); W.loadInbox();
        sendReport(o, "حظر وإبلاغ من المحادثة");
      }, true);
      return;
    }
    if (b.getAttribute("data-cdel")){
      W.closeSheets();
      W.askConfirm("تحذف الدردشة من قائمتك؟", function(){
        W.jput(BASE + "/dmCleared/" + W.pairOf(me(), o) + "/" + me() + ".json", Date.now()).catch(function(){});
        P.savePref(o, {del: Date.now()});
        ST.thread = null; W.show("inbox"); W.loadInbox(); W.toast("اتحذفت");
      }, true);
    }
  });

  /* ---------- starred messages ---------- */
  function openStarred(o){
    W.jget(BASE + "/dm/" + W.pairOf(me(), o) + ".json").catch(function(){ return {}; }).then(function(v){
      v = v || {};
      var list = [];
      Object.keys(v).forEach(function(k){
        var m = v[k] || {};
        if (m.star && m.star[me()]) list.push(m);
      });
      list.sort(function(a,b){ return (b.ts||0)-(a.ts||0); });
      var h = list.length ? list.map(function(m){
        var who = m.from === me() ? "أنا" : (W.displayName(o) || o);
        return '<div style="padding:10px 4px;border-bottom:1px solid rgba(0,0,0,.07)">' +
          '<div style="font-size:12px;color:var(--dim);margin-bottom:3px">' + W.esc(who) + ' · ' + W.esc(W.clockOf(m.ts)) + '</div>' +
          '<div style="font-size:14px">' + W.esc((m.text || "رسالة").slice(0, 220)) + '</div></div>';
      }).join("") : '<div style="padding:14px;color:var(--dim);text-align:center;font-size:14px">مفيش رسايل مميزة بنجمة لسه.<br>اضغط مطوّل على أي رسالة واختار «تمييز بنجمة».</div>';
      document.getElementById("msgSheetT").textContent = "الرسايل المميزة";
      document.getElementById("msgSheetBody").innerHTML = h;
      W.openSheet("msgSheet");
    });
  }

  /* ---------- forward ---------- */
  function openForward(text){
    var names = [];
    (ST.threads || []).forEach(function(t){ if (t.dm) names.push({u:t.other, n:t.name || W.displayName(t.other)}); });
    Object.keys(ST.contacts || {}).forEach(function(u){
      if (!names.some(function(x){ return x.u === u; })) names.push({u:u, n:(ST.contacts[u] && ST.contacts[u].name) || u});
    });
    names = names.slice(0, 40);
    var h = '<div style="padding:0 0 8px;color:var(--dim);font-size:13px">هتبعت لـ:</div>' +
      names.map(function(x){
        return '<button class="sbtn" data-fwd="' + W.esc(x.u) + '">' + W.esc(x.n || x.u) + ' <span style="color:var(--dim);font-size:12px">@' + W.esc(x.u) + '</span></button>';
      }).join("") || '<div style="padding:12px;color:var(--dim)">مفيش جهات اتصال لسه</div>';
    document.getElementById("msgSheetT").textContent = "تحويل الرسالة";
    document.getElementById("msgSheetBody").innerHTML = h;
    W.openSheet("msgSheet");
    P.fwdText = text;
  }
  if (body) body.addEventListener("click", function(ev){
    var b = ev.target.closest ? ev.target.closest("[data-fwd]") : null;
    if (!b) return;
    var to = b.getAttribute("data-fwd");
    var txt = P.fwdText || "";
    W.closeSheets();
    W.jpost(BASE + "/dm/" + W.pairOf(me(), to) + ".json", {from:me(), text:txt, ts:Date.now(), fwd:1}).then(function(){
      W.jput(BASE + "/dmIndex/" + me() + "/" + to + ".json", true).catch(function(){});
      W.jput(BASE + "/dmIndex/" + to + "/" + me() + ".json", true).catch(function(){});
      W.toast("اتحولت ✅");
      W.loadInbox();
    }).catch(function(){ W.toast("مبعتتش، جرب تاني"); });
  });

  /* ---------- message info ---------- */
  function openMsgInfo(mid){
    var m = msgOf(mid); if (!m) return;
    var t = ST.thread;
    var readAt = t && t.readAt ? t.readAt : 0;
    var state = (m.from === me()) ? (readAt && readAt >= (m.ts||0) ? "اتقرأت" : (t && t.otherOnline ? "اتسلّمت" : "اتبعتت")) : "وصلت عندك";
    var h = '<div style="padding:4px 4px 12px">' +
      '<div style="font-size:14px;line-height:1.9">' +
      '<div><b>الوقت:</b> ' + W.esc(W.clockOf(m.ts)) + ' — ' + W.esc(W.dayLabel(m.ts)) + '</div>' +
      '<div><b>الحالة:</b> ' + W.esc(state) + '</div>' +
      (readAt && m.from === me() ? '<div><b>اتقرأت:</b> ' + W.esc(W.clockOf(readAt)) + '</div>' : '') +
      (m.editedAt ? '<div><b>اتعدّلت:</b> ' + W.esc(W.clockOf(m.editedAt)) + '</div>' : '') +
      (m.fwd ? '<div><b>محوّلة</b></div>' : '') +
      '</div></div>';
    document.getElementById("msgSheetT").textContent = "معلومات الرسالة";
    document.getElementById("msgSheetBody").innerHTML = h;
    W.openSheet("msgSheet");
  }

  /* ---------- the message menu ---------- */
  var lpT = null, lpv = false;
  function bubbleOf(ev){
    var t = ev.target;
    if (!t || !t.closest) return null;
    return t.closest("#chMsgs .msg");
  }
  function openMsgMenu(el){
    var mid = el.getAttribute("data-msg"); if (!mid) return;
    var m = msgOf(mid); if (!m) return;
    if (m.gone) { W.toast("الرسالة دي اتحذفت"); return; }
    P.act = {mid:mid, m:m};
    var mine = m.from === me();
    var starred = !!(m.star && m.star[me()]);
    var h = "";
    h += '<div style="display:flex;gap:6px;padding:2px 4px 12px;flex-wrap:wrap">' +
      ["👍","❤️","😂","😮","😢","🙏"].map(function(e){ return '<button class="sbtn" data-pmrx="' + e + '" style="width:auto;padding:8px 12px;font-size:20px">' + e + '</button>'; }).join("") + '</div>';
    h += '<button class="sbtn" data-pmreply="1">رد</button>';
    h += '<button class="sbtn" data-pmcopy="1">نسخ</button>';
    h += '<button class="sbtn" data-pmstar="1">' + (starred ? "إزالة النجمة" : "تمييز بنجمة ⭐") + '</button>';
    h += '<button class="sbtn" data-pmfwd="1">تحويل</button>';
    if (mine) h += '<button class="sbtn" data-pmpub="1">نشر في بروفايلي</button>';
    if (mine) h += '<button class="sbtn" data-pmedit="1">تعديل</button>';
    h += '<button class="sbtn" data-pmpin="1">' + (m.pin ? "إلغاء التثبيت" : "تثبيت") + '</button>';
    h += '<button class="sbtn" data-pmsec="1">التحقق من رمز الأمان</button>';
    h += '<button class="sbtn" data-pmreport="1">إبلاغ</button>';
    h += '<button class="sbtn" data-pminfo="1">معلومات الرسالة</button>';
    h += '<button class="sbtn danger" data-pmdelme="1">حذف من عندي</button>';
    if (mine) h += '<button class="sbtn danger" data-pmdelall="1">حذف للجميع</button>';
    document.getElementById("msgSheetT").textContent = "خيارات الرسالة";
    document.getElementById("msgSheetBody").innerHTML = h;
    W.openSheet("msgSheet");
  }
  if (chBox){
    chBox.addEventListener("touchstart", function(ev){
      var el = bubbleOf(ev); if (!el) return;
      lpv = false;
      lpT = setTimeout(function(){ lpv = true; if (navigator.vibrate) try { navigator.vibrate(12); } catch(e){} openMsgMenu(el); }, 430);
    }, true);
    ["touchend","touchmove","touchcancel"].forEach(function(e){ chBox.addEventListener(e, function(){ if (lpT){ clearTimeout(lpT); lpT = null; } }, true); });
    chBox.addEventListener("contextmenu", function(ev){
      var el = bubbleOf(ev); if (!el) return;
      ev.preventDefault(); ev.stopPropagation();
      openMsgMenu(el);
    }, true);
  }

  if (body) body.addEventListener("click", function(ev){
    var b = ev.target.closest ? ev.target.closest("[data-pmrx],[data-pmreply],[data-pmcopy],[data-pmstar],[data-pmfwd],[data-pmedit],[data-pminfo],[data-pmdelme],[data-pmdelall],[data-pmpub],[data-pmpin],[data-pmsec],[data-pmreport]") : null;
    if (!b || !P.act) return;
    var a = P.act, m = a.m, mid = a.mid;
    var rx = b.getAttribute("data-pmrx");
    if (rx){
      W.closeSheets();
      var url = dmUrl(mid, "rx/" + me());
      m.rx = m.rx || {};
      if (m.rx[me()] === rx){ delete m.rx[me()]; W.jdel(url).catch(function(){}); }
      else { m.rx[me()] = rx; W.jput(url, rx).catch(function(){}); }
      var box = document.getElementById("chMsgs");
      if (box){ [].slice.call(box.querySelectorAll(".msg")).forEach(function(el){ if (el.getAttribute("data-msg") === mid){ var old = el.querySelector(".rxbadge"); if (old) old.parentNode.removeChild(old); } }); }
      setTimeout(decorate, 40);
      W.toast("تم");
      return;
    }
    if (b.getAttribute("data-pmreply")){
      W.closeSheets();
      var who = m.from === me() ? "أنت" : (ST.thread.name || ST.thread.other);
      ST.reply = {name:who, text:(m.text || "").slice(0, 120)};
      var strip = document.getElementById("rplyStrip");
      if (strip){
        document.getElementById("rplyWho").textContent = ST.reply.name;
        document.getElementById("rplyTxt").textContent = ST.reply.text;
        strip.classList.remove("hide");
      }
      var inp = document.getElementById("chInput"); if (inp) inp.focus();
      return;
    }
    if (b.getAttribute("data-pmcopy")){
      W.closeSheets();
      var txt = m.text || "";
      if (!txt){ W.toast("مفيش نص"); return; }
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(function(){ W.toast("اتنقلت ✅"); }).catch(function(){ W.toast("مقدرتش أنسخ"); });
        else { var ta = document.createElement("textarea"); ta.value = txt; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); document.body.removeChild(ta); W.toast("اتنقلت ✅"); }
      } catch(e){ W.toast("مقدرتش أنسخ"); }
      return;
    }
    if (b.getAttribute("data-pmsec")){ W.closeSheets(); if (W.secCode) W.secCode(); return; }
    if (b.getAttribute("data-pmpin")){
      W.closeSheets();
      var pairP = W.pairOf(me(), (ST.thread && ST.thread.other) || "");
      if (!ST.thread || !ST.thread.other){ W.toast("مش لاقي المحادثة"); return; }
      if (m.pin){ delete m.pin; W.jdel(BASE + "/dm/" + pairP + "/" + mid + "/pin.json").catch(function(){}); W.toast("اتلغى التثبيت"); }
      else { m.pin = Date.now(); W.jput(BASE + "/dm/" + pairP + "/" + mid + "/pin.json", m.pin).catch(function(){}); W.toast("اتثبتت 📌"); }
      try { W.loadInbox(true); } catch(e){}
      return;
    }
    if (b.getAttribute("data-pmreport")){
      W.closeSheets();
      W.jpost(BASE + "/reports/" + W.rndHex(12) + ".json", {
        ts: Date.now(), target: (ST.thread && ST.thread.other) || null, type: "message",
        reporter: me(), reason: "إبلاغ عن رسالة", msgId: mid || null, status: "new"
      }).then(function(){ W.toast("تم الإبلاغ، هنراجعه"); }).catch(function(){ W.toast("مبعتش، جرب تاني"); });
      return;
    }
    if (b.getAttribute("data-pmpub")){
      var mm = (P.act && P.act.m) || {};
      var midP = (P.act || {}).mid;
      W.closeSheets();
      if (!midP){ W.toast("مش لاقي الرسالة"); return; }
      W.jget(BASE + "/public/" + me() + "/" + midP + ".json").catch(function(){ return null; }).then(function(v){
        if (v && !v.error){
          return W.jdel(BASE + "/public/" + me() + "/" + midP + ".json").then(function(){ W.toast("اتشالت من بروفايلك"); });
        }
        return W.jput(BASE + "/public/" + me() + "/" + midP + ".json", {text: mm.text || "", ts: Date.now()})
          .then(function(r){ W.toast(r && r.error ? "مبعتش، جرب تاني" : "اتنشرت في بروفايلك"); });
      }).catch(function(){ W.toast("مبعتش، جرب تاني"); });
      return;
    }
    if (b.getAttribute("data-pmstar")){
      W.closeSheets();
      m.star = m.star || {};
      if (m.star[me()]){ delete m.star[me()]; W.jdel(dmUrl(mid, "star/" + me())).catch(function(){}); W.toast("اتشالت النجمة"); }
      else { m.star[me()] = 1; W.jput(dmUrl(mid, "star/" + me()), 1).catch(function(){}); W.toast("اتميزت بنجمة ⭐"); }
      setTimeout(decorate, 40);
      return;
    }
    if (b.getAttribute("data-pmfwd")){ W.closeSheets(); openForward(m.text || ""); return; }
    if (b.getAttribute("data-pminfo")){ W.closeSheets(); openMsgInfo(mid); return; }
    if (b.getAttribute("data-pmedit")){
      W.closeSheets();
      var cur = m.text || "";
      document.getElementById("msgSheetT").textContent = "تعديل الرسالة";
      document.getElementById("msgSheetBody").innerHTML =
        '<div style="padding:0 4px 10px"><textarea id="pmEditIn" rows="3" style="width:100%;box-sizing:border-box;border:1px solid #d0d7de;border-radius:10px;padding:10px;font:inherit;font-size:15px;resize:none"></textarea>' +
        '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:10px"><button class="sbtn" id="pmEditNo" style="width:auto;padding:8px 16px">إلغاء</button>' +
        '<button class="sbtn" id="pmEditYes" style="width:auto;padding:8px 16px;background:#1DAA61;color:#fff">حفظ</button></div></div>';
      W.openSheet("msgSheet");
      var ta2 = document.getElementById("pmEditIn"); ta2.value = cur; ta2.focus();
      document.getElementById("pmEditNo").onclick = function(){ W.closeSheets(); };
      document.getElementById("pmEditYes").onclick = function(){
        var nv = (ta2.value || "").trim();
        if (!nv){ W.toast("النص فاضي"); return; }
        W.closeSheets();
        W.jput(dmUrl(mid, "text"), nv).then(function(){
          return W.jput(dmUrl(mid, "editedAt"), Date.now());
        }).then(function(){
          m.text = nv; m.editedAt = Date.now();
          /* repaint the whole thread, otherwise the editor keeps seeing the old text */
          try {
            if (ST.thread && ST.thread.msgs) ST.thread.msgs.forEach(function(x){ if (x.id === mid){ x.text = nv; x.editedAt = Date.now(); } });
            if (ST.thread && W.openChat) W.openChat(ST.thread.key);
          } catch(e){}
          setTimeout(decorate, 60);
          W.toast("اتعدلت ✅");
        }).catch(function(){ W.toast("مقدرتش أعدل"); });
      };
      return;
    }
    if (b.getAttribute("data-pmdelme")){
      W.closeSheets();
      W.askConfirm("تحذف الرسالة دي من عندك؟", function(){
        W.jput(dmUrl(mid, "del/" + me()), 1).catch(function(){});
        m.del = m.del || {}; m.del[me()] = 1;
        var el = document.querySelector('#chMsgs .msg[data-msg="' + mid + '"]');
        if (el) el.parentNode.removeChild(el);
        W.toast("اتحذفت من عندك");
      }, true);
      return;
    }
    if (b.getAttribute("data-pmdelall")){
      W.closeSheets();
      W.askConfirm("تحذف الرسالة للجميع؟ مش هتقدر ترجعها.", function(){
        W.jput(dmUrl(mid, "gone"), {by:me(), at:Date.now()}).then(function(){
          m.gone = {by:me(), at:Date.now()};
          try {
            if (ST.thread && ST.thread.msgs) ST.thread.msgs.forEach(function(x){ if (x.id === mid) x.gone = {by:me(), at:Date.now()}; });
            if (ST.thread && W.openChat) W.openChat(ST.thread.key);
          } catch(e){}
          setTimeout(decorate, 60);
          W.toast("اتحذفت للجميع");
        }).catch(function(){ W.toast("مقدرتش أحذف"); });
      }, true);
    }
  });

  /* ---------- block the app's own message menu from doubling ours ---------- */
  if (chBox) chBox.addEventListener("click", function(ev){
    if (lpv){ lpv = false; ev.preventDefault(); ev.stopPropagation(); }
  }, true);

  /* ---------- export the conversation as a text file ---------- */
  function exportChat(t){
    if (!t) return;
    var nm = t.name || t.other || "محادثة";
    var out = ["محادثة واتساب - وسي", nm, ""];
    (t.msgs || []).forEach(function(m){
      var when = "";
      try { when = new Date(m.ts || 0).toLocaleString("ar-EG"); } catch(e){ when = String(m.ts || ""); }
      var who = m.from === me() ? "أنا" : nm;
      var txt = m.text || (m.img ? "[صورة]" : m.audio ? "[رسالة صوتية]" : m.file ? "[ملف]" : m.gone ? "[اتحذفت]" : "");
      out.push("[" + when + "] " + who + ": " + txt);
    });
    out.push("", "عدد الرسايل: " + ((t.msgs || []).length));
    var blob = new Blob([out.join("\r\n")], {type: "text/plain;charset=utf-8"});
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "wasi-" + String(nm).replace(/[^\p{L}\p{N}_-]+/gu, "_") + ".txt";
    document.body.appendChild(a);
    a.click();
    setTimeout(function(){ a.remove(); URL.revokeObjectURL(url); }, 1500);
    W.toast("اتصدّرت المحادثة");
  }
  P.exportChat = exportChat;

  P.openSearch = openSearch;
  P.openMsgMenu = openMsgMenu;
  P.decorate = decorate;
})();
