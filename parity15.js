/* parity15.js — dead-control audit fixes: hide what does nothing, wire what can be wired */
(function(){
  var W = window.__W; if (!W) return;
  var ST = W.ST, P = window.__P = window.__P || {};
  function $id(i){ return document.getElementById(i); }

  /* rows that only opened a «قريب» placeholder: removed, as ordered */
  var REMOVE = ["setEvents", "setParental", "setAccess", "setLang", "setBroadcast"];
  /* a whole tab that is only an empty screen and a «لسه مش مضافة» button is the same
     problem at a bigger size: it sits in the bottom bar and does nothing. Hidden until
     communities are actually built; delete this line to bring the tab back. */
  var HIDE_TABS = ["tab_com"];
  /* calls quick actions with nothing behind them: a dialpad cannot call phone numbers
     from this app, and scheduled calls do not exist */
  var HIDE_QK = ["sched", "pad"];
  /* controls that can be wired to something real */
  function wire(){
    var dev = $id("youDevices");
    if (dev && !dev.getAttribute("data-wired")){
      dev.setAttribute("data-wired", "1");
      dev.onclick = function(){ if (P.openDevices) P.openDevices(); };
      var s = dev.querySelector(".s");
      if (s) s.textContent = "الجلسات اللي دخلت Wasi من المتصفح ده";
    }
    var help = $id("setHelp");
    if (help && !help.getAttribute("data-wired")){
      help.setAttribute("data-wired", "1");
      help.onclick = function(){
        W.show("account");
        setTimeout(function(){
          var row = $id("rowSupport");
          if (row) row.click();
        }, 200);
      };
      var s2 = help.querySelector(".s");
      if (s2) s2.textContent = "كلّم فريق Wasi";
    }
    var cs = $id("callsSearch");
    if (cs && !cs.getAttribute("data-gone")){
      cs.setAttribute("data-gone", "1");
      cs.style.display = "none";     /* opened a placeholder, so it goes */
    }
  }
  function hide(){
    HIDE_QK.forEach(function(k){
      var b = document.querySelector('[data-qk="' + k + '"]');
      if (b && b.style.display !== "none") b.style.display = "none";
    });
    REMOVE.concat(HIDE_TABS).forEach(function(id){
      var el = $id(id);
      if (el && el.parentNode && el.style.display !== "none") el.style.display = "none";
    });
  }
  setInterval(function(){ wire(); hide(); }, 1500);
})();
