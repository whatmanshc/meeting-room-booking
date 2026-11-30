const API_URL = 'https://script.google.com/macros/s/AKfycbxDvYma-PSRoCXIZsXYhpnA34eZzn5aA-Qi5b5JbNaHX7ZoHzzuOw6-EpuCmqKPBM8LFw/exec';
let bookings = [];
let canEdit = true;
let editingRow = null;
let editingOriginal = null;

const bookingsList = document.getElementById('bookingsList');
const refreshBtn = document.getElementById('refreshBtn');
const adminDate = document.getElementById('adminDate');
const editSection = document.getElementById('editSection');
const editForm = document.getElementById('editForm');
const cancelEditBtn = document.getElementById('cancelEditBtn');
const editMsg = document.getElementById('editMsg');
const headerUserName = document.getElementById('headerUserName');
if (headerUserName) headerUserName.textContent = localStorage.getItem('userName') || '';
document.getElementById('headerSignOut')?.addEventListener('click', () => {
  ['userEmail', 'userName', 'userPicture', 'googleCredential', 'googleAccessToken', 'googleAccessTokenExpiry', 'isLoggedIn'].forEach(k => localStorage.removeItem(k));
  window.location.href = 'login.html';
});

refreshBtn?.addEventListener('click', loadBookings);
adminDate?.addEventListener('change', () => renderBookingsList());
editForm?.addEventListener('submit', e => { e.preventDefault(); submitEdit(); });
cancelEditBtn?.addEventListener('click', () => { hideEditForm(); });

function formatDate(d) { return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; }
function escapeHtml(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function timeLabel(t) {
  const m = String(t || '').match(/^(\d{1,2}):(\d{2})/);
  if (m) return `${String(m[1]).padStart(2,'0')}:${m[2]}`;
  const d = new Date(t);
  return Number.isNaN(d.getTime()) ? String(t || '') : `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
}
function bookingDate(b) {
  const v = b.Date ?? b.date;
  if (v instanceof Date) return formatDate(v);
  if (typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v)) return v;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? String(v || '') : formatDate(d);
}
function field(b, upper, lower) { return b[upper] ?? b[lower] ?? ''; }

async function apiToken() {
  return window.getApiToken ? window.getApiToken() : (localStorage.getItem('googleCredential') || '');
}
function jsonp(url, timeoutMs = 15000, idToken = '') {
  return new Promise((resolve, reject) => {
    const callback = `__adminJsonp_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const script = document.createElement('script');
    const timer = setTimeout(() => finish(new Error('หมดเวลารอข้อมูล')), timeoutMs);
    function finish(err, data) { clearTimeout(timer); delete window[callback]; script.remove(); err ? reject(err) : resolve(data); }
    window[callback] = data => finish(null, data);
    script.onerror = () => finish(new Error('โหลดข้อมูลไม่สำเร็จ'));
    script.src = `${url}?action=list&callback=${callback}&id_token=${encodeURIComponent(idToken)}&_=${Date.now()}`;
    document.head.appendChild(script);
  });
}

async function loadBookings() {
  bookingsList.innerHTML = '<p class="empty">กำลังโหลด...</p>';
  try {
    const data = await jsonp(API_URL, 15000, await apiToken());
    if (!data?.success) throw new Error(data?.error || 'Apps Script ตอบกลับไม่สำเร็จ');
    bookings = Array.isArray(data.bookings) ? data.bookings : [];
    renderBookingsList();
    const el = document.getElementById('connStatus');
    if (el) { el.textContent = 'เชื่อมต่อข้อมูลแล้ว'; el.className = 'status success'; }
  } catch (err) {
    bookingsList.innerHTML = `<p class="empty">โหลดข้อมูลไม่สำเร็จ: ${escapeHtml(err.message)}</p>`;
    const el = document.getElementById('connStatus');
    if (el) { el.textContent = `เชื่อมต่อไม่ได้: ${err.message}`; el.className = 'status error'; }
  }
}

function renderBookingsList() {
  const dateFilter = adminDate?.value || '';
  let list = bookings;
  if (dateFilter) list = list.filter(b => bookingDate(b) === dateFilter);
  if (!list.length) { bookingsList.innerHTML = '<p class="empty">ยังไม่มีการจอง</p>'; return; }
  const sorted = [...list].sort((a,b) => (bookingDate(a)+field(a,'StartTime','startTime')).localeCompare(bookingDate(b)+field(b,'StartTime','startTime')));
  bookingsList.innerHTML = sorted.map(b => `<div class="booking-item"><span class="room-badge">${escapeHtml(field(b,'Room','room'))}</span><div class="details"><strong>${escapeHtml(field(b,'BookerName','bookerName'))}</strong><div class="meta">📅 ${escapeHtml(bookingDate(b))} &nbsp; ⏰ ${escapeHtml(timeLabel(field(b,'StartTime','startTime')))}–${escapeHtml(timeLabel(field(b,'EndTime','endTime')))}</div>${field(b,'Attendees','attendees')?`<div class="meta">👥 ${escapeHtml(field(b,'Attendees','attendees'))} คน</div>`:''}${field(b,'TargetGroup','targetGroup')?`<div class="meta">🎯 ${escapeHtml(field(b,'TargetGroup','targetGroup'))}</div>`:''}${field(b,'Equipment','equipment')?`<div class="meta">🔧 ${escapeHtml(field(b,'Equipment','equipment'))}</div>`:''}${field(b,'Purpose','purpose')?`<div class="meta">📝 ${escapeHtml(field(b,'Purpose','purpose'))}</div>`:''}<div class="meta">📞 ${escapeHtml(field(b,'Phone','phone') || 'ไม่ระบุ')}</div>${field(b,'Email','email')?`<div class="meta">✉️ ${escapeHtml(field(b,'Email','email'))}</div>`:''}<div class="booking-actions"><button type="button" class="btn btn-secondary btn-sm" data-action="edit" data-row="${Number(b.Row)}">✏️ แก้ไข</button><button type="button" class="btn btn-danger btn-sm" data-action="delete" data-row="${Number(b.Row)}">🗑️ ลบ</button></div></div></div>`).join('');
  bookingsList.querySelectorAll('button[data-action]').forEach(btn => {
    btn.addEventListener('click', () => {
      const row = Number(btn.dataset.row);
      if (btn.dataset.action === 'edit') startEdit(row);
      else if (btn.dataset.action === 'delete') deleteBookingRow(row);
    });
  });
}

