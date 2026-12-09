// admin-console-work.js — จัดการ "งาน" (work_type) และ "รายละเอียด" (work_subtype)
// ใช้ RPC: maintenance_admin_work_catalog, maintenance_admin_upsert_work_type,
// maintenance_admin_upsert_work_subtype, maintenance_admin_set_active_work_type,
// maintenance_admin_set_active_work_subtype, maintenance_admin_delete_work_type,
// maintenance_admin_delete_work_subtype
(function () {
  'use strict';
  var SUPABASE_URL = 'https://lkwtutumvdzesuvesbwh.supabase.co';
  var SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imxrd3R1dHVtdmR6ZXN1dmVzYndoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxNTYwMDEsImV4cCI6MjExMTczMjAwMX0.cELDAyEkCP0wATWCLMQdzlhba-92UgoVxGZNtdgOBGE';

  var catalog = null;
  var selectedWorkTypeId = '';
  var loading = false;

  function $(id) { return document.getElementById(id); }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function setMsg(id, text, kind) {
    var el = $(id);
    if (!el) return;
    el.textContent = text || '';
    el.className = 'status' + (kind ? ' ' + kind : '');
  }

  function mapError(e) {
    if (!e) return 'เกิดข้อผิดพลาด';
    var msg = e.message || '';
    if (e.code === 'PGRST202' || /could not find the function/i.test(msg)) {
      return 'ยังไม่ได้ติดตั้งฐานข้อมูลงาน กรุณารัน work_catalog.sql ก่อน';
    }
    if (e.status === 401 || msg === 'NO_TOKEN' || msg === 'SESSION_EXPIRED') {
      return 'เซสชันหมดอายุ กรุณาล็อกอินใหม่';
    }
    if (e.status === 403 || msg === 'FORBIDDEN') return 'ไม่มีสิทธิ์ (เฉพาะ admin)';
    if (msg === 'INVALID_NAME') return 'กรุณากรอกชื่อให้ครบ';
    if (msg === 'INVALID_WORK_TYPE' || msg === 'WORK_TYPE_NOT_FOUND') return 'ไม่พบงานที่เลือก';
    if (msg === 'INVALID_STATUS') return 'สถานะไม่ถูกต้อง';
    if (msg === 'NOT_FOUND') return 'ไม่พบรายการ (อาจถูกลบไปแล้ว)';
    if (e.code === '23505') return 'ชื่อนี้มีอยู่แล้ว';
    return msg || 'ข้อผิดพลาด';
  }

  async function getToken() {
    if (window.getApiToken) {
      var t = await window.getApiToken();
      if (t) return t;
    }
    var fallback = localStorage.getItem('supabaseAccessToken');
    if (fallback) return fallback;
    throw new Error('NO_TOKEN');
  }

  async function rpc(name, payload) {
    var token = await getToken();
    var res = await fetch(SUPABASE_URL + '/rest/v1/rpc/' + name, {
      method: 'POST',
      headers: {
        'apikey': SUPABASE_ANON_KEY,
        'Authorization': 'Bearer ' + token,
        'Content-Type': 'application/json'
      },
      body: payload ? JSON.stringify(payload) : '{}'
    });
    if (!res.ok) {
      var err = await res.json().catch(function () { return {}; });
      var e = new Error((err && err.message) || ('HTTP ' + res.status));
      e.code = (err && err.code) || ('HTTP_' + res.status);
      e.status = res.status;
      throw e;
    }
    if (res.status === 204) return null;
    return res.json();
  }

  function byId(list, id) {
    for (var i = 0; i < (list || []).length; i++) {
      if (String(list[i].id) === String(id)) return list[i];
    }
    return null;
  }

  function sortedTypes() {
    return ((catalog && catalog.work_types) || []).slice().sort(function (a, b) {
      return (Number(a.sort_order || 0) - Number(b.sort_order || 0)) || String(a.name).localeCompare(String(b.name), 'th');
    });
  }

  function sortedSubtypes() {
    return ((catalog && catalog.work_subtypes) || []).slice().sort(function (a, b) {
      return (Number(a.sort_order || 0) - Number(b.sort_order || 0)) || String(a.name).localeCompare(String(b.name), 'th');
    });
  }

  function fillTypeSelect(sel, selectedId) {
    if (!sel) return;
    var options = ['<option value="">-- เลือกงาน --</option>'];
    sortedTypes().forEach(function (t) {
      options.push('<option value="' + esc(t.id) + '">' + esc(t.name) + (t.is_active ? '' : ' (ไม่ใช้งาน)') + '</option>');
    });
    sel.innerHTML = options.join('');
    sel.value = selectedId && byId(catalog && catalog.work_types, selectedId) ? selectedId : '';
  }

  function renderWorkTypes() {
    var tbody = $('workTypeRows');
    if (!tbody) return;
    tbody.innerHTML = '';
    if (!catalog) {
      tbody.innerHTML = '<tr><td colspan="3">โหลดรายการไม่ได้</td></tr>';
      return;
    }
    if (!catalog.work_types.length) {
      tbody.innerHTML = '<tr><td colspan="3">ยังไม่มีงาน</td></tr>';
      return;
    }
    sortedTypes().forEach(function (t) {
      var tr = document.createElement('tr');
      var td1 = document.createElement('td'); td1.textContent = t.name;
      var td2 = document.createElement('td'); td2.textContent = t.is_active ? 'ใช้งาน' : 'ไม่ใช้งาน';
      var td3 = document.createElement('td');

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-sm';
      btn.textContent = t.is_active ? 'ปิด' : 'เปิด';
      btn.onclick = function () { toggleWorkType(t); };

      var btnDel = document.createElement('button');
      btnDel.type = 'button';
      btnDel.className = 'btn btn-danger btn-sm';
      btnDel.textContent = 'ลบ';
      btnDel.onclick = function () {
        if (confirm('ลบงาน "' + t.name + '" และรายละเอียดทั้งหมดของงานนี้ ใช่หรือไม่?')) deleteWorkType(t.id);
      };

      td3.appendChild(btn);
      td3.appendChild(btnDel);
      tr.appendChild(td1);
      tr.appendChild(td2);
      tr.appendChild(td3);
      tbody.appendChild(tr);
    });
  }

  function renderWorkSubTypes() {
    var tbody = $('workSubTypeRows');
    if (!tbody) return;
    tbody.innerHTML = '';
    if (!catalog) {
      tbody.innerHTML = '<tr><td colspan="3">โหลดรายการไม่ได้</td></tr>';
      return;
    }
    if (!selectedWorkTypeId) {
      tbody.innerHTML = '<tr><td colspan="3">เลือกงานก่อน</td></tr>';
      return;
    }
    var workType = byId(catalog.work_types, selectedWorkTypeId);
    if (!workType) {
      tbody.innerHTML = '<tr><td colspan="3">ไม่พบงานที่เลือก</td></tr>';
      return;
    }
    var list = sortedSubtypes().filter(function (s) { return String(s.work_type_id) === String(selectedWorkTypeId); });
    if (!list.length) {
      tbody.innerHTML = '<tr><td colspan="3">ยังไม่มีรายละเอียดสำหรับงานนี้</td></tr>';
      return;
    }
    list.forEach(function (s) {
      var tr = document.createElement('tr');
      var td1 = document.createElement('td'); td1.textContent = s.name;
      var td2 = document.createElement('td'); td2.textContent = s.is_active ? 'ใช้งาน' : 'ไม่ใช้งาน';
      var td3 = document.createElement('td');

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-sm';
      btn.textContent = s.is_active ? 'ปิด' : 'เปิด';
      btn.onclick = function () { toggleWorkSubType(s); };

      var btnDel = document.createElement('button');
      btnDel.type = 'button';
      btnDel.className = 'btn btn-danger btn-sm';
      btnDel.textContent = 'ลบ';
      btnDel.onclick = function () {
        if (confirm('ลบรายละเอียด "' + s.name + '" ใช่หรือไม่?')) deleteWorkSubType(s.id);
      };

      td3.appendChild(btn);
      td3.appendChild(btnDel);
      tr.appendChild(td1);
      tr.appendChild(td2);
      tr.appendChild(td3);
      tbody.appendChild(tr);
    });
  }

  async function loadCatalogAndRender() {
    if (loading) return;
    loading = true;
    try {
      try {
        // ใช้ RPC สำหรับแอดมินที่คืนรายการที่ปิดใช้งานด้วย เพื่อให้เปิดคืนได้
        var data = await rpc('maintenance_admin_work_catalog_all');
        if (!data || !Array.isArray(data.work_types)) throw new Error('INVALID_CATALOG');
        catalog = {
          work_types: data.work_types,
          work_subtypes: Array.isArray(data.work_subtypes) ? data.work_subtypes : []
        };
      } catch (e) {
        catalog = null;
        setMsg('workCatMsg', '❌ ' + mapError(e), 'error');
      }

      if (catalog) {
        var types = sortedTypes();
        if (!selectedWorkTypeId || !byId(types, selectedWorkTypeId)) {
          selectedWorkTypeId = types.length ? types[0].id : '';
        }
      } else {
        selectedWorkTypeId = '';
      }

      fillTypeSelect($('workTypeFilterSelect'), selectedWorkTypeId);
      fillTypeSelect($('workSubTypeWorkTypeSelect'), selectedWorkTypeId);
      renderWorkTypes();
      renderWorkSubTypes();
    } finally {
      loading = false;
    }
  }

  function nextSortOrder(items) {
    var max = 0;
    (items || []).forEach(function (it) {
      var n = Number(it.sort_order || 0);
      if (n > max) max = n;
    });
    return max + 1;
  }

  async function addWorkType() {
    var input = $('workTypeNameInput');
    var name = (input.value || '').trim();
    if (!name) { setMsg('workCatMsg', '❌ กรุณากรอกชื่องาน', 'error'); return; }
    try {
      var row = await rpc('maintenance_admin_upsert_work_type', {
        p_name: name,
        p_is_active: true,
        p_sort_order: nextSortOrder(catalog && catalog.work_types)
      });
      if (row && row.id) selectedWorkTypeId = row.id;
      input.value = '';
      setMsg('workCatMsg', 'เพิ่มงาน "' + name + '" แล้ว', 'success');
      await loadCatalogAndRender();
    } catch (e) {
      setMsg('workCatMsg', '❌ ' + mapError(e), 'error');
    }
  }

  async function addWorkSubType() {
    var wtSel = $('workSubTypeWorkTypeSelect');
    var nameInput = $('workSubTypeNameInput');
    var workTypeId = wtSel ? wtSel.value : '';
    var name = (nameInput.value || '').trim();
    if (!workTypeId) { setMsg('workCatMsg', '❌ เลือกงานก่อน', 'error'); return; }
    if (!name) { setMsg('workCatMsg', '❌ กรุณากรอกชื่อรายละเอียด', 'error'); return; }
    var workType = byId(catalog && catalog.work_types, workTypeId);
    if (!workType) { setMsg('workCatMsg', '❌ ไม่พบงานที่เลือก', 'error'); return; }
    try {
      var subs = ((catalog && catalog.work_subtypes) || []).filter(function (s) { return String(s.work_type_id) === String(workTypeId); });
      await rpc('maintenance_admin_upsert_work_subtype', {
        p_work_type_id: workTypeId,
        p_name: name,
        p_is_active: true,
        p_sort_order: nextSortOrder(subs)
      });
      selectedWorkTypeId = workTypeId;
      nameInput.value = '';
      setMsg('workCatMsg', 'เพิ่มรายละเอียด "' + name + '" ในงาน "' + workType.name + '" แล้ว', 'success');
      await loadCatalogAndRender();
    } catch (e) {
      setMsg('workCatMsg', '❌ ' + mapError(e), 'error');
    }
  }

  async function toggleWorkType(t) {
    try {
      await rpc('maintenance_admin_set_active_work_type', { p_id: t.id, p_is_active: !t.is_active });
      selectedWorkTypeId = t.id;
      setMsg('workCatMsg', (t.is_active ? 'ปิดใช้งาน' : 'เปิดใช้งาน') + 'งาน "' + t.name + '" แล้ว', 'success');
      await loadCatalogAndRender();
    } catch (e) {
      setMsg('workCatMsg', '❌ ' + mapError(e), 'error');
    }
  }

  async function toggleWorkSubType(s) {
    try {
      await rpc('maintenance_admin_set_active_work_subtype', { p_id: s.id, p_is_active: !s.is_active });
      setMsg('workCatMsg', (s.is_active ? 'ปิดใช้งาน' : 'เปิดใช้งาน') + 'รายละเอียด "' + s.name + '" แล้ว', 'success');
      await loadCatalogAndRender();
    } catch (e) {
      setMsg('workCatMsg', '❌ ' + mapError(e), 'error');
    }
  }

  async function deleteWorkType(id) {
    try {
      await rpc('maintenance_admin_delete_work_type', { p_id: id });
      selectedWorkTypeId = '';
      setMsg('workCatMsg', 'ลบงานแล้ว', 'success');
      await loadCatalogAndRender();
    } catch (e) {
      setMsg('workCatMsg', '❌ ' + mapError(e), 'error');
    }
  }

  async function deleteWorkSubType(id) {
    try {
      await rpc('maintenance_admin_delete_work_subtype', { p_id: id });
      setMsg('workCatMsg', 'ลบรายละเอียดแล้ว', 'success');
      await loadCatalogAndRender();
    } catch (e) {
      setMsg('workCatMsg', '❌ ' + mapError(e), 'error');
    }
  }

  function bind() {
    var f1 = $('workTypeAddForm');
    if (f1) f1.addEventListener('submit', function (e) { e.preventDefault(); addWorkType(); });
    var f2 = $('workSubTypeAddForm');
    if (f2) f2.addEventListener('submit', function (e) { e.preventDefault(); addWorkSubType(); });

    var filter = $('workTypeFilterSelect');
    if (filter) {
      filter.addEventListener('change', function () {
        selectedWorkTypeId = filter.value;
        var addSel = $('workSubTypeWorkTypeSelect');
        if (addSel) addSel.value = filter.value;
        renderWorkSubTypes();
      });
    }
    var addSel = $('workSubTypeWorkTypeSelect');
    if (addSel) {
      addSel.addEventListener('change', function () {
        selectedWorkTypeId = addSel.value;
        if (filter) filter.value = addSel.value;
        renderWorkSubTypes();
      });
    }
  }

  function boot() {
    bind();
    loadCatalogAndRender();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
