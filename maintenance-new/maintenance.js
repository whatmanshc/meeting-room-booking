const API_URL = 'https://YOUR_PROJECT.supabase.co/functions/v1/maintenance-api';

function apiToken() {
  return window.getApiToken ? Promise.resolve(window.getApiToken()) : Promise.resolve(localStorage.getItem('googleCredential') || '');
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
    if (window.__lineLeaving) return;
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
var VERIFY_FAIL_MSG = 'à¸¢à¸±à¸‡à¸¢à¸·à¸™à¸¢à¸±à¸™à¸œà¸¥à¹„à¸¡à¹ˆà¹„à¸”à¹‰/à¸‚à¹‰à¸­à¸¡à¸¹à¸¥à¸­à¸²à¸ˆà¹€à¸›à¸¥à¸µà¹ˆà¸¢à¸™ à¸à¸£à¸¸à¸“à¸²à¸£à¸µà¹€à¸Ÿà¸£à¸Š';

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
  if (maintList) maintList.innerHTML = '<p class="empty">à¸à¸³à¸¥à¸±à¸‡à¹‚à¸«à¸¥à¸”...</p>';
  fetchMaintRows_().then(function(data) {
    window._maintData = Array.isArray(data) ? data : [];
    renderMaintenanceList();
    if (connStatus) { connStatus.textContent = 'à¹€à¸Šà¸·à¹ˆà¸­à¸¡à¸•à¹ˆà¸­à¸‚à¹‰à¸­à¸¡à¸¹à¸¥à¹à¸¥à¹‰à¸§'; connStatus.className = 'status success'; }
  }).catch(function(err) {
    if (maintList) maintList.innerHTML = '<p class="empty">à¹‚à¸«à¸¥à¸”à¸‚à¹‰à¸­à¸¡à¸¹à¸¥à¹„à¸¡à¹ˆà¸ªà¸³à¹€à¸£à¹‡à¸ˆ: ' + escapeHtml(err.message) + '</p>';
    if (connStatus) { connStatus.textContent = 'à¹€à¸Šà¸·à¹ˆà¸­à¸¡à¸•à¹ˆà¸­à¹„à¸¡à¹ˆà¹„à¸”à¹‰: ' + err.message; connStatus.className = 'status error'; }
  });
}

