const API_URL = 'https://lkwtutumvdzesuvesbwh.supabase.co/functions/v1/meeting-api';
const ROOMS = ['à¸«à¸­à¸›à¸£à¸°à¸Šà¸¸à¸¡ 1', 'à¸«à¸­à¸›à¸£à¸°à¸Šà¸¸à¸¡ 2', 'à¸«à¸­à¸›à¸£à¸°à¸Šà¸¸à¸¡ 3', 'à¸«à¸­à¸›à¸£à¸°à¸Šà¸¸à¸¡ SacredHeartAuditorium', 'à¸«à¸­à¸›à¸£à¸°à¸Šà¸¸à¸¡à¸­à¸·à¹ˆà¸™à¹†'];
let bookings = [];
let canEdit = false;
let editingRow = null;
let editingOriginal = null;
let currentDate = new Date();
let selectedDate = formatDate(new Date());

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
const startHour = document.getElementById('startHour');
const startMinute = document.getElementById('startMinute');
const endHour = document.getElementById('endHour');
const endMinute = document.getElementById('endMinute');
const submitBtn = bookingForm.querySelector('button[type="submit"]');
const cancelEditBtn = document.getElementById('cancelEdit');

const headerUserName = document.getElementById('headerUserName');
if (headerUserName) headerUserName.textContent = localStorage.getItem('userName') || '';
const adminLink = document.getElementById('adminLink');
if (adminLink && (localStorage.getItem('userEmail') || '').toLowerCase() === 'whatman@shc.ac.th') adminLink.style.display = 'inline-block';
const bookerEmailInput = document.getElementById('bookerEmail');
if (bookerEmailInput && localStorage.getItem('userEmail')) bookerEmailInput.value = localStorage.getItem('userEmail');
const bookerNameInput = document.getElementById('bookerName');
if (bookerNameInput && localStorage.getItem('userName')) bookerNameInput.value = localStorage.getItem('userName');
document.getElementById('headerSignOut')?.addEventListener('click', () => {
  if (window.__lineLeaving) return;
  ['userEmail', 'userName', 'userPicture', 'googleCredential', 'googleAccessToken', 'googleAccessTokenExpiry', 'supabaseAccessToken', 'supabaseRefreshToken', 'supabaseExpiresAt', 'isLoggedIn'].forEach(k => localStorage.removeItem(k));
  clearBookingCache(true);
  window.location.href = 'login.html';
});

