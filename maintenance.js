const API_URL = 'https://script.google.com/macros/s/AKfycbwljsA6kirQ2M1rlJi3SNp28-3gluU9nZySs_PLQMm17KwnnM7r86nEE4AH1i1qUI_FLw/exec';

const maintenanceForm = document.getElementById('maintenanceForm');
const formMsg = document.getElementById('formMsg');
const maintList = document.getElementById('maintList');
const refreshBtn = document.getElementById('refreshBtn');
const connStatus = document.getElementById('connStatus');
const headerUserName = document.getElementById('headerUserName');
if (headerUserName) headerUserName.textContent = localStorage.getItem('userName') || '';
var signOutBtn = document.getElementById('headerSignOut');
if (signOutBtn) { signOutBtn.addEventListener('click', function() {
  ['userEmail', 'userName', 'userPicture', 'googleCredential', 'isLoggedIn'].forEach(k => localStorage.removeItem(k));
  window.location.href = 'login.html';
  });
}

// Work type -> sub-type mapping
const workSubTypes = {
  'งานระบบเครือข่าย': ['ติดตั้ง wifi', 'internet', 'Lan', 'อื่นๆ'],
  'งานติดตั้งอุปกรณ์': ['คอมพิวเตอร์', 'ทีวี', 'อุปกรณ์ต่อพ่วง', 'เครื่องเสียง', 'printer', 'cctvกล้องวงจรปิด', 'อื่นๆ'],
  'งานซ่อมบำรุง': ['คอมพิวเตอร์', 'ทีวี', 'อุปกรณ์ต่อพ่วง', 'เครื่องเสียง', 'software', 'cctvกล้องวงจรปิด', 'อื่นๆ']
};

const workTypeSelect = document.getElementById('workType');
const workSubTypeSelect = document.getElementById('workSubType');
if (workTypeSelect && workSubTypeSelect) {
  workTypeSelect.addEventListener('change', () => {
    const subs = workSubTypes[workTypeSelect.value] || [];
    workSubTypeSelect.innerHTML = '<option value="">-- เลือกประเภท --</option>' + subs.map(s => `<option value="${s}">${s}</option>`).join('');
  });
}

if (maintenanceForm) { maintenanceForm.addEventListener('submit', function(e) { e.preventDefault(); submitMaintenance(); }); }
if (refreshBtn) { refreshBtn.addEventListener('click', loadMaintenance); }

