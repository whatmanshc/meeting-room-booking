/* Admin quick nav: compact segmented toolbar for maintenance admins. */
(function () {
  'use strict';
  var SB = 'https://lkwtutumvdzesuvesbwh.supabase.co';
  var ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imxrd3R1dHVtdmR6ZXN1dmVzYndoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxNTYwMDEsImV4cCI6MjExMTczMjAwMX0.cELDAyEkCP0wATWCLMQdzlhba-92UgoVxGZNtdgOBGE';
  var LINKS = [
    ['🏠 ระบบโรงเรียน', '../home.html'],
    ['📝 แจ้งซ่อม', 'index.html'],
    ['🛠️ จัดการ', 'admin-maintenance.html'],
    ['🔐 Admin console', 'admin-console.html'],
    ['📊 รายงาน', 'reports.html']
  ];

  function $(id) { return document.getElementById(id); }
  function currentFile() {
    var p = location.pathname.split('/').pop();
    return p || 'index.html';
  }
  function isActive(href) {
    if (href.indexOf('../') === 0) return false;
    return href.split('?')[0] === currentFile();
  }
  function addStyle() {
    if ($('adminQuickNavStyle')) return;
    var st = document.createElement('style');
    st.id = 'adminQuickNavStyle';
    st.textContent =
      '.user-bar.admin-quick-active > :not(#headerUserName):not(#adminQuickNav):not(#headerSignOut){display:none!important}' +
      '#adminQuickNav{display:inline-flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:3px;padding:4px;background:var(--primary-soft,#fee2e2);border:1px solid var(--border,#e2e8f0);border-radius:12px;box-shadow:inset 0 1px 0 rgba(255,255,255,.06)}' +
      '#adminQuickNav a{display:inline-flex;align-items:center;gap:5px;padding:7px 10px;border:0;border-radius:8px;background:transparent;color:var(--text-soft,#475569)!important;font-weight:600;font-size:.84rem;line-height:1.15;text-decoration:none;white-space:nowrap;transition:background .15s,color .15s,box-shadow .15s}' +
      '#adminQuickNav a:visited{color:var(--text-soft,#475569)!important}' +
      '#adminQuickNav a:hover{background:var(--secondary,#f1f5f9);color:var(--text,#1e293b)!important}' +
      '#adminQuickNav a[aria-current="page"]{background:var(--primary,#dc2626);color:#fff!important;box-shadow:0 2px 10px rgba(0,0,0,.22)}' +
      '#adminQuickNav a[aria-current="page"]:hover{color:#fff!important;filter:brightness(1.06)}' +
      '@media(max-width:640px){#adminQuickNav{gap:2px;padding:3px;border-radius:10px}#adminQuickNav a{padding:6px 8px;font-size:.8rem}}';
    document.head.appendChild(st);
  }
  async function token() {
    try { if (window.getApiToken) return await window.getApiToken(); } catch (e) {}
    return localStorage.getItem('supabaseAccessToken') || '';
  }
  async function isAdmin() {
    var t = await token();
    if (!t) return false;
    try {
      var res = await fetch(SB + '/rest/v1/rpc/maintenance_admin_list', {
        method: 'POST',
        headers: { apikey: ANON, Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' },
        body: '{}'
      });
      return res.ok;
    } catch (e) { return false; }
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
