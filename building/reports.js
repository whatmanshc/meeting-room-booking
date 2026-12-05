/* Building repair reports (admin-only). Read-only: uses building-api list/me/get_audit. */
(function () {
  'use strict';

  var SUPABASE_URL = 'https://lkwtutumvdzesuvesbwh.supabase.co';
  var SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imxrd3R1dHVtdmR6ZXN1dmVzYndoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxNTYwMDEsImV4cCI6MjExMTczMjAwMX0.cELDAyEkCP0wATWCLMQdzlhba-92UgoVxGZNtdgOBGE';
    var API_URL = SUPABASE_URL + '/functions/v1/building-api';
  // Read-only report. Uses building-api action "list" (and "me" for access check).
  // Audit per request is N+1 and optional; omitted in v1 per brief (assignee empty, most rows test data).
  var KEYS = {
    access: 'building.supabaseAccessToken',
    refresh: 'building.supabaseRefreshToken',
    expires: 'building.supabaseExpiresAt',
    email: 'building.userEmail',
    name: 'building.userName',
    picture: 'building.userPicture',
    logged: 'building.isLoggedIn'
  };
  var refreshInFlight = null;
  var ALL = [];
  var AUDIT = {}; // request_id -> events[]

  function $(id) { return document.getElementById(id); }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmtDate(v) {
    if (!v) return '';
    var d = new Date(v);
    if (isNaN(d.getTime())) return String(v);
    return d.toLocaleString('th-TH', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }
  function fmtDateOnly(v) {
    if (!v) return '';
    var d = new Date(v);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  function isoDate(v) {
    if (!v) return '';
    var d = new Date(v);
    if (isNaN(d.getTime())) return '';
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var da = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + da;
  }
  function isoTime(v) {
    if (!v) return '';
    var d = new Date(v);
    if (isNaN(d.getTime())) return '';
    var hh = String(d.getHours()).padStart(2, '0');
    var mm = String(d.getMinutes()).padStart(2, '0');
    return hh + ':' + mm;
  }
  function isoDateTime(v) {
    var d = isoDate(v); var t = isoTime(v);
    if (!d) return '';
    return t ? (d + ' ' + t) : d;
  }
  function dayKey(v) {
    if (!v) return '';
    var d = new Date(v);
    if (isNaN(d.getTime())) return '';
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var da = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + da;
  }
  function statusOf(r) { return String((r && (r.status || r.Status)) || '').trim(); }
  function norm(s) { return String(s || '').trim().toLowerCase(); }
  // status groups (consistent across cards/table/overdue/avg)
  var DONE = { 'เสร็จ':1, 'เรียบร้อย':1, 'ไม่เรียบร้อย':1 };
  var OPEN = { 'รับเรื่อง':1 };
  var PROGRESS = { 'กำลังซ่อม':1, 'ตรวจสอบ':1 };
  var PENDING = { 'รับเรื่อง':1, 'ตรวจสอบ':1, 'กำลังซ่อม':1, 'รออะไหล่':1, 'รออะไหล่/ข้อมูล':1, 'รอเคลม':1, 'รอเบิก':1 };
  var CANCELLED = { 'ยกเลิก':1 };
  function isDone(s) { return !!DONE[s]; }
  function isOpen(s) { return !!OPEN[s]; }
  function isProgress(s) { return !!PROGRESS[s]; }
  function isPending(s) { return !!PENDING[s]; }
  function isCancelled(s) { return !!CANCELLED[s]; }
  function isClosed(s) { return isDone(s) || isCancelled(s); }
  function statusBucket(s) {
    if (isDone(s)) return 'done';
    if (isOpen(s)) return 'open';
    if (isProgress(s)) return 'progress';
    if (isCancelled(s)) return 'cancelled';
    if (isPending(s)) return 'pending';
    return 'other';
  }

  function setConn(msg, err) {
    var el = $('connStatus');
    if (!el) return;
    el.textContent = msg || '';
    el.className = 'status ' + (err ? 'err' : (msg ? 'ok' : ''));
  }

  function clearSession() {
    Object.keys(KEYS).forEach(function (k) { try { localStorage.removeItem(KEYS[k]); } catch (e) {} });
  }
  function hasSession() {
    try { return localStorage.getItem(KEYS.logged) === 'true' && !!(localStorage.getItem(KEYS.access) || localStorage.getItem(KEYS.refresh)); }
    catch (e) { return false; }
  }
  function storeSession(session, profile) {
    try {
      if (session && session.access_token) localStorage.setItem(KEYS.access, session.access_token);
      if (session && session.refresh_token) localStorage.setItem(KEYS.refresh, session.refresh_token);
      // keep ms like building/app.js (Date.now() + expires_in*1000)
      var expiresIn = Number(session && (session.expires_in || session.expiresIn) || 3600);
      var expiresAtMs = Date.now() + (expiresIn * 1000);
      localStorage.setItem(KEYS.expires, String(expiresAtMs));
      if (profile && profile.email) localStorage.setItem(KEYS.email, profile.email);
      if (profile && (profile.name || profile.full_name)) localStorage.setItem(KEYS.name, profile.name || profile.full_name);
      if (profile && (profile.picture || profile.avatar_url)) localStorage.setItem(KEYS.picture, profile.picture || profile.avatar_url);
      localStorage.setItem(KEYS.logged, 'true');
    } catch (e) {}
  }
  async function refreshAccessToken() {
    var refreshToken = '';
    try { refreshToken = localStorage.getItem(KEYS.refresh) || ''; } catch (e) { refreshToken = ''; }
    if (!refreshToken) throw new Error('NO_REFRESH_TOKEN');
    var res = await fetch(SUPABASE_URL + '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
      body: JSON.stringify({ refresh_token: refreshToken })
    });
    var payload = null;
    try { payload = await res.json(); } catch (e) { payload = null; }
    if (!res.ok || !payload || !payload.access_token) {
      clearSession();
      throw new Error((payload && (payload.error_description || payload.msg || payload.error)) || 'REFRESH_FAILED');
    }
    storeSession(payload, payload.user || null);
    return payload.access_token;
  }
  async function getApiToken() {
    var access = '';
    var expiresAt = 0;
    try {
      access = localStorage.getItem(KEYS.access) || '';
      expiresAt = Number(localStorage.getItem(KEYS.expires) || '0');
    } catch (e) { access = ''; expiresAt = 0; }
    // expiresAt stored as ms (same as building/app.js)
    var now = Date.now();
    // tolerate legacy seconds value if present
    if (expiresAt > 0 && expiresAt < 1000000000000) expiresAt = expiresAt * 1000;
    if (access && expiresAt > now + 60000) return access;
    if (!refreshInFlight) refreshInFlight = refreshAccessToken().finally(function () { refreshInFlight = null; });
    return refreshInFlight;
  }
  async function api(action, extra) {
    var token = await getApiToken();
    var body = Object.assign({ action: action }, extra || {});
    var res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify(body)
    });
    var payload = null;
    try { payload = await res.json(); } catch (e) { payload = null; }
    if (!res.ok || !payload || payload.ok === false) {
      var info = (payload && payload.error) || {};
      var err = new Error(info.message || ('HTTP ' + res.status));
      err.code = info.code || ('HTTP_' + res.status);
      err.status = res.status;
      throw err;
    }
    return payload.data;
  }

  function showLogin() {
    $('loginView').classList.remove('hidden');
    $('deniedView').classList.add('hidden');
    $('reportView').classList.add('hidden');
    $('headerSignOut').classList.add('hidden');
  }
  function showDenied() {
    $('loginView').classList.add('hidden');
    $('deniedView').classList.remove('hidden');
    $('reportView').classList.add('hidden');
    $('headerSignOut').classList.remove('hidden');
  }
  function showReport() {
    $('loginView').classList.add('hidden');
    $('deniedView').classList.add('hidden');
    $('reportView').classList.remove('hidden');
    $('headerSignOut').classList.remove('hidden');
  }

  function unique(values) {
    var seen = {};
    var out = [];
    values.forEach(function (v) {
      var s = String(v || '').trim();
      if (!s || seen[s]) return;
      seen[s] = true;
      out.push(s);
    });
    return out.sort(function (a, b) { return a.localeCompare(b, 'th'); });
  }

  function fillSelect(id, values, keep) {
    var sel = $(id);
    var current = keep ? sel.value : '';
    var first = sel.options[0];
    sel.innerHTML = '';
    sel.appendChild(first);
    values.forEach(function (v) {
      var o = document.createElement('option');
      o.value = v;
      o.textContent = v;
      sel.appendChild(o);
    });
    if (current && values.indexOf(current) >= 0) sel.value = current;
  }

  function getFilters() {
    return {
      from: $('fFrom').value || '',
      to: $('fTo').value || '',
      status: $('fStatus').value || '',
      building: $('fBuilding').value || '',
      category: $('fCategory').value || '',
      urgency: $('fUrgency').value || '',
      q: norm($('fQ').value || '')
    };
  }

  function matchRow(r, f) {
    var d = dayKey(r.created_at);
    if (f.from && (!d || d < f.from)) return false;
    if (f.to && (!d || d > f.to)) return false;
    if (f.status && statusOf(r) !== f.status) return false;
    if (f.building && String(r.building || '').trim() !== f.building) return false;
    if (f.category && String(r.category || '').trim() !== f.category) return false;
    if (f.urgency && String(r.urgency || '').trim() !== f.urgency) return false;
    if (f.q) {
      var hay = [r.request_id, r.requester_name, r.requester_email, r.phone, r.building, r.floor, r.room, r.location, r.category, r.item, r.detail, r.urgency, r.status].map(function (v) { return norm(v); }).join(' ');
      if (hay.indexOf(f.q) < 0) return false;
    }
    return true;
  }

  function closedAt(r) {
    var evs = AUDIT[r.request_id] || [];
    for (var i = evs.length - 1; i >= 0; i--) {
      var s = String((evs[i] && (evs[i].to_status || evs[i].status)) || '').trim();
      if (isClosed(s)) return evs[i].created_at || evs[i].changed_at || null;
    }
    if (isClosed(statusOf(r))) return r.updated_at || null;
    return null;
  }

  function durationDays(r) {
    var start = r.created_at ? new Date(r.created_at).getTime() : NaN;
    var endS = closedAt(r);
    var end = endS ? new Date(endS).getTime() : NaN;
    if (!isFinite(start) || !isFinite(end) || end < start) return null;
    return (end - start) / 86400000;
  }

  function overdueCount(rows) {
    var now = Date.now();
    var n = 0;
    rows.forEach(function (r) {
      var s = statusOf(r);
      if (isClosed(s)) return; // only open/pending jobs count as overdue
      var t = r.created_at ? new Date(r.created_at).getTime() : NaN;
      if (isFinite(t) && (now - t) > 7 * 86400000) n += 1;
    });
    return n;
  }

  function avgRepairDays(rows) {
    var sum = 0, n = 0;
    rows.forEach(function (r) {
      if (!isDone(statusOf(r))) return;
      var d = durationDays(r);
      if (d == null) return;
      sum += d; n += 1;
    });
    if (!n) return null;
    return sum / n;
  }

  function groupBy(rows, keyFn) {
    var map = {};
    rows.forEach(function (r) {
      var k = String(keyFn(r) || '(ไม่ระบุ)').trim() || '(ไม่ระบุ)';
      if (!map[k]) map[k] = { name: k, total: 0, pending: 0, done: 0 };
      map[k].total += 1;
      var s = statusOf(r);
      if (isDone(s)) map[k].done += 1;
      else if (!isClosed(s)) map[k].pending += 1; // pending = not closed
    });
    return Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) {
      if (b.total !== a.total) return b.total - a.total;
      return a.name.localeCompare(b.name, 'th');
    });
  }

  function renderGroup(tableId, rows, cols) {
    var tbody = $(tableId);
    if (!rows.length) { tbody.innerHTML = '<tr><td colspan="' + cols + '" class="muted">ไม่มีข้อมูล</td></tr>'; return; }
    tbody.innerHTML = rows.map(function (r) {
      if (cols === 4) return '<tr><td>' + esc(r.name) + '</td><td>' + r.total + '</td><td>' + r.pending + '</td><td>' + r.done + '</td></tr>';
      return '<tr><td>' + esc(r.name) + '</td><td>' + r.total + '</td></tr>';
    }).join('');
  }

  function pill(status) {
    var cls = isDone(status) ? 'pill-done' : (isProgress(status) ? 'pill-progress' : (isOpen(status) ? 'pill-open' : 'pill-other'));
    return '<span class="pill ' + cls + '">' + esc(status || '-') + '</span>';
  }

  function render() {
    var f = getFilters();
    var rows = ALL.filter(function (r) { return matchRow(r, f); }).sort(function (a, b) {
      return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
    });

    var total = rows.length;
    var open = 0, progress = 0, done = 0, cancelled = 0, other = 0;
    rows.forEach(function (r) {
      var b = statusBucket(statusOf(r));
      if (b === 'done') done++;
      else if (b === 'progress') progress++;
      else if (b === 'open') open++;
      else if (b === 'cancelled') cancelled++;
      else other++; // pending-other (รออะไหล่/รอเคลม/รอเบิก) + unknown
    });
    var otherCount = total - open - progress - done; // cancelled + pending-other + unknown
    $('sumTotal').textContent = String(total);
    $('sumOpen').textContent = String(open);
    $('sumProgress').textContent = String(progress);
    $('sumDone').textContent = String(done);
    $('sumOther').textContent = String(otherCount);
    $('sumOverdue').textContent = String(overdueCount(rows));
    var avg = avgRepairDays(rows);
    $('sumAvg').textContent = avg == null ? '-' : avg.toFixed(1);

    renderGroup('byBuilding', groupBy(rows, function (r) { return r.building; }), 4);
    renderGroup('byCategory', groupBy(rows, function (r) { return r.category; }), 4);
    renderGroup('byUrgency', groupBy(rows, function (r) { return r.urgency; }).map(function (g) { return { name: g.name, total: g.total }; }), 2);

    $('tableCount').textContent = 'แสดง ' + rows.length + ' รายการ';
    var meta = ['ข้อมูล ณ ' + fmtDate(new Date().toISOString())];
    if (f.from || f.to) meta.push('ช่วงวันที่ ' + (f.from || '...') + ' ถึง ' + (f.to || '...'));
    $('reportMeta').textContent = meta.join(' · ');

    var tbody = $('reportRows');
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="18" class="muted">ไม่พบข้อมูลตามตัวกรอง</td></tr>';
      return;
    }
    tbody.innerHTML = rows.map(function (r) {
      var close = closedAt(r);
      var dur = durationDays(r);
      return '<tr>' +
        '<td>' + esc(r.request_id || r.id || '') + '</td>' +
        '<td>' + esc(fmtDate(r.created_at)) + '</td>' +
        '<td>' + esc(r.requester_name || '') + '</td>' +
        '<td>' + esc(r.requester_email || '') + '</td>' +
        '<td>' + esc(r.phone || '') + '</td>' +
        '<td>' + esc(r.building || '') + '</td>' +
        '<td>' + esc(r.floor || '') + '</td>' +
        '<td>' + esc(r.room || r.location || '') + '</td>' +
        '<td>' + esc(r.category || '') + '</td>' +
        '<td>' + esc(r.item || '') + '</td>' +
        '<td>' + esc(r.detail || '') + '</td>' +
        '<td>' + esc(r.urgency || '') + '</td>' +
        '<td>' + pill(statusOf(r)) + '</td>' +
        '<td>' + esc(r.assignee || '') + '</td>' +
        '<td>' + esc(r.note || '') + '</td>' +
        '<td>' + esc(fmtDate(r.updated_at)) + '</td>' +
        '<td>' + esc(fmtDate(close)) + '</td>' +
        '<td>' + (dur == null ? '-' : dur.toFixed(1)) + '</td>' +
      '</tr>';
    }).join('');
  }

  function csvEscape(v) {
    var s = String(v == null ? '' : v);
    if (/[",\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function auditSummary(requestId) {
    var evs = AUDIT[requestId] || [];
    if (!evs.length) return '';
    return evs.map(function (e) {
      var at = fmtDate(e.created_at || e.changed_at || '');
      var from = String((e.from_status || e.old_status || '') || '').trim();
      var to = String((e.to_status || e.status || '') || '').trim();
      var who = String((e.actor_email || e.changed_by || '') || '').trim();
      return at + ' ' + (from || '-') + ' -> ' + (to || '-') + (who ? ' (' + who + ')' : '');
    }).join(' | ');
  }

  function exportCsv() {
    var f = getFilters();
    var rows = ALL.filter(function (r) { return matchRow(r, f); }).sort(function (a, b) {
      return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
    });
    var header = ['รหัสงาน','วันที่แจ้ง','เวลาแจ้ง','ผู้แจ้ง','อีเมล','เบอร์โทร','อาคาร','ชั้น','ห้อง/สถานที่','หมวด','รายการ','รายละเอียด','ความเร่งด่วน','สถานะ','ผู้รับผิดชอบ','หมายเหตุ','วันที่อัปเดต','วันที่ปิดงาน(ประมาณ)','เวลาถึงปิดงาน(วัน)'];
    var lines = [header.map(csvEscape).join(',')];
    rows.forEach(function (r) {
      var close = closedAt(r);
      var dur = durationDays(r);
      var line = [
        r.request_id || r.id || '',
        isoDate(r.created_at),
        isoTime(r.created_at),
        r.requester_name || '',
        r.requester_email || '',
        r.phone || '',
        r.building || '',
        r.floor || '',
        r.room || r.location || '',
        r.category || '',
        r.item || '',
        r.detail || '',
        r.urgency || '',
        statusOf(r),
        r.assignee || '',
        r.note || '',
        isoDateTime(r.updated_at),
        close ? isoDateTime(close) : '',
        dur == null ? '' : dur.toFixed(2)
      ].map(csvEscape).join(',');
      lines.push(line);
    });
    // UTF-8 BOM for Excel
    var bom = '\uFEFF';
    var blob = new Blob([bom + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    var stamp = new Date().toISOString().slice(0,10);
    a.href = url;
    a.download = 'building-repair-report-' + stamp + '.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  async function loadData() {
    setConn('กำลังโหลดข้อมูลรายงาน...', false);
    var listPayload = await api('list', {});
    // building-api returns { success, is_admin, ..., data: [rows] }
    var list = listPayload;
    if (listPayload && Array.isArray(listPayload.data)) list = listPayload.data;
    else if (listPayload && Array.isArray(listPayload.items)) list = listPayload.items;
    ALL = Array.isArray(list) ? list : [];
    // collect statuses/buildings/categories present
    var statuses = unique(ALL.map(statusOf).filter(Boolean));
    // ensure common statuses present
    ['รับเรื่อง','กำลังซ่อม','เสร็จ','ยกเลิก','รอเคลม','รอเบิก'].forEach(function (s) { if (statuses.indexOf(s) < 0) { /* keep only existing? no, show existing */ } });
    fillSelect('fStatus', statuses, true);
    fillSelect('fBuilding', unique(ALL.map(function (r) { return r.building; })), true);
    fillSelect('fCategory', unique(ALL.map(function (r) { return r.category; })), true);
    fillSelect('fUrgency', unique(ALL.map(function (r) { return r.urgency; })), true);

    // v1: no per-row audit fetch (N+1). closed date falls back to updated_at for done/other rows.
    AUDIT = {};
    setConn('โหลดข้อมูลแล้ว ' + ALL.length + ' รายการ', false);
    render();
  }

  function bind() {
    ['fFrom','fTo','fStatus','fBuilding','fCategory','fUrgency','fQ'].forEach(function (id) {
      var el = $(id);
      if (!el) return;
      var evt = el.tagName === 'SELECT' || el.type === 'date' ? 'change' : 'input';
      el.addEventListener(evt, render);
    });
    $('btnRefresh').addEventListener('click', function () {
      loadData().catch(function (e) { setConn('โหลดไม่สำเร็จ: ' + (e && e.message || e), true); });
    });
    $('btnExport').addEventListener('click', exportCsv);
    $('headerSignOut').addEventListener('click', function () {
      clearSession();
      location.href = 'index.html';
    });
  }

  async function boot() {
    bind();
    if (!hasSession()) {
      showLogin();
      setConn('กรุณาเข้าสู่ระบบ', false);
      return;
    }
    try {
      setConn('กำลังตรวจสอบสิทธิ์...', false);
      var me = await api('me', {});
      var name = '';
      try { name = localStorage.getItem(KEYS.name) || localStorage.getItem(KEYS.email) || ''; } catch (e) {}
      $('headerUserName').textContent = name ? ('ผู้ใช้: ' + name) : '';
      // Gate per brief: show only when can_manage is true (admin or management)
      var canManage = !!(me && (me.can_manage === true || me.is_admin === true));
      if (!canManage) {
        showDenied();
        setConn('บัญชีนี้ไม่มีสิทธิ์ดูรายงาน (ต้องมีสิทธิ์จัดการ)', true);
        return;
      }
      showReport();
      await loadData();
    } catch (err) {
      var msg = (err && err.message) || String(err);
      if ((err && (err.status === 401 || err.code === 'NO_REFRESH_TOKEN')) || /unauthorized|jwt/i.test(msg)) {
        clearSession();
        showLogin();
        setConn('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่', true);
        return;
      }
      if (err && (err.status === 403 || err.code === 'FORBIDDEN')) {
        showDenied();
        setConn('ไม่มีสิทธิ์เข้าถึงรายงานนี้', true);
        return;
      }
      showLogin();
      setConn('เชื่อมต่อไม่สำเร็จ: ' + msg, true);
    }
  }

  window.handleCredentialResponse = async function (response) {
    var msg = $('loginMsg');
    try {
      msg.textContent = 'กำลังตรวจสอบสิทธิ์...';
      msg.className = 'status';
      var res = await fetch(SUPABASE_URL + '/auth/v1/token?grant_type=id_token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
        body: JSON.stringify({ provider: 'google', id_token: response.credential })
      });
      var payload = null;
      try { payload = await res.json(); } catch (e) { payload = null; }
      if (!res.ok || !payload || !payload.access_token) {
        throw new Error((payload && (payload.error_description || payload.msg || payload.error)) || 'LOGIN_FAILED');
      }
      var profRes = await fetch(SUPABASE_URL + '/auth/v1/user', {
        headers: { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + payload.access_token }
      });
      var prof = null;
      try { prof = await profRes.json(); } catch (e) { prof = null; }
      var meta = (prof && prof.user_metadata) || {};
      storeSession(payload, { email: (prof && prof.email) || meta.email, name: meta.full_name || meta.name, picture: meta.avatar_url || meta.picture });
      msg.textContent = '';
      await boot();
    } catch (err) {
      clearSession();
      msg.textContent = 'เข้าสู่ระบบไม่สำเร็จ: ' + ((err && err.message) || err);
      msg.className = 'status err';
    }
  };

  window.__buildingReportBoot = boot;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();




