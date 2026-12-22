/* ============================================================
   Wasi · لوحة الإدارة — standalone admin panel (part 1: core)
   Reads the same Firebase Realtime Database the app uses.
   PRIVACY RULE: message bodies never enter state and never get
   rendered. Every message row is reduced to time + flags on the
   way in (see digestMessages()).
   ============================================================ */
(function () {
  "use strict";

  var BASE = "https://privv11-default-rtdb.firebaseio.com/sarehni";
  var OWNER_HASH = "480918d822ef1541fc17fb7da4942fca663636ae738658d8a9f270dc4ab12851";
  var SESS_KEY = "wasi.admin.v1";

  /* ---------------- tiny utils ---------------- */
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function num(n) { return (n || 0).toLocaleString("en-US"); }
  function dt(ts) {
    if (!ts) return "—";
    return new Date(ts).toLocaleString("ar-EG-u-nu-latn", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
  }
  function dOnly(ts) {
    if (!ts) return "—";
    return new Date(ts).toLocaleDateString("ar-EG-u-nu-latn", { day: "numeric", month: "short", year: "numeric" });
  }
  function ar(n, one, two, few, many) {
    if (n === 1) return one;
    if (n === 2) return two;
    return n + " " + (n >= 3 && n <= 10 ? few : many);
  }
  function ago(ts) {
    if (!ts) return "لسه ما دخلش";
    var s = Math.floor((Date.now() - ts) / 1000);
    if (s < 60) return "دلوقتي";
    if (s < 3600) return "من " + ar(Math.floor(s / 60), "دقيقة", "دقيقتين", "دقايق", "دقيقة");
    if (s < 86400) return "من " + ar(Math.floor(s / 3600), "ساعة", "ساعتين", "ساعات", "ساعة");
    var d = Math.floor(s / 86400);
    if (d === 1) return "امبارح";
    if (d < 30) return "من " + ar(d, "يوم", "يومين", "أيام", "يوم");
    if (d < 365) return "من " + ar(Math.floor(d / 30), "شهر", "شهرين", "شهور", "شهر");
    return "من " + ar(Math.floor(d / 365), "سنة", "سنتين", "سنين", "سنة");
  }
  function sameDay(a, b) {
    if (!a || !b) return false;
    var x = new Date(a), y = new Date(b);
    return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate();
  }
  function dayKey(ts) {
    var d = new Date(ts);
    return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
  }
  function startOfDay(offset) {
    var d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (offset || 0));
    return d.getTime();
  }
  function dayList(n) {
    var out = [];
    for (var i = n - 1; i >= 0; i--) {
      var t = startOfDay(i);
      out.push({ ts: t, key: dayKey(t), label: new Date(t).toLocaleDateString("ar-EG-u-nu-latn", { day: "numeric", month: "numeric" }) });
    }
    return out;
  }
  async function sha256hex(str) {
    var buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
    return Array.from(new Uint8Array(buf)).map(function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
  }

  /* ---------------- roles ---------------- */
  var ROLES = {
    owner: { label: "مالك", perms: ["view", "reports.act", "ban", "verify", "delete", "plans", "broadcast", "admins", "log", "note", "security"] },
    admin: { label: "مدير", perms: ["view", "reports.act", "ban", "verify", "delete", "plans", "broadcast", "log", "note", "security"] },
    moderator: { label: "مشرف", perms: ["view", "reports.act", "ban", "verify", "note", "security"] },
    analyst: { label: "محلل (قراءة بس)", perms: ["view"] }
  };
  function can(p) {
    var r = S.admin && ROLES[S.admin.role];
    return !!(r && r.perms.indexOf(p) > -1);
  }
  function roleLabel(r) { return (ROLES[r] && ROLES[r].label) || r || "—"; }

  /* ---------------- state ---------------- */
  var S = {
    admin: null,
    users: {}, sessions: {}, reports: {}, adminLog: {}, admins: {},
    plans: {}, broadcasts: {}, secEvents: {},
    meta: null, stats: null, signals: [],
    route: "overview", online: true, lastLoad: 0,
    ui: { userQ: "", userFilter: "all", reportFilter: "new", logQ: "", verifyQ: "", planEdit: null }
  };

  /* ---------------- net ---------------- */
  /* ---------------- firebase auth (panel identity) ----------------
     The passcode that unlocks the panel is also the password of one Firebase
     Auth account (panel@wasi.app). That account's uid is written to
     /adminUids/<uid>, and the database rules give that uid read on admin data.
     The passcode screen stays as the second layer. */
  var FB_KEY = "AIzaSyDc76tMCaT-HA0JARkEjaEv_tH4LiV241w";
  var AUTH_BASE = "https://identitytoolkit.googleapis.com/v1/accounts:";
  var TKEY = "wasi.admin.idt", RKEY = "wasi.admin.rt";
  var TOKEN = null;

  function withAuth(url) {
    if (!TOKEN) return url;
    return url + (url.indexOf("?") >= 0 ? "&" : "?") + "auth=" + encodeURIComponent(TOKEN);
  }
  function authStore(j) {
    TOKEN = j.idToken;
    try { localStorage.setItem(TKEY, j.idToken); localStorage.setItem(RKEY, j.refreshToken); } catch (e) { }
  }
  async function authRefresh() {
    var rt = null;
    try { rt = localStorage.getItem(RKEY); } catch (e) { }
    if (!rt) return false;
    try {
      var r = await fetch("https://securetoken.googleapis.com/v1/token?key=" + FB_KEY, {
        method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: "grant_type=refresh_token&refresh_token=" + encodeURIComponent(rt)
      });
      var j = await r.json();
      if (j && j.id_token) { TOKEN = j.id_token; localStorage.setItem(TKEY, j.id_token); localStorage.setItem(RKEY, j.refresh_token); return true; }
    } catch (e) { }
    return false;
  }
  function adminEmail(id) {
    var clean = String(id || "owner").toLowerCase().replace(/[^a-z0-9._-]/g, "");
    return "adm" + (clean || "owner") + "@wasi.app";
  }
  async function authGate(pass, id) {
    var email = adminEmail(id);
    var r = await fetch(AUTH_BASE + "signInWithPassword?key=" + FB_KEY, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: email, password: pass, returnSecureToken: true })
    });
    var j = await r.json();
    if (j && j.idToken) { authStore(j); return j.localId; }
    var code = (j.error && j.error.message) || "AUTH_ERR";
    if (code === "EMAIL_NOT_FOUND" || code === "INVALID_LOGIN_CREDENTIALS") {
      var r2 = await fetch(AUTH_BASE + "signUp?key=" + FB_KEY, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email, password: pass, returnSecureToken: true })
      });
      var j2 = await r2.json();
      if (j2 && j2.idToken) { authStore(j2); return j2.localId; }
      var c2 = (j2.error && j2.error.message) || "AUTH_ERR";
      if (c2 === "EMAIL_EXISTS") throw new Error("INVALID_PASSWORD");
      throw new Error(c2);
    }
    throw new Error(code);
  }

  function api(path, opts) {
    return fetch(withAuth(BASE + path + ".json"), opts).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    });
  }
  function apiOr(path, fallback) {
    return api(path).catch(function () { return fallback === undefined ? null : fallback; });
  }
  function put(path, val) { return api(path, { method: "PUT", body: JSON.stringify(val) }); }
  function del(path) { return api(path, { method: "DELETE" }); }
  function post(path, val) { return api(path, { method: "POST", body: JSON.stringify(val) }); }

  function setConn(ok) {
    S.online = ok;
    var dot = $("connDot"), txt = $("connTxt");
    if (!dot) return;
    dot.classList.toggle("off", !ok);
    txt.textContent = ok ? "متصل بـ Firebase" : "مش متصل";
  }

  /* ---------------- privacy-safe digest ----------------
     Takes raw RTDB message trees and returns counters only.
     No body text, no sender names, no reply text is copied. */
  function digestMessages(raw) {
    var m = {
      threadByUser: {}, replyByUser: {}, msgsByUser: {}, msgDay: {},
      threadTotal: 0, replyTotal: 0, anonTotal: 0, namedTotal: 0, pinned: 0,
      outTs: {}, anonTs: {}, lastTs: {}
    };
    if (!raw || typeof raw !== "object") return m;
    Object.keys(raw).forEach(function (uid) {
      var box = raw[uid];
      if (!box || typeof box !== "object") return;
      Object.keys(box).forEach(function (mid) {
        var o = box[mid];
        if (!o || typeof o !== "object") return;
        var ts = typeof o.ts === "number" ? o.ts : 0;
        var replies = o.replies && typeof o.replies === "object" ? Object.keys(o.replies).length : 0;
        m.threadByUser[uid] = (m.threadByUser[uid] || 0) + 1;
        m.replyByUser[uid] = (m.replyByUser[uid] || 0) + replies;
        m.msgsByUser[uid] = (m.msgsByUser[uid] || 0) + 1 + replies;
        m.threadTotal++; m.replyTotal += replies;
        if (o.anon === false) m.namedTotal++; else m.anonTotal++;
        if (o.pinned) m.pinned++;
        if (ts) {
          m.msgDay[dayKey(ts)] = (m.msgDay[dayKey(ts)] || 0) + 1 + replies;
          if (!m.lastTs[uid] || ts > m.lastTs[uid]) m.lastTs[uid] = ts;
          var from = o.fromUser || (o.anon === false ? "anon_named" : null);
          if (from) {
            (m.outTs[from] = m.outTs[from] || []).push(ts);
          }
          (m.anonTs[uid] = m.anonTs[uid] || []).push(ts);
        }
        /* drop the raw row: nothing from it is kept */
      });
    });
    return m;
  }

  function digestDMs(raw, index) {
    var d = { byPair: {}, total: 0, day: {}, sent: {}, recv: {}, last: {}, recvMsgs: {}, pinned: 0 };
    if (raw && typeof raw === "object") {
      Object.keys(raw).forEach(function (pair) {
        var arr = raw[pair];
        if (!arr || typeof arr !== "object") return;
        Object.keys(arr).forEach(function (k) {
          var o = arr[k];
          if (!o || typeof o !== "object") return;
          var ts = typeof o.ts === "number" ? o.ts : 0;
          d.total++;
          d.byPair[pair] = (d.byPair[pair] || 0) + 1;
          if (o.from) d.sent[o.from] = (d.sent[o.from] || 0) + 1;
          if (o.pin) d.pinned++;
          pair.split("__").forEach(function (u) { if (u && u !== o.from) d.recvMsgs[u] = (d.recvMsgs[u] || 0) + 1; });
          if (ts) d.day[dayKey(ts)] = (d.day[dayKey(ts)] || 0) + 1;
          if (ts && (!d.last[pair] || ts > d.last[pair])) d.last[pair] = ts;
        });
      });
    }
    if (index && typeof index === "object") {
      Object.keys(index).forEach(function (uid) {
        var others = index[uid];
        if (others && typeof others === "object") d.recv[uid] = Object.keys(others).length;
      });
    }
    return d;
  }

  function countNode(raw) {
    if (!raw || typeof raw !== "object") return {};
    var out = {};
    Object.keys(raw).forEach(function (k) {
      var v = raw[k];
      out[k] = v && typeof v === "object" ? Object.keys(v).length : 0;
    });
    return out;
  }

  function countDay(raw, pick) {
    var out = {};
    if (!raw || typeof raw !== "object") return out;
    Object.keys(raw).forEach(function (uid) {
      var box = raw[uid];
      if (!box || typeof box !== "object") return;
      Object.keys(box).forEach(function (id) {
        var ts = pick(box[id]);
        if (ts) out[dayKey(ts)] = (out[dayKey(ts)] || 0) + 1;
      });
    });
    return out;
  }

  /* ---------------- load ---------------- */
  async function loadAll() {
    var res = await Promise.all([
      apiOr("/users", {}), apiOr("/sessions", {}),
      apiOr("/dm", {}), apiOr("/dmIndex", {}), apiOr("/status", {}),
      apiOr("/calls", {}), apiOr("/questions", {}), apiOr("/answers", {}),
      apiOr("/reports", {}), apiOr("/adminLog", {}), apiOr("/admins", {}),
      apiOr("/plans", {}), apiOr("/broadcasts", {})
    ]);
    S.users = res[0] || {};
    S.sessions = res[1] || {};
    S.reports = res[8] || {};
    S.adminLog = res[9] || {};
    S.admins = res[10] || {};
    S.plans = res[11] || {};
    S.broadcasts = res[12] || {};
    S.secEvents = {};   /* /security/events is not in the published rules */

    /* message counters come from /dm; /messages has no rule, so it always read empty */
    var meta = {
      threadByUser: {}, replyByUser: {}, msgsByUser: {}, msgDay: {},
      threadTotal: 0, replyTotal: 0, anonTotal: 0, namedTotal: 0, pinned: 0,
      outTs: {}, anonTs: {}, lastTs: {}
    };
    meta.dm = digestDMs(res[2], res[3]);
    meta.pinned = meta.dm.pinned || 0;
    meta.msgDay = meta.dm.day || {};
    Object.keys(meta.dm.sent).forEach(function (u) {
      meta.msgsByUser[u] = (meta.msgsByUser[u] || 0) + meta.dm.sent[u];
    });
    Object.keys(meta.dm.recvMsgs).forEach(function (u) {
      meta.msgsByUser[u] = (meta.msgsByUser[u] || 0) + meta.dm.recvMsgs[u];
    });
    meta.statusByUser = countNode(res[4]);
    meta.statusDay = countDay(res[4], function (o) { return o && o.ts; });
    meta.callsByUser = countNode(res[5]);
    meta.callDay = countDay(res[5], function (o) { return o && o.ts; });
    /* /questions and /answers are owner-only by rule: an admin can never read them */
    meta.qByUser = {};
    meta.ansByUser = {};
    S.meta = meta;
    S.stats = computeStats();
    S.signals = computeSignals();
    S.lastLoad = Date.now();
    setConn(true);
    paintChrome();
  }

  /* ---------------- stats ---------------- */
  function computeStats() {
    var m = S.meta, users = S.users, uids = Object.keys(users);
    var now = Date.now(), d1 = startOfDay(0), d7 = startOfDay(6), d30 = startOfDay(29);
    var st = {
      users: uids.length, activeToday: 0, active7: 0, active30: 0,
      newToday: 0, new7: 0, new30: 0, neverSeen: 0,
      banned: 0, suspended: 0, verified: 0, withPlan: 0,
      msgThreads: m.threadTotal, msgReplies: m.replyTotal, msgs: m.threadTotal + m.replyTotal,
      anon: m.anonTotal, named: m.namedTotal,
      dm: m.dm.total, status: 0, calls: 0, questions: 0, answers: 0,
      sessions: Object.keys(S.sessions).length,
      sessions30m: 0, multiSession: 0,
      reportsNew: 0, reportsOpen: 0, reportsTotal: 0,
      byPlan: {}, daily: []
    };
    Object.keys(m.statusByUser).forEach(function (k) { st.status += m.statusByUser[k]; });
    Object.keys(m.callsByUser).forEach(function (k) { st.calls += m.callsByUser[k]; });
    /* questions/answers are owner-only by rule: nothing to add here */

    uids.forEach(function (u) {
      var x = users[u] || {};
      if (x.lastSeen) {
        if (x.lastSeen >= d1) st.activeToday++;
        if (x.lastSeen >= d7) st.active7++;
        if (x.lastSeen >= d30) st.active30++;
      } else st.neverSeen++;
      if (x.created) {
        if (x.created >= d1) st.newToday++;
        if (x.created >= d7) st.new7++;
        if (x.created >= d30) st.new30++;
      }
      if (x.banned) st.banned++;
      if (x.suspendedUntil && x.suspendedUntil > now) st.suspended++;
      if (x.verified) st.verified++;
      var plan = x.plan || "free";
      if (x.plan) st.withPlan++;
      st.byPlan[plan] = (st.byPlan[plan] || 0) + 1;
    });

    var sessByUser = {};
    Object.keys(S.sessions).forEach(function (t) {
      var s = S.sessions[t] || {};
      if (s.last && now - s.last < 30 * 60000) st.sessions30m++;
      if (s.u) sessByUser[s.u] = (sessByUser[s.u] || 0) + 1;
    });
    Object.keys(sessByUser).forEach(function (u) { if (sessByUser[u] > 1) st.multiSession++; });
    st.sessByUser = sessByUser;

    Object.keys(S.reports).forEach(function (id) {
      var r = S.reports[id] || {};
      st.reportsTotal++;
      if ((r.status || "new") === "new") st.reportsNew++;
      if ((r.status || "new") === "new" || r.status === "reviewing") st.reportsOpen++;
    });

    st.daily = dayList(14).map(function (d) {
      var newUsers = 0, msgs = 0, dms = 0;
      uids.forEach(function (u) { if (users[u] && users[u].created && dayKey(users[u].created) === d.key) newUsers++; });
      msgs = m.msgDay[d.key] || 0;
      dms = m.dm.day[d.key] || 0;
      return { label: d.label, newUsers: newUsers, msgs: msgs, dms: dms, key: d.key };
    });
    return st;
  }

  /* ---------------- security signals (metadata only) ---------------- */
  function burst(tsList, windowMs) {
    if (!tsList || !tsList.length) return 0;
    var a = tsList.slice().sort(function (x, y) { return x - y; });
    var best = 0, j = 0;
    for (var i = 0; i < a.length; i++) {
      while (a[i] - a[j] > windowMs) j++;
      if (i - j + 1 > best) best = i - j + 1;
    }
    return best;
  }
  function computeSignals() {
    var m = S.meta, out = [], now = Date.now();
    if (!m) return out;

    Object.keys(m.outTs).forEach(function (u) {
      if (u === "anon_named") return;
      var n = burst(m.outTs[u], 10 * 60000);
      if (n >= 8) out.push({ sev: "high", type: "spam", subject: u, title: "إرسال مكثف", detail: n + " رسالة في أقل من ١٠ دقايق من نفس الحساب" });
      else if (n >= 4) out.push({ sev: "med", type: "spam", subject: u, title: "إرسال متكرر", detail: n + " رسالة في أقل من ١٠ دقايق" });
    });
    Object.keys(m.anonTs).forEach(function (u) {
      var n = burst(m.anonTs[u], 60 * 60000);
      if (n >= 12) out.push({ sev: "high", type: "spam", subject: u, title: "صندوق متعرض لسبام", detail: n + " رسالة مجهولة خلال ساعة" });
      else if (n >= 6) out.push({ sev: "med", type: "spam", subject: u, title: "ضغط على الصندوق", detail: n + " رسالة مجهولة خلال ساعة" });
    });
    Object.keys(S.sessions).forEach(function (t) {
      var s = S.sessions[t] || {};
      if (!s.u) return;
      var acc = S.users[s.u];
      if (!acc) return;
      if (acc.created && s.created && s.created - acc.created < 5 * 60000 && (S.stats.sessByUser[s.u] || 0) > 1) {
        out.push({ sev: "med", type: "access", subject: s.u, title: "دخول غريب بعد التسجيل", detail: "أكتر من جلسة اتفتحت بعد التسجيل بدقايق" });
      }
    });
    Object.keys(S.stats.sessByUser || {}).forEach(function (u) {
      if (S.stats.sessByUser[u] >= 3) out.push({ sev: "low", type: "access", subject: u, title: "جلسات متعددة", detail: S.stats.sessByUser[u] + " جلسات مفتوحة لنفس الحساب" });
    });
    Object.keys(S.users).forEach(function (u) {
      var x = S.users[u] || {};
      if (x.created && now - x.created < 24 * 3600000 && (m.msgsByUser[u] || 0) === 0 && (m.outTs[u] || []).length >= 10) {
        out.push({ sev: "high", type: "spam", subject: u, title: "حساب جديد بيبعت بغزارة", detail: "حساب عمره أقل من ٢٤ ساعة وبعت " + m.outTs[u].length + " رسالة" });
      }
    });
    var order = { high: 0, med: 1, low: 2 };
    out.sort(function (a, b) { return order[a.sev] - order[b.sev]; });
    return out;
  }

  /* ---------------- auth ---------------- */
  function readSession() {
    try { return JSON.parse(sessionStorage.getItem(SESS_KEY) || "null"); } catch (e) { return null; }
  }
  function writeSession(a) {
    try { sessionStorage.setItem(SESS_KEY, JSON.stringify(a)); } catch (e) { }
  }
  function clearSession() {
    try { sessionStorage.removeItem(SESS_KEY); } catch (e) { }
    S.admin = null;
  }
  async function tryLogin(pass) {
    var h = await sha256hex(pass);
    var admins = await apiOr("/admins", {}) || {};
    var ids = Object.keys(admins);
    for (var i = 0; i < ids.length; i++) {
      var a = admins[ids[i]] || {};
      if (!a.passHash) continue;
      var ok = a.passHash === h;
      if (!ok && a.salt) ok = (await sha256hex(a.salt + ":" + pass)) === a.passHash;
      if (ok) {
        return { id: ids[i], name: a.name || ids[i], role: a.role || "analyst" };
      }
    }
    if (h === OWNER_HASH) return { id: "owner", name: "المالك", role: "owner" };
    return null;
  }
  /* sign in with a real app account: the password is checked by Firebase Auth
     and the account must already be an admin in /adminUids */
  async function appAccountLogin(user, pass) {
    var r = await fetch(AUTH_BASE + "signInWithPassword?key=" + FB_KEY, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: user + "@wasi.app", password: pass, returnSecureToken: true })
    });
    var j = await r.json();
    if (!j || !j.idToken) return null;
    authStore(j);
    var isAdmin = await apiOr("/adminUids/" + j.localId, false);
    if (isAdmin !== true) return { notAdmin: true };
    var rec = await apiOr("/admins/" + user, null);
    return { id: user, name: (rec && rec.name) || user, role: (rec && rec.role) || "owner", at: Date.now() };
  }
  var GATE_ALT = false;
  async function doLogin() {
    var pass = $("gatePass").value;
    var user = ($("gateUser") && $("gateUser").value || "").trim().toLowerCase();
    if (!pass) { $("gateErr").textContent = GATE_ALT ? "اكتب كود الدخول" : "اكتب كلمة السر"; return; }
    if (!GATE_ALT && !user) { $("gateErr").textContent = "اكتب اسم المستخدم"; return; }
    if (GATE_ALT) user = "";
    $("gateBtn").disabled = true;
    $("gateErr").textContent = "";
    if (user) {
      try {
        var acc = await appAccountLogin(user, pass);
        if (acc && acc.notAdmin) { $("gateErr").textContent = "الحساب ده مش أدمن"; $("gateBtn").disabled = false; return; }
        if (!acc) { $("gateErr").textContent = "الاسم أو كلمة السر غلط"; $("gateBtn").disabled = false; return; }
        S.admin = acc;
        writeSession(acc);
        await enterApp();
        return;
      } catch (e) {
        $("gateErr").textContent = "مش قادر أوصل لـ Firebase — اتأكد من النت";
        $("gateBtn").disabled = false; return;
      }
    }
    try {
      var a = await tryLogin(pass);
      if (!a) { $("gateErr").textContent = "كود الدخول غلط"; $("gateBtn").disabled = false; return; }
      var uid = null;
      try { uid = await authGate(pass, a.id); }
      catch (e) {
        var m = String(e && e.message || "");
        if (m === "WEAK_PASSWORD : Password should be at least 6 characters") m = "كود الدخول لازم ٦ حروف على الأقل عشان يشتغل كبصمة دخول";
        if (m === "INVALID_PASSWORD" || m === "INVALID_LOGIN_CREDENTIALS") m = "الكود صح للوحة بس مش مطابق لبصمة Firebase — استخدم نفس الكود اللي دخلت بيه أول مرة";
        $("gateErr").textContent = m || "مش قادر أدخّلك على Firebase";
        $("gateBtn").disabled = false; return;
      }
      if (uid) { try { await api("/adminUids/" + uid, { method: "PUT", body: "true" }); } catch (e) { } }
      a.at = Date.now();
      S.admin = a;
      writeSession(a);
      await enterApp();
    } catch (e) {
      $("gateErr").textContent = "مش قادر أوصل لـ Firebase — اتأكد من النت";
      $("gateBtn").disabled = false;
    }
  }
  (function () {
    var a = $("gateAlt");
    if (!a) return;
    function setAlt(on) {
      GATE_ALT = on;
      var u = $("gateUser"), p = $("gatePass");
      if (u) { u.style.display = on ? "none" : ""; }
      if (p) p.placeholder = on ? "كود الإدارة" : "كلمة السر";
      a.textContent = on ? "رجوع لدخول الحساب" : "دخول بكود إدارة قديم";
    }
    a.onclick = function (ev) { ev.preventDefault(); setAlt(!GATE_ALT); };
  })();

  async function bootToken() { await authRefresh(); }

  async function enterApp() {
    $("gate").classList.add("hide");
    $("app").classList.remove("hide");
    paintChrome();
    try { await loadAll(); } catch (e) { setConn(false); }
    route();
  }

  function setCount(id, n, hot) {
    var el = $(id);
    if (!el) return;
    el.textContent = num(n);
    el.style.display = n ? "" : "none";
    el.classList.toggle("hot", !!hot);
  }
  function paintChrome() {
    var a = S.admin;
    if (!a) return;
    $("whoChip").innerHTML = "<b>" + esc(a.name) + "</b> · " + esc(roleLabel(a.role));
    setCount("cntUsers", S.stats ? S.stats.users : 0);
    setCount("cntReports", S.stats ? S.stats.reportsOpen : 0, S.stats && S.stats.reportsNew);
    setCount("cntVerified", S.stats ? S.stats.verified : 0);
    setCount("cntAdmins", Object.keys(S.admins || {}).length);
    setCount("cntSecurity", S.signals ? S.signals.length : 0, S.signals && S.signals.length);
  }

  /* ---------------- toast / modal ---------------- */
  var toastT = null;
  function toast(msg, kind) {
    var el = $("toast");
    el.textContent = msg;
    el.className = "on" + (kind ? " " + kind : "");
    clearTimeout(toastT);
    toastT = setTimeout(function () { el.className = ""; }, 2600);
  }
  function confirmBox(title, text, okLabel, danger) {
    return new Promise(function (resolve) {
      var host = $("modalHost");
      host.innerHTML =
        '<div class="modal"><div class="box"><h3>' + esc(title) + '</h3><p>' + esc(text) + '</p>' +
        '<div class="acts"><button class="btn ' + (danger ? "danger" : "") + '" id="mdOk">' + esc(okLabel || "تأكيد") + '</button>' +
        '<button class="btn ghost" id="mdNo">إلغاء</button></div></div></div>';
      var done = function (v) { host.innerHTML = ""; resolve(v); };
      $("mdOk").onclick = function () { done(true); };
      $("mdNo").onclick = function () { done(false); };
      host.querySelector(".modal").onclick = function (e) { if (e.target.className === "modal") done(false); };
    });
  }

  /* ---------------- log ---------------- */
  async function logAction(action, target, note) {
    if (!S.admin) return;
    try {
      await post("/adminLog", {
        ts: Date.now(), admin: S.admin.id, adminName: S.admin.name, role: S.admin.role,
        action: action, target: target || "", note: note || ""
      });
    } catch (e) { /* log failure must not block the action */ }
  }

  /* ---------------- router ---------------- */
  var SCREENS = {};
  function route() {
    var name = (location.hash || "#overview").replace("#", "");
    if (!SCREENS[name]) name = "overview";
    S.route = name;
    Array.prototype.forEach.call(document.querySelectorAll("#nav a"), function (a) {
      a.classList.toggle("on", a.getAttribute("data-nav") === name);
    });
    var el = $("view");
    /* no session: go to the login gate instead of showing an error */
    if (!S.admin) {
      var g = $("gate"), ap = $("app");
      if (g) g.classList.remove("hide");
      if (ap) ap.classList.add("hide");
      return;
    }
    if (!S.stats) { el.innerHTML = '<div class="skeleton">بيحمّل…</div>'; return; }
    try {
      el.innerHTML = SCREENS[name]();
    } catch (err) {
      el.innerHTML = '<div class="card"><h3 style="margin:0 0 8px">تعذّر تحميل الشاشة</h3>' +
        '<p style="color:#667781;font-size:13px;margin:0 0 12px">حصل خطأ وإحنا بنرسم الشاشة دي. جرّب تحديث البيانات.</p>' +
        '<button class="btn" id="screenRetry">تحديث البيانات</button></div>';
      var rb = $("screenRetry");
      if (rb) rb.onclick = function () { refresh(); };
      try { console.warn("screen error:", name, err && err.message); } catch (e) {}
      return;
    }
    paintChrome();
    if (typeof SCREENS["_" + name] === "function") {
      try { SCREENS["_" + name](); }
      catch (err2) { toast("الشاشة اتفتحت بس فيه جزء مش قادر يشتغل", "bad"); try { console.warn("screen hook error:", name, err2 && err2.message); } catch (e) {} }
    }
    window.scrollTo(0, 0);
  }

  function refresh() {
    loadAll().then(route).catch(function () { setConn(false); toast("مش قادر أجيب الداتا", "bad"); });
  }

  /* expose for part 2 */
  window.__WASI = {
    S: S, $: $, esc: esc, num: num, dt: dt, dOnly: dOnly, ago: ago, sameDay: sameDay,
    dayKey: dayKey, startOfDay: startOfDay, dayList: dayList, api: api, apiOr: apiOr,
    put: put, del: del, post: post, can: can, roleLabel: roleLabel, ROLES: ROLES,
    toast: toast, confirmBox: confirmBox, logAction: logAction, refresh: refresh,
    route: route, loadAll: loadAll, paintChrome: paintChrome, SCREENS: SCREENS,
    clearSession: clearSession, sha256hex: sha256hex, setConn: setConn,
    doLogin: doLogin, enterApp: enterApp, readSession: readSession, OWNER_HASH: OWNER_HASH,
    burst: burst, setScreen: function (k, fn) { SCREENS[k] = fn; }
  };
})();
/* ============================================================
   part 2a — shared bits, overview, users, user drawer
   ============================================================ */
