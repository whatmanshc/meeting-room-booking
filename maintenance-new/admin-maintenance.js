const API_URL = 'https://lkwtutumvdzesuvesbwh.supabase.co/functions/v1/maintenance-api';

async function apiToken() {
  if (window.getApiToken) {
    return await window.getApiToken();
  }
  return localStorage.getItem('googleCredential') || '';
}

function clearMaintenanceSessionClient() {
  ['userEmail', 'userName', 'userPicture', 'googleCredential', 'supabaseAccessToken', 'supabaseRefreshToken', 'supabaseExpiresAt', 'isLoggedIn'].forEach(function(k) { localStorage.removeItem(k); });
}
function redirectExpired() {
  if (!window.__lineLeaving) window.location.replace('login.html?expired=1');
}
async function checkApiError_(response, data) {
  if (response && response.status === 401 && data && typeof data === 'object') {
    const code = (data.error && data.error.code) || data.code || '';
    if (code === 'SESSION_EXPIRED' || code === 'UNAUTHORIZED') {
      clearMaintenanceSessionClient();
      redirectExpired();
      throw new Error('SESSION_EXPIRED');
    }
    if (code === 'ACCOUNT_NOT_ALLOWED') {
      throw new Error('บัญชีไม่มีสิทธิ์');
    }
  }
}

var maintList = document.getElementById('maintList');
var refreshBtn = document.getElementById('refreshBtn');
var filterBtns = document.querySelectorAll('.filter-btn');
var activeFilter = 'all';
var headerUserName = document.getElementById('headerUserName');
if (headerUserName) headerUserName.textContent = localStorage.getItem('userName') || '';
var signOutBtn = document.getElementById('headerSignOut');
if (signOutBtn) {
  signOutBtn.addEventListener('click', function() {
    localStorage.removeItem('userEmail');
    localStorage.removeItem('userName');
    localStorage.removeItem('userPicture');
    localStorage.removeItem('googleCredential');
    localStorage.removeItem('isLoggedIn');
    window.location.href = 'login.html';
  });
}

if (refreshBtn) refreshBtn.addEventListener('click', loadMaintenance);
for (var fi = 0; fi < filterBtns.length; fi++) {
  (function(btn) {
    btn.addEventListener('click', function() {
      activeFilter = btn.dataset.filter || 'all';
      for (var j = 0; j < filterBtns.length; j++) {
        var on = filterBtns[j] === btn;
        filterBtns[j].classList.toggle('active', on);
        filterBtns[j].setAttribute('aria-pressed', on ? 'true' : 'false');
      }
      renderMaintenanceList();
    });
  })(filterBtns[fi]);
}

function escapeHtml(s) {
  var str = s != null ? String(s) : '';
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function field(b, key) {
  var v = b[key];
  if (v == null && b[key.toLowerCase()]) v = b[key.toLowerCase()];
  return v != null ? v : '';
}

async function fetchMaintRows_() {
  const token = await apiToken();
  const response = await fetch(API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify({ action: 'list' }),
  });
  const data = await response.json();
  await checkApiError_(response, data);
  if (!data?.ok) throw new Error(data?.error?.message || 'Failed to load');
  return Array.isArray(data.data) ? data.data : [];
}

var WRITE_VERIFY_RETRIES = 4;
var VERIFY_FAIL_MSG = 'ยังยืนยันผลไม่ได้/ข้อมูลอาจเปลี่ยน กรุณารีเฟรช';

function wait_(ms) { return new Promise(function(resolve) { setTimeout(resolve, ms); }); }

function norm_(v) { return String(v == null ? '' : v).trim().toLowerCase(); }

function identityOf_(b) {
  return [
    norm_(field(b, 'requester_name') || field(b, 'requesterName')),
    norm_(field(b, 'requester_email') || field(b, 'requesterEmail')),
    norm_(field(b, 'location')),
    norm_(field(b, 'work_type') || field(b, 'workType')),
    norm_(field(b, 'work_subtype') || field(b, 'workSubType')),
    norm_(field(b, 'details')),
    norm_(field(b, 'phone'))
  ].join('\u0001');
}

function countIdentity_(rows, identity, statusKey) {
  return rows.filter(function(r) {
    if (identityOf_(r) !== identity) return false;
    return statusKey === undefined || norm_(field(r, 'status') || 'รับแจ้งข้อมูล') === statusKey;
  }).length;
}