bookingForm.addEventListener('submit', e => { e.preventDefault(); submitBooking(); });
refreshBtn.addEventListener('click', loadBookings);
bookingsList.addEventListener('click', e => {
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;
  const row = btn.dataset.row;
  if (btn.dataset.action === 'edit') startEdit(row);
  else if (btn.dataset.action === 'delete') deleteBookingRow(row);
});
cancelEditBtn?.addEventListener('click', () => { resetFormToAddMode(); showFormMessage('à¸¢à¸à¹€à¸¥à¸´à¸à¸à¸²à¸£à¹à¸à¹‰à¹„à¸‚à¹à¸¥à¹‰à¸§'); });
document.getElementById('prevMonth').addEventListener('click', () => { currentDate.setMonth(currentDate.getMonth() - 1); renderCalendar(); });
document.getElementById('nextMonth').addEventListener('click', () => { currentDate.setMonth(currentDate.getMonth() + 1); renderCalendar(); });
dateInput.addEventListener('change', () => { selectedDate = dateInput.value; renderCalendar(); renderRoomAvailability(selectedDate); refreshTimeChoices(); });
[roomInput, startHour, startMinute].forEach(el => el.addEventListener('change', refreshTimeChoices));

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
  return bookings.filter(b => bookingDate(b) === d && field(b, 'Room', 'room') === r && String(b.booking_id ?? b.Row ?? '') !== String(editingRow ?? ''));
}
function overlaps(start, end, b) {
  const bs = timeToMinutes(field(b, 'StartTime', 'start_time'));
  const be = timeToMinutes(field(b, 'EndTime', 'end_time'));
  return start < be && end > bs;
}
function refreshTimeChoices() {
  const booked = currentRoomBookings();
  const start = Number(startHour.value) * 60 + Number(startMinute.value);
  const starts = Array.from(startHour.options).flatMap(h => Array.from(startMinute.options).map(m => Number(h.value) * 60 + Number(m.value)));
  const ends = Array.from(endHour.options).flatMap(h => Array.from(endMinute.options).map(m => Number(h.value) * 60 + Number(m.value)));
  const allowedStart = starts.filter(t => !booked.some(b => overlaps(t, t + 15, b)));
  startHour.querySelectorAll('option').forEach(h => {
    h.disabled = !Array.from(startMinute.options).some(m => allowedStart.includes(Number(h.value) * 60 + Number(m.value)));
  });
  startMinute.querySelectorAll('option').forEach(m => {
    m.disabled = !allowedStart.includes(Number(startHour.value) * 60 + Number(m.value));
  });
  if (startHour.selectedOptions[0]?.disabled) {
    const first = allowedStart[0];
    if (first != null) { startHour.value = String(Math.floor(first / 60)).padStart(2,'0'); startMinute.value = String(first % 60).padStart(2,'0'); }
  } else if (startMinute.selectedOptions[0]?.disabled) {
    const first = allowedStart.find(t => Math.floor(t / 60) === Number(startHour.value));
    if (first != null) startMinute.value = String(first % 60).padStart(2,'0');
  }
  const chosenStart = Number(startHour.value) * 60 + Number(startMinute.value);
  const allowedEnd = ends.filter(t => t > chosenStart && !booked.some(b => overlaps(chosenStart, t, b)));
  endHour.querySelectorAll('option').forEach(h => {
    h.disabled = !Array.from(endMinute.options).some(m => allowedEnd.includes(Number(h.value) * 60 + Number(m.value)));
  });
  endMinute.querySelectorAll('option').forEach(m => {
    m.disabled = !allowedEnd.includes(Number(endHour.value) * 60 + Number(m.value));
  });
  if (endHour.selectedOptions[0]?.disabled || endMinute.selectedOptions[0]?.disabled) {
    const first = allowedEnd.find(t => Math.floor(t / 60) === Number(endHour.value)) ?? allowedEnd[0];
    if (first != null) { endHour.value = String(Math.floor(first / 60)).padStart(2,'0'); endMinute.value = String(first % 60).padStart(2,'0'); }
  }
}
async function apiToken() {
  return window.getApiToken ? window.getApiToken() : (localStorage.getItem('googleCredential') || '');
}
const BOOKING_CACHE_TTL = 45000;
function bookingCacheKey() {
  return 'bookingCache_' + (localStorage.getItem('userEmail') || '').toLowerCase();
}
function readBookingCache() {
  try {
    const raw = sessionStorage.getItem(bookingCacheKey());
    if (!raw) return null;
    const cached = JSON.parse(raw);
    if (!cached || !Array.isArray(cached.bookings) || cached.expiresAt < Date.now()) {
      sessionStorage.removeItem(bookingCacheKey());
      return null;
    }
    return cached;
  } catch (err) { return null; }
}
function writeBookingCache(list, editable) {
  try {
    sessionStorage.setItem(bookingCacheKey(), JSON.stringify({
      expiresAt: Date.now() + BOOKING_CACHE_TTL,
      bookings: list,
      canEdit: editable === true
    }));
  } catch (err) { /* storage full or blocked: cache is optional */ }
}
function clearBookingCache(broadcast) {
  try {
    Object.keys(sessionStorage).filter(k => k.indexOf('bookingCache_') === 0).forEach(k => sessionStorage.removeItem(k));
    if (broadcast === true) localStorage.setItem('bookingCacheVersion', String(Date.now()));
  } catch (err) { /* ignore */ }
}
async function supabaseRequest(action, payload) {
  const idToken = await apiToken();
  const body = JSON.stringify({ action, ...payload });
  const response = await fetch(API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${idToken}`,
    },
    body,
  });
  const result = await response.json();
  if (!response.ok) {
    const err = new Error(result.error?.message || 'Request failed');
    err.code = result.error?.code || 'UNKNOWN';
    throw err;
  }
  if (!result.ok) {
    const err = new Error(result.error?.message || 'Request failed');
    err.code = result.error?.code || 'UNKNOWN';
    throw err;
  }
  return result.data;
}
async function loadBookings(options = {}) {
  const silent = options.silent === true;
  const cached = silent ? null : readBookingCache();
  if (cached) {
    bookings = cached.bookings;
    canEdit = cached.canEdit === true && (localStorage.getItem('userEmail') || '').toLowerCase() === 'whatman@shc.ac.th';
    renderCalendar(); renderRoomAvailability(dateInput.value || selectedDate); renderBookingsList(); refreshTimeChoices();
    setConnection('à¹€à¸Šà¸·à¹ˆà¸­à¸¡à¸•à¹ˆà¸­à¹à¸¥à¹‰à¸§ â€¢ à¸à¸³à¸¥à¸±à¸‡à¸­à¸±à¸›à¹€à¸”à¸•...');
  } else if (!silent) {
    bookingsList.innerHTML = '<p class="empty">à¸à¸³à¸¥à¸±à¸‡à¹‚à¸«à¸¥à¸”...</p>';
    setConnection('à¸à¸³à¸¥à¸±à¸‡à¹€à¸Šà¸·à¹ˆà¸­à¸¡à¸•à¹ˆà¸­à¸à¸²à¸™à¸‚à¹‰à¸­à¸¡à¸¹à¸¥...');
  }
  try {
    const data = await supabaseRequest('list', {});
    bookings = Array.isArray(data) ? data : [];
    canEdit = (localStorage.getItem('userEmail') || '').toLowerCase() === 'whatman@shc.ac.th';
    writeBookingCache(bookings, canEdit);
    const bu = document.getElementById('bookingsUserName');
    if (bu) bu.textContent = localStorage.getItem('userName') || '';
    renderCalendar(); renderRoomAvailability(dateInput.value || selectedDate); renderBookingsList();
    if (!silent) refreshTimeChoices();
    setConnection('à¹€à¸Šà¸·à¹ˆà¸­à¸¡à¸•à¹ˆà¸­à¸‚à¹‰à¸­à¸¡à¸¹à¸¥à¹à¸¥à¹‰à¸§');
    return bookings;
  } catch (err) {
    if (!silent && cached) {
      setConnection('à¹à¸ªà¸”à¸‡à¸‚à¹‰à¸­à¸¡à¸¹à¸¥à¸¥à¹ˆà¸²à¸ªà¸¸à¸” â€¢ à¹€à¸Šà¸·à¹ˆà¸­à¸¡à¸•à¹ˆà¸­à¹„à¸¡à¹ˆà¹„à¸”à¹‰', true);
    } else if (!silent) {
      bookingsList.innerHTML = `<p class="empty">à¹‚à¸«à¸¥à¸”à¸‚à¹‰à¸­à¸¡à¸¹à¸¥à¹„à¸¡à¹ˆà¸ªà¸³à¹€à¸£à¹‡à¸ˆ: ${escapeHtml(err.message)}</p>`;
      setConnection(`à¹€à¸Šà¸·à¹ˆà¸­à¸¡à¸•à¹ˆà¸­à¹„à¸¡à¹ˆà¹„à¸”à¹‰: ${err.message}`, true);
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
  const months = ['à¸¡à¸à¸£à¸²à¸„à¸¡','à¸à¸¸à¸¡à¸ à¸²à¸žà¸±à¸™à¸˜à¹Œ','à¸¡à¸µà¸™à¸²à¸„à¸¡','à¹€à¸¡à¸©à¸²à¸¢à¸™','à¸žà¸¤à¸©à¸ à¸²à¸„à¸¡','à¸¡à¸´à¸–à¸¸à¸™à¸²à¸¢à¸™','à¸à¸£à¸à¸Žà¸²à¸„à¸¡','à¸ªà¸´à¸‡à¸«à¸²à¸„à¸¡','à¸à¸±à¸™à¸¢à¸²à¸¢à¸™','à¸•à¸¸à¸¥à¸²à¸„à¸¡','à¸žà¸¤à¸¨à¸ˆà¸´à¸à¸²à¸¢à¸™','à¸˜à¸±à¸™à¸§à¸²à¸„à¸¡'];
  currentMonthEl.textContent = `${months[m]} ${y + 543}`;
  const first = new Date(y, m, 1), last = new Date(y, m + 1, 0);
  const days = ['à¸­à¸²','à¸ˆ','à¸­','à¸ž','à¸žà¸¤','à¸¨','à¸ª'];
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
    const details = items.map(b => `<div class="room-booking-detail">â° ${escapeHtml(timeLabel(field(b,'StartTime','start_time')))}â€“${escapeHtml(timeLabel(field(b,'EndTime','end_time')))} &nbsp; ðŸ‘¤ ${escapeHtml(field(b,'BookerName','booker_name'))}</div>`).join('');
    return `<div class="room-card ${items.length?'booked':'available'}"><div class="room-name">${escapeHtml(room)}</div><div class="room-status">${items.length ? `à¸ˆà¸­à¸‡à¹à¸¥à¹‰à¸§ ${items.length} à¸£à¸²à¸¢à¸à¸²à¸£` : 'à¸§à¹ˆà¸²à¸‡'}</div>${details}</div>`;
  }).join('');
}
function renderBookingsList() {
  const userEmail = (localStorage.getItem('userEmail') || '').toLowerCase();
  const mine = bookings.filter(b => {
    const bEmail = (field(b, 'Email', 'email') || '').toLowerCase();
    return bEmail === userEmail;
  });
  if (!mine.length) { bookingsList.innerHTML = '<p class="empty">à¸¢à¸±à¸‡à¹„à¸¡à¹ˆà¸¡à¸µà¸à¸²à¸£à¸ˆà¸­à¸‡à¸‚à¸­à¸‡à¸„à¸¸à¸“</p>'; return; }
  const sorted = [...mine].sort((a,b) => (bookingDate(a)+field(a,'StartTime','start_time')).localeCompare(bookingDate(b)+field(b,'StartTime','start_time')));
  bookingsList.innerHTML = sorted.map(b => `<div class="booking-item"><span class="room-badge">${escapeHtml(field(b,'Room','room'))}</span><div class="details"><strong>${escapeHtml(field(b,'BookerName','booker_name'))}</strong><div class="meta">ðŸ“… ${escapeHtml(bookingDate(b))} &nbsp; â° ${escapeHtml(timeLabel(field(b,'StartTime','start_time')))}â€“${escapeHtml(timeLabel(field(b,'EndTime','end_time')))}</div>${field(b,'Attendees','attendees')?`<div class="meta">ðŸ‘¥ ${escapeHtml(field(b,'Attendees','attendees'))} à¸„à¸™</div>`:''}${field(b,'TargetGroup','target_group')?`<div class="meta">ðŸŽ¯ ${escapeHtml(field(b,'TargetGroup','target_group'))}</div>`:''}${field(b,'Equipment','equipment')?`<div class="meta">ðŸ”§ ${escapeHtml(field(b,'Equipment','equipment'))}</div>`:''}${field(b,'Purpose','purpose')?`<div class="meta">ðŸ“ ${escapeHtml(field(b,'Purpose','purpose'))}</div>`:''}<div class="meta">ðŸ“ž ${escapeHtml(field(b,'Phone','phone') || 'à¹„à¸¡à¹ˆà¸£à¸°à¸šà¸¸')}</div>${field(b,'Email','email')?`<div class="meta">âœ‰ï¸ ${escapeHtml(field(b,'Email','email'))}</div>`:''}<div class="booking-actions"><button type="button" class="btn btn-danger btn-sm" data-action="delete" data-row="${b.booking_id}">ðŸ—‘ï¸ à¸¥à¸š</button></div></div></div>`).join('');
}
function populateTimeSelects() {
  const hours = Array.from({length:24}, (_,h) => String(h).padStart(2,'0'));
  const minutes = Array.from({length: 60}, (_, m) => String(m).padStart(2, '0'));
  [startHour,endHour].forEach(sel => { sel.innerHTML = hours.map(h => `<option value="${h}">${h}</option>`).join(''); });
  [startMinute,endMinute].forEach(sel => { sel.innerHTML = minutes.map(m => `<option value="${m}">${m}</option>`).join(''); });
  startHour.value = '00'; startMinute.value = '00'; endHour.value = '23'; endMinute.value = '45';
}
function getTimeValue(h,m) { return document.getElementById(h).value + ':' + document.getElementById(m).value; }
function signature(b) {
  return [
    bookingDate({ Date: b.date ?? b.Date }),
    b.room ?? b.Room ?? '',
    timeLabel(b.startTime ?? b.start_time),
    timeLabel(b.endTime ?? b.end_time)
  ].join('|').toLowerCase();
}
function signatureOf(b) {
  return signature({ date: bookingDate(b), room: field(b,'Room','room'), startTime: field(b,'StartTime','start_time'), endTime: field(b,'EndTime','end_time') });
}
function readBookingForm() {
  return {
    booker_name: document.getElementById('bookerName').value.trim(),
    email: document.getElementById('bookerEmail').value.trim(),
    phone: document.getElementById('phone').value.trim(),
    room: roomInput.value,
    date: dateInput.value,
    start_time: getTimeValue('startHour','startMinute'),
    end_time: getTimeValue('endHour','endMinute'),
    attendees: document.getElementById('attendees').value.trim(),
    target_group: document.getElementById('targetGroup').value.trim(),
    equipment: document.getElementById('equipment').value.trim(),
    purpose: document.getElementById('purpose').value.trim()
  };
}
function setValue(id, value) { const el = document.getElementById(id); if (el) el.value = value == null ? '' : value; }
function setTimeSelects(start, end) {
  const s = String(start || '').split(':'), e = String(end || '').split(':');
  if (s[0]) startHour.value = s[0];
  if (s[1]) startMinute.value = s[1];
  if (e[0]) endHour.value = e[0];
  if (e[1]) endMinute.value = e[1];
}
function resetFormToAddMode() {
  editingRow = null;
  editingOriginal = null;
  submitBtn.textContent = 'à¸ˆà¸­à¸‡à¸«à¹‰à¸­à¸‡à¸›à¸£à¸°à¸Šà¸¸à¸¡';
  if (cancelEditBtn) cancelEditBtn.hidden = true;
  bookingForm.reset();
  if (bookerEmailInput) bookerEmailInput.value = localStorage.getItem('userEmail') || '';
  if (bookerNameInput) bookerNameInput.value = localStorage.getItem('userName') || '';
  dateInput.value = selectedDate;
  populateTimeSelects();
  refreshTimeChoices();
}
async function submitBooking() {
  const booking = readBookingForm();
  const s = timeToMinutes(booking.start_time), e = timeToMinutes(booking.end_time);
  if (!booking.date || !booking.room || !(s < e)) return showFormMessage('à¸ˆà¸­à¸‡à¹„à¸¡à¹ˆà¸ªà¸³à¹€à¸£à¹‡à¸ˆ à¸à¸£à¸¸à¸“à¸²à¸•à¸£à¸§à¸ˆà¸ªà¸­à¸šà¸§à¸±à¸™ à¸«à¹‰à¸­à¸‡ à¹à¸¥à¸°à¹€à¸§à¸¥à¸²à¹€à¸£à¸´à¹ˆà¸¡/à¸ªà¸´à¹‰à¸™à¸ªà¸¸à¸”à¹ƒà¸«à¸¡à¹ˆ', true);
  if (currentRoomBookings().some(b => overlaps(s,e,b))) return showFormMessage('à¸ˆà¸­à¸‡à¹„à¸¡à¹ˆà¸ªà¸³à¹€à¸£à¹‡à¸ˆ: à¸Šà¹ˆà¸§à¸‡à¹€à¸§à¸¥à¸²à¸™à¸µà¹‰à¸¡à¸µà¸œà¸¹à¹‰à¸ˆà¸­à¸‡à¹à¸¥à¹‰à¸§ à¸à¸£à¸¸à¸“à¸²à¸•à¸£à¸§à¸ˆà¸ªà¸­à¸šà¹€à¸§à¸¥à¸²à¹à¸¥à¸°à¹€à¸¥à¸·à¸­à¸à¹€à¸§à¸¥à¸²à¹ƒà¸«à¸¡à¹ˆ', true);
  if (editingRow !== null) return submitEdit(booking);
  showFormMessage('à¸à¸³à¸¥à¸±à¸‡à¸•à¸£à¸§à¸ˆà¸ªà¸­à¸šà¹à¸¥à¸°à¸šà¸±à¸™à¸—à¸¶à¸...');
  try {
    const created = await supabaseRequest('create', { payload: booking });
    const target = signature(booking);
    const saved = await pollBookings(() => bookings.some(b => signatureOf(b) === target));
    if (saved) {
      showFormMessage('âœ… à¸ˆà¸­à¸‡à¸ªà¸³à¹€à¸£à¹‡à¸ˆ', false);
      selectedDate = booking.date;
      currentDate = new Date(`${selectedDate}T00:00:00`);
      resetFormToAddMode();
      renderCalendar(); renderRoomAvailability(selectedDate); refreshTimeChoices();
    } else {
      showFormMessage('âŒ à¸ˆà¸­à¸‡à¹„à¸¡à¹ˆà¸ªà¸³à¹€à¸£à¹‡à¸ˆ à¸à¸£à¸¸à¸“à¸²à¸•à¸£à¸§à¸ˆà¸ªà¸­à¸šà¸§à¸±à¸™ à¸«à¹‰à¸­à¸‡ à¹à¸¥à¸°à¹€à¸§à¸¥à¸²à¸à¸²à¸£à¸ˆà¸­à¸‡à¹ƒà¸«à¸¡à¹ˆ à¹à¸¥à¹‰à¸§à¸¥à¸­à¸‡à¸­à¸µà¸à¸„à¸£à¸±à¹‰à¸‡', true);
    }
  } catch (err) {
    if (err.code === 'SLOT_CONFLICT') {
      showFormMessage('âŒ à¸ˆà¸­à¸‡à¹„à¸¡à¹ˆà¸ªà¸³à¹€à¸£à¹‡à¸ˆ: à¸Šà¹ˆà¸§à¸‡à¹€à¸§à¸¥à¸²à¸™à¸µà¹‰à¸¡à¸µà¸œà¸¹à¹‰à¸ˆà¸­à¸‡à¹à¸¥à¹‰à¸§ à¸à¸£à¸¸à¸“à¸²à¹€à¸¥à¸·à¸­à¸à¹€à¸§à¸¥à¸²à¸­à¸·à¹ˆà¸™', true);
    } else if (err.message === 'SESSION_EXPIRED') {
      showFormMessage('âŒ à¹€à¸‹à¸ªà¸Šà¸±à¸™à¸«à¸¡à¸”à¸­à¸²à¸¢à¸¸ à¸à¸£à¸¸à¸“à¸²à¹€à¸‚à¹‰à¸²à¸ªà¸¹à¹ˆà¸£à¸°à¸šà¸šà¹ƒà¸«à¸¡à¹ˆ', true);
    } else {
      showFormMessage(`âŒ à¸¢à¸·à¸™à¸¢à¸±à¸™à¸œà¸¥à¸à¸²à¸£à¸ˆà¸­à¸‡à¹„à¸¡à¹ˆà¹„à¸”à¹‰ à¸à¸£à¸¸à¸“à¸²à¸•à¸£à¸§à¸ˆà¸ªà¸­à¸šà¸£à¸²à¸¢à¸à¸²à¸£à¸à¹ˆà¸­à¸™à¸ªà¹ˆà¸‡à¸‹à¹‰à¸³ (${err.message})`, true);
    }
  }
}
async function submitEdit(booking) {
  const row = editingRow;
  const original = editingOriginal;
  if (!original) return showFormMessage('à¹„à¸¡à¹ˆà¸žà¸šà¸‚à¹‰à¸­à¸¡à¸¹à¸¥à¸£à¸²à¸¢à¸à¸²à¸£à¹€à¸”à¸´à¸¡ à¸à¸£à¸¸à¸“à¸²à¸à¸”à¹à¸à¹‰à¹„à¸‚à¹ƒà¸«à¸¡à¹ˆ', true);
  const target = signature(booking);
  showFormMessage('à¸à¸³à¸¥à¸±à¸‡à¸šà¸±à¸™à¸—à¸¶à¸à¸à¸²à¸£à¹à¸à¹‰à¹„à¸‚...');
  try {
    const updated = await supabaseRequest('update', {
      id: row,
      expected_version: original.version,
      updates: booking
    });
    const saved = await pollBookings(() => bookings.some(b => signatureOf(b) === target));
    if (saved) {
      showFormMessage('âœ… à¹à¸à¹‰à¹„à¸‚à¸ªà¸³à¹€à¸£à¹‡à¸ˆ', false);
      selectedDate = booking.date;
      currentDate = new Date(`${selectedDate}T00:00:00`);
      resetFormToAddMode();
      renderCalendar(); renderRoomAvailability(selectedDate); refreshTimeChoices();
    } else {
      showFormMessage('âŒ à¹à¸à¹‰à¹„à¸‚à¹„à¸¡à¹ˆà¸ªà¸³à¹€à¸£à¹‡à¸ˆ à¸à¸£à¸¸à¸“à¸²à¸•à¸£à¸§à¸ˆà¸ªà¸­à¸šà¸§à¸±à¸™ à¸«à¹‰à¸­à¸‡ à¹à¸¥à¸°à¹€à¸§à¸¥à¸² à¹à¸¥à¹‰à¸§à¸¥à¸­à¸‡à¸­à¸µà¸à¸„à¸£à¸±à¹‰à¸‡', true);
    }
  } catch (err) {
    if (err.code === 'VERSION_CONFLICT') {
      showFormMessage('âŒ à¹à¸à¹‰à¹„à¸‚à¹„à¸¡à¹ˆà¸ªà¸³à¹€à¸£à¹‡à¸ˆ: à¸‚à¹‰à¸­à¸¡à¸¹à¸¥à¸–à¸¹à¸à¹à¸à¹‰à¹„à¸‚à¹‚à¸”à¸¢à¸œà¸¹à¹‰à¹ƒà¸Šà¹‰à¸­à¸·à¹ˆà¸™ à¸à¸£à¸¸à¸“à¸²à¸£à¸µà¹€à¸Ÿà¸£à¸Š', true);
    } else if (err.code === 'SLOT_CONFLICT') {
      showFormMessage('âŒ à¹à¸à¹‰à¹„à¸‚à¹„à¸¡à¹ˆà¸ªà¸³à¹€à¸£à¹‡à¸ˆ: à¸Šà¹ˆà¸§à¸‡à¹€à¸§à¸¥à¸²à¸™à¸µà¹‰à¸¡à¸µà¸œà¸¹à¹‰à¸ˆà¸­à¸‡à¹à¸¥à¹‰à¸§', true);
    } else if (err.message === 'SESSION_EXPIRED') {
      showFormMessage('âŒ à¹€à¸‹à¸ªà¸Šà¸±à¸™à¸«à¸¡à¸”à¸­à¸²à¸¢à¸¸ à¸à¸£à¸¸à¸“à¸²à¹€à¸‚à¹‰à¸²à¸ªà¸¹à¹ˆà¸£à¸°à¸šà¸šà¹ƒà¸«à¸¡à¹ˆ', true);
    } else {
      showFormMessage(`âŒ à¹à¸à¹‰à¹„à¸‚à¹„à¸¡à¹ˆà¸ªà¸³à¹€à¸£à¹‡à¸ˆ (${err.message})`, true);
    }
  }
}
function startEdit(row) {
  const b = bookings.find(x => x.booking_id === row);
  if (!b) return showFormMessage('à¹„à¸¡à¹ˆà¸žà¸šà¸£à¸²à¸¢à¸à¸²à¸£à¸™à¸µà¹‰ à¸à¸£à¸¸à¸“à¸²à¸à¸”à¸£à¸µà¹€à¸Ÿà¸£à¸Šà¹à¸¥à¹‰à¸§à¸¥à¸­à¸‡à¹ƒà¸«à¸¡à¹ˆ', true);
  editingRow = row;
  editingOriginal = {
    version: b.version,
    date: bookingDate(b),
    room: field(b,'Room','room'),
    start_time: timeLabel(field(b,'StartTime','start_time')),
    end_time: timeLabel(field(b,'EndTime','end_time')),
  };
  setValue('bookerName', field(b,'BookerName','booker_name'));
  setValue('bookerEmail', field(b,'Email','email'));
  setValue('phone', field(b,'Phone','phone'));
  setValue('attendees', field(b,'Attendees','attendees'));
  setValue('targetGroup', field(b,'TargetGroup','target_group'));
  setValue('equipment', field(b,'Equipment','equipment'));
  setValue('purpose', field(b,'Purpose','purpose'));
  roomInput.value = editingOriginal.room;
  selectedDate = editingOriginal.date;
  dateInput.value = selectedDate;
  currentDate = new Date(`${selectedDate}T00:00:00`);
  setTimeSelects(editingOriginal.start_time, editingOriginal.end_time);
  submitBtn.textContent = 'ðŸ’¾ à¸šà¸±à¸™à¸—à¸¶à¸à¸à¸²à¸£à¹à¸à¹‰à¹„à¸‚';
  if (cancelEditBtn) cancelEditBtn.hidden = false;
  renderCalendar(); renderRoomAvailability(selectedDate); refreshTimeChoices();
  bookingForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
  showFormMessage(`à¸à¸³à¸¥à¸±à¸‡à¹à¸à¹‰à¹„à¸‚à¸£à¸²à¸¢à¸à¸²à¸£à¸‚à¸­à¸‡ ${field(b,'BookerName','booker_name')} â€” à¹à¸à¹‰à¸‚à¹‰à¸­à¸¡à¸¹à¸¥à¹à¸¥à¹‰à¸§à¸à¸” â€œà¸šà¸±à¸™à¸—à¸¶à¸à¸à¸²à¸£à¹à¸à¹‰à¹„à¸‚â€`);
}
async function deleteBookingRow(row) {
  const b = bookings.find(x => x.booking_id === row);
  if (!b) return showFormMessage('à¹„à¸¡à¹ˆà¸žà¸šà¸£à¸²à¸¢à¸à¸²à¸£à¸™à¸µà¹‰ à¸à¸£à¸¸à¸“à¸²à¸à¸”à¸£à¸µà¹€à¸Ÿà¸£à¸Šà¹à¸¥à¹‰à¸§à¸¥à¸­à¸‡à¹ƒà¸«à¸¡à¹ˆ', true);
  const userEmail = (localStorage.getItem('userEmail') || '').toLowerCase();
  const isOwner = (field(b, 'Email', 'email') || '').toLowerCase() === userEmail;
  const isAdmin = userEmail === 'whatman@shc.ac.th';
  if (!isOwner && !isAdmin) return showFormMessage('à¹„à¸¡à¹ˆà¸¡à¸µà¸ªà¸´à¸—à¸˜à¸´à¹Œà¸¥à¸šà¸£à¸²à¸¢à¸à¸²à¸£à¸™à¸µà¹‰', true);
  const start = timeLabel(field(b,'StartTime','start_time'));
  const end = timeLabel(field(b,'EndTime','end_time'));
  const label = `${field(b,'BookerName','booker_name')} â€” ${bookingDate(b)} ${start}â€“${end} (${field(b,'Room','room')})`;
  if (!window.confirm(`à¸•à¹‰à¸­à¸‡à¸à¸²à¸£à¸¥à¸šà¸£à¸²à¸¢à¸à¸²à¸£à¸ˆà¸­à¸‡à¸™à¸µà¹‰à¸«à¸£à¸·à¸­à¹„à¸¡à¹ˆ?\n${label}`)) return;
  const original = { version: b.version };
  showFormMessage('à¸à¸³à¸¥à¸±à¸‡à¸¥à¸šà¸£à¸²à¸¢à¸à¸²à¸£...');
  try {
    await supabaseRequest('delete', { id: row, expected_version: b.version });
    const deleted = await pollBookings(() => !bookings.some(x => x.booking_id === row));
    if (deleted) {
      if (editingRow === row) resetFormToAddMode();
      showFormMessage('âœ… à¸¥à¸šà¸£à¸²à¸¢à¸à¸²à¸£à¸ªà¸³à¹€à¸£à¹‡à¸ˆ', false);
    } else {
      showFormMessage('âŒ à¸¥à¸šà¹„à¸¡à¹ˆà¸ªà¸³à¹€à¸£à¹‡à¸ˆ à¸à¸£à¸¸à¸“à¸²à¸£à¸µà¹€à¸Ÿà¸£à¸Šà¹à¸¥à¹‰à¸§à¸¥à¸­à¸‡à¹ƒà¸«à¸¡à¹ˆ', true);
    }
  } catch (err) {
    if (err.code === 'VERSION_CONFLICT') {
      showFormMessage('âŒ à¸¥à¸šà¹„à¸¡à¹ˆà¸ªà¸³à¹€à¸£à¹‡à¸ˆ: à¸‚à¹‰à¸­à¸¡à¸¹à¸¥à¸–à¸¹à¸à¹à¸à¹‰à¹„à¸‚à¹‚à¸”à¸¢à¸œà¸¹à¹‰à¹ƒà¸Šà¹‰à¸­à¸·à¹ˆà¸™ à¸à¸£à¸¸à¸“à¸²à¸£à¸µà¹€à¸Ÿà¸£à¸Š', true);
    } else {
      showFormMessage(`âŒ à¸¥à¸šà¹„à¸¡à¹ˆà¸ªà¸³à¹€à¸£à¹‡à¸ˆ (${err.message})`, true);
    }
  }
}
async function pollBookings(check) {
  clearBookingCache(true);
  const delays = [400, 900, 1800];
  for (const delay of delays) {
    await new Promise(r => setTimeout(r, delay));
    try {
      const fresh = await supabaseRequest('list', {});
      if (!Array.isArray(fresh)) continue;
      bookings = fresh;
      canEdit = (localStorage.getItem('userEmail') || '').toLowerCase() === 'whatman@shc.ac.th';
      writeBookingCache(bookings, canEdit);
      renderCalendar(); renderRoomAvailability(dateInput.value || selectedDate); renderBookingsList(); refreshTimeChoices();
      if (check()) return true;
    } catch (err) { /* keep trying */ }
  }
  return false;
}
function showFormMessage(text, error = false) { formMsg.textContent = text; formMsg.className = `status ${error?'error':'success'}`; }

function autoRefresh() {
  if (document.hidden || bookingForm.contains(document.activeElement)) return;
  loadBookings({ silent: true }).then(() => refreshTimeChoices()).catch(() => {});
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) autoRefresh(); });
window.addEventListener('storage', e => {
  if (e.key === 'bookingCacheVersion') {
    clearBookingCache(false);
    loadBookings({ silent: true }).catch(() => {});
  }
});
setInterval(autoRefresh, 5 * 60 * 1000);

dateInput.value = selectedDate;
populateTimeSelects();
renderCalendar(); renderRoomAvailability(selectedDate);
loadBookings().catch(() => {});