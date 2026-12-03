/* Building repair-request app (Supabase + GitHub Pages).
   Auth: Google Identity Services -> Supabase id_token -> building-api (Edge Function).
   All data access stays server-side; the browser never receives a service key. */
(function () {
  'use strict';

  var SUPABASE_URL = 'https://lkwtutumvdzesuvesbwh.supabase.co';
  var SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imxrd3R1dHVtdmR6ZXN1dmVzYndoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxNTYwMDEsImV4cCI6MjExMTczMjAwMX0.cELDAyEkCP0wATWCLMQdzlhba-92UgoVxGZNtdgOBGE';
  var API_URL = SUPABASE_URL + '/functions/v1/building-api';
  var KEYS = {
    access: 'building.supabaseAccessToken',
    refresh: 'building.supabaseRefreshToken',
    expires: 'building.supabaseExpiresAt',
    email: 'building.userEmail',
    name: 'building.userName',
    picture: 'building.userPicture',
    logged: 'building.isLoggedIn'
  };

  var DEFAULT_WORK = {
    'น้ำ': ['ก๊อกน้ำ', 'ท่อน้ำรั่ว', 'สุขภัณฑ์', 'อ่างล้างหน้า', 'ปั๊มน้ำ', 'อื่นๆ'],
    'ไฟ': ['หลอดไฟ', 'สวิตช์', 'ปลั๊ก', 'เบรกเกอร์', 'พัดลม', 'อื่นๆ'],
    'แอร์': ['ไม่เย็น', 'ไม่ทำงาน', 'น้ำหยด', 'มีเสียงดัง', 'รีโมท', 'อื่นๆ'],
    'อื่นๆ': ['ประตู/หน้าต่าง', 'ฝ้า/ผนัง/พื้น', 'ทำความสะอาด', 'เฟอร์นิเจอร์', 'อื่นๆ']
  };
  var STATUS_FLOW = ['รับเรื่อง', 'กำลังซ่อม', 'เสร็จ'];

  var me = null;
  var workTypes = DEFAULT_WORK;
  var refreshInFlight = null;
  var mineRows = [];
  var adminRows = [];
  var adminFilter = 'all';
  var adminSearch = '';
  var adminList = [];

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
  function whenOf(r) { return r.created_at || r.updated_at || ''; }
  function statusOf(r) { return r.status || 'รับเรื่อง'; }
  function isDoneStatus(s) { return s === 'เสร็จ' || s === 'เรียบร้อย'; }
  function statusColor(s) {
    if (isDoneStatus(s)) return '#16a34a';
    if (s === 'กำลังซ่อม') return '#3b82f6';
    if (s === 'ยกเลิก') return '#94a3b8';
    return '#f59e0b';
  }
  function statusClass(s) {
    if (isDoneStatus(s)) return 'done';
    if (s === 'กำลังซ่อม') return 'repairing';
    if (s === 'ยกเลิก' || s === 'ไม่เรียบร้อย' || s === 'รอเคลม' || s === 'รอเบิก') return 'cancel';
    return 'received';
  }

  function setConn(text, kind) {
    var el = $('connStatus');
    el.textContent = text;
    el.className = 'status' + (kind ? ' ' + kind : '');
  }

  /* ---------- session ---------- */
  function clearSession() {
    Object.keys(KEYS).forEach(function (k) { localStorage.removeItem(KEYS[k]); });
  }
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
    if (!res.ok) {
      var e = new Error('REFRESH_FAILED');
      e.status = res.status;
      throw e;
    }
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
    if (!refreshInFlight) {
      refreshInFlight = refreshAccessToken().finally(function () { refreshInFlight = null; });
    }
    try {
      return await refreshInFlight;
    } catch (err) {
      clearSession();
      showLogin('เซสชันเดิมหมดอายุ กรุณาเข้าสู่ระบบใหม่');
      throw new Error('SESSION_EXPIRED');
    }
  }

  window.handleCredentialResponse = async function (response) {
    var msg = $('loginMsg');
    try {
      var credential = response.credential;
      var payload = JSON.parse(atob(credential.split('.')[1]));
      var email = String(payload.email || '').toLowerCase();
      var name = payload.name || '';

      if (!/^[^@\s]+@shc[.]ac[.]th$/.test(email)) {
        msg.textContent = '❌ อนุญาตเฉพาะบัญชี @shc.ac.th เท่านั้น';
        msg.className = 'status error';
        return;
      }
      if (/\d/.test(name)) {
        msg.textContent = '❌ ไม่อนุญาตให้เข้าใช้งานบัญชีที่ชื่อมีตัวเลข';
        msg.className = 'status error';
        return;
      }
      if (/\d/.test(email.split('@')[0])) {
        msg.textContent = '❌ ไม่อนุญาตให้เข้าใช้งานบัญชีที่ชื่อผู้ใช้มีตัวเลข';
        msg.className = 'status error';
        return;
      }

      msg.textContent = 'กำลังเข้าสู่ระบบ...';
      msg.className = 'status';

      var res = await fetch(SUPABASE_URL + '/auth/v1/token?grant_type=id_token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
        body: JSON.stringify({ provider: 'google', id_token: credential })
      });
      if (!res.ok) {
        var err = await res.json().catch(function () { return {}; });
        throw new Error(err.error_description || err.msg || 'Supabase auth failed');
      }
      var session = await res.json();
      storeSession(session, { email: email, name: name, picture: payload.picture });
      window.location.reload();
    } catch (err) {
      msg.textContent = '❌ เข้าสู่ระบบไม่สำเร็จ: ' + (err && err.message ? err.message : String(err));
      msg.className = 'status error';
    }
  };

  /* ---------- API ---------- */
  async function api(action, extra) {
    var token = await getApiToken();
    var body = Object.assign({ action: action }, extra || {});
    var res;
    try {
      res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify(body)
      });
    } catch (err) {
      var netErr = new Error('เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ');
      netErr.code = 'NETWORK';
      throw netErr;
    }
    var payload = null;
    try { payload = await res.json(); } catch (err) { payload = null; }
    if (!res.ok || !payload || payload.ok === false) {
      var info = (payload && payload.error) || {};
      var e = new Error(info.message || ('HTTP ' + res.status));
      e.code = info.code || ('HTTP_' + res.status);
      e.status = res.status;
      if (res.status === 401) {
        clearSession();
        showLogin('เซสชันหมดอายุหรือบัญชีไม่มีสิทธิ์ กรุณาเข้าสู่ระบบใหม่');
      }
      throw e;
    }
    return payload.data;
  }

  function errorText(err) {
    if (!err) return 'เกิดข้อผิดพลาด';
    if (err.code === 'VERSION_CONFLICT') return 'ข้อมูลถูกแก้ไขโดยผู้ใช้อื่น กรุณารีเฟรช';
    if (err.code === 'FORBIDDEN') return 'ไม่มีสิทธิ์ดำเนินการ';
    if (err.code === 'NOT_FOUND') return 'ไม่พบรายการ';
    if (err.code === 'SESSION_EXPIRED') return 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่';
    return err.message || 'เกิดข้อผิดพลาด';
  }

  /* ---------- views ---------- */
  function showLogin(message) {
    me = null;
    $('loginView').classList.remove('hidden');
    $('userView').classList.add('hidden');
    $('adminView').classList.add('hidden');
    $('adminLink').classList.add('hidden');
    $('formLink').classList.add('hidden');
    $('headerSignOut').classList.add('hidden');
    $('headerUserName').textContent = '';
    var msg = $('loginMsg');
    msg.textContent = message || '';
    msg.className = 'status' + (message ? ' error' : '');
    setConn('ยังไม่ได้เข้าสู่ระบบ', 'error');
  }

  function showApp(which) {
    $('loginView').classList.add('hidden');
    $('userView').classList.toggle('hidden', which !== 'user');
    $('adminView').classList.toggle('hidden', which !== 'admin');
    $('headerSignOut').classList.remove('hidden');
    if (me && me.isAdmin) {
      $('adminLink').classList.toggle('hidden', which === 'admin');
      $('formLink').classList.toggle('hidden', which !== 'admin');
    } else {
      $('adminLink').classList.add('hidden');
      $('formLink').classList.add('hidden');
    }
  }

  function routeTo(which) {
    if (which === 'admin' && !(me && me.isAdmin)) which = 'user';
    showApp(which);
    if (which === 'admin') { loadAll(); loadAdmins(); } else loadMine();
  }

  function startApp(profile) {
    me = {
      email: String(profile.email || localStorage.getItem(KEYS.email) || '').toLowerCase(),
      name: profile.name || localStorage.getItem(KEYS.name) || '',
      isAdmin: !!profile.is_admin,
      isEditor: !!profile.is_editor
    };
    if (profile.work_types) workTypes = profile.work_types;

    $('headerUserName').textContent = me.email;
    $('requesterEmail').value = me.email;
    $('requesterName').value = me.name || '';
    $('maintUserName').textContent = me.name || '';
    $('maintUserEmail').textContent = me.email;
    updateSubType();
    setConn('เชื่อมต่อข้อมูลแล้ว', 'success');
    routeTo(me.isAdmin ? 'admin' : 'user');
  }

  /* ---------- user view ---------- */
  function updateSubType() {
    var subs = workTypes[$('workType').value] || [];
    $('workSubType').innerHTML = '<option value="">-- เลือกประเภท --</option>' +
      subs.map(function (s) { return '<option value="' + esc(s) + '">' + esc(s) + '</option>'; }).join('');
  }

  function renderMine(rows) {
    mineRows = (rows || []).filter(function (r) {
      return String(r.requester_email || '').toLowerCase() === me.email;
    });
    mineRows.sort(function (a, b) {
      var da = isDoneStatus(statusOf(a)) ? 1 : 0;
      var db = isDoneStatus(statusOf(b)) ? 1 : 0;
      if (da !== db) return da - db;
      return String(whenOf(b)).localeCompare(String(whenOf(a)));
    });
    if (!mineRows.length) {
      $('maintList').innerHTML = '<p class="empty">ยังไม่มีงานซ่อมบำรุงของคุณ</p>';
      return;
    }
    $('maintList').innerHTML = mineRows.map(function (r) {
      var status = statusOf(r);
      return '<div class="booking-item"><div class="room-badge">' + esc(r.category || '') + '</div><div class="details">' +
        '<div class="meta">🎫 เลขแจ้งซ่อม: <strong>' + esc(r.request_id || '-') + '</strong></div>' +
        '<strong>' + esc(r.building || '') + ((r.room && r.room !== '-') ? ' · ' + esc(r.room) : '') + '</strong>' +
        '<div class="meta">📅 ' + fmtDate(whenOf(r)) + '</div>' +
        '<div class="meta">👤 ' + esc(r.requester_name) + ' &nbsp; ✉️ ' + esc(r.requester_email) + '</div>' +
        '<div class="meta">📞 ' + esc(r.phone || 'ไม่ระบุ') + '</div>' +
        '<div class="meta">🔧 งาน: ' + esc(r.category) + ' — ' + esc(r.item) + '</div>' +
        '<div class="meta">📝 ' + esc(r.detail) + '</div>' +
        '<div class="meta">สถานะ: <span style="color:' + statusColor(status) + ';font-weight:600;">' + esc(status) + '</span></div>' +
        (r.note ? '<div class="meta">📌 หมายเหตุ: ' + esc(r.note) + '</div>' : '') +
        (isDoneStatus(status) ? '' : '<div class="booking-actions"><button type="button" class="btn btn-danger btn-sm" data-del-id="' + esc(r.id) + '">🗑️ ลบ</button></div>') +
        '</div></div>';
    }).join('');

    Array.prototype.forEach.call($('maintList').querySelectorAll('button[data-del-id]'), function (btn) {
      btn.onclick = function () {
        var row = mineRows.filter(function (r) { return String(r.id) === btn.dataset.delId; })[0];
        if (!row) return;
        if (!confirm('ลบรายการนี้ใช่หรือไม่')) return;
        deleteRow(row, loadMine, $('formMsg'));
      };
    });
  }

  function loadMine() {
    $('maintList').innerHTML = '<p class="empty">กำลังโหลด...</p>';
    api('list').then(function (result) {
      renderMine((result && result.data) || []);
      setConn('เชื่อมต่อข้อมูลแล้ว', 'success');
    }).catch(function (err) {
      setConn(errorText(err), 'error');
    });
  }

  /* ---------- admin view ---------- */
  function renderAdmin() {
    var all = adminRows.slice().sort(function (a, b) {
      return String(whenOf(b)).localeCompare(String(whenOf(a)));
    });
    var doneCount = 0;
    all.forEach(function (r) { if (isDoneStatus(statusOf(r))) doneCount++; });
    $('cntAll').textContent = all.length;
    $('cntNotDone').textContent = all.length - doneCount;
    $('cntDone').textContent = doneCount;

    Array.prototype.forEach.call($('adminFilters').querySelectorAll('button[data-filter]'), function (b) {
      b.classList.toggle('active', b.dataset.filter === adminFilter);
    });

    var q = adminSearch;
    var rows = all.filter(function (r) {
      if (q && String(r.request_id || '').toLowerCase().indexOf(q) < 0) return false;
      if (adminFilter === 'done') return isDoneStatus(statusOf(r));
      if (adminFilter === 'notdone') return !isDoneStatus(statusOf(r));
      return true;
    });

    $('allRows').innerHTML = rows.map(function (r) {
      var status = statusOf(r);
      var btns = STATUS_FLOW.map(function (s) {
        var cur = status === s;
        return '<button type="button" class="btn-status' + (cur ? ' active' : '') + '" data-status="' + esc(s) +
          '" data-id="' + esc(r.id) + '" data-version="' + esc(r.version) + '" data-rid="' + esc(r.request_id) + '"' +
          (cur ? ' disabled' : '') + '>' + esc(s) + '</button>';
      }).join('');
      return '<tr>' +
        '<td class="nowrap">' + fmtDate(r.created_at) + '</td>' +
        '<td>' + esc(r.request_id) + '</td>' +
        '<td>' + esc(r.requester_name) + '<br><span class="meta">' + esc(r.requester_email) + '</span><br><span class="meta">📞 ' + esc(r.phone || '-') + '</span></td>' +
        '<td>' + esc(r.building) + ((r.room && r.room !== '-') ? '<br>' + esc(r.room) : '') + '</td>' +
        '<td>' + esc(r.category) + ' — ' + esc(r.item) + '</td>' +
        '<td>' + esc(r.detail) + '</td>' +
        '<td><span class="status-pill ' + statusClass(status) + '">' + esc(status) + '</span></td>' +
        '<td><div class="status-btns">' + btns + '</div>' +
        '<div class="admin-actions">' +
        '<button type="button" class="btn-history" data-history="' + esc(r.request_id) + '">🕘 ประวัติ</button>' +
        '<button type="button" class="btn-delete" data-del-id="' + esc(r.id) + '" data-rid="' + esc(r.request_id) + '">🗑️ ลบ</button>' +
        '</div></td>' +
        '</tr>';
    }).join('') || '<tr><td colspan="8">ยังไม่มีรายการ</td></tr>';

    Array.prototype.forEach.call($('allRows').querySelectorAll('button[data-status]'), function (b) {
      b.onclick = function () {
        var wantStatus = b.dataset.status;
        var rid = b.dataset.rid;
        $('adminMsg').textContent = 'กำลังอัปเดตสถานะ...';
        $('adminMsg').className = 'status';
        api('update', { id: b.dataset.id, version: Number(b.dataset.version), status: wantStatus })
          .then(function () {
            loadAll(function (rows) {
              var verified = !!rows && rows.some(function (r) {
                return r.request_id === rid && statusOf(r) === wantStatus;
              });
              if (verified) {
                $('adminMsg').textContent = 'อัปเดตสถานะเป็น "' + wantStatus + '" แล้ว';
                $('adminMsg').className = 'status success';
              } else {
                $('adminMsg').textContent = '⚠ เปลี่ยนแล้วแต่ยืนยันไม่ได้ กรุณารีเฟรช';
                $('adminMsg').className = 'status error';
              }
            });
          })
          .catch(function (err) {
            $('adminMsg').textContent = errorText(err);
            $('adminMsg').className = 'status error';
            if (err.code === 'VERSION_CONFLICT') loadAll();
          });
      };
    });

    Array.prototype.forEach.call($('allRows').querySelectorAll('button[data-del-id]'), function (b) {
      b.onclick = function () {
        var row = adminRows.filter(function (r) { return String(r.id) === b.dataset.delId; })[0];
        if (!row) return;
        var label = row.request_id || b.dataset.rid || 'รายการนี้';
        if (!window.confirm('ต้องการลบงาน "' + label + '" ใช่หรือไม่?\nการลบไม่สามารถย้อนกลับได้')) return;
        $('adminMsg').textContent = 'กำลังลบ...';
        $('adminMsg').className = 'status';
        deleteRow(row, function () {
          $('adminMsg').textContent = 'ลบงาน "' + label + '" แล้ว';
          $('adminMsg').className = 'status success';
          loadAll();
        }, $('adminMsg'), true);
      };
    });

    Array.prototype.forEach.call($('allRows').querySelectorAll('button[data-history]'), function (b) {
      b.onclick = function () {
        $('audit').textContent = 'กำลังโหลดประวัติ...';
        api('get_audit', { request_id: b.dataset.history }).then(function (result) {
          var list = (result && result.data) || [];
          $('audit').innerHTML = list.map(function (a) {
            return '<div class="audit-item">' + fmtDate(a.created_at) + ' · ' + esc(a.actor_email) +
              ' · ' + esc(a.from_status) + ' → ' + esc(a.to_status) +
              (a.note ? ' · ' + esc(a.note) : '') + '</div>';
          }).join('') || 'ยังไม่มีประวัติ';
        }).catch(function (err) {
          $('audit').textContent = errorText(err);
        });
      };
    });
  }

  function loadAll(then) {
    api('list').then(function (result) {
      adminRows = (result && result.data) || [];
      setConn('เชื่อมต่อข้อมูลแล้ว', 'success');
      renderAdmin();
      if (then) then(adminRows);
    }).catch(function (err) {
      $('adminMsg').textContent = errorText(err);
      $('adminMsg').className = 'status error';
      setConn(errorText(err), 'error');
      if (then) then(null);
    });
  }

  /* ---------- admin console (permissions) ---------- */
  function setAdminConsoleMsg(text, kind) {
    var el = $('adminConsoleMsg');
    el.textContent = text || '';
    el.className = 'status' + (kind ? ' ' + kind : '');
  }

  function renderAdminConsole() {
    $('adminRows').innerHTML = adminList.map(function (a) {
      var self = !!a.is_self;
      return '<tr>' +
        '<td>' + esc(a.email) + (self ? ' <span class="meta">(คุณ)</span>' : '') + '</td>' +
        '<td class="nowrap">' + fmtDate(a.created_at) + '</td>' +
        '<td><button type="button" class="btn btn-danger btn-sm" data-admin-remove="' + esc(a.email) + '"' +
          ((adminList.length <= 1) ? ' disabled' : '') + '>ถอดสิทธิ์</button></td>' +
        '</tr>';
    }).join('') || '<tr><td colspan="3">ยังไม่มี admin</td></tr>';

    Array.prototype.forEach.call($('adminRows').querySelectorAll('button[data-admin-remove]'), function (b) {
      b.onclick = function () {
        var email = b.dataset.adminRemove;
        var isSelf = !!me && email === me.email;
        if (!window.confirm('ถอดสิทธิ์ admin ของ "' + email + '" ใช่หรือไม่?' + (isSelf ? '\nคุณจะเข้าหน้าจัดการไม่ได้อีกต่อไป' : ''))) return;
        setAdminConsoleMsg('กำลังถอดสิทธิ์...');
        api('admin_remove', { target_email: email }).then(function () {
          setAdminConsoleMsg('ถอดสิทธิ์ ' + email + ' แล้ว', 'success');
          loadAdmins();
        }).catch(function (err) {
          setAdminConsoleMsg(errorText(err), 'error');
        });
      };
    });
  }

  function loadAdmins() {
    api('admin_list').then(function (result) {
      adminList = (result && result.data) || [];
      renderAdminConsole();
    }).catch(function (err) {
      setAdminConsoleMsg(errorText(err), 'error');
      $('adminRows').innerHTML = '<tr><td colspan="3">โหลดไม่สำเร็จ</td></tr>';
    });
  }

  /* ---------- delete ---------- */
  function deleteRow(row, onDone, msgEl, isAdminView) {
    if (!isAdminView) {
      msgEl.textContent = 'กำลังลบ...';
      msgEl.className = 'status';
    }
    api('delete', { id: row.id, version: Number(row.version) }).then(function () {
      if (!isAdminView) {
        msgEl.textContent = 'ลบรายการแล้ว';
        msgEl.className = 'status success';
      }
      if (onDone) onDone();
    }).catch(function (err) {
      if (msgEl) {
        msgEl.textContent = errorText(err);
        msgEl.className = 'status error';
      }
      if (err.code === 'VERSION_CONFLICT' && onDone) onDone();
    });
  }

  /* ---------- boot ---------- */
  function bind() {
    $('adminLink').onclick = function (e) { e.preventDefault(); routeTo('admin'); };
    $('formLink').onclick = function (e) { e.preventDefault(); routeTo('user'); };
    $('headerSignOut').onclick = function () {
      clearSession();
      try { if (window.google && google.accounts && google.accounts.id) google.accounts.id.disableAutoSelect(); } catch (err) {}
      window.location.reload();
    };
    $('workType').addEventListener('change', updateSubType);
    $('refreshBtn').onclick = loadMine;
    $('adminRefresh').onclick = function () { loadAll(); };

    Array.prototype.forEach.call($('adminFilters').querySelectorAll('button[data-filter]'), function (b) {
      b.onclick = function () { adminFilter = b.dataset.filter; renderAdmin(); };
    });
    $('adminSearch').oninput = function () {
      adminSearch = (this.value || '').trim().toLowerCase();
      renderAdmin();
    };

    $('adminAddForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var input = $('adminEmailInput');
      var email = (input.value || '').trim().toLowerCase();
      if (!/^[^@\s]+@shc[.]ac[.]th$/.test(email)) {
        setAdminConsoleMsg('❌ ต้องเป็นอีเมล @shc.ac.th', 'error');
        return;
      }
      if (/\d/.test(email.split('@')[0])) {
        setAdminConsoleMsg('❌ ไม่อนุญาตให้ใช้อีเมลที่ชื่อบัญชีมีตัวเลข', 'error');
        return;
      }
      setAdminConsoleMsg('กำลังให้สิทธิ์...');
      api('admin_add', { target_email: email }).then(function (result) {
        if (result && result.already_admin) {
          setAdminConsoleMsg(email + ' เป็น admin อยู่แล้ว', '');
        } else {
          setAdminConsoleMsg('ให้สิทธิ์ admin แก่ ' + email + ' แล้ว', 'success');
        }
        input.value = '';
        loadAdmins();
      }).catch(function (err) {
        setAdminConsoleMsg(errorText(err), 'error');
      });
    });

    $('repairForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var payload = {
        requester_name: $('requesterName').value.trim(),
        building: $('building').value,
        room: $('location').value.trim(),
        location: $('location').value.trim(),
        floor: $('floor').value.trim() || '-',
        category: $('workType').value,
        item: $('workSubType').value,
        detail: $('details').value.trim(),
        phone: $('phone').value.trim(),
        urgency: 'ปกติ'
      };
      var msg = $('formMsg');
      if (/\d/.test(payload.requester_name)) {
        msg.textContent = '❌ ชื่อผู้แจ้งต้องไม่มีตัวเลข';
        msg.className = 'status error';
        return;
      }
      msg.textContent = 'กำลังส่งข้อมูล...';
      msg.className = 'status';
      api('create', { payload: payload }).then(function (result) {
        msg.textContent = 'แจ้งซ่อมสำเร็จ เลขแจ้งซ่อม: ' + ((result && result.request_id) || '-');
        msg.className = 'status success';
        $('repairForm').reset();
        $('requesterName').value = me.name || '';
        $('requesterEmail').value = me.email || '';
        updateSubType();
        loadMine();
      }).catch(function (err) {
        msg.textContent = errorText(err);
        msg.className = 'status error';
      });
    });
  }

  function boot() {
    bind();
    if (!hasSession()) {
      showLogin();
      return;
    }
    $('headerUserName').textContent = localStorage.getItem(KEYS.email) || '';
    setConn('กำลังตรวจสอบสิทธิ์...');
    api('me').then(function (profile) {
      startApp(profile || {});
    }).catch(function (err) {
      if (err.code !== 'SESSION_EXPIRED') clearSession();
      showLogin(errorText(err));
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
