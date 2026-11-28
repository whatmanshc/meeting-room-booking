const API_URL = 'https://script.google.com/macros/s/AKfycbxDvYma-PSRoCXIZsXYhpnA34eZzn5aA-Qi5b5JbNaHX7ZoHzzuOw6-EpuCmqKPBM8LFw/exec';
const ROOMS = ['หอประชุม 1', 'หอประชุม 2', 'หอประชุม 3', 'หอประชุม SacredHeartAuditorium', 'หอประชุมอื่นๆ'];
let bookings = [];
let canEdit = false;
let editingRow = null;
let editingOriginal = null;
let currentDate = new Date();
let selectedDate = formatDate(new Date());
let selectedStart = null;
let selectedEnd = null;

const bookingForm = document.getElementById('bookingForm');
const formMsg = document.getElementById('formMsg');
const bookingsList = document.getElementById('bookingsList');
const refreshBtn = document.getElementById('refreshBtn');
const calendarGrid = document.getElementById('calendarGrid');
const currentMonthEl = document.getElementById('currentMonth');
const roomAvailability = document.getElementById('roomAvailability');
const selectedDateLabel = document.getElementById('selectedDateLabel');
const dateInput = document.getElementById('date');
const roomInput = document.getElementById('room');
const submitBtn = bookingForm.querySelector('button[type="submit"]');
const cancelEditBtn = document.getElementById('cancelEdit');
const timeGrid = document.getElementById('timeGrid');
const startTimeInput = document.getElementById('startTime');
const endTimeInput = document.getElementById('endTime');
const timeMsg = document.getElementById('timeMsg');

const headerUserName = document.getElementById('headerUserName');
if (headerUserName) headerUserName.textContent = localStorage.getItem('userName') || '';
const bookerEmailInput = document.getElementById('bookerEmail');
if (bookerEmailInput && localStorage.getItem('userEmail')) bookerEmailInput.value = localStorage.getItem('userEmail');
const bookerNameInput = document.getElementById('bookerName');
if (bookerNameInput && localStorage.getItem('userName')) bookerNameInput.value = localStorage.getItem('userName');
document.getElementById('headerSignOut')?.addEventListener('click', () => {
  ['userEmail', 'userName', 'userPicture', 'googleCredential', 'isLoggedIn'].forEach(k => localStorage.removeItem(k));
  window.location.href = 'login.html';
});

bookingForm.addEventListener('submit', e => { e.preventDefault(); submitBooking(); });
refreshBtn.addEventListener('click', loadBookings);
bookingsList.addEventListener('click', e => {
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;
  const row = Number(btn.dataset.row);
  if (btn.dataset.action === 'edit') startEdit(row);
  else if (btn.dataset.action === 'delete') deleteBookingRow(row);
});
cancelEditBtn?.addEventListener('click', () => { resetFormToAddMode(); showFormMessage('ยกเลิกการแก้ไขแล้ว'); });
document.getElementById('prevMonth').addEventListener('click', () => { currentDate.setMonth(currentDate.getMonth() - 1); renderCalendar(); });
document.getElementById('nextMonth').addEventListener('click', () => { currentDate.setMonth(currentDate.getMonth() + 1); renderCalendar(); });
dateInput.addEventListener('change', () => { selectedDate = dateInput.value; renderCalendar(); renderRoomAvailability(selectedDate); refreshTimeChoices(); });
[roomInput].forEach(el => el.addEventListener('change', refreshTimeChoices));

