const API_URL = 'https://script.google.com/macros/s/AKfycbwljsA6kirQ2M1rlJi3SNp28-3gluU9nZySs_PLQMm17KwnnM7r86nEE4AH1i1qUI_FLw/exec';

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

function loadMaintenance() {
  if (maintList) maintList.innerHTML = '<p class="empty">กำลังโหลด...</p>';
  jsonp(API_URL, 15000, localStorage.getItem('googleCredential') || '').then(function(data) {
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
    var statusColor = status === 'เสร็จ' ? '#10b981' : status === 'กำลังซ่อม' ? '#3b82f6' : '#f59e0b';
    html += '<div class="booking-item"><div class="details">';
    html += '<strong>' + escapeHtml(field(b, 'สถานที่')) + '</strong>';
    html += '<div class="meta">📅 ' + escapeHtml(String(field(b, 'วันที่') || field(b, 'วันที่แจ้ง'))) + '</div>';
    html += '<div class="meta">👤 ' + escapeHtml(field(b, 'ชื่อผู้แจ้ง')) + ' &nbsp; ✉️ ' + escapeHtml(field(b, 'อีเมล')) + '</div>';
    html += '<div class="meta">📞 ' + escapeHtml(field(b, 'เบอร์โทร') || 'ไม่ระบุ') + '</div>';
    html += '<div class="meta">🔧 งาน: ' + escapeHtml(field(b, 'งาน')) + ' — ' + escapeHtml(field(b, 'ประเภท')) + '</div>';
    html += '<div class="meta">📝 ' + escapeHtml(field(b, 'รายละเอียด')) + '</div>';
    html += '<div class="meta">สถานะ: <span style="color:' + statusColor + ';font-weight:600;">' + escapeHtml(status) + '</span></div>';
    if (field(b, 'หมายเหตุ')) html += '<div class="meta">📌 หมายเหตุ: ' + escapeHtml(field(b, 'หมายเหตุ')) + '</div>';
    html += '<div class="booking-actions"><button type="button" class="btn btn-danger btn-sm" data-action="delete" data-row="' + Number(b.Row) + '">🗑️ ลบ</button></div>';
    html += '</div></div>';
  }
  maintList.innerHTML = html;
  var btns = maintList.querySelectorAll('button[data-action="delete"]');
  for (var j = 0; j < btns.length; j++) {
    (function(row) {
      btns[j].addEventListener('click', function() { deleteMaintenance(row); });
    })(Number(btns[j].dataset.row));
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
  if (formMsg) { formMsg.textContent = 'กำลังส่งข้อมูล...'; formMsg.className = 'status'; }
  var body = JSON.stringify(payload);
  fetch(API_URL, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: body }).then(function() {
    if (formMsg) { formMsg.textContent = '✅ แจ้งซ่อมสำเร็จ'; formMsg.className = 'status success'; }
    document.getElementById('maintenanceForm').reset();
    document.getElementById('requesterName').value = localStorage.getItem('userName') || '';
    document.getElementById('requesterEmail').value = localStorage.getItem('userEmail') || '';
    document.getElementById('status').value = 'รับแจ้งข้อมูล';
    setTimeout(loadMaintenance, 2000);
  }).catch(function(err) {
    if (formMsg) { formMsg.textContent = '❌ ส่งไม่สำเร็จ: ' + err.message; formMsg.className = 'status error'; }
  });
}

function deleteMaintenance(row) {
  var b = null;
  var data = window._maintData || [];
  for (var i = 0; i < data.length; i++) {
    if (Number(data[i].Row) === row) { b = data[i]; break; }
  }
  if (!b) return alert('ไม่พบรายการนี้');
  var label = field(b, 'ชื่อผู้แจ้ง') + ' — ' + field(b, 'สถานที่');
  if (!window.confirm('ต้องการลบรายการนี้หรือไม่?\n' + label)) return;
  var body = JSON.stringify({ action: 'delete', row: row });
  fetch(API_URL, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: body }).then(function() {
    setTimeout(loadMaintenance, 2000);
  }).catch(function(err) {
    alert('ลบไม่สำเร็จ: ' + err.message);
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