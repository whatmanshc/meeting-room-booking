const API_URL = 'https://lkwtutumvdzesuvesbwh.supabase.co/functions/v1/meeting-api';
const ROOMS = ['หอประชุม 1', 'หอประชุม 2', 'หอประชุม 3', 'หอประชุม SacredHeartAuditorium', 'หอประชุมอื่นๆ'];
let bookings = [];
let stats = { pending: 0, processing: 0, dead: 0, done: 0 };

const $ = (id) => document.getElementById(id);
const adminRows = $('adminRows');
const searchInput = $('searchInput');
const dateFilter = $('dateFilter');
const roomFilter = $('roomFilter');
const editPanel = $('editPanel');
const editForm = $('editForm');
const connStatus = $('connStatus');
const adminNotice = $('adminNotice');

$('headerUserName').textContent = localStorage.getItem('userName') || '';
$('headerSignOut').addEventListener('click', () => {
  if (window.__lineLeaving) return;
  ['userEmail', 'userName', 'userPicture', 'googleCredential', 'supabaseAccessToken', 'supabaseRefreshToken', 'supabaseExpiresAt', 'isLoggedIn'].forEach(k => localStorage.removeItem(k));
  window.location.href = 'login.html';
});
$('refreshBtn').addEventListener('click', () => loadAll());
$('clearFilter').addEventListener('click', () => {
  searchInput.value = '';
  dateFilter.value = '';
  roomFilter.value = '';
  render();
});
[searchInput, dateFilter, roomFilter].forEach(el => el.addEventListener('input', render));
roomFilter.addEventListener('change', render);
$('cancelEdit').addEventListener('click', closeEdit);

function escapeHtml(v) {
  return String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function timeLabel(v) {
  const m = String(v || '').match(/^(\d{1,2}):(\d{2})/);
  return m ? `${String(m[1]).padStart(2, '0')}:${m[2]}` : String(v || '');
}
function displayDate(v) {
  const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(v || '');
}
function todayString() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function field(item, key) {
  return item && item[key] != null ? item[key] : '';
}

async function api(action, payload) {
  const token = await window.getApiToken();
  const res = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ action, ...(payload || {}) }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    const err = new Error(data.error?.message || `HTTP ${res.status}`);
    err.code = data.error?.code || 'REQUEST_FAILED';
    throw err;
  }
  return data.data;
}

function populateRoomFilter() {
  const current = roomFilter.value;
  const rooms = [...new Set([...ROOMS, ...bookings.map(b => field(b, 'room')).filter(Boolean)])];
  roomFilter.innerHTML = '<option value="">ทุกห้อง</option>' + rooms.map(r => `<option value="${escapeHtml(r)}">${escapeHtml(r)}</option>`).join('');
  roomFilter.value = current;
}

async function loadAll() {
  connStatus.textContent = 'กำลังเชื่อมต่อฐานข้อมูล...';
  connStatus.className = 'status';
  adminNotice.textContent = '';
  adminNotice.className = 'status';
  try {
    const data = await api('list', {});
    bookings = Array.isArray(data) ? data : [];
    populateRoomFilter();
    render();
    connStatus.textContent = 'เชื่อมต่อข้อมูลแล้ว';
    connStatus.className = 'status success';
    try {
      const nextStats = await api('outbox_stats', {});
      stats = nextStats || stats;
      renderStats();
    } catch (err) {
      adminNotice.textContent = 'อ่านสถานะคิวสำรองไม่ได้: ' + err.message;
      adminNotice.className = 'status error';
    }
  } catch (err) {
    connStatus.textContent = 'เชื่อมต่อไม่ได้: ' + err.message;
    connStatus.className = 'status error';
    adminRows.innerHTML = '<tr><td colspan="5">โหลดข้อมูลไม่สำเร็จ กรุณากดรีเฟรช</td></tr>';
  }
}

function renderStats() {
  $('statTotal').textContent = bookings.length;
  $('statToday').textContent = bookings.filter(b => String(field(b, 'date')) === todayString()).length;
  $('statPending').textContent = Number(stats.pending || 0) + Number(stats.processing || 0);
  $('statDead').textContent = Number(stats.dead || 0);
}

function filteredRows() {
  const q = searchInput.value.trim().toLowerCase();
  const date = dateFilter.value;
  const room = roomFilter.value;
  return bookings.filter(b => {
    if (date && String(field(b, 'date')) !== date) return false;
    if (room && String(field(b, 'room')) !== room) return false;
    if (!q) return true;
    return ['booker_name', 'email', 'room', 'purpose', 'target_group', 'phone']
      .some(k => String(field(b, k)).toLowerCase().includes(q));
  });
}

