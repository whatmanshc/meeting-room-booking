const API_URL = 'https://script.google.com/macros/s/AKfycbyexk1rRl6tV6k44rrtD8Ikwf2t1G8qW4u8D3kqoBAC5UzpBtnMCTBiulvuCjMaBGD3/exec';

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

function jsonp(url, timeoutMs, idToken) {
  if (!timeoutMs) timeoutMs = 15000;
  if (!idToken) idToken = '';
  return new Promise(function(resolve, reject) {
    var callback = '__adminMaintJsonp_' + Date.now() + '_' + Math.random().toString(36).slice(2);
    var script = document.createElement('script');
    var timer = setTimeout(function() { finish(new Error('หมดเวลารอข้อมูล')); }, timeoutMs);
    function finish(err, data) {
      clearTimeout(timer);
      delete window[callback];
      script.remove();
      if (err) reject(err); else resolve(data);
    }
    window[callback] = function(data) { finish(null, data); };
    script.onerror = function() { finish(new Error('โหลดข้อมูลไม่สำเร็จ')); };
    script.src = url + '?action=list&callback=' + callback + '&id_token=' + encodeURIComponent(idToken) + '&_=' + Date.now();
    document.head.appendChild(script);
  });
}

var WRITE_VERIFY_RETRIES = 4;
var VERIFY_FAIL_MSG = 'ยังยืนยันผลไม่ได้/ข้อมูลอาจเปลี่ยน กรุณารีเฟรช';

function wait_(ms) { return new Promise(function(resolve) { setTimeout(resolve, ms); }); }

function norm_(v) { return String(v == null ? '' : v).trim().toLowerCase(); }

function identityOf_(b) {
  return [
    norm_(field(b, 'วันที่') || field(b, 'วันที่แจ้ง')),
    norm_(field(b, 'อีเมล')),
    norm_(field(b, 'ชื่อผู้แจ้ง') || field(b, 'ผู้แจ้ง')),
    norm_(field(b, 'สถานที่') || field(b, 'สถานที่/ห้อง')),
    norm_(field(b, 'งาน')),
    norm_(field(b, 'ประเภท')),
    norm_(field(b, 'รายละเอียด') || field(b, 'รายละเอียดปัญหา') || field(b, 'หมายเหตุ')),
    norm_(field(b, 'เบอร์โทร') || field(b, 'เบอร์โทรศัพท์'))
  ].join('\u0001');
}

function countIdentity_(rows, identity, statusKey) {
  return rows.filter(function(r) {
    if (identityOf_(r) !== identity) return false;
    return statusKey === undefined || norm_(field(r, 'สถานะ') || 'รับแจ้งข้อมูล') === statusKey;
  }).length;
}

function fetchMaintRows_() {
  return apiToken().then(function(token) { return jsonp(API_URL, 15000, token); }).then(function(data) {
    if (!data || !data.success) throw new Error((data && data.error) || 'Apps Script ตอบกลับไม่สำเร็จ');
    return Array.isArray(data.data) ? data.data : [];
  });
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
  apiToken().then(function(token) { return jsonp(API_URL, 15000, token); }).then(function(data) {
    if (!data || !data.success) throw new Error((data && data.error) || 'Apps Script ตอบกลับไม่สำเร็จ');
    window._maintData = Array.isArray(data.data) ? data.data : [];
    renderMaintenanceList();
    var el = document.getElementById('connStatus');
    if (el) { el.textContent = 'เชื่อมต่อข้อมูลแล้ว'; el.className = 'status success'; }
  }).catch(function(err) {
    if (maintList) maintList.innerHTML = '<p class="empty">โหลดข้อมูลไม่สำเร็จ: ' + escapeHtml(err.message) + '</p>';
    var el = document.getElementById('connStatus');
    if (el) { el.textContent = 'เชื่อมต่อไม่ได้: ' + err.message; el.className = 'status error'; }
  });
}

