const API_URL = 'https://script.google.com/macros/s/AKfycbwljsA6kirQ2M1rlJi3SNp28-3gluU9nZySs_PLQMm17KwnnM7r86nEE4AH1i1qUI_FLw/exec';

var maintList = document.getElementById('maintList');
var refreshBtn = document.getElementById('refreshBtn');
var adminDate = document.getElementById('adminDate');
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
if (adminDate) adminDate.addEventListener('change', function() { renderMaintenanceList(); });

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

function loadMaintenance() {
  if (maintList) maintList.innerHTML = '<p class="empty">กำลังโหลด...</p>';
  jsonp(API_URL, 15000, localStorage.getItem('googleCredential') || '').then(function(data) {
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
  var dateFilter = adminDate ? adminDate.value : '';
  var list = data;
  if (dateFilter) list = list.filter(function(b) { return String(field(b, 'วันที่') || field(b, 'วันที่แจ้ง')) === dateFilter; });
  if (!list.length) { maintList.innerHTML = '<p class="empty">ยังไม่มีรายการ</p>'; return; }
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
    html += '<div class="meta">สถานะ: <select class="status-select" data-row="' + Number(b.Row) + '" style="padding:4px 8px;border-radius:6px;border:1px solid #ccc;">';
    var statusOptions = ['รับแจ้งข้อมูล', 'เรียบร้อย', 'ไม่เรียบร้อย', 'รอเคลม', 'รอเบิก', 'อื่น'];
    for (var si = 0; si < statusOptions.length; si++) {
      var sel = (statusOptions[si] === status) ? ' selected' : '';
      html += '<option value="' + statusOptions[si] + '"' + sel + '>' + statusOptions[si] + '</option>';
    }
    html += '</select></div>';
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
  // Attach change listeners to status selects
  var selects = maintList.querySelectorAll('.status-select');
  for (var k = 0; k < selects.length; k++) {
    (function(sel) {
      sel.addEventListener('change', function() {
        updateStatus(Number(sel.dataset.row), sel.value);
      });
    })(selects[k]);
  }
}

function updateStatus(row, newStatus) {
  var b = null;
  var data = window._maintData || [];
  for (var i = 0; i < data.length; i++) {
    if (Number(data[i].Row) === row) { b = data[i]; break; }
  }
  if (!b) return;
  var body = JSON.stringify({ action: 'update', row: row, updates: { 'สถานะ': newStatus } });
  fetch(API_URL, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: body }).then(function() {
    // Update local data
    b['สถานะ'] = newStatus;
    var label = (field(b, 'ผู้แจ้ง') || field(b, 'ชื่อผู้แจ้ง')) + ' — สถานะเปลี่ยนเป็น ' + newStatus;
    // Show feedback
    var msg = document.getElementById('connStatus');
    if (msg) { msg.textContent = '✅ เปลี่ยนสถานะเป็น "' + newStatus + '" แล้ว'; msg.className = 'status success'; }
  }).catch(function(err) {
    var msg = document.getElementById('connStatus');
    if (msg) { msg.textContent = '❌ เปลี่ยนสถานะไม่สำเร็จ'; msg.className = 'status error'; }
  });
}

function deleteMaintenance(row) {
  var b = null;
  var data = window._maintData || [];
  for (var i = 0; i < data.length; i++) {
    if (Number(data[i].Row) === row) { b = data[i]; break; }
  }
  if (!b) return alert('ไม่พบรายการนี้');
  var label = (field(b, 'ผู้แจ้ง') || field(b, 'ชื่อผู้แจ้ง')) + ' — ' + field(b, 'สถานที่');
  if (!window.confirm('ต้องการลบรายการนี้หรือไม่?\n' + label)) return;
  var body = JSON.stringify({ action: 'delete', row: row });
  fetch(API_URL, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: body }).then(function() {
    setTimeout(loadMaintenance, 2000);
  }).catch(function(err) {
    alert('ลบไม่สำเร็จ: ' + err.message);
  });
}

loadMaintenance();