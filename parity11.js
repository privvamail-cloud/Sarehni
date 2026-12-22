/* parity11.js — call log actions: call back, message, missed label, duration */
(function(){
  var W = window.__W; if (!W) return;
  var ST = W.ST, P = window.__P = window.__P || {};
  function esc(s){ return W.esc(s); }

  var list = document.getElementById("callList");
  if (!list) return;

  function decorate(){
    var calls = ST.calls || [];
    [].slice.call(list.querySelectorAll("[data-call]")).forEach(function(row){
      var i = parseInt(row.getAttribute("data-call"), 10);
      var c = calls[i]; if (!c) return;
      var sub = row.querySelector(".sub");
      if (sub && !sub.getAttribute("data-dur")){
        sub.setAttribute("data-dur", "1");
        if (c.missed){
          var m = document.createElement("span");
          m.textContent = "فائتة";
          m.style.cssText = "color:#e53935;font-weight:600";
          sub.appendChild(m);
        }
        if (c.dur){
          var d = document.createElement("span");
          d.textContent = Math.floor(c.dur / 60) + ":" + ("0" + (c.dur % 60)).slice(-2);
          sub.appendChild(d);
        }
      }
      if (row.querySelector(".callacts")) return;
      /* only a real username can open a chat: an old record that kept just a display name gets no buttons */
      var who = c.other || c.user;
      if (!who) return;
      var acts = document.createElement("div");
      acts.className = "callacts";
      acts.style.cssText = "display:flex;gap:6px;margin-inline-start:6px";
      acts.innerHTML = '<button data-callagain="' + esc(who) + '" style="border:0;background:transparent;color:#00a884;font-size:12px;padding:4px 6px">اتصل</button>' +
        '<button data-callmsg="' + esc(who) + '" style="border:0;background:transparent;color:#667781;font-size:12px;padding:4px 6px">رسالة</button>';
      row.appendChild(acts);
    });
  }
  new MutationObserver(function(){ setTimeout(decorate, 60); }).observe(list, {childList:true});

  list.addEventListener("click", function(ev){
    var t = ev.target;
    if (!t.closest) return;
    var again = t.closest("[data-callagain]");
    if (again){
      ev.stopPropagation();
      var u = again.getAttribute("data-callagain");
      W.openDM(u);
      setTimeout(function(){ var b = document.getElementById("chCall"); if (b) b.click(); }, 600);
      return;
    }
    var msg = t.closest("[data-callmsg]");
    if (msg){
      ev.stopPropagation();
      W.openDM(msg.getAttribute("data-callmsg"));
      return;
    }
    var row = t.closest("[data-call]");
    if (row){
      var i = parseInt(row.getAttribute("data-call"), 10);
      var c = (ST.calls || [])[i];
      var who2 = c && (c.other || c.user);
      if (who2) W.openDM(who2);
    }
  }, true);

  /* empty-state hint for calls, matching the rest of the app */
  var callsScr = document.getElementById("calls");
  if (callsScr) setInterval(function(){
    var el = document.getElementById("callList");
    if (!el) return;
    if (el.querySelector(".spin") && el.textContent.indexOf("بنجيب") < 0 && !el.querySelector("[data-call]")){
      /* leave the app's own empty state alone */
    }
  }, 5000);
})();