(function () {
  "use strict";
  var W = window.__WASI, S = W.S, esc = W.esc, num = W.num, $ = W.$;

  function badge(txt, kind) { return '<span class="badge ' + (kind || "mute") + '">' + esc(txt) + "</span>"; }
  function av(u, name) {
    var x = S.users[u] || {};
    var pic = x.avatar && String(x.avatar).slice(0, 5) === "data:" ? ' style="background-image:url(' + x.avatar + ')"' : "";
    var ch = x.avatar && String(x.avatar).slice(0, 5) !== "data:" ? x.avatar : (name || u || "?").slice(0, 1).toUpperCase();
    return '<div class="av"' + pic + ">" + (pic ? "" : esc(ch)) + "</div>";
  }
  function userBadges(u) {
    var x = S.users[u] || {}, out = [];
    if (x.banned) out.push(badge("موقوف", "bad"));
    if (x.suspendedUntil && x.suspendedUntil > Date.now()) out.push(badge("تعليق مؤقت", "warn"));
    if (x.verified) out.push(badge("موثّق", "ok"));
    if (x.plan && x.plan !== "free") out.push(badge(planName(x.plan), "info"));
    if (!out.length) out.push(badge("نشط", "mute"));
    return out.join(" ");
  }
  function kpi(k, v, d, cls) {
    return '<div class="kpi ' + (cls || "") + '"><div class="k">' + esc(k) + '</div><div class="v">' + v + "</div>" +
      (d ? '<div class="d">' + esc(d) + "</div>" : "") + "</div>";
  }
  function actBtn(act, id, label, cls) {
    return '<button class="btn sm ' + (cls || "ghost") + '" data-act="' + act + '" data-id="' + esc(id) + '">' + esc(label) + "</button>";
  }
  function denyNote() {
    if (W.can("view") && S.admin.role !== "analyst") return "";
    return '<div class="note warn" style="margin-bottom:12px">دورك <b>' + esc(W.roleLabel(S.admin.role)) + "</b> — العرض بس، مفيش تعديل.</div>";
  }
  var PLAN_NAMES = { free: "مجاني", plus: "بلس", pro: "برو" };
  function planName(id) { return (S.plans[id] && S.plans[id].name) || PLAN_NAMES[id] || id; }
  W.badge = badge; W.av = av; W.userBadges = userBadges; W.actBtn = actBtn; W.denyNote = denyNote; W.kpi = kpi; W.planName = planName;

  /* ==================== overview ==================== */
  W.setScreen("overview", function () {
    var st = S.stats, m = S.meta;
    var maxMsg = Math.max.apply(null, st.daily.map(function (d) { return d.msgs; }).concat([1]));
    var maxNew = Math.max.apply(null, st.daily.map(function (d) { return d.newUsers; }).concat([1]));
    var every = window.innerWidth < 620 ? 3 : 2;
    var bars = st.daily.map(function (d, i) {
      var h1 = d.msgs ? Math.max(4, Math.round((d.msgs / maxMsg) * 100)) : 0;
      var h2 = d.newUsers ? Math.max(4, Math.round((d.newUsers / maxNew) * 100)) : 0;
      return '<div class="col" title="' + esc(d.label + " · " + d.msgs + " رسالة · " + d.newUsers + " حساب جديد") + '">' +
        '<div class="num">' + (d.msgs ? d.msgs : "") + "</div>" +
        '<div class="stack"><div class="b2" style="height:' + h2 + '%"></div><div class="b1" style="height:' + h1 + '%"></div></div>' +
        '<div class="lb">' + (i % every === 0 ? esc(d.label) : "") + "</div></div>";
    }).join("");

    var recent = Object.keys(S.users).map(function (u) { return { u: u, x: S.users[u] || {} }; })
      .sort(function (a, b) { return (b.x.created || 0) - (a.x.created || 0); }).slice(0, 6)
      .map(function (o) {
        return '<div class="row"><div class="grow" style="display:flex;align-items:center;gap:9px">' + av(o.u, o.x.name) +
          '<div class="grow"><div class="t">' + esc(o.x.name || o.u) + '</div><div class="s">@' + esc(o.u) + " · " + esc(W.ago(o.x.created)) + "</div></div></div>" +
          actBtn("user.open", o.u, "فتح") + "</div>";
      }).join("") || '<div class="empty">مفيش حسابات</div>';

    return '<div class="pagehead"><div><h1>نظرة عامة</h1><p>كل الأرقام دي متقرية لايف من Firebase بتاع Wasi · آخر تحديث ' + esc(W.ago(S.lastLoad)) + "</p></div>" +
      '<div class="right">' + badge("بيانات حقيقية", "ok") + badge("مفيش وصول لنص الرسايل", "info") + "</div></div>" +
      '<div class="kpis">' +
      kpi("إجمالي المستخدمين", num(st.users), st.new7 + " حساب جديد في ٧ أيام", "green") +
      kpi("نشطين النهاردة", num(st.activeToday), st.active7 + " في آخر ٧ أيام") +
      kpi("حسابات جديدة النهاردة", num(st.newToday), st.new30 + " في آخر ٣٠ يوم") +
      kpi("رسايل", num(st.msgs), num(st.msgThreads) + " محادثة · " + num(st.msgReplies) + " رد") +
      kpi("محادثات خاصة", "—", "القواعد بتمنع الأدمن يقراها") +
      kpi("مكالمات", num(st.calls), num(st.status) + " حالة") +
      kpi("بلاغات مفتوحة", num(st.reportsOpen), st.reportsTotal + " إجمالي", st.reportsNew ? "bad" : "") +
      kpi("موقوفين", num(st.banned), num(st.suspended) + " تعليق مؤقت", st.banned ? "warn" : "") +
      "</div>" +
      '<div class="split">' +
      '<div class="stack">' +
      '<div class="card"><div class="hd"><h2>حركة آخر ١٤ يوم</h2><span class="s">رسايل + حسابات جديدة</span>' +
      '<div class="right"><div class="legend"><span><i style="background:linear-gradient(180deg,#00c39a,#00a884)"></i>رسايل</span><span><i style="background:#cdeee4"></i>حسابات جديدة</span></div></div></div>' +
      '<div class="bd"><div class="chart">' + bars + "</div></div></div>" +
      '<div class="card"><div class="hd"><h2>أحدث الحسابات</h2><div class="right">' + actBtn("nav.users", "", "كل المستخدمين") + "</div></div>" +
      '<div class="list">' + recent + "</div></div>" +
      "</div>" +
      '<div class="stack">' +
      '<div class="card"><div class="hd"><h2>الخصوصية</h2></div><div class="bd">' +
      '<div class="note ok"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4.5" y="10.5" width="15" height="9.5" rx="2.5"/><path d="M8 10.5V7.8a4 4 0 0 1 8 0v2.7"/></svg>' +
      "<div><b>اللوحة مبتعرضش نص أي رسالة.</b><br>الكود بياخد من كل رسالة الوقت والعلامات بس (مجهولة، عدد الردود، التفاعل)، والنص بيتمسح فورًا ومش بيتخزن في الصفحة ولا بيتعرض في أي شاشة. مفيش بحث في نص الرسايل ولا تصدير ليها.</div></div>" +
      '<div class="note warn" style="margin-top:10px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3.6 21 19.4H3L12 3.6Z" stroke-linejoin="round"/></svg>' +
      "<div><b>ملاحظة لازم تتقال:</b> قاعدة البيانات نفسها مفتوحة للقراءة دلوقتي، يعني أي حد عنده الرابط يقدر يقرا الرسايل مباشرة. المنع هنا في اللوحة، مش في التخزين — عشان يبقى منع حقيقي لازم تشفير في التطبيق أو قواعد Firebase.</div></div>" +
      "</div></div>" +
      '<div class="card"><div class="hd"><h2>حالة النظام</h2></div><div class="bd"><dl class="kv">' +
      "<dt>Firebase</dt><dd>" + (S.online ? badge("متصل", "ok") : badge("مفصول", "bad")) + "</dd>" +
      "<dt>جلسات مفتوحة</dt><dd>" + num(st.sessions) + "</dd>" +
      "<dt>جلسات نشطة (٣٠ د)</dt><dd>" + num(st.sessions30m) + "</dd>" +
      "<dt>حسابات بجلسات متعددة</dt><dd>" + num(st.multiSession) + "</dd>" +
      "<dt>مؤشرات أمان</dt><dd>" + num(S.signals.length) + "</dd>" +
      "<dt>دورك</dt><dd>" + esc(W.roleLabel(S.admin.role)) + "</dd>" +
      "</dl></div></div>" +
      "</div></div>";
  });

  /* ==================== users ==================== */
  function userList() {
    var q = (S.ui.userQ || "").trim().toLowerCase();
    var f = S.ui.userFilter || "all";
    var now = Date.now(), d1 = W.startOfDay(0);
    return Object.keys(S.users).map(function (u) { return { u: u, x: S.users[u] || {} }; })
      .filter(function (o) {
        if (q && !(o.u.toLowerCase().indexOf(q) > -1 || String(o.x.name || "").toLowerCase().indexOf(q) > -1)) return false;
        if (f === "banned") return !!o.x.banned;
        if (f === "verified") return !!o.x.verified;
        if (f === "today") return o.x.lastSeen && o.x.lastSeen >= d1;
        if (f === "new") return o.x.created && o.x.created >= W.startOfDay(6);
        return true;
      })
      .sort(function (a, b) { return (b.x.lastSeen || b.x.created || 0) - (a.x.lastSeen || a.x.created || 0); });
  }
  function userTable(rows) {
    if (!rows.length) return '<div class="empty"><div class="ic">🔍</div>مفيش نتايج</div>';
    return '<div class="tblwrap"><table class="tbl"><thead><tr>' +
      "<th>المستخدم</th><th>الانضمام</th><th>آخر ظهور</th><th>رسايل</th><th>محادثات</th><th>الحالة</th><th></th>" +
      "</tr></thead><tbody>" +
      rows.map(function (o) {
        return "<tr>" +
          '<td><div class="who">' + av(o.u, o.x.name) + '<div><div class="n">' + esc(o.x.name || o.u) + '</div><div class="u">@' + esc(o.u) + "</div></div></div></td>" +
          '<td class="num dim">' + esc(W.dOnly(o.x.created)) + "</td>" +
          '<td class="num dim">' + esc(W.ago(o.x.lastSeen)) + "</td>" +
          '<td class="num" title="القواعد بتمنع الأدمن يقراها">—</td>' +
          '<td class="num" title="القواعد بتمنع الأدمن يقراها">—</td>' +
          "<td>" + userBadges(o.u) + "</td>" +
          '<td class="acts">' + actBtn("user.open", o.u, "إدارة", "") + "</td>" +
          "</tr>";
      }).join("") + "</tbody></table></div>";
  }
  W.userList = userList; W.userTable = userTable;

  W.setScreen("users", function () {
    var rows = userList();
    var f = S.ui.userFilter;
    var tab = function (k, l) { return '<button data-act="user.filter" data-id="' + k + '" class="' + (f === k ? "on" : "") + '">' + l + "</button>"; };
    return '<div class="pagehead"><div><h1>المستخدمون</h1><p>' + num(Object.keys(S.users).length) + " حساب · " + num(rows.length) + " معروض</p></div>" +
      '<div class="right"><div class="searchbox"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4" stroke-linecap="round"/></svg>' +
      '<input type="search" id="userQ" placeholder="اسم المستخدم أو الاسم" value="' + esc(S.ui.userQ) + '" /></div>' +
      actBtn("users.reload", "", "تحديث") + "</div></div>" + denyNote() +
      '<div class="card"><div class="hd"><div class="tabs">' + tab("all", "الكل") + tab("today", "نشطين النهاردة") + tab("new", "جداد") + tab("banned", "موقوفين") + tab("verified", "موثّقين") + "</div></div>" +
      '<div id="userTableHost">' + userTable(rows) + "</div></div>";
  });
  W.setScreen("_users", function () {
    var el = $("userQ");
    if (el) {
      el.addEventListener("input", function () {
        S.ui.userQ = el.value;
        var host = $("userTableHost");
        if (host) host.innerHTML = userTable(userList());
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      });
    }
  });

  /* ==================== user drawer ==================== */
  function openUser(u) {
    var x = S.users[u];
    if (!x) { W.toast("الحساب مش موجود", "bad"); return; }
    var m = S.meta;
    var sess = Object.keys(S.sessions).filter(function (t) { return (S.sessions[t] || {}).u === u; });
    var rep = Object.keys(S.reports).filter(function (id) { return (S.reports[id] || {}).target === u; });
    var planOpts = ["free", "plus", "pro"].map(function (p) {
      return '<option value="' + p + '"' + ((x.plan || "free") === p ? " selected" : "") + ">" + esc(planName(p)) + "</option>";
    }).join("");
    $("drawerTitle").textContent = x.name || u;
    $("drawerBody").innerHTML =
      '<div style="display:flex;gap:12px;align-items:center;margin-bottom:14px">' + av(u, x.name) +
      '<div><div style="font-size:15px;font-weight:700">' + esc(x.name || u) + '</div><div class="soft mono">@' + esc(u) + "</div></div>" +
      '<div style="margin-inline-start:auto">' + userBadges(u) + "</div></div>" +
      '<div class="kpis" style="grid-template-columns:1fr 1fr;margin-bottom:12px">' +
      kpi("رسايل وصلته", "—") +
      kpi("محادثات خاصة", "—") +
      kpi("حالات", "—") +
      kpi("مكالمات", num(m.callsByUser[u] || 0)) +
      kpi("أسئلة", "—") +
      kpi("إجابات", "—") +
      "</div>" +
      '<dl class="kv" style="margin-bottom:14px">' +
      "<dt>تاريخ التسجيل</dt><dd>" + esc(W.dt(x.created)) + "</dd>" +
      "<dt>آخر ظهور</dt><dd>" + esc(W.dt(x.lastSeen)) + " · " + esc(W.ago(x.lastSeen)) + "</dd>" +
      "<dt>زيارات البروفايل</dt><dd>" + num(x.visits) + "</dd>" +
      "<dt>جلسات</dt><dd>" + num(sess.length) + "</dd>" +
      "<dt>بلاغات عليه</dt><dd>" + num(rep.length) + "</dd>" +
      "<dt>كلمة السر</dt><dd>" + (x.salt ? badge("v2 + salt", "ok") : badge("v1 بدون salt", "warn")) + "</dd>" +
      "<dt>الظهور أونلاين</dt><dd>" + (x.showOnline === false ? "مخفي" : "ظاهر") + "</dd>" +
      "</dl>" +
      '<div class="field"><label>الخطة</label><select id="dPlan"' + (W.can("plans") ? "" : " disabled") + ">" + planOpts + "</select></div>" +
      '<div class="field"><label>ملاحظة إدارية (بتتخزن على الحساب)</label><textarea id="dNote" placeholder="ملاحظة داخلية مش بيشوفها المستخدم">' + esc(x.adminNote || "") + "</textarea></div>";
    $("drawerFoot").innerHTML =
      (W.can("ban") ? (x.banned ? actBtn("user.unban", u, "رفع الإيقاف", "") : actBtn("user.ban", u, "إيقاف الحساب", "danger")) +
        actBtn("user.suspend24", u, "تعليق ٢٤ ساعة", "danger") +
        actBtn("user.suspend7", u, "تعليق ٧ أيام", "danger") : "") +
      (W.can("verify") ? actBtn("user.verify", u, x.verified ? "شيل التوثيق" : "توثيق", "") : "") +
      (W.can("note") ? actBtn("user.saveNote", u, "حفظ", "") : "") +
      '<div class="dim" style="font-size:11.5px;line-height:1.7;margin-top:10px">حذف الحساب متوقف عن قصد: مش قادر يمسح أسئلة وإجابات المستخدم بالقواعد، فالحساب كان بيتشال نصّه. استخدم «إيقاف» — ده الإجراء اللي شغال وبيترجع.</div>';
    $("scrim").classList.add("on");
    $("drawer").classList.add("on");
  }
  function closeDrawer() {
    $("scrim").classList.remove("on");
    $("drawer").classList.remove("on");
  }
  W.openUser = openUser; W.closeDrawer = closeDrawer;
})();
/* ============================================================
   part 2b — reports, verified, numbers, security
   ============================================================ */
