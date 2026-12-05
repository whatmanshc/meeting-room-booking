/* Admin console for maintenance system: manage admin role via maintenance_admin_list/add/remove RPCs. */
(function () {
  'use strict';
  var SUPABASE_URL = 'https://lkwtutumvdzesuvesbwh.supabase.co';
  var SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imxrd3R1dHVtdmR6ZXN1dmVzYndoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxNTYwMDEsImV4cCI6MjExMTczMjAwMX0.cELDAyEkCP0wATWCLMQdzlhba-92UgoVxGZNtdgOBGE';
  var RPC_URL = function (name) { return SUPABASE_URL + '/rest/v1/rpc/' + name; };
  var adminList = [];
  function $(id) { return document.getElementById(id); }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function setConn(text, kind) { var el = $('connStatus'); el.textContent = text; el.className = 'status' + (kind ? ' ' + kind : ''); }
  function setMsg(id, text, kind) { var el = $(id); el.textContent = text || ''; el.className = 'status' + (kind ? ' ' + kind : ''); }
  async function getToken() {
    if (window.getApiToken) { var t = await window.getApiToken(); if (t) return t; }
    var t = localStorage.getItem('supabaseAccessToken');
    if (t) return t;
    throw new Error('NO_TOKEN');
  }
  function mapError(err) {
    if (!err) return 'เกิดข้อผิดพลาด';
    var msg = err.message || '';
    if (msg === 'FORBIDDEN') return 'ไม่มีสิทธิ์ (เฉพาะ admin)';
    if (msg === 'LAST_ADMIN') return 'ไม่สามารถถอด admin คนสุดท้ายได้';
    if (msg === 'INVALID_EMAIL') return 'อีเมลต้องเป็น @shc.ac.th';
    if (msg === 'INVALID_USERNAME') return 'ห้ามมีตัวเลขในชื่อบัญชี';
    if (msg === 'NOT_FOUND') return 'ไม่พบรายการ';
    return msg || 'ข้อผิดพลาด';
  }
  async function rpc(name, payload) {
    var token = await getToken();
    if (!token) throw new Error('NO_TOKEN');
    var res = await fetch(RPC_URL(name), {
      method: 'POST',
      headers: {
        'apikey': SUPABASE_ANON_KEY,
        'Authorization': 'Bearer ' + token,
        'Content-Type': 'application/json'
      },
      body: payload ? JSON.stringify(payload) : '{}'
    });
    if (!res.ok) { var err = await res.json().catch(function () { return {}; }); var e = new Error((err && err.message) || ('HTTP ' + res.status)); e.code = (err && err.code) || ('HTTP_' + res.status); e.status = res.status; throw e; }
    return res.json();
  }
  function validEmail(email) { return /^[^@\s]+@shc[.]ac[.]th$/.test(email) && !/\d/.test(email.split('@')[0]); }
  function fmtDate(v) { if (!v) return '-'; var d = new Date(v); if (isNaN(d.getTime())) return esc(v); return d.toLocaleString('th-TH', { year: 'numeric', month: 'short', day: 'numeric' }); }
  function renderAdminTable(list) {
    $('statAdminCount').textContent = list.length;
    var tbody = $('adminRows');
    tbody.innerHTML = list.map(function (a) {
      var self = (a.email || '').toLowerCase() === (localStorage.getItem('userEmail') || '').toLowerCase();
      var last = list.length <= 1 ? ' disabled' : '';
      return '<tr><td>' + esc(a.email) + (self ? ' <span class="meta">(คุณ)</span>' : '') + '</td>' +
        '<td class="nowrap">' + fmtDate(a.created_at) + '</td>' +
        '<td><button type="button" class="btn btn-danger btn-sm" data-rm="admin" data-email="' + esc(a.email) + '"' + last + '>ถอดสิทธิ์</button></td></tr>';
    }).join('') || '<tr><td colspan="3">ยังไม่มี admin</td></tr>';
    Array.prototype.forEach.call($('adminRows').querySelectorAll('button[data-rm]'), function (b) {
      b.onclick = function () { removeAdmin(b.dataset.email); };
    });
  }
  async function loadAdmins() {
    try {
      var list = await rpc('maintenance_admin_list', null);
      adminList = list || [];
      renderAdminTable(adminList);
      setConn('เชื่อมต่อข้อมูลแล้ว', 'success');
      $('app').classList.remove('hidden');
    } catch (err) {
      var msg = mapError(err);
      if (err.status === 401) {
        ['userEmail', 'userName', 'userPicture', 'googleCredential', 'supabaseAccessToken', 'supabaseRefreshToken', 'supabaseExpiresAt', 'isLoggedIn'].forEach(function (k) { localStorage.removeItem(k); });
        if (!window.__lineLeaving) window.location.replace('login.html?expired=1');
      } else if (err.code === 'FORBIDDEN' || msg === 'ไม่มีสิทธิ์ (เฉพาะ admin)') {
        window.location.replace('index.html');
      } else {
        setConn('เชื่อมต่อข้อมูลไม่ได้: ' + msg, 'error');
      }
    }
  }
  async function addAdmin() {
    var input = $('adminEmailInput');
    var email = (input.value || '').trim().toLowerCase();
    if (!/^[^@\s]+@shc[.]ac[.]th$/.test(email)) { setMsg('adminMsg', '❌ ต้องเป็นอีเมล @shc.ac.th', 'error'); return; }
    if (/\d/.test(email.split('@')[0])) { setMsg('adminMsg', '❌ ห้ามมีตัวเลขในชื่อบัญชี', 'error'); return; }
    if (!validEmail(email)) { setMsg('adminMsg', '❌ อีเมลไม่ถูกต้อง', 'error'); return; }
    setMsg('adminMsg', 'กำลังให้สิทธิ์...');
    try {
      await rpc('maintenance_admin_add', { p_email: email });
      setMsg('adminMsg', 'ให้สิทธิ์ admin แก่ ' + email + ' แล้ว', 'success');
      input.value = ''; await loadAdmins();
    } catch (err) { setMsg('adminMsg', '❌ ' + mapError(err), 'error'); }
  }
  async function removeAdmin(email) {
    if (!window.confirm('ถอดสิทธิ์ admin ของ "' + email + '" ใช่หรือไม่?')) return;
    setMsg('adminMsg', 'กำลังถอดสิทธิ์...');
    try {
      await rpc('maintenance_admin_remove', { p_email: email });
      setMsg('adminMsg', 'ถอดสิทธิ์ ' + email + ' แล้ว', 'success');
      await loadAdmins();
    } catch (err) { setMsg('adminMsg', '❌ ' + mapError(err), 'error'); }
  }
  function bind() {
    $('headerSignOut').onclick = function () { ['isLoggedIn','supabaseAccessToken','supabaseRefreshToken','supabaseExpiresAt','userEmail','userName','userPicture'].forEach(k => localStorage.removeItem(k)); window.location.reload(); };
    $('adminAddForm').addEventListener('submit', function (e) { e.preventDefault(); addAdmin(); });
  }
  function boot() {
    bind();
    $('headerUserName').textContent = localStorage.getItem('userEmail') || '';
    loadAdmins();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
