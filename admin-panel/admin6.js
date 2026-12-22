/* Wasi Control Center · user management by search (section 10) + owner dashboard counters (13) */
(function () {
  var W = window.__WASI; if (!W) return;
  var S = W.S, $ = W.$, esc = W.esc, apiOr = W.apiOr, put = W.put, del = W.del, post = W.post, toast = W.toast, confirmBox = W.confirmBox;

  function badge(t, k) { return '<span class="badge ' + (k || "") + '">' + esc(t) + "</span>"; }
  function nameOf(u) { var x = (S.users || {})[u] || {}; return x.name || u; }

  /* ---------- owner dashboard counters (section 13) ---------- */
  var origOverview = W.SCREENS.overview;
  W.SCREENS.overview = function () {
    var base = origOverview.apply(null, arguments);
    var users = S.users || {};
    var verPending = Object.keys(S.verifyReqs || {}).filter(function (k) { return (S.verifyReqs[k] || {}).status === "new"; }).length;
    var banned = Object.keys(users).filter(function (u) { return (users[u] || {}).banned; }).length;
    var verified = Object.keys(users).filter(function (u) { return (users[u] || {}).verified; }).length;
    var supportOpen = 0;
    Object.keys(S.support || {}).forEach(function (u) {
      var list = S.support[u] || {};
      Object.keys(list).forEach(function (id) { if ((list[id] || {}).status !== "closed") supportOpen++; });
    });
    var teamActive = Object.keys(S.team || {}).filter(function (k) { return (S.team[k] || {}).active; }).length;
    var offSent = Object.keys(S.official || {}).filter(function (k) { return (S.official[k] || {}).status === "sent"; }).length;
    var card = '<div class="kpis" style="margin-bottom:14px">' +
      kpiCard("طلبات توثيق معلقة", verPending, "green") +
      kpiCard("حسابات موثقة", verified, "green") +
      kpiCard("طلبات دعم مفتوحة", supportOpen, "amber") +
      kpiCard("حسابات محظورة", banned, "red") +
      kpiCard("إداريين نشطين", teamActive, "green") +
      kpiCard("إشعارات رسمية مرسلة", offSent, "green") +
      "</div>";
    return card + base;
  };
  function kpiCard(label, n, tone) {
    return '<div class="kpi ' + (tone || "") + '"><div class="lb">' + esc(label) + '</div><div class="v">' + n + "</div></div>";
  }
})();