function confirmWrite_(check) {
  function attempt(n) {
    return fetchMaintRows_().then(function(rows) {
      if (check(rows)) return rows;
      if (n >= WRITE_VERIFY_RETRIES) throw new Error(VERIFY_FAIL_MSG);
      return wait_(400 * n).then(function() { return attempt(n + 1); });
    }, function(err) {
      if (n >= WRITE_VERIFY_RETRIES) throw new Error(VERIFY_FAIL_MSG);
      return wait_(400 * n).then(function() { return attempt(n + 1); });
    });
  }
  return attempt(1);
}

function loadMaintenance() {
  if (maintList) maintList.innerHTML = '<p class="empty">กำลังโหลด...</p>';
  fetchMaintRows_().then(function(data) {
    window._maintData = Array.isArray(data) ? data : [];
    renderMaintenanceList();
    var el = document.getElementById('connStatus');
    if (el) { el.textContent = 'เชื่อมต่อข้อมูลแล้ว'; el.className = 'status success'; }
  }).catch(function(err) {
    if (err.message === 'SESSION_EXPIRED') return;
    if (maintList) maintList.innerHTML = '<p class="empty">โหลดข้อมูลไม่สำเร็จ: ' + escapeHtml(err.message) + '</p>';
    var el = document.getElementById('connStatus');
    if (el) { el.textContent = 'เชื่อมต่อไม่ได้: ' + err.message; el.className = 'status error'; }
  });
}

function renderMaintenanceList() {
  var data = window._maintData || [];
  var list = data;
  if (activeFilter === 'done') {
    list = list.filter(function(b) { return norm_(field(b, 'status') || 'รับแจ้งข้อมูล') === 'เรียบร้อย'; });
  } else if (activeFilter === 'pending') {
    list = list.filter(function(b) { return norm_(field(b, 'status') || 'รับแจ้งข้อมูล') !== 'เรียบร้อย'; });
  }
  if (!list.length) {
    var emptyText = activeFilter === 'done' ? 'ยังไม่มีงานที่สำเร็จ' : activeFilter === 'pending' ? 'ยังไม่มีงานที่ไม่สำเร็จ' : 'ยังไม่มีรายการ';
    maintList.innerHTML = '<p class="empty">' + emptyText + '</p>';
    return;
  }
  var sorted = list.slice().sort(function(a, b) { return String(b.reported_at || '').localeCompare(String(a.reported_at || '')); });
  var html = '';
  for (var i = 0; i < sorted.length; i++) {
    var b = sorted[i];
    var status = field(b, 'status') || 'รับแจ้งข้อมูล';
    var statusColor = status === 'เรียบร้อย' ? '#16a34a' : status === 'ไม่เรียบร้อย' ? '#dc2626' : status === 'กำลังซ่อม' ? '#3b82f6' : '#f59e0b';
    var name = field(b, 'requester_name');
    var email = field(b, 'requester_email');
    var phone = field(b, 'phone');
    var location = field(b, 'location');
    var details = field(b, 'details');
    var date = field(b, 'reported_at');
    html += '<div class="booking-item"><div class="details">';
    html += '<strong>' + escapeHtml(location || '-') + '</strong>';
    html += '<div class="meta">📅 ' + escapeHtml(String(date)) + '</div>';
    html += '<div class="meta">👤 ' + escapeHtml(name) + ' &nbsp; ✉️ ' + escapeHtml(email) + '</div>';
    html += '<div class="meta">📞 ' + escapeHtml(phone || 'ไม่ระบุ') + '</div>';
    html += '<div class="meta">📝 ' + escapeHtml(details) + '</div>';
    html += '<div class="meta">สถานะ: <select class="status-select" data-id="' + escapeHtml(b.id) + '" data-version="' + escapeHtml(field(b, 'version')) + '" style="padding:4px 8px;border-radius:6px;border:1px solid #ccc;">';
    var statusOptions = ['รับแจ้งข้อมูล', 'เรียบร้อย', 'ไม่เรียบร้อย', 'รอเคลม', 'รอเบิก', 'อื่น'];
    for (var si = 0; si < statusOptions.length; si++) {
      var sel = (statusOptions[si] === status) ? ' selected' : '';
      html += '<option value="' + statusOptions[si] + '"' + sel + '>' + statusOptions[si] + '</option>';
    }
    html += '</select></div>';
    html += '<div class="booking-actions"><button type="button" class="btn btn-danger btn-sm" data-action="delete" data-id="' + escapeHtml(b.id) + '" data-version="' + escapeHtml(field(b, 'version')) + '">🗑️ ลบ</button></div>';
    html += '</div></div>';
  }
  maintList.innerHTML = html;
  var btns = maintList.querySelectorAll('button[data-action="delete"]');
  for (var j = 0; j < btns.length; j++) {
    (function(id, version) {
      btns[j].addEventListener('click', function() { deleteMaintenance(id, version); });
    })(btns[j].dataset.id, btns[j].dataset.version || '');
  }
  // Attach change listeners to status selects
  var selects = maintList.querySelectorAll('.status-select');
  for (var k = 0; k < selects.length; k++) {
    (function(sel) {
      sel.addEventListener('change', function() {
        updateStatus(sel.dataset.id, sel.value, sel.dataset.version || '');
      });
    })(selects[k]);
  }
}