function renderMaintenanceList() {
  var data = window._maintData || [];
  var list = data;
  if (activeFilter === 'done') {
    list = list.filter(function(b) { return norm_(field(b, 'สถานะ') || 'รับแจ้งข้อมูล') === 'เรียบร้อย'; });
  } else if (activeFilter === 'pending') {
    list = list.filter(function(b) { return norm_(field(b, 'สถานะ') || 'รับแจ้งข้อมูล') !== 'เรียบร้อย'; });
  }
  if (!list.length) {
    var emptyText = activeFilter === 'done' ? 'ยังไม่มีงานที่สำเร็จ' : activeFilter === 'pending' ? 'ยังไม่มีงานที่ไม่สำเร็จ' : 'ยังไม่มีรายการ';
    maintList.innerHTML = '<p class="empty">' + emptyText + '</p>';
    return;
  }
  var sorted = list.slice().sort(function(a, b) { return String(b['วันที่แจ้ง'] || b['วันที่'] || '').localeCompare(String(a['วันที่แจ้ง'] || a['วันที่'] || '')); });
  var html = '';
  for (var i = 0; i < sorted.length; i++) {
    var b = sorted[i];
    var status = field(b, 'สถานะ') || 'รอดำเนินการ';
    var statusColor = status === 'เสร็จ' ? '#10b981' : status === 'กำลังซ่อม' ? '#3b82f6' : '#f59e0b';
    var name = field(b, 'ผู้แจ้ง') || field(b, 'ชื่อผู้แจ้ง');
    var email = field(b, 'อีเมล');
    var phone = field(b, 'เบอร์โทร');
    var location = field(b, 'สถานที่');
    var details = field(b, 'รายละเอียด') || field(b, 'รายละเอียดปัญหา');
    var date = field(b, 'วันที่') || field(b, 'วันที่แจ้ง');
    html += '<div class="booking-item"><div class="details">';
    html += '<strong>' + escapeHtml(location || '-') + '</strong>';
    html += '<div class="meta">📅 ' + escapeHtml(String(date)) + '</div>';
    html += '<div class="meta">👤 ' + escapeHtml(name) + ' &nbsp; ✉️ ' + escapeHtml(email) + '</div>';
    html += '<div class="meta">📞 ' + escapeHtml(phone || 'ไม่ระบุ') + '</div>';
    html += '<div class="meta">📝 ' + escapeHtml(details) + '</div>';
    html += '<div class="meta">สถานะ: <select class="status-select" data-row="' + Number(b.Row) + '" data-version="' + escapeHtml(field(b, 'Version')) + '" style="padding:4px 8px;border-radius:6px;border:1px solid #ccc;">';
    var statusOptions = ['รับแจ้งข้อมูล', 'เรียบร้อย', 'ไม่เรียบร้อย', 'รอเคลม', 'รอเบิก', 'อื่น'];
    for (var si = 0; si < statusOptions.length; si++) {
      var sel = (statusOptions[si] === status) ? ' selected' : '';
      html += '<option value="' + statusOptions[si] + '"' + sel + '>' + statusOptions[si] + '</option>';
    }
    html += '</select></div>';
    html += '<div class="booking-actions"><button type="button" class="btn btn-danger btn-sm" data-action="delete" data-row="' + Number(b.Row) + '" data-version="' + escapeHtml(field(b, 'Version')) + '">🗑️ ลบ</button></div>';
    html += '</div></div>';
  }
  maintList.innerHTML = html;
  var btns = maintList.querySelectorAll('button[data-action="delete"]');
  for (var j = 0; j < btns.length; j++) {
    (function(row, version) {
      btns[j].addEventListener('click', function() { deleteMaintenance(row, version); });
    })(Number(btns[j].dataset.row), btns[j].dataset.version || '');
  }
  // Attach change listeners to status selects
  var selects = maintList.querySelectorAll('.status-select');
  for (var k = 0; k < selects.length; k++) {
    (function(sel) {
      sel.addEventListener('change', function() {
        updateStatus(Number(sel.dataset.row), sel.value, sel.dataset.version || '');
      });
    })(selects[k]);
  }
}

function updateStatus(row, newStatus, expectedVersion) {
  var b = null;
  var data = window._maintData || [];
  for (var i = 0; i < data.length; i++) {
    if (Number(data[i].Row) === row) { b = data[i]; break; }
  }
  if (!b) return alert('ข้อมูลเปลี่ยนแล้ว กรุณารีเฟรชแล้วลองใหม่');
  var oldVersion = field(b, 'Version') || expectedVersion;
  var oldIdentity = identityOf_(b);
  var oldStatusKey = norm_(field(b, 'สถานะ') || 'รับแจ้งข้อมูล');
  var newStatusKey = norm_(newStatus);
  var beforeRows = window._maintData || [];
  var beforeOldCount = countIdentity_(beforeRows, oldIdentity, oldStatusKey);
  var beforeNewCount = countIdentity_(beforeRows, oldIdentity, newStatusKey);
  apiToken().then(function(token) {
    return fetch(API_URL, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'update', row: row, updates: { 'สถานะ': newStatus }, expectedVersion: expectedVersion || '', idToken: token }) });
  }).then(function() {
    return confirmWrite_(function(rows) {
      if (rows.some(function(r) { return identityOf_(r) === oldIdentity && field(r, 'Version') === oldVersion; })) return false;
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

function deleteMaintenance(row, expectedVersion) {
  var b = null;
  var data = window._maintData || [];
  for (var i = 0; i < data.length; i++) {
    if (Number(data[i].Row) === row) { b = data[i]; break; }
  }
  if (!b) return alert('ข้อมูลเปลี่ยนแล้ว กรุณารีเฟรชแล้วลองใหม่');
  var label = (field(b, 'ผู้แจ้ง') || field(b, 'ชื่อผู้แจ้ง')) + ' — ' + field(b, 'สถานที่');
  if (!window.confirm('ต้องการลบรายการนี้หรือไม่?\n' + label)) return;
  var goneVersion = field(b, 'Version') || expectedVersion;
  var goneIdentity = identityOf_(b);
  var beforeCount = countIdentity_(window._maintData || [], goneIdentity);
  apiToken().then(function(token) {
    return fetch(API_URL, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'delete', row: row, expectedVersion: expectedVersion || '', idToken: token }) });
  }).then(function() {
    return confirmWrite_(function(rows) {
      if (rows.some(function(r) { return field(r, 'Version') === goneVersion; })) return false;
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