function startEdit(row) {
  const b = bookings.find(x => Number(x.Row) === row);
  if (!b) return alert('ไม่พบรายการนี้');
  editingRow = row;
  document.getElementById('editRoom').value = field(b,'Room','room');
  document.getElementById('editDate').value = bookingDate(b);
  document.getElementById('editStart').value = timeLabel(field(b,'StartTime','startTime'));
  document.getElementById('editEnd').value = timeLabel(field(b,'EndTime','endTime'));
  document.getElementById('editBookerName').value = field(b,'BookerName','bookerName');
  document.getElementById('editAttendees').value = field(b,'Attendees','attendees');
  document.getElementById('editTargetGroup').value = field(b,'TargetGroup','targetGroup');
  document.getElementById('editEquipment').value = field(b,'Equipment','equipment');
  document.getElementById('editPhone').value = field(b,'Phone','phone');
  document.getElementById('editEmail').value = field(b,'Email','email');
  document.getElementById('editPurpose').value = field(b,'Purpose','purpose');
  if (editSection) editSection.style.display = 'block';
  if (editMsg) { editMsg.textContent = ''; editMsg.className = 'status'; }
  editSection.scrollIntoView({ behavior: 'smooth' });
}

function hideEditForm() {
  if (editSection) editSection.style.display = 'none';
  editingRow = null;
}

async function submitEdit() {
  if (!editingRow) return;
  const b = bookings.find(x => Number(x.Row) === editingRow);
  if (!b) return alert('ไม่พบรายการนี้');
  const original = {
    date: bookingDate(b),
    room: field(b,'Room','room'),
    startTime: timeLabel(field(b,'StartTime','startTime')),
    endTime: timeLabel(field(b,'EndTime','endTime'))
  };
  const idToken = await apiToken();
  const body = JSON.stringify({
    action: 'update',
    row: editingRow,
    original: original,
    updates: {
      room: document.getElementById('editRoom').value,
      date: document.getElementById('editDate').value,
      startTime: document.getElementById('editStart').value,
      endTime: document.getElementById('editEnd').value,
      bookerName: document.getElementById('editBookerName').value,
      attendees: document.getElementById('editAttendees').value,
      targetGroup: document.getElementById('editTargetGroup').value,
      equipment: document.getElementById('editEquipment').value,
      phone: document.getElementById('editPhone').value,
      email: document.getElementById('editEmail').value,
      purpose: document.getElementById('editPurpose').value
    },
    idToken
  });
  if (editMsg) { editMsg.textContent = 'กำลังบันทึก...'; editMsg.className = 'status'; }
  try {
    await fetch(API_URL, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body });
    if (editMsg) { editMsg.textContent = '✅ บันทึกสำเร็จ'; editMsg.className = 'status success'; }
    setTimeout(() => { hideEditForm(); loadBookings(); }, 1500);
  } catch (err) {
    if (editMsg) { editMsg.textContent = '❌ บันทึกไม่สำเร็จ: ' + err.message; editMsg.className = 'status error'; }
  }
}

async function deleteBookingRow(row) {
  const b = bookings.find(x => Number(x.Row) === row);
  if (!b) return alert('ไม่พบรายการนี้');
  const start = timeLabel(field(b,'StartTime','startTime'));
  const end = timeLabel(field(b,'EndTime','endTime'));
  const label = `${field(b,'BookerName','bookerName')} — ${bookingDate(b)} ${start}–${end} (${field(b,'Room','room')})`;
  if (!window.confirm(`ต้องการลบรายการจองนี้หรือไม่?\n${label}`)) return;
  const original = { date: bookingDate(b), room: field(b,'Room','room'), startTime: start, endTime: end };
  const idToken = await apiToken();
  const body = JSON.stringify({ action:'delete', row, original, idToken });
  await fetch(API_URL, { method:'POST', mode:'no-cors', headers:{'Content-Type':'text/plain;charset=utf-8'}, body });
  // reload
  setTimeout(loadBookings, 2000);
}

loadBookings();