function escapeHtml(s) {
  var str = s != null ? String(s) : '';
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function field(b, key) { var v = b[key]; return v != null ? v : ''; }

function jsonp(url, timeoutMs, idToken) {
  if (!timeoutMs) timeoutMs = 15000;
  if (!idToken) idToken = '';
  return new Promise((resolve, reject) => {
    const callback = `__maintJsonp_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const script = document.createElement('script');
    const timer = setTimeout(() => finish(new Error('หมดเวลารอข้อมูล')), timeoutMs);
    function finish(err, data) { clearTimeout(timer); delete window[callback]; script.remove(); err ? reject(err) : resolve(data); }
    window[callback] = data => finish(null, data);
    script.onerror = () => finish(new Error('โหลดข้อมูลไม่สำเร็จ'));
    script.src = `${url}?action=list&callback=${callback}&id_token=${encodeURIComponent(idToken)}&_=${Date.now()}`;
    document.head.appendChild(script);
  });
}

async function loadMaintenance() {
  if (maintList) maintList.innerHTML = '<p class="empty">กำลังโหลด...</p>';
  try {
    const data = await jsonp(API_URL, 15000, localStorage.getItem('googleCredential') || '');
    if (!data || !data.success) throw new Error((data && data.error) || 'Apps Script ตอบกลับไม่สำเร็จ');
    window._maintData = Array.isArray(data.data) ? data.data : [];
    renderMaintenanceList();
    if (connStatus) { connStatus.textContent = 'เชื่อมต่อข้อมูลแล้ว'; connStatus.className = 'status success'; }
  } catch (err) {
    if (maintList) maintList.innerHTML = `<p class="empty">โหลดข้อมูลไม่สำเร็จ: ${escapeHtml(err.message)}</p>`;
    if (connStatus) { connStatus.textContent = `เชื่อมต่อไม่ได้: ${err.message}`; connStatus.className = 'status error'; }
  }
}

function renderMaintenanceList() {
  const data = window._maintData || [];
  const userEmail = (localStorage.getItem('userEmail') || '').toLowerCase();
  const mine = data.filter(b => (field(b, 'อีเมล') || '').toLowerCase() === userEmail);
  if (!mine.length) { maintList.innerHTML = '<p class="empty">ยังไม่มีงานซ่อมบำรุงของคุณ</p>'; return; }
  const sorted = [...mine].sort((a,b) => String(b['วันที่แจ้ง']||'').localeCompare(String(a['วันที่แจ้ง']||''));
  maintList.innerHTML = sorted.map(b => {
    const status = field(b, 'สถานะ') || 'รับแจ้ง';
    const statusColor = status === 'เสร็จ' ? '#10b981' : status === 'กำลังซ่อม' ? '#3b82f6' : '#f59e0b';
    return `<div class="booking-item">
      <div class="details">
        <strong>${escapeHtml(field(b, 'สถานที่'))}</strong>
        <div class="meta">📅 ${escapeHtml(String(field(b, 'วันที่แจ้ง')))}</div>
        <div class="meta">👤 ${escapeHtml(field(b, 'ชื่อผู้แจ้ง'))} &nbsp; ✉️ ${escapeHtml(field(b, 'อีเมล'))}</div>
        <div class="meta">📞 ${escapeHtml(field(b, 'เบอร์โทร') || 'ไม่ระบุ')}</div>
        <div class="meta">🔧 งาน: ${escapeHtml(field(b, 'งาน'))} — ${escapeHtml(field(b, 'ประเภท'))}</div>
        <div class="meta">📝 ${escapeHtml(field(b, 'รายละเอียด'))}</div>
        <div class="meta">สถานะ: <span style="color:${statusColor};font-weight:600;">${escapeHtml(status)}</span></div>
        ${field(b, 'หมายเหตุ') ? `<div class="meta">📌 หมายเหตุ: ${escapeHtml(field(b, 'หมายเหตุ'))}</div>` : ''}
        <div class="booking-actions">
          <button type="button" class="btn btn-danger btn-sm" data-action="delete" data-row="${Number(b.Row)}">🗑️ ลบ</button>
        </div>
      </div>
    </div>`;
  }).join('');
  maintList.querySelectorAll('button[data-action="delete"]').forEach(btn => {
    btn.addEventListener('click', () => deleteMaintenance(Number(btn.dataset.row)));
  });
}

async function submitMaintenance() {
  const now = new Date();
  const payload = {
    action: 'add',
    'ชื่อผู้แจ้ง': document.getElementById('requesterName').value.trim(),
    'อีเมล': document.getElementById('requesterEmail').value.trim(),
    'เบอร์โทร': document.getElementById('phone').value.trim(),
    'สถานที่': document.getElementById('location').value.trim(),
    'งาน': document.getElementById('workType').value,
    'ประเภท': document.getElementById('workSubType').value,
    'สถานะ': 'รับแจ้ง',
    'วันที่แจ้ง': now.toLocaleDateString('th-TH') + ' ' + now.toLocaleTimeString('th-TH'),
    'รายละเอียด': document.getElementById('details').value.trim(),
    'หมายเหตุ': ''
  };
  const msg = document.getElementById('formMsg');
  if (msg) { msg.textContent = 'กำลังส่งข้อมูล...'; msg.className = 'status'; }
  try {
    const body = JSON.stringify(payload);
    await fetch(API_URL, { method:'POST', mode:'no-cors', headers:{'Content-Type':'text/plain;charset=utf-8'}, body });
    if (msg) { msg.textContent = '✅ แจ้งซ่อมสำเร็จ'; msg.className = 'status success'; }
    document.getElementById('maintenanceForm').reset();
    document.getElementById('requesterName').value = localStorage.getItem('userName') || '';
    document.getElementById('requesterEmail').value = localStorage.getItem('userEmail') || '';
    document.getElementById('status').value = 'รับแจ้ง';
    setTimeout(loadMaintenance, 2000);
  } catch (err) {
    if (msg) { msg.textContent = `❌ ส่งไม่สำเร็จ: ${err.message}`; msg.className = 'status error'; }
  }
}

async function deleteMaintenance(row) {
  const b = (window._maintData || []).find(x => Number(x.Row) === row);
  if (!b) return alert('ไม่พบรายการนี้');
  const label = `${field(b,'ชื่อผู้แจ้ง')} — ${field(b,'สถานที่')}`;
  if (!window.confirm(`ต้องการลบรายการนี้หรือไม่?\n${label}`)) return;
  const body = JSON.stringify({ action:'delete', row });
  try {
    await fetch(API_URL, { method:'POST', mode:'no-cors', headers:{'Content-Type':'text/plain;charset=utf-8'}, body });
    setTimeout(loadMaintenance, 2000);
  } catch (err) {
    alert(`ลบไม่สำเร็จ: ${err.message}`);
  }
}

// init
const nameInput = document.getElementById('requesterName');
if (nameInput) nameInput.value = localStorage.getItem('userName') || '';
const emailInput = document.getElementById('requesterEmail');
if (emailInput) emailInput.value = localStorage.getItem('userEmail') || '';
const maintUserName = document.getElementById('maintUserName');
if (maintUserName) maintUserName.textContent = localStorage.getItem('userName') || '';
const maintUserEmail = document.getElementById('maintUserEmail');
if (maintUserEmail) maintUserEmail.textContent = localStorage.getItem('userEmail') || '';

loadMaintenance();