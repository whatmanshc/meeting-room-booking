const API_URL = 'https://script.google.com/macros/s/AKfycbwljsA6kirQ2M1rlJi3SNp28-3gluU9nZySs_PLQMm17KwnnM7r86nEE4AH1i1qUI_FLw/exec';

const maintList = document.getElementById('maintList');
const refreshBtn = document.getElementById('refreshBtn');
const adminDate = document.getElementById('adminDate');
const headerUserName = document.getElementById('headerUserName');
if (headerUserName) headerUserName.textContent = localStorage.getItem('userName') || '';
document.getElementById('headerSignOut')?.addEventListener('click', () => {
  ['userEmail', 'userName', 'userPicture', 'googleCredential', 'isLoggedIn'].forEach(k => localStorage.removeItem(k));
  window.location.href = 'login.html';
});

refreshBtn?.addEventListener('click', loadMaintenance);
adminDate?.addEventListener('change', () => renderMaintenanceList());

function escapeHtml(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function field(b, key) { return b[key] ?? ''; }

function jsonp(url, timeoutMs = 15000, idToken = '') {
  return new Promise((resolve, reject) => {
    const callback = `__adminMaintJsonp_${Date.now()}_${Math.random().toString(36).slice(2)}`;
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
    if (!data?.success) throw new Error(data?.error || 'Apps Script ตอบกลับไม่สำเร็จ');
    window._maintData = Array.isArray(data.data) ? data.data : [];
    renderMaintenanceList();
    const el = document.getElementById('connStatus');
    if (el) { el.textContent = 'เชื่อมต่อข้อมูลแล้ว'; el.className = 'status success'; }
  } catch (err) {
    if (maintList) maintList.innerHTML = `<p class="empty">โหลดข้อมูลไม่สำเร็จ: ${escapeHtml(err.message)}</p>`;
    const el = document.getElementById('connStatus');
    if (el) { el.textContent = `เชื่อมต่อไม่ได้: ${err.message}`; el.className = 'status error'; }
  }
}

function renderMaintenanceList() {
  const data = window._maintData || [];
  const dateFilter = adminDate?.value || '';
  let list = data;
  if (dateFilter) list = list.filter(b => String(field(b, 'วันที่แจ้ง')) === dateFilter);
  if (!list.length) { maintList.innerHTML = '<p class="empty">ยังไม่มีรายการ</p>'; return; }
  const sorted = [...list].sort((a,b) => String(b['วันที่แจ้ง']||'').localeCompare(String(a['วันที่แจ้ง']||''));
  maintList.innerHTML = sorted.map(b => {
    const urgency = field(b, 'ความเร่งด่วน') || 'ปกติ';
    const status = field(b, 'สถานะ') || 'รอดำเนินการ';
    const urgencyColor = urgency === 'เร่งด่วน' ? '#dc2626' : urgency === 'ด่วน' ? '#f59e0b' : '#10b981';
    const statusColor = status === 'เสร็จ' ? '#10b981' : status === 'กำลังซ่อม' ? '#3b82f6' : '#f59e0b';
    return `<div class="booking-item">
      <span class="room-badge" style="background:${urgencyColor};">${escapeHtml(urgency)}</span>
      <div class="details">
        <strong>${escapeHtml(field(b, 'สถานที่'))}</strong>
        <div class="meta">📅 ${escapeHtml(String(field(b, 'วันที่แจ้ง')))}</div>
        <div class="meta">👤 ${escapeHtml(field(b, 'ชื่อผู้แจ้ง'))} &nbsp; ✉️ ${escapeHtml(field(b, 'อีเมล'))}</div>
        <div class="meta">📞 ${escapeHtml(field(b, 'เบอร์โทร') || 'ไม่ระบุ')}</div>
        <div class="meta">📝 ${escapeHtml(field(b, 'รายละเอียดปัญหา'))}</div>
        ${field(b, 'อุปกรณ์ที่เกี่ยวข้อง') ? `<div class="meta">🔧 ${escapeHtml(field(b, 'อุปกรณ์ที่เกี่ยวข้อง'))}</div>` : ''}
        <div class="meta">สถานะ: <span style="color:${statusColor};font-weight:600;">${escapeHtml(status)}</span></div>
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

async function deleteMaintenance(row) {
  const b = (window._maintData || []).find(x => Number(x.Row) === row);
  if (!b) return alert('ไม่พบรายการนี้');
  const label = `${field(b,'ชื่อผู้แจ้ง')} — ${field(b,'สถานที่')} (${field(b,'ความเร่งด่วน')})`;
  if (!window.confirm(`ต้องการลบรายการนี้หรือไม่?\n${label}`)) return;
  const body = JSON.stringify({ action:'delete', row });
  try {
    await fetch(API_URL, { method:'POST', mode:'no-cors', headers:{'Content-Type':'text/plain;charset=utf-8'}, body });
    setTimeout(loadMaintenance, 2000);
  } catch (err) {
    alert(`ลบไม่สำเร็จ: ${err.message}`);
  }
}

loadMaintenance();