(function () {
  "use strict";
  var W = window.__WASI, S = W.S, esc = W.esc, num = W.num, $ = W.$;
  var badge = W.badge, av = W.av, actBtn = W.actBtn;

  var REPORT_TYPES = { spam: "سبام", abuse: "إساءة", impersonation: "انتحال شخصية", scam: "نصب", other: "تاني" };
  var REPORT_STATUS = { new: ["جديد", "bad"], reviewing: ["تحت المراجعة", "warn"], actioned: ["اتصرف", "ok"], dismissed: ["اتجاهل", "mute"] };

  /* ==================== reports ==================== */
  W.setScreen("reports", function () {
    var f = S.ui.reportFilter;
    var all = Object.keys(S.reports).map(function (id) { return { id: id, r: S.reports[id] || {} }; })
      .sort(function (a, b) { return (b.r.ts || 0) - (a.r.ts || 0); });
    var counts = { all: all.length, new: 0, reviewing: 0, actioned: 0, dismissed: 0 };
    all.forEach(function (o) { var s = o.r.status || "new"; counts[s] = (counts[s] || 0) + 1; });
    var rows = all.filter(function (o) { return f === "all" ? true : (o.r.status || "new") === f; });

    var tab = function (k, l) { return '<button data-act="report.filter" data-id="' + k + '" class="' + (f === k ? "on" : "") + '">' + l + " (" + num(counts[k] || 0) + ")</button>"; };

    var body = rows.length ? rows.map(function (o) {
      var r = o.r, st = REPORT_STATUS[r.status || "new"] || REPORT_STATUS.new;
      var target = r.target ? (S.users[r.target] ? esc(S.users[r.target].name || r.target) : esc(r.target)) : "—";
      return '<div class="card" style="margin-bottom:10px"><div class="hd">' +
        '<div style="display:flex;align-items:center;gap:9px">' + (r.target ? av(r.target, target) : "") +
        '<div><h2>' + esc(REPORT_TYPES[r.type] || r.type || "بلاغ") + " · " + target + "</h2>" +
        '<div class="s">#' + esc(o.id) + " · " + esc(W.dt(r.ts)) + (r.reporter ? " · من " + esc(r.reporter) : " · مجهول") + "</div></div></div>" +
        '<div class="right">' + badge(st[0], st[1]) + "</div></div>" +
        '<div class="bd"><div style="font-size:13px;line-height:1.7;color:#3b4a54">' + esc(r.reason || "مفيش تفاصيل") + "</div>" +
        (r.note ? '<div class="note" style="margin-top:10px">ملاحظة الإدارة: ' + esc(r.note) + "</div>" : "") +
        '<div class="btnrow" style="margin-top:11px">' +
        actBtn("report.status", o.id + "|reviewing", "تحت المراجعة") +
        actBtn("report.status", o.id + "|actioned", "اتصرف") +
        actBtn("report.status", o.id + "|dismissed", "تجاهل") +
        (r.target ? actBtn("report.ban", r.target + "|" + o.id, "إيقاف الهدف", "danger") : "") +
        "</div></div></div>";
    }).join("") : '<div class="card"><div class="empty"><div class="ic">📭</div>' +
      "<b>مفيش بلاغات في الفلتر ده.</b><br><br>التطبيق بيبعت البلاغات فعلاً: من قائمة المحادثة ← «إبلاغ»، ومن قائمة المستخدم. أول ما حد يبلّغ هتلاقيه هنا.<br>" +
      "البلاغ بيتكتب في <span class='mono'>/reports/{id}</span> بالشكل: " +
      '<span class="mono">{ts, target, type, reason, reporter, status}</span>.' +
      "</div></div>";

    return '<div class="pagehead"><div><h1>البلاغات</h1><p>' + num(counts.new) + " جديد · " + num(counts.all) + " إجمالي</p></div>" +
      '<div class="right">' + actBtn("reports.reload", "", "تحديث") + "</div></div>" +
      '<div class="card" style="margin-bottom:12px"><div class="hd"><div class="tabs">' +
      tab("new", "جديد") + tab("reviewing", "تحت المراجعة") + tab("actioned", "اتصرف") + tab("dismissed", "اتجاهل") + tab("all", "الكل") +
      "</div></div></div>" + body;
  });

  /* ==================== verified ==================== */
  W.setScreen("verified", function () {
    var q = (S.ui.verifyQ || "").trim().toLowerCase();
    var verified = Object.keys(S.users).filter(function (u) { return (S.users[u] || {}).verified; })
      .map(function (u) { return { u: u, x: S.users[u] }; });
    var cands = Object.keys(S.users).filter(function (u) { return !(S.users[u] || {}).verified; })
      .filter(function (u) { return !q || u.toLowerCase().indexOf(q) > -1 || String((S.users[u] || {}).name || "").toLowerCase().indexOf(q) > -1; })
      .sort(function (a, b) { return (S.users[b].lastSeen || 0) - (S.users[a].lastSeen || 0); }).slice(0, 12);

    var list = verified.length ? verified.map(function (o) {
      return '<div class="row"><div class="grow" style="display:flex;align-items:center;gap:9px">' + av(o.u, o.x.name) +
        '<div class="grow"><div class="t">' + esc(o.x.name || o.u) + ' <span class="badge ok">موثّق</span></div>' +
        '<div class="s">@' + esc(o.u) + " · " + esc(W.ago(o.x.lastSeen)) + "</div></div></div>" +
        actBtn("user.verify", o.u, "شيل التوثيق", "danger") + "</div>";
    }).join("") : '<div class="empty"><div class="ic">✓</div>مفيش حسابات موثقة لسه</div>';

    return '<div class="pagehead"><div><h1>الحسابات الموثقة</h1><p>' + num(verified.length) + " حساب موثّق</p></div></div>" +
      '<div class="note warn" style="margin-bottom:12px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3.6 21 19.4H3L12 3.6Z" stroke-linejoin="round"/></svg>' +
      "<div>التوثيق بيتخزن في <span class='mono'>users/{id}/verified</span> وجاهز للعرض، لكن <b>التطبيق لسه مش بيرسم علامة التوثيق</b> — محتاج سطر في index.html عشان تظهر جنب الاسم.</div></div>" +
      '<div class="split"><div class="card"><div class="hd"><h2>الموثّقين</h2><div class="right">' + badge("حقيقي في قاعدة البيانات", "ok") + '</div></div><div class="list">' + list + "</div></div>" +
      '<div class="card"><div class="hd"><h2>توثيق حساب</h2></div><div class="bd">' +
      '<div class="field"><label>دوّر على حساب</label><input type="search" id="verifyQ" placeholder="اسم المستخدم" value="' + esc(S.ui.verifyQ) + '" /></div>' +
      (cands.length ? cands.map(function (u) {
        var x = S.users[u];
        return '<div class="row" style="padding:9px 0;border-bottom:1px solid #eef2f4">' + av(u, x.name) +
          '<div class="grow"><div class="t">' + esc(x.name || u) + '</div><div class="s">@' + esc(u) + "</div></div>" +
          actBtn("user.verify", u, "توثيق", "") + "</div>";
      }).join("") : '<div class="empty">مفيش نتايج</div>') +
      "</div></div></div>";
  });
  W.setScreen("_verified", function () {
    var el = $("verifyQ");
    if (el) el.addEventListener("input", function () { S.ui.verifyQ = el.value; W.route(); setTimeout(function () { var e2 = $("verifyQ"); if (e2) { e2.focus(); e2.setSelectionRange(e2.value.length, e2.value.length); } }, 0); });
  });

  /* ==================== numbers ==================== */
  W.setScreen("stats", function () {
    var st = S.stats, m = S.meta;
    var rows = Object.keys(S.users).map(function (u) {
      return {
        u: u, x: S.users[u],
        inbox: m.threadByUser[u] || 0, replies: m.replyByUser[u] || 0, total: m.msgsByUser[u] || 0,
        dm: m.dm.recv[u] || 0, dmSent: m.dm.sent[u] || 0,
        status: m.statusByUser[u] || 0, calls: m.callsByUser[u] || 0,
        q: m.qByUser[u] || 0, a: m.ansByUser[u] || 0
      };
    }).sort(function (a, b) { return b.total - a.total; });

    var top = rows.slice(0, 5);
    var maxTop = Math.max.apply(null, top.map(function (r) { return r.total; }).concat([1]));
    var planRows = Object.keys(st.byPlan).sort(function (a, b) { return st.byPlan[b] - st.byPlan[a]; });

    return '<div class="pagehead"><div><h1>الأرقام</h1><p>كل العدادات من قاعدة البيانات مباشرة · ' + esc(W.dt(S.lastLoad)) + "</p></div></div>" +
      '<div class="kpis">' +
      W.kpi("رسايل واردة", "—", "القواعد بتمنع الأدمن يقراها") +
      W.kpi("ردود", num(st.replyTotal), "على الرسايل") +
      W.kpi("محادثات خاصة", "—", "القواعد بتمنع الأدمن يقراها") +
      W.kpi("حالات", "—", "القواعد بتقراها شخص بشخص") +
      W.kpi("مكالمات", num(st.calls), "مسجلة") +
      W.kpi("أسئلة", "—", "القواعد بتمنع الأدمن يقراها") +
      "</div>" +
      '<div class="split"><div class="stack">' +
      '<div class="card"><div class="hd"><h2>التفصيل لكل مستخدم</h2><div class="right">' + badge("مفيش نص رسايل — عدادات بس", "info") + "</div></div>" +
      '<div class="tblwrap"><table class="tbl"><thead><tr><th>المستخدم</th><th>واردة</th><th>ردود</th><th>محادثات</th><th>بعتها</th><th>حالات</th><th>مكالمات</th><th>أسئلة</th><th>إجابات</th></tr></thead><tbody>' +
      rows.map(function (r) {
        return "<tr><td><div class='who'>" + av(r.u, r.x.name) + "<div><div class='n'>" + esc(r.x.name || r.u) + "</div><div class='u'>@" + esc(r.u) + "</div></div></div></td>" +
          "<td class='num'>—</td><td class='num'>—</td>" +
          "<td class='num'>—</td><td class='num'>—</td>" +
          "<td class='num'>—</td><td class='num'>—</td>" +
          "<td class='num' title='القواعد بتمنع الأدمن يقراها'>—</td><td class='num' title='القواعد بتمنع الأدمن يقراها'>—</td></tr>";
      }).join("") +
      "</tbody></table></div></div>" +
      '<div class="card"><div class="hd"><h2>أكتر حسابات بتستقبل</h2></div><div class="bd">' +
      '<div class="note warn"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3.6 21 19.4H3L12 3.6Z" stroke-linejoin="round"/></svg><div>مش متاح: الرسايل في <span class="mono">/dm</span> ومقرؤها للمشاركين بس، والقواعد مفيهاش استثناء للأدمن. العدد اللي كان بيتعرض هنا كان دايمًا صفر.</div></div>' +
      "</div></div></div>" +
      '<div class="stack"><div class="card"><div class="hd"><h2>الخطط</h2></div><div class="list">' +
      planRows.map(function (p) {
        var nm = W.planName(p);
        return '<div class="row"><div class="grow"><div class="t">' + esc(nm) + '</div><div class="s">' + esc(nm === p ? "" : p) + "</div></div><b>" + num(st.byPlan[p]) + "</b></div>";
      }).join("") + "</div></div>" +
      '<div class="card"><div class="hd"><h2>توزيع النشاط</h2></div><div class="bd"><dl class="kv">' +
      "<dt>نشط النهاردة</dt><dd>" + num(st.activeToday) + "</dd>" +
      "<dt>نشط ٧ أيام</dt><dd>" + num(st.active7) + "</dd>" +
      "<dt>نشط ٣٠ يوم</dt><dd>" + num(st.active30) + "</dd>" +
      "<dt>ما دخلش أبدًا</dt><dd>" + num(st.neverSeen) + "</dd>" +
      "<dt>باسم · مجهول</dt><dd>" + num(st.named) + " · " + num(st.anon) + "</dd>" +
      "<dt>رسايل مثبتة</dt><dd>" + num(S.meta.pinned) + "</dd>" +
      "</dl></div></div></div></div>";
  });

  /* ==================== security ==================== */
  W.setScreen("security", function () {
    var st = S.stats;
    var sevBadge = { high: ["خطير", "bad"], med: ["متوسط", "warn"], low: ["منخفض", "mute"] };
    var signals = S.signals.length ? S.signals.map(function (s) {
      var b = sevBadge[s.sev] || sevBadge.low;
      return "<tr><td>" + badge(b[0], b[1]) + "</td><td><b>" + esc(s.title) + "</b><div class='s dim' style='font-size:11px'>" + esc(s.detail) + "</div></td>" +
        "<td>" + (S.users[s.subject] ? "<span class='mono'>@" + esc(s.subject) + "</span>" : esc(s.subject)) + "</td>" +
        '<td class="acts">' + (S.users[s.subject] ? actBtn("user.open", s.subject, "فتح") + actBtn("user.ban", s.subject, "إيقاف", "danger") : "") + "</td></tr>";
    }).join("") : "<tr><td colspan='4'><div class='empty'>مفيش مؤشرات دلوقتي — كل حاجة طبيعية</div></td></tr>";

    var sessRows = Object.keys(S.sessions).map(function (t) { return { t: t, s: S.sessions[t] || {} }; })
      .sort(function (a, b) { return (b.s.last || 0) - (a.s.last || 0); }).slice(0, 20)
      .map(function (o) {
        var alive = o.s.last && Date.now() - o.s.last < 30 * 60000;
        return "<tr><td class='mono'>" + esc(o.t.slice(0, 10)) + "…</td>" +
          "<td>" + (S.users[o.s.u] ? esc(S.users[o.s.u].name || o.s.u) : esc(o.s.u || "—")) + "</td>" +
          "<td class='num dim'>" + esc(W.dt(o.s.created)) + "</td>" +
          "<td class='num dim'>" + esc(W.ago(o.s.last)) + "</td>" +
          "<td>" + (alive ? badge("نشطة", "ok") : badge("قديمة", "mute")) + "</td></tr>";
      }).join("") || "<tr><td colspan='5'><div class='empty'>مفيش جلسات</div></td></tr>";


    return '<div class="pagehead"><div><h1>الأمان</h1><p>سبام ومحاولات دخول — من بيانات موجودة، من غير قراءة نص أي رسالة</p></div></div>' +
      '<div class="kpis">' +
      W.kpi("مؤشرات مفتوحة", num(S.signals.length), "محتاجة مراجعة", S.signals.length ? "bad" : "") +
      W.kpi("حسابات موقوفة", num(st.banned), num(st.suspended) + " تعليق مؤقت", st.banned ? "warn" : "") +
      W.kpi("جلسات مفتوحة", num(st.sessions), num(st.sessions30m) + " نشطة دلوقتي") +
      W.kpi("جلسات متعددة", num(st.multiSession), "حساب بأكتر من جهاز") +
      "</div>" +
      '<div class="card" style="margin-bottom:14px"><div class="hd"><h2>مؤشرات السبام والاقتحام</h2><div class="right">' + badge("من التوقيت والعدادات بس", "info") + "</div></div>" +
      '<div class="tblwrap"><table class="tbl"><thead><tr><th>الخطورة</th><th>المؤشر</th><th>الحساب</th><th></th></tr></thead><tbody>' + signals + "</tbody></table></div></div>" +
      '<div class="card" style="margin-bottom:14px"><div class="hd"><h2>الجلسات</h2><div class="right">' + badge("التوكن مقصوص", "mute") + "</div></div>" +
      '<div class="tblwrap"><table class="tbl"><thead><tr><th>التوكن</th><th>الحساب</th><th>اتفتحت</th><th>آخر نشاط</th><th></th></tr></thead><tbody>' + sessRows + "</tbody></table></div></div>" +
      '<div class="split"><div class="card"><div class="hd"><h2>إيه اللي محتاج ربط في التطبيق</h2></div><div class="bd">' +
      '<div class="note warn"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3.6 21 19.4H3L12 3.6Z" stroke-linejoin="round"/></svg><div>' +
      "التطبيق مش بيسجّل محاولات الدخول الفاشلة ولا الـ IP، فمفيش رصد حقيقي لمحاولات كسر كلمة السر. اللوحة بتبني إشارات من المتاح: سرعة الإرسال، حسابات جديدة بتبعت بغزارة، وجلسات متعددة." +
      "<br><br>عشان الرصد يبقى كامل، التطبيق محتاج يكتب على <span class='mono'>/security/events</span>: " +
      "<span class='mono'>{ts, type:'login_fail', user, ip}</span>. اللوحة هتعرضها هنا أوتوماتيك.</div></div>" +
      '<div class="note" style="margin-top:10px">أحداث أمنية مسجّلة: <b>مش متاح</b> — <span class="mono">/security/events</span> مش منشور في القواعد، فالتطبيق مش بيسجل فيه ومفيش حاجة تتعرض.</div></div></div>' +
      '<div class="card"><div class="hd"><h2>إجراءات سريعة</h2></div><div class="bd btnrow">' +
      actBtn("nav.reports", "", "البلاغات المفتوحة") + actBtn("nav.users", "", "كل المستخدمين") + actBtn("security.reload", "", "تحديث") +
      "</div></div></div></div>";
  });
})();
/* ============================================================
   part 2c — plans, broadcast, admins, log, actions, boot
   ============================================================ */
