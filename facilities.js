const API_URL = 'https://script.google.com/macros/s/AKfycbyexk1rRl6tV6k44rrtD8Ikwf2t1G8qW4u8D3kqoBAC5UzpBtnMCTBiulvuCjMaBGD3/exec';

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
  if (!timeoutMs) timeoutMs = 15000;
  if (!idToken) idToken = '';
  return new Promise(function(resolve, reject) {
    var callback = '__maintJsonp_' + Date.now() + '_' + Math.random().toString(36).slice(2);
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

function countIdentity_(rows, identity) {
  return rows.filter(function(r) { return identityOf_(r) === identity; }).length;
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
    if (connStatus) { connStatus.textContent = 'เชื่อมต่อข้อมูลแล้ว'; connStatus.className = 'status success'; }
  }).catch(function(err) {
    if (maintList) maintList.innerHTML = '<p class="empty">โหลดข้อมูลไม่สำเร็จ: ' + escapeHtml(err.message) + '</p>';
    if (connStatus) { connStatus.textContent = 'เชื่อมต่อไม่ได้: ' + err.message; connStatus.className = 'status error'; }
  });
}

function renderMaintenanceList() {
  var data = window._maintData || [];
  var userEmail = (localStorage.getItem('userEmail') || '').toLowerCase();
  var mine = data.filter(function(b) { return (field(b, 'อีเมล') || '').toLowerCase() === userEmail; });
  if (!mine.length) { maintList.innerHTML = '<p class="empty">ยังไม่มีงานซ่อมบำรุงของคุณ</p>'; return; }
  var sorted = mine.slice().sort(function(a, b) { return String(b['วันที่'] || b['วันที่แจ้ง'] || '').localeCompare(String(a['วันที่'] || a['วันที่แจ้ง'] || '')); });
  var html = '';
  for (var i = 0; i < sorted.length; i++) {
    var b = sorted[i];
    var status = field(b, 'สถานะ') || 'รับแจ้งข้อมูล';
    var statusColor = status === 'เรียบร้อย' ? '#16a34a' : status === 'เสร็จ' ? '#10b981' : status === 'กำลังซ่อม' ? '#3b82f6' : '#f59e0b';
    html += '<div class="booking-item"><div class="details">';
    html += '<strong>' + escapeHtml(field(b, 'สถานที่')) + '</strong>';
    html += '<div class="meta">📅 ' + escapeHtml(String(field(b, 'วันที่') || field(b, 'วันที่แจ้ง'))) + '</div>';
    html += '<div class="meta">👤 ' + escapeHtml(field(b, 'ชื่อผู้แจ้ง')) + ' &nbsp; ✉️ ' + escapeHtml(field(b, 'อีเมล')) + '</div>';
    html += '<div class="meta">📞 ' + escapeHtml(field(b, 'เบอร์โทร') || 'ไม่ระบุ') + '</div>';
    html += '<div class="meta">🔧 งาน: ' + escapeHtml(field(b, 'งาน')) + ' — ' + escapeHtml(field(b, 'ประเภท')) + '</div>';
    html += '<div class="meta">📝 ' + escapeHtml(field(b, 'รายละเอียด')) + '</div>';
    html += '<div class="meta">สถานะ: <span style="color:' + statusColor + ';font-weight:600;">' + escapeHtml(status) + '</span></div>';
    if (field(b, 'หมายเหตุ')) html += '<div class="meta">📌 หมายเหตุ: ' + escapeHtml(field(b, 'หมายเหตุ')) + '</div>';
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
}

function submitMaintenance() {
  var now = new Date();
  var payload = {
    action: 'add',
    'ชื่อผู้แจ้ง': document.getElementById('requesterName').value.trim(),
    'อีเมล': document.getElementById('requesterEmail').value.trim(),
    'เบอร์โทร': document.getElementById('phone').value.trim(),
    'สถานที่': document.getElementById('location').value.trim(),
    'งาน': document.getElementById('workType').value,
    'ประเภท': document.getElementById('workSubType').value,
    'สถานะ': 'รับแจ้งข้อมูล',
    'วันที่': now.toLocaleDateString('th-TH') + ' ' + now.toLocaleTimeString('th-TH'),
    'รายละเอียด': document.getElementById('details').value.trim(),
    'หมายเหตุ': ''
  };
  var userEmail = (localStorage.getItem('userEmail') || '').toLowerCase();
  var beforeRows = window._maintData || [];
  var submitted = Object.assign({}, payload, { 'อีเมล': userEmail });
  var expectedIdentity = identityOf_(submitted);
  var beforeCount = countIdentity_(beforeRows, expectedIdentity);
  if (formMsg) { formMsg.textContent = 'กำลังส่งข้อมูล...'; formMsg.className = 'status'; }
  apiToken().then(function(token) {
    payload.idToken = token;
    return fetch(API_URL, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) });
  }).then(function() {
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
  }).catch(function(err) {
    if (formMsg) { formMsg.textContent = '❌ ' + (err.message || VERIFY_FAIL_MSG); formMsg.className = 'status error'; }
  });
}

function deleteMaintenance(row, expectedVersion) {
  var b = null;
  var data = window._maintData || [];
  for (var i = 0; i < data.length; i++) {
    if (Number(data[i].Row) === row) { b = data[i]; break; }
  }
  if (!b) return alert('ข้อมูลเปลี่ยนแล้ว กรุณารีเฟรชแล้วลองใหม่');
  var label = field(b, 'ชื่อผู้แจ้ง') + ' — ' + field(b, 'สถานที่');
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