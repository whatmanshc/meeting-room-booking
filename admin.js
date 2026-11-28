const API_URL = 'https://script.google.com/macros/s/AKfycbxDvYma-PSRoCXIZsXYhpnA34eZzn5aA-Qi5b5JbNaHX7ZoHzzuOw6-EpuCmqKPBM8LFw/exec';
let bookings = [];
let canEdit = true;
let editingRow = null;
let editingOriginal = null;

const bookingsList = document.getElementById('bookingsList');
const refreshBtn = document.getElementById('refreshBtn');
const adminDate = document.getElementById('adminDate');
const headerUserName = document.getElementById('headerUserName');
if (headerUserName) headerUserName.textContent = localStorage.getItem('userName') || '';
document.getElementById('headerSignOut')?.addEventListener('click', () => {
  ['userEmail', 'userName', 'userPicture', 'googleCredential', 'isLoggedIn'].forEach(k => localStorage.removeItem(k));
  window.location.href = 'login.html';
});

refreshBtn?.addEventListener('click', loadBookings);
adminDate?.addEventListener('change', () => renderBookingsList());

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
    const data = await jsonp(API_URL, 15000, localStorage.getItem('googleCredential') || '');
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
  bookingsList.innerHTML = sorted.map(b => `<div class="booking-item"><span class="room-badge">${escapeHtml(field(b,'Room','room'))}</span><div class="details"><strong>${escapeHtml(field(b,'BookerName','bookerName'))}</strong><div class="meta">📅 ${escapeHtml(bookingDate(b))} &nbsp; ⏰ ${escapeHtml(timeLabel(field(b,'StartTime','startTime')))}–${escapeHtml(timeLabel(field(b,'EndTime','endTime')))}</div>${field(b,'Attendees','attendees')?`<div class="meta">👥 ${escapeHtml(field(b,'Attendees','attendees'))} คน</div>`:''}${field(b,'TargetGroup','targetGroup')?`<div class="meta">🎯 ${escapeHtml(field(b,'TargetGroup','targetGroup'))}</div>`:''}${field(b,'Equipment','equipment')?`<div class="meta">🔧 ${escapeHtml(field(b,'Equipment','equipment'))}</div>`:''}${field(b,'Purpose','purpose')?`<div class="meta">📝 ${escapeHtml(field(b,'Purpose','purpose'))}</div>`:''}<div class="meta">📞 ${escapeHtml(field(b,'Phone','phone') || 'ไม่ระบุ')}</div>${field(b,'Email','email')?`<div class="meta">✉️ ${escapeHtml(field(b,'Email','email'))}</div>`:''}<div class="booking-actions"><button type="button" class="btn btn-danger btn-sm" data-action="delete" data-row="${Number(b.Row)}">🗑️ ลบ</button></div></div></div>`).join('');
  bookingsList.querySelectorAll('button[data-action="delete"]').forEach(btn => {
    btn.addEventListener('click', () => deleteBookingRow(Number(btn.dataset.row)));
  });
}

async function deleteBookingRow(row) {
  const b = bookings.find(x => Number(x.Row) === row);
  if (!b) return alert('ไม่พบรายการนี้');
  const start = timeLabel(field(b,'StartTime','startTime'));
  const end = timeLabel(field(b,'EndTime','endTime'));
  const label = `${field(b,'BookerName','bookerName')} — ${bookingDate(b)} ${start}–${end} (${field(b,'Room','room')})`;
  if (!window.confirm(`ต้องการลบรายการจองนี้หรือไม่?\n${label}`)) return;
  const original = { date: bookingDate(b), room: field(b,'Room','room'), startTime: start, endTime: end };
  const body = JSON.stringify({ action:'delete', row, original, idToken: localStorage.getItem('googleCredential') || '' });
  await fetch(API_URL, { method:'POST', mode:'no-cors', headers:{'Content-Type':'text/plain;charset=utf-8'}, body });
  // reload
  setTimeout(loadBookings, 2000);
}

loadBookings();