(function () {
  "use strict";
  var W = window.__WASI, S = W.S, esc = W.esc, num = W.num, $ = W.$;
  var badge = W.badge, av = W.av, actBtn = W.actBtn;

  var DEFAULT_PLANS = {
    free: { name: "مجاني", price: 0, period: "شهر", features: "رسايل، بروفايل، أسئلة" },
    plus: { name: "بلس", price: 49, period: "شهر", features: "توثيق، رسايل بلا حدود، بدون إعلانات" },
    pro: { name: "برو", price: 99, period: "شهر", features: "كل حاجة في بلس + مجتمعات وإحصائيات" }
  };
  function planOf(id) { return Object.assign({}, DEFAULT_PLANS[id] || { name: id, price: 0, period: "شهر", features: "" }, S.plans[id] || {}); }
  function planIds() { var ids = Object.keys(DEFAULT_PLANS); Object.keys(S.plans || {}).forEach(function (k) { if (ids.indexOf(k) < 0) ids.push(k); }); return ids; }

  /* ==================== plans ==================== */
  W.setScreen("plans", function () {
    var st = S.stats;
    var cards = planIds().map(function (id) {
      var p = planOf(id), n = st.byPlan[id] || 0;
      return '<div class="card"><div class="hd"><h2>' + esc(p.name) + '</h2><div class="right">' + badge(num(n) + " حساب", "mute") + "</div></div><div class='bd'>" +
        '<div class="field"><label>الاسم</label><input type="text" data-plan="' + id + '" data-f="name" readonly value="' + esc(p.name) + '" /></div>' +
        '<div class="grid2"><div class="field"><label>السعر (ج.م)</label><input type="number" data-plan="' + id + '" data-f="price" readonly value="' + esc(p.price) + '" /></div>' +
        '<div class="field"><label>المدة</label><input type="text" data-plan="' + id + '" data-f="period" readonly value="' + esc(p.period) + '" /></div></div>' +
        '<div class="field"><label>المزايا</label><textarea data-plan="' + id + '" data-f="features" readonly style="min-height:70px">' + esc(p.features) + "</textarea></div>" +
        '<div class="meter" style="margin-top:4px"><i style="width:' + (st.users ? Math.round((n / st.users) * 100) : 0) + '%"></i></div>' +
        "</div></div>";
    }).join("");

    var assigned = Object.keys(S.users).filter(function (u) { return (S.users[u] || {}).plan; }).length;

    return '<div class="pagehead"><div><h1>الاشتراكات والخطط</h1><p>' + num(assigned) + " حساب ليه خطة · " + num(st.users - assigned) + " على الافتراضي</p></div>" +
      '<div class="right">' + badge("مش بيتحفظ — /plans مش منشور في القواعد", "warn") + '</div></div>' +
      '<div class="note warn" style="margin-bottom:12px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3.6 21 19.4H3L12 3.6Z" stroke-linejoin="round"/></svg>' +
      "<div><b>الشاشة دي عرض بس.</b> القواعد المنشورة مفيهاش <span class='mono'>/plans</span>، فأي حفظ بيترفض واللي بيتعرض هنا هو القيم الافتراضية. ربط الخطة بالحساب (<span class='mono'>users/{id}/plan</span>) شغال وبيتحفظ من صفحة المستخدم. عشان الخطط تبقى قابلة للتعديل محتاجين بند <span class='mono'>/plans</span> في القواعد.</div></div>" +
      '<div class="grid3">' + cards + "</div>" +
      '<div class="card" style="margin-top:14px"><div class="hd"><h2>توزيع الحسابات على الخطط</h2></div><div class="tblwrap"><table class="tbl"><thead><tr><th>الخطة</th><th>عدد الحسابات</th><th>النسبة</th></tr></thead><tbody>' +
      planIds().map(function (id) {
        var n = st.byPlan[id] || 0;
        return "<tr><td>" + esc(planOf(id).name) + "</td><td class='num'>" + num(n) + "</td><td class='num'>" + (st.users ? Math.round((n / st.users) * 100) : 0) + "%</td></tr>";
      }).join("") + "</tbody></table></div></div>";
  });

  /* ==================== broadcast ==================== */
  W.setScreen("broadcast", function () {
    var list = Object.keys(S.broadcasts).map(function (id) { return { id: id, b: S.broadcasts[id] || {} }; })
      .sort(function (a, b) { return (b.b.ts || 0) - (a.b.ts || 0); });
    var rows = list.length ? list.map(function (o) {
      var b = o.b;
      return '<div class="card" style="margin-bottom:10px"><div class="hd"><h2>' + esc(b.title || "بدون عنوان") + "</h2>" +
        '<div class="right">' + badge(b.status === "sent" ? "اتبعت" : "منتظر التنفيذ", b.status === "sent" ? "ok" : "warn") + "</div></div>" +
        '<div class="bd"><div style="font-size:13px;line-height:1.7;white-space:pre-wrap">' + esc(b.body || "") + "</div>" +
        '<div class="s dim" style="margin-top:9px;font-size:11.5px">' + esc(W.dt(b.ts)) + " · " + esc(b.by || "—") + " · الجمهور: " + esc(b.audience || "الكل") + " · " + num(b.audienceCount) + " حساب</div></div></div>";
    }).join("") : '<div class="card"><div class="empty"><div class="ic">📢</div>مفيش إشعارات اتبعتت لسه</div></div>';

    return '<div class="pagehead"><div><h1>الإشعارات الجماعية</h1><p>بتبني الرسالة وتتحفظ في قاعدة البيانات — الإرسال الفعلي محتاج شغل Phase 5</p></div></div>' +
      '<div class="note warn" style="margin-bottom:12px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3.6 21 19.4H3L12 3.6Z" stroke-linejoin="round"/></svg>' +
      "<div><b>الإرسال متوصل.</b> الإشعار بيتكتب في <span class='mono'>/official</span> — اللي التطبيق بيقراه فعلاً وبيظهر في صف «WASI Administration» وفي شاشة الإشعارات الرسمية — وللي بيختاره من الجمهور. السجل بيفضل في <span class='mono'>/broadcasts</span>. مفيش push لسه: الإشعار بيوصل لما المستخدم يفتح التطبيق.</div></div>" +
      '<div class="split"><div class="card"><div class="hd"><h2>إشعار جديد</h2></div><div class="bd">' +
      '<div class="field"><label>العنوان</label><input type="text" id="bcTitle" placeholder="مثال: ميزة جديدة في Wasi" /></div>' +
      '<div class="field"><label>النص</label><textarea id="bcBody" placeholder="اكتب الرسالة اللي هتوصل للمستخدمين…"></textarea></div>' +
      '<div class="field"><label>الجمهور</label><select id="bcAud"><option value="all">كل المستخدمين</option><option value="verified">الموثقين بس</option><option value="plus">خطة بلس</option><option value="pro">خطة برو</option></select></div>' +
      '<div class="btnrow"><button class="btn" data-act="bc.send">تجهيز الإشعار</button>' + actBtn("broadcast.reload", "", "تحديث") + "</div>" +
      "</div></div><div class='stack'>" + rows + "</div></div>";
  });

  /* ==================== admins ==================== */
  W.setScreen("admins", function () {
    var ids = Object.keys(S.admins);
    var rows = ids.length ? ids.map(function (id) {
      var a = S.admins[id] || {};
      return "<tr><td><b>" + esc(a.name || id) + "</b><div class='soft mono' style='font-size:11px'>" + esc(id) + "</div></td>" +
        "<td>" + badge(W.roleLabel(a.role), a.role === "owner" ? "ok" : a.role === "analyst" ? "mute" : "info") + "</td>" +
        "<td class='num dim'>" + esc(W.dOnly(a.created)) + "</td>" +
        "<td class='num dim'>" + esc(W.ago(a.lastLogin)) + "</td>" +
        "<td class='acts'>" + (id === "owner" ? "" :
          '<select data-role="' + esc(id) + '" style="width:auto;display:inline-block;padding:4px 8px;font-size:11.5px">' +
          ["admin", "moderator", "analyst"].map(function (r) { return '<option value="' + r + '"' + (a.role === r ? " selected" : "") + ">" + esc(W.roleLabel(r)) + "</option>"; }).join("") +
          "</select> " + actBtn("admin.del", id, "حذف", "danger")) + "</td></tr>";
    }).join("") : "<tr><td colspan='5'><div class='empty'>مفيش إداريين مسجلين — المالك بس</div></td></tr>";

    var ownerOnly = S.admin.role === "owner";

    return '<div class="pagehead"><div><h1>الإداريون والأدوار</h1><p>' + num(ids.length) + " إداري مسجل + المالك</p></div></div>" +
      '<div class="note warn" style="margin-bottom:12px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3.6 21 19.4H3L12 3.6Z" stroke-linejoin="round"/></svg>' +
      "<div>بوابة الدخول دي <b>حاجز واجهة</b>، مش مصادقة حقيقية: كود الدخول بيتحول SHA-256 وبيتقارن في المتصفح، وقاعدة البيانات نفسها مفتوحة. الأدوار بتحدد إيه اللي يظهر وإيه اللي ينفذ في اللوحة وبتتسجل في السجل — لكن الحماية الحقيقية محتاجة Firebase Auth + قواعد أمان.</div></div>" +
      '<div class="split"><div class="card"><div class="hd"><h2>الأدوار</h2></div><div class="tblwrap"><table class="tbl"><thead><tr><th>الإداري</th><th>الدور</th><th>اتضاف</th><th>آخر دخول</th><th></th></tr></thead><tbody>' + rows + "</tbody></table></div></div>" +
      '<div class="stack"><div class="card"><div class="hd"><h2>إضافة إداري</h2></div><div class="bd">' +
      '<div class="field"><label>كود المستخدم (إنجليزي)</label><input type="text" id="adId" placeholder="moderator_1" /></div>' +
      '<div class="field"><label>الاسم</label><input type="text" id="adName" placeholder="اسم الإداري" /></div>' +
      '<div class="field"><label>الدور</label><select id="adRole"><option value="moderator">مشرف</option><option value="admin">مدير</option><option value="analyst">محلل (قراءة بس)</option></select></div>' +
      '<div class="field"><label>كود الدخول</label><input type="password" id="adPass" placeholder="كود الدخول بتاعه" /></div>' +
      '<button class="btn" data-act="admin.add"' + (ownerOnly ? "" : " disabled") + ">إضافة</button>" +
      (ownerOnly ? "" : '<div class="s dim" style="margin-top:8px;font-size:11.5px">إضافة الإداريين للمالك بس.</div>') +
      "</div></div>" +
      '<div class="card"><div class="hd"><h2>كود دخول المالك</h2></div><div class="bd">' +
      '<div class="field"><label>كود جديد</label><input type="password" id="ownPass" placeholder="كود جديد للمالك" /></div>' +
      '<button class="btn ghost" data-act="admin.pass"' + (ownerOnly ? "" : " disabled") + ">تغيير كود المالك</button>" +
      '<div class="s dim" style="margin-top:8px;font-size:11.5px">لو مفيش كود مخصص، المالك بيدخل بكود لوحة الإدارة القديمة.</div>' +
      "</div></div></div></div>";
  });

  /* ==================== log ==================== */
  var LOG_LABEL = {
    "user.ban": "إيقاف حساب", "user.unban": "رفع إيقاف", "user.suspend": "تعليق مؤقت",
    "user.verify": "توثيق حساب", "user.unverify": "شيل توثيق", "user.delete": "حذف حساب",
    "user.plan": "تغيير خطة", "user.note": "ملاحظة إدارية", "report.status": "تحديث بلاغ",
    "report.ban": "إيقاف من بلاغ", "broadcast.send": "إشعار جماعي",
    "admin.add": "إضافة إداري", "admin.role": "تغيير دور", "admin.del": "حذف إداري", "admin.pass": "تغيير كود المالك"
  };
  W.setScreen("log", function () {
    var q = (S.ui.logQ || "").trim().toLowerCase();
    var rows = Object.keys(S.adminLog).map(function (id) { return { id: id, e: S.adminLog[id] || {} }; })
      .filter(function (o) {
        if (!q) return true;
        var t = (o.e.admin + " " + o.e.target + " " + (LOG_LABEL[o.e.action] || o.e.action) + " " + (o.e.note || "")).toLowerCase();
        return t.indexOf(q) > -1;
      })
      .sort(function (a, b) { return (b.e.ts || 0) - (a.e.ts || 0); }).slice(0, 300);

    var body = rows.length ? rows.map(function (o) {
      var e = o.e;
      return "<tr><td class='num dim'>" + esc(W.dt(e.ts)) + "</td>" +
        "<td>" + esc(e.adminName || e.admin) + " <span class='badge mute'>" + esc(W.roleLabel(e.role)) + "</span></td>" +
        "<td>" + esc(LOG_LABEL[e.action] || e.action) + "</td>" +
        "<td class='mono'>" + esc(e.target || "—") + "</td>" +
        "<td class='dim'>" + esc(e.note || "") + "</td></tr>";
    }).join("") : "<tr><td colspan='5'><div class='empty'>السجل فاضي — أي إجراء إداري بيتسجل هنا أوتوماتيك</div></td></tr>";

    return '<div class="pagehead"><div><h1>سجل الإدارة</h1><p>' + num(Object.keys(S.adminLog).length) + " إجراء مسجل</p></div>" +
      '<div class="right"><div class="searchbox"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4" stroke-linecap="round"/></svg>' +
      '<input type="search" id="logQ" placeholder="بحث في السجل" value="' + esc(S.ui.logQ) + '" /></div></div></div>' +
      '<div class="card"><div class="tblwrap"><table class="tbl"><thead><tr><th>الوقت</th><th>الإداري</th><th>الإجراء</th><th>الهدف</th><th>ملاحظة</th></tr></thead><tbody>' + body + "</tbody></table></div></div>";
  });
  W.setScreen("_log", function () {
    var el = $("logQ");
    if (el) el.addEventListener("input", function () { S.ui.logQ = el.value; W.route(); setTimeout(function () { var e2 = $("logQ"); if (e2) { e2.focus(); e2.setSelectionRange(e2.value.length, e2.value.length); } }, 0); });
  });

  /* ==================== actions ==================== */
  function need(perm, label) {
    if (W.can(perm)) return true;
    W.toast("دورك (" + W.roleLabel(S.admin.role) + ") مش مسموح له بـ" + (label || "الإجراء ده"), "bad");
    return false;
  }
  async function run(fn) {
    try { await fn(); await W.loadAll(); W.route(); W.paintChrome(); }
    catch (e) { W.toast("فشل: " + (e.message || "خطأ"), "bad"); }
  }

  var ACT = {
    "nav.users": function () { location.hash = "#users"; },
    "nav.reports": function () { location.hash = "#reports"; },
    "user.open": function (id) { W.openUser(id); },
    "users.reload": function () { W.refresh(); },
    "reports.reload": function () { W.refresh(); },
    "security.reload": function () { W.refresh(); },
    "broadcast.reload": function () { W.refresh(); },
    "user.filter": function (k) { S.ui.userFilter = k; W.route(); },

    "user.ban": function (u) {
      if (!need("ban", "الإيقاف")) return;
      W.confirmBox("إيقاف @" + u + "؟", "الحساب هيتمنع من الدخول فورًا — التطبيق بيقرا users/" + u + "/banned. تقدر ترفع الإيقاف في أي وقت.", "إيقاف", true)
        .then(function (ok) {
          if (!ok) return;
          run(async function () {
            await W.put("/users/" + u + "/banned", true);
            await W.logAction("user.ban", u, "إيقاف من لوحة الإدارة");
          }).then(function () { W.closeDrawer(); W.toast("الحساب اتوقف", "ok"); });
        });
    },
    "user.unban": function (u) {
      if (!need("ban", "رفع الإيقاف")) return;
      run(async function () {
        await W.put("/users/" + u + "/banned", false);
        await W.put("/users/" + u + "/suspendedUntil", null);
        await W.logAction("user.unban", u, "رفع الإيقاف");
      }).then(function () { W.closeDrawer(); W.toast("اترفع الإيقاف", "ok"); });
    },
    "user.suspend24": function (u) { suspend(u, 24); },
    "user.suspend7": function (u) { suspend(u, 24 * 7); },
    "user.verify": function (u) {
      if (!need("verify", "التوثيق")) return;
      var on = !(S.users[u] || {}).verified;
      run(async function () {
        await W.put("/users/" + u + "/verified", on ? true : null);
        await W.logAction(on ? "user.verify" : "user.unverify", u, on ? "توثيق" : "شيل التوثيق");
      }).then(function () { W.toast(on ? "الحساب اتوثّق" : "اتشال التوثيق", "ok"); });
    },
    "user.saveNote": function (u) {
      if (!need("note", "الملاحظات")) return;
      var el = $("dNote");
      var v = el ? el.value.trim() : "";
      run(async function () {
        await W.put("/users/" + u + "/adminNote", v || null);
        await W.logAction("user.note", u, v ? "ملاحظة: " + v.slice(0, 60) : "مسح الملاحظة");
      }).then(function () { W.toast("الملاحظة اتحفظت", "ok"); });
    },
    "user.delete": function (u) {
      if (!need("delete", "حذف الحساب")) return;
      W.confirmBox("حذف @" + u + " نهائي؟", "هيتمسح الحساب وكل رسايله وأسئلته وحالاته ومكالماته وجلساته. الحذف مش بيرجع.", "حذف نهائي", true)
        .then(function (ok) {
          if (!ok) return;
          var report = { done: [], left: [] };
          run(async function () {
            report.done = []; report.left = [];
            async function tryDel(path, label) {
              try { await W.del(path); report.done.push(label); }
              catch (e) { report.left.push(label); }
            }
            var tokens = Object.keys(S.sessions).filter(function (t) { return (S.sessions[t] || {}).u === u; });
            for (var i = 0; i < tokens.length; i++) await tryDel("/sessions/" + tokens[i], "جلسة " + tokens[i].slice(0, 6));
            await tryDel("/users/" + u, "الحساب");
            await tryDel("/messages/" + u, "الرسايل القديمة");
            await tryDel("/status/" + u, "الحالات");
            await tryDel("/calls/" + u, "المكالمات");
            await tryDel("/dmIndex/" + u, "فهرس المحادثات");
            /* الأسئلة والإجابات ملك صاحبها بالقواعد، فالأدمن مش قادر يمسحها */
            report.left.push("الأسئلة والإجابات (القواعد بتمنع الأدمن)");
            await W.logAction("user.delete", u, "اتمسح: " + report.done.length + " · فاضل: " + report.left.join(" / ")).catch(function () {});
          }).then(function () {
            W.closeDrawer();
            if (report.left.length) W.toast("اتمسح " + report.done.length + " حاجة، بس فاضل: " + report.left.join("، "), "bad");
            else W.toast("الحساب اتمسح", "ok");
          });
        });
    },

    "report.filter": function (k) { S.ui.reportFilter = k; W.route(); },
    "report.status": function (v) {
      if (!need("reports.act", "تحديث البلاغات")) return;
      var p = v.split("|"), id = p[0], st = p[1];
      run(async function () {
        await W.put("/reports/" + id + "/status", st);
        await W.put("/reports/" + id + "/handledBy", S.admin.name);
        await W.put("/reports/" + id + "/handledAt", Date.now());
        await W.logAction("report.status", id, "الحالة: " + st);
      }).then(function () { W.toast("البلاغ اتحدّث", "ok"); });
    },
    "report.ban": function (v) {
      if (!need("ban", "الإيقاف")) return;
      var p = v.split("|"), u = p[0], rid = p[1];
      W.confirmBox("إيقاف @" + u + "؟", "الحساب هيتمنع من الدخول والبلاغ هيتقفل كـ«اتصرف».", "إيقاف", true).then(function (ok) {
        if (!ok) return;
        run(async function () {
          await W.put("/users/" + u + "/banned", true);
          await W.put("/reports/" + rid + "/status", "actioned");
          await W.put("/reports/" + rid + "/handledBy", S.admin.name);
          await W.put("/reports/" + rid + "/handledAt", Date.now());
          await W.logAction("report.ban", u, "إيقاف من بلاغ " + rid);
        }).then(function () { W.toast("اتوقف والبلاغ اتقفل", "ok"); });
      });
    },


    "bc.send": function () {
      if (!need("broadcast", "الإشعارات")) return;
      var t = ($("bcTitle") || {}).value || "", b = ($("bcBody") || {}).value || "", a = ($("bcAud") || {}).value || "all";
      if (!t.trim() || !b.trim()) { W.toast("اكتب العنوان والنص", "bad"); return; }
      var who = Object.keys(S.users).filter(function (u) {
        var x = S.users[u] || {};
        if (a === "all") return true;
        if (a === "verified") return !!x.verified;
        return (x.plan || "free") === a;
      });
      var count = who.length;
      /* the app reads announcements from /official - that is the node that actually reaches people.
         /broadcasts stays as the panel's own history of what was sent. */
      var target = (a === "all") ? { kind: "all", value: "" } : { kind: "list", value: who.join(",") };
      run(async function () {
        var id = "bc" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
        await W.put("/official/" + id, { title: t.trim(), body: b.trim(), target: target, status: "sent",
          at: Date.now(), by: S.admin.name, reached: count });
        var back = await W.apiOr("/official/" + id, null);
        if (!back || back.status !== "sent") throw new Error("الإشعار مش اتحفظ — اتأكد من صلاحية الإشعارات");
        await W.post("/broadcasts", { title: t.trim(), body: b.trim(), audience: a, audienceCount: count,
          ts: Date.now(), by: S.admin.name, status: "sent", officialId: id });
        await W.logAction("broadcast.send", a, t.trim().slice(0, 60) + " · " + count + " حساب");
      }).then(function () { W.toast("الإشعار اتبعت لـ " + count + " حساب", "ok"); })
        .catch(function (e) { W.toast((e && e.message) || "الإرسال فشل", "bad"); });
    },

    "admin.add": function () {
      if (S.admin.role !== "owner") { W.toast("إضافة الإداريين للمالك بس", "bad"); return; }
      var id = ($("adId") || {}).value || "", name = ($("adName") || {}).value || "", role = ($("adRole") || {}).value || "moderator", pass = ($("adPass") || {}).value || "";
      id = id.trim().toLowerCase();
      if (!/^[a-z0-9_]{3,24}$/.test(id)) { W.toast("الكود لازم إنجليزي وأرقام و _ (٣-٢٤)", "bad"); return; }
      if (pass.length < 4) { W.toast("كود الدخول ٤ حروف على الأقل", "bad"); return; }
      run(async function () {
        var salt = Array.from(crypto.getRandomValues(new Uint8Array(8))).map(function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
        var h = await W.sha256hex(salt + ":" + pass);
        await W.put("/admins/" + id, { name: name.trim() || id, role: role, salt: salt, passHash: h, created: Date.now() });
        await W.logAction("admin.add", id, "دور: " + role);
      }).then(function () { W.toast("الإداري اتضاف", "ok"); });
    },
    "admin.del": function (id) {
      if (S.admin.role !== "owner") { W.toast("للمالك بس", "bad"); return; }
      W.confirmBox("حذف الإداري " + id + "؟", "هيفقد الوصول للوحة فورًا.", "حذف", true).then(function (ok) {
        if (!ok) return;
        run(async function () {
          await W.del("/admins/" + id);
          await W.logAction("admin.del", id, "حذف إداري");
        }).then(function () { W.toast("اتحذف", "ok"); });
      });
    },
    "admin.pass": function () {
      if (S.admin.role !== "owner") { W.toast("للمالك بس", "bad"); return; }
      var pass = ($("ownPass") || {}).value || "";
      if (pass.length < 6) { W.toast("الكود ٦ حروف على الأقل", "bad"); return; }
      run(async function () {
        var salt = Array.from(crypto.getRandomValues(new Uint8Array(8))).map(function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
        var h = await W.sha256hex(salt + ":" + pass);
        await W.put("/admins/owner", { name: "المالك", role: "owner", salt: salt, passHash: h, created: Date.now() });
        await W.logAction("admin.pass", "owner", "تغيير كود المالك");
      }).then(function () { W.toast("كود المالك اتغير — استخدمه في الدخول الجاي", "ok"); });
    }
  };
  W.ACT = ACT;

  function suspend(u, hours) {
    if (!need("ban", "التعليق")) return;
    W.confirmBox("تعليق @" + u + " لمدة " + hours + " ساعة؟", "هيتمنع من الدخول لحد ما المدة تخلص، وبعدها ترجع ترفع التعليق من نفس المكان.", "تعليق", true).then(function (ok) {
      if (!ok) return;
      var until = Date.now() + hours * 3600000;
      run(async function () {
        await W.put("/users/" + u + "/banned", true);
        await W.put("/users/" + u + "/suspendedUntil", until);
        await W.logAction("user.suspend", u, "تعليق " + hours + " ساعة لحد " + W.dt(until));
      }).then(function () { W.closeDrawer(); W.toast("اتعلق لحد " + W.dt(until), "ok"); });
    });
  }

  /* ==================== event wiring ==================== */
  document.addEventListener("click", function (e) {
    var nav = e.target.closest("[data-nav]");
    if (nav) { location.hash = "#" + nav.getAttribute("data-nav"); return; }
    var el = e.target.closest("[data-act]");
    if (!el) return;
    var act = el.getAttribute("data-act");
    var fn = ACT[act];
    if (fn) { e.preventDefault(); fn(el.getAttribute("data-id") || ""); }
  });

  document.addEventListener("change", function (e) {
    var roleSel = e.target.closest("[data-role]");
    if (roleSel) {
      if (S.admin.role !== "owner") { W.toast("تغيير الأدوار للمالك بس", "bad"); W.route(); return; }
      var id = roleSel.getAttribute("data-role"), r = roleSel.value;
      run(async function () {
        await W.put("/admins/" + id + "/role", r);
        await W.logAction("admin.role", id, "الدور: " + r);
      }).then(function () { W.toast("الدور اتغير", "ok"); });
      return;
    }
    if (e.target.id === "dPlan") {
      var u = $("drawerTitle") && $("drawerFoot") ? $("drawerFoot").querySelector("[data-id]") : null;
      if (!W.can("plans")) { W.toast("دورك مش مسموح", "bad"); return; }
      var uid = u ? u.getAttribute("data-id") : null;
      if (!uid) return;
      var p = e.target.value;
      run(async function () {
        await W.put("/users/" + uid + "/plan", p);
        await W.logAction("user.plan", uid, "الخطة: " + p);
      }).then(function () { W.toast("الخطة اتغيرت", "ok"); });
    }
  });

  $("scrim").onclick = W.closeDrawer;
  $("drawerClose").onclick = W.closeDrawer;
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") W.closeDrawer(); });

  $("refreshBtn").onclick = function () { W.refresh(); W.toast("بيحدّث…"); };
  $("lockBtn").onclick = function () {
    W.clearSession();
    location.hash = "";
    location.reload();
  };

  $("gateBtn").onclick = function () { W.doLogin(); };
  $("gatePass").addEventListener("keydown", function (e) { if (e.key === "Enter") W.doLogin(); });

  window.addEventListener("hashchange", function () { if (S.stats) W.route(); });

  /* boot */
  (async function () {
    var saved = W.readSession();
    if (saved && saved.role) { await W.bootToken(); S.admin = saved; await W.enterApp(); return; }
    $("gatePass").focus();
  })();
})();