function render() {
  renderStats();
  const rows = filteredRows().sort((a, b) => {
    const ak = `${field(a, 'date')} ${field(a, 'start_time')}`;
    const bk = `${field(b, 'date')} ${field(b, 'start_time')}`;
    return ak.localeCompare(bk);
  });
  if (!rows.length) {
    adminRows.innerHTML = '<tr><td colspan="5">ไม่พบรายการตามตัวกรอง</td></tr>';
    return;
  }
  adminRows.innerHTML = rows.map(b => {
    const id = field(b, 'booking_id');
    const date = displayDate(field(b, 'date'));
    const start = timeLabel(field(b, 'start_time'));
    const end = timeLabel(field(b, 'end_time'));
    return `<tr>
      <td><strong>${escapeHtml(date)}</strong><small>${escapeHtml(start)}–${escapeHtml(end)}</small></td>
      <td>${escapeHtml(field(b, 'room'))}</td>
      <td><strong>${escapeHtml(field(b, 'booker_name'))}</strong><small>${escapeHtml(field(b, 'email'))}</small><small>${escapeHtml(field(b, 'phone') || '-')}</small></td>
      <td>${escapeHtml(field(b, 'target_group'))}<small>${escapeHtml(field(b, 'equipment') || '-')}</small><small>${escapeHtml(field(b, 'purpose'))}</small></td>
      <td><div class="admin-actions">
        <button type="button" class="btn btn-secondary btn-sm" data-action="edit" data-id="${escapeHtml(id)}">แก้ไข</button>
        <button type="button" class="btn btn-danger btn-sm" data-action="delete" data-id="${escapeHtml(id)}">ลบ</button>
      </div></td>
    </tr>`;
  }).join('');
}

adminRows.addEventListener('click', async (event) => {
  const btn = event.target.closest('button[data-action]');
  if (!btn) return;
  const row = bookings.find(b => String(field(b, 'booking_id')) === String(btn.dataset.id));
  if (!row) return;
  if (btn.dataset.action === 'edit') openEdit(row);
  if (btn.dataset.action === 'delete') deleteRow(row);
});

function openEdit(row) {
  $('editId').value = field(row, 'booking_id');
  $('editVersion').value = field(row, 'version');
  $('editBookerName').value = field(row, 'booker_name');
  $('editEmail').value = field(row, 'email');
  $('editPhone').value = field(row, 'phone');
  $('editRoom').innerHTML = ROOMS.map(r => `<option value="${escapeHtml(r)}">${escapeHtml(r)}</option>`).join('');
  $('editRoom').value = field(row, 'room');
  $('editDate').value = field(row, 'date');
  $('editStart').value = timeLabel(field(row, 'start_time'));
  $('editEnd').value = timeLabel(field(row, 'end_time'));
  $('editAttendees').value = field(row, 'attendees');
  $('editTargetGroup').value = field(row, 'target_group');
  $('editEquipment').value = field(row, 'equipment');
  $('editPurpose').value = field(row, 'purpose');
  $('editMsg').textContent = '';
  $('editMsg').className = 'status';
  editPanel.classList.add('open');
  editPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function closeEdit() {
  editPanel.classList.remove('open');
  editForm.reset();
}

editForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const id = $('editId').value;
  const expectedVersion = Number($('editVersion').value);
  const start = $('editStart').value;
  const end = $('editEnd').value;
  if (!start || !end || start >= end) {
    $('editMsg').textContent = 'เวลาเริ่มต้องน้อยกว่าเวลาสิ้นสุด';
    $('editMsg').className = 'status error';
    return;
  }
  $('editMsg').textContent = 'กำลังบันทึก...';
  $('editMsg').className = 'status';
  try {
    await api('update', {
      id,
      expected_version: expectedVersion,
      updates: {
        booker_name: $('editBookerName').value.trim(),
        phone: $('editPhone').value.trim(),
        room: $('editRoom').value,
        date: $('editDate').value,
        start_time: start,
        end_time: end,
        attendees: Number($('editAttendees').value),
        target_group: $('editTargetGroup').value.trim(),
        equipment: $('editEquipment').value.trim(),
        purpose: $('editPurpose').value.trim(),
      },
    });
    closeEdit();
    await loadAll();
    adminNotice.textContent = 'บันทึกการแก้ไขแล้ว';
    adminNotice.className = 'status success';
  } catch (err) {
    $('editMsg').textContent = err.code === 'VERSION_CONFLICT'
      ? 'ข้อมูลถูกแก้ไขโดยผู้ใช้อื่น กรุณารีเฟรชแล้วลองใหม่'
      : 'บันทึกไม่สำเร็จ: ' + err.message;
    $('editMsg').className = 'status error';
  }
});

async function deleteRow(row) {
  const id = field(row, 'booking_id');
  const label = `${field(row, 'booker_name')} — ${displayDate(field(row, 'date'))} ${timeLabel(field(row, 'start_time'))}–${timeLabel(field(row, 'end_time'))}`;
  if (!window.confirm(`ต้องการลบรายการนี้หรือไม่?\n${label}`)) return;
  adminNotice.textContent = 'กำลังลบ...';
  adminNotice.className = 'status';
  try {
    await api('delete', { id, expected_version: Number(field(row, 'version')) });
    await loadAll();
    adminNotice.textContent = 'ลบรายการแล้ว';
    adminNotice.className = 'status success';
  } catch (err) {
    adminNotice.textContent = err.code === 'VERSION_CONFLICT'
      ? 'ข้อมูลถูกแก้ไขแล้ว กรุณารีเฟรช'
      : 'ลบไม่สำเร็จ: ' + err.message;
    adminNotice.className = 'status error';
  }
}

loadAll().catch(() => {});