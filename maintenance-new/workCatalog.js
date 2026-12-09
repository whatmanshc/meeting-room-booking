// workCatalog.js — โหลดรายการ "งาน" (work_type) และ "รายละเอียด" (work_subtype)
// จาก RPC maintenance_work_catalog ของ Supabase ถ้าโหลดไม่ได้ให้ fallback ค่าเดิม
(function () {
  'use strict';
  var SUPABASE_URL = 'https://lkwtutumvdzesuvesbwh.supabase.co';
  var SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imxrd3R1dHVtdmR6ZXN1dmVzYndoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxNTYwMDEsImV4cCI6MjExMTczMjAwMX0.cELDAyEkCP0wATWCLMQdzlhba-92UgoVxGZNtdgOBGE';

  var DEFAULT_WORK_TYPES = [
    { id: '11111111-1111-1111-1111-111111111101', name: 'งานระบบเครือข่าย', is_active: true, sort_order: 1 },
    { id: '11111111-1111-1111-1111-111111111102', name: 'งานติดตั้งอุปกรณ์', is_active: true, sort_order: 2 },
    { id: '11111111-1111-1111-1111-111111111103', name: 'งานซ่อมบำรุง', is_active: true, sort_order: 3 }
  ];
  var DEFAULT_WORK_SUBTYPES = [
    { id: '22222222-2222-2222-2222-222222222101', work_type_id: '11111111-1111-1111-1111-111111111101', name: 'wifi', is_active: true, sort_order: 1 },
    { id: '22222222-2222-2222-2222-222222222102', work_type_id: '11111111-1111-1111-1111-111111111101', name: 'internet', is_active: true, sort_order: 2 },
    { id: '22222222-2222-2222-2222-222222222103', work_type_id: '11111111-1111-1111-1111-111111111101', name: 'Lan', is_active: true, sort_order: 3 },
    { id: '22222222-2222-2222-2222-222222222104', work_type_id: '11111111-1111-1111-1111-111111111101', name: 'อื่นๆ', is_active: true, sort_order: 4 },
    { id: '22222222-2222-2222-2222-222222222111', work_type_id: '11111111-1111-1111-1111-111111111102', name: 'คอมพิวเตอร์', is_active: true, sort_order: 1 },
    { id: '22222222-2222-2222-2222-222222222112', work_type_id: '11111111-1111-1111-1111-111111111102', name: 'ทีวี', is_active: true, sort_order: 2 },
    { id: '22222222-2222-2222-2222-222222222113', work_type_id: '11111111-1111-1111-1111-111111111102', name: 'อุปกรณ์ต่อพ่วง', is_active: true, sort_order: 3 },
    { id: '22222222-2222-2222-2222-222222222114', work_type_id: '11111111-1111-1111-1111-111111111102', name: 'เครื่องเสียง', is_active: true, sort_order: 4 },
    { id: '22222222-2222-2222-2222-222222222115', work_type_id: '11111111-1111-1111-1111-111111111102', name: 'printer', is_active: true, sort_order: 5 },
    { id: '22222222-2222-2222-2222-222222222116', work_type_id: '11111111-1111-1111-1111-111111111102', name: 'cctvกล้องวงจรปิด', is_active: true, sort_order: 6 },
    { id: '22222222-2222-2222-2222-222222222117', work_type_id: '11111111-1111-1111-1111-111111111102', name: 'อื่นๆ', is_active: true, sort_order: 7 },
    { id: '22222222-2222-2222-2222-222222222121', work_type_id: '11111111-1111-1111-1111-111111111103', name: 'คอมพิวเตอร์', is_active: true, sort_order: 1 },
    { id: '22222222-2222-2222-2222-222222222122', work_type_id: '11111111-1111-1111-1111-111111111103', name: 'ทีวี', is_active: true, sort_order: 2 },
    { id: '22222222-2222-2222-2222-222222222123', work_type_id: '11111111-1111-1111-1111-111111111103', name: 'อุปกรณ์ต่อพ่วง', is_active: true, sort_order: 3 },
    { id: '22222222-2222-2222-2222-222222222124', work_type_id: '11111111-1111-1111-1111-111111111103', name: 'เครื่องเสียง', is_active: true, sort_order: 4 },
    { id: '22222222-2222-2222-2222-222222222125', work_type_id: '11111111-1111-1111-1111-111111111103', name: 'software', is_active: true, sort_order: 5 },
    { id: '22222222-2222-2222-2222-222222222126', work_type_id: '11111111-1111-1111-1111-111111111103', name: 'cctvกล้องวงจรปิด', is_active: true, sort_order: 6 },
    { id: '22222222-2222-2222-2222-222222222127', work_type_id: '11111111-1111-1111-1111-111111111103', name: 'อื่นๆ', is_active: true, sort_order: 7 }
  ];

  function norm(v) { return String(v == null ? '' : v).trim(); }

  async function getToken() {
    if (window.getApiToken) { var t = await window.getApiToken(); if (t) return t; }
    var t = localStorage.getItem('supabaseAccessToken');
    if (t) return t;
    throw new Error('NO_TOKEN');
  }

  async function callRpc(name, payload) {
    var token = await getToken();
    var controller = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, 8000) : null;
    try {
      var res = await fetch(SUPABASE_URL + '/rest/v1/rpc/' + name, {
        method: 'POST',
        headers: {
          'apikey': SUPABASE_ANON_KEY,
          'Authorization': 'Bearer ' + token,
          'Content-Type': 'application/json'
        },
        body: payload ? JSON.stringify(payload) : '{}',
        signal: controller ? controller.signal : undefined
      });
      if (!res.ok) { var err = await res.json().catch(function () { return {}; }); throw new Error((err && err.message) || ('HTTP ' + res.status)); }
      if (res.status === 204) return null;
      return res.json();
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function normalizeCatalog(data) {
    var workTypes = (data && Array.isArray(data.work_types)) ? data.work_types : [];
    var workSubTypes = (data && Array.isArray(data.work_subtypes)) ? data.work_subtypes : [];
    return { work_types: workTypes, work_subtypes: workSubTypes };
  }

  async function fetchCatalog() {
    try {
      var data = await callRpc('maintenance_admin_work_catalog');
      if (data && (data.work_types || data.work_subtypes)) return normalizeCatalog(data);
    } catch (e) { /* ใช้ค่า fallback ด้านล่าง */ }
    return {
      work_types: DEFAULT_WORK_TYPES.map(function (t) { return Object.assign({}, t); }),
      work_subtypes: DEFAULT_WORK_SUBTYPES.map(function (s) { return Object.assign({}, s); })
    };
  }

  window.getWorkCatalog = fetchCatalog;
  window.DEFAULT_WORK_TYPES = DEFAULT_WORK_TYPES;
  window.DEFAULT_WORK_SUBTYPES = DEFAULT_WORK_SUBTYPES;
})();