async function supabaseRequest(action, payload) {
  const idToken = await apiToken();
  const body = JSON.stringify({ action, ...payload });
  const response = await fetch(API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${idToken}`,
    },
    body,
  });
  const result = await response.json();
  await checkApiError_(response, result);
  if (!response.ok) {
    const err = new Error(result.error?.message || 'Request failed');
    err.code = result.error?.code || 'UNKNOWN';
    throw err;
  }
  if (!result.ok) {
    const err = new Error(result.error?.message || 'Request failed');
    err.code = result.error?.code || 'UNKNOWN';
    throw err;
  }
  return result.data;
}

function updateStatus(id, newStatus, expectedVersion) {
  var b = null;
  var data = window._maintData || [];
  for (var i = 0; i < data.length; i++) {
    if (data[i].id === id) { b = data[i]; break; }
  }
  if (!b) return alert('ข้อมูลเปลี่ยนแล้ว กรุณารีเฟรชแล้วลองใหม่');
  var oldVersion = field(b, 'version') || expectedVersion;
  var oldIdentity = identityOf_(b);
  var oldStatusKey = norm_(field(b, 'status') || 'รับแจ้งข้อมูล');
  var newStatusKey = norm_(newStatus);
  var beforeRows = window._maintData || [];
  var beforeOldCount = countIdentity_(beforeRows, oldIdentity, oldStatusKey);
  var beforeNewCount = countIdentity_(beforeRows, oldIdentity, newStatusKey);
  supabaseRequest('update', { id: id, expected_version: expectedVersion || '', updates: { status: newStatus } }).then(function() {
    return confirmWrite_(function(rows) {
      if (rows.some(function(r) { return identityOf_(r) === oldIdentity && field(r, 'version') === oldVersion; })) return false;
      return countIdentity_(rows, oldIdentity, oldStatusKey) === beforeOldCount - 1 &&
        countIdentity_(rows, oldIdentity, newStatusKey) === beforeNewCount + 1;
    });
  }).then(function(rows) {
    window._maintData = rows;
    renderMaintenanceList();
    var msg = document.getElementById('connStatus');
    if (msg) { msg.textContent = '✅ เปลี่ยนสถานะเป็น "' + newStatus + '" แล้ว'; msg.className = 'status success'; }
  }).catch(function(err) {
    var msg = document.getElementById('connStatus');
    if (msg) { msg.textContent = '❌ ' + (err.message || VERIFY_FAIL_MSG); msg.className = 'status error'; }
  });
}

function deleteMaintenance(id, expectedVersion) {
  var b = null;
  var data = window._maintData || [];
  for (var i = 0; i < data.length; i++) {
    if (data[i].id === id) { b = data[i]; break; }
  }
  if (!b) return alert('ข้อมูลเปลี่ยนแล้ว กรุณารีเฟรชแล้วลองใหม่');
  var label = (field(b, 'requester_name') || '-') + ' — ' + (field(b, 'location') || '-');
  if (!window.confirm('ต้องการลบรายการนี้หรือไม่?\n' + label)) return;
  var goneVersion = field(b, 'version') || expectedVersion;
  var goneIdentity = identityOf_(b);
  var beforeCount = countIdentity_(window._maintData || [], goneIdentity);
  supabaseRequest('delete', { id: id, expected_version: expectedVersion || '' }).then(function() {
    return confirmWrite_(function(rows) {
      if (rows.some(function(r) { return field(r, 'version') === goneVersion; })) return false;
      return countIdentity_(rows, goneIdentity) === beforeCount - 1;
    });
  }).then(function(rows) {
    window._maintData = rows;
    renderMaintenanceList();
  }).catch(function(err) {
    alert(err.message || VERIFY_FAIL_MSG);
  });
}

loadMaintenance();