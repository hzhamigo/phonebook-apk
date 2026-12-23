/* ============================================================
 * 掌上号簿 · 应用逻辑（原生 JS，无框架）
 * 数据默认保存在浏览器 localStorage；若同源存在 /api/db
 *（由 server.js 提供），则自动切换为局域网多人共享模式。
 * ============================================================ */
(function () {
  'use strict';

  /* ============================ 基础工具 ============================ */
  const $ = (sel, el) => (el || document).querySelector(sel);
  const $$ = (sel, el) => Array.from((el || document).querySelectorAll(sel));

  const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ESC_MAP[c]); }
  function uid(prefix) { return (prefix || '') + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function fmtTime(ts) { const d = new Date(ts); return (d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function relTime(ts) {
    const diff = Date.now() - ts;
    if (diff < 60000) return '刚刚';
    if (diff < 3600000) return Math.floor(diff / 60000) + ' 分钟前';
    const d = new Date(ts), n = new Date();
    if (d.toDateString() === n.toDateString()) return '今天 ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
    if (d.getFullYear() === n.getFullYear()) return fmtTime(ts);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function fileTs() { const d = new Date(); return '' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '_' + pad(d.getHours()) + pad(d.getMinutes()); }
  function uniq(arr) { const out = [], seen = new Set(); arr.forEach(x => { if (!seen.has(x)) { seen.add(x); out.push(x); } }); return out; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function debounce(fn, ms) { let t; return function () { clearTimeout(t); t = setTimeout(() => fn.apply(this, arguments), ms); }; }
  function escapeReg(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  /* ---------- 号码处理 ---------- */
  function splitNums(str) {
    return uniq(String(str == null ? '' : str)
      .replace(/[－—–]/g, '-')
      .split(/[、,，;；\s\/]+/)
      .map(s => s.trim())
      .filter(Boolean));
  }
  function isExt(n) { return /^\d{2,5}$/.test(n); }
  function numType(n) {
    if (isExt(n)) return '分机';
    if (/^1[3-9]\d{9}$/.test(n)) return '手机';
    return '直线';
  }
  function firstNum(str) { return splitNums(str)[0] || ''; }
  function kindLabel(k) { return k === 'post' ? '岗位' : k === 'place' ? '场所' : '人员'; }
  function kindFromLabel(s) {
    s = String(s || '').trim();
    if (/岗位|科室|部门|post/i.test(s)) return 'post';
    if (/场所|房间|地点|place/i.test(s)) return 'place';
    return 'person';
  }

  /* ============================ 图标 ============================ */
  const ICONS = {
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5"/><path d="M9.5 21v-6.5h5V21"/>',
    building: '<path d="M4 21V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v16"/><path d="M15 9h3a2 2 0 0 1 2 2v10"/><path d="M2 21h20"/><path d="M8 7h3M8 11h3M8 15h3"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.2-3.2"/>',
    star: '<path d="M12 3.2l2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 17.2 6.6 20l1.1-6.1L3.2 9.6l6.1-.8z"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 5.2a3.5 3.5 0 0 1 0 5.6"/><path d="M18.5 14.3a6 6 0 0 1 3 5.2"/>',
    phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
    copy: '<rect x="9" y="9" width="12" height="12" rx="2.5"/><path d="M5 15h-.5A2.5 2.5 0 0 1 2 12.5v-8A2.5 2.5 0 0 1 4.5 2h8A2.5 2.5 0 0 1 15 4.5V5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>',
    trash: '<path d="M3 6h18"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/>',
    chevRight: '<path d="m9 5 7 7-7 7"/>',
    chevLeft: '<path d="m15 5-7 7 7 7"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    check: '<path d="m4.5 12.5 5 5 10-11"/>',
    upload: '<path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
    download: '<path d="M12 4v12"/><path d="m7 11 5 5 5-5"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>',
    moon: '<path d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a7 7 0 0 0 11 11z"/>',
    font: '<path d="M4 7V5h16v2"/><path d="M9 19h6"/><path d="M12 5v14"/>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
    shield: '<path d="M12 3 5 6v6c0 4.4 3 7.6 7 9 4-1.4 7-4.6 7-9V6l-7-3z"/><path d="m9 12 2 2 4-4"/>',
    alert: '<path d="M12 3 2.5 20h19L12 3z"/><path d="M12 10v4"/><path d="M12 17.5h.01"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6"/><path d="M12 7.5h.01"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18z"/>',
    monitor: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
    file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h6"/>',
    restore: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
    reset: '<path d="M3 12a9 9 0 0 1 15.5-6.2L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15.5 6.2L3 16"/><path d="M3 21v-5h5"/>',
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
    pin: '<path d="M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/>',
    briefcase: '<rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M8.5 7V5.5A1.5 1.5 0 0 1 10 4h4a1.5 1.5 0 0 1 1.5 1.5V7"/><path d="M3 12.5h18"/>',
    sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3"/><path d="M1.5 14h5M9.5 8h5M17.5 16h5"/>'
  };
  function icon(name, cls) {
    return '<svg class="' + (cls || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || '') + '</svg>';
  }

  /* ============================ 状态与存储 ============================ */
  const LS_DB = 'phonebook.db.v1';
  const LS_PREFS = 'phonebook.prefs.v1';
  const CAMPUSES = ['虹口所区', '宝山所区'];
  const KINDS = ['person', 'post', 'place'];

  let db = null;
  let deptMap = new Map();
  let prefs = { theme: 'auto', large: false, recent: [], hideNotice: false };
  const sync = { mode: 'local', rev: 0, online: true, dirty: false, timer: null, pushing: false, pollTimer: null, initStarted: false };
  const S = { q: '', filter: 'all', deptQ: '', deptQId: '', focusSearch: false };
  let layers = [];
  let expectPop = 0;
  let pendingConfirm = null;
  let pendingImport = null;

  function loadPrefs() {
    try { Object.assign(prefs, JSON.parse(localStorage.getItem(LS_PREFS) || '{}')); } catch (e) { /* ignore */ }
  }
  function savePrefs() { try { localStorage.setItem(LS_PREFS, JSON.stringify(prefs)); } catch (e) { /* ignore */ } }

  const mqDark = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  function isDark() { return prefs.theme === 'dark' || (prefs.theme !== 'light' && !!(mqDark && mqDark.matches)); }
  function applyPrefs() {
    document.documentElement.dataset.theme = isDark() ? 'dark' : 'light';
    document.documentElement.dataset.font = prefs.large ? 'large' : '';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', isDark() ? '#0a1732' : '#122a66');
  }
  if (mqDark && mqDark.addEventListener) mqDark.addEventListener('change', () => { if (prefs.theme === 'auto') applyPrefs(); });

  function normalizeDB(d) {
    d.trash = Array.isArray(d.trash) ? d.trash : [];
    d.logs = Array.isArray(d.logs) ? d.logs : [];
    d.calls = Array.isArray(d.calls) ? d.calls : [];
    d.departments = Array.isArray(d.departments) ? d.departments : [];
    d.entries = Array.isArray(d.entries) ? d.entries : [];
    d.org = Object.assign({}, SEED.org, d.org || {});
    d.departments.forEach((x, i) => { if (x.order == null) x.order = i; x.campus = x.campus || '虹口所区'; });
    d.entries.forEach(e => {
      e.ext = Array.isArray(e.ext) ? e.ext : [];
      e.direct = Array.isArray(e.direct) ? e.direct : [];
      e.kind = KINDS.indexOf(e.kind) >= 0 ? e.kind : 'person';
      e.fav = !!e.fav;
    });
    return d;
  }
  function freshDB(departments, entries) {
    return normalizeDB({ schema: 1, org: clone(SEED.org), departments: departments, entries: entries, trash: [], logs: [], calls: [], updatedAt: Date.now() });
  }
  function buildSeedDB() {
    const t = Date.now();
    const departments = [], entries = [];
    SEED.depts.forEach((d, di) => {
      departments.push({ id: d.id, name: d.name, campus: '虹口所区', remark: d.remark || '', order: di, createdAt: t, updatedAt: t });
      (d.rows || []).forEach((r, ri) => {
        const name = String(r[0]);
        const nums = splitNums(r[1]);
        const kind = r[2] === 'p' ? 'post' : r[2] === 'v' ? 'place' : 'person';
        entries.push({
          id: 'e_' + d.id + '_' + ri, deptId: d.id, name: name, title: r[3] || '', kind: kind,
          ext: nums.filter(isExt), direct: nums.filter(n => !isExt(n)),
          room: '', campus: r[4] || (name.indexOf('宝山') >= 0 ? '宝山所区' : ''), remark: '', fav: false,
          createdAt: t, updatedAt: t
        });
      });
    });
    return freshDB(departments, entries);
  }
  function loadLocalDB() {
    try {
      const raw = localStorage.getItem(LS_DB);
      if (!raw) return null;
      const d = JSON.parse(raw);
      if (d && Array.isArray(d.entries) && Array.isArray(d.departments)) return normalizeDB(d);
    } catch (e) { /* ignore */ }
    return null;
  }
  function saveLocal() {
    db.updatedAt = Date.now();
    try { localStorage.setItem(LS_DB, JSON.stringify(db)); }
    catch (e) { toast('本机存储空间不足，请及时导出备份'); }
  }
  function rebuildIndex() { deptMap = new Map(db.departments.map(d => [d.id, d])); }
  function sortedDepts() { return db.departments.slice().sort((a, b) => (a.order || 0) - (b.order || 0) || String(a.name).localeCompare(String(b.name), 'zh-Hans-CN')); }
  function deptOf(e) { return deptMap.get(e.deptId); }
  function deptName(id) { const d = deptMap.get(id); return d ? d.name : '未分配部门'; }
  function entriesOf(deptId) { return db.entries.filter(e => e.deptId === deptId); }
  function entryById(id) { return db.entries.find(e => e.id === id); }
  function campusOf(e) { return e.campus || (deptOf(e) && deptOf(e).campus) || '虹口所区'; }
  function entriesSorted() {
    const out = [];
    sortedDepts().forEach(d => { entriesOf(d.id).forEach(e => out.push(e)); });
    const known = new Set(out.map(e => e.id));
    db.entries.forEach(e => { if (!known.has(e.id)) out.push(e); });
    return out;
  }
  function stats() {
    return {
      depts: db.departments.length,
      entries: db.entries.length,
      numbers: db.entries.reduce((n, e) => n + e.ext.length + e.direct.length, 0),
      favs: db.entries.filter(e => e.fav).length
    };
  }
  function dupMap() {
    const m = new Map();
    db.entries.forEach(e => {
      uniq(e.ext.concat(e.direct)).forEach(n => {
        if (!m.has(n)) m.set(n, []);
        m.get(n).push(e);
      });
    });
    return m;
  }
  function dupsOf(numbers, excludeId) {
    const m = dupMap(), out = [], seen = new Set();
    numbers.forEach(n => {
      (m.get(n) || []).forEach(e => {
        if (e.id !== excludeId && !seen.has(e.id + '|' + n)) { seen.add(e.id + '|' + n); out.push({ number: n, entry: e }); }
      });
    });
    return out;
  }

  /* ---------- 局域网同步 ---------- */
  function syncInfo() {
    if (sync.mode === 'server') return sync.online ? { cls: '', text: '已同步' } : { cls: 'off', text: '离线待同步' };
    return { cls: 'local', text: '本机存储' };
  }
  function syncPillHTML() {
    const si = syncInfo();
    return '<button class="sync-pill ' + si.cls + '" data-act="syncinfo" aria-label="数据状态"><i></i>' + si.text + '</button>';
  }
  function updateSyncPill() {
    $$('.sync-pill').forEach(el => {
      const si = syncInfo();
      el.className = 'sync-pill ' + si.cls;
      el.innerHTML = '<i></i>' + si.text;
    });
  }
  async function syncInit() {
    if (sync.initStarted) return;
    sync.initStarted = true;
    if (location.protocol === 'file:' || location.protocol === 'blob:') return;
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 1800);
      const r = await fetch('/api/db', { cache: 'no-store', signal: ctrl.signal });
      clearTimeout(timer);
      if (!r.ok) return;
      const j = await r.json();
      sync.mode = 'server';
      sync.rev = j.rev || 0;
      if (j.rev > 0 && j.data && Array.isArray(j.data.entries) && j.data.entries.length + j.data.departments.length > 0) {
        db = normalizeDB(j.data);
        saveLocal();
        renderAll();
        toast('已连接局域网共享数据');
      } else {
        sync.dirty = true;
        pushNow();
      }
      clearInterval(sync.pollTimer);
      sync.pollTimer = setInterval(pullRemote, 15000);
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') pullRemote(); });
      updateSyncPill();
    } catch (e) { /* 本机模式 */ }
  }
  async function pullRemote() {
    if (sync.mode !== 'server' || sync.dirty || sync.pushing) return;
    try {
      const r = await fetch('/api/db', { cache: 'no-store' });
      if (!r.ok) throw new Error('bad');
      const j = await r.json();
      if (sync.online === false) { sync.online = true; updateSyncPill(); }
      if (j.rev > 0 && j.rev !== sync.rev && j.data) {
        sync.rev = j.rev;
        if (layers.length === 0) {
          db = normalizeDB(j.data);
          rebuildIndex();
          saveLocal();
          renderAll();
          toast('名册已更新为最新版本');
        }
      }
    } catch (e) { if (sync.online) { sync.online = false; updateSyncPill(); } }
  }
  function schedulePush(delay) {
    if (sync.mode !== 'server') return;
    sync.dirty = true;
    clearTimeout(sync.timer);
    sync.timer = setTimeout(pushNow, delay == null ? 500 : delay);
  }
  async function pushNow() {
    if (sync.mode !== 'server' || sync.pushing) return;
    sync.pushing = true;
    try {
      const snapshot = JSON.parse(JSON.stringify(db));
      const r = await fetch('/api/db', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rev: sync.rev, data: snapshot })
      });
      if (!r.ok) throw new Error('bad');
      const j = await r.json();
      sync.rev = j.rev;
      sync.dirty = false;
      sync.online = true;
    } catch (e) {
      sync.online = false;
      clearTimeout(sync.timer);
      sync.timer = setTimeout(pushNow, 4000);
    }
    sync.pushing = false;
    updateSyncPill();
  }
  function commit() {
    saveLocal();
    if (sync.mode === 'server') schedulePush();
  }

  /* ============================ 拼音 ============================ */
  const pyCache = new Map();
  function pinyinOf(text) {
    const key = String(text || '');
    if (pyCache.has(key)) return pyCache.get(key);
    let full = '', init = '';
    try {
      if (window.pinyinPro) {
        const arr = window.pinyinPro.pinyin(key, { toneType: 'none', type: 'array' });
        full = arr.join('').toLowerCase().replace(/\s+/g, '');
        init = arr.map(s => s[0] || '').join('').toLowerCase().replace(/\s+/g, '');
      }
    } catch (e) { /* ignore */ }
    const v = { full: full, init: init };
    if (pyCache.size < 4000) pyCache.set(key, v);
    return v;
  }

  /* ============================ 搜索 ============================ */
  function tokenize(q) { return String(q || '').trim().toLowerCase().split(/\s+/).filter(Boolean); }
  function matchFilter(e, filter) {
    if (filter === 'fav') return !!e.fav;
    if (filter === 'person') return e.kind === 'person';
    if (filter === 'post') return e.kind !== 'person';
    if (filter === 'hongkou') return campusOf(e) === '虹口所区';
    if (filter === 'baoshan') return campusOf(e) === '宝山所区';
    return true;
  }
  function searchEntries(q, filter, deptId) {
    const tokens = tokenize(q);
    const ql = tokens.join('');
    const res = [];
    db.entries.forEach((e, idx) => {
      if (deptId && e.deptId !== deptId) return;
      if (!matchFilter(e, filter || 'all')) return;
      const d = deptOf(e);
      const dname = d ? d.name : '';
      const nums = e.ext.concat(e.direct);
      const base = [e.name, e.title, nums.join(' '), e.room, e.remark].filter(Boolean).join(' ').toLowerCase();
      const dl = dname.toLowerCase();
      let py = null, ok = true;
      for (let i = 0; i < tokens.length; i++) {
        const t = tokens[i];
        if (base.indexOf(t) >= 0 || dl.indexOf(t) >= 0) continue;
        if (/^[a-z]+$/.test(t)) {
          if (!py) py = pinyinOf(e.name + ' ' + dname);
          if (py.full.indexOf(t) >= 0 || py.init.indexOf(t) >= 0) continue;
        }
        ok = false; break;
      }
      if (!ok) return;
      // 相关度
      let score = 10;
      const nl = String(e.name).toLowerCase();
      if (ql) {
        if (nl === ql) score = 100;
        else if (nl.indexOf(ql) === 0) score = 80;
        else if (nl.indexOf(ql) >= 0) score = 60;
        else if (nums.indexOf(ql) >= 0) score = 70;
        else if (dl.indexOf(ql) === 0) score = 45;
        else if (dl.indexOf(ql) >= 0) score = 35;
        else if (py && (py.init.indexOf(ql) === 0 || py.full.indexOf(ql) === 0)) score = 50;
      }
      res.push({ e: e, score: score, idx: idx, ord: d ? (d.order || 0) : 999 });
    });
    res.sort((a, b) => b.score - a.score || a.idx - b.idx);
    return res.map(x => x.e);
  }

  function hl(text, q) {
    const s = String(text == null ? '' : text);
    const tokens = tokenize(q).filter(t => !/^[a-z]+$/i.test(t)).sort((a, b) => b.length - a.length);
    if (!tokens.length) return esc(s);
    // 先按 token 切分原文，再转义与包裹，避免命中 HTML 片段
    const re = new RegExp('(' + tokens.map(escapeReg).join('|') + ')', 'gi');
    const parts = s.split(re);
    return parts.map((p, i) => (i % 2 === 1 ? '<mark class="hl">' + esc(p) + '</mark>' : esc(p))).join('');
  }

  /* ============================ 覆盖层（抽屉 / 弹窗） ============================ */
  function sheetHTML(content) {
    return '<div class="overlay" data-act="overlay"><div class="sheet" role="dialog" aria-modal="true"><div class="sheet-grip"></div>' + content + '</div></div>';
  }
  function modalHTML(content) {
    return '<div class="overlay center" data-act="overlay"><div class="modal" role="alertdialog" aria-modal="true">' + content + '</div></div>';
  }
  function pushLayer(kind, html, onPop) {
    const root = kind === 'modal' ? $('#modalRoot') : $('#sheetRoot');
    root.innerHTML = html;
    document.documentElement.classList.add('lock');
    let pushed = false;
    try { history.pushState({ layer: layers.length + 1 }, ''); pushed = true; } catch (e) { pushed = false; }
    layers.push({ kind: kind, root: root, onPop: onPop || null, pushed: pushed });
  }
  function layerTop() { return layers[layers.length - 1]; }
  function replaceLayer(kind, html) {
    const l = layerTop();
    if (!l) { pushLayer(kind, html); return; }
    l.root.innerHTML = html;
  }
  function popLayerDOM() {
    const l = layers.pop();
    if (l) { l.root.innerHTML = ''; }
    if (!layers.length) document.documentElement.classList.remove('lock');
    if (l && typeof l.onPop === 'function') { try { l.onPop(); } catch (e) { /* ignore */ } }
  }
  const popWaiters = [];
  function dismissTop() {
    if (!layers.length) return Promise.resolve();
    const top = layers[layers.length - 1];
    const pushed = top.pushed;
    popLayerDOM();
    if (!pushed) return Promise.resolve();
    return new Promise(function (resolve) {
      let settled = false;
      const done = function () {
        if (settled) return;
        settled = true;
        const i = popWaiters.indexOf(done);
        if (i >= 0) popWaiters.splice(i, 1);
        resolve();
      };
      popWaiters.push(done);
      expectPop++;
      // 兜底：个别环境（如 file:// 直接打开）可能不触发 popstate
      setTimeout(function () { if (!settled) { if (expectPop > 0) expectPop--; done(); } }, 260);
      try { history.back(); } catch (e) { if (expectPop > 0) expectPop--; done(); }
    });
  }
  function closeLayer() { dismissTop(); }
  function closeAllLayers() {
    if (!layers.length) return;
    const n = layers.filter(function (l) { return l.pushed; }).length;
    layers.length = 0;
    $('#sheetRoot').innerHTML = '';
    $('#modalRoot').innerHTML = '';
    document.documentElement.classList.remove('lock');
    if (n > 0) { expectPop++; try { history.go(-n); } catch (e) { expectPop--; } }
  }
  /* 关闭图层并直接跳转到目标路由（避免 history.back 与 hash 跳转竞争） */
  function closeLayerAndGo(hash) {
    if (!layers.length) { go(hash); return; }
    layers.length = 0;
    $('#sheetRoot').innerHTML = '';
    $('#modalRoot').innerHTML = '';
    document.documentElement.classList.remove('lock');
    if (location.hash === hash) syncRouteFromHash(true);
    else location.replace(hash);
  }
  function confirmDlg(opts) {
    return new Promise(function (resolve) {
      let done = false;
      const finish = function (v) { if (done) return; done = true; pendingConfirm = null; resolve(v); };
      pendingConfirm = finish;
      pushLayer('modal', modalHTML(
        '<div class="m-emoji ' + (opts.danger ? 'danger' : '') + '">' + icon(opts.iconName || 'alert') + '</div>' +
        '<h3>' + esc(opts.title) + '</h3><p>' + (opts.html || esc(opts.message || '')) + '</p>' +
        '<div class="modal-btns"><button class="btn ghost" data-act="confirm-no">' + esc(opts.cancelText || '取消') + '</button>' +
        '<button class="btn ' + (opts.danger ? 'danger' : '') + '" data-act="confirm-yes">' + esc(opts.okText || '确定') + '</button></div>'
      ), function () { finish(false); });
    });
  }

  /* ============================ Toast ============================ */
  function toast(msg, opts) {
    opts = opts || {};
    const root = $('#toastRoot');
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = '<span>' + esc(msg) + '</span>' + (opts.action ? '<button type="button">' + esc(opts.action) + '</button>' : '');
    if (opts.action) {
      el.querySelector('button').addEventListener('click', function () {
        el.remove();
        if (typeof opts.onAction === 'function') opts.onAction();
      });
    }
    while (root.children.length >= 2) root.removeChild(root.firstChild);
    root.appendChild(el);
    const life = opts.duration || (opts.action ? 4500 : 2200);
    setTimeout(function () {
      el.classList.add('out');
      setTimeout(function () { el.remove(); }, 240);
    }, life);
  }

  /* ============================ 拨号 / 复制 ============================ */
  function recordCall(e, number) {
    if (!e) return;
    db.calls.unshift({ id: uid('c'), entryId: e.id, name: e.name, number: number, at: Date.now() });
    if (db.calls.length > 40) db.calls.length = 40;
    saveLocal();
    if (sync.mode === 'server') schedulePush(1500);
  }
  function dial(number, entry, silent) {
    const first = firstNum(number);
    if (!first) { toast('该条目还没有号码'); return; }
    if (entry) recordCall(entry, first);
    if (!silent) toast('正在拨打 ' + first);
    const clean = first.replace(/[^\d+]/g, '');
    window.location.href = 'tel:' + clean;
  }
  async function copyText(text, msg) {
    const s = String(text == null ? '' : text);
    let ok = false;
    try { await navigator.clipboard.writeText(s); ok = true; } catch (e) { ok = false; }
    if (!ok) {
      const ta = document.createElement('textarea');
      ta.value = s; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.left = '-999px'; ta.style.top = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); ok = true; } catch (e2) { ok = false; }
      ta.remove();
    }
    toast(ok ? (msg || '已复制：' + s) : '复制失败，请手动长按复制');
  }

  /* ============================ 视图小组件 ============================ */
  function colorOf(str) { let h = 0; const s = String(str || ''); for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h % 6; }
  function avatarHTML(e, size) {
    const sp = size ? ' ' + size : '';
    if (e.kind === 'post') return '<span class="av c1' + sp + '">' + icon('briefcase') + '</span>';
    if (e.kind === 'place') return '<span class="av c2' + sp + '">' + icon('pin') + '</span>';
    const ch = String(e.name || '?').trim().charAt(0) || '?';
    return '<span class="av c' + colorOf(e.name + e.deptId) + sp + '">' + esc(ch) + '</span>';
  }
  function badgeHTML(e, showFav) {
    let s = '';
    if (e.kind === 'post') s += '<span class="badge blue">岗位</span>';
    else if (e.kind === 'place') s += '<span class="badge">场所</span>';
    if (showFav && e.fav) s += '<span class="badge amber">★ 常用</span>';
    return s;
  }
  function numChipHTML(n, q, e) {
    const t = numType(n);
    return '<button class="num ' + (t === '分机' ? '' : 'long') + '" data-act="dial" data-num="' + esc(n) + '" data-eid="' + esc(e ? e.id : '') + '" aria-label="拨打 ' + esc(n) + '"><i>' + t + '</i>' + hl(n, q) + '</button>';
  }
  function entryRowsHTML(entries, q, showDept) {
    return entries.map(function (e) {
      const d = deptOf(e);
      const nums = e.ext.concat(e.direct);
      const subParts = [];
      if (e.title) subParts.push(hl(e.title, q));
      if (showDept) subParts.push(esc(d ? d.name : '未分配部门'));
      const extra = [e.room, e.remark].filter(Boolean).map(esc).join(' · ');
      return '<div class="row" data-act="open-entry" data-id="' + e.id + '" role="button" tabindex="0">' +
        avatarHTML(e) +
        '<div class="r-main">' +
        '<div class="r-title"><span class="r-name">' + hl(e.name, q) + '</span>' + badgeHTML(e, true) + '</div>' +
        (subParts.length ? '<div class="r-sub">' + subParts.join(' · ') + '</div>' : '') +
        '<div class="r-nums">' + nums.map(function (n) { return numChipHTML(n, q, e); }).join('') + '</div>' +
        (extra ? '<div class="r-sub">' + extra + '</div>' : '') +
        '</div>' +
        '<div class="r-side"><button class="star-btn ' + (e.fav ? 'on' : '') + '" data-act="fav" data-id="' + e.id + '" aria-label="收藏">' + icon('star') + '</button></div>' +
        '</div>';
    }).join('');
  }
  function emptyHTML(ic, title, desc, act, actLabel) {
    return '<div class="empty"><div class="e-ico">' + icon(ic) + '</div><div class="e-title">' + title + '</div><div class="e-desc">' + desc + '</div>' +
      (act ? '<div class="e-act"><button class="btn sm" data-act="' + act + '">' + esc(actLabel) + '</button></div>' : '') + '</div>';
  }
  function menuItem(act, ic, tone, label, sub, right, cls) {
    return '<button class="menu-item ' + (cls || '') + '" data-act="' + act + '"><span class="m-ico ' + tone + '">' + icon(ic) + '</span>' +
      '<span class="m-label">' + label + (sub ? '<small>' + sub + '</small>' : '') + '</span>' +
      '<span class="m-right">' + (right || '') + icon('chevRight') + '</span></button>';
  }
  function switchItem(pref, ic, label, sub, checked) {
    return '<label class="menu-item"><span class="m-ico gray">' + icon(ic) + '</span>' +
      '<span class="m-label">' + label + (sub ? '<small>' + sub + '</small>' : '') + '</span>' +
      '<span class="switch"><input type="checkbox" data-pref="' + pref + '" ' + (checked ? 'checked' : '') + '><i></i></span></label>';
  }

  /* ============================ 数据变更 ============================ */
  function addLog(act, text) {
    db.logs.unshift({ id: uid('l'), at: Date.now(), act: act, text: text });
    if (db.logs.length > 300) db.logs.length = 300;
  }
  function addEntry(data) {
    const t = Date.now();
    const e = {
      id: uid('e'), deptId: data.deptId, name: data.name, title: data.title || '', kind: data.kind || 'person',
      ext: data.ext || [], direct: data.direct || [], room: data.room || '', campus: data.campus || '',
      remark: data.remark || '', fav: !!data.fav, createdAt: t, updatedAt: t
    };
    db.entries.push(e);
    addLog('add', '新增号码「' + e.name + '」到 ' + deptName(e.deptId));
    commit();
    return e;
  }
  function updateEntry(id, data) {
    const e = entryById(id);
    if (!e) return null;
    const oldDept = e.deptId;
    Object.assign(e, {
      deptId: data.deptId, name: data.name, title: data.title || '', kind: data.kind || 'person',
      ext: data.ext || [], direct: data.direct || [], room: data.room || '', campus: data.campus || '',
      remark: data.remark || '', fav: !!data.fav, updatedAt: Date.now()
    });
    let txt = '修改号码「' + e.name + '」';
    if (oldDept !== e.deptId) txt += '（调整至 ' + deptName(e.deptId) + '）';
    addLog('edit', txt);
    commit();
    return e;
  }
  function deleteEntry(id) {
    const i = db.entries.findIndex(e => e.id === id);
    if (i < 0) return null;
    const e = db.entries.splice(i, 1)[0];
    const item = { id: uid('t'), kind: 'entry', at: Date.now(), entry: e };
    db.trash.unshift(item);
    if (db.trash.length > 300) db.trash.length = 300;
    addLog('del', '删除号码「' + e.name + '」（' + deptName(e.deptId) + '）');
    commit();
    return item;
  }
  function addDept(data) {
    const t = Date.now();
    const maxOrder = db.departments.reduce((m, d) => Math.max(m, d.order || 0), 0);
    const d = { id: uid('d'), name: data.name, campus: data.campus || '虹口所区', remark: data.remark || '', order: maxOrder + 1, createdAt: t, updatedAt: t };
    db.departments.push(d);
    addLog('add', '新增部门「' + d.name + '」');
    commit();
    return d;
  }
  function updateDept(id, data) {
    const d = deptMap.get(id);
    if (!d) return null;
    Object.assign(d, { name: data.name, campus: data.campus || d.campus, remark: data.remark || '', updatedAt: Date.now() });
    addLog('edit', '修改部门「' + d.name + '」');
    commit();
    return d;
  }
  function deleteDept(id) {
    const i = db.departments.findIndex(d => d.id === id);
    if (i < 0) return null;
    const d = db.departments.splice(i, 1)[0];
    const removed = [];
    db.entries = db.entries.filter(e => { if (e.deptId === id) { removed.push(e); return false; } return true; });
    const item = { id: uid('t'), kind: 'dept', at: Date.now(), dept: d, entries: removed };
    db.trash.unshift(item);
    if (db.trash.length > 300) db.trash.length = 300;
    addLog('del', '删除部门「' + d.name + '」及 ' + removed.length + ' 条号码');
    commit();
    return item;
  }
  function restoreTrash(tid) {
    const i = db.trash.findIndex(t => t.id === tid);
    if (i < 0) return { ok: false, msg: '记录已不存在' };
    const it = db.trash[i];
    if (it.kind === 'dept') {
      if (!deptMap.has(it.dept.id)) db.departments.push(it.dept);
      const exist = new Set(db.entries.map(e => e.id));
      (it.entries || []).forEach(e => { if (!exist.has(e.id)) db.entries.push(e); });
      db.trash.splice(i, 1);
      addLog('restore', '恢复部门「' + it.dept.name + '」及 ' + (it.entries || []).length + ' 条号码');
      commit();
      return { ok: true };
    }
    const e = it.entry;
    if (!deptMap.has(e.deptId)) return { ok: false, msg: '原部门已不存在，请先恢复部门' };
    if (!entryById(e.id)) db.entries.push(e);
    db.trash.splice(i, 1);
    addLog('restore', '恢复号码「' + e.name + '」');
    commit();
    return { ok: true };
  }
  function purgeTrash(tid) {
    const i = db.trash.findIndex(t => t.id === tid);
    if (i >= 0) { db.trash.splice(i, 1); commit(); }
  }
  function toggleFav(id) {
    const e = entryById(id);
    if (!e) return;
    e.fav = !e.fav;
    e.updatedAt = Date.now();
    commit();
  }

  /* ============================ 路由与渲染 ============================ */
  const TABS = [['home', '首页', 'home'], ['depts', '部门', 'building'], ['search', '查号', 'search'], ['fav', '常用', 'star'], ['me', '我的', 'user']];
  let route = { name: 'home' };
  let renderedKey = '';
  const scrollMem = {};

  function renderTabs() {
    $('#tabbar').innerHTML = TABS.map(function (t) {
      return '<a class="tab" href="#/' + t[0] + '" data-tab="' + t[0] + '">' + icon(t[2]) + '<span>' + t[1] + '</span></a>';
    }).join('');
  }
  function updateTabs() {
    const active = route.name === 'dept' ? 'depts' : route.name;
    $$('#tabbar .tab').forEach(function (a) { a.classList.toggle('active', a.dataset.tab === active); });
  }
  function parseHash() {
    const h = (location.hash || '#/home').replace(/^#\/?/, '');
    const parts = h.split('/');
    const name = parts[0];
    if (name === 'dept' && parts[1]) return { name: 'dept', id: decodeURIComponent(parts[1]) };
    if (['home', 'depts', 'search', 'fav', 'me'].indexOf(name) >= 0) return { name: name };
    return { name: 'home' };
  }
  function routeKey(r) { r = r || route; return r.name + (r.id ? ':' + r.id : ''); }
  function go(hash) {
    if (location.hash === hash) { syncRouteFromHash(true); }
    else { location.hash = hash; }
  }
  function syncRouteFromHash(force) {
    const r = parseHash();
    const key = routeKey(r);
    if (!force && key === renderedKey) return;
    scrollMem[renderedKey] = window.scrollY || 0;
    route = r;
    renderedKey = key;
    render();
    const y = scrollMem[key];
    requestAnimationFrame(function () { window.scrollTo(0, y || 0); });
  }
  function renderAll() {
    rebuildIndex();
    closeAllLayers();
    render();
  }
  function render() {
    rebuildIndex();
    let html = '';
    if (route.name === 'home') html = viewHome();
    else if (route.name === 'depts') html = viewDepts();
    else if (route.name === 'dept') html = viewDept(route.id);
    else if (route.name === 'search') html = viewSearch();
    else if (route.name === 'fav') html = viewFav();
    else html = viewMe();
    const v = $('#view');
    v.innerHTML = html;
    v.classList.remove('view-enter');
    void v.offsetWidth;
    v.classList.add('view-enter');
    updateTabs();
    afterRender();
  }
  function afterRender() {
    if (route.name === 'search') {
      updateSearchResults();
      if (S.focusSearch) {
        S.focusSearch = false;
        setTimeout(function () { const q = $('#q'); if (q) q.focus({ preventScroll: true }); }, 120);
      }
    }
  }

  /* ============================ 首页 ============================ */
  function viewHome() {
    const st = stats();
    const org = db.org;
    const quick = [];
    (org.hotlines || []).forEach(function (h) { quick.push({ label: h.label, number: h.number, tag: h.tag || numType(firstNum(h.number)), eid: '', id: '' }); });
    db.entries.filter(e => e.fav).slice(0, 10).forEach(function (e) {
      const n = e.ext[0] || e.direct[0];
      if (n) quick.push({ label: e.name, number: n, tag: numType(n), eid: e.id, id: '' });
    });

    const counts = {};
    db.entries.forEach(e => { counts[e.deptId] = (counts[e.deptId] || 0) + 1; });
    const top = sortedDepts().slice().sort(function (a, b) { return (counts[b.id] || 0) - (counts[a.id] || 0); }).slice(0, 6);
    const logs = db.logs.slice(0, 3);

    const quickHTML = quick.map(function (q) {
      return '<button class="quick" data-act="dial" data-num="' + esc(q.number) + '" data-eid="' + esc(q.eid) + '">' +
        '<span class="q-label">' + esc(q.label) + '</span>' +
        '<span class="q-num' + (firstNum(q.number).length > 7 ? ' long' : '') + '">' + esc(firstNum(q.number)) + '</span>' +
        '<span class="q-tag">' + esc(q.tag) + (splitNums(q.number).length > 1 ? ' · 共 ' + splitNums(q.number).length + ' 个号' : '') + '</span>' +
        '<span class="q-call">' + icon('phone') + '</span></button>';
    }).join('');

    const deptTiles = top.map(function (d, i) {
      return '<button class="dept-tile" data-act="godept" data-id="' + d.id + '">' +
        '<span class="av sm c' + ((d.order + i) % 6) + '">' + esc(String(d.name).charAt(0)) + '</span>' +
        '<span style="min-width:0;flex:1"><span class="d-name">' + esc(d.name) + '</span><span class="d-count">' + (counts[d.id] || 0) + ' 条</span></span></button>';
    }).join('');

    const campusHTML = (org.campuses || []).map(function (c) {
      return '<div class="campus"><span class="c-tag">' + esc(c.name) + '</span><div class="c-addr">' + esc(c.address) + '<span class="c-zip">' + esc(c.zip || '') + '</span></div></div>';
    }).join('');

    const linksHTML = (org.links || []).map(function (l) {
      return '<a class="link-tile" href="' + esc(l.url) + '" target="_blank" rel="noopener">' +
        '<span class="l-ico">' + icon(l.icon || 'globe') + '</span>' +
        '<div><div class="l-label">' + esc(l.label) + '</div><div class="l-text">' + esc(l.text || l.url) + '</div></div></a>';
    }).join('');

    const logsHTML = logs.length ? (
      '<div class="card"><div class="sec-head"><div class="sec-title">' + icon('history') + '最近更新</div><button class="sec-more" data-act="logs">全部记录' + icon('chevRight') + '</button></div>' +
      '<div class="list">' + logs.map(logRowHTML).join('') + '</div></div>'
    ) : '';

    const noticeHTML = prefs.hideNotice ? '' : (
      '<div class="notice"><span class="n-ico">' + icon('info') + '</span><p>' + esc(org.notice || '') + '</p><button class="n-x" data-act="notice-close" aria-label="不再提示">' + icon('x') + '</button></div>'
    );

    return '<header class="hero">' +
      '<div class="hero-top">' +
      '<div class="brand-mark">' + icon('book') + '</div>' +
      '<div class="brand-text"><div class="brand-name">掌上号簿</div><div class="brand-sub">' + esc(org.name) + ' · 电话通讯录</div></div>' +
      syncPillHTML() +
      '</div>' +
      '<a class="hero-search" href="#/search">' + icon('search') + '<span>搜姓名、部门、分机、直线、拼音</span><span class="kbd">查号</span></a>' +
      '<div class="hero-meta"><span><b>' + st.depts + '</b> 个部门</span><span><b>' + st.entries + '</b> 条记录</span><span><b>' + st.numbers + '</b> 个号码</span></div>' +
      '</header>' +
      '<div class="page"><div class="stack">' +
      '<div class="card"><div class="sec-head"><div class="sec-title">' + icon('phone') + '常用号码</div><a class="sec-more" href="#/fav">收藏与记录' + icon('chevRight') + '</a></div>' +
      '<div class="quick-scroll">' + quickHTML + '</div></div>' +
      '<div class="card"><div class="sec-head"><div class="sec-title">' + icon('building') + '部门速览</div><a class="sec-more" href="#/depts">全部 ' + st.depts + ' 个' + icon('chevRight') + '</a></div>' +
      '<div class="dept-grid">' + deptTiles + '</div></div>' +
      '<div class="card"><div class="sec-head"><div class="sec-title">' + icon('pin') + '办公信息</div></div>' +
      campusHTML +
      (linksHTML ? '<div class="links-row">' + linksHTML + '</div>' : '') + '</div>' +
      logsHTML + noticeHTML +
      '</div></div>';
  }

  function logRowHTML(l) {
    const cls = l.act === 'del' ? 'del' : l.act === 'add' ? 'add' : l.act === 'edit' ? 'edit' : '';
    return '<div class="log-item"><span class="l-dot ' + cls + '"></span><div class="l-text">' + esc(l.text) + '<div class="l-time">' + relTime(l.at) + '</div></div></div>';
  }

  /* ============================ 部门列表 ============================ */
  function deptListHTML(filter) {
    const q = String(filter || '').trim();
    const list = sortedDepts();
    const out = [];
    list.forEach(function (d, i) {
      const es = entriesOf(d.id);
      if (q) {
        const py = pinyinOf(d.name);
        if (d.name.indexOf(q) < 0 && py.full.indexOf(q.toLowerCase()) < 0 && py.init.indexOf(q.toLowerCase()) < 0) return;
      }
      const prev = es.slice(0, 3).map(function (e) {
        const n = e.ext[0] || e.direct[0] || '';
        return e.name + (n ? ' ' + n : '');
      }).join('、');
      out.push('<button class="dept-card" data-act="godept" data-id="' + d.id + '">' +
        '<span class="av c' + (i % 6) + '">' + esc(String(d.name).charAt(0)) + '</span>' +
        '<span class="dc-main">' +
        '<span class="dc-top"><b>' + hl(d.name, q) + '</b><span class="badge">' + es.length + ' 条</span></span>' +
        '<span class="dc-sub">' + esc(d.campus || '虹口所区') + (d.remark ? ' · ' + esc(d.remark) : '') + '</span>' +
        (prev ? '<span class="dc-prev">' + esc(prev) + (es.length > 3 ? ' 等' : '') + '</span>' : '') +
        '</span><span class="dc-arrow">' + icon('chevRight') + '</span></button>');
    });
    if (!out.length) return emptyHTML('building', '没有匹配的部门', '换个关键词试试，或新增一个部门。', 'add-dept', '新增部门');
    return out.join('');
  }

  function viewDepts() {
    const st = stats();
    return '<div class="head-row"><div><div class="page-title">部门</div><div class="page-desc" style="padding:0">共 ' + st.depts + ' 个部门 · ' + st.entries + ' 条记录</div></div>' +
      '<button class="link-btn" data-act="add-dept">' + icon('plus') + '新增部门</button></div>' +
      '<div class="search-wrap"><div class="search-box">' + icon('search') + '<input id="deptFilter" type="search" autocomplete="off" placeholder="筛选部门名称 / 拼音首字母" enterkeyhint="search"></div></div>' +
      '<div class="page flush"><div class="stack" id="deptList">' + deptListHTML('') + '</div></div>';
  }

  /* ============================ 部门详情 ============================ */
  function viewDept(id) {
    const d = deptMap.get(id);
    if (!d) {
      return '<div class="subbar"><button class="icon-btn" data-act="go-depts">' + icon('chevLeft') + '</button><div class="sb-title">部门详情</div></div>' +
        '<div class="page flush">' + emptyHTML('building', '该部门不存在', '可能已被删除，返回部门列表查看。', 'go-depts', '返回部门列表') + '</div>';
    }
    if (S.deptQId !== id) { S.deptQId = id; S.deptQ = ''; }
    const es = entriesOf(id);
    const idx = sortedDepts().findIndex(x => x.id === id);
    const filtered = S.deptQ ? searchEntries(S.deptQ, 'all', id) : es;
    const listHTML = es.length ? entryRowsHTML(filtered, S.deptQ, false) : '';
    return '<div class="subbar">' +
      '<button class="icon-btn" data-act="go-depts" aria-label="返回">' + icon('chevLeft') + '</button>' +
      '<div class="sb-title">' + esc(d.name) + '</div>' +
      '<button class="icon-btn sm" data-act="edit-dept" data-id="' + d.id + '" aria-label="编辑部门">' + icon('edit') + '</button>' +
      '<button class="icon-btn sm danger" data-act="del-dept" data-id="' + d.id + '" aria-label="删除部门">' + icon('trash') + '</button>' +
      '</div>' +
      '<div class="page flush"><div class="stack">' +
      '<div class="card" style="display:flex;gap:12px;align-items:center">' +
      '<span class="av lg c' + ((idx < 0 ? 0 : idx) % 6) + '">' + esc(String(d.name).charAt(0)) + '</span>' +
      '<div style="flex:1;min-width:0">' +
      '<div style="font-size:1.06rem;font-weight:700;line-height:1.35">' + esc(d.name) + '</div>' +
      '<div class="r-sub" style="margin-top:4px">' + esc(d.campus || '虹口所区') + ' · <b>' + es.length + '</b> 条记录' + (d.remark ? ' · ' + esc(d.remark) : '') + '</div>' +
      '</div></div>' +
      '<button class="btn soft block" data-act="add-entry" data-dept="' + d.id + '">' + icon('plus') + '新增号码到「' + esc(d.name) + '」</button>' +
      (es.length > 8 ? '<div class="search-box">' + icon('search') + '<input id="deptEntryFilter" type="search" autocomplete="off" placeholder="按姓名 / 号码 / 拼音筛选" value="' + esc(S.deptQ) + '">' +
        '<button class="clear-btn" data-act="clear-dept-q" aria-label="清空筛选">' + icon('x') + '</button></div>' : '') +
      '<div class="card tight list" id="deptEntries">' + (es.length ? (filtered.length ? listHTML : emptyHTML('search', '没有匹配的号码', '换个关键词试试。')) : emptyHTML('phone', '该部门还没有号码', '点击上方按钮，把人员、岗位或房间号码加进来。')) + '</div>' +
      '</div></div>';
  }
  function updateDeptEntries(id) {
    const d = deptMap.get(id);
    if (!d) return;
    const q = S.deptQ.trim();
    const filtered = q ? searchEntries(q, 'all', id) : entriesOf(id);
    const box = $('#deptEntries');
    if (box) box.innerHTML = filtered.length ? entryRowsHTML(filtered, q, false) : emptyHTML('search', '没有匹配的号码', '换个关键词试试。');
  }

  /* ============================ 查号 ============================ */
  const FILTERS = [['all', '全部'], ['person', '人员'], ['post', '岗位 / 场所'], ['fav', '收藏'], ['hongkou', '虹口所区'], ['baoshan', '宝山所区']];
  function filterChipsHTML() {
    return FILTERS.map(function (f) {
      return '<button class="chip ' + (S.filter === f[0] ? 'on' : '') + '" data-act="set-filter" data-filter="' + f[0] + '">' + f[1] + '</button>';
    }).join('');
  }
  function viewSearch() {
    return '<div class="page-title">查号</div>' +
      '<div class="page-desc">姓名、部门、分机、直线、拼音首字母都能搜，多个关键词用空格分开</div>' +
      '<div class="search-wrap"><div class="search-box">' + icon('search') +
      '<input id="q" type="search" autocomplete="off" enterkeyhint="search" placeholder="如：柳如烟/ 综合管理部 / 6555 / zhang" value="' + esc(S.q) + '">' +
      '<button class="clear-btn" data-act="clear-q" aria-label="清空" style="' + (S.q ? '' : 'display:none') + '">' + icon('x') + '</button>' +
      '</div></div>' +
      '<div class="chips" id="searchFilters">' + filterChipsHTML() + '</div>' +
      '<div class="result-meta" id="resultMeta"></div>' +
      '<div class="page flush" id="searchResults"></div>';
  }
  function suggestionsHTML() {
    const hot = ['柳如烟', '综合管理部', '检测中心', '门卫', '6555', '宝山', 'zhang'];
    let html = '<div class="stack">';
    if (prefs.recent && prefs.recent.length) {
      html += '<div class="card"><div class="sec-head"><div class="sec-title">' + icon('history') + '最近搜索</div><button class="sec-more" data-act="clear-recent">清空</button></div>' +
        '<div class="chips wrap">' + prefs.recent.map(function (r) { return '<button class="chip" data-act="set-q" data-q="' + esc(r) + '">' + esc(r) + '</button>'; }).join('') + '</div></div>';
    }
    html += '<div class="card"><div class="sec-head"><div class="sec-title">' + icon('search') + '热门查询</div></div>' +
      '<div class="chips wrap">' + hot.map(function (r) { return '<button class="chip ghost" data-act="set-q" data-q="' + esc(r) + '">' + esc(r) + '</button>'; }).join('') + '</div>' +
      '<div class="hint" style="margin-top:12px;padding:0">小技巧：拼音首字母也能查，例如输入 <b>zhangsan</b> 或 <b>zs</b> 查找「张三」；输入 4 位分机号可直接定位。</div></div>';
    html += '<div class="card"><div class="sec-head"><div class="sec-title">' + icon('building') + '按部门查找</div><a class="sec-more" href="#/depts">全部部门' + icon('chevRight') + '</a></div>' +
      '<div class="dept-grid">' + sortedDepts().slice(0, 8).map(function (d, i) {
        return '<button class="dept-tile" data-act="godept" data-id="' + d.id + '"><span class="av sm c' + (i % 6) + '">' + esc(String(d.name).charAt(0)) + '</span>' +
          '<span style="min-width:0;flex:1"><span class="d-name">' + esc(d.name) + '</span><span class="d-count">' + entriesOf(d.id).length + ' 条</span></span></button>';
      }).join('') + '</div></div>';
    return html + '</div>';
  }
  function updateSearchResults() {
    const meta = $('#resultMeta'), box = $('#searchResults');
    if (!meta || !box) return;
    const q = S.q.trim();
    if (!q) {
      const n = db.entries.length;
      meta.innerHTML = '<span>共 <b>' + n + '</b> 条记录可查</span><span>输入关键词开始查号</span>';
      box.innerHTML = suggestionsHTML();
      return;
    }
    const res = searchEntries(q, S.filter);
    meta.innerHTML = '<span>找到 <b>' + res.length + '</b> 条结果</span><span>' + (res.length ? '轻点号码即可拨号' : '换个关键词试试') + '</span>';
    if (!res.length) {
      box.innerHTML = emptyHTML('search', '没有找到“' + esc(q) + '”', '请检查输入是否有误；也可以只输入姓氏、部门简称、分机号或直线号的一部分。');
      return;
    }
    const show = res.slice(0, 80);
    box.innerHTML = '<div class="card tight list">' + entryRowsHTML(show, q, true) + '</div>' +
      (res.length > show.length ? '<div class="hint" style="text-align:center;padding:12px">仅显示前 ' + show.length + ' 条，请输入更精确的关键词</div>' : '');
  }
  function rerunSearch() {
    const q = $('#q'); if (q) S.q = q.value;
    const f = $('#searchFilters'); if (f) f.innerHTML = filterChipsHTML();
    const c = document.querySelector('.search-box .clear-btn'); if (c) c.style.display = S.q ? '' : 'none';
    updateSearchResults();
  }
  function rememberSearch(q) {
    q = String(q || '').trim(); if (!q) return;
    prefs.recent = [q].concat((prefs.recent || []).filter(function (x) { return x !== q; })).slice(0, 8);
    savePrefs();
  }

  /* ============================ 常用（收藏 / 最近拨打） ============================ */
  function viewFav() {
    const favs = db.entries.filter(e => e.fav);
    const calls = db.calls.slice(0, 25);
    const favHTML = favs.length
      ? '<div class="card tight list">' + entryRowsHTML(favs, '', true) + '</div>'
      : '<div class="card">' + emptyHTML('star', '还没有收藏号码', '在号码条目右侧点一下 ☆，常用的人就会出现在这里，首页也能一键拨打。', 'go-search', '去查号') + '</div>';
    const callsHTML = calls.length
      ? '<div class="card tight list">' + calls.map(function (c) {
        return '<div class="row" data-act="dial" data-num="' + esc(c.number) + '" data-eid="' + esc(c.entryId || '') + '">' +
          '<span class="av sm c4">' + icon('phone') + '</span>' +
          '<div class="r-main"><div class="r-title"><span class="r-name">' + esc(c.name) + '</span></div>' +
          '<div class="r-sub">' + esc(c.number) + ' · ' + relTime(c.at) + '</div></div>' +
          '<div class="r-side"><span class="badge blue">重拨</span></div></div>';
      }).join('') + '</div>'
      : '<div class="card">' + emptyHTML('history', '还没有拨打记录', '在 App 里点号码拨号后，会自动记录在这里，方便重拨。') + '</div>';
    return '<div class="page-title">常用</div>' +
      '<div class="page-desc">收藏的联系人与最近拨打记录，换手机前请先到「我的」导出备份</div>' +
      '<div class="page flush"><div class="stack">' +
      '<div class="sec-head" style="padding:0 3px;margin-bottom:0"><div class="sec-title">' + icon('star') + '我的收藏<em>' + favs.length + '</em></div></div>' +
      favHTML +
      '<div class="sec-head" style="padding:2px 3px 0;margin-bottom:0"><div class="sec-title">' + icon('history') + '最近拨打<em>' + db.calls.length + '</em></div>' +
      (calls.length ? '<button class="sec-more" data-act="clear-calls">清空记录</button>' : '') + '</div>' +
      callsHTML +
      '</div></div>';
  }

  /* ============================ 我的 ============================ */
  function checkupData() {
    const m = dupMap();
    const dup = [];
    m.forEach(function (es, number) { if (es.length > 1) dup.push({ number: number, entries: es }); });
    dup.sort(function (a, b) { return b.entries.length - a.entries.length || String(a.number).localeCompare(String(b.number)); });
    const noNum = db.entries.filter(e => !e.ext.length && !e.direct.length);
    const emptyDepts = db.departments.filter(d => !db.entries.some(e => e.deptId === d.id));
    return { dup: dup, noNum: noNum, emptyDepts: emptyDepts };
  }
  function viewMe() {
    const st = stats(), cu = checkupData();
    const issues = cu.dup.length + cu.noNum.length + cu.emptyDepts.length;
    const si = syncInfo();
    const statusText = si.cls === 'local' ? '本机存储' : (si.cls === 'off' ? '局域网服务离线' : '局域网共享已同步');
    return '<div class="head-row"><div class="page-title">我的</div></div>' +
      '<div class="me-head"><div class="me-logo">' + icon('book') + '</div>' +
      '<div style="min-width:0;flex:1"><div class="me-name">掌上号簿</div>' +
      '<div class="me-status ' + si.cls + '"><i></i>' + statusText + ' · 更新于 ' + relTime(db.updatedAt || Date.now()) + '</div></div></div>' +
      '<div class="page flush"><div class="stack">' +
      '<div class="stats">' +
      '<div class="stat"><b>' + st.depts + '</b><span>部门</span></div>' +
      '<div class="stat"><b>' + st.entries + '</b><span>号码条目</span></div>' +
      '<div class="stat"><b>' + st.numbers + '</b><span>号码总数</span></div>' +
      '<div class="stat"><b>' + st.favs + '</b><span>收藏</span></div>' +
      '</div>' +

      '<div class="card"><div class="sec-head"><div class="sec-title">' + icon('edit') + '名册维护</div></div><div class="menu">' +
      menuItem('add-entry', 'plus', '', '新增号码条目', '添加人员、岗位或房间号码') +
      menuItem('add-dept', 'building', '', '新增部门', '新建部门 / 科室，自动归入所区') +
      menuItem('import-xlsx', 'upload', 'green', '导入通讯录', '支持 Excel（.xlsx / .xls）与 CSV，可选择合并或覆盖') +
      menuItem('template', 'file', 'gray', '下载导入模板', '按模板表头填写后导入最稳妥') +
      menuItem('export-xlsx', 'download', 'green', '导出 Excel', '含「部门」「号码条目」两个工作表') +
      menuItem('export-csv', 'download', 'green', '导出 CSV', '所有号码条目，UTF-8 编码，适合再加工') +
      menuItem('export-json', 'download', 'green', '导出 JSON 备份', '完整备份，可在新手机一键恢复') +
      menuItem('import-json', 'upload', 'gray', '导入 JSON 备份', '用备份文件覆盖当前全部数据') +
      menuItem('checkup', 'shield', issues ? 'red' : 'green', '号码体检', '检查重复号码、缺号码条目与空部门', '<span class="badge ' + (issues ? 'red' : 'green') + '">' + (issues ? issues + ' 项待核查' : '正常') + '</span>') +
      menuItem('trash', 'trash', 'amber', '回收站', '删除的号码与部门可在这里恢复', db.trash.length ? '<span class="badge amber">' + db.trash.length + ' 项</span>' : '') +
      menuItem('logs', 'history', 'gray', '操作日志', '最近的新增、修改、删除与导入记录') +
      '</div></div>' +

      '<div class="card"><div class="sec-head"><div class="sec-title">' + icon('sliders') + '偏好设置</div></div><div class="menu">' +
      switchItem('dark', 'moon', '深色模式', '夜间或弱光环境下更护眼', isDark()) +
      switchItem('large', 'font', '大字模式', '放大整体字号，方便年长同事查看', !!prefs.large) +
      '</div></div>' +

      '<div class="card"><div class="sec-head"><div class="sec-title">' + icon('info') + '其他</div></div><div class="menu">' +
      menuItem('help', 'book', '', '使用说明', '安装到桌面、查号、导入导出的完整说明') +
      menuItem('syncinfo', 'globe', '', '数据存储与共享', si.cls === 'local' ? '当前数据仅保存在这台设备' : '已连接局域网共享服务') +
      menuItem('reset-seed', 'reset', 'amber', '恢复初始名册', '用内置的示例名册覆盖当前数据') +
      '</div>' +
      '<div style="margin-top:2px">' + menuItem('clear-all', 'trash', 'red', '清空全部数据', '删除所有部门、号码、回收站与日志', '', 'danger') + '</div>' +
      '</div>' +

      '<div class="hint" style="text-align:center;padding:8px 0 4px">掌上号簿 v1.0 · 离线优先 · 单文件部署</div>' +
      '</div></div>';
  }

  /* ============================ 条目详情抽屉 ============================ */
  function entryDetailHTML(id) {
    const e = entryById(id);
    if (!e) return sheetHTML(emptyHTML('phone', '条目不存在', '它可能已被删除。'));
    const d = deptOf(e);
    const nums = e.ext.map(function (n) { return { n: n, t: '分机' }; }).concat(e.direct.map(function (n) { return { n: n, t: numType(n) }; }));
    return sheetHTML(
      '<div class="detail-head">' + avatarHTML(e, 'lg') +
      '<div style="flex:1;min-width:0"><div class="d-name">' + esc(e.name) + '</div>' +
      (e.title ? '<div class="d-title">' + esc(e.title) + '</div>' : '') +
      '<button class="d-dept" data-act="godept-sheet" data-id="' + e.deptId + '">' + icon('building') + '<span>' + esc(d ? d.name : '未分配部门') + '</span><span class="badge">' + kindLabel(e.kind) + '</span></button></div>' +
      '<button class="icon-btn plain" data-act="close-layer" aria-label="关闭">' + icon('x') + '</button></div>' +
      '<div class="detail-nums">' + nums.map(function (x) {
        return '<div class="dial-row">' +
          '<span class="d-kind">' + x.t + '</span>' +
          '<button class="d-num" data-act="dial" data-num="' + esc(x.n) + '" data-eid="' + e.id + '">' + esc(x.n) + '</button>' +
          '<button class="d-copy" data-act="copy" data-text="' + esc(x.n) + '" aria-label="复制号码">' + icon('copy') + '</button>' +
          '<button class="d-call" data-act="dial" data-num="' + esc(x.n) + '" data-eid="' + e.id + '" aria-label="拨打">' + icon('phone') + '</button></div>';
      }).join('') + '</div>' +
      '<div class="detail-info">' +
      '<div class="info-line"><span>所属所区</span><b>' + esc(campusOf(e)) + '</b></div>' +
      (e.room ? '<div class="info-line"><span>办公地点</span><b>' + esc(e.room) + '</b></div>' : '') +
      (e.remark ? '<div class="info-line"><span>备注</span><b>' + esc(e.remark) + '</b></div>' : '') +
      '<div class="info-line"><span>更新时间</span><b>' + fmtTime(e.updatedAt || Date.now()) + '</b></div>' +
      '</div>' +
      '<div class="detail-actions">' +
      '<button class="btn ' + (e.fav ? 'soft' : 'ghost') + '" data-act="fav-detail" data-id="' + e.id + '">' + icon('star') + (e.fav ? '已收藏' : '收藏') + '</button>' +
      '<button class="btn ghost" data-act="edit-entry" data-id="' + e.id + '" data-ctx="detail">' + icon('edit') + '编辑</button>' +
      '<button class="btn danger-ghost" data-act="del-entry" data-id="' + e.id + '" data-ctx="detail">' + icon('trash') + '删除</button>' +
      '</div>'
    );
  }
  function openEntryDetail(id) {
    if (!entryById(id)) { toast('该条目已被删除'); return; }
    pushLayer('sheet', entryDetailHTML(id));
  }

  /* ============================ 条目表单 ============================ */
  function openEntryForm(id, opts) {
    opts = opts || {};
    const editing = id ? entryById(id) : null;
    if (id && !editing) { toast('条目不存在'); return; }
    const e = editing || { deptId: opts.deptId || (sortedDepts()[0] || {}).id || '', name: '', title: '', kind: 'person', ext: [], direct: [], room: '', campus: '', remark: '', fav: false };
    if (!db.departments.length) { toast('请先新增一个部门'); openDeptForm(); return; }
    const deptOpts = sortedDepts().map(function (d) {
      return '<option value="' + d.id + '" ' + (d.id === e.deptId ? 'selected' : '') + '>' + esc(d.name) + '</option>';
    }).join('');
    const html = sheetHTML(
      '<div class="sheet-head"><div><div class="sheet-title">' + (editing ? '编辑号码条目' : '新增号码条目') + '</div><div class="sheet-sub">带 * 为必填；分机、直线可各填多个</div></div>' +
      '<button class="icon-btn plain" data-act="close-layer" aria-label="关闭">' + icon('x') + '</button></div>' +
      '<form class="form" id="entryForm" data-id="' + (editing ? editing.id : '') + '" data-return="' + (opts.returnDetail ? '1' : '') + '" novalidate>' +
      '<div class="field"><label>所属部门 <em>*</em></label><select class="select" name="deptId">' + deptOpts + '</select></div>' +
      '<div class="field"><label>名称（姓名 / 岗位 / 房间）<em>*</em></label><input class="input" name="name" value="' + esc(e.name) + '" placeholder="如：张三 / 市场部 / 配电间" maxlength="30" autocomplete="off"></div>' +
      '<div class="field"><label>类别</label><div class="seg" id="kindSeg">' +
      KINDS.map(function (k) { return '<button type="button" class="' + (e.kind === k ? 'on' : '') + '" data-act="set-kind" data-kind="' + k + '">' + kindLabel(k) + (k === 'person' ? '' : k === 'post' ? ' / 科室' : ' / 房间') + '</button>'; }).join('') +
      '</div><input type="hidden" name="kind" value="' + e.kind + '"></div>' +
      '<div class="field"><label>职务 / 说明 <span>选填</span></label><input class="input" name="title" value="' + esc(e.title || '') + '" placeholder="如：党委副书记、总经理" maxlength="30" autocomplete="off"></div>' +
      '<div class="field"><label>分机号 <span>2–5 位数字，多个用顿号或空格分隔</span></label><input class="input" name="ext" value="' + esc((e.ext || []).join('、')) + '" placeholder="如：318 或 559、710" inputmode="numeric" autocomplete="off"></div>' +
      '<div class="field"><label>直线 / 手机 <span>7 位及以上号码</span></label><input class="input" name="direct" value="' + esc((e.direct || []).join('、')) + '" placeholder="如：65552554、13800000000" inputmode="tel" autocomplete="off"></div>' +
      '<div class="field-row">' +
      '<div class="field"><label>办公地点 <span>选填</span></label><input class="input" name="room" value="' + esc(e.room || '') + '" placeholder="如：2 号楼 305" maxlength="30" autocomplete="off"></div>' +
      '<div class="field"><label>所属所区</label><select class="select" name="campus"><option value="" ' + (!e.campus ? 'selected' : '') + '>跟随部门</option>' +
      CAMPUSES.map(function (c) { return '<option value="' + c + '" ' + (e.campus === c ? 'selected' : '') + '>' + c + '</option>'; }).join('') + '</select></div>' +
      '</div>' +
      '<div class="field"><label>备注 <span>选填</span></label><textarea class="textarea" name="remark" placeholder="如：AB 角、值班手机、传真同号等" maxlength="120">' + esc(e.remark || '') + '</textarea></div>' +
      '<div class="warn-box" id="dupWarn" hidden></div>' +
      '<div class="sheet-actions"><button type="button" class="btn ghost" data-act="close-layer">取消</button><button type="submit" class="btn" id="entrySubmit">' + (editing ? '保存修改' : '保存并添加') + '</button></div>' +
      '</form>'
    );
    if (opts.replace) replaceLayer('sheet', html); else pushLayer('sheet', html);
  }
  function readEntryForm(form) {
    const fd = new FormData(form);
    const extRaw = splitNums(fd.get('ext'));
    const dirRaw = splitNums(fd.get('direct'));
    // 自动纠正：填错栏位的号码自动归位
    const ext = uniq(extRaw.filter(isExt).concat(dirRaw.filter(isExt)));
    const direct = uniq(dirRaw.filter(function (n) { return !isExt(n); }).concat(extRaw.filter(function (n) { return !isExt(n); })));
    return {
      deptId: String(fd.get('deptId') || ''),
      name: String(fd.get('name') || '').trim(),
      kind: String(fd.get('kind') || 'person'),
      title: String(fd.get('title') || '').trim(),
      ext: ext,
      direct: direct,
      room: String(fd.get('room') || '').trim(),
      campus: String(fd.get('campus') || ''),
      remark: String(fd.get('remark') || '').trim(),
      fav: !!((entryById(form.dataset.id) || {}).fav)
    };
  }
  function handleEntrySubmit(form) {
    const id = form.dataset.id || '';
    const data = readEntryForm(form);
    const warn = $('#dupWarn', form);
    if (!deptMap.has(data.deptId)) { toast('请选择所属部门'); return; }
    if (!data.name) { toast('请填写名称'); const el = form.elements.name; el.focus(); return; }
    const nums = data.ext.concat(data.direct);
    if (!nums.length) { toast('请至少填写一个分机号或直线号'); const el = form.elements.ext; el.focus(); return; }
    const bad = nums.filter(function (n) { return !/^[\d\-+()]+$/.test(n); });
    if (bad.length) { toast('号码只能包含数字、空格、+ 和 -：' + bad[0]); return; }
    const dups = dupsOf(nums, id);
    if (dups.length && form.dataset.ack !== '1') {
      warn.hidden = false;
      warn.innerHTML = icon('alert') + '<div><b>号码重复提醒</b><br>' + dups.slice(0, 4).map(function (x) {
        return esc(x.number) + ' 已被「' + esc(x.entry.name) + '」（' + esc(deptName(x.entry.deptId)) + '）使用';
      }).join('<br>') + (dups.length > 4 ? '<br>…等 ' + dups.length + ' 处' : '') + '<br>确认无误请再次点击保存。</div>';
      form.dataset.ack = '1';
      const btn = $('#entrySubmit', form);
      if (btn) btn.textContent = (id ? '仍然保存修改' : '仍然保存');
      warn.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    let saved;
    if (id) saved = updateEntry(id, data);
    else saved = addEntry(data);
    const returnDetail = form.dataset.return === '1';
    render();
    if (returnDetail && saved) { replaceLayer('sheet', entryDetailHTML(saved.id)); }
    else closeLayer();
    toast(id ? '已保存修改' : '已添加「' + data.name + '」');
  }

  /* ============================ 部门表单 ============================ */
  function openDeptForm(id) {
    const d = id ? deptMap.get(id) : null;
    pushLayer('sheet', sheetHTML(
      '<div class="sheet-head"><div><div class="sheet-title">' + (d ? '编辑部门' : '新增部门') + '</div><div class="sheet-sub">部门用于归类号码条目，可随时调整</div></div>' +
      '<button class="icon-btn plain" data-act="close-layer" aria-label="关闭">' + icon('x') + '</button></div>' +
      '<form class="form" id="deptForm" data-id="' + (d ? d.id : '') + '" novalidate>' +
      '<div class="field"><label>部门名称 <em>*</em></label><input class="input" name="name" value="' + esc(d ? d.name : '') + '" placeholder="如：检测中心 / 综合管理部" maxlength="30" autocomplete="off"></div>' +
      '<div class="field"><label>所属所区</label><select class="select" name="campus">' +
      CAMPUSES.map(function (c) { return '<option ' + ((d ? d.campus : '虹口所区') === c ? 'selected' : '') + '>' + c + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label>备注 <span>选填</span></label><input class="input" name="remark" value="' + esc(d ? d.remark || '' : '') + '" placeholder="如：检测 · 校准 · 标样" maxlength="40" autocomplete="off"></div>' +
      '<div class="sheet-actions"><button type="button" class="btn ghost" data-act="close-layer">取消</button><button type="submit" class="btn">' + (d ? '保存修改' : '保存') + '</button></div>' +
      '</form>'
    ));
  }
  function handleDeptSubmit(form) {
    const id = form.dataset.id || '';
    const fd = new FormData(form);
    const name = String(fd.get('name') || '').trim();
    const campus = String(fd.get('campus') || '虹口所区');
    const remark = String(fd.get('remark') || '').trim();
    if (!name) { toast('请填写部门名称'); form.elements.name.focus(); return; }
    const clash = db.departments.find(function (d) { return d.name === name && d.id !== id; });
    if (clash) { toast('已存在同名部门「' + name + '」'); return; }
    if (id) {
      updateDept(id, { name: name, campus: campus, remark: remark });
      closeLayer(); render(); toast('已保存部门信息');
    } else {
      const d = addDept({ name: name, campus: campus, remark: remark });
      closeLayerAndGo('#/dept/' + d.id);
      toast('已新增部门「' + name + '」');
    }
  }

  /* ============================ 删除条目 / 部门 ============================ */
  async function handleDeleteEntry(id, ctx) {
    const e = entryById(id);
    if (!e) return;
    const nums = e.ext.concat(e.direct).join('、');
    const ok = await confirmDlg({
      title: '删除这条号码？', iconName: 'trash', danger: true, okText: '删除',
      message: '「' + e.name + '」' + (nums ? '（' + nums + '）' : '') + ' 将被移入回收站，可随时恢复。'
    });
    if (!ok) return;
    const tr = deleteEntry(id);
    if (ctx === 'detail') closeAllLayers();
    render();
    toast('已移入回收站', { action: '撤销', onAction: function () { const r = restoreTrash(tr.id); render(); toast(r.ok ? '已恢复' : (r.msg || '恢复失败')); } });
  }
  async function handleDeleteDept(id) {
    const d = deptMap.get(id);
    if (!d) return;
    const n = entriesOf(id).length;
    const ok = await confirmDlg({
      title: '删除部门「' + d.name + '」？', iconName: 'trash', danger: true, okText: '删除部门',
      message: '该部门下的 ' + n + ' 条号码将一并移入回收站，可在「我的 → 回收站」中整体恢复。'
    });
    if (!ok) return;
    const tr = deleteDept(id);
    if (route.name === 'dept' && route.id === id) go('#/depts'); else render();
    toast('已删除部门及 ' + n + ' 条号码', { action: '撤销', onAction: function () { const r = restoreTrash(tr.id); render(); toast(r.ok ? '已恢复' : (r.msg || '恢复失败')); } });
  }

  /* ============================ 回收站 / 日志 / 体检 ============================ */
  function trashSheetHTML() {
    const items = db.trash;
    return sheetHTML(
      '<div class="sheet-head"><div><div class="sheet-title">回收站</div><div class="sheet-sub">共 ' + items.length + ' 项 · 恢复后回到原部门</div></div>' +
      '<button class="icon-btn plain" data-act="close-layer" aria-label="关闭">' + icon('x') + '</button></div>' +
      (items.length ?
        '<div class="list">' + items.map(function (it) {
          const isDept = it.kind === 'dept';
          const title = isDept ? '部门「' + esc(it.dept.name) + '」' : esc(it.entry.name);
          const sub = isDept
            ? (it.entries || []).length + ' 条号码 · ' + relTime(it.at) + ' 删除'
            : esc(deptName(it.entry.deptId)) + ' · ' + (esc(it.entry.ext.concat(it.entry.direct).join('、')) || '无号码') + ' · ' + relTime(it.at) + ' 删除';
          return '<div class="trash-item"><div class="t-main"><div class="t-name">' + title + '</div><div class="t-sub">' + sub + '</div></div>' +
            '<button class="btn sm soft" data-act="restore-trash" data-tid="' + it.id + '">' + icon('restore') + '恢复</button>' +
            '<button class="icon-btn sm danger" data-act="purge-trash" data-tid="' + it.id + '" aria-label="彻底删除">' + icon('trash') + '</button></div>';
        }).join('') + '</div>' +
        '<div class="sheet-actions"><button class="btn danger-ghost" data-act="empty-trash">' + icon('trash') + '清空回收站</button></div>'
        : emptyHTML('trash', '回收站是空的', '删除的号码条目或部门会暂存在这里，可以随时恢复。'))
    );
  }
  function logsSheetHTML() {
    const logs = db.logs.slice(0, 150);
    return sheetHTML(
      '<div class="sheet-head"><div><div class="sheet-title">操作日志</div><div class="sheet-sub">最近 ' + logs.length + ' 条变更记录</div></div>' +
      '<button class="icon-btn plain" data-act="close-layer" aria-label="关闭">' + icon('x') + '</button></div>' +
      (logs.length ? '<div class="list">' + logs.map(logRowHTML).join('') + '</div>' : emptyHTML('history', '还没有操作记录', '新增、修改、删除、导入等操作都会记录在这里。'))
    );
  }
  function checkupSheetHTML() {
    const cu = checkupData();
    const okAll = !cu.dup.length && !cu.noNum.length && !cu.emptyDepts.length;
    let html = '<div class="sheet-head"><div><div class="sheet-title">号码体检</div><div class="sheet-sub">自动检查重复号码、缺号码条目与空部门</div></div>' +
      '<button class="icon-btn plain" data-act="close-layer" aria-label="关闭">' + icon('x') + '</button></div>';
    html += '<div class="detail-info" style="margin-top:0"><div class="info-line"><span>重复号码</span><b>' + cu.dup.length + ' 组</b></div>' +
      '<div class="info-line"><span>缺少号码</span><b>' + cu.noNum.length + ' 条</b></div>' +
      '<div class="info-line"><span>空部门</span><b>' + cu.emptyDepts.length + ' 个</b></div></div>';
    if (okAll) html += emptyHTML('shield', '名册很健康', '没有发现重复号码、缺号码条目或空部门。');
    if (cu.dup.length) {
      html += '<div class="group-title">重复号码（' + cu.dup.length + ' 组）</div>';
      html += cu.dup.map(function (g) {
        return '<div class="dup-group"><div class="dup-num">' + esc(g.number) + '</div><div class="dup-entries">' + g.entries.map(function (e) {
          return '<button class="dup-chip" data-act="dup-open" data-id="' + e.id + '">' + esc(e.name) + '<small>' + esc(deptName(e.deptId)) + '</small></button>';
        }).join('') + '</div></div>';
      }).join('');
    }
    if (cu.noNum.length) {
      html += '<div class="group-title">缺少号码的条目（' + cu.noNum.length + ' 条）</div><div class="list">' + cu.noNum.map(function (e) {
        return '<div class="row" data-act="dup-open" data-id="' + e.id + '">' + avatarHTML(e) +
          '<div class="r-main"><div class="r-name">' + esc(e.name) + '</div><div class="r-sub">' + esc(deptName(e.deptId)) + '</div></div><div class="r-side">' + icon('chevRight') + '</div></div>';
      }).join('') + '</div>';
    }
    if (cu.emptyDepts.length) {
      html += '<div class="group-title">空部门（' + cu.emptyDepts.length + ' 个）</div><div class="list">' + cu.emptyDepts.map(function (d) {
        return '<div class="row" data-act="godept-sheet" data-id="' + d.id + '"><span class="av c' + colorOf(d.name) + '">' + esc(String(d.name).charAt(0)) + '</span>' +
          '<div class="r-main"><div class="r-name">' + esc(d.name) + '</div><div class="r-sub">暂未录入号码</div></div><div class="r-side">' + icon('chevRight') + '</div></div>';
      }).join('') + '</div>';
    }
    return sheetHTML(html);
  }

  /* ============================ 帮助 / 数据存储说明 ============================ */
  function helpSheetHTML() {
    const org = db.org;
    return sheetHTML(
      '<div class="sheet-head"><div><div class="sheet-title">使用说明</div><div class="sheet-sub">掌上号簿 v1.0</div></div>' +
      '<button class="icon-btn plain" data-act="close-layer" aria-label="关闭">' + icon('x') + '</button></div>' +
      '<div class="help-body">' +
      '<h4>' + icon('phone') + '查号与拨号</h4>' +
      '<ul><li>首页顶部搜索框或底部「查号」：输入姓名、部门、分机、直线任意片段，也支持拼音首字母（如 <code>zhangjie</code>、<code>zj</code>）。</li>' +
      '<li>轻点蓝色号码胶囊即可呼出系统拨号盘；进入条目详情后还可以复制号码、收藏或编辑。</li>' +
      '<li>「常用」页会保存你的收藏与最近拨打记录，首页的「常用号码」也会同步显示。</li></ul>' +
      '<h4>' + icon('edit') + '维护名册（运维员）</h4>' +
      '<ul><li>「部门 → 新增部门」新建部门；进入部门后可「新增号码」。</li>' +
      '<li>条目支持人员、岗位/科室、场所/房间三种类别；分机与直线可各填多个，号码填错栏位会自动归位。</li>' +
      '<li>保存时若号码与其他条目重复，会给出提醒，确认无误后可再次点击保存。</li>' +
      '<li>删除的条目/部门先进入「回收站」，可恢复；重要变更可在「操作日志」中追溯。</li></ul>' +
      '<h4>' + icon('upload') + '批量导入 / 导出</h4>' +
      '<ul><li>推荐在「我的 → 下载导入模板」按表头填写后导入；表头列：部门、名称、类别、分机、直线/手机、办公地点、所属所区、收藏、备注。</li>' +
      '<li>也支持直接导入手工整理的单表：表头至少包含「部门」「名称」「分机/直线/号码」中的两列；若没有表头，则按「部门、名称、号码」三列顺序识别。</li>' +
      '<li>导入时可选择「合并导入」（同部门同名更新，其余保留）或「覆盖导入」（先清空再导入）。</li>' +
      '<li>「导出 Excel」含部门与号码条目两个工作表，可直接作为下次导入的源文件，也便于打印。</li></ul>' +
      '<h4>' + icon('globe') + '安装到安卓手机</h4>' +
      '<ol><li>方式一（无需安装包）：用手机浏览器打开本应用地址，在浏览器菜单里选择「添加到桌面 / 添加到主屏幕」，桌面会出现图标，离线也能打开。</li>' +
      '<li>方式二（APK）：用 Android Studio 打开随附的 <code>android/</code> 工程打包，或使用 GitHub Actions 自动构建（见 README）。</li></ol>' +
      '<h4>' + icon('shield') + '数据与备份</h4>' +
      '<ul><li>默认数据保存在本机浏览器中，不上传网络；清理浏览器数据或更换手机前，请先「导出 JSON 备份」。</li>' +
      '<li>同一局域网内网电脑运行 <code>node server.js</code> 后，手机访问 <code>http://电脑IP:8080</code>，应用会自动切换为共享模式，多人共用一份名册。</li>' +
      '<li>当前名册：' + esc(org.name) + '，' + stats().depts + ' 个部门、' + stats().entries + ' 条号码条目。</li></ul>' +
      '</div>'
    );
  }
  function syncInfoSheetHTML() {
    const si = syncInfo();
    const url = location.protocol === 'file:' ? '（当前为本地文件打开）' : location.origin;
    return sheetHTML(
      '<div class="sheet-head"><div><div class="sheet-title">数据存储与共享</div><div class="sheet-sub">当前模式：' + (si.cls === 'local' ? '本机存储' : '局域网共享') + '</div></div>' +
      '<button class="icon-btn plain" data-act="close-layer" aria-label="关闭">' + icon('x') + '</button></div>' +
      '<div class="help-body">' +
      (si.cls === 'local'
        ? '<p>当前数据保存在<b>这台设备</b>的浏览器存储中，离线可用，但不会自动同步到其他手机。</p>' +
          '<h4>' + icon('globe') + '开启多人共享（推荐给运维员）</h4>' +
          '<ol><li>在一台内网电脑上安装 Node.js（18 及以上），进入本应用目录执行 <code>node server.js</code>。</li>' +
          '<li>终端会打印形如 <code>http://192.168.x.x:8080</code> 的地址。</li>' +
          '<li>手机连接同一局域网 / Wi-Fi 后，用浏览器打开该地址；应用检测到共享服务后会自动切换为「已同步」模式。</li>' +
          '<li>此后任何手机上的增删改，约 1 秒内写入电脑上的 <code>data/db.json</code>，其他手机每 15 秒自动拉取；首次连接时会把本机名册上传作为初始数据。</li></ol>' +
          '<p>当前地址：<code>' + esc(url) + '</code></p>'
        : '<p>已连接共享服务：<code>' + esc(url) + '/api/db</code>，修改会自动保存到服务器的 <code>data/db.json</code>，其他设备会自动刷新。</p>' +
          '<ul><li>服务器离线时会先暂存在本机，恢复后自动补传（右上角显示「离线待同步」）。</li>' +
          '<li>建议运维员定期在「我的 → 导出 JSON 备份」保留一份离线备份。</li></ul>') +
      '</div>'
    );
  }

  /* ============================ 导入导出 ============================ */
  function entryKindText(k) { return kindLabel(k); }
  function entriesExportRows() {
    const rows = [];
    sortedDepts().forEach(function (d) {
      entriesOf(d.id).forEach(function (e) {
        rows.push([d.name, e.name, entryKindText(e.kind), e.ext.join('、'), e.direct.join('、'), e.room || '', e.campus || '', e.fav ? '是' : '', e.remark || '']);
      });
    });
    return rows;
  }
  const ENTRY_HEAD = ['部门', '名称', '类别', '分机', '直线/手机', '办公地点', '所属所区', '收藏', '备注'];
  function buildWorkbook() {
    const deptRows = [['部门名称', '所属所区', '备注']];
    sortedDepts().forEach(function (d) { deptRows.push([d.name, d.campus || '虹口所区', d.remark || '']); });
    const wsDept = XLSX.utils.aoa_to_sheet(deptRows);
    wsDept['!cols'] = [{ wch: 28 }, { wch: 12 }, { wch: 26 }];
    const wsEntry = XLSX.utils.aoa_to_sheet([ENTRY_HEAD].concat(entriesExportRows()));
    wsEntry['!cols'] = [{ wch: 24 }, { wch: 20 }, { wch: 8 }, { wch: 14 }, { wch: 26 }, { wch: 16 }, { wch: 10 }, { wch: 6 }, { wch: 26 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, wsDept, '部门');
    XLSX.utils.book_append_sheet(wb, wsEntry, '号码条目');
    return wb;
  }
  function downloadBlob(blob, filename) {
    const bridge = window.AndroidSaver;
    if (bridge && typeof bridge.saveBase64 === 'function') {
      const fr = new FileReader();
      fr.onload = function () {
        const b64 = String(fr.result).split(',')[1] || '';
        try {
          const ok = bridge.saveBase64(filename, blob.type || 'application/octet-stream', b64);
          toast(ok === false ? '保存失败，请检查存储空间后重试' : '已保存到「下载」文件夹：' + filename, { duration: 3200 });
        } catch (err) { toast('保存失败：' + err); }
      };
      fr.onerror = function () { toast('读取导出内容失败'); };
      fr.readAsDataURL(blob);
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename; a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 5000);
    toast('已导出：' + filename, { duration: 2600 });
  }
  function exportXlsx() {
    const out = XLSX.write(buildWorkbook(), { bookType: 'xlsx', type: 'array' });
    downloadBlob(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), '通讯录备份_' + fileTs() + '.xlsx');
  }
  function exportCsv() {
    const rows = [['序号', '部门', '名称', '类别', '分机', '直线/手机', '办公地点', '所属所区', '收藏', '备注']];
    entriesExportRows().forEach(function (r, i) { rows.push([i + 1].concat(r)); });
    const csv = rows.map(function (r) {
      return r.map(function (c) {
        const s = String(c == null ? '' : c);
        return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      }).join(',');
    }).join('\r\n');
    downloadBlob(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }), '通讯录_' + fileTs() + '.csv');
  }
  function exportJson() {
    const payload = { app: 'phonebook', version: 1, exportedAt: new Date().toISOString(), org: db.org, data: db };
    downloadBlob(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }), '号簿备份_' + fileTs() + '.json');
  }
  function downloadTemplate() {
    const wb = XLSX.utils.book_new();
    const wsRead = XLSX.utils.aoa_to_sheet([
      ['掌上号簿 · 导入模板填写说明'],
      [''],
      ['1. 只需在「部门」「号码条目」两张工作表中从第 2 行起逐行填写，表头请勿修改或删除。'],
      ['2. 「部门」表：部门名称必填；所属所区可填 虹口所区 / 宝山所区，留空默认虹口所区。'],
      ['3. 「号码条目」表：部门（须与部门表一致）、名称必填；类别填 人员 / 岗位 / 场所（留空按人员处理）。'],
      ['4. 分机填 2–5 位数字；直线/手机填 7 位及以上号码；多个号码用顿号「、」或空格隔开。'],
      ['5. 所属所区留空表示跟随部门；收藏填「是」会出现在常用页与首页。'],
      [''],
      ['填写示例（请勿把示例行直接留在数据表里）：'],
      ['部门', '名称', '类别', '分机', '直线/手机', '办公地点', '所属所区', '收藏', '备注'],
      ['检测中心', '张三', '人员', '318', '65551234', '2 号楼 305', '', '是', 'AB 角'],
      ['检测中心', '力学测试办公室', '岗位', '513、514', '', '3 号楼 201', '', '', ''],
      ['质量安全部', '门卫值班室', '场所', '200、305', '', '1 号楼 1 楼', '虹口所区', '', '']
    ]);
    wsRead['!cols'] = [{ wch: 24 }, { wch: 18 }, { wch: 10 }, { wch: 16 }, { wch: 22 }, { wch: 14 }, { wch: 12 }, { wch: 8 }, { wch: 20 }];
    const wsDept = XLSX.utils.aoa_to_sheet([['部门名称', '所属所区', '备注']]);
    wsDept['!cols'] = [{ wch: 28 }, { wch: 12 }, { wch: 26 }];
    const wsEntry = XLSX.utils.aoa_to_sheet([ENTRY_HEAD]);
    wsEntry['!cols'] = [{ wch: 24 }, { wch: 20 }, { wch: 8 }, { wch: 14 }, { wch: 26 }, { wch: 16 }, { wch: 10 }, { wch: 6 }, { wch: 26 }];
    XLSX.utils.book_append_sheet(wb, wsRead, '填写说明');
    XLSX.utils.book_append_sheet(wb, wsDept, '部门');
    XLSX.utils.book_append_sheet(wb, wsEntry, '号码条目');
    const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    downloadBlob(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), '掌上号簿_导入模板.xlsx');
  }

  /* ---------- 解析 ---------- */
  function decodeText(buf) {
    const bytes = new Uint8Array(buf);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\uFEFF/, ''); }
    catch (e) {
      try { return new TextDecoder('gbk').decode(bytes); }
      catch (e2) { return new TextDecoder('utf-8').decode(bytes).replace(/^\uFEFF/, ''); }
    }
  }
  function parseCSV(text) {
    const lines = text.split('\n');
    const first = lines[0] || '';
    const delim = first.split('\t').length > first.split(',').length ? '\t' : (first.split(';').length > first.split(',').length ? ';' : ',');
    const rows = [];
    let row = [], cur = '', inQ = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQ) {
        if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else inQ = false; }
        else cur += ch;
      } else if (ch === '"') inQ = true;
      else if (ch === delim) { row.push(cur); cur = ''; }
      else if (ch === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
      else if (ch === '\r') { /* skip */ }
      else cur += ch;
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    return rows.map(function (r) { return r.map(function (c) { return String(c).trim(); }); }).filter(function (r) { return r.some(function (c) { return c !== ''; }); });
  }
  function normHeader(s) { return String(s || '').replace(/\s+/g, '').replace(/[（）()：:]/g, '').toLowerCase(); }
  const HEAD_PATTERNS = {
    dept: /^(部门|所属部门|部门名称|科室|单位|部门科室)$/,
    name: /^(名称|姓名|岗位|联系人|条目|岗位名称|人员|名称姓名)$/,
    kind: /^(类别|类型|分类)$/,
    ext: /^(分机|分机号|内线|内线号码|分机号码)$/,
    direct: /^(直线|直线手机|直线\/手机|手机|电话|电话号码|直线电话|号码|长号|直线号码|手机号)$/,
    room: /^(办公地点|地点|房间|办公室|房间号)$/,
    campus: /^(所属所区|所区|园区|校区)$/,
    fav: /^(收藏|常用|是否收藏)$/,
    remark: /^(备注|说明|备注说明)$/
  };
  function mapHeader(row) {
    const cols = {};
    row.forEach(function (c, i) {
      const h = normHeader(c);
      if (!h) return;
      Object.keys(HEAD_PATTERNS).forEach(function (k) {
        if (cols[k] === undefined && HEAD_PATTERNS[k].test(h)) cols[k] = i;
      });
    });
    return cols;
  }
  function parseImport(entryAOA, deptAOA) {
    if (!entryAOA || !entryAOA.length) throw new Error('文件中没有可导入的数据');
    let hIdx = -1, cols = null;
    for (let i = 0; i < Math.min(5, entryAOA.length); i++) {
      const c = mapHeader(entryAOA[i] || []);
      if (c.name !== undefined && Object.keys(c).length >= 2) { hIdx = i; cols = c; break; }
    }
    if (hIdx < 0) {
      const ok = entryAOA.every(function (r) { return r.length >= 3; });
      if (!ok) throw new Error('未识别到表头，请使用「下载导入模板」生成的表格，或确保首行包含「部门、名称、分机/直线」等列名');
    }
    const get = function (r, key) { return (cols && cols[key] !== undefined) ? String(r[cols[key]] == null ? '' : r[cols[key]]).trim() : ''; };
    const rows = []; let skipped = 0;
    for (let i = hIdx + 1; i < entryAOA.length; i++) {
      const r = entryAOA[i] || [];
      if (!r.some(function (c) { return String(c == null ? '' : c).trim() !== ''; })) continue;
      let deptName, name, kindRaw, extRaw, dirRaw, room, campus, favRaw, remark;
      if (hIdx < 0) {
        const a = r.map(function (x) { return String(x == null ? '' : x).trim(); });
        deptName = a[0] || ''; name = a[1] || ''; kindRaw = ''; extRaw = ''; dirRaw = a.slice(2).join('、'); room = ''; campus = ''; favRaw = ''; remark = a[4] || '';
      } else {
        deptName = get(r, 'dept'); name = get(r, 'name'); kindRaw = get(r, 'kind'); extRaw = get(r, 'ext'); dirRaw = get(r, 'direct');
        room = get(r, 'room'); campus = get(r, 'campus'); favRaw = get(r, 'fav'); remark = get(r, 'remark');
      }
      if (!name && !extRaw && !dirRaw) { skipped++; continue; }
      if (!name) name = '未命名条目';
      const extRawNums = splitNums(extRaw), dirRawNums = splitNums(dirRaw);
      const ext = uniq(extRawNums.filter(isExt).concat(dirRawNums.filter(isExt)));
      const direct = uniq(dirRawNums.filter(function (n) { return !isExt(n); }).concat(extRawNums.filter(function (n) { return !isExt(n); })));
      if (!ext.length && !direct.length) { skipped++; continue; }
      rows.push({
        deptName: deptName || '未分组', name: name, kind: kindFromLabel(kindRaw), title: '',
        ext: ext, direct: direct, room: room, campus: CAMPUSES.indexOf(campus) >= 0 ? campus : '',
        fav: /^(是|1|true|y|yes|√|★)$/i.test(favRaw), remark: remark
      });
    }
    const deptDefs = [];
    if (deptAOA && deptAOA.length) {
      let dh = -1, dcols = null;
      for (let i = 0; i < Math.min(5, deptAOA.length); i++) {
        const c = mapHeader(deptAOA[i] || []);
        if (c.dept !== undefined || c.name !== undefined) { dh = i; dcols = c; break; }
      }
      if (dh >= 0) {
        const getD = function (r, key) { return dcols[key] !== undefined ? String(r[dcols[key]] == null ? '' : r[dcols[key]]).trim() : ''; };
        for (let i = dh + 1; i < deptAOA.length; i++) {
          const r = deptAOA[i] || [];
          const nm = getD(r, 'dept') || getD(r, 'name');
          if (!nm) continue;
          deptDefs.push({ name: nm, campus: CAMPUSES.indexOf(getD(r, 'campus')) >= 0 ? getD(r, 'campus') : '', remark: getD(r, 'remark') });
        }
      }
    }
    // 补全条目中引用到但部门表里没有的部门
    const known = new Set(deptDefs.map(function (d) { return d.name; }));
    rows.forEach(function (r) { if (!known.has(r.deptName)) { known.add(r.deptName); deptDefs.push({ name: r.deptName, campus: '', remark: '' }); } });
    return { deptDefs: deptDefs, rows: rows, skipped: skipped };
  }
  function openImportPreview(parsed, fileName) {
    pendingImport = parsed;
    const nums = parsed.rows.reduce(function (n, r) { return n + r.ext.length + r.direct.length; }, 0);
    pushLayer('modal', modalHTML(
      '<div class="m-emoji">' + icon('upload') + '</div><h3>导入预览</h3>' +
      '<p style="text-align:left;line-height:1.8">文件「' + esc(fileName) + '」中识别到：<br>' +
      '· <b>' + parsed.rows.length + '</b> 条号码条目（共 ' + nums + ' 个号码）<br>' +
      '· <b>' + parsed.deptDefs.length + '</b> 个部门' +
      (parsed.skipped ? '<br>· 已跳过 ' + parsed.skipped + ' 行无名称或无号码的数据' : '') + '</p>' +
      '<p style="margin-top:9px;text-align:left;font-size:.78rem;color:var(--muted);line-height:1.7">合并导入：按「部门 + 名称」更新已有条目，其余保留。<br>覆盖导入：先清空现有名册，再导入本文件。</p>' +
      '<div style="display:flex;flex-direction:column;gap:8px;margin-top:15px">' +
      '<button class="btn block" data-act="import-merge">合并导入</button>' +
      '<button class="btn block danger-ghost" data-act="import-replace">覆盖导入</button>' +
      '<button class="btn block ghost" data-act="close-layer">取消</button></div>'
    ));
  }
  function applyImport(parsed, mode) {
    if (mode === 'replace') { db.departments = []; db.entries = []; }
    rebuildIndex();
    const deptByName = new Map();
    let maxOrder = 1;
    db.departments.forEach(function (d) { deptByName.set(String(d.name).trim(), d); maxOrder = Math.max(maxOrder, d.order || 0); });
    function ensureDept(nm, campus, remark) {
      nm = String(nm || '').trim() || '未分组';
      let d = deptByName.get(nm);
      if (!d) {
        d = { id: uid('d'), name: nm, campus: campus || '虹口所区', remark: remark || '', order: ++maxOrder, createdAt: Date.now(), updatedAt: Date.now() };
        db.departments.push(d); deptByName.set(nm, d);
      } else if (mode === 'replace') {
        if (campus) d.campus = campus;
        if (remark) d.remark = remark;
      }
      return d;
    }
    parsed.deptDefs.forEach(function (dd) { ensureDept(dd.name, dd.campus, dd.remark); });
    const idx = new Map();
    db.entries.forEach(function (e) { idx.set(e.deptId + '\u0001' + e.name, e); });
    let added = 0, updated = 0;
    parsed.rows.forEach(function (r) {
      const d = ensureDept(r.deptName, '', '');
      const key = d.id + '\u0001' + r.name;
      let e = idx.get(key);
      if (e) {
        Object.assign(e, { kind: r.kind, ext: r.ext, direct: r.direct, room: r.room, campus: r.campus, remark: r.remark, fav: r.fav, updatedAt: Date.now() });
        updated++;
      } else {
        e = { id: uid('e'), deptId: d.id, name: r.name, title: '', kind: r.kind, ext: r.ext, direct: r.direct, room: r.room, campus: r.campus, remark: r.remark, fav: r.fav, createdAt: Date.now(), updatedAt: Date.now() };
        db.entries.push(e); idx.set(key, e); added++;
      }
    });
    addLog('import', (mode === 'replace' ? '覆盖导入' : '合并导入') + '：新增 ' + added + ' 条、更新 ' + updated + ' 条号码，现有 ' + db.departments.length + ' 个部门、' + db.entries.length + ' 条条目');
    commit();
    pendingImport = null;
    closeAllLayers();
    renderAll();
    toast('导入完成：新增 ' + added + ' 条，更新 ' + updated + ' 条', { duration: 3200 });
  }
  async function handleImportFile(file) {
    try {
      const buf = await file.arrayBuffer();
      let parsed;
      if (/\.(xlsx|xls)$/i.test(file.name)) {
        const wb = XLSX.read(buf, { type: 'array' });
        const names = wb.SheetNames || [];
        const sEntry = names.find(function (n) { return /条目|号码|人员|entries/i.test(n); }) || names[0];
        const sDept = names.find(function (n) { return /部门|dept/i.test(n); });
        const toAOA = function (name) { return XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: '', raw: false, blankrows: false }); };
        const entryAOA = sEntry ? toAOA(sEntry) : [];
        const deptAOA = (sDept && sDept !== sEntry) ? toAOA(sDept) : null;
        parsed = parseImport(entryAOA, deptAOA);
      } else {
        const aoa = parseCSV(decodeText(buf));
        parsed = parseImport(aoa, null);
      }
      if (!parsed.rows.length) throw new Error('没有识别到有效的号码条目，请检查文件内容');
      openImportPreview(parsed, file.name);
    } catch (err) {
      toast((err && err.message) ? err.message : '文件解析失败', { duration: 3800 });
    }
  }
  function handleJsonFile(file) {
    const fr = new FileReader();
    fr.onload = async function () {
      try {
        const j = JSON.parse(String(fr.result));
        const d = j && j.data ? j.data : j;
        if (!d || !Array.isArray(d.entries) || !Array.isArray(d.departments)) throw new Error('备份文件格式不正确');
        const ok = await confirmDlg({
          title: '导入备份并覆盖？', iconName: 'upload', danger: true, okText: '覆盖导入',
          message: '备份中包含 ' + d.departments.length + ' 个部门、' + d.entries.length + ' 条号码。导入后会替换当前全部数据（含回收站与日志）。'
        });
        if (!ok) return;
        db = normalizeDB(d);
        addLog('import', '从备份文件恢复数据：' + db.departments.length + ' 个部门、' + db.entries.length + ' 条号码');
        commit();
        rebuildIndex();
        closeAllLayers();
        renderAll();
        toast('备份已恢复', { duration: 2600 });
      } catch (err) {
        toast((err && err.message) ? err.message : '备份文件解析失败', { duration: 3600 });
      }
    };
    fr.onerror = function () { toast('读取文件失败'); };
    fr.readAsText(file);
  }

  /* ============================ 事件处理 ============================ */
  async function onClick(ev) {
    const el = ev.target.closest ? ev.target.closest('[data-act]') : null;
    if (!el) return;
    const act = el.dataset.act;
    if (act === 'overlay') {
      if (ev.target === el) closeLayer();
      return;
    }
    if (act === 'dial') {
      const e = el.dataset.eid ? entryById(el.dataset.eid) : null;
      dial(el.dataset.num, e);
      return;
    }
    if (act === 'copy') { copyText(el.dataset.text); return; }
    if (act === 'fav') {
      toggleFav(el.dataset.id);
      if (layers.length) { const top = layerTop(); if (top && top.kind === 'sheet') replaceLayer('sheet', entryDetailHTML(el.dataset.id)); }
      render();
      return;
    }
    if (act === 'fav-detail') {
      toggleFav(el.dataset.id);
      replaceLayer('sheet', entryDetailHTML(el.dataset.id));
      render();
      return;
    }
    if (act === 'open-entry') { openEntryDetail(el.dataset.id); return; }
    if (act === 'edit-entry') {
      const ctx = el.dataset.ctx === 'detail';
      openEntryForm(el.dataset.id, { replace: ctx, returnDetail: ctx });
      return;
    }
    if (act === 'del-entry') { handleDeleteEntry(el.dataset.id, el.dataset.ctx || ''); return; }
    if (act === 'add-entry') { openEntryForm(null, { deptId: el.dataset.dept || '' }); return; }
    if (act === 'add-dept') { openDeptForm(); return; }
    if (act === 'edit-dept') { openDeptForm(el.dataset.id); return; }
    if (act === 'del-dept') { handleDeleteDept(el.dataset.id); return; }
    if (act === 'godept') { closeLayerAndGo('#/dept/' + el.dataset.id); return; }
    if (act === 'godept-sheet') { closeLayerAndGo('#/dept/' + el.dataset.id); return; }
    if (act === 'go-depts') { go('#/depts'); return; }
    if (act === 'close-layer') { closeLayer(); return; }
    if (act === 'confirm-yes') {
      const cb = pendingConfirm;
      const top = layerTop();
      if (top) top.onPop = null; // 防止关闭图层时被 onPop 当作“取消”处理
      // 等历史回退完成后再继续后续操作，避免与随后的路由跳转竞争
      dismissTop().then(function () { if (cb) cb(true); });
      return;
    }
    if (act === 'confirm-no') { dismissTop(); if (pendingConfirm) pendingConfirm(false); return; }
    if (act === 'set-kind') {
      const form = el.closest('form');
      if (!form) return;
      $$('#kindSeg button', form).forEach(function (b) { b.classList.toggle('on', b === el); });
      const hid = form.querySelector('input[name="kind"]'); if (hid) hid.value = el.dataset.kind;
      return;
    }
    if (act === 'set-filter') { S.filter = el.dataset.filter; rerunSearch(); return; }
    if (act === 'set-q') {
      S.q = el.dataset.q || '';
      const q = $('#q'); if (q) { q.value = S.q; }
      rerunSearch();
      rememberSearch(S.q);
      return;
    }
    if (act === 'clear-q') {
      S.q = '';
      const q = $('#q'); if (q) { q.value = ''; q.focus(); }
      rerunSearch();
      return;
    }
    if (act === 'clear-dept-q') {
      S.deptQ = '';
      const inp = $('#deptEntryFilter'); if (inp) { inp.value = ''; inp.focus(); }
      updateDeptEntries(route.id);
      return;
    }
    if (act === 'clear-recent') { prefs.recent = []; savePrefs(); updateSearchResults(); return; }
    if (act === 'logs') { pushLayer('sheet', logsSheetHTML()); return; }
    if (act === 'trash') { pushLayer('sheet', trashSheetHTML()); return; }
    if (act === 'checkup') { pushLayer('sheet', checkupSheetHTML()); return; }
    if (act === 'help') { pushLayer('sheet', helpSheetHTML()); return; }
    if (act === 'syncinfo') { pushLayer('sheet', syncInfoSheetHTML()); return; }
    if (act === 'dup-open') { replaceLayer('sheet', entryDetailHTML(el.dataset.id)); return; }
    if (act === 'restore-trash') {
      const r = restoreTrash(el.dataset.tid);
      toast(r.ok ? '已恢复' : (r.msg || '恢复失败'));
      replaceLayer('sheet', trashSheetHTML());
      render();
      return;
    }
    if (act === 'purge-trash') {
      const ok = await confirmDlg({ title: '彻底删除？', message: '删除后无法恢复。', okText: '彻底删除', danger: true, iconName: 'trash' });
      if (!ok) return;
      purgeTrash(el.dataset.tid);
      replaceLayer('sheet', trashSheetHTML());
      render();
      return;
    }
    if (act === 'empty-trash') {
      const ok = await confirmDlg({ title: '清空回收站？', message: '回收站内 ' + db.trash.length + ' 项记录将被永久删除，无法恢复。', okText: '清空', danger: true, iconName: 'trash' });
      if (!ok) return;
      db.trash = []; commit();
      replaceLayer('sheet', trashSheetHTML());
      render();
      toast('回收站已清空');
      return;
    }
    if (act === 'clear-calls') {
      const ok = await confirmDlg({ title: '清空拨打记录？', message: '最近拨打记录将被清空，不影响收藏与名册数据。', okText: '清空', iconName: 'history' });
      if (!ok) return;
      db.calls = []; commit(); render(); toast('拨打记录已清空');
      return;
    }
    if (act === 'notice-close') { prefs.hideNotice = true; savePrefs(); render(); return; }
    if (act === 'import-xlsx') { const f = $('#fileImport'); if (f) { f.value = ''; f.click(); } return; }
    if (act === 'import-json') { const f = $('#fileJson'); if (f) { f.value = ''; f.click(); } return; }
    if (act === 'template') { downloadTemplate(); return; }
    if (act === 'export-xlsx') { exportXlsx(); return; }
    if (act === 'export-csv') { exportCsv(); return; }
    if (act === 'export-json') { exportJson(); return; }
    if (act === 'import-merge' && pendingImport) { applyImport(pendingImport, 'merge'); return; }
    if (act === 'import-replace' && pendingImport) { applyImport(pendingImport, 'replace'); return; }
    if (act === 'reset-seed') {
      const ok = await confirmDlg({ title: '恢复初始名册？', message: '当前全部部门、号码、收藏、回收站与日志将被内置的初始名册覆盖。建议先导出 JSON 备份。', okText: '恢复', danger: true, iconName: 'reset' });
      if (!ok) return;
      db = buildSeedDB();
      rebuildIndex();
      commit();
      closeAllLayers();
      renderAll();
      toast('已恢复初始名册');
      return;
    }
    if (act === 'clear-all') {
      const ok = await confirmDlg({ title: '清空全部数据？', message: '将删除所有部门、号码条目、收藏、回收站与日志，且不可恢复。建议先导出 JSON 备份。', okText: '全部清空', danger: true, iconName: 'trash' });
      if (!ok) return;
      const org = db.org;
      db = normalizeDB({ schema: 1, org: org, departments: [], entries: [], trash: [], logs: [], calls: [], updatedAt: Date.now() });
      addLog('del', '清空全部数据');
      commit();
      closeAllLayers();
      renderAll();
      toast('已清空全部数据');
      return;
    }
  }

  function onSubmit(ev) {
    const form = ev.target;
    if (!form || !form.id) return;
    ev.preventDefault();
    if (form.id === 'entryForm') handleEntrySubmit(form);
    else if (form.id === 'deptForm') handleDeptSubmit(form);
  }

  function onInput(ev) {
    const t = ev.target;
    if (!t || !t.id) return;
    if (t.id === 'q') {
      S.q = t.value;
      const c = document.querySelector('.search-box .clear-btn'); if (c) c.style.display = S.q ? '' : 'none';
      updateSearchResults();
    } else if (t.id === 'deptFilter') {
      const box = $('#deptList'); if (box) box.innerHTML = deptListHTML(t.value);
    } else if (t.id === 'deptEntryFilter') {
      S.deptQ = t.value;
      updateDeptEntries(route.id);
    }
  }

  function onChange(ev) {
    const t = ev.target;
    if (!t) return;
    if (t.dataset && t.dataset.pref) {
      if (t.dataset.pref === 'dark') { prefs.theme = t.checked ? 'dark' : 'light'; }
      else if (t.dataset.pref === 'large') { prefs.large = !!t.checked; }
      savePrefs(); applyPrefs();
      return;
    }
    if (t.id === 'fileImport') {
      const f = t.files && t.files[0];
      t.value = '';
      if (f) handleImportFile(f);
    } else if (t.id === 'fileJson') {
      const f = t.files && t.files[0];
      t.value = '';
      if (f) handleJsonFile(f);
    }
  }

  function flushPopWaiters() {
    for (let i = 0; i < popWaiters.length; i++) { try { popWaiters[i](); break; } catch (e) { /* ignore */ } }
  }

  function onKeydown(ev) {
    if (ev.key === 'Escape' && layers.length) { ev.preventDefault(); closeLayer(); return; }
    if (ev.key === 'Enter' && ev.target && ev.target.id === 'q') {
      ev.preventDefault();
      rememberSearch(S.q);
      ev.target.blur();
    }
  }

  /* ============================ 启动 ============================ */
  function registerSW() {
    if (!('serviceWorker' in navigator)) return;
    if (!/^https?:$/.test(location.protocol)) return;
    window.addEventListener('load', function () {
      try { navigator.serviceWorker.register('sw.js').catch(function () { /* ignore */ }); } catch (e) { /* ignore */ }
    });
  }

  function init() {
    loadPrefs();
    applyPrefs();
    const local = loadLocalDB();
    db = local || buildSeedDB();
    if (!local) saveLocal();
    rebuildIndex();
    renderTabs();

    document.addEventListener('click', onClick);
    document.addEventListener('submit', onSubmit);
    document.addEventListener('input', onInput);
    document.addEventListener('change', onChange);
    document.addEventListener('keydown', onKeydown);
    // 首页搜索入口：进入查号页后自动聚焦输入框
    document.addEventListener('click', function (ev) {
      if (ev.target.closest && ev.target.closest('.hero-search')) S.focusSearch = true;
    });

    window.addEventListener('popstate', function () {
      if (expectPop > 0) { expectPop--; flushPopWaiters(); return; }
      if (layers.length) { popLayerDOM(); return; }
      syncRouteFromHash(false);
    });
    window.addEventListener('hashchange', function () {
      if (layers.length) return;
      syncRouteFromHash(false);
    });

    route = parseHash();
    renderedKey = routeKey(route);
    render();
    syncInit();
    registerSW();

    // 暴露给调试 / 自动化测试
    window.__phonebook = {
      get db() { return db; }, get route() { return route; }, get layers() { return layers; },
      searchEntries: searchEntries, stats: stats, checkupData: checkupData,
      parseImport: parseImport, applyImport: applyImport, buildSeedDB: buildSeedDB,
      aiImport: function (entryAOA, deptAOA, mode) { const p = parseImport(entryAOA, deptAOA); applyImport(p, mode || 'merge'); return p; }
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
