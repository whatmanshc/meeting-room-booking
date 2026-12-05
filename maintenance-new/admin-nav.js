/* Admin quick nav: full menu for maintenance admins, themed to the site. */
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
  function addStyle() {
    if ($('adminQuickNavStyle')) return;
    var st = document.createElement('style');
    st.id = 'adminQuickNavStyle';
    st.textContent =
      '#adminQuickNav{display:inline-flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:center;padding:6px 10px;background:var(--primary-soft,#fee2e2);border:1px solid var(--border,#e2e8f0);border-radius:14px}' +
      '#adminQuickNav a{display:inline-flex;align-items:center;gap:4px;padding:8px 13px;border:1.5px solid var(--primary,#dc2626);border-radius:999px;background:var(--primary,#dc2626);color:#fff !important;font-weight:700;font-size:.92rem;line-height:1.2;text-decoration:none;white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,.18);transition:filter .15s,transform .15s}' +
      '#adminQuickNav a:visited{color:#fff !important}' +
      '#adminQuickNav a:hover,#adminQuickNav a:focus{filter:brightness(1.12);color:#fff !important;outline:none;transform:translateY(-1px)}';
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
