/* Admin quick nav: shows the full menu only to building admins. */
(function () {
  'use strict';
  var SB = 'https://lkwtutumvdzesuvesbwh.supabase.co';
  var LINKS = [
    ['🏠 ระบบโรงเรียน', '../home.html'],
    ['📝 แจ้งซ่อม', 'index.html?view=user'],
    ['🛠️ จัดการ', 'index.html?view=admin'],
    ['🔐 Admin console', 'admin-console.html'],
    ['📊 รายงาน', 'reports.html']
  ];

  function $(id) { return document.getElementById(id); }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function getToken() {
    try { return localStorage.getItem('building.supabaseAccessToken') || ''; } catch (e) { return ''; }
  }
  async function isAdmin() {
    for (var i = 0; i < 4; i++) {
      var t = getToken();
      if (t) {
        try {
          var res = await fetch(SB + '/functions/v1/building-api', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t },
            body: JSON.stringify({ action: 'me' })
          });
          var p = await res.json().catch(function () { return {}; });
          if (res.ok && p && p.ok && p.data && p.data.is_admin === true) return true;
        } catch (e) {}
      }
      await wait(800);
    }
    return false;
  }
  function show() {
    if (document.getElementById('adminQuickNav')) return;
    var bar = document.querySelector('.user-bar');
    if (!bar) return;
    var name = $('headerUserName');
    var out = $('headerSignOut');
    Array.prototype.forEach.call(bar.children, function (el) {
      if (el === name || el === out) return;
      if (el.tagName === 'A' || el.tagName === 'BUTTON' || el.classList.contains('nav-sep')) el.style.display = 'none';
    });
    var nav = document.createElement('span');
    nav.id = 'adminQuickNav';
    nav.style.cssText = 'display:inline-flex;flex-wrap:wrap;gap:6px;align-items:center;justify-content:center';
    LINKS.forEach(function (l) {
      var a = document.createElement('a');
      a.href = l[1];
      a.textContent = l[0];
      a.style.cssText = 'display:inline-flex;align-items:center;padding:5px 9px;border:1px solid #d8c7b8;border-radius:8px;background:#fff;color:#6b3a1f;text-decoration:none;font-size:.82rem;white-space:nowrap';
      nav.appendChild(a);
    });
    bar.insertBefore(nav, out || null);
  }
  isAdmin().then(function (ok) { if (ok) show(); });
})();
