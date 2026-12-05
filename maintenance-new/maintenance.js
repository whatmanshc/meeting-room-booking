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

var maintenanceForm = document.getElementById('maintenanceForm');
var formMsg = document.getElementById('formMsg');
var maintList = document.getElementById('maintList');
var refreshBtn = document.getElementById('refreshBtn');
var connStatus = document.getElementById('connStatus');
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

var workTypeSelect = document.getElementById('workType');
var workSubTypeSelect = document.getElementById('workSubType');

maintenanceForm.addEventListener('submit', function(e) { e.preventDefault(); submitMaintenance(); });
refreshBtn.addEventListener('click', loadMaintenance);

function escapeHtml(s) {
  var str = s != null ? String(s) : '';
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function field(b, key) {
  var v = b[key];
  return v != null ? v : '';
}

function jsonp(url, timeoutMs, idToken) {
  // Not used with Supabase - using fetch instead
  return Promise.reject(new Error('Not implemented'));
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

function countIdentity_(rows, identity) {
  return rows.filter(function(r) { return identityOf_(r) === identity; }).length;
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
    if (connStatus) { connStatus.textContent = 'เชื่อมต่อข้อมูลแล้ว'; connStatus.className = 'status success'; }
  }).catch(function(err) {
    if (err.message === 'SESSION_EXPIRED') return;
    if (maintList) maintList.innerHTML = '<p class="empty">โหลดข้อมูลไม่สำเร็จ: ' + escapeHtml(err.message) + '</p>';
    if (connStatus) { connStatus.textContent = 'เชื่อมต่อไม่ได้: ' + err.message; connStatus.className = 'status error'; }
  });
}

function renderMaintenanceList() {
  var data = window._maintData || [];
  var userEmail = (localStorage.getItem('userEmail') || '').toLowerCase();
  var mine = data.filter(function(b) { return (field(b, 'requester_email') || '').toLowerCase() === userEmail; });
  if (!mine.length) { maintList.innerHTML = '<p class="empty">ยังไม่มีงานซ่อมบำรุงของคุณ</p>'; return; }
  var sorted = mine.slice().sort(function(a, b) { return String(b.reported_at || '').localeCompare(String(a.reported_at || '')); });
  var html = '';
  for (var i = 0; i < sorted.length; i++) {
    var b = sorted[i];
    var status = field(b, 'status') || 'รับแจ้งข้อมูล';
    var statusColor = status === 'เรียบร้อย' ? '#16a34a' : status === 'ไม่เรียบร้อย' ? '#dc2626' : status === 'กำลังซ่อม' ? '#3b82f6' : '#f59e0b';
    html += '<div class="booking-item"><div class="details">';
    html += '<strong>' + escapeHtml(field(b, 'location')) + '</strong>';
    html += '<div class="meta">📅 ' + escapeHtml(String(field(b, 'reported_at') || '')) + '</div>';
    html += '<div class="meta">👤 ' + escapeHtml(field(b, 'requester_name')) + ' &nbsp; ✉️ ' + escapeHtml(field(b, 'requester_email')) + '</div>';
    html += '<div class="meta">📞 ' + escapeHtml(field(b, 'phone') || 'ไม่ระบุ') + '</div>';
    html += '<div class="meta">🔧 งาน: ' + escapeHtml(field(b, 'work_type')) + ' — ' + escapeHtml(field(b, 'work_subtype')) + '</div>';
    html += '<div class="meta">📝 ' + escapeHtml(field(b, 'details')) + '</div>';
    html += '<div class="meta">สถานะ: <span style="color:' + statusColor + ';font-weight:600;">' + escapeHtml(status) + '</span></div>';
    if (field(b, 'note')) html += '<div class="meta">📌 หมายเหตุ: ' + escapeHtml(field(b, 'note')) + '</div>';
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

function submitMaintenance() {
  var payload = {
    requester_name: document.getElementById('requesterName').value.trim(),
    requester_email: document.getElementById('requesterEmail').value.trim(),
    phone: document.getElementById('phone').value.trim(),
    location: document.getElementById('location').value.trim(),
    work_type: document.getElementById('workType').value,
    work_subtype: document.getElementById('workSubType').value,
    status: 'รับแจ้งข้อมูล',
    details: document.getElementById('details').value.trim(),
    note: ''
  };
  var userEmail = (localStorage.getItem('userEmail') || '').toLowerCase();
  var beforeRows = window._maintData || [];
  var submitted = Object.assign({}, payload, { requester_email: userEmail });
  var expectedIdentity = identityOf_(submitted);
  var beforeCount = countIdentity_(beforeRows, expectedIdentity);
  if (formMsg) { formMsg.textContent = 'กำลังส่งข้อมูล...'; formMsg.className = 'status'; }
  supabaseRequest('create', { payload: payload }).then(function(created) {
    return confirmWrite_(function(rows) {
      return countIdentity_(rows, expectedIdentity) === beforeCount + 1;
    });
  }).then(function(rows) {
    window._maintData = rows;
    renderMaintenanceList();
    if (formMsg) { formMsg.textContent = '✅ แจ้งซ่อมสำเร็จ'; formMsg.className = 'status success'; }
    document.getElementById('maintenanceForm').reset();
    document.getElementById('requesterName').value = localStorage.getItem('userName') || '';
    document.getElementById('requesterEmail').value = localStorage.getItem('userEmail') || '';
    document.getElementById('status').value = 'รับแจ้งข้อมูล';
    updateSubType();
  }).catch(function(err) {
    if (formMsg) { formMsg.textContent = '❌ ' + (err.message || VERIFY_FAIL_MSG); formMsg.className = 'status error'; }
  });
}

function deleteMaintenance(id, expectedVersion) {
  var b = null;
  var data = window._maintData || [];
  for (var i = 0; i < data.length; i++) {
    if (data[i].id === id) { b = data[i]; break; }
  }
  if (!b) return alert('ข้อมูลเปลี่ยนแล้ว กรุณารีเฟรชแล้วลองใหม่');
  var label = field(b, 'requester_name') + ' — ' + field(b, 'location');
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

// init
var nameInput = document.getElementById('requesterName');
if (nameInput) nameInput.value = localStorage.getItem('userName') || '';
var emailInput = document.getElementById('requesterEmail');
if (emailInput) emailInput.value = localStorage.getItem('userEmail') || '';
var maintUserName = document.getElementById('maintUserName');
if (maintUserName) maintUserName.textContent = localStorage.getItem('userName') || '';
var maintUserEmail = document.getElementById('maintUserEmail');
if (maintUserEmail) maintUserEmail.textContent = localStorage.getItem('userEmail') || '';

loadMaintenance();