function formatDate(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function timeToMinutes(t) {
  const m = String(t || '').match(/^(\d{1,2}):(\d{2})/);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  const d = new Date(t);
  return Number.isNaN(d.getTime()) ? NaN : d.getHours() * 60 + d.getMinutes();
}
function timeLabel(t) {
  const m = String(t || '').match(/^(\d{1,2}):(\d{2})/);
  if (m) return `${String(m[1]).padStart(2, '0')}:${m[2]}`;
  const d = new Date(t);
  return Number.isNaN(d.getTime()) ? String(t || '') : `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
function bookingDate(b) {
  const v = b.Date ?? b.date;
  if (v instanceof Date) return formatDate(v);
  if (typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v)) return v;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? String(v || '') : formatDate(d);
}
function field(b, upper, lower) { return b[upper] ?? b[lower] ?? ''; }
function currentRoomBookings() {
  const d = dateInput.value;
  const r = roomInput.value;
  return bookings.filter(b => bookingDate(b) === d && field(b, 'Room', 'room') === r && Number(b.Row) !== editingRow);
}
function overlaps(start, end, b) {
  const bs = timeToMinutes(field(b, 'StartTime', 'startTime'));
  const be = timeToMinutes(field(b, 'EndTime', 'endTime'));
  return start < be && end > bs;
}
function renderTimeGrid() {
  if (!timeGrid) return;
  const booked = currentRoomBookings();
  const slots = [];
  for (let h = 0; h < 24; h++) {
    for (let m = 0; m < 60; m += 15) {
      slots.push(h * 60 + m);
    }
  }
  timeGrid.innerHTML = slots.map(min => {
    const hh = String(Math.floor(min / 60)).padStart(2, '0');
    const mm = String(min % 60).padStart(2, '0');
    const label = `${hh}:${mm}`;
    const isBooked = booked.some(b => {
      const bs = timeToMinutes(field(b, 'StartTime', 'startTime'));
      const be = timeToMinutes(field(b, 'EndTime', 'endTime'));
      return min >= bs && min < be;
    });
    const inRange = selectedStart !== null && selectedEnd !== null && min >= selectedStart && min < selectedEnd;
    const isStart = selectedStart === min;
    const isEnd = selectedEnd !== null && min === selectedEnd - 15;
    let cls = 'time-slot';
    if (isBooked) cls += ' booked';
    if (inRange) cls += ' in-range';
    if (isStart) cls += ' start';
    if (isEnd) cls += ' end';
    return `<button type="button" class="${cls}" data-min="${min}" ${isBooked ? 'disabled' : ''}>${label}</button>`;
  }).join('');
  timeGrid.querySelectorAll('.time-slot:not([disabled])').forEach(btn => {
    btn.addEventListener('click', () => {
      const min = Number(btn.dataset.min);
      if (selectedStart === null || (selectedStart !== null && selectedEnd !== null)) {
        selectedStart = min; selectedEnd = null;
      } else {
        if (min <= selectedStart) { selectedStart = min; selectedEnd = null; }
        else { selectedEnd = min + 15; }
      }
      if (selectedStart !== null && selectedEnd !== null) {
        const s = `${String(Math.floor(selectedStart/60)).padStart(2,'0')}:${String(selectedStart%60).padStart(2,'0')}`;
        const e = `${String(Math.floor(selectedEnd/60)).padStart(2,'0')}:${String(selectedEnd%60).padStart(2,'0')}`;
        startTimeInput.value = s; endTimeInput.value = e;
        if (timeMsg) timeMsg.textContent = `เลือก ${s} – ${e}`;
      } else if (selectedStart !== null) {
        const s = `${String(Math.floor(selectedStart/60)).padStart(2,'0')}:${String(selectedStart%60).padStart(2,'0')}`;
        if (timeMsg) timeMsg.textContent = `เริ่ม ${s} — คลิกเวลาสิ้นสุด`;
      }
      renderTimeGrid();
    });
  });
}
function refreshTimeChoices() { renderTimeGrid(); }
function jsonp(url, timeoutMs = 15000, idToken = '') {
  return new Promise((resolve, reject) => {
    const callback = `__bookingJsonp_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const script = document.createElement('script');
    const timer = setTimeout(() => finish(new Error('หมดเวลารอข้อมูลจาก Apps Script')), timeoutMs);
    function finish(err, data) { clearTimeout(timer); delete window[callback]; script.remove(); err ? reject(err) : resolve(data); }
    window[callback] = data => finish(null, data);
    script.onerror = () => finish(new Error('โหลดข้อมูลจาก Apps Script ไม่สำเร็จ'));
    script.src = `${url}?action=list&callback=${callback}&id_token=${encodeURIComponent(idToken)}&_=${Date.now()}_${Math.random().toString(36).slice(2)}`;
    document.head.appendChild(script);
  });
}
async function loadBookings(options = {}) {
  const silent = options.silent === true;
  if (!silent) bookingsList.innerHTML = '<p class="empty">กำลังโหลด...</p>';
  try {
    const data = await jsonp(API_URL, 15000, localStorage.getItem('googleCredential') || '');
    if (!data?.success) throw new Error(data?.error || 'Apps Script ตอบกลับไม่สำเร็จ');
    bookings = Array.isArray(data.bookings) ? data.bookings : [];
    canEdit = data.canEdit === true && (localStorage.getItem('userEmail') || '').toLowerCase() === 'whatman@shc.ac.th';
    renderCalendar(); renderRoomAvailability(dateInput.value || selectedDate); renderBookingsList();
    if (!silent) refreshTimeChoices();
    setConnection('เชื่อมต่อข้อมูลแล้ว');
    return bookings;
  } catch (err) {
    if (!silent) {
      bookingsList.innerHTML = `<p class="empty">โหลดข้อมูลไม่สำเร็จ: ${escapeHtml(err.message)}</p>`;
      setConnection(`เชื่อมต่อไม่ได้: ${err.message}`, true);
    }
    throw err;
  }
}
function setConnection(text, error = false) {
  const el = document.getElementById('connStatus');
  if (el) { el.textContent = text; el.className = `status ${error ? 'error' : 'success'}`; }
}
function renderCalendar() {
  const y = currentDate.getFullYear(), m = currentDate.getMonth();
  const months = ['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'];
  currentMonthEl.textContent = `${months[m]} ${y + 543}`;
  const first = new Date(y, m, 1), last = new Date(y, m + 1, 0);
  const days = ['อา','จ','อ','พ','พฤ','ศ','ส'];
  let html = days.map(d => `<div class="calendar-header">${d}</div>`).join('');
  for (let i = 0; i < first.getDay(); i++) html += '<div class="calendar-day empty"></div>';
  const today = formatDate(new Date());
  for (let day = 1; day <= last.getDate(); day++) {
    const d = `${y}-${String(m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const has = bookings.some(b => bookingDate(b) === d);
    html += `<div class="calendar-day${has?' has-booking':''}${d===today?' today':''}${d===selectedDate?' selected':''}" data-date="${d}">${day}</div>`;
  }
  calendarGrid.innerHTML = html;
  calendarGrid.querySelectorAll('.calendar-day:not(.empty)').forEach(el => el.addEventListener('click', () => {
    selectedDate = el.dataset.date; dateInput.value = selectedDate; renderCalendar(); renderRoomAvailability(selectedDate); refreshTimeChoices();
  }));
}
function renderRoomAvailability(date) {
  selectedDateLabel.textContent = date || '';
  roomAvailability.innerHTML = ROOMS.map(room => {
    const items = bookings.filter(b => bookingDate(b) === date && field(b, 'Room', 'room') === room);
    const details = items.map(b => `<div class="meta">${escapeHtml(timeLabel(field(b,'StartTime','startTime')))}–${escapeHtml(timeLabel(field(b,'EndTime','endTime')))} ${escapeHtml(field(b,'BookerName','bookerName'))}</div>`).join('');
    return `<div class="room-card ${items.length?'booked':'available'}"><div class="room-name">${escapeHtml(room)}</div><div class="room-status">${items.length ? `จองแล้ว ${items.length} รายการ` : 'ว่าง'}</div>${details}</div>`;
  }).join('');
}
function renderBookingsList() {
  if (!bookings.length) { bookingsList.innerHTML = '<p class="empty">ยังไม่มีการจอง</p>'; return; }
  const sorted = [...bookings].sort((a,b) => (bookingDate(a)+field(a,'StartTime','startTime')).localeCompare(bookingDate(b)+field(b,'StartTime','startTime')));
  bookingsList.innerHTML = sorted.map(b => `<div class="booking-item"><span class="room-badge">${escapeHtml(field(b,'Room','room'))}</span><div class="details"><strong>${escapeHtml(field(b,'BookerName','bookerName'))}</strong><div class="meta">📅 ${escapeHtml(bookingDate(b))} &nbsp; ⏰ ${escapeHtml(timeLabel(field(b,'StartTime','startTime')))}–${escapeHtml(timeLabel(field(b,'EndTime','endTime')))}</div>${field(b,'Attendees','attendees')?`<div class="meta">👥 ${escapeHtml(field(b,'Attendees','attendees'))} คน</div>`:''}${field(b,'TargetGroup','targetGroup')?`<div class="meta">🎯 ${escapeHtml(field(b,'TargetGroup','targetGroup'))}</div>`:''}${field(b,'Equipment','equipment')?`<div class="meta">🔧 ${escapeHtml(field(b,'Equipment','equipment'))}</div>`:''}${field(b,'Purpose','purpose')?`<div class="meta">📝 ${escapeHtml(field(b,'Purpose','purpose'))}</div>`:''}<div class="meta">📞 ${escapeHtml(field(b,'Phone','phone') || 'ไม่ระบุ')}</div>${field(b,'Email','email')?`<div class="meta">✉️ ${escapeHtml(field(b,'Email','email'))}</div>`:''}${canEdit ? `<div class="booking-actions"><button type="button" class="btn btn-secondary btn-sm" data-action="edit" data-row="${Number(b.Row)}">✏️ แก้ไข</button><button type="button" class="btn btn-danger btn-sm" data-action="delete" data-row="${Number(b.Row)}">🗑️ ลบ</button></div>` : ''}</div></div>`).join('');
}
function signature(b) {
  return [bookingDate({Date:b.date}), b.room, timeLabel(b.startTime), timeLabel(b.endTime)].join('|').toLowerCase();
}
function signatureOf(b) {
  return signature({ date: bookingDate(b), room: field(b,'Room','room'), startTime: field(b,'StartTime','startTime'), endTime: field(b,'EndTime','endTime') });
}
function readBookingForm() {
  return {
    bookerName: document.getElementById('bookerName').value.trim(),
    email: document.getElementById('bookerEmail').value.trim(),
    phone: document.getElementById('phone').value.trim(),
    room: roomInput.value,
    date: dateInput.value,
    startTime: startTimeInput.value,
    endTime: endTimeInput.value,
    attendees: document.getElementById('attendees').value.trim(),
    targetGroup: document.getElementById('targetGroup').value.trim(),
    equipment: document.getElementById('equipment').value.trim(),
    purpose: document.getElementById('purpose').value.trim()
  };
}
function setValue(id, value) { const el = document.getElementById(id); if (el) el.value = value == null ? '' : value; }
function resetFormToAddMode() {
  editingRow = null;
  editingOriginal = null;
  submitBtn.textContent = 'จองห้องประชุม';
  if (cancelEditBtn) cancelEditBtn.hidden = true;
  bookingForm.reset();
  if (bookerEmailInput) bookerEmailInput.value = localStorage.getItem('userEmail') || '';
  if (bookerNameInput) bookerNameInput.value = localStorage.getItem('userName') || '';
  dateInput.value = selectedDate;
  selectedStart = null; selectedEnd = null;
  if (startTimeInput) startTimeInput.value = '';
  if (endTimeInput) endTimeInput.value = '';
  if (timeMsg) timeMsg.textContent = '';
  refreshTimeChoices();
}
async function sendToServer(payload) {
  const body = JSON.stringify(Object.assign({}, payload, { idToken: localStorage.getItem('googleCredential') || '' }));
  await fetch(API_URL, { method:'POST', mode:'no-cors', headers:{'Content-Type':'text/plain;charset=utf-8'}, body });
}
async function pollBookings(check) {
  const delays = [700, 1200, 1800, 2500, 3500, 5000, 7000];
  for (const delay of delays) {
    await new Promise(r => setTimeout(r, delay));
    try {
      const fresh = await jsonp(API_URL, 15000, localStorage.getItem('googleCredential') || '');
      if (!fresh?.success) continue;
      canEdit = fresh.canEdit === true;
      bookings = Array.isArray(fresh.bookings) ? fresh.bookings : [];
      renderCalendar(); renderRoomAvailability(dateInput.value || selectedDate); renderBookingsList(); refreshTimeChoices();
      if (check()) return true;
    } catch (err) { /* keep trying */ }
  }
  return false;
}
async function submitBooking() {
  const booking = readBookingForm();
  const s = timeToMinutes(booking.startTime), e = timeToMinutes(booking.endTime);
  if (!booking.date || !booking.room || !(s < e)) return showFormMessage('จองไม่สำเร็จ กรุณาตรวจสอบวัน ห้อง และเวลาเริ่ม/สิ้นสุดใหม่', true);
  if (currentRoomBookings().some(b => overlaps(s,e,b))) return showFormMessage('จองไม่สำเร็จ: ช่วงเวลานี้มีผู้จองแล้ว กรุณาตรวจสอบเวลาและเลือกเวลาใหม่', true);
  if (editingRow !== null) return submitEdit(booking);
  showFormMessage('กำลังตรวจสอบและบันทึก...');
  try {
    await sendToServer(Object.assign({ action:'add' }, booking));
    const target = signature(booking);
    const saved = await pollBookings(() => bookings.some(b => signatureOf(b) === target));
    if (saved) {
      showFormMessage('✅ จองสำเร็จ', false);
      selectedDate = booking.date;
      currentDate = new Date(`${selectedDate}T00:00:00`);
      resetFormToAddMode();
      renderCalendar(); renderRoomAvailability(selectedDate); refreshTimeChoices();
    } else {
      showFormMessage('❌ จองไม่สำเร็จ กรุณาตรวจสอบวัน ห้อง และเวลาการจองใหม่ แล้วลองอีกครั้ง', true);
    }
  } catch (err) {
    showFormMessage(`❌ ยืนยันผลการจองไม่ได้ กรุณาตรวจสอบรายการก่อนส่งซ้ำ และตรวจวัน ห้อง และเวลาการจองใหม่ (${err.message})`, true);
  }
}
async function submitEdit(booking) {
  const row = editingRow;
  const original = editingOriginal;
  if (!original) return showFormMessage('ไม่พบข้อมูลรายการเดิม กรุณากดแก้ไขใหม่', true);
  const target = signature(booking);
  showFormMessage('กำลังบันทึกการแก้ไข...');
  try {
    await sendToServer({ action:'update', row, original, booking });
    const saved = await pollBookings(() => bookings.some(b => signatureOf(b) === target));
    if (saved) {
      showFormMessage('✅ แก้ไขสำเร็จ', false);
      selectedDate = booking.date;
      currentDate = new Date(`${selectedDate}T00:00:00`);
      resetFormToAddMode();
      renderCalendar(); renderRoomAvailability(selectedDate); refreshTimeChoices();
    } else {
      const s = timeToMinutes(booking.startTime), e = timeToMinutes(booking.endTime);
      const clash = bookings.some(b => Number(b.Row) !== row && bookingDate(b) === booking.date && field(b,'Room','room') === booking.room && overlaps(s, e, b));
      showFormMessage(clash ? '❌ แก้ไขไม่สำเร็จ: ช่วงเวลานี้มีผู้จองแล้ว กรุณาเลือกเวลาใหม่' : '❌ แก้ไขไม่สำเร็จ กรุณาตรวจสอบวัน ห้อง และเวลา แล้วลองอีกครั้ง (หรือบัญชีนี้ไม่มีสิทธิ์แก้ไขชีต)', true);
    }
  } catch (err) {
    showFormMessage(`❌ แก้ไขไม่สำเร็จ (${err.message})`, true);
  }
}
function startEdit(row) {
  if (!canEdit) return;
  const b = bookings.find(x => Number(x.Row) === row);
  if (!b) return showFormMessage('ไม่พบรายการนี้ กรุณากดรีเฟรชแล้วลองใหม่', true);
  editingRow = row;
  const startTime = timeLabel(field(b,'StartTime','startTime'));
  const endTime = timeLabel(field(b,'EndTime','endTime'));
  editingOriginal = { date: bookingDate(b), room: field(b,'Room','room'), startTime, endTime };
  setValue('bookerName', field(b,'BookerName','bookerName'));
  setValue('bookerEmail', field(b,'Email','email'));
  setValue('phone', field(b,'Phone','phone'));
  setValue('attendees', field(b,'Attendees','attendees'));
  setValue('targetGroup', field(b,'TargetGroup','targetGroup'));
  setValue('equipment', field(b,'Equipment','equipment'));
  setValue('purpose', field(b,'Purpose','purpose'));
  roomInput.value = editingOriginal.room;
  selectedDate = editingOriginal.date;
  dateInput.value = selectedDate;
  currentDate = new Date(`${selectedDate}T00:00:00`);
  const s = timeToMinutes(startTime), e = timeToMinutes(endTime);
  selectedStart = s; selectedEnd = e;
  if (startTimeInput) startTimeInput.value = startTime;
  if (endTimeInput) endTimeInput.value = endTime;
  if (timeMsg) timeMsg.textContent = `${startTime} – ${endTime}`;
  submitBtn.textContent = '💾 บันทึกการแก้ไข';
  if (cancelEditBtn) cancelEditBtn.hidden = false;
  renderCalendar(); renderRoomAvailability(selectedDate); refreshTimeChoices();
  bookingForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
  showFormMessage(`กำลังแก้ไขรายการของ ${field(b,'BookerName','bookerName')} — แก้ข้อมูลแล้วกด “บันทึกการแก้ไข”`);
}
async function deleteBookingRow(row) {
  if (!canEdit) return;
  const b = bookings.find(x => Number(x.Row) === row);
  if (!b) return showFormMessage('ไม่พบรายการนี้ กรุณากดรีเฟรชแล้วลองใหม่', true);
  const start = timeLabel(field(b,'StartTime','startTime'));
  const end = timeLabel(field(b,'EndTime','endTime'));
  const label = `${field(b,'BookerName','bookerName')} — ${bookingDate(b)} ${start}–${end} (${field(b,'Room','room')})`;
  if (!window.confirm(`ต้องการลบรายการจองนี้หรือไม่?\n${label}`)) return;
  const original = { date: bookingDate(b), room: field(b,'Room','room'), startTime: start, endTime: end };
  const originalSignature = signatureOf(b);
  showFormMessage('กำลังลบรายการ...');
  try {
    await sendToServer({ action:'delete', row, original });
    const deleted = await pollBookings(() => !bookings.some(x => Number(x.Row) === row && signatureOf(x) === originalSignature));
    if (deleted) {
      if (editingRow === row) resetFormToAddMode();
      showFormMessage('✅ ลบรายการสำเร็จ', false);
    } else {
      showFormMessage('❌ ลบไม่สำเร็จ อาจไม่มีสิทธิ์แก้ไขชีต หรือรายการถูกเปลี่ยนแปลงแล้ว กรุณารีเฟรชแล้วลองใหม่', true);
    }
  } catch (err) {
    showFormMessage(`❌ ลบไม่สำเร็จ (${err.message})`, true);
  }
}
function showFormMessage(text, error = false) { formMsg.textContent = text; formMsg.className = `status ${error?'error':'success'}`; }

function autoRefresh() {
  if (document.hidden || bookingForm.contains(document.activeElement)) return;
  loadBookings({ silent: true }).then(() => refreshTimeChoices()).catch(() => {});
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) autoRefresh(); });
setInterval(autoRefresh, 60000);

dateInput.value = selectedDate;
renderCalendar(); renderRoomAvailability(selectedDate);
refreshTimeChoices();
loadBookings().catch(() => {});