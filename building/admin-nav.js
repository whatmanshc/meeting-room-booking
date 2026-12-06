/* Admin quick nav: compact segmented toolbar for building admins.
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
  function currentFile() {
    var p = location.pathname.split('/').pop();
    return p || 'index.html';
  }
  function currentView() {
    try { return new URLSearchParams(location.search).get('view') || ''; } catch (e) { return ''; }
  }
  function isActive(href) {
    var file = href.split('?')[0];
    if (file !== currentFile()) return false;
    if (href.indexOf('view=user') >= 0) return currentView() === 'user';
    if (href.indexOf('view=admin') >= 0) return currentView() !== 'user';
    return true;
  }
  function addStyle() {
    if ($('adminQuickNavStyle')) return;
    var st = document.createElement('style');
    st.id = 'adminQuickNavStyle';
    st.textContent =
      '.user-bar.admin-quick-active > :not(#headerUserName):not(#adminQuickNav):not(#headerSignOut){display:none!important}' +
      '#adminQuickNav{display:inline-flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:3px;padding:4px;background:var(--primary-soft,#f5ebe1);border:1px solid var(--border,#e3d8cc);border-radius:12px;box-shadow:inset 0 1px 0 rgba(255,255,255,.35)}' +
      '#adminQuickNav a{display:inline-flex;align-items:center;gap:5px;padding:7px 10px;border:0;border-radius:8px;background:transparent;color:var(--text-soft,#6b5544)!important;font-weight:600;font-size:.84rem;line-height:1.15;text-decoration:none;white-space:nowrap;transition:background .15s,color .15s,box-shadow .15s}' +
      '#adminQuickNav a:visited{color:var(--text-soft,#6b5544)!important}' +
      '#adminQuickNav a:hover{background:var(--secondary,#f3ede7);color:var(--text,#3b2a1d)!important}' +
      '#adminQuickNav a[aria-current="page"]{background:var(--primary,#8b4513);color:#fff!important;box-shadow:0 2px 10px rgba(0,0,0,.18)}' +
      '#adminQuickNav a[aria-current="page"]:hover{color:#fff!important;filter:brightness(1.06)}' +
      '@media(max-width:640px){#adminQuickNav{gap:2px;padding:3px;border-radius:10px}#adminQuickNav a{padding:6px 8px;font-size:.8rem}}';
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
    bar.classList.add('admin-quick-active');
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
      if (isActive(l[1])) a.setAttribute('aria-current', 'page');
      nav.appendChild(a);
    });
    bar.insertBefore(nav, out || null);
  }
  isAdmin().then(function (ok) { if (ok) show(); });
})();