function renderMaintenanceList() {
  var data = window._maintData || [];
  var userEmail = (localStorage.getItem('userEmail') || '').toLowerCase();
  var mine = data.filter(function(b) { return (field(b, 'requester_email') || '').toLowerCase() === userEmail; });
  if (!mine.length) { maintList.innerHTML = '<p class="empty">à¸¢à¸±à¸‡à¹„à¸¡à¹ˆà¸¡à¸µà¸‡à¸²à¸™à¸‹à¹ˆà¸­à¸¡à¸šà¸³à¸£à¸¸à¸‡à¸‚à¸­à¸‡à¸„à¸¸à¸“</p>'; return; }
  var sorted = mine.slice().sort(function(a, b) { return String(b.reported_at || '').localeCompare(String(a.reported_at || '')); });
  var html = '';
  for (var i = 0; i < sorted.length; i++) {
    var b = sorted[i];
    var status = field(b, 'status') || 'à¸£à¸±à¸šà¹à¸ˆà¹‰à¸‡à¸‚à¹‰à¸­à¸¡à¸¹à¸¥';
    var statusColor = status === 'à¹€à¸£à¸µà¸¢à¸šà¸£à¹‰à¸­à¸¢' ? '#16a34a' : status === 'à¹„à¸¡à¹ˆà¹€à¸£à¸µà¸¢à¸šà¸£à¹‰à¸­à¸¢' ? '#dc2626' : status === 'à¸à¸³à¸¥à¸±à¸‡à¸‹à¹ˆà¸­à¸¡' ? '#3b82f6' : '#f59e0b';
    html += '<div class="booking-item"><div class="details">';
    html += '<strong>' + escapeHtml(field(b, 'location')) + '</strong>';
    html += '<div class="meta">ðŸ“… ' + escapeHtml(String(field(b, 'reported_at') || '')) + '</div>';
    html += '<div class="meta">ðŸ‘¤ ' + escapeHtml(field(b, 'requester_name')) + ' &nbsp; âœ‰ï¸ ' + escapeHtml(field(b, 'requester_email')) + '</div>';
    html += '<div class="meta">ðŸ“ž ' + escapeHtml(field(b, 'phone') || 'à¹„à¸¡à¹ˆà¸£à¸°à¸šà¸¸') + '</div>';
    html += '<div class="meta">ðŸ”§ à¸‡à¸²à¸™: ' + escapeHtml(field(b, 'work_type')) + ' â€” ' + escapeHtml(field(b, 'work_subtype')) + '</div>';
    html += '<div class="meta">ðŸ“ ' + escapeHtml(field(b, 'details')) + '</div>';
    html += '<div class="meta">à¸ªà¸–à¸²à¸™à¸°: <span style="color:' + statusColor + ';font-weight:600;">' + escapeHtml(status) + '</span></div>';
    if (field(b, 'note')) html += '<div class="meta">ðŸ“Œ à¸«à¸¡à¸²à¸¢à¹€à¸«à¸•à¸¸: ' + escapeHtml(field(b, 'note')) + '</div>';
    html += '<div class="booking-actions"><button type="button" class="btn btn-danger btn-sm" data-action="delete" data-id="' + escapeHtml(b.id) + '" data-version="' + escapeHtml(field(b, 'version')) + '">ðŸ—‘ï¸ à¸¥à¸š</button></div>';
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
    status: 'à¸£à¸±à¸šà¹à¸ˆà¹‰à¸‡à¸‚à¹‰à¸­à¸¡à¸¹à¸¥',
    details: document.getElementById('details').value.trim(),
    note: ''
  };
  var userEmail = (localStorage.getItem('userEmail') || '').toLowerCase();
  var beforeRows = window._maintData || [];
  var submitted = Object.assign({}, payload, { requester_email: userEmail });
  var expectedIdentity = identityOf_(submitted);
  var beforeCount = countIdentity_(beforeRows, expectedIdentity);
  if (formMsg) { formMsg.textContent = 'à¸à¸³à¸¥à¸±à¸‡à¸ªà¹ˆà¸‡à¸‚à¹‰à¸­à¸¡à¸¹à¸¥...'; formMsg.className = 'status'; }
  supabaseRequest('create', { payload: payload }).then(function(created) {
    return confirmWrite_(function(rows) {
      return countIdentity_(rows, expectedIdentity) === beforeCount + 1;
    });
  }).then(function(rows) {
    window._maintData = rows;
    renderMaintenanceList();
    if (formMsg) { formMsg.textContent = 'âœ… à¹à¸ˆà¹‰à¸‡à¸‹à¹ˆà¸­à¸¡à¸ªà¸³à¹€à¸£à¹‡à¸ˆ'; formMsg.className = 'status success'; }
    document.getElementById('maintenanceForm').reset();
    document.getElementById('requesterName').value = localStorage.getItem('userName') || '';
    document.getElementById('requesterEmail').value = localStorage.getItem('userEmail') || '';
    document.getElementById('status').value = 'à¸£à¸±à¸šà¹à¸ˆà¹‰à¸‡à¸‚à¹‰à¸­à¸¡à¸¹à¸¥';
    updateSubType();
  }).catch(function(err) {
    if (formMsg) { formMsg.textContent = 'âŒ ' + (err.message || VERIFY_FAIL_MSG); formMsg.className = 'status error'; }
  });
}

function deleteMaintenance(id, expectedVersion) {
  var b = null;
  var data = window._maintData || [];
  for (var i = 0; i < data.length; i++) {
    if (data[i].id === id) { b = data[i]; break; }
  }
  if (!b) return alert('à¸‚à¹‰à¸­à¸¡à¸¹à¸¥à¹€à¸›à¸¥à¸µà¹ˆà¸¢à¸™à¹à¸¥à¹‰à¸§ à¸à¸£à¸¸à¸“à¸²à¸£à¸µà¹€à¸Ÿà¸£à¸Šà¹à¸¥à¹‰à¸§à¸¥à¸­à¸‡à¹ƒà¸«à¸¡à¹ˆ');
  var label = field(b, 'requester_name') + ' â€” ' + field(b, 'location');
  if (!window.confirm('à¸•à¹‰à¸­à¸‡à¸à¸²à¸£à¸¥à¸šà¸£à¸²à¸¢à¸à¸²à¸£à¸™à¸µà¹‰à¸«à¸£à¸·à¸­à¹„à¸¡à¹ˆ?\n' + label)) return;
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