/* parity12.js — link cards (no third-party calls), self chat, contact screen details */
(function(){
  var W = window.__W; if (!W) return;
  var ST = W.ST, P = window.__P = window.__P || {};
  var me = function(){ return ST.user; };
  function esc(s){ return W.esc(s); }

  /* ---------- link card: built from the URL text alone, nothing is sent anywhere ---------- */
  var URL_RE = /(https?:\/\/[^\s<]+)/i;
  function decorateLinks(){
    var box = document.getElementById("chMsgs"); if (!box) return;
    [].slice.call(box.querySelectorAll(".msg")).forEach(function(el){
      if (el.querySelector(".linkcard")) return;
      var txt = (el.textContent || "");
      var m = URL_RE.exec(txt);
      if (!m) return;
      var url = m[1].replace(/[).,،]+$/, "");
      var host = "";
      try { host = new URL(url).hostname.replace(/^www\./, ""); } catch(e){ return; }
      var card = document.createElement("div");
      card.className = "linkcard";
      card.setAttribute("data-href", url);
      card.style.cssText = "display:block !important;width:100%;box-sizing:border-box;text-decoration:none;border-inline-start:3px solid #00a884;background:rgba(0,0,0,.045);border-radius:8px;padding:8px 10px;margin:2px 0 6px;direction:ltr;text-align:left;cursor:pointer";
      card.innerHTML = '<div style="font-size:13px;color:#00a884;font-weight:600;direction:ltr;text-align:left">' + esc(host) + '</div>' +
        '<div style="font-size:12px;color:var(--dim);text-align:right;padding-inline-end:46px">افتح الرابط</div>';
      card.onclick = function(ev){ ev.stopPropagation(); window.open(url, "_blank", "noopener"); };
      var mt = el.querySelector(".mt");
      if (mt && mt.parentNode === el) el.insertBefore(card, mt);
      else el.appendChild(card);
    });
  }
  var box = document.getElementById("chMsgs");
  if (box) new MutationObserver(function(){ setTimeout(decorateLinks, 90); }).observe(box, {childList:true, subtree:true});

  /* ---------- chat with yourself ---------- */
  P.openSelfChat = function(){
    if (!me()) return;
    W.openDM(me());
  };
  setInterval(function(){
    var sheet = document.getElementById("newSheet");
    if (!sheet || document.getElementById("selfChatBtn")) return;
    var b = document.createElement("button");
    b.className = "sbtn"; b.id = "selfChatBtn"; b.textContent = "محادثة نفسك (ملاحظات)";
    var first = sheet.querySelector(".sbtn, .shT");
    if (first && first.parentNode) first.parentNode.insertBefore(b, first.nextSibling);
    b.onclick = function(){ W.closeSheets(); P.openSelfChat(); };
  }, 2000);

  /* ---------- contact screen: about, last seen, quick actions ---------- */
  function paintContact(force){
    var scr = document.getElementById("contact");
    if (!scr || scr.classList.contains("hide")) return;
    var u = ST.ctUser; if (!u) return;
    var p = (ST.users && ST.users[u]) || {};
    var host = scr.querySelector(".scroll") || scr;
    var old = document.getElementById("ctExtra");
    /* force=true after a block or unblock: the button has to change to the other state */
    if (!force && old && old.getAttribute("data-u") === u) return;
    if (old) old.parentNode.removeChild(old);
    /* their privacy choices decide what this screen may show */
    var pv = W.privOf ? W.privOf(u) : { lastSeen: true, about: true, photo: true };
    var seen = (pv.lastSeen && p.lastSeen) ? ("آخر ظهور " + String(W.ago(p.lastSeen)).replace(/^من /, "قبل ")) : "مش متاح";
    var box = document.createElement("div");
    box.id = "ctExtra"; box.setAttribute("data-u", u);
    box.style.cssText = "background:var(--panel);margin-top:8px;padding:12px 16px;box-shadow:0 1px 1px rgba(11,20,26,.06)";
    box.innerHTML =
      '<div style="font-size:12px;color:var(--dim);margin-bottom:2px">نبذة</div>' +
      '<div style="font-size:15px;margin-bottom:10px">' + esc((pv.about && p.about) || "مفيش نبذة") + '</div>' +
      '<div style="font-size:12px;color:var(--dim);margin-bottom:2px">آخر ظهور</div>' +
      '<div style="font-size:15px;margin-bottom:10px">' + esc(seen) + '</div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
        '<button class="btn sm ghost" id="ctBlockBtn">' + ((ST.blocks && ST.blocks[u]) ? "إلغاء الحظر" : "حظر") + '</button>' +
        '<button class="btn sm ghost" id="ctMuteBtn">' + (((P.prefs || {})[u] || {}).m ? "إلغاء الكتم" : "كتم") + '</button>' +
        '<button class="btn sm ghost" id="ctShareBtn">مشاركة</button>' +
      '</div>';
    host.appendChild(box);
    var bl = document.getElementById("ctBlockBtn");
    if (bl) bl.onclick = function(){
      var blocked = !!(ST.blocks && ST.blocks[u]);
      if (blocked){
        W.jdel(BASE + "/blocks/" + me() + "/" + u + ".json").then(function(){
          if (ST.blocks) delete ST.blocks[u];
          W.toast("اتلغى الحظر"); paintContact(true);
        });
      } else {
        W.askConfirm("تحظر " + (W.displayName(u) || u) + "؟", function(){
          W.jput(BASE + "/blocks/" + me() + "/" + u + ".json", 1).then(function(){
            ST.blocks = ST.blocks || {}; ST.blocks[u] = 1;
            W.toast("اتحظر"); paintContact(true);
          });
        }, true);
      }
    };
    var mu = document.getElementById("ctMuteBtn");
    if (mu) mu.onclick = function(){
      var cur = ((P.prefs || {})[u] || {}).m;
      P.savePref(u, {m: cur ? null : 1});
      W.toast(cur ? "الإشعارات رجعت" : "اتكتم");
      var oldB = document.getElementById("ctExtra"); if (oldB) oldB.parentNode.removeChild(oldB);
      paintContact();
    };
    var sh = document.getElementById("ctShareBtn");
    if (sh) sh.onclick = function(){ if (P.shareContact) P.shareContact(u); };
  }
  var BASE = W.BASE;
  setInterval(paintContact, 1500);

  P.decorateLinks = decorateLinks;
})();
