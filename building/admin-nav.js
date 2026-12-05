/* Admin quick nav: full menu for building admins, themed to the site.
   No "ระบบโรงเรียน" button on this system by request. */
(function () {
  'use strict';
  var SB = 'https://lkwtutumvdzesuvesbwh.supabase.co';
  var LINKS = [
    ['📝 แจ้งซ่อม', 'index.html?view=user'],
    ['🛠️ จัดการ', 'index.html?view=admin'],
    ['🔐 Admin console', 'admin-console.html'],
    ['📊 รายงาน', 'reports.html']
  ];

  function $(id) { return document.getElementById(id); }
  function addStyle() {
    if ($('adminQuickNavStyle')) return;
    var st = document.createElement('style');
    st.id = 'adminQuickNavStyle';
    st.textContent =
      '#adminQuickNav{display:inline-flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:center;padding:6px 10px;background:var(--primary-soft,#f5ebe1);border:1px solid var(--border,#e3d8cc);border-radius:14px}' +
      '#adminQuickNav a{display:inline-flex;align-items:center;gap:4px;padding:8px 13px;border:1.5px solid var(--primary,#8b4513);border-radius:999px;background:var(--primary,#8b4513);color:#fff !important;font-weight:700;font-size:.92rem;line-height:1.2;text-decoration:none;white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,.18);transition:filter .15s,transform .15s}' +
      '#adminQuickNav a:visited{color:#fff !important}' +
      '#adminQuickNav a:hover,#adminQuickNav a:focus{filter:brightness(1.12);color:#fff !important;outline:none;transform:translateY(-1px)}';
    document.head.appendChild(st);
  }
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
    if ($('adminQuickNav')) return;
    var bar = document.querySelector('.user-bar');
    if (!bar) return;
    addStyle();
    var name = $('headerUserName');
    var out = $('headerSignOut');
    Array.prototype.forEach.call(bar.children, function (el) {
      if (el === name || el === out) return;
      if (el.tagName === 'A' || el.tagName === 'BUTTON' || el.classList.contains('nav-sep')) el.style.display = 'none';
    });
    var nav = document.createElement('span');
    nav.id = 'adminQuickNav';
    LINKS.forEach(function (l) {
      var a = document.createElement('a');
      a.href = l[1];
      a.textContent = l[0];
      nav.appendChild(a);
    });
    bar.insertBefore(nav, out || null);
  }
  isAdmin().then(function (ok) { if (ok) show(); });
})();
