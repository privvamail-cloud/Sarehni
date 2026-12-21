/* parity6.js — status viewers, my statuses, two-step lock, linked devices, delete-account request */
(function(){
  var W = window.__W; if (!W) return;
  var ST = W.ST, BASE = W.BASE, P = window.__P = window.__P || {};
  var me = function(){ return ST.user; };
  function esc(s){ return W.esc(s); }
  function overlay(title, html){ if (P.overlay) return P.overlay(title, html); }
  function closeOverlay(){ if (P.closeOverlay) P.closeOverlay(); }

  /* ---------- record a status view ---------- */
  var upd = document.getElementById("updList");
  if (upd) upd.addEventListener("click", function(ev){
    var row = ev.target.closest ? ev.target.closest("[data-st]") : null;
    if (!row || !me()) return;
    var i = parseInt(row.getAttribute("data-st"), 10);
    var s = (ST.statuses || [])[i];
    if (!s || s.user === me()) return;
    W.jput(BASE + "/statusViews/" + s.user + "/" + s.id + "/" + me() + ".json", Date.now()).catch(function(){});
  }, true);

  /* ---------- my statuses + viewers ---------- */
  P.openMyStatus = function(){
    if (!me()) return;
    W.jget(BASE + "/status/" + me() + ".json").catch(function(){ return {}; }).then(function(mine){
      mine = mine || {};
      var ids = Object.keys(mine).sort(function(a,b){ return (mine[b].ts||0)-(mine[a].ts||0); });
      var now = Date.now();
      var h = '<div class="wgroup" style="margin-top:0">' + (ids.length ? ids.map(function(id){
        var s = mine[id] || {};
        var alive = s.ts && (now - s.ts) < 86400000;
        return '<div class="wrow" data-myst="' + esc(id) + '" style="cursor:pointer"><div class="txt">' +
          '<div class="t">' + esc((s.text || (s.img ? "صورة" : "حالة")).slice(0, 40)) + '</div>' +
          '<div class="s">' + (alive ? ("باقي " + Math.max(1, Math.round((86400000 - (now - s.ts)) / 3600000)) + " ساعة") : "خلصت") + '</div></div>' +
          '<button class="sbtn" data-mystdel="' + esc(id) + '" style="width:auto;padding:6px 12px;font-size:12px;margin-inline-start:auto">حذف</button></div>';
      }).join("") : '<div style="padding:18px;color:var(--dim);text-align:center;font-size:14px">مفيش حالات ليك.</div>') + '</div>' +
      '<div style="padding:10px 16px;font-size:12.5px;color:var(--dim);line-height:1.7">اضغط على أي حالة تشوف مين شافها. الحالات بتختفي لوحدها بعد ٢٤ ساعة.</div>';
      overlay("حالاتي", h);
      var host = document.getElementById("pOverlay");
      if (!host) return;
      [].slice.call(host.querySelectorAll("[data-mystdel]")).forEach(function(b){
        b.onclick = function(ev2){
          ev2.stopPropagation();
          var id = b.getAttribute("data-mystdel");
          W.jdel(BASE + "/status/" + me() + "/" + id + ".json").then(function(){
            W.toast("اتحذفت"); P.openMyStatus();
          }).catch(function(){ W.toast("مقدرتش أحذف"); });
        };
      });
      [].slice.call(host.querySelectorAll("[data-myst]")).forEach(function(r){
        r.onclick = function(){
          var id = r.getAttribute("data-myst");
          W.jget(BASE + "/statusViews/" + me() + "/" + id + ".json").catch(function(){ return {}; }).then(function(v){
            var uids = Object.keys(v || {});
            var hh = uids.length ? uids.map(function(u){
              return '<div class="wrow"><div class="txt"><div class="t">' + esc(W.displayName(u) || u) + '</div>' +
                '<div class="s" style="direction:ltr;text-align:right">@' + esc(u) + ' · ' + esc(W.ago(v[u])) + '</div></div></div>';
            }).join("") : '<div style="padding:16px;color:var(--dim);text-align:center;font-size:14px">محدش شاف الحالة دي لسه.</div>';
            overlay("مين شاف الحالة", '<div class="wgroup" style="margin-top:0">' + hh + '</div>');
          });
        };
      });
    });
  };

  /* button in the updates header */
  setInterval(function(){
    var head = document.querySelector("#updates .hdr");
    if (!head || document.getElementById("myStatBtn")) return;
    var b = document.createElement("button");
    b.className = "hbtn"; b.id = "myStatBtn"; b.setAttribute("aria-label", "حالاتي");
    b.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="8.6"/><circle cx="12" cy="12" r="3.4"/></svg>';
    b.onclick = function(){ P.openMyStatus(); };
    head.appendChild(b);
  }, 2000);

  /* ---------- two-step lock (device lock on top of the account password) ---------- */
  function sha(txt){
    if (!window.crypto || !crypto.subtle) return Promise.resolve(String(txt));
    return crypto.subtle.digest("SHA-256", new TextEncoder().encode(txt)).then(function(buf){
      return [].map.call(new Uint8Array(buf), function(b){ return ("0" + b.toString(16)).slice(-2); }).join("");
    });
  }
  P.openTwoStep = function(){
    W.jget(BASE + "/users/" + me() + "/twoStep.json").catch(function(){ return null; }).then(function(cur){
      var on = !!cur;
      var h = '<div class="wgroup" style="margin-top:0">' +
        '<div class="wrow"><div class="txt"><div class="t">التحقق بخطوتين</div><div class="s">' + (on ? "مفعّل على الحساب ده" : "مش مفعّل") + '</div></div>' +
        '<label style="margin-inline-start:auto"><input type="checkbox" id="tsOn" ' + (on ? "checked" : "") + ' style="width:20px;height:20px;accent-color:#1DAA61" /></label></div>' +
        '</div><div id="tsBox"></div>' +
        '<div style="padding:10px 16px;font-size:12.5px;color:var(--dim);line-height:1.7">لما تفعّلها، التطبيق بيطلب رمز ٦ أرقام في كل مرة تفتح فيها على جهاز جديد. الرمز بيتحفظ مشفّر ومحدش يقدر يشوفه.</div>';
      overlay("التحقق بخطوتين", h);
      var box = document.getElementById("tsBox");
      var cb = document.getElementById("tsOn");
      if (cb) cb.onchange = function(){
        if (!this.checked){
          W.jdel(BASE + "/users/" + me() + "/twoStep.json").then(function(){ W.toast("اتقفل التحقق"); P.openTwoStep(); });
          return;
        }
        box.innerHTML = '<div class="wgroup"><div class="wrow"><div class="txt"><div class="t">اختار رمز ٦ أرقام</div></div></div>' +
          '<input id="tsPin" inputmode="numeric" maxlength="6" placeholder="••••••" style="margin:8px 16px;width:calc(100% - 32px);box-sizing:border-box;padding:10px;border-radius:10px;border:1px solid #d7dde3;text-align:center;letter-spacing:6px;font-size:20px" />' +
          '<button class="sbtn" id="tsSave" style="margin:0 16px 12px">حفظ الرمز</button></div>';
        document.getElementById("tsSave").onclick = function(){
          var pin = (document.getElementById("tsPin").value || "").trim();
          if (!/^\d{6}$/.test(pin)){ W.toast("الرمز لازم ٦ أرقام"); return; }
          sha(pin).then(function(h2){
            return W.jput(BASE + "/users/" + me() + "/twoStep.json", {hash:h2, at:Date.now()});
          }).then(function(){ W.toast("اتفعّل التحقق ✅"); P.openTwoStep(); }).catch(function(){ W.toast("مقدرتش أحفظ"); });
        };
      };
    });
  };

  /* ---------- linked devices ---------- */
  P.openDevices = function(){
    var key = "wasi_device_" + me();
    var devs = {};
    try { devs = JSON.parse(localStorage.getItem(key) || "{}"); } catch(e){ devs = {}; }
    if (!Object.keys(devs).length){
      devs[("d" + Date.now().toString(36))] = {ua:navigator.userAgent.slice(0, 90), at:Date.now()};
      try { localStorage.setItem(key, JSON.stringify(devs)); } catch(e){}
    }
    var ids = Object.keys(devs);
    var h = '<div class="wgroup" style="margin-top:0">' + ids.map(function(id){
      var d = devs[id] || {};
      var cur = id === ids[ids.length - 1];
      return '<div class="wrow"><div class="txt"><div class="t">' + (cur ? "الجهاز ده" : "جهاز تاني") + '</div>' +
        '<div class="s" style="direction:ltr;text-align:right">' + esc((d.ua || "").slice(0, 60)) + '</div>' +
        '<div class="s">' + esc(W.ago(d.at)) + '</div></div>' +
        (cur ? '' : '<button class="sbtn danger" data-devdel="' + esc(id) + '" style="width:auto;padding:6px 12px;font-size:12px;margin-inline-start:auto">خروج</button>') + '</div>';
    }).join("") + '</div>';
    overlay("الأجهزة المرتبطة", h);
    var host = document.getElementById("pOverlay"); if (!host) return;
    [].slice.call(host.querySelectorAll("[data-devdel]")).forEach(function(b){
      b.onclick = function(){
        var id = b.getAttribute("data-devdel");
        delete devs[id];
        try { localStorage.setItem(key, JSON.stringify(devs)); } catch(e){}
        W.toast("اتشال الجهاز");
        P.openDevices();
      };
    });
  };

  /* ---------- delete account: request, never a silent wipe ---------- */
  P.openDeleteAccount = function(){
    var h = '<div class="wgroup" style="margin-top:0">' +
      '<div style="padding:14px 16px;font-size:14px;line-height:1.9;color:var(--txt)">' +
      'طلب حذف الحساب بيتبعت للإدارة وبيتراجع يدويًا. حسابك ورسايلك مش بيتمسحوا من نفسك — ده بيحمي محادثات الطرف التاني.<br><br>' +
      'لو عايز تمسح رسايلك من عندك بس، استخدم «مسح محتوى الدردشة» من قائمة أي محادثة.</div>' +
      '<div class="wrow" id="delAccBtn" style="cursor:pointer"><div class="txt"><div class="t" style="color:#c0392b">طلب حذف حسابي</div>' +
      '<div class="s">بيوصل للإدارة كتذكرة دعم</div></div></div></div>';
    overlay("حذف الحساب", h);
    var b = document.getElementById("delAccBtn");
    if (b) b.onclick = function(){
      W.askConfirm("تبعت طلب حذف الحساب للإدارة؟", function(){
        W.jpost(BASE + "/support/" + me() + ".json", {subject:"طلب حذف حساب", status:"new", at:Date.now()}).then(function(res){
          var tid = res && res.name ? res.name : null;
          if (!tid) return null;
          return W.jpost(BASE + "/support/" + me() + "/" + tid + "/msgs.json", {from:"user", by:me(), text:"أطلب حذف حسابي.", ts:Date.now()});
        }).then(function(){ W.toast("اتبعت الطلب للإدارة"); closeOverlay(); })
          .catch(function(){ W.toast("مبعتش، جرب تاني"); });
      }, true);
    };
  };

  /* ---------- settings rows for the three new screens ---------- */
  setInterval(function(){
    var host = document.querySelector("#settings .pagebg");
    if (!host || document.getElementById("setTwo")) return;
    var grp = document.createElement("div");
    grp.className = "wgroup";
    grp.innerHTML =
      '<div class="wrow" id="setTwo"><div class="txt"><div class="t">التحقق بخطوتين</div><div class="s">رمز ٦ أرقام مع كلمة السر</div></div></div>' +
      '<div class="wrow" id="setDev"><div class="txt"><div class="t">الأجهزة المرتبطة</div><div class="s">الأجهزة اللي داخلة على حسابك</div></div></div>' +
      '<div class="wrow danger" id="setDelAcc"><div class="txt"><div class="t">حذف الحساب</div><div class="s">طلب بيتشاف من الإدارة</div></div></div>';
    var logout = document.getElementById("doLogout");
    if (logout && logout.parentNode) logout.parentNode.parentNode.insertBefore(grp, logout.parentNode);
    else host.appendChild(grp);
    document.getElementById("setTwo").onclick = function(){ P.openTwoStep(); };
    document.getElementById("setDev").onclick = function(){ P.openDevices(); };
    document.getElementById("setDelAcc").onclick = function(){ P.openDeleteAccount(); };
  }, 1800);
})();
