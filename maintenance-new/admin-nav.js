/* Admin quick nav: shows the full menu only to maintenance admins. */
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
