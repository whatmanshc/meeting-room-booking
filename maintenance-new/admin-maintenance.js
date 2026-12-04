const API_URL = 'https://YOUR_PROJECT.supabase.co/functions/v1/maintenance-api';

function apiToken() {
  return window.getApiToken ? Promise.resolve(window.getApiToken()) : Promise.resolve(localStorage.getItem('googleCredential') || '');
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
    if (window.__lineLeaving) return;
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
  if (!data?.ok) throw new Error(data?.error?.message || 'Failed to load');
  return Array.isArray(data.data) ? data.data : [];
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

function countIdentity_(rows, identity, statusKey) {
  return rows.filter(function(r) {
    if (identityOf_(r) !== identity) return false;
    return statusKey === undefined || norm_(field(r, 'status') || 'à¸£à¸±à¸šà¹à¸ˆà¹‰à¸‡à¸‚à¹‰à¸­à¸¡à¸¹à¸¥') === statusKey;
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
  if (maintList) maintList.innerHTML = '<p class="empty">à¸à¸³à¸¥à¸±à¸‡à¹‚à¸«à¸¥à¸”...</p>';
  fetchMaintRows_().then(function(data) {
    if (!data || !data.success) throw new Error((data && data.error) || 'Apps Script à¸•à¸­à¸šà¸à¸¥à¸±à¸šà¹„à¸¡à¹ˆà¸ªà¸³à¹€à¸£à¹‡à¸ˆ');
    window._maintData = Array.isArray(data.data) ? data.data : [];
    renderMaintenanceList();
    var el = document.getElementById('connStatus');
    if (el) { el.textContent = 'à¹€à¸Šà¸·à¹ˆà¸­à¸¡à¸•à¹ˆà¸­à¸‚à¹‰à¸­à¸¡à¸¹à¸¥à¹à¸¥à¹‰à¸§'; el.className = 'status success'; }
  }).catch(function(err) {
    if (maintList) maintList.innerHTML = '<p class="empty">à¹‚à¸«à¸¥à¸”à¸‚à¹‰à¸­à¸¡à¸¹à¸¥à¹„à¸¡à¹ˆà¸ªà¸³à¹€à¸£à¹‡à¸ˆ: ' + escapeHtml(err.message) + '</p>';
    var el = document.getElementById('connStatus');
    if (el) { el.textContent = 'à¹€à¸Šà¸·à¹ˆà¸­à¸¡à¸•à¹ˆà¸­à¹„à¸¡à¹ˆà¹„à¸”à¹‰: ' + err.message; el.className = 'status error'; }
  });
}

function renderMaintenanceList() {
  var data = window._maintData || [];
  var list = data;
  if (activeFilter === 'done') {
    list = list.filter(function(b) { return norm_(field(b, 'status') || 'à¸£à¸±à¸šà¹à¸ˆà¹‰à¸‡à¸‚à¹‰à¸­à¸¡à¸¹à¸¥') === 'à¹€à¸£à¸µà¸¢à¸šà¸£à¹‰à¸­à¸¢'; });
  } else if (activeFilter === 'pending') {
    list = list.filter(function(b) { return norm_(field(b, 'status') || 'à¸£à¸±à¸šà¹à¸ˆà¹‰à¸‡à¸‚à¹‰à¸­à¸¡à¸¹à¸¥') !== 'à¹€à¸£à¸µà¸¢à¸šà¸£à¹‰à¸­à¸¢'; });
  }
  if (!list.length) {
    var emptyText = activeFilter === 'done' ? 'à¸¢à¸±à¸‡à¹„à¸¡à¹ˆà¸¡à¸µà¸‡à¸²à¸™à¸—à¸µà¹ˆà¸ªà¸³à¹€à¸£à¹‡à¸ˆ' : activeFilter === 'pending' ? 'à¸¢à¸±à¸‡à¹„à¸¡à¹ˆà¸¡à¸µà¸‡à¸²à¸™à¸—à¸µà¹ˆà¹„à¸¡à¹ˆà¸ªà¸³à¹€à¸£à¹‡à¸ˆ' : 'à¸¢à¸±à¸‡à¹„à¸¡à¹ˆà¸¡à¸µà¸£à¸²à¸¢à¸à¸²à¸£';
    maintList.innerHTML = '<p class="empty">' + emptyText + '</p>';
    return;
  }
  var sorted = list.slice().sort(function(a, b) { return String(b.reported_at || '').localeCompare(String(a.reported_at || '')); });
  var html = '';
  for (var i = 0; i < sorted.length; i++) {
    var b = sorted[i];
    var status = field(b, 'status') || 'à¸£à¸±à¸šà¹à¸ˆà¹‰à¸‡à¸‚à¹‰à¸­à¸¡à¸¹à¸¥';
    var statusColor = status === 'à¹€à¸£à¸µà¸¢à¸šà¸£à¹‰à¸­à¸¢' ? '#16a34a' : status === 'à¹„à¸¡à¹ˆà¹€à¸£à¸µà¸¢à¸šà¸£à¹‰à¸­à¸¢' ? '#dc2626' : status === 'à¸à¸³à¸¥à¸±à¸‡à¸‹à¹ˆà¸­à¸¡' ? '#3b82f6' : '#f59e0b';
    var name = field(b, 'requester_name');
    var email = field(b, 'requester_email');
    var phone = field(b, 'phone');
    var location = field(b, 'location');
    var details = field(b, 'details');
    var date = field(b, 'reported_at');
    html += '<div class="booking-item"><div class="details">';
    html += '<strong>' + escapeHtml(location || '-') + '</strong>';
    html += '<div class="meta">ðŸ“… ' + escapeHtml(String(date)) + '</div>';
    html += '<div class="meta">ðŸ‘¤ ' + escapeHtml(name) + ' &nbsp; âœ‰ï¸ ' + escapeHtml(email) + '</div>';
    html += '<div class="meta">ðŸ“ž ' + escapeHtml(phone || 'à¹„à¸¡à¹ˆà¸£à¸°à¸šà¸¸') + '</div>';
    html += '<div class="meta">ðŸ“ ' + escapeHtml(details) + '</div>';
    html += '<div class="meta">à¸ªà¸–à¸²à¸™à¸°: <select class="status-select" data-id="' + escapeHtml(b.id) + '" data-version="' + escapeHtml(field(b, 'version')) + '" style="padding:4px 8px;border-radius:6px;border:1px solid #ccc;">';
    var statusOptions = ['à¸£à¸±à¸šà¹à¸ˆà¹‰à¸‡à¸‚à¹‰à¸­à¸¡à¸¹à¸¥', 'à¹€à¸£à¸µà¸¢à¸šà¸£à¹‰à¸­à¸¢', 'à¹„à¸¡à¹ˆà¹€à¸£à¸µà¸¢à¸šà¸£à¹‰à¸­à¸¢', 'à¸£à¸­à¹€à¸„à¸¥à¸¡', 'à¸£à¸­à¹€à¸šà¸´à¸', 'à¸­à¸·à¹ˆà¸™'];
    for (var si = 0; si < statusOptions.length; si++) {
      var sel = (statusOptions[si] === status) ? ' selected' : '';
      html += '<option value="' + statusOptions[si] + '"' + sel + '>' + statusOptions[si] + '</option>';
    }
    html += '</select></div>';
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
  if (!b) return alert('à¸‚à¹‰à¸­à¸¡à¸¹à¸¥à¹€à¸›à¸¥à¸µà¹ˆà¸¢à¸™à¹à¸¥à¹‰à¸§ à¸à¸£à¸¸à¸“à¸²à¸£à¸µà¹€à¸Ÿà¸£à¸Šà¹à¸¥à¹‰à¸§à¸¥à¸­à¸‡à¹ƒà¸«à¸¡à¹ˆ');
  var oldVersion = field(b, 'version') || expectedVersion;
  var oldIdentity = identityOf_(b);
  var oldStatusKey = norm_(field(b, 'status') || 'à¸£à¸±à¸šà¹à¸ˆà¹‰à¸‡à¸‚à¹‰à¸­à¸¡à¸¹à¸¥');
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
    if (msg) { msg.textContent = 'âœ… à¹€à¸›à¸¥à¸µà¹ˆà¸¢à¸™à¸ªà¸–à¸²à¸™à¸°à¹€à¸›à¹‡à¸™ "' + newStatus + '" à¹à¸¥à¹‰à¸§'; msg.className = 'status success'; }
  }).catch(function(err) {
    var msg = document.getElementById('connStatus');
    if (msg) { msg.textContent = 'âŒ ' + (err.message || VERIFY_FAIL_MSG); msg.className = 'status error'; }
  });
}

function deleteMaintenance(id, expectedVersion) {
  var b = null;
  var data = window._maintData || [];
  for (var i = 0; i < data.length; i++) {
    if (data[i].id === id) { b = data[i]; break; }
  }
  if (!b) return alert('à¸‚à¹‰à¸­à¸¡à¸¹à¸¥à¹€à¸›à¸¥à¸µà¹ˆà¸¢à¸™à¹à¸¥à¹‰à¸§ à¸à¸£à¸¸à¸“à¸²à¸£à¸µà¹€à¸Ÿà¸£à¸Šà¹à¸¥à¹‰à¸§à¸¥à¸­à¸‡à¹ƒà¸«à¸¡à¹ˆ');
  var label = (field(b, 'requester_name') || '-') + ' â€” ' + (field(b, 'location') || '-');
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

loadMaintenance();