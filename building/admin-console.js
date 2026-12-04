/* Building admin console: two-tier permissions (admin / management).
   Only admins can access; server re-checks on every RPC. No secrets in browser. */
(function () {
  'use strict';

  var SUPABASE_URL = 'https://lkwtutumvdzesuvesbwh.supabase.co';
  var SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imxrd3R1dHVtdmR6ZXN1dmVzYndoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxNTYwMDEsImV4cCI6MjExMTczMjAwMX0.cELDAyEkCP0wATWCLMQdzlhba-92UgoVxGZNtdgOBGE';
  var API_URL = SUPABASE_URL + '/functions/v1/building-api';
  var CATS = ['น้ำ','ไฟ','แอร์','อื่นๆ'];
  var adminList = [];
  var mgmtList = [];
  var KEYS = {
    access: 'building.supabaseAccessToken',
    refresh: 'building.supabaseRefreshToken',
    expires: 'building.supabaseExpiresAt',
    email: 'building.userEmail',
    name: 'building.userName',
    picture: 'building.userPicture',
    logged: 'building.isLoggedIn'
  };
  var refreshInFlight = null;

  function $(id) { return document.getElementById(id); }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmtDate(v) {
    if (!v) return '-';
    var d = new Date(v);
    if (isNaN(d.getTime())) return esc(v);
    return d.toLocaleString('th-TH', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  }
  function setConn(text, kind) {
    var el = $('connStatus'); el.textContent = text; el.className = 'status' + (kind ? ' ' + kind : '');
  }
  function setMsg(id, text, kind) {
    var el = $(id); el.textContent = text || ''; el.className = 'status' + (kind ? ' ' + kind : '');
  }

  /* session */
  function clearSession() { Object.keys(KEYS).forEach(function (k) { localStorage.removeItem(KEYS[k]); }); }
  function hasSession() {
    return localStorage.getItem(KEYS.logged) === 'true' &&
      !!localStorage.getItem(KEYS.access) && !!localStorage.getItem(KEYS.refresh);
  }
  function storeSession(session, profile) {
    localStorage.setItem(KEYS.access, session.access_token);
    localStorage.setItem(KEYS.refresh, session.refresh_token);
    localStorage.setItem(KEYS.expires, String(Date.now() + (Number(session.expires_in || 3600) * 1000)));
    localStorage.setItem(KEYS.email, String(profile.email || '').toLowerCase());
    localStorage.setItem(KEYS.name, profile.name || '');
    localStorage.setItem(KEYS.picture, profile.picture || '');
    localStorage.setItem(KEYS.logged, 'true');
  }
  async function refreshAccessToken() {
    var refreshToken = localStorage.getItem(KEYS.refresh);
    if (!refreshToken) throw new Error('NO_REFRESH_TOKEN');
    var res = await fetch(SUPABASE_URL + '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
      body: JSON.stringify({ refresh_token: refreshToken })
    });
    if (!res.ok) { var e = new Error('REFRESH_FAILED'); e.status = res.status; throw e; }
    var session = await res.json();
    localStorage.setItem(KEYS.access, session.access_token);
    localStorage.setItem(KEYS.refresh, session.refresh_token);
    localStorage.setItem(KEYS.expires, String(Date.now() + (Number(session.expires_in || 3600) * 1000)));
    return session.access_token;
  }
  async function getApiToken() {
    var expiresAt = Number(localStorage.getItem(KEYS.expires) || 0);
    var accessToken = localStorage.getItem(KEYS.access);
    if (accessToken && expiresAt > Date.now() + 60000) return accessToken;
    if (!refreshInFlight) refreshInFlight = refreshAccessToken().finally(function () { refreshInFlight = null; });
    try { return await refreshInFlight; }
    catch (err) { clearSession(); showLogin('เซสชันเดิมหมดอายุ กรุณาเข้าสู่ระบบใหม่'); throw new Error('SESSION_EXPIRED'); }
  }

  window.handleCredentialResponse = async function (response) {
    var msg = $('loginMsg');
    try {
      var credential = response.credential;
      var payload = JSON.parse(atob(credential.split('.')[1]));
      var email = String(payload.email || '').toLowerCase();
      var name = payload.name || '';
      if (!/^[^@\s]+@shc[.]ac[.]th$/.test(email)) { msg.textContent = '❌ อนุญาตเฉพาะบัญชี @shc.ac.th เท่านั้น'; msg.className = 'status error'; return; }
      if (/\d/.test(name)) { msg.textContent = '❌ ไม่อนุญาตให้เข้าใช้งานบัญชีที่ชื่อมีตัวเลข'; msg.className = 'status error'; return; }
      if (/\d/.test(email.split('@')[0])) { msg.textContent = '❌ ไม่อนุญาตให้เข้าใช้งานบัญชีที่ชื่อผู้ใช้มีตัวเลข'; msg.className = 'status error'; return; }
      msg.textContent = 'กำลังเข้าสู่ระบบ...'; msg.className = 'status';
      var res = await fetch(SUPABASE_URL + '/auth/v1/token?grant_type=id_token', {
        method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
        body: JSON.stringify({ provider: 'google', id_token: credential })
      });
      if (!res.ok) { var err = await res.json().catch(function () { return {}; }); throw new Error(err.error_description || err.msg || 'Supabase auth failed'); }
      var session = await res.json();
      storeSession(session, { email: email, name: name, picture: payload.picture });
      window.location.reload();
    } catch (err) { msg.textContent = '❌ เข้าสู่ระบบไม่สำเร็จ: ' + (err && err.message ? err.message : String(err)); msg.className = 'status error'; }
  };

  async function api(action, extra) {
    var token = await getApiToken();
    var body = Object.assign({ action: action }, extra || {});
    var res;
    try {
      res = await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify(body) });
    } catch (err) { var n = new Error('เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ'); n.code = 'NETWORK'; throw n; }
    var payload = null; try { payload = await res.json(); } catch (err) { payload = null; }
    if (!res.ok || !payload || payload.ok === false) {
      var info = (payload && payload.error) || {};
      var e = new Error(info.message || ('HTTP ' + res.status)); e.code = info.code || ('HTTP_' + res.status); e.status = res.status;
      if (res.status === 401) { clearSession(); showLogin('เซสชันหมดอายุหรือบัญชีไม่มีสิทธิ์ กรุณาเข้าสู่ระบบใหม่'); }
      throw e;
    }
    return payload.data;
  }
  function errorText(err) {
    if (!err) return 'เกิดข้อผิดพลาด';
    if (err.code === 'FORBIDDEN') return 'ไม่มีสิทธิ์ (เฉพาะ admin)';
    if (err.code === 'NOT_FOUND') return 'ไม่พบรายการ';
    if (err.code === 'INVALID_INPUT') return err.message || 'ข้อมูลไม่ถูกต้อง';
    if (err.code === 'SESSION_EXPIRED') return 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่';
    return err.message || 'เกิดข้อผิดพลาด';
  }
  function validEmail(email) { return /^[^@\s]+@shc[.]ac[.]th$/.test(email) && !/\d/.test(email.split('@')[0]); }

  /* views */
  function showLogin(message) {
    $('app').classList.add('hidden'); $('denied').classList.add('hidden'); $('loginView').classList.remove('hidden');
    $('headerSignOut').classList.add('hidden');
    var msg = $('loginMsg'); msg.textContent = message || ''; msg.className = 'status' + (message ? ' error' : '');
    setConn('ยังไม่ได้เข้าสู่ระบบ', 'error');
  }
  function showDenied() {
    $('app').classList.add('hidden'); $('loginView').classList.add('hidden'); $('denied').classList.remove('hidden');
    $('headerSignOut').classList.remove('hidden');
    setConn('เชื่อมต่อข้อมูลแล้ว', 'success');
  }
  function showApp() {
    $('loginView').classList.add('hidden'); $('denied').classList.add('hidden'); $('app').classList.remove('hidden');
    $('headerSignOut').classList.remove('hidden'); $('headerUserName').textContent = localStorage.getItem(KEYS.email) || '';
    setConn('เชื่อมต่อข้อมูลแล้ว', 'success');
  }

  /* roles tables */
  function catChecks(email, selected, disabled) {
    return '<div class="perm-checks">' + CATS.map(function (c) {
      var id = 'cat-' + email.replace(/[^a-z0-9]/gi, '_') + '-' + c;
      var on = selected.indexOf(c) !== -1 ? ' checked' : '';
      var dis = disabled ? ' disabled' : '';
      return '<label for="' + esc(id) + '"><input type="checkbox" id="' + esc(id) + '" data-email="' + esc(email) + '" data-cat="' + esc(c) + '"' + on + dis + ' /> ' + esc(c) + '</label>';
    }).join('') + '</div>';
  }
  function updateStats() {
    var admin = adminList || [];
    var mgmt = mgmtList || [];
    if ($('statAdminCount')) $('statAdminCount').textContent = admin.length;
    if ($('statMgmtCount')) $('statMgmtCount').textContent = mgmt.length;
    if ($('cntMgmt')) $('cntMgmt').textContent = mgmt.length;
    var catSet = {};
    mgmt.forEach(function (m) { (m.categories || []).forEach(function (c) { catSet[c] = true; }); });
    if ($('statCatCount')) $('statCatCount').textContent = Object.keys(catSet).length;
  }
  function filterList(list, query) {
    var q = (query || '').trim().toLowerCase();
    if (!q) return list.slice();
    return list.filter(function (a) { return (a.email || '').toLowerCase().indexOf(q) !== -1; });
  }
  function renderAdminTable(list) {
    $('cntAdmin').textContent = list.length;
    $('adminRows').innerHTML = list.map(function (a) {
      return '<tr><td>' + esc(a.email) + (a.is_self ? ' <span class="meta">(คุณ)</span>' : '') + '</td>' +
        '<td class="nowrap">' + fmtDate(a.created_at) + '</td>' +
        '<td><button type="button" class="btn btn-danger btn-sm" data-rm="admin" data-email="' + esc(a.email) + '"' +
          (list.length <= 1 ? ' disabled' : '') + '>ถอดสิทธิ์</button></td></tr>';
    }).join('') || '<tr><td colspan="3">ยังไม่มี admin</td></tr>';
    Array.prototype.forEach.call($('adminRows').querySelectorAll('button[data-rm]'), function (b) {
      b.onclick = function () { removeRole('admin', b.dataset.email, 'adminMsg'); };
    });
  }
  function renderMgmtTable(list) {
    $('mgmtRows').innerHTML = list.map(function (a) {
      var cats = Array.isArray(a.categories) ? a.categories : [];
      return '<tr><td>' + esc(a.email) + (a.is_self ? ' <span class="meta">(คุณ)</span>' : '') + '</td>' +
        '<td>' + catChecks(a.email, cats, false) + '<div class="meta" style="margin-top:4px">เห็นและจัดการได้เฉพาะหมวดที่ติ๊ก</div></td>' +
        '<td class="nowrap">' + fmtDate(a.created_at) + '</td>' +
        '<td><button type="button" class="btn btn-danger btn-sm" data-rm="management" data-email="' + esc(a.email) + '">ถอดสิทธิ์</button></td></tr>';
    }).join('') || '<tr><td colspan="4">ยังไม่มี management</td></tr>';
    Array.prototype.forEach.call($('mgmtRows').querySelectorAll('button[data-rm]'), function (b) {
      b.onclick = function () { removeRole('management', b.dataset.email, 'mgmtMsg'); };
    });
    Array.prototype.forEach.call($('mgmtRows').querySelectorAll('input[type=checkbox][data-cat]'), function (cb) {
      cb.onchange = function () { saveMgmtCats(cb.dataset.email); };
    });
  }

  function loadRoles() {
    api('admin_list').then(function (res) {
      adminList = (res && res.data) || [];
      renderAdminTable(adminList);
      updateStats();
    }).catch(function (err) { setMsg('adminMsg', errorText(err), 'error'); });
    api('management_list').then(function (res) {
      mgmtList = (res && res.data) || [];
      renderMgmtTable(filterList(mgmtList, $('mgmtSearch') ? $('mgmtSearch').value : ''));
      updateStats();
    }).catch(function (err) { setMsg('mgmtMsg', errorText(err), 'error'); });
  }

  function removeRole(kind, email, msgId) {
    var isSelf = email === (localStorage.getItem(KEYS.email) || '').toLowerCase();
    var extra = (kind === 'admin' && isSelf) ? '\nคุณจะเข้า admin console ไม่ได้อีกต่อไป' : '';
    if (!window.confirm('ถอดสิทธิ์ ' + kind + ' ของ "' + email + '" ใช่หรือไม่?' + extra)) return;
    setMsg(msgId, 'กำลังถอดสิทธิ์...');
    api(kind === 'admin' ? 'admin_remove' : 'management_remove', { target_email: email }).then(function () {
      setMsg(msgId, 'ถอดสิทธิ์ ' + email + ' แล้ว', 'success'); loadRoles();
    }).catch(function (err) { setMsg(msgId, errorText(err), 'error'); });
  }

  function addRole(kind, inputId, msgId, action, alreadyKey, label) {
    var input = $(inputId);
    var email = (input.value || '').trim().toLowerCase();
    if (!/^[^@\s]+@shc[.]ac[.]th$/.test(email)) { setMsg(msgId, '❌ ต้องเป็นอีเมล @shc.ac.th', 'error'); return; }
    if (/\d/.test(email.split('@')[0])) { setMsg(msgId, '❌ ไม่อนุญาตให้ใช้อีเมลที่ชื่อบัญชีมีตัวเลข', 'error'); return; }
    if (!validEmail(email)) { setMsg(msgId, '❌ อีเมลไม่ถูกต้อง', 'error'); return; }
    var extra = {};
    if (kind === 'management') {
      extra.categories = Array.prototype.map.call(
        document.querySelectorAll('#mgmtAddCats input[name="addCat"]:checked'),
        function (cb) { return cb.value; }
      );
    }
    setMsg(msgId, 'กำลังให้สิทธิ์...');
    api(action, Object.assign({ target_email: email }, extra)).then(function (result) {
      if (result && result[alreadyKey]) setMsg(msgId, email + ' เป็น ' + label + ' อยู่แล้ว (อัปเดตหมวดงานแล้ว)', 'success');
      else setMsg(msgId, 'ให้สิทธิ์ ' + label + ' แก่ ' + email + ' แล้ว', 'success');
      input.value = ''; loadRoles();
    }).catch(function (err) { setMsg(msgId, errorText(err), 'error'); });
  }

  function saveMgmtCats(email) {
    var cats = Array.prototype.map.call(
      $('mgmtRows').querySelectorAll('input[type=checkbox][data-email="' + CSS.escape(email) + '"]:checked'),
      function (cb) { return cb.dataset.cat; }
    );
    setMsg('mgmtMsg', 'กำลังบันทึกหมวดงานของ ' + email + '...');
    Array.prototype.forEach.call(
      $('mgmtRows').querySelectorAll('input[type=checkbox][data-email="' + CSS.escape(email) + '"]'),
      function (cb) { cb.disabled = true; }
    );
    api('management_set_categories', { target_email: email, categories: cats }).then(function (result) {
      setMsg('mgmtMsg', 'บันทึกสิทธิ์หมวดงานของ ' + email + ' แล้ว (' + (result.categories || cats).join(', ') + ')', 'success');
      loadRoles();
    }).catch(function (err) {
      setMsg('mgmtMsg', errorText(err), 'error');
      loadRoles();
    });
  }

  /* boot */
  function bind() {
    $('headerSignOut').onclick = function () {
      clearSession();
      try { if (window.google && google.accounts && google.accounts.id) google.accounts.id.disableAutoSelect(); } catch (err) {}
      window.location.reload();
    };
    $('adminAddForm').addEventListener('submit', function (e) { e.preventDefault(); addRole('admin', 'adminEmailInput', 'adminMsg', 'admin_add', 'already_admin', 'admin'); });
    $('mgmtAddForm').addEventListener('submit', function (e) { e.preventDefault(); addRole('management', 'mgmtEmailInput', 'mgmtMsg', 'management_add', 'already_management', 'management'); });
    if ($('mgmtSearch')) {
      $('mgmtSearch').addEventListener('input', function () {
        renderMgmtTable(filterList(mgmtList, $('mgmtSearch').value));
      });
    }
  }

  function boot() {
    bind();
    if (!hasSession()) { showLogin(); return; }
    $('headerUserName').textContent = localStorage.getItem(KEYS.email) || '';
    setConn('กำลังตรวจสอบสิทธิ์...');
    api('me').then(function (profile) {
      profile = profile || {};
      if (!profile.is_admin) { showDenied(); return; }   // admin console = admin only
      showApp(); loadRoles();
    }).catch(function (err) { if (err.code !== 'SESSION_EXPIRED') clearSession(); showLogin(errorText(err)); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
