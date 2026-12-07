// AI 서논술형 채점 — 화면과 데이터
'use strict';

/* ================= 설정 ================= */
const App = (() => {
  const KEY = 'aigrader-settings';
  const DEF = { apiKey: '', model: 'gemini-flash-lite-latest', byteMin: 250, byteMax: 300, mode: 'auto' };
  function settings() {
    try { return Object.assign({}, DEF, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { return Object.assign({}, DEF); }
  }
  function saveSettings(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} if (typeof Sync !== 'undefined') Sync.dirtySettings(); }
  const bytes = t => { let b = 0; for (const ch of String(t || '')) b += ch.codePointAt(0) > 127 ? 3 : 1; return b; };
  return { settings, saveSettings, bytes };
})();

/* ================= 작은 도구 ================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
const sum = a => a.reduce((x, y) => x + (Number(y) || 0), 0);
// 시작 화면 잠금(비밀번호는 해시로만 둔다 — 공개된 앱이라 완전한 보안은 아님) · 조회수
const GATE_H = '3acb6aa3dfb49029d1c7d1a4b709ddfc704bda9bc790937823260fa2b094765d', GATE_K = 'aigrader-gate', CREDIT = 'made by. 가운고 김태하';
async function sha(t) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
const gateOK = () => { try { return localStorage.getItem(GATE_K) === GATE_H || sessionStorage.getItem(GATE_K) === GATE_H; } catch (e) { return false; } };
// 조회수: 같은 브라우저는 30분에 한 번만 센다(abacus 공개 카운터, 개인정보는 보내지 않음)
const VIS_NS = 'hapsum14-aigrader', VIS_K = 'aigrader-visit';
async function visits() {
  const d = new Date(), day = `d${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  let last = 0, memo = null;
  try { last = Number(localStorage.getItem(VIS_K)) || 0; memo = JSON.parse(localStorage.getItem(VIS_K + '-n') || 'null'); } catch (e) {}
  const hit = Date.now() - last > 30 * 60 * 1000 && !/^(localhost|127\.)/.test(location.hostname); // 내 컴퓨터에서 시험할 때는 세지 않음
  // 실패(서버 오류·요청 제한·네트워크)는 0 이 아니라 null → 지난번 숫자를 보여 준다. 없는 열쇠(오늘 첫 방문 전)만 0
  const get = async (k, h) => {
    for (let t = 0; t < 2; t++) {
      try {
        const r = await fetch(`https://abacus.jasoncameron.dev/${h ? 'hit' : 'get'}/${VIS_NS}/${k}`);
        if (r.status === 404 && !h) return 0;
        if (r.ok) { const j = await r.json(); if (typeof j.value === 'number') return j.value; }
      } catch (e) {}
      await new Promise(res => setTimeout(res, 1500));
    }
    return null;
  };
  let [total, today] = await Promise.all([get('total', hit), get(day, hit)]);
  if (hit && total != null) try { localStorage.setItem(VIS_K, String(Date.now())); } catch (e) {}
  // 카운터는 줄지 않으니 지난번 숫자보다 작으면(실패·지연) 지난번 숫자로
  if (memo) {
    if (total == null || total < memo.total) total = memo.total;
    if (memo.day === day && (today == null || today < memo.today)) today = memo.today;
  }
  if (total != null) try { localStorage.setItem(VIS_K + '-n', JSON.stringify({ total, today: today || 0, day })); } catch (e) {}
  return { total, today: today || 0 };
}
function visHTML(v) { return v && v.total != null ? `<span title="전체 방문">${ic('users')}전체 <b>${v.total.toLocaleString()}</b></span><span title="오늘 방문">${ic('sun')}오늘 <b>${(v.today || 0).toLocaleString()}</b></span>` : ''; }
let VISITS = null;
function showGate() {
  return new Promise(res => {
    const g = document.createElement('div'); g.id = 'gate';
    g.innerHTML = `<form class="gbox" autocomplete="off">
      <div class="glogo"><i>${ic('logo')}</i></div>
      <h1>AI 서논술형 채점</h1>
      <p class="gsub">선생님 전용 도구입니다. 공유받은 비밀번호를 입력하세요.</p>
      <input class="in" type="password" id="gpw" placeholder="비밀번호" inputmode="numeric" autofocus>
      <label class="gchk"><input type="checkbox" id="gmem" checked> 이 기기에서 기억하기 <span class="faint">(공용 컴퓨터는 끄세요)</span></label>
      <p class="gerr" id="gerr"></p>
      <button class="btn primary wide" type="submit">열기</button>
      <div class="gfoot"><b>${CREDIT}</b><span>무단 배포 시 공유가 중지될 수 있습니다.</span><div class="gvis" id="gvis"></div></div></form>`;
    document.body.appendChild(g);
    const f = g.querySelector('form'), pw = g.querySelector('#gpw');
    setTimeout(() => pw.focus(), 50);
    (VISITS || visits()).then(v => { VISITS = Promise.resolve(v); const el = g.querySelector('#gvis'); if (el) el.innerHTML = visHTML(v); });
    f.onsubmit = async e => {
      e.preventDefault();
      if (await sha('aigrader:' + pw.value.trim()) !== GATE_H) { g.querySelector('#gerr').textContent = '비밀번호가 맞지 않아요.'; pw.select(); g.querySelector('.gbox').classList.remove('shake'); void g.offsetWidth; g.querySelector('.gbox').classList.add('shake'); return; }
      try { (g.querySelector('#gmem').checked ? localStorage : sessionStorage).setItem(GATE_K, GATE_H); } catch (x) {}
      g.classList.add('out'); setTimeout(() => g.remove(), 250); res();
    };
  });
}
// 본문 맨 아래 바닥글: 만든이 · 방문 수 · 개인정보 처리방침
function renderCredit() {
  let el = document.getElementById('appfoot');
  if (!el) { el = document.createElement('footer'); el.id = 'appfoot'; const v = document.getElementById('view'); v.parentNode.insertBefore(el, v.nextSibling); }
  const paint = v => {
    el.innerHTML = `<div class="af-who"><span class="af-mark">${ic('logo')}</span><span><b>${CREDIT}</b><small>무단 배포 시 공유가 중지될 수 있습니다.</small></span></div>
      <div class="af-side">${v && v.total != null ? `<span class="af-vis" title="같은 브라우저는 30분에 한 번 세요"><span>${ic('users')}전체 <b>${v.total.toLocaleString()}</b></span><span>${ic('sun')}오늘 <b>${(v.today || 0).toLocaleString()}</b></span></span>` : ''}
        <a href="privacy.html" target="_blank">개인정보 처리방침</a></div>`;
  };
  // 위쪽 띠에도 짧게(넓은 화면에서는 이쪽만 보이고 바닥글은 숨김)
  const top = document.getElementById('tcredit');
  const paintTop = v => { if (top) top.innerHTML = `<a href="privacy.html" target="_blank" title="무단 배포 시 공유가 중지될 수 있습니다 · 개인정보 처리방침">made by. <b>가운고 김태하</b></a>${v && v.total != null ? `<span class="tv" title="전체 방문">${ic('users')}${v.total.toLocaleString()}</span><span class="tv" title="오늘 방문">${ic('sun')}${(v.today || 0).toLocaleString()}</span>` : ''}`; };
  if (!el.innerHTML) { paint(null); paintTop(null); }
  (VISITS || (VISITS = visits())).then(v => { paint(v); paintTop(v); });
}
const GCK = 'aigrader-gc';
function gcLater(clsId) { try { const a = JSON.parse(localStorage.getItem(GCK) || '[]'); if (!a.includes(clsId)) a.push(clsId); localStorage.setItem(GCK, JSON.stringify(a)); } catch (e) {} }
async function gcImgs() {
  try {
    const live = new Set(), liveCls = new Set();
    S.courses.forEach(c => c.tasks.forEach(t => t.classes.forEach(k => { liveCls.add(k.id); k.pages.forEach(p => live.add(p.id)); })));
    if (!liveCls.size && !S.courses.length) return; // 자료를 못 읽었을 때는 아무것도 지우지 않음
    let gone = []; try { gone = JSON.parse(localStorage.getItem(GCK) || '[]'); } catch (e) {}
    const keys = await DB.keys('img'); let n = 0;
    for (const key of keys) {
      const base = String(key).replace(/:t$/, ''), cid = base.split(':')[0];
      const deadCls = gone.includes(cid) && !liveCls.has(cid);
      const orphan = liveCls.has(cid) && !live.has(base); // 살아 있는 반의, 더는 안 쓰는 쪽(돌리기·지우기 뒤)
      if (deadCls || orphan) { await DB.del('img', key); n++; }
    }
    gone.filter(cid => !liveCls.has(cid)).forEach(cid => { if (typeof Sync !== 'undefined') Sync.delPrefix(cid + ':'); });
    localStorage.setItem(GCK, JSON.stringify(gone.filter(cid => liveCls.has(cid))));
    return n;
  } catch (e) { return 0; }
}
function undoToast(msg) {
  let t = document.getElementById('utoast');
  if (!t) { t = document.createElement('div'); t.id = 'utoast'; document.body.appendChild(t); }
  t.innerHTML = `<span>${esc(msg)}</span><button data-act="undo">되돌리기</button><button class="x" aria-label="닫기">✕</button>`;
  t.querySelector('.x').onclick = () => t.classList.remove('on');
  t.classList.add('on'); clearTimeout(undoToast._t); undoToast._t = setTimeout(() => t.classList.remove('on'), 7000);
}
function toast(msg, ms = 2400) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('on'), ms);
}
const ICON = {
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/></svg>',
  bot: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="8" width="16" height="12" rx="2"/><path d="M12 4v4M9 13h.01M15 13h.01M9 17h6"/></svg>',
  doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h6"/></svg>',
  pen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
  wand: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 4V2M15 10V8M11 6h2M17 6h2M4 20L14 10"/></svg>',
  img: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="M21 15l-5-5L5 21"/></svg>',
  list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>',
  up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/></svg>',
  down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>',
  grad: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10L12 5 2 10l10 5 10-5z"/><path d="M6 12v5c3 2 9 2 12 0v-5"/></svg>',
};

/* ================= 저장소(IndexedDB) ================= */
const DB = {
  db: null,
  open() {
    if (this.db) return Promise.resolve(this.db);
    return new Promise((res, rej) => {
      const r = indexedDB.open('ai-grader', 1);
      r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('kv'); d.createObjectStore('img'); };
      r.onsuccess = () => { this.db = r.result; res(this.db); };
      r.onerror = () => rej(r.error);
    });
  },
  async req(store, mode, fn) {
    const d = await this.open();
    return new Promise((res, rej) => {
      const tx = d.transaction(store, mode); const q = fn(tx.objectStore(store));
      tx.oncomplete = () => res(q && q.result); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error);
    });
  },
  get(store, key) { return this.req(store, 'readonly', s => s.get(key)); },
  put(store, key, val) { return this.req(store, 'readwrite', s => s.put(val, key)); },
  del(store, key) { return this.req(store, 'readwrite', s => s.delete(key)); },
  delPrefix(store, p) { return this.req(store, 'readwrite', s => s.delete(IDBKeyRange.bound(p, p + '￿'))); },
  keys(store) { return this.req(store, 'readonly', s => s.getAllKeys()); },
};

let S = { courses: [] };
// 되돌리기: 지우기·옮기기·나누기·합치기 같은 일 전에 자료를 찍어 둔다(그림은 따로 두므로 바로 지우지 않음)
const UNDO = { stack: [], redo: [] };
const snapJSON = () => JSON.stringify(S, (k, v) => (k[0] === '_' ? undefined : v));
function snap(label) { UNDO.stack.push({ label, s: snapJSON() }); if (UNDO.stack.length > 30) UNDO.stack.shift(); UNDO.redo = []; renderUndo(); }
function undoMove(from, to, verb) {
  if (typeof BUSY !== 'undefined' && BUSY > 0) { toast('AI 작업이 도는 중이라 지금은 되돌릴 수 없어요. 끝난 뒤 해 주세요.', 3500); return; }
  const x = from.pop(); if (!x) { toast(verb === '되돌렸' ? '되돌릴 것이 없어요.' : '다시 할 것이 없어요.'); return; }
  to.push({ label: x.label, s: snapJSON() });
  S = JSON.parse(x.s); if (G.psel) G.psel.clear(); save(true); rerender(); renderUndo();
  toast(`${verb}어요: ${x.label}`, 2500);
}
function renderUndo() {
  const u = document.getElementById('undob'), r = document.getElementById('redob'); if (!u) return;
  const a = UNDO.stack[UNDO.stack.length - 1], b = UNDO.redo[UNDO.redo.length - 1];
  u.disabled = !a; u.title = a ? `되돌리기: ${a.label} (Ctrl+Z)` : '되돌릴 것이 없어요';
  r.disabled = !b; r.title = b ? `다시 하기: ${b.label} (Ctrl+Y)` : '다시 할 것이 없어요';
}
let saveTimer = null;
function save(now) {
  clearTimeout(saveTimer);
  const el = document.getElementById('saved'); if (el) el.textContent = '저장 중…';
  const run = () => DB.put('kv', 'state', JSON.parse(JSON.stringify(S, (k, v) => (k[0] === '_' ? undefined : v))))
    .then(() => { if (typeof Sync !== 'undefined') Sync.dirty(); const e2 = document.getElementById('saved'); if (e2) { const d = new Date(); e2.textContent = `저장됨 ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; } })
    .catch(e => toast('저장 실패: ' + e.message, 5000));
  if (now) return run();
  saveTimer = setTimeout(() => { saveTimer = null; run(); }, 300);
}
const urlCache = new Map();
// 그림: 이 컴퓨터에 없으면(다른 컴퓨터에서 올린 반) 구글 드라이브에서 받아 온다
async function getImg(key) {
  let b = await DB.get('img', key);
  if (!b && typeof Sync !== 'undefined' && Sync.signedIn()) { try { b = await Sync.fetchImg(key); } catch (e) {} }
  return b;
}
function delImgs(prefix) { if (typeof Sync !== 'undefined') Sync.delPrefix(prefix); return DB.delPrefix('img', prefix); }
async function imgURL(key) {
  if (urlCache.has(key)) return urlCache.get(key);
  const b = await getImg(key);
  if (!b) return '';
  const u = URL.createObjectURL(b); urlCache.set(key, u); return u;
}

/* ================= 데이터 도우미 ================= */
function findCourse(cid) { return S.courses.find(c => c.id === cid); }
function findTask(tid) { for (const c of S.courses) for (const t of c.tasks) if (t.id === tid) return { course: c, task: t }; return {}; }
function findClass(kid) { if (ANON.cls && ANON.cls.id === kid) return ANON; for (const c of S.courses) for (const t of c.tasks) for (const k of t.classes) if (k.id === kid) return { course: c, task: t, cls: k }; return {}; }
function newTask(o = {}) {
  return Object.assign({ id: uid(), name: '새 수행평가', maxScore: 20, method: '논술형', period: '', assignment: '', standards: [], levels: [], elements: [], mode: 'count', criteria: [], scale: [], specials: [], question: '', answerKey: '', classes: [] }, o, { id: uid(), classes: [] });
}
function stu(cls, no) {
  return cls.students[no] || (cls.students[no] = { status: '', checks: [], pts: [], touched: false, override: null, special: null, ai: null, feedback: '', memo: '', seteuk: '', done: false });
}
function subOf(cls, no) { return cls.subs.find(s => s.no === no); }
// 반(수행평가마다 따로인 객체)이 속한 과목
const CLS_COURSE = new WeakMap();
function courseOfCls(cls) { let c = CLS_COURSE.get(cls); if (c && S.courses.includes(c)) return c; c = findClass(cls.id).course; if (c) CLS_COURSE.set(cls, c); return c; }
// 전출·결번처럼 아예 없는 번호(그 과목의 같은 이름 반 모두에 적용)
function isGone(cls, no) { const c = courseOfCls(cls); return !!c && skipNos(c, cls.name).includes(no); }
function statusOf(cls, no) {
  if (isGone(cls, no)) return '없음';
  const s = cls.students[no] || {};
  if (s.status === '미응시') return '미응시';
  if (s.status === '미제출' || !subOf(cls, no)) return '미제출';
  if (s.done) return '채점 완료';
  if (s.ai) return 'AI 채점';
  return '채점 전';
}
function pillOf(st) {
  const k = { '채점 완료': 'ok', 'AI 채점': 'ai', '채점 전': '', '미제출': 'gray', '미응시': 'gray', '없음': 'gray' }[st];
  return `<span class="pill ${k}">${esc(st === 'AI 채점' ? '확인 필요' : st === '없음' ? '없는 번호' : st)}</span>`;
}
function scaleScore(task, n) {
  const sc = [...(task.scale || [])].sort((a, b) => b.count - a.count);
  const hit = sc.find(x => x.count <= n);
  return hit ? hit.score : null;
}
// 평가 요소가 여럿이면 요소마다 '충족 개수 → 점수' 표를 따로 적용해 더한다
function countScore(task, mets) {
  const parts = [...new Set(task.criteria.map(c => c.part || 1))];
  if (parts.length < 2 || !(task.scale || []).some(x => (x.part || 1) !== 1)) return scaleScore(task, mets.filter(Boolean).length);
  let total = 0;
  for (const p of parts) {
    const n = task.criteria.reduce((k, c, i) => k + ((c.part || 1) === p && mets[i] ? 1 : 0), 0);
    const hit = (task.scale || []).filter(x => (x.part || 1) === p).sort((a, b) => b.count - a.count).find(x => x.count <= n);
    if (!hit) return null; total += hit.score;
  }
  return total;
}
function scoreOf(task, s) {
  if (!s) return null;
  if (s.special != null) return s.special;
  if (s.override != null) return s.override;
  if (!s.touched) return null;
  if (task.mode === 'points') return sum(s.pts);
  return countScore(task, task.criteria.map((c, i) => !!s.checks[i]));
}
function aiScoreOf(task, s) {
  if (!s || !s.ai || !s.ai.criteria) return null;
  if (s.ai.blank) { const sp = (task.specials || []).find(x => /백지/.test(x.label)); if (sp) return sp.score; }
  if (task.mode === 'points') return sum(s.ai.criteria.map(c => c.points));
  return countScore(task, task.criteria.map((c, i) => { const x = s.ai.criteria.find(y => y.index === i + 1); return !!(x && x.met); }));
}
function applyAI(task, s) {
  const n = task.criteria.length;
  s.checks = Array.from({ length: n }, (_, i) => { const c = s.ai.criteria.find(x => x.index === i + 1); return !!(c && c.met); });
  s.pts = Array.from({ length: n }, (_, i) => { const c = s.ai.criteria.find(x => x.index === i + 1); return c ? Number(c.points) || 0 : 0; });
  s.touched = true; s.override = null; s.special = null;
  if (s.ai.blank) { const sp = (task.specials || []).find(x => /백지/.test(x.label)); if (sp) s.special = sp.score; }
}
function scoreChoices(task) {
  let set = new Set((task.scale || []).map(x => x.score));
  const parts = [...new Set((task.scale || []).map(x => x.part || 1))];
  if (parts.length > 1) { // 요소별 점수의 합으로 나올 수 있는 값
    set = parts.reduce((acc, p) => { const vs = (task.scale || []).filter(x => (x.part || 1) === p).map(x => x.score); const nx = new Set(); acc.forEach(a => vs.forEach(v => nx.add(a + v))); return nx; }, new Set([0]));
  }
  if (task.mode === 'points') { for (let v = task.maxScore; v >= 0; v--) set.add(v); }
  return [...set].filter(v => v != null).sort((a, b) => b - a);
}
// 학생 묶음 다시 만들기. 번호는 쪽을 따라간다(한 학생을 고쳐도 다른 학생 번호는 그대로).
// renumber: '이대로 다시 나누기'·미응시 표시처럼 처음부터 차례로 다시 매길 때만
function subPids(cls) { cls.subs.forEach(x => { if (!x.pids) x.pids = x.pages.map(i => (cls.pages[i] || {}).id); }); }
function rebuildSubs(cls, renumber) {
  subPids(cls);
  const groups = []; let cur = null;
  cls.pages.forEach((p, i) => {
    if (p.skip) return;
    if (!cur || cls.starts.includes(i)) { cur = { pages: [] }; groups.push(cur); }
    cur.pages.push(i);
  });
  const absent = no => (cls.students[no] && cls.students[no].status === '미응시') || isGone(cls, no);
  const used = new Set();
  const old = cls.subs.map(x => ({ no: x.no, fixed: !!x.fixed, first: x.pids[0], set: new Set(x.pids) }));
  const take = (g, o) => { g.no = o.no; g.fixed = o.fixed; used.add(o.no); o.taken = true; };
  // 1) 첫 쪽이 같은 학생(고정 번호 먼저)
  [true, false].forEach(fx => groups.forEach(g => {
    if (g.no != null) return; const pid = cls.pages[g.pages[0]].id;
    const o = old.find(x => !x.taken && x.fixed === fx && x.first === pid && !used.has(x.no));
    if (o && (fx || !renumber)) take(g, o);
  }));
  if (!renumber) {
    // 2) 쪽이 가장 많이 겹치는 학생의 번호
    groups.forEach(g => {
      if (g.no != null) return; let best = null, bn = 0;
      old.forEach(x => { if (x.taken || used.has(x.no)) return; const n = g.pages.filter(i => x.set.has(cls.pages[i].id)).length; if (n > bn) { bn = n; best = x; } });
      if (best) take(g, best);
    });
  }
  // 3) 나머지: 아직 안 쓴 번호 중 가장 작은 것(미응시 번호는 건너뜀)
  let n = 1;
  groups.forEach(g => { if (g.no != null) return; while (used.has(n) || absent(n)) n++; g.no = n; g.fixed = false; used.add(n); n++; });
  cls.subs = groups.map(g => ({ id: uid(), no: g.no, fixed: !!g.fixed, pages: g.pages, pids: g.pages.map(i => cls.pages[i].id) }));
}
// 쪽 지우기: 남은 쪽의 '새 학생' 표시와 고정 번호는 그 쪽을 따라간다(그림은 다음에 열 때 정리)
function removePages(cls, drop) {
  const startObjs = new Set(cls.starts.map(i => cls.pages[i]));
  subPids(cls);
  const keep = cls.pages.filter(p => !drop(p));
  cls.pages = keep;
  cls.starts = keep.map((p, i) => startObjs.has(p) ? i : -1).filter(i => i >= 0);
  rebuildSubs(cls);
}
function attachZoom(box, im, zi, zo, zf) {
  let z = 1, drag = null;
  const setZ = (nz, cx, cy) => {
    nz = Math.max(1, Math.min(4, Math.round(nz * 100) / 100));
    const r = box.getBoundingClientRect(); const px = cx == null ? r.width / 2 : cx - r.left, py = cy == null ? r.height / 2 : cy - r.top;
    const fx = (box.scrollLeft + px) / (box.scrollWidth || 1), fy = (box.scrollTop + py) / (box.scrollHeight || 1);
    z = nz; im.style.width = (z * 100) + '%'; box.classList.toggle('zoomed', z > 1); if (zf) zf.textContent = Math.round(z * 100) + '%';
    box.scrollLeft = fx * box.scrollWidth - px; box.scrollTop = fy * box.scrollHeight - py;
  };
  if (zi) zi.onclick = () => setZ(z + 0.5); if (zo) zo.onclick = () => setZ(z - 0.5); if (zf) zf.onclick = () => setZ(1);
  box.addEventListener('wheel', e => { if (!e.ctrlKey) return; e.preventDefault(); setZ(z * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX, e.clientY); }, { passive: false });
  im.addEventListener('dblclick', e => setZ(z > 1 ? 1 : 2.2, e.clientX, e.clientY));
  box.addEventListener('mousedown', e => { if (z <= 1 || e.button) return; drag = { x: e.clientX, y: e.clientY, l: box.scrollLeft, t: box.scrollTop }; box.classList.add('drag'); e.preventDefault(); });
  const mv = e => { if (!drag) return; box.scrollLeft = drag.l - (e.clientX - drag.x); box.scrollTop = drag.t - (e.clientY - drag.y); };
  const up = () => { drag = null; box.classList.remove('drag'); };
  window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up);
  return { reset: () => setZ(1) };
}
function movePages(cls, idxs, target, afterIt, keepStart) {
  const pick = new Set(idxs);
  if (!pick.size || pick.has(target)) return false;
  // 쪽의 오른쪽(뒤)에 놓으면 그 학생에 붙이고, 학생 첫 쪽의 왼쪽(앞)에 놓으면 새 학생으로 넣는다
  const firstLive = cls.pages.findIndex(p => !p.skip);
  const newStudent = keepStart || (!afterIt && (target === firstLive || cls.starts.includes(target)));
  const startObjs = new Set(cls.starts.map(i => cls.pages[i]));
  subPids(cls);
  const moving = cls.pages.filter((_, i) => pick.has(i));
  const rest = cls.pages.filter((_, i) => !pick.has(i));
  let at = rest.indexOf(cls.pages[target]) + (afterIt ? 1 : 0);
  const order = [...rest.slice(0, at), ...moving, ...rest.slice(at)];
  if (order.every((p, i) => p === cls.pages[i]) && startObjs.has(moving[0]) === newStudent) return false;
  if (newStudent) startObjs.add(moving[0]); else startObjs.delete(moving[0]);
  cls.pages = order;
  cls.starts = order.map((p, i) => startObjs.has(p) ? i : -1).filter(i => i >= 0);
  // 고정 번호는 첫 쪽을 따라간다(rebuildSubs 가 첫 쪽 자리로 찾음)
  rebuildSubs(cls);
  return { newStudent, idx: moving.map(p => order.indexOf(p)) };
}
// 쪽 돌리기: 그림을 실제로 돌려 새 그림으로 저장한다(가리기·AI·채점 화면이 모두 같은 방향을 보게)
async function rotBlob(blob, deg) {
  const bm = await createImageBitmap(blob);
  const c = document.createElement('canvas'), q = deg % 180 !== 0;
  c.width = q ? bm.height : bm.width; c.height = q ? bm.width : bm.height;
  const g = c.getContext('2d'); g.translate(c.width / 2, c.height / 2); g.rotate(deg * Math.PI / 180); g.drawImage(bm, -bm.width / 2, -bm.height / 2);
  return await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9));
}
async function rotatePages(cls, idxs, deg) {
  deg = ((deg % 360) + 360) % 360;
  for (const i of idxs) {
    const p = cls.pages[i]; if (!p) continue;
    p.oc = true; if (!deg) continue;
    const [b, t] = [await getImg(p.id), await getImg(p.id + ':t')];
    if (!b) continue;
    const id = cls.id + ':' + uid();
    await DB.put('img', id, await rotBlob(b, deg)); await DB.put('img', id + ':t', await rotBlob(t || b, deg));
    if (typeof Sync !== 'undefined') Sync.queueImg(id);
    const old = p.id; if (G.psel && G.psel.has(old)) { G.psel.delete(old); G.psel.add(id); }
    (cls.masks || []).forEach(m => { if (m.pid === old) m.pid = id; if (m.except) m.except = m.except.map(x => x === old ? id : x); });
    p.id = id; if (deg % 180) [p.w, p.h] = [p.h, p.w];
    urlCache.delete(old); urlCache.delete(old + ':t'); // 옛 그림은 되돌리기를 위해 두었다가 다음에 열 때 정리(gcImgs)
  }
  save();
}
// 방향 자동 맞추기: 학생마다 같은 자리(1쪽·2쪽…)는 대개 같은 방향이라 자리마다 2~3쪽만 AI 에게 묻고 그 자리 전체에 적용
async function autoOrient(cls, onMsg) {
  const todo = []; cls.subs.forEach(x => x.pages.forEach((pi, k) => { if (!cls.pages[pi].oc && !cls.pages[pi].skip) todo.push({ pi, k }); }));
  if (!todo.length) return 0;
  const byPos = {}; todo.forEach(t => (byPos[t.k] = byPos[t.k] || []).push(t.pi));
  const ask = async pi => { const b = await getImg(cls.pages[pi].id); if (!b) return null; return (await AI.orient(await Parse.maskedBase64(b, [], 320))).rotate; };
  let turned = 0, n = 0; const total = Object.keys(byPos).length;
  for (const [k, list] of Object.entries(byPos)) {
    onMsg && onMsg(`${Number(k) + 1}번째 쪽 방향 확인 중 (${++n}/${total})`);
    const sample = [list[0], list[Math.floor(list.length / 2)], list[list.length - 1]].filter((v, i, a) => a.indexOf(v) === i).slice(0, list.length > 2 ? 3 : 2);
    const ans = []; for (const pi of sample) ans.push(await ask(pi));
    const cnt = {}; ans.filter(v => v != null).forEach(v => cnt[v] = (cnt[v] || 0) + 1);
    const [best, m] = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0] || [0, 0];
    if (m >= Math.max(2, Math.ceil(sample.length / 2)) || sample.length === 1) {
      const deg = Number(best); await rotatePages(cls, list, deg); if (deg) turned += list.length;
    } else { // 서로 다르면 그 자리 쪽은 하나씩 확인
      for (const pi of list) { const d = await ask(pi); await rotatePages(cls, [pi], d || 0); if (d) turned++; }
    }
  }
  return turned;
}
// 끄는 동안 쪽 위에 보일 말
// 같은 학생 안에서 쪽 순서 바꾸기: 그 학생 쪽들의 자리는 그대로 두고 순서만 바꾼다(첫 자리가 늘 학생의 첫 쪽)
function reorderInGroup(cls, g, from, to, after) {
  if (from == null || from === to) return false;
  subPids(cls);
  const pos = g.pages.slice(); const objs = pos.map(i => cls.pages[i]);
  const f = pos.indexOf(from), t0 = pos.indexOf(to); if (f < 0 || t0 < 0) return false;
  const [m] = objs.splice(f, 1); let t = objs.indexOf(cls.pages[to]) + (after ? 1 : 0); objs.splice(t, 0, m);
  if (objs.every((p, k) => p === cls.pages[pos[k]])) return false;
  pos.forEach((i, k) => { cls.pages[i] = objs[k]; });
  rebuildSubs(cls);
  return true;
}
function groupHint(cls, i, right, g, from) {
  const tx = cls.subs.find(x => x.pages.includes(i));
  if (tx && tx === g) return i === from ? '같은 쪽' : `${g.no}번 안에서 ${right ? '뒤로' : '앞으로'} 순서 바꾸기`;
  if (!tx) return '같은 학생';
  return `${tx.no}번 학생 ${right ? '뒤로' : '앞으로'}`;
}
function dropHint(cls, i, right) {
  const firstLive = cls.pages.findIndex(p => !p.skip);
  const x = cls.subs.find(s => s.pages.includes(i));
  if (!right && (i === firstLive || cls.starts.includes(i))) return '여기 앞에 새 학생으로';
  return x ? `${x.no}번 학생에 붙이기` : '여기에 넣기';
}
// 한 학생의 쪽 수만 바꾸기: 앞 학생은 그대로, 이 학생은 n쪽, 뒤 학생들은 '학생당 쪽 수'로 다시 나누고 번호는 이어서
function setStuPages(cls, g, n) {
  subPids(cls);
  const live = cls.pages.map((p, i) => i).filter(i => !cls.pages[i].skip);
  const first = g.pages[0], pos = live.indexOf(first); if (pos < 0) return null;
  n = Math.max(1, Math.min(n, live.length - pos));
  const per = Math.max(1, Number(cls.perStudent) || 1);
  const starts = cls.starts.filter(i => i < first).concat([first]);
  for (let k = pos + n; k < live.length; k += per) starts.push(live[k]);
  const before = cls.subs.filter(x => x.pages[0] < first).map(x => ({ pid: cls.pages[x.pages[0]].id, no: x.no, fixed: !!x.fixed }));
  const absent = no => (cls.students[no] && cls.students[no].status === '미응시') || isGone(cls, no);
  const used = new Set(before.map(b => b.no).concat([g.no]));
  cls.starts = starts;
  const groups = []; let cur = null;
  cls.pages.forEach((p, i) => { if (p.skip) return; if (!cur || starts.includes(i)) { cur = { pages: [] }; groups.push(cur); } cur.pages.push(i); });
  let nx = g.no;
  cls.subs = groups.map(gr => {
    const pid = cls.pages[gr.pages[0]].id, b = before.find(x => x.pid === pid);
    let no, fixed = false;
    if (b) { no = b.no; fixed = b.fixed; }
    else if (gr.pages[0] === first) { no = g.no; fixed = !!g.fixed; }
    else { do { nx++; } while (absent(nx) || used.has(nx)); no = nx; used.add(no); }
    return { id: uid(), no, fixed, pages: gr.pages, pids: gr.pages.map(i => cls.pages[i].id) };
  });
  return { n, per, after: groups.length - before.length - 1 };
}
function splitEvery(cls, k) {
  cls.perStudent = k;
  cls.starts = []; let c = 0;
  cls.pages.forEach((p, i) => { if (p.skip) return; if (c % k === 0) cls.starts.push(i); c++; });
  cls.subs.forEach(s => s.fixed = false);
  rebuildSubs(cls, true);
}
const noLabel = no => 'No.' + String(no).padStart(2, '0');
// 익명화 PDF: 나뉜 답안 순서대로 쪽마다 이름 칸을 검게 칠하고 그 자리에 번호(No.01)를 적어 한 PDF 로
async function anonPageJpeg(blob, rects, label, maxSide = 1800) {
  const bm = await createImageBitmap(blob);
  const s = Math.min(1, maxSide / Math.max(bm.width, bm.height));
  const c = document.createElement('canvas'); c.width = Math.round(bm.width * s); c.height = Math.round(bm.height * s);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bm, 0, 0, c.width, c.height);
  for (const r of rects) {
    const x = r.x * c.width, y = r.y * c.height, w = r.w * c.width, h = r.h * c.height;
    g.fillStyle = '#000'; g.fillRect(x, y, w, h);
    if (label && w > 24 && h > 10) {
      const fs = Math.max(10, Math.min(h * 0.6, w / (label.length * 0.62)));
      g.fillStyle = '#fff'; g.font = `bold ${fs}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, x + w / 2, y + h / 2);
    }
  }
  const b = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85));
  return { bytes: new Uint8Array(await b.arrayBuffer()), w: c.width, h: c.height };
}
// JPEG 들을 쪽마다 하나씩 담은 PDF(쪽 너비 A4 595pt, 높이는 그림 비율대로)
function jpegsToPdf(imgs) {
  const enc = new TextEncoder(), parts = [], offs = []; let len = 0;
  const put = x => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
  const n = imgs.length, obj = i => { offs[i] = len; put(`${i} 0 obj\n`); };
  put('%PDF-1.4\n');
  obj(1); put('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  obj(2); put(`<< /Type /Pages /Count ${n} /Kids [${imgs.map((_, k) => `${3 + k * 3} 0 R`).join(' ')}] >>\nendobj\n`);
  imgs.forEach((im, k) => {
    const p = 3 + k * 3, W = 595, H = Math.round(595 * im.h / im.w * 100) / 100;
    const cs = `q ${W} 0 0 ${H} 0 0 cm /Im0 Do Q`;
    obj(p); put(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im0 ${p + 2} 0 R >> >> /Contents ${p + 1} 0 R >>\nendobj\n`);
    obj(p + 1); put(`<< /Length ${cs.length} >>\nstream\n${cs}\nendstream\nendobj\n`);
    obj(p + 2); put(`<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.bytes.length} >>\nstream\n`); put(im.bytes); put('\nendstream\nendobj\n');
  });
  const total = 3 + n * 3, xref = len;
  put(`xref\n0 ${total}\n0000000000 65535 f \n` + offs.slice(1, total).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join(''));
  put(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}
/* ================= 도구 고르기 · 답안 익명화(채점과 따로 쓰는 도구) ================= */
function vStart() {
  scope([['도구 고르기']]);
  const card = (v, icon, t, d, steps) => `<button class="tcard" data-act="tool" data-v="${v}"><span class="tci">${ic(icon)}</span><b>${t}</b><span class="tcd">${d}</span><span class="tcs">${steps}</span><span class="tcgo">시작 →</span></button>`;
  return `<div class="startw"><div class="starth"><span class="tci big">${ic('logo')}</span><h1>무엇을 할까요?</h1></div>
    <div class="tcards">
      ${card('grade', 'bot', 'AI 서논술형 채점', '평가계획서와 답안 PDF 를 올리면 AI 가 채점하고 선생님이 확인해요. 세특 초안·나이스 파일까지.', '계획서 → 반 추가 → AI 채점 → 세특')}
      ${card('anon', 'shield', '답안 익명화', '스캔한 답안 PDF 의 이름·학번 칸을 검게 가리고 번호(No.01)만 남긴 PDF 를 받아요. 채점 없이 이것만 쓸 수 있어요.', 'PDF 올리기 → 가릴 곳 → PDF 받기')}
    </div>
    <p class="small faint" style="margin-top:14px">고른 도구는 왼쪽 아래 <b>도구 고르기</b>에서 언제든 바꿀 수 있어요.</p></div>`;
}
// 익명화 도구의 자료는 저장하지 않는다(과목 목록·구글 드라이브에 들어가지 않음). 그림만 이 브라우저에 잠시 둔다
const ANON = { course: { name: '' }, task: null, cls: null, start: 1, skipNos: [] };
async function anonClean(all) {
  const keep = !all && ANON.cls ? ANON.cls.id : null;
  if (all) { ANON.cls = null; ANON.course.name = ''; }
  try { for (const k of await DB.keys('img')) { const id = String(k); if (id.startsWith('anon') && (!keep || !id.startsWith(keep + ':'))) { await DB.del('img', k); urlCache.delete(id); } } } catch (e) {}
}
function anonSplit() {
  const c = ANON.cls; if (!c) return;
  const per = Math.max(1, Number(c.perStudent) || 1), live = c.pages.map((p, i) => i).filter(i => !c.pages[i].skip);
  const subs = []; let no = Math.max(1, Number(ANON.start) || 1) - 1;
  for (let k = 0; k < live.length; k += per) { do no++; while (ANON.skipNos.includes(no)); subs.push({ id: uid(), no, pages: live.slice(k, k + per), pids: live.slice(k, k + per).map(i => c.pages[i].id) }); }
  c.subs = subs; c.starts = subs.map(x => x.pages[0]);
}
function anonPick(files) {
  const go = async fs => {
    fs = [...fs].filter(f => /\.pdf$/i.test(f.name) || /^image\//.test(f.type)); if (!fs.length) { toast('PDF 나 그림 파일을 골라 주세요.'); return; }
    await anonClean(true);
    const cls = { id: 'anon' + uid(), name: '', anon: true, size: 0, perStudent: ANON.per || 1, pages: [], starts: [], subs: [], masks: ANON.keepMasks ? ANON.keepMasks : [], students: {} };
    modal(`<h2>답안 읽는 중</h2><p id="fmsg" class="small"></p><div class="prog"><i id="fbar"></i></div><p class="small faint">파일은 이 브라우저 안에서만 읽어요. 어디에도 올라가지 않아요.</p>`);
    $('#modal').dataset.lock = '1';
    try {
      for (const f of fs) await Parse.filePages(f, async pg => {
        const id = cls.id + ':' + uid(); await DB.put('img', id, pg.blob); await DB.put('img', id + ':t', pg.thumb);
        cls.pages.push({ id, w: pg.w, h: pg.h, skip: false });
      }, (i, n) => { const m = $('#fmsg'), b = $('#fbar'); if (m) m.textContent = `${f.name} — ${i}/${n}쪽`; if (b) b.style.width = (i / n * 100) + '%'; });
      ANON.cls = cls; ANON.course.name = fs[0].name.replace(/\.[^.]+$/, '') + (fs.length > 1 ? ` 외 ${fs.length - 1}개` : '');
      anonSplit();
    } catch (e) { toast('읽지 못했어요: ' + e.message, 4000); }
    delete $('#modal').dataset.lock; closeModal(); rerender();
  };
  if (files) { go(files); return; }
  const inp = document.createElement('input'); inp.type = 'file'; inp.multiple = true; inp.accept = '.pdf,image/*';
  inp.onchange = () => inp.files.length && go(inp.files); inp.click();
}
function vAnon() {
  scope([['답안 익명화']]);
  const c = ANON.cls;
  const intro = `<div class="phead"><div class="pt"><h1>답안 익명화</h1></div></div>
    <p class="muted" style="margin:-6px 0 14px">스캔한 답안의 이름·학번 칸을 검게 가리고 그 자리에 번호(No.01)만 적은 PDF 를 만들어요. 파일은 이 브라우저 안에서만 처리되고 저장·업로드되지 않아요.</p>`;
  if (!c) {
    after = () => { const z = $('#anondrop'); if (!z) return; z.onclick = () => anonPick(); z.ondragover = e => { e.preventDefault(); z.classList.add('over'); }; z.ondragleave = () => z.classList.remove('over'); z.ondrop = e => { e.preventDefault(); z.classList.remove('over'); if (e.dataTransfer.files.length) anonPick(e.dataTransfer.files); }; };
    return `${intro}<div class="hero" id="anondrop"><div class="hero-ic">${ic('up')}</div><h1>답안 PDF 를 올려 주세요</h1><p>번호 순서대로 스캔한 PDF(여러 개도 됨)나 사진을 끌어 놓거나 눌러서 고르세요</p>
      <div class="row center"><button class="btn primary lg">파일 고르기</button></div></div>
      <div class="steps three">${[['up', '파일 올리기', '번호 순서대로 스캔한 PDF'], ['eye', '가릴 곳 정하기', '한 번 그리면 모든 학생에게'], ['down', 'PDF 받기', '이름 칸 → No.01']].map((x, i) => `<div class="step"><span class="n">${i + 1}</span>${ic(x[0])}<b>${x[1]}</b><span>${x[2]}</span></div>`).join('')}</div>`;
  }
  after = () => {
    const per = $('#aper'), st = $('#astart'), sk = $('#askip');
    const upd = () => { c.perStudent = Math.max(1, Number(per.value) || 1); ANON.per = c.perStudent; ANON.start = Math.max(1, Number(st.value) || 1); ANON.skipNos = (sk.value.match(/\d+/g) || []).map(Number); anonSplit(); rerender(); };
    [per, st].forEach(x => x.onchange = upd); sk.onchange = upd;
    $$('img[data-thumb]').forEach(async im => { const u = await imgURL(im.dataset.thumb); if (u) im.src = u; });
  };
  const live = c.pages.filter(p => !p.skip).length, last = c.subs[c.subs.length - 1];
  const rem = live % Math.max(1, c.perStudent);
  const pos = {}; c.subs.forEach(x => x.pages.forEach((pi, j) => pos[pi] = { no: x.no, j, first: j === 0 }));
  const thumbs = c.pages.map((p, i) => {
    const q = pos[i];
    const mk = q ? masksFor(c, c.subs.find(x => x.no === q.no), q.j).map(m => `<i class="amk" style="left:${m.x * 100}%;top:${m.y * 100}%;width:${m.w * 100}%;height:${m.h * 100}%">${noLabel(q.no)}</i>`).join('') : '';
    return `<div class="athumb ${p.skip ? 'skip' : ''} ${q && q.first ? 'first' : ''}">
      <div class="atop">${q ? `<b>${noLabel(q.no)}</b><span>${q.j + 1}쪽</span>` : '<span>제외</span>'}<button class="ibtn sm" data-act="anonskip" data-i="${i}" title="${p.skip ? '다시 넣기' : '이 쪽 빼기(표지·빈 쪽)'}">${p.skip ? '넣기' : '빼기'}</button></div>
      <div class="aimg" ${q ? `data-act="anonmask" data-no="${q.no}" title="${q.no}번 가릴 곳 고치기"` : ''}><img data-thumb="${p.id}:t" alt="">${mk}</div></div>`;
  }).join('');
  return `${intro}<div class="card">
    <div class="row" style="gap:16px;align-items:end;flex-wrap:wrap">
      <div><label class="f">파일</label><div><b>${esc(ANON.course.name)}</b> <span class="muted small">${c.pages.length}쪽</span></div></div>
      <div><label class="f">학생당 쪽 수</label><input class="in num" type="number" min="1" id="aper" value="${c.perStudent}"></div>
      <div><label class="f">첫 번호</label><input class="in num" type="number" min="1" id="astart" value="${ANON.start}"></div>
      <div><label class="f">건너뛸 번호 <span class="faint">(결번·미응시)</span></label><input class="in" id="askip" placeholder="예: 15, 22" value="${esc(ANON.skipNos.join(', '))}" style="width:150px"></div>
      <span class="sp"></span><button class="btn ghost" data-act="anonreset">${ic('trash')}다른 파일로</button></div>
    <p class="small muted" style="margin:10px 0 0">답안 <b>${c.subs.length}개</b>${last ? ` · ${noLabel(c.subs[0].no)} ~ ${noLabel(last.no)}` : ''}${rem ? ` · <span style="color:var(--warn,#c2410c)">마지막 답안은 ${rem}쪽뿐이에요. 학생당 쪽 수나 뺄 쪽을 확인하세요.</span>` : ''}</p>
    <div class="row" style="gap:8px;margin-top:14px;flex-wrap:wrap">
      <button class="btn ${c.masks.length ? 'soft' : 'primary'}" data-act="masks" data-id="${c.id}">${ICON.img}가릴 곳 정하기 ${c.masks.length ? `(${c.masks.length}곳)` : ''}</button>
      <button class="btn ${c.masks.length ? 'primary' : ''}" data-act="anonpdf" data-id="${c.id}" ${c.masks.length ? '' : 'disabled title="먼저 가릴 곳을 정해 주세요"'}>${ICON.down}익명화 PDF 받기</button>
    </div></div>
    <p class="small muted" style="margin:0 0 8px">검은 상자가 PDF 에서 가려질 곳이에요. 이름 자리가 다른 학생은 <b>그 쪽을 눌러</b> 그 학생만 고치세요. 표지·빈 쪽은 <b>빼기</b>.</p>
    <div class="athumbs">${thumbs}</div>`;
}
async function anonPdf(kid) {
  const { course, task, cls } = findClass(kid); if (!cls) return;
  if (!cls.subs.length) { toast('나뉜 답안이 없습니다.'); return; }
  if (!(cls.masks || []).length) { toast('먼저 이름 칸 가리기로 가릴 곳을 정해 주세요.', 3000); maskModal(kid); return; }
  if (G.anonBusy) return; G.anonBusy = true;
  const subs = cls.subs.slice().sort((a, b) => a.no - b.no), imgs = [], total = subs.reduce((t, x) => t + x.pages.length, 0);
  try {
    for (const sub of subs) for (let j = 0; j < sub.pages.length; j++) {
      const blob = await getImg(cls.pages[sub.pages[j]].id);
      if (!blob) throw new Error('쪽 그림이 없습니다. PDF 를 다시 연결해 주세요.');
      imgs.push(await anonPageJpeg(blob, masksFor(cls, sub, j), noLabel(sub.no)));
      toast(`익명화 PDF 만드는 중 ${imgs.length}/${total}쪽`, 60000);
    }
    const safe = x => String(x || '').replace(/[\\/:*?"<>|]+/g, '_').trim();
    blobSave(jpegsToPdf(imgs), `${[course && course.name, task && task.name, cls.name].map(safe).filter(Boolean).join('_')}_익명.pdf`);
    toast(`익명화 PDF 를 받았어요(답안 ${subs.length}개 · ${imgs.length}쪽). 이름 칸은 번호로 바뀌었어요.`, 4000);
  } catch (e) { toast('PDF 를 만들지 못했어요: ' + e.message, 4000); }
  finally { G.anonBusy = false; }
}
async function aiImages(cls, sub) {
  const out = [];
  for (let j = 0; j < sub.pages.length; j++) {
    const p = cls.pages[sub.pages[j]];
    const blob = await getImg(p.id);
    if (!blob) throw new Error('쪽 그림이 없습니다. 반 화면에서 PDF 를 다시 연결해 주세요.');
    const rects = masksFor(cls, sub, j);
    out.push(await Parse.maskedBase64(blob, rects, undefined, noLabel(sub.no)));
  }
  return out;
}
// 성취 수준: 충족한 채점 기준 비율로 상(80% 이상) · 중(50% 이상) · 하
function levelOf(task, s) {
  if (s.special != null) return '하';
  const n = task.criteria.length; if (!n) return '중';
  let met = 0;
  task.criteria.forEach((c, i) => { if (s.touched ? !!s.checks[i] : !!(s.ai && (s.ai.criteria.find(x => x.index === i + 1) || {}).met)) met++; });
  const r = met / n; return r >= 0.8 ? '상' : r >= 0.5 ? '중' : '하';
}
// 기준(문항)마다 최종 판단: 선생님이 고쳤으면 선생님 것, 아니면 AI 것
function finalMet(task, s, i) {
  const a = s.ai && s.ai.criteria.find(x => x.index === i + 1);
  if (!s.touched) return !!(a && a.met);
  return task.mode === 'points' ? (Number(s.pts[i]) || 0) > 0 : !!s.checks[i];
}
function seteukInfo(task, s, cls, no) {
  const L = [];
  const sc = scoreOf(task, s);
  L.push(`받은 점수: ${sc == null ? '미정' : sc}/${task.maxScore}`);
  const key = cls ? keyFor(task, cls, no) : null;
  const ans = (s.ai && s.ai.answers) || [];
  const pickA = q => { const want = String(q || '').split(/\s*,\s*/).map(x => x.trim()).filter(Boolean); return want.length ? ans.filter(a => want.some(w => AI.sameQ(a.no, w))) : []; };
  let changed = 0, met = 0;
  const rows = task.criteria.map((c, i) => {
    const a = s.ai && s.ai.criteria.find(x => x.index === i + 1);
    const ok = finalMet(task, s, i); if (ok) met++;
    const ch = s.touched && a && !!a.met !== ok; if (ch) changed++;
    const q = key && key.crit && key.crit[i] ? key.crit[i].qnos : '';
    const sa = pickA(q).map(x => `${x.no}. ${x.text}`).join(' / ');
    const qq = key && key.map === 'order' ? (key.answers || []).filter(x => String(x.no).split(/[-(.\s]/)[0] === q).map(x => x.q).filter(Boolean).join(' / ') : '';
    const why = s.creason && s.creason[i] ? ` — 교사 근거: ${s.creason[i]}` : '';
    return `${i + 1}. ${q ? `[문항 ${q}] ` : ''}${qq ? `${qq} (기준표: ${c.text})` : c.text} → ${ok ? '맞음' : '틀림(세특에 쓰지 않음)'}${ch ? ' (교사가 AI 판단을 바꿈 — 교사 판단을 따른다)' : ''}${why}${sa ? `\n   학생 답: ${sa}` : ''}`;
  });
  L.push(`성취 수준: ${levelOf(task, s)}${s.special != null ? '(특수 상황)' : ''} (채점 기준 ${task.criteria.length}개 중 ${met}개 맞음)`);
  L.push('문항별 최종 판단(교사 판단이 최종). 맞은 문항의 학생 답만 세특의 근거로 쓰고, 틀린 문항의 내용은 잘한 점으로 쓰지 않는다:\n' + rows.join('\n'));
  if (s.ai) {
    if (s.ai.transcript) L.push('학생 답안 전체(참고. 위에서 틀림인 문항의 내용은 쓰지 않는다):\n' + s.ai.transcript);
    if (s.ai.strengths && !changed) L.push('답안에서 드러난 강점·역량(AI 판단. 세특에서 학생 답 내용에 붙여 드러낸다): ' + s.ai.strengths);
    const ev = s.ai.criteria.filter(c => c.evidence && finalMet(task, s, c.index - 1)).map(c => `${c.index}번 기준 근거: ${c.evidence}`);
    if (ev.length) L.push(ev.join('\n'));
  }
  const aiFb = s.ai && s.feedback === s.ai.feedback;
  if (s.feedback && !(changed && aiFb)) L.push((aiFb ? 'AI 피드백(참고): ' : '교사 피드백: ') + s.feedback);
  if (changed) L.push('교사가 AI 판단을 바꾼 기준이 있다. 교사가 충족으로 바꾼 기준은 그 기준을 충족한 것으로 보고 긍정적으로 쓰며, AI 가 찾은 부족한 점은 쓰지 않는다.');
  // 채점 때 쓴 세특 초안: 맥락·흐름은 살리고 다듬는다(선생님이 판단을 바꿨으면 그 판단대로 고친다)
  if (s.ai && s.ai.observation) L.push(changed
    ? '채점 때 쓴 세특 초안(AI 판단 기준). 이 글의 맥락·흐름·구체적 내용은 살리되, 교사가 틀림으로 바꾼 문항의 내용은 빼고 교사가 맞음으로 바꾼 문항의 내용은 학생 답에서 더해 고쳐 쓴다:\n' + s.ai.observation
    : '채점 때 쓴 세특 초안. 이 글의 맥락·흐름·구체적 내용과 역량 서술(드러냄·돋보임 등)을 그대로 살려, 분량과 세특 규칙에 맞게만 다듬는다(새 내용을 지어내지 않음):\n' + s.ai.observation);
  if (s.memo) L.unshift(`★ 교사 관찰 메모(가장 중요 — 반드시 세특에 반영): ${s.memo}\n메모에 적힌 역량·관찰·강조점은 성취 수준과 관계없이 세특에 꼭 넣는다. 역량 말(예: 이해력, 사고력)은 그 역량을 보여 주는 학생 답 내용에 붙여 '~을 설명하며 이해력을 보임', '~을 근거로 판단하는 사고력을 드러냄'처럼 쓴다.`);
  return L.join('\n');
}
// 문체 본보기: 선생님이 예전에 쓴 세특 엑셀에서 활동 부분('○○ 수행평가에서는 …' 1~2문장)만 뽑아 이 브라우저에 둔다
const Style = {
  KEY: 'aigrader-style',
  get() { try { return JSON.parse(localStorage.getItem(this.KEY) || '[]'); } catch (e) { return []; } },
  set(a) { try { localStorage.setItem(this.KEY, JSON.stringify(a)); if (typeof Sync !== 'undefined') Sync.dirtySettings(); return true; } catch (e) { return false; } },
  // 세특 한 칸 → 활동 부분 조각들(첫 문장 총평·끝 정리 문장은 뺀다)
  segments(text) {
    const ss = String(text).replace(/\s+/g, ' ').trim().split(/(?<=[.])\s+/).filter(Boolean);
    const out = [];
    for (let i = 1; i < ss.length - 1; i++) {
      if (!/에서는/.test(ss[i].slice(0, 45))) continue;
      let seg = ss[i];
      const nx = ss[i + 1];
      if (i + 1 < ss.length - 1 && !/에서는/.test(nx.slice(0, 45)) && !/^(이처럼|이를 통해|이러한)/.test(nx) && App.bytes(seg + ' ' + nx) <= 480) seg += ' ' + nx;
      const b = App.bytes(seg);
      if (b >= 120 && b <= 520) out.push(seg);
    }
    return out;
  },
  async fromFiles(files) {
    const segs = [];
    let cells = 0;
    for (const f of files) {
      const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' });
      for (const name of wb.SheetNames) {
        const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: false });
        for (const r of rows) for (const c of r || []) {
          if (typeof c !== 'string' || c.length < 150 || !/(함|임|보임|돋보임|뛰어남)\./.test(c)) continue;
          cells++; segs.push(...this.segments(c));
        }
      }
    }
    const seen = new Set(), uniq = [];
    for (const s of segs) { const k = s.slice(0, 30); if (!seen.has(k)) { seen.add(k); uniq.push(s); } }
    return { cells, segs: uniq.slice(0, 400) };
  },
  // 이 수행평가와 낱말이 많이 겹치는 본보기 n개(겹침이 같으면 고르게 섞음)
  pick(task, n = 4) {
    const all = this.get().filter(t => !/수행평가|미흡|부족|못하|어려움|실수|오류/.test(t)); if (!all.length) return [];
    const words = new Set((task.name + ' ' + (task.assignment || '') + ' ' + task.criteria.map(c => c.text).join(' '))
      .match(/[가-힣]{2,}/g) || []);
    const stop = new Set(['하였는가', '있는가', '서술하였는가', '제시하였는가', '이해하고', '대한', '통해', '관점에서', '수행평가']);
    const sc = all.map(t => ({ t, v: [...words].filter(w => !stop.has(w) && t.includes(w)).length + Math.random() * 0.5 }));
    sc.sort((a, b) => b.v - a.v);
    return sc.slice(0, n).map(x => x.t);
  },
};
const BRANDS = ['구글', '네이버', '다음카페', '유튜브', '유튜버', '카카오톡', '카톡', '인스타그램', '페이스북', '패들렛', '띵커벨', '미리캔버스', '캔바', '챗GPT', 'ChatGPT', 'GPT', '제미나이', 'Gemini', '노션', '위키백과', '나무위키', 'TED'];
function lint(t, task) {
  const w = [];
  const fw = t.match(/나의|나만의|내가|대회/g); if (fw) w.push('쓰면 안 되는 말: ' + [...new Set(fw)].join(', '));
  if (/수행평가/.test(t)) w.push("'수행평가' 대신 '~활동에서는', '~에서는'으로");
  task = task || (gctx && gctx.task);
  if (task && /논술|서술|지필/.test(task.method || '')) { const ex = t.match(/실험을\s?(설계|수행|진행|실시)함|측정함|측정하여|관찰함|관찰하여|실험으로 확인/g); if (ex) w.push('답안지에 쓴 활동인데 실제 실험처럼 읽힘: ' + [...new Set(ex)].join(', ') + " → '설계안을 서술함', '방법을 제시함'처럼"); }
  const neg = t.match(/미흡|부족|못하|못함|어려움|어려워|실수|오류가|아쉬|소홀|부진|틀린|틀렸/g); if (neg) w.push('부정적인 말: ' + [...new Set(neg)].join(', ') + ' → 해낸 것만');
  const bad = t.match(/[^\p{L}\p{N}\s.,\-]/gu); if (bad) w.push('마침표·쉼표·하이픈 밖의 특수문자: ' + [...new Set(bad)].join(' '));
  const inner = t.match(/(느낌|느꼈음|생각함|깨달음|알게 됨|알게 되었음|배움|다짐함|인식함|이해함)(?=\s*[.,]|\s*$)/g);
  if (inner) w.push('학생 입장 종결어: ' + [...new Set(inner)].join(', ') + ' → 관찰한 행동(설명함·분석함 등)으로');
  const br = BRANDS.filter(b => t.includes(b)); if (br.length) w.push('상호명·서비스명: ' + br.join(', ') + ' → 일반 명사로');
  const unit = t.match(/\d\s?(cm|mm|km|kg|mg|ml|mL|L)\b/g); if (unit) w.push('영문 단위 기호: ' + unit.join(', ') + ' → 한글 단위명으로');
  if (/(학생\s?\d+|\d+번\s?학생)/.test(t)) w.push('번호가 문구에 들어 있음');
  return w;
}

/* ================= 화면 틀: 왼쪽 메뉴 · 위쪽 띠 ================= */
const view = $('#view');
let after = null;
// 거르기 상태: 검색어(Q)와 학생 상태(F.status). 반이 바뀌면 상태 거르기는 풀린다
const F = { q: '', status: '', kid: '', sort: 'no' };
const STATUS = [
  ['', '전체', 'list'], ['채점 전', '채점 전', 'todo'], ['AI 채점', '확인 필요', 'bot'],
  ['채점 완료', '채점 완료', 'check'], ['미제출', '미제출', 'minus'], ['미응시', '미응시', 'x'],
];
const AWAY_ST = st => st === '미제출' || st === '미응시' || st === '없음';
const IC = {
  logo: '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5M8 7h7"/>',
  task: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20a6 6 0 0 1 12 0"/><path d="M16 4.5a3 3 0 0 1 0 6M21 20a5.5 5.5 0 0 0-4-5.3"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>',
  todo: '<circle cx="12" cy="12" r="9"/>',
  bot: '<rect x="4" y="8" width="16" height="12" rx="2"/><path d="M12 4v4M9 13h.01M15 13h.01M9 17h6"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  minus: '<circle cx="12" cy="12" r="9"/><path d="M8 12h8"/>',
  x: '<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>',
  tool: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/>',
  up: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
  down: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
  pen: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17h.01"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
  chev: '<path d="M9 6l6 6-6 6"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>',
  play: '<path d="M7 4l13 8-13 8z"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M10.8 12.2L20 3M16 7l3 3M14 9l2 2"/>',
  more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><rect x="8.5" y="10" width="7" height="3" rx=".5"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  cloud: '<path d="M7 18a5 5 0 1 1 .9-9.9A6 6 0 0 1 19 10a4 4 0 0 1-1 7.9z"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
};
const ic = (k, cls = 'ic') => `<svg class="${cls}" viewBox="0 0 24 24">${IC[k] || ''}</svg>`;

function sideOpen() { try { return JSON.parse(localStorage.getItem('aigrader-side') || '{"course":true,"status":true,"tools":false}'); } catch (e) { return { course: true, status: true, tools: false }; } }
function setSideOpen(k, v) { const o = sideOpen(); o[k] = v; try { localStorage.setItem('aigrader-side', JSON.stringify(o)); } catch (e) {} }
function routeParts() { return location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent); }
// 지금 화면이 가리키는 과목·수행평가·반
function curCtx() {
  const p = routeParts();
  if (p[0] === 'k' || p[0] === 'g') return Object.assign({ kind: p[0] }, findClass(p[1]));
  if (p[0] === 't') return Object.assign({ kind: 't' }, findTask(p[1]));
  if (p[0] === 'c' || p[0] === 's') return { kind: p[0], course: findCourse(p[1]) };
  return { kind: 'home' };
}
function classCounts(cls) {
  const n = { '': cls.size, '채점 전': 0, 'AI 채점': 0, '채점 완료': 0, '미제출': 0, '미응시': 0, '없음': 0 };
  for (let i = 1; i <= cls.size; i++) n[statusOf(cls, i)]++;
  return n;
}
function classBadge(task, cls) {
  const n = classCounts(cls);
  let needSet = 0;
  for (let i = 1; i <= cls.size; i++) {
    if (needSeteuk(task, cls, i)) needSet++;
  }
  if (n['채점 전'] || needSet) return `<b>${doneCount(cls)}/${cls.size}</b>`;
  if (n['AI 채점']) return `<b class="kbadge ai" title="채점·세특은 다 됐어요. 선생님 확인이 ${n['AI 채점']}명 남았어요">확인 ${n['AI 채점']}</b>`;
  return `<b class="kbadge ok" title="모든 학생 채점·세특·확인이 끝났어요">✓ 모두 확인</b>`;
}
// 같은 과목인지: 이름(띄어쓰기·괄호 무시)과, 둘 다 적혀 있으면 학년도·학기까지 같아야
const courseKey = c => String(c.name || '').replace(/\s|\(.*?\)/g, '').toLowerCase();
function sameCourse(a, b) {
  if (!courseKey(a) || courseKey(a) !== courseKey(b)) return false;
  const d = v => String(v || '').replace(/\D/g, ''); // '2' 와 '2학기', '1' 과 '1학년'은 같게
  if (d(a.year) && d(b.year) && d(a.year) !== d(b.year)) return false;
  if (d(a.semester) && d(b.semester) && d(a.semester) !== d(b.semester)) return false;
  return true;
}
// 이미 둘로 나뉜 같은 과목은 하나로 모은다(앞에 있는 과목에 수행평가를 옮김)
function mergeSameCourses() {
  let n = 0;
  for (let i = 0; i < S.courses.length; i++) for (let k = S.courses.length - 1; k > i; k--) {
    const a = S.courses[i], b = S.courses[k];
    if (!sameCourse(a, b)) continue;
    b.tasks.forEach(t => a.tasks.push(t)); S.courses.splice(k, 1); n++;
  }
  return n;
}
function doneCount(cls) { const n = classCounts(cls); return n['채점 완료'] + n['미제출'] + n['미응시'] + n['없음']; }
function courseMeta(c) {
  const y = String(c.year || '').replace(/학년도/g, '').trim(), g = String(c.grade || '').replace(/학년/g, '').trim(), m = String(c.semester || '').replace(/학기/g, '').trim();
  return [y && y + '학년도', g && g + '학년', m && m + '학기'].filter(Boolean).join(' ');
}
// 왼쪽 메뉴 펼침 상태(과목·수행평가마다). 지금 보는 과목·수행평가는 늘 펼친다
function treeOpen() { try { return JSON.parse(localStorage.getItem('aigrader-tree') || '{}'); } catch (e) { return {}; } }
function matchQ(...texts) { const q = F.q.trim().toLowerCase(); if (!q) return true; return texts.some(t => String(t || '').toLowerCase().includes(q)); }

// 왼쪽 메뉴 펼치기/접기(누를 때마다 바뀜)
function toggleTree(id) {
  const o = treeOpen(), ctx = curCtx();
  const cur = (ctx.course && ctx.course.id === id) || (ctx.task && ctx.task.id === id);
  const now = typeof o[id] === 'boolean' ? o[id] : !!cur;
  o[id] = !now; try { localStorage.setItem('aigrader-tree', JSON.stringify(o)); } catch (e) {}
  renderSide();
}
// 지금 보고 있는 과목·수행평가 이름을 다시 누르면 접고 편다
document.addEventListener('click', e => {
  const a = e.target.closest && e.target.closest('#side a[data-tree]');
  if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
  if (location.hash === a.getAttribute('href')) { e.preventDefault(); toggleTree(a.dataset.tree); }
});
function renderSide() {
  const ctx = curCtx(), open = sideOpen();
  const nStu = sum(S.courses.flatMap(c => c.tasks.flatMap(t => t.classes.map(k => k.size))));
  const to = treeOpen();
  const curKey = [ctx.course && ctx.course.id, ctx.task && ctx.task.id].join('|');
  if (curKey !== renderSide.last) { // 새로 들어간 과목·수행평가는 펼쳐 보여 준다
    renderSide.last = curKey;
    [ctx.course, ctx.task].forEach(x => { if (x) to[x.id] = true; });
    try { localStorage.setItem('aigrader-tree', JSON.stringify(to)); } catch (e) {}
  }
  const isOpen = (id, cur) => typeof to[id] === 'boolean' ? to[id] : cur;
  const chev = (id, open, has) => has ? `<button class="tg ${open ? 'open' : ''}" data-act="tree" data-id="${id}" title="${open ? '접기' : '펴기'}">${ic('chev')}</button>` : '<span class="tg"></span>';
  const tree = S.courses.map(c => {
    const cCur = ctx.course === c;
    const cOpen = isOpen(c.id, cCur);
    const tasks = cOpen ? c.tasks.map(t => {
      const tCur = ctx.task === t;
      const tOpen = isOpen(t.id, tCur);
      const cls = tOpen ? t.classes.map(k => `<a class="subj l2 ${ctx.cls === k ? 'on' : ''}" href="#/k/${k.id}"><span class="nm">${esc(k.name)}</span>${classBadge(t, k)}</a>`).join('') : '';
      const tOn = tCur && !ctx.cls;
      return `<div class="trow l1">${chev(t.id, tOpen, t.classes.length > 0)}<a class="subj ${tOn ? 'on' : ''}" href="#/t/${t.id}" data-tree="${t.id}" title="채점 기준 · 지금 보는 곳을 한 번 더 누르면 접기/펴기"><span class="nm">${esc(t.name)}</span><b>${t.classes.length ? t.classes.length + '반' : ''}</b></a></div>${cls}`;
    }).join('') : '';
    const cOn = ctx.kind === 'c' && cCur;
    return `<div class="trow">${chev(c.id, cOpen, c.tasks.length)}<a class="subj ${cOn ? 'on' : ''}" href="#/c/${c.id}" data-tree="${c.id}">${ic('book')}<span class="nm">${esc(c.name)}</span><b>${c.tasks.length}</b></a></div>${tasks}`;
  }).join('');
  const cls = ctx.cls;
  const cnt = cls ? classCounts(cls) : null;
  const status = cls
    ? STATUS.map(([v, label, k]) => `<button class="subj ${F.status === v ? 'on' : ''}" data-act="fstatus" data-v="${esc(v)}">${ic(k)}<span class="nm">${label}</span><b>${cnt[v]}</b></button>`).join('')
    : `<div class="sidecap">반을 고르면 보여요</div>`;
  const curCls = cls ? `${cls.name}` : '';
  const stLabel = F.status && cls ? (STATUS.find(s => s[0] === F.status) || [])[0] : '';
  $('#side').innerHTML = `
    <a class="logo" href="#/"><i>${ic('logo')}</i><div><b>AI 서논술형 채점</b><span>과목 ${S.courses.length} · 학생 ${nStu}명</span></div></a>
    <button class="newplan" data-act="pickplan">${ic('plus')}평가계획서 올리기</button>
    <label class="sbox">${ic('search')}<input id="q" type="search" placeholder="찾기 (과목·반·번호·세특)" value="${esc(F.q)}" autocomplete="off"><kbd>/</kbd></label>
    <div class="sg ${open.course ? 'open' : ''}" data-k="course">
      <button class="sgh" data-act="sg" data-k="course"><span class="bx">${ic('book')}</span><span class="nm">과목·반</span><em>${esc(ctx.course ? ctx.course.name : '')}</em>${ic('chev', 'ic chev')}</button>
      <div class="sgb">${tree || '<div class="sidecap">아직 과목이 없어요</div>'}</div></div>
    <div class="sfoot">
      <a class="subj ${routeParts()[0] === 'anon' ? 'on' : ''}" href="#/anon">${ic('shield')}<span class="nm">답안 익명화</span></a>
      <a class="subj ${routeParts()[0] === 'start' ? 'on' : ''}" href="#/start">${ic('more')}<span class="nm">도구 고르기</span></a>
      <button class="subj" data-act="settings">${ic('gear')}<span class="nm">설정</span></button>
      <button class="subj" data-act="help">${ic('help')}<span class="nm">도움말</span></button>
      <div class="foot">판 ${esc(window.APP_VERSION || '')}</div></div>
    <nav id="mnav">
      <a href="#/" class="mhome">${ic('logo')}처음</a>
      <button data-act="sheet" data-k="course">${ic('book')}과목·반</button>
      <button data-act="msearch">${ic('search')}찾기</button>
      <button data-act="settings">${ic('gear')}설정</button>
    </nav>`;
  const q = $('#q');
  let tq = null;
  q.addEventListener('input', () => { clearTimeout(tq); tq = setTimeout(() => { F.q = q.value; route({ keepSide: true }); }, 200); });
  q.addEventListener('keydown', e => { if (e.key === 'Escape') { q.value = ''; F.q = ''; route({ keepSide: true }); q.blur(); } });
  renderCredit();
}
function scope(parts) {
  $('#scope').innerHTML = parts.length
    ? parts.map((p, i) => `<span class="cr${i < parts.length - 2 ? ' far' : ''}">${i === parts.length - 1 ? `<b>${esc(p[0])}</b>` : `<a href="${p[1] || '#/'}">${esc(p[0])}</a><span class="sep">›</span>`}</span>`).join('')
    : `처음 화면`;
}
const crumb = scope; // 예전 이름

function route(opt = {}) {
  const p = routeParts();
  document.body.classList.toggle('grading', p[0] === 'g');
  // 반이 바뀌면 상태 거르기를 푼다
  const kid = (p[0] === 'k' || p[0] === 'g') ? p[1] : '';
  if (kid && kid !== F.kid) { F.status = ''; F.kid = kid; }
  after = null;
  let html;
  try {
    if (p[0] === 'c') html = vCourse(p[1]);
    else if (p[0] === 't') html = vTask(p[1]);
    else if (p[0] === 'k' && p[2] === 'pages') html = vPages(p[1]);
    else if (p[0] === 'k') html = vClass(p[1]);
    else if (p[0] === 'g') html = vGrade(p[1], Number(p[2]));
    else if (p[0] === 's') html = vSeteuk(p[1], p[2]);
    else if (p[0] === 'start') html = vStart();
    else if (p[0] === 'anon') html = vAnon();
    else html = vHome();
  } catch (e) { console.error(e); html = `<div class="card empty">화면을 그리지 못했습니다: ${esc(e.message)}<br><a href="#/">처음으로</a></div>`; }
  view.innerHTML = html;
  if (opt.keepSide) {
    // 검색 칸에 쓰는 중이면 메뉴를 다시 그리지 않고 숫자만 맞춘다
    const q = $('#q'); const had = document.activeElement === q; const pos = q && q.selectionStart;
    renderSide(); const q2 = $('#q'); if (had && q2) { q2.focus(); try { q2.setSelectionRange(pos, pos); } catch (e) {} }
  } else renderSide();
  $('#keydot').classList.toggle('on', !!App.settings().apiKey);
  closeSheet();
  if (after) after();
  fillPeek();
}
function rerender() {
  const y = window.scrollY; const side = $('.gside'); const sy = side && side.scrollTop;
  const vp = $('#vpage'); G.keepView = { y, vt: vp ? vp.scrollTop : null, vl: vp ? vp.scrollLeft : null, at: Date.now() };
  route({ keepSide: true }); window.scrollTo(0, y); const s2 = $('.gside'); if (s2 && sy != null) s2.scrollTop = sy;
  const v2 = $('#vpage'); if (v2 && G.keepView.vt != null) { v2.scrollTop = G.keepView.vt; v2.scrollLeft = G.keepView.vl; }
}
function restoreView() {
  const k = G.keepView; if (!k || Date.now() - k.at > 3000) return; G.keepView = null;
  window.scrollTo(0, k.y); const vp = $('#vpage'); if (vp && k.vt != null) { vp.scrollTop = k.vt; vp.scrollLeft = k.vl; }
}
// 반 종합에서 채점 화면으로 들어가면 '목록'·Esc 는 반 종합으로 돌아간다(다른 화면으로 가면 풀림)
function listBack(kid) { return G.backTo && G.backTo.startsWith('#/s/') ? G.backTo : '#/k/' + kid; }
window.addEventListener('hashchange', () => { const h = location.hash; if (h.startsWith('#/s/')) G.backTo = h; else if (!h.startsWith('#/g/')) G.backTo = null; });
window.addEventListener('hashchange', () => { route(); if (!location.hash.startsWith('#/g/')) window.scrollTo(0, 0); });

function closeSheet() { $$('.sg.sheet').forEach(s => s.classList.remove('sheet')); $$('#mnav button').forEach(b => b.classList.remove('open')); $('#mback').classList.remove('on'); }

/* ================= 모달 ================= */
function modal(html, wide) {
  const ov = $('#modal'); ov.ondragover = ov.ondragleave = ov.ondrop = null; // 앞 창이 단 끌어 놓기를 지움
  $('#mbox').className = 'box' + (wide ? ' wide' : '');
  $('#mbox').innerHTML = html;
  $('#modal').classList.remove('hide');
}
function closeModal(force) {
  if ($('#modal').dataset.lock && force !== true) return; // 진행 중인 창은 Esc 로 닫지 않는다
  $('#modal').classList.add('hide'); $('#mbox').innerHTML = '';
  const ov = $('#modal'); ov.ondragover = ov.ondragleave = ov.ondrop = null;
}
$('#modal').addEventListener('mousedown', e => { if (e.target.id === 'modal' && !$('#modal').dataset.lock) closeModal(); });

/* ================= 처음 화면 ================= */
function lastOpen() { try { return JSON.parse(localStorage.getItem('aigrader-last') || 'null'); } catch (e) { return null; } }
function allClasses() { return S.courses.flatMap(c => c.tasks.flatMap(t => t.classes.map(k => ({ course: c, task: t, cls: k })))); }
function vHome() {
  scope([]);
  const key = App.settings().apiKey;
  after = () => { $$('.dropzone').forEach(z => dropzone(z, $('#planfile'), fs => startPlan({ file: fs[0] }))); };
  const keyBar = key ? '' : `<div class="hint">${ic('key')}<span>AI 채점을 쓰려면 <b>Gemini API 키</b>가 필요해요.</span><button class="btn sm primary" data-act="settings">키 넣기</button><a class="btn sm ghost" href="${KEY_URL}" target="_blank" rel="noopener">무료 발급 ↗</a></div>`;
  const file = `<input type="file" id="planfile" accept=".hwp,.hwpx,.pdf,.txt" class="hide">`;
  if (!S.courses.length) return `${keyBar}
    <div class="hero dropzone">
      <div class="hero-ic">${ic('up')}</div>
      <h1>평가계획서를 올려 시작하세요</h1>
      <p>hwp · pdf 파일을 여기에 끌어 놓거나 눌러서 고르세요</p>
      <div class="row center"><button class="btn primary lg" data-act="pickplan">파일 고르기</button><button class="btn ghost" data-act="pasteplan">글로 붙여넣기</button></div>
    </div>
    <div class="steps">${[['up', '계획서', '채점 기준 정리'], ['users', '반 추가', '답안 PDF 올리기'], ['bot', 'AI 채점', '선생님이 확인'], ['pen', '세특', '초안 자동 작성']]
      .map((s, i) => `<div class="step"><span class="n">${i + 1}</span>${ic(s[0])}<b>${s[1]}</b><span>${s[2]}</span></div>`).join('')}</div>${file}`;
  const last = lastOpen(); const lc = last && findClass(last.kid);
  const resume = lc && lc.cls && last.no <= lc.cls.size
    ? `<a class="resume" href="#/g/${lc.cls.id}/${last.no}">${ic('play')}<div><b>이어서 채점</b><span>${esc(lc.cls.name)} ${last.no}번 · ${esc(lc.task.name)}</span></div>${ic('chev')}</a>` : '';
  const groups = S.courses.map(c => {
    const tasks = c.tasks.filter(t => matchQ(c.name, t.name, ...t.classes.map(k => k.name)));
    if (!tasks.length && !matchQ(c.name)) return '';
    const meta = courseMeta(c);
    return `<section class="cgroup"><div class="cg-h"><a href="#/c/${c.id}">${esc(c.name)}</a><span>${esc(meta)}</span></div>
      <div class="tks">${tasks.map(t => taskCard(t)).join('')}</div></section>`;
  }).join('');
  return `${keyBar}
    <div class="phead"><div class="pt"><h1>내 수행평가</h1></div>${resume}</div>
    ${groups || '<div class="empty">찾는 과목이 없어요.</div>'}
    <div class="addplan dropzone">${ic('up')}<b>평가계획서 올리기</b><span>끌어 놓거나 눌러서 고르기</span></div>
    <div class="row center small" style="margin-top:8px"><button class="btn sm ghost" data-act="pasteplan">글로 붙여넣기</button><button class="btn sm ghost" data-act="newcourse">빈 과목 만들기</button></div>${file}`;
}
// 수행평가 카드: 반마다 진행 막대(완료 초록 · 확인 필요 주황)
function taskCard(t) {
  const ks = t.classes.map(k => {
    const n = classCounts(k), d = n['채점 완료'] + n['미제출'] + n['미응시'] + n['없음'];
    return `<a class="kl" href="#/k/${k.id}"><span class="kn">${esc(k.name)}</span>
      <span class="mbar"><i class="d" style="width:${d / k.size * 100}%"></i><i class="a" style="width:${n['AI 채점'] / k.size * 100}%"></i></span>
      <span class="kc">${d}/${k.size}</span>${n['AI 채점'] ? `<span class="pill ai" title="AI 가 채점, 선생님 확인 필요">확인 ${n['AI 채점']}</span>` : ''}</a>`;
  }).join('');
  return `<div class="tk" data-tk="${t.id}">
    <div class="tk-h"><div><div class="tk-t" title="두 번 누르면 이름 바꾸기" data-ren="${t.id}">${esc(t.name)}</div><div class="tk-m">${t.maxScore}점 · 기준 ${t.criteria.length}개${t.splitFrom ? ` · ${esc(t.splitFrom)}에서 나눔` : ''}</div></div>
      <div class="tk-tools">
        <button class="ibtn" data-act="renametask" data-id="${t.id}" title="이름 바꾸기">${ic('pen')}</button>
        <a class="ibtn" href="#/t/${t.id}" title="채점 기준 보기·고치기">${ic('task')}</a>
        <button class="ibtn" data-act="copytask" data-id="${t.id}" data-stay="1" title="복사해서 하나 더">${ic('copy')}</button>
        <button class="ibtn del" data-act="deltask" data-id="${t.id}" data-stay="1" title="수행평가 지우기">${ic('trash')}</button>
      ${!t.classes.length ? `<details class="menu"><summary class="ibtn" title="나누기·합치기">${ic('more')}</summary><div class="mlist">
        ${partsOf(t) ? `<button data-act="splittask" data-id="${t.id}" data-stay="1">${ic('more')}평가 요소별로 나누기</button>` : ''}
        <button data-act="mergetask" data-id="${t.id}">${ic('copy')}다른 수행평가와 합치기</button></div></details>` : ''}</div></div>
    ${ks ? `${ks}<button class="addk" data-act="addclass" data-id="${t.id}">+ 반 추가</button>` : `<button class="addk first" data-act="addclass" data-id="${t.id}">${ic('plus')}반 추가 — 답안 PDF 올리기</button>`}</div>`;
}

async function startPlan(src) {
  modal(`<h2>평가계획서 분석</h2><p id="pmsg">파일을 읽는 중…</p><div class="prog"><i style="width:15%"></i></div>
    <p class="small muted" id="psub" style="margin:8px 0 0"></p>`);
  $('#modal').dataset.lock = '1';
  const t0 = Date.now(); let got = 0, phase = '', timer = null;
  const tick = () => {
    const sec = Math.round((Date.now() - t0) / 1000);
    const el = $('#psub'); if (!el) return;
    el.textContent = `${sec}초 지남${got ? ` · 받은 글 ${got.toLocaleString()}자` : sec >= 4 && !phase ? ' · AI 가 읽고 생각하는 중(답이 오기 시작하면 글자 수가 보임)' : ''}${phase}`;
    // 받은 양에 맞춰 막대를 채운다(끝을 모르니 천천히 90% 까지)
    const bar = $('.prog i'); if (bar) bar.style.width = Math.min(90, 35 + (got ? 20 + got / 60 : sec * 1.2)) + '%';
  };
  try {
    const data = src.file ? await Parse.planFile(src.file) : { text: src.text };
    const full = data.text || '';
    const focus = Parse.planFocus(full);
    const send = Object.assign({}, data, { text: focus === full ? full : full.slice(0, 300) + '\n…\n' + focus });
    $('#pmsg').innerHTML = focus === full
      ? `글 ${full.length.toLocaleString()}자를 읽었습니다. AI 가 수행평가 채점 기준을 정리하는 중…`
      : `글 ${full.length.toLocaleString()}자 가운데 수행평가 부분 <b>${focus.length.toLocaleString()}자</b>만 골라 AI 가 채점 기준을 정리하는 중…`;
    timer = setInterval(tick, 500); tick();
    const r = await AI.extractPlan(send, n => { got = n; phase = ''; }, (s, alt, why) => { got = 0; phase = alt ? (why === 'broken' ? ` · 답이 깨져 ${alt} 로 다시 받는 중` : why === 'slow' ? ` · 답이 늦어 더 빠른 ${alt} 로 바꿈` : why === 'day' ? ` · 오늘 무료 한도를 다 써 ${alt} 로 바꿈` : ` · 바빠서 ${alt} 로 바꿔 시도`) : why === 'quota' ? ` · 무료 한도(분당) — ${s}초 기다리는 중` : ` · 서버가 바빠 ${s}초 뒤 다시 시도`; });
    clearInterval(timer);
    const c = {
      id: uid(), name: r.subject || (src.file ? src.file.name : '새 과목'), grade: r.grade || '', semester: r.semester || '', year: r.school_year || '',
      planName: src.file ? src.file.name : '붙여넣은 글', planText: full, createdAt: Date.now(),
      tasks: (r.tasks || []).map(t => {
        const d = Parse.planDetails(full, t.name, t.standards);
        const criteria = (t.criteria || []).map(c => Object.assign({}, c, { text: String(c.text || '').replace(/^\s*\d+\s*[.)]\s*/, '') }));
        return newTask(Object.assign({}, t, { criteria, standards: d.standards, levels: d.levels }));
      }),
    };
    if (!c.tasks.length) throw new Error('수행평가 영역을 찾지 못했습니다. 계획서 내용을 확인해 주세요.');
    const same = S.courses.find(x => sameCourse(x, c));
    if (same) { // 같은 과목이 이미 있으면 그 과목에 더하기(이름이 같은 수행평가가 있으면 '(새)'를 붙임)
      c.tasks.forEach(t => { if (same.tasks.some(x => x.name === t.name)) t.name += ' (새)'; same.tasks.push(t); });
      if (!same.planText) Object.assign(same, { planName: c.planName, planText: c.planText });
      save(true); delete $('#modal').dataset.lock; closeModal();
      toast(`이미 있는 '${same.name}' 과목에 수행평가 ${c.tasks.length}개를 더했어요. 채점 기준을 확인해 주세요.`, 4000);
      location.hash = '#/t/' + c.tasks[0].id; return;
    }
    S.courses.unshift(c); save(true);
    delete $('#modal').dataset.lock; closeModal();
    toast(`${Math.round((Date.now() - t0) / 1000)}초 만에 수행평가 ${c.tasks.length}개를 찾았습니다. 채점 기준을 확인해 주세요.`, 3500);
    location.hash = '#/c/' + c.id;
    const multi = c.tasks.filter(t => partsOf(t));
    if (multi.length) setTimeout(() => splitAsk(c, multi, () => rerender()), 400);
  } catch (e) {
    clearInterval(timer);
    delete $('#modal').dataset.lock;
    modal(`<h2>분석하지 못했습니다</h2><p>${esc(e.message)}</p><div class="foot">${/키/.test(e.message) ? '<button class="btn primary" data-act="settings">설정 열기</button>' : ''}<button class="btn" data-act="close">닫기</button></div>`);
  }
}

// 평가 요소가 둘 이상인 수행평가(시험지가 따로인 경우): 요소마다 수행평가 하나로 나눈다
function partsOf(t) {
  const ps = t.parts || [];
  if (ps.length < 2) return null;
  const used = new Set(t.criteria.map(c => c.part || 1));
  if (used.size < 2) return null;
  return ps.map((p, i) => {
    const no = i + 1, crit = t.criteria.filter(c => (c.part || 1) === no), scale = (t.scale || []).filter(x => (x.part || 1) === no);
    const max = t.mode === 'points' ? sum(crit.map(c => c.points)) : Math.max(0, ...scale.map(x => x.score));
    return { no, name: p.name || `평가 요소 ${no}`, kind: p.kind || '', crit, scale, max };
  }).filter(p => p.crit.length);
}
// 요소 이름표: 형태(활동형·논술형)가 겹치면 차시나 순서를 붙인다
function partLabel(ps, p) {
  const dup = ps.filter(x => x.kind && x.kind === p.kind).length > 1;
  const cha = (p.name.match(/(\d+)\s*차시/) || [])[1];
  const short = p.name.length > 18 ? p.name.slice(0, 18) + '…' : p.name;
  return p.kind ? (dup ? `${p.kind} ${cha ? cha + '차시' : p.no}` : p.kind) : short;
}
// '활동형 1차시', '활동형 2차시', '활동형 3차시' → '활동형 1~3차시'
function joinLabels(ls) {
  if (ls.length < 2) return ls.join('');
  const m = ls.map(l => l.match(/^(.*?)\s*(\d+)\s*차시$/));
  if (m.every(x => x && x[1] === m[0][1])) {
    const ns = m.map(x => Number(x[2])).sort((a, b) => a - b);
    if (ns.every((n, k) => !k || n === ns[k - 1] + 1)) return `${m[0][1]} ${ns[0]}~${ns[ns.length - 1]}차시`;
  }
  // 형태가 섞여도 차시가 이어지면 '활동형·논술형 1~3차시'
  if (m.every(Boolean)) {
    const ns = m.map(x => Number(x[2])).sort((a, b) => a - b);
    if (ns.every((n, k) => !k || n === ns[k - 1] + 1)) return `${[...new Set(m.map(x => x[1]))].join('·')} ${ns[0]}~${ns[ns.length - 1]}차시`;
  }
  return ls.join('·');
}
// 요소 묶음 하나로 수행평가 하나 만들기(묶음에 요소가 여럿이면 요소별 척도를 그대로 둔다)
function taskFromParts(t, ps, group) {
  const sel = ps.filter(p => group.includes(p.no));
  const one = sel.length === 1;
  const base = t.splitFrom || t.name.replace(/\([^()]*\)\s*$/, '').trim() || t.name;
  return newTask(Object.assign({}, JSON.parse(JSON.stringify(t)), {
    name: `${base}(${joinLabels(sel.map(p => partLabel(ps, p)))})`,
    maxScore: sum(sel.map(p => p.max)) || t.maxScore,
    criteria: sel.flatMap((p, k) => p.crit.map(c => Object.assign({}, c, { part: one ? 1 : k + 1 }))),
    scale: sel.flatMap((p, k) => p.scale.map(x => Object.assign({}, x, { part: one ? 1 : k + 1 }))),
    parts: one ? [] : sel.map(p => ({ name: p.name, kind: p.kind })), splitFrom: base, keys: {},
  }));
}
function splitTask(course, t, groups) {
  const ps = partsOf(t); if (!ps || t.classes.length) return 0;
  groups = (groups || ps.map(p => [p.no])).filter(g => g.length);
  if (groups.length < 2) return 0;
  const made = groups.map(g => taskFromParts(t, ps, g));
  const i = course.tasks.indexOf(t); course.tasks.splice(i, 1, ...made);
  return made.length;
}
function canMerge(t) { return !t.classes.length; }
function mergeTasks(course, list, name) {
  const parts = [], criteria = [], scale = [];
  list.forEach(t => {
    const ps = partsOf(t) || [{ name: t.name, kind: ((t.name.match(/\(([^()]*)\)\s*$/) || [])[1] || ''), crit: t.criteria, scale: t.scale || [], max: t.maxScore }];
    ps.forEach(p => {
      const no = parts.length + 1; parts.push({ name: p.name, kind: p.kind });
      p.crit.forEach(c => criteria.push(Object.assign({}, c, { part: no })));
      p.scale.forEach(x => scale.push(Object.assign({}, x, { part: no })));
    });
  });
  const base = list[0];
  const m = newTask(Object.assign({}, JSON.parse(JSON.stringify(base)), {
    name, maxScore: sum(list.map(t => Number(t.maxScore) || 0)), criteria, scale, parts, keys: {},
    specials: base.specials || [], splitFrom: list.every(t => t.splitFrom && t.splitFrom === base.splitFrom) ? base.splitFrom : '',
    assignment: [...new Set(list.map(t => t.assignment).filter(Boolean))].join('\n'),
  }));
  const at = Math.min(...list.map(t => course.tasks.indexOf(t)));
  course.tasks = course.tasks.filter(t => !list.includes(t)); course.tasks.splice(at, 0, m);
  return m;
}
function mergeName(list) {
  const inner = list.map(t => (t.name.match(/\(([^()]*)\)\s*$/) || [])[1]);
  const bases = list.map(t => t.name.replace(/\([^()]*\)\s*$/, '').trim());
  if (inner.every(Boolean) && bases.every(b => b === bases[0])) return `${bases[0]}(${joinLabels(inner)})`;
  return list.map(t => t.name).join(' + ');
}
function mergeAsk(course, firstId) {
  const ts = course.tasks;
  modal(`<h2>수행평가 합치기</h2>
    <p class="small muted" style="margin:0 0 10px"><b>한 시험지(답안지)</b>에 함께 있는 수행평가를 하나로 합쳐 같이 채점해요. 채점 기준과 '○개 충족 → 점수' 표는 요소별로 그대로 두고 점수를 더해요.</p>
    <div class="mg">${ts.map(t => `<label class="opt ${canMerge(t) ? '' : 'dis'}"><input type="checkbox" data-mg="${t.id}" ${t.id === firstId ? 'checked' : ''} ${canMerge(t) ? '' : 'disabled'}>
      <span><b>${esc(t.name)}</b><small class="faint"> · ${t.maxScore}점 · 기준 ${t.criteria.length}개${canMerge(t) ? '' : ' · 반이 있어 합칠 수 없어요'}</small></span></label>`).join('')}</div>
    <label class="f" style="margin-top:10px">합친 이름</label><input class="in" id="mgname">
    <p class="small faint" id="mginfo" style="margin:6px 0 0"></p>
    <div class="foot"><button class="btn" data-act="close">취소</button><button class="btn primary" id="mggo" disabled>${ic('check')}합치기</button></div>`);
  let touched = false;
  const sel = () => $$('#mbox [data-mg]:checked').map(cb => ts.find(t => t.id === cb.dataset.mg));
  const upd = () => {
    const l = sel(), modes = new Set(l.map(t => t.mode));
    if (!touched) $('#mgname').value = l.length > 1 ? mergeName(l) : '';
    $('#mginfo').textContent = l.length < 2 ? '두 개 이상 고르세요.' : modes.size > 1 ? '채점 방식(개수 세기/배점 더하기)이 다른 것은 합칠 수 없어요.' : `${l.length}개 → 만점 ${sum(l.map(t => Number(t.maxScore) || 0))}점 · 기준 ${sum(l.map(t => t.criteria.length))}개`;
    $('#mggo').disabled = l.length < 2 || modes.size > 1;
  };
  $('#mgname').oninput = () => { touched = true; };
  $('#mbox').onchange = e => { if (e.target.matches('[data-mg]')) upd(); };
  upd();
  $('#mggo').onclick = () => {
    const l = sel(); snap(`수행평가 ${l.length}개 합치기`); const m = mergeTasks(course, l, $('#mgname').value.trim() || mergeName(l)); save(true);
    closeModal(true); rerender(); toast(`'${m.name}'(으)로 합쳤어요. 다시 나누려면 ⋯ → 평가 요소별로 나누기.`, 4000);
  };
}
function splitAsk(course, list, done) {
  modal(`<h2>평가 요소가 나뉜 수행평가가 있어요</h2>
    <p class="small muted" style="margin:0 0 10px">시험지(답안지)마다 수행평가 하나로 나누면 정답표·채점이 정확해요. 요소마다 <b>어느 시험지에 있는지</b> 고르세요. <b>같은 번호</b>를 고른 요소는 하나로 함께 채점해요.</p>
    ${list.map(t => { const ps = partsOf(t); const opts = no => ps.map((_, k) => `<option value="${k + 1}" ${k + 1 === no ? 'selected' : ''}>시험지 ${k + 1}</option>`).join('');
      return `<div class="opt sp" data-sp="${t.id}"><label class="sph"><input type="checkbox" data-split="${t.id}" checked><b>${esc(t.name)}</b> · ${t.maxScore}점</label>
      ${ps.map(p => `<div class="spr"><select class="in sm" data-spg="${p.no}">${opts(p.no)}</select><span>${esc(partLabel(ps, p))}<small class="faint"> · ${esc(p.name.length > 26 ? p.name.slice(0, 26) + '…' : p.name)} · 기준 ${p.crit.length}개 · ${p.max}점</small></span></div>`).join('')}
      <div class="spv small muted"></div></div>`; }).join('')}
    <div class="foot"><button class="btn" id="spno">하나로 두기</button><button class="btn primary" id="spgo">${ic('check')}고른 것 나누기</button></div>`);
  $('#modal').dataset.lock = '1';
  const end = () => { delete $('#modal').dataset.lock; closeModal(true); save(true); done && done(); };
  $('#spno').onclick = end;
  const groupsOf = box => { const m = {}; box.querySelectorAll('[data-spg]').forEach(sel => { (m[sel.value] = m[sel.value] || []).push(Number(sel.dataset.spg)); }); return Object.keys(m).sort((a, b) => a - b).map(k => m[k]); };
  const preview = () => $$('#mbox [data-sp]').forEach(box => {
    const t = course.tasks.find(x => x.id === box.dataset.sp), ps = partsOf(t), gs = groupsOf(box);
    box.querySelector('.spv').innerHTML = gs.length < 2 ? '→ 모두 같은 시험지라 하나로 둬요' : '→ ' + gs.map(g => `<b>${esc(joinLabels(ps.filter(p => g.includes(p.no)).map(p => partLabel(ps, p))))}</b>(${sum(ps.filter(p => g.includes(p.no)).map(p => p.max))}점)`).join(' + ');
  });
  $('#mbox').onchange = e => { if (e.target.matches('[data-spg]')) preview(); };
  preview();
  $('#spgo').onclick = () => {
    if ($$('#mbox [data-split]:checked').length) snap('평가 요소별로 나누기');
    let n = 0; $$('#mbox [data-split]:checked').forEach(cb => { const t = course.tasks.find(x => x.id === cb.dataset.split); if (t) n += splitTask(course, t, groupsOf(cb.closest('[data-sp]'))); });
    if (n) toast(`평가 요소별로 ${n}개 수행평가를 만들었어요.`, 3000);
    end();
  };
}
function copyTask(course, t) {
  const c = newTask(Object.assign({}, JSON.parse(JSON.stringify(t)), { name: t.name + ' 복사본', keys: {} }));
  course.tasks.splice(course.tasks.indexOf(t) + 1, 0, c); save(true);
  return c;
}

/* ================= 과목 화면 ================= */
function vCourse(cid) {
  const c = findCourse(cid); if (!c) return '<div class="card empty">과목을 찾을 수 없습니다. <a href="#/">처음으로</a></div>';
  crumb([[c.name]]);
  const seen = new Set(); // 띄어쓰기만 다른 반 이름은 같은 반으로
  const names = c.tasks.flatMap(t => t.classes.map(k => k.name)).filter(n => { const k = String(n).replace(/\s/g, ''); return !seen.has(k) && seen.add(k); });
  const meta = courseMeta(c);
  return `
  <div class="phead"><div class="pt"><h1>${esc(c.name)}</h1><div class="sub">${esc(meta)}
      <span class="cbyte" title="이 과목 세특의 바이트 범위(나이스 기준). 비우면 설정값을 써요">· 세특 길이 <input class="in" type="number" data-cbyte="min" data-id="${c.id}" value="${c.byteMin || ''}" placeholder="${App.settings().byteMin}">~<input class="in" type="number" data-cbyte="max" data-id="${c.id}" value="${c.byteMax || ''}" placeholder="${App.settings().byteMax}">B</span></div></div>
    <details class="menu"><summary class="btn" title="더 보기">${ic('more')}</summary><div class="mlist">
      ${c.tasks.filter(canMerge).length > 1 || c.tasks.some(t => partsOf(t) && !t.classes.length) ? '<div class="mcap">수행평가</div>' : ''}
      ${c.tasks.filter(canMerge).length > 1 ? `<button data-act="mergeask" data-id="${c.id}">${ic('copy')}수행평가 합치기…</button>` : ''}
      ${c.tasks.some(t => partsOf(t) && !t.classes.length) ? `<button data-act="splitask" data-id="${c.id}">${ic('more')}평가 요소별로 나누기…</button>` : ''}
      <div class="mcap">과목</div>
      <button data-act="renamecourse" data-id="${c.id}">${ic('pen')}과목 이름 바꾸기</button>
      ${c.planText ? `<button data-act="showplan" data-id="${c.id}">${ic('task')}평가계획서 글 보기</button>` : ''}
      <button class="danger" data-act="delcourse" data-id="${c.id}">${ic('trash')}과목 지우기</button></div></details></div>
  <div class="tks">${c.tasks.map(t => taskCard(t)).join('')}<button class="tk tk-add" data-act="addtask" data-id="${c.id}">${ic('plus')}<b>수행평가 추가</b><span>빈 채점 기준으로 새로 만들기</span></button></div>
  ${names.length ? `<div class="sec-h" style="margin-top:22px">${ICON.grad}반별 종합 <span class="faint small" style="font-weight:400">모든 수행평가 점수 합계 + 이어 붙인 세특</span></div>
    <div class="totrow">${names.map(n => { const d = classTotal(c, n), l = totalLeft(d); return `<div class="totc"><a href="#/s/${c.id}/${encodeURIComponent(n)}" title="${esc(l.join('\n') || '모든 수행평가가 끝났어요')}"><b>${esc(n)}</b>${totalBadge(d)}<small class="faint">수행평가 ${d.pairs.length}/${c.tasks.length}개</small></a><button class="btn sm ${d.state === 'ok' ? 'primary' : ''}" data-act="xlsxall" data-id="${c.id}" data-n="${esc(n)}" title="종합 엑셀로 내보내기">${ICON.down}엑셀</button></div>`; }).join('')}</div>` : ''}`;
}

/* ================= 채점 기준(수행평가) 화면 ================= */
function vTask(tid) {
  const { course, task: t } = findTask(tid); if (!t) return '<div class="card empty">수행평가를 찾을 수 없습니다.</div>';
  crumb([[course.name, '#/c/' + course.id], [t.name + ' 채점 기준']]);
  const crit = t.criteria.map((c, i) => `
    <div class="crit">
      <div class="no">${i + 1}${partsOf(t) ? `<small class="pno" title="${esc((t.parts[(c.part || 1) - 1] || {}).name || '')}">요소${c.part || 1}</small>` : ''}</div>
      <div><textarea class="in" rows="2" data-f="crit.text" data-i="${i}">${esc(c.text)}</textarea>
      </div>
      <div>${t.mode === 'points' ? `<input class="in" type="number" step="0.5" value="${c.points || 0}" data-f="crit.points" data-i="${i}" title="배점">` : ''}</div>
      <button class="btn sm ghost danger" data-act="delcrit" data-i="${i}" title="지우기">✕</button>
    </div>`).join('');
  const scale = (t.scale || []).map((s, i) => `<span class="it">${partsOf(t) ? `<small class="pno">요소${s.part || 1}</small>` : ''}<input class="in" type="number" value="${s.count}" data-f="scale.count" data-i="${i}">개 →<input class="in" type="number" step="0.5" value="${s.score}" data-f="scale.score" data-i="${i}">점<button class="btn sm ghost" data-act="delscale" data-i="${i}">✕</button></span>`).join('');
  const specials = (t.specials || []).map((s, i) => `<span class="it"><input class="in" style="width:200px" value="${esc(s.label)}" data-f="spec.label" data-i="${i}"><input class="in" type="number" step="0.5" value="${s.score}" data-f="spec.score" data-i="${i}">점<button class="btn sm ghost" data-act="delspec" data-i="${i}">✕</button></span>`).join('');
  after = () => bindTaskInputs(t);
  return `
  <div class="row between" style="margin-bottom:14px"><div class="title">${esc(t.name)} · 채점 기준</div>
    <div class="row">${partsOf(t) && !t.classes.length ? `<button class="btn sm" data-act="splittask" data-id="${t.id}">${ic('more')}평가 요소별로 나누기</button>` : ''}
      <button class="btn sm" data-act="copytask" data-id="${t.id}" title="이 채점 기준을 복사해 수행평가를 하나 더 만들어요">${ic('copy')}복사해서 하나 더</button>
      <button class="btn danger sm" data-act="deltask" data-id="${t.id}">수행평가 지우기</button><a class="btn primary" href="#/c/${course.id}">완료</a></div></div>
  <div class="card">
    <div class="sec-h">${ICON.doc}기본 정보</div>
    <div class="tinfo">
      <div><label class="f">이름</label><input class="in" data-f="name" value="${esc(t.name)}"></div>
      <div><label class="f">만점</label><input class="in" type="number" data-f="maxScore" value="${t.maxScore}"></div>
      <div><label class="f">평가 방법</label><input class="in" data-f="method" value="${esc(t.method || '')}" placeholder="예: 논술"></div>
      <div><label class="f">시기</label><input class="in" data-f="period" value="${esc(t.period || '')}" placeholder="예: 10월 3주"></div>
    </div>
    <label class="f">수행 과제</label><textarea class="in" rows="2" data-f="assignment">${esc(t.assignment || '')}</textarea>
    ${t.standards.length ? `<label class="f">성취기준</label><div class="small">${t.standards.map(s => `<div><b>${esc(s.code)}</b> ${esc(s.text)}</div>`).join('')}</div>` : ''}
    ${t.levels.length ? `<details style="margin-top:10px"><summary class="small muted" style="cursor:pointer">성취수준 A~E 보기</summary><div class="small" style="margin-top:6px">${t.levels.map(l => `<div style="margin-bottom:4px"><b>${esc(l.grade)}</b> ${esc(l.text)}</div>`).join('')}</div></details>` : ''}
  </div>
  <div class="card">
    <div class="sec-h">${ICON.check}채점 기준 항목<span class="sp"></span>
      <select class="in" style="width:auto" data-f="mode"><option value="count" ${t.mode !== 'points' ? 'selected' : ''}>충족한 항목 수로 점수</option><option value="points" ${t.mode === 'points' ? 'selected' : ''}>항목별 배점 합산</option></select></div>
    ${crit || '<p class="muted">항목이 없습니다.</p>'}
    <div class="row" style="margin-top:10px"><button class="btn sm" data-act="addcrit">+ 항목 추가</button>
      </div>
    <label class="f" style="margin-top:16px">정답표 <span class="faint">— 시험지 형마다 문항별 정답과 기준 ↔ 문항. 첫 AI 채점 때 만들어져요</span></label>
    <div class="row">${Object.entries(t.keys || {}).map(([f, k]) => { const c = t.classes.find(x => keyOf(t, x) === k); return c ? `<button class="btn sm" data-act="keyview" data-id="${c.id}">${f ? esc(f) + '형' : '정답표'} · ${t.classes.filter(x => keyOf(t, x) === k).map(x => esc(x.name)).join(', ')}${k.checked ? '' : ' <span class="pill ai">확인 필요</span>'}</button>` : ''; }).join('') || '<span class="small muted">아직 없어요.</span>'}</div>
    <label class="f" style="margin-top:16px">AI 채점 기준</label>
    <div class="row">${strictSeg(t)}<span class="small muted">${STRICT_NOTE[t.strict || '보통']}</span></div>
    ${t.mode !== 'points' ? `<label class="f" style="margin-top:16px">점수 환산(충족 항목 수 → 점수)</label><div class="scale">${scale}<button class="btn sm" data-act="addscale">+</button></div>` : ''}
    <label class="f" style="margin-top:14px">특수 상황 점수(백지·미참여·결석 등)</label><div class="scale">${specials}<button class="btn sm" data-act="addspec">+</button></div>
  </div>
  <div class="card">
    <div class="sec-h">${ICON.pen}채점 방향·정답 메모 <span class="faint small">(선택)</span></div>
    <div class="sub">AI 는 이 메모를 가장 먼저 따라요. 선생님이 무엇을 보고 점수를 주는지 적어 두면 AI 판단이 선생님과 가까워져요.</div>
    <label class="f">선생님 메모</label><textarea class="in" rows="3" data-f="question" placeholder="예) 물어본 것에 성실히 답하고 칸을 채웠으면 충족(내용의 깊이는 보지 않음). / 1번 정답: 펩신의 최적 pH 는 2.">${esc(t.question || '')}</textarea>

  </div>`;
}
function bindTaskInputs(t) {
  $$('[data-f]', view).forEach(el => {
    el.addEventListener('change', () => {
      const f = el.dataset.f, i = Number(el.dataset.i), v = el.value;
      const num = x => (x === '' ? 0 : Number(x));
      if (f === 'crit.text') t.criteria[i].text = v;
      else if (f === 'crit.guide') t.criteria[i].guide = v;
      else if (f === 'crit.qnos') { t.criteria[i].qnos = v.replace(/번/g, '').trim(); t.criteria[i].qnosByTeacher = true; t.mapAt = t.mapAt || Date.now(); }
      else if (f === 'crit.points') t.criteria[i].points = num(v);
      else if (f === 'scale.count') t.scale[i].count = num(v);
      else if (f === 'scale.score') t.scale[i].score = num(v);
      else if (f === 'spec.label') t.specials[i].label = v;
      else if (f === 'spec.score') t.specials[i].score = num(v);
      else if (f === 'maxScore') t.maxScore = num(v);
      else if (f === 'mode') { t.mode = v; save(); rerender(); return; }
      else t[f] = v;
      save();
    });
  });
}

/* ================= 반 추가 / 쪽 나누기 ================= */
function addClassModal(tid) {
  const { task } = findTask(tid);
  const prev = task.classes[task.classes.length - 1];
  modal(`<h2>반 추가 — ${esc(task.name)}</h2>
    <div class="grid2" style="grid-template-columns:2fr 1fr 1fr">
      <div><label class="f">반 이름</label><input class="in" id="cname" placeholder="예) 2학년 4반" value=""></div>
      <div><label class="f">학생 수</label><input class="in" id="csize" type="number" value="${prev ? prev.size : 30}"></div>
      <div><label class="f">학생당 쪽 수</label><input class="in" id="cper" type="number" value="${prev ? prev.perStudent : 2}"></div>
    </div>
    <label class="f">시험지 형 <span class="faint">(예: A, C — 비우면 AI 가 답안지 머리글에서 찾아요)</span></label><input class="in" id="cform" style="width:120px" placeholder="자동">
    <label class="f">답안 스캔 PDF</label>
    <div class="drop" id="cdrop">파일을 끌어 놓거나 눌러서 고르세요<div id="cfiles" class="small" style="margin-top:6px"></div></div>
    <input type="file" id="cfile" multiple accept=".pdf,image/*" class="hide">
    <p class="small muted">번호 순서대로 스캔한 PDF 를 학생당 쪽 수로 나눠요. 다음 화면에서 고칠 수 있어요.</p>
    <div id="cprog" class="hide"><p id="cmsg" class="small"></p><div class="prog"><i></i></div></div>
    <div class="foot"><button class="btn" data-act="close">취소</button><button class="btn primary" id="cgo">올리기</button></div>`);
  let files = [];
  const pick = fs => { files = [...fs]; $('#cfiles').textContent = files.map(f => f.name).join(', '); };
  dropzone($('#cdrop'), $('#cfile'), pick);
  $('#cgo').onclick = async () => {
    const name = $('#cname').value.trim() || `반 ${task.classes.length + 1}`;
    const size = Math.max(1, Number($('#csize').value) || 30), per = Math.max(1, Number($('#cper').value) || 1);
    if (!files.length) { toast('답안 파일을 골라 주세요.'); return; }
    const cf = normForm($('#cform').value);
    const cls = { id: uid(), name, size, perStudent: per, pages: [], starts: [], subs: [], masks: [], students: {}, createdAt: Date.now(), form: cf, formChecked: false };
    $('#cgo').disabled = true; $('#cprog').classList.remove('hide'); $('#modal').dataset.lock = '1';
    try {
      await addPages(cls, files, (msg, f) => { $('#cmsg').textContent = msg; $('#cprog .prog i').style.width = (f * 100) + '%'; });
      splitEvery(cls, per);
      task.classes.push(cls); save(true);
      delete $('#modal').dataset.lock; closeModal();
      location.hash = `#/k/${cls.id}/pages`;
      if (needOrient(cls)) setTimeout(() => orientJob(cls), 300);
    } catch (e) {
      delete $('#modal').dataset.lock; $('#cgo').disabled = false; toast('읽지 못했습니다: ' + e.message, 4000);
    }
  };
}
async function addPages(cls, files, onMsg, reuseIds) {
  BUSY++;
  try { return await addPagesInner(cls, files, onMsg, reuseIds); } finally { BUSY--; }
}
async function addPagesInner(cls, files, onMsg, reuseIds) {
  let k = 0;
  for (const f of files) {
    await Parse.filePages(f, async pg => {
      const id = reuseIds ? reuseIds[k] : cls.id + ':' + uid();
      if (!id) { k++; return; }
      await DB.put('img', id, pg.blob); await DB.put('img', id + ':t', pg.thumb);
      if (typeof Sync !== 'undefined') Sync.queueImg(id);
      urlCache.delete(id); urlCache.delete(id + ':t');
      if (!reuseIds) cls.pages.push({ id, w: pg.w, h: pg.h, skip: false });
      k++;
    }, (i, n) => onMsg(`${f.name} — ${i}/${n}쪽 그리는 중`, i / n));
  }
  return k;
}
function dropzone(zone, input, cb) {
  zone.onclick = e => { if (e.target.closest('button,a,input')) return; input.click(); };
  input.onchange = () => input.files.length && cb(input.files);
  zone.ondragover = e => { e.preventDefault(); zone.classList.add('over'); };
  zone.ondragleave = () => zone.classList.remove('over');
  zone.ondrop = e => { e.preventDefault(); zone.classList.remove('over'); if (e.dataTransfer.files.length) cb(e.dataTransfer.files); };
}

function vPages(kid) {
  const { course, task, cls } = findClass(kid); if (!cls) return '<div class="card empty">반을 찾을 수 없습니다.</div>';
  crumb([[course.name, '#/c/' + course.id], [task.name], [cls.name, '#/k/' + cls.id], ['답안 나누기']]);
  const startNo = {}; cls.subs.forEach(s => startNo[s.pages[0]] = s);
  const nos = Array.from({ length: cls.size }, (_, i) => i + 1);
  const gone = nos.filter(n => isGone(cls, n));
  const absent = nos.filter(n => (cls.students[n] || {}).status === '미응시' && !gone.includes(n));
  const missing = nos.filter(n => !subOf(cls, n) && !absent.includes(n) && !gone.includes(n));
  const over = cls.subs.filter(s => s.no > cls.size);
  const firstLive = cls.pages.findIndex(p => !p.skip);
  const sel = G.psel = (G.psel && G.psel.kid === cls.id) ? G.psel : Object.assign(new Set(), { kid: cls.id });
  [...sel].forEach(id => { if (!cls.pages.some(p => p.id === id)) sel.delete(id); });
  // 쪽마다 몇 번 학생의 몇째 쪽인지
  const whose = {}; cls.subs.forEach(x => x.pages.forEach((pi, k) => { whose[pi] = { no: x.no, k: k + 1, n: x.pages.length }; }));
  // 여러 쪽인 학생의 마지막 쪽 → 바로 뒤 학생(번호·첫 쪽)
  const toNext = {}; cls.subs.forEach((x, k) => { const nx = cls.subs[k + 1]; if (x.pages.length > 1 && nx) toNext[x.pages[x.pages.length - 1]] = { no: nx.no, j: nx.pages[0] }; });
  const prevNo = {}; cls.subs.forEach((x, k) => { if (k) prevNo[x.pages[0]] = cls.subs[k - 1].no; });
  const thumbs = cls.pages.map((p, i) => {
    const s = startNo[i], w = whose[i], on = sel.has(p.id);
    const startBtn = p.skip || i === firstLive ? '' : `<button data-act="togstart" data-i="${i}" title="${s ? `앞 학생(${prevNo[i]}번)에 이어붙이기` : '이 쪽부터 새 학생'}">${s ? '이어붙이기' : '새 학생'}</button>`;
    const nx = !p.skip && toNext[i];
    const nextBtn = nx ? `<button class="tonext" data-act="tonext" data-i="${i}" data-j="${nx.j}" data-no="${nx.no}" title="이 쪽을 뒤 학생(${nx.no}번)의 첫 쪽으로 옮기기">→${nx.no}번</button>` : '';
    return `<div class="th ${s ? 'start' : ''} ${p.skip ? 'skip' : ''} ${on ? 'sel' : ''}" draggable="true" data-pi="${i}" data-pid="${p.id}">
      <img data-thumb="${p.id}:t" alt="" data-act="bigpage" data-i="${i}" draggable="false">
      <button class="pchk" data-pchk="${i}" title="고르기 (Ctrl·Shift 를 누르고 쪽을 눌러도 돼요)">${on ? ic('check') : ''}</button>
      ${s ? `<span class="badge">${s.no}번</span><span class="pcnt" title="이 학생의 쪽 수 — 바꾸면 뒤 학생들은 학생당 ${cls.perStudent}쪽으로 다시 나눠요(번호는 이어서)"><button data-act="pcount" data-i="${i}" data-d="-1">−</button><b>${s.pages.length}쪽</b><button data-act="pcount" data-i="${i}" data-d="1">+</button></span>` : w ? `<span class="badge sub">${w.no}번 ${w.k}/${w.n}</span>` : ''}
      <div class="tools"><button class="rot" data-act="prot" data-i="${i}" title="이 쪽을 시계 방향으로 90° 돌리기">↻</button><span class="sp"></span><button data-act="togskip" data-i="${i}" title="${p.skip ? '다시 채점에 넣기' : '이 쪽을 채점에서 빼기(빈 쪽·표지 등, 그림은 남음)'}">${p.skip ? '되살리기' : '제외'}</button></div>
      <div class="cap"><span>${i + 1}쪽</span>${s ? `<span>번호 <input class="ptinput" style="width:46px" type="number" value="${s.no}" data-act="setno" data-i="${i}"></span>` : ''}</div>
    </div>`;
  }).join('');
  const selIdx = cls.pages.map((p, i) => sel.has(p.id) ? i : -1).filter(i => i >= 0);
  const selBar = `<div class="psel ${selIdx.length ? '' : 'hide'}" id="psel"><b>${selIdx.length}쪽 고름</b><span class="faint">${selIdx.map(i => i + 1).join(', ')}쪽</span>
      <span class="sp"></span><label>학생 <input class="in num" id="pstu" type="number" min="1" placeholder="번"></label><button class="btn sm primary" data-act="ptostu" title="고른 쪽을 그 학생의 마지막 쪽 뒤에 붙여요">번에 붙이기</button>
      <label>쪽 번호 <input class="in num" id="pmto" type="number" min="1" max="${cls.pages.length}" placeholder="몇"></label>
      <button class="btn sm" data-act="pmove" data-w="before">그 쪽 앞으로</button><button class="btn sm" data-act="pmove" data-w="after">그 쪽 뒤로</button>
      <button class="btn sm" data-act="protsel" data-d="270" title="왼쪽으로 90°">↺</button><button class="btn sm" data-act="protsel" data-d="90" title="오른쪽으로 90°">↻ 돌리기</button><button class="btn sm" data-act="protsel" data-d="180">180°</button>
      <button class="btn sm" data-act="pskip" title="채점에서만 빼기(그림은 남음)">채점 제외</button><button class="btn sm danger" data-act="pdel" title="고른 쪽 그림을 지워요(Ctrl+Z 되돌리기)">${ic('trash')}지우기</button><button class="btn sm ghost" data-act="pall" title="Ctrl+A">모두 고르기</button><button class="btn sm ghost" data-act="pclear" title="Esc · 빈 곳 누르기">고르기 풀기</button></div>`;
  after = () => {
    loadThumbs();
    $$('[data-act="setno"]').forEach(el => el.addEventListener('change', () => {
      snap(`번호 ${el.value} 정하기`); const s = startNo[Number(el.dataset.i)]; const nv = Number(el.value);
      const other = cls.subs.find(x => x !== s && x.no === nv); if (other) { other.no = s.no; other.fixed = true; } // 겹치면 서로 바꾸기
      s.no = nv; s.fixed = true; rebuildSubs(cls); save(); rerender();
    }));
    pageDrag(cls);
  };
  const imgMissing = cls.pages.length && !cls._imgChecked;
  if (imgMissing) { cls._imgChecked = true; getImg(cls.pages[0].id + ':t').then(b => { if (!b) { cls._noimg = true; rerender(); } }); }
  return `
  <div class="row between" style="margin-bottom:14px"><div><div class="title">${esc(cls.name)} · 답안 나누기</div>
    <div class="sub">${esc(task.name)} · 전체 ${cls.pages.length}쪽 → 답안 ${cls.subs.length}개 / 학생 ${cls.size}명</div></div>
    <a class="btn primary" href="#/k/${cls.id}">채점하러 가기 →</a></div>
  ${cls._noimg ? `<div class="card note">이 브라우저에 답안 그림이 없어요. 같은 PDF 를 다시 연결하세요. <button class="btn sm" data-act="relink" data-id="${cls.id}">PDF 다시 연결</button></div>` : ''}
  <div class="card">
    <div class="row" style="gap:16px;align-items:end">
      <div><label class="f">학생 수</label><input class="in num" type="number" id="psize" value="${cls.size}"></div>
      <div><label class="f">학생당 쪽 수</label><input class="in num" type="number" id="pper" value="${cls.perStudent}"></div>
      <button class="btn" data-act="resplit" data-id="${cls.id}">이대로 다시 나누기</button>
      <button class="btn soft" data-act="masks" data-id="${cls.id}">${ICON.img}이름 칸 가리기 ${cls.masks.length ? `(${cls.masks.length}곳)` : '(아직 없음)'}</button>
      <button class="btn soft" data-act="anonpdf" data-id="${cls.id}" title="이름 칸을 검게 가리고 번호(No.01)만 남긴 답안을 PDF 로 받아요">${ICON.down || ''}익명화 PDF 받기</button>
      <span class="sp"></span>
      <details class="menu"><summary class="btn" title="파일·지우기">${ic('more')}</summary><div class="mlist">
        <div class="mcap">파일</div>
        <button data-act="morefiles" data-id="${cls.id}">${ICON.up}파일 더 올리기</button>
        <button data-act="replacefiles" data-id="${cls.id}">${ICON.up}파일 바꾸기(지금 그림 빼고 새로)</button>
        <div class="mcap">지우기</div>
        <button data-act="pdelall" data-id="${cls.id}">${ic('trash')}그림 모두 지우기(채점 기록은 남음)</button>
        <button class="danger" data-act="delclass" data-id="${cls.id}">${ic('trash')}반 지우기</button></div></details>
    </div>
    <div class="row orow"><span class="small muted">쪽 방향</span>
      <button class="btn sm" data-act="autoorient" data-id="${cls.id}" title="AI 가 자리마다 2~3쪽을 보고 방향을 맞춰요(작게 줄여 보내 이름은 읽히지 않아요)">${ic('bot')}자동으로 맞추기</button>
      <span class="small faint">전체</span><button class="btn sm" data-act="protall" data-d="270">↺ 왼쪽</button><button class="btn sm" data-act="protall" data-d="90">↻ 오른쪽</button><button class="btn sm" data-act="protall" data-d="180">180°</button>
      <span class="small faint">한 쪽만은 쪽의 ↻, 여러 쪽은 골라서 돌려요</span>
    </div>
    <label class="f" style="margin-top:14px">미응시 번호 <span class="faint">— 그 학생은 있지만 이 수행평가를 안 봤어요. 누르면 답안 번호에서 건너뛰고 미응시 규칙대로 점수가 나가요</span></label>
    <div class="row" style="gap:6px">${nos.map(n => gone.includes(n) ? `<button class="chip gray gone" disabled title="없는 번호">${n}</button>` : `<button class="chip ${absent.includes(n) ? 'gray on' : 'gray'}" data-act="togabsent" data-no="${n}">${n}</button>`).join('')}</div>
    <label class="f" style="margin-top:14px">없는 번호 <span class="faint">— 전출·결번. 이 과목 ${esc(cls.name)}의 모든 수행평가에서 빠지고 점수·엑셀·나이스 파일에도 나오지 않아요</span></label>
    <div class="row" style="gap:6px">${nos.map(n => `<button class="chip ${gone.includes(n) ? 'dark on' : 'gray'}" data-act="toggone" data-no="${n}">${n}</button>`).join('')}</div>
    ${missing.length ? `<p class="note" style="margin-top:12px">답안 없는 번호: ${missing.join(', ')} (미제출로 처리)</p>` : ''}
    ${over.length ? `<p class="note" style="margin-top:12px">답안이 학생 수보다 많아요(${over.map(s => s.no + '번').join(', ')}). 쪽 수나 빼야 할 쪽을 확인하세요.</p>` : ''}
    ${!cls.masks.length ? `<p class="note blue" style="margin-top:12px">AI 로 보내기 전에 <b>이름 칸 가리기</b>를 해 주세요.</p>` : ''}
  </div>
  <p class="small muted" style="margin:0 0 8px">쪽 수가 다른 학생은 그 학생 첫 쪽 오른쪽 위 <b>− +</b> 로 쪽 수를 바꾸세요. 뒤 학생들은 학생당 쪽 수로 저절로 다시 나뉘고 번호는 이어져요. 빈 쪽·표지는 <b>제외</b>. 쪽을 <b>끌어서</b> 옮길 수도 있어요(네모로 여러 쪽 고르기 · Ctrl+A 모두 · Delete 지우기 · Esc 풀기).</p>
  ${selBar}
  <div class="thumbs" id="thumbs">${thumbs}</div>`;
}
// 답안 나누기 화면: 빈 곳을 누르면 고르기 풀기, Esc 풀기, Ctrl+A 모두, Delete 지우기, Ctrl+클릭/Shift+클릭
document.addEventListener('click', e => {
  if (!/^#\/k\/[^/]+\/pages/.test(location.hash) || !G.psel || !G.psel.size) return;
  if (e.target.closest('.th,.psel,button,a,input,select,textarea,label,details,#modal,#utoast,#top,.side')) return;
  G.psel.clear(); G.plast = null; rerender();
});
document.addEventListener('keydown', e => {
  if (!/^#\/k\/[^/]+\/pages/.test(location.hash) || !$('#modal').classList.contains('hide')) return;
  if (e.target.closest && e.target.closest('input,textarea,select')) return;
  if (e.key === 'Escape' && G.psel && G.psel.size) { e.preventDefault(); ACT.pclear(); }
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { e.preventDefault(); ACT.pall(); }
  else if (e.key === 'Delete' && G.psel && G.psel.size) { e.preventDefault(); ACT.pdel(); }
});
document.addEventListener('keydown', e => {
  const m = location.hash.match(/^#\/k\/([^/]+)$/); if (!m || !$('#modal').classList.contains('hide')) return;
  if (e.target.closest && e.target.closest('input,textarea,select')) return;
  const { cls } = findClass(m[1]); if (!cls) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { e.preventDefault(); if (!G.sel || G.sel.kid !== cls.id) G.sel = { kid: cls.id, set: new Set(), last: null }; selVisible(cls).forEach(n => G.sel.set.add(n)); selPaint(cls); }
  else if (e.key === 'Escape' && G.sel && G.sel.set.size) { e.preventDefault(); G.sel = null; selPaint(cls); }
});
// 쪽 고르기(Ctrl·Shift·네모) · 끌어 옮기기
function pageDrag(cls) {
  const box = $('#thumbs'); if (!box) return;
  const sel = G.psel;
  const idxOf = el => Number(el.dataset.pi);
  const toggle = (i, range) => {
    const id = cls.pages[i].id;
    if (range && G.plast != null) { const [a, b] = [Math.min(G.plast, i), Math.max(G.plast, i)]; const off = sel.has(id); for (let k = a; k <= b; k++) { if (off) sel.delete(cls.pages[k].id); else sel.add(cls.pages[k].id); } }
    else if (sel.has(id)) sel.delete(id); else sel.add(id);
    G.plast = i; rerender();
  };
  box.addEventListener('click', e => {
    const chk = e.target.closest('[data-pchk]');
    if (chk) { e.preventDefault(); e.stopPropagation(); toggle(Number(chk.dataset.pchk), e.shiftKey); return; }
    const th = e.target.closest('.th');
    if (th && (e.ctrlKey || e.metaKey || e.shiftKey) && !e.target.closest('button,input')) { e.preventDefault(); e.stopPropagation(); toggle(idxOf(th), e.shiftKey); }
  }, true);
  let drag = null, mark = null; var dragGroup = null, dragFrom = null;
  const clearMark = () => { if (mark) { mark.classList.remove('dropL', 'dropR'); delete mark.dataset.drop; } mark = null; };
  box.addEventListener('dragstart', e => {
    const th = e.target.closest('.th'); if (!th || e.target.closest('input')) return;
    const i = idxOf(th);
    // 고른 쪽이 아니면 그 학생의 쪽을 모두 함께(한 쪽만 옮기려면 네모로 골라서 끌기)
    const grp = !sel.has(cls.pages[i].id) && !e.altKey ? cls.subs.find(x => x.pages.includes(i)) : null;
    dragFrom = i;
    if (grp && grp.pages.length > 1) { sel.clear(); grp.pages.forEach(k => sel.add(cls.pages[k].id)); dragGroup = grp; }
    else { dragGroup = null; if (!sel.has(cls.pages[i].id)) { sel.clear(); sel.add(cls.pages[i].id); } }
    drag = cls.pages.map((p, k) => sel.has(p.id) ? k : -1).filter(k => k >= 0);
    e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', 'pages'); } catch (x) {}
    drag.forEach(k => { const el = box.querySelector(`[data-pi="${k}"]`); if (el) el.classList.add('dragging'); });
    if (drag.length > 1) { const g = document.createElement('div'); g.className = 'dragghost'; g.textContent = dragGroup ? `${dragGroup.no}번 학생 ${drag.length}쪽` : `${drag.length}쪽 옮기기`; document.body.appendChild(g); e.dataTransfer.setDragImage(g, 20, 14); setTimeout(() => g.remove(), 0); }
  });
  box.addEventListener('dragover', e => {
    if (!drag) return; const th = e.target.closest('.th'); if (!th) return;
    e.preventDefault(); e.dataTransfer.dropEffect = 'move';
    const r = th.getBoundingClientRect(), right = e.clientX > r.left + r.width / 2;
    if (mark !== th) clearMark(); mark = th;
    th.classList.toggle('dropR', right); th.classList.toggle('dropL', !right); th.dataset.drop = dragGroup ? groupHint(cls, idxOf(th), right, dragGroup, dragFrom) : dropHint(cls, idxOf(th), right);
    // 끄는 동안 화면 끝에 가면 저절로 넘김
    const sc = document.scrollingElement, m = 70; const main = th.closest('.main, main, #main') || sc;
    if (e.clientY < m) (main.scrollBy ? main : sc).scrollBy(0, -18); else if (e.clientY > innerHeight - m) (main.scrollBy ? main : sc).scrollBy(0, 18);
  });
  box.addEventListener('dragleave', e => { if (mark && !mark.contains(e.relatedTarget)) clearMark(); });
  box.addEventListener('drop', e => {
    if (!drag) return; e.preventDefault();
    const th = e.target.closest('.th'); const right = th && th.classList.contains('dropR'); clearMark();
    const list = drag; drag = null;
    if (!th) return rerender();
    let hint = dropHint(cls, idxOf(th), right), moved;
    snap(`${list.length}쪽 옮기기`);
    if (dragGroup) { // 학생 묶음: 놓은 학생의 앞이나 뒤에 새 학생으로. 같은 학생 안이면 그 쪽의 순서만 바꾼다
      const tx = cls.subs.find(x => x.pages.includes(idxOf(th)));
      hint = groupHint(cls, idxOf(th), right, dragGroup, dragFrom);
      if (tx && tx === dragGroup) moved = reorderInGroup(cls, dragGroup, dragFrom, idxOf(th), right);
      else moved = tx ? movePages(cls, list, right ? tx.pages[tx.pages.length - 1] : tx.pages[0], right, true) : false;
      dragGroup = null;
    } else moved = movePages(cls, list, idxOf(th), right);
    if (!moved) UNDO.stack.pop(), renderUndo();
    if (moved) { G.plast = null; sel.clear(); save(); rerender(); toast(`${list.length}쪽 옮김 · ${hint.replace('붙이기', '붙였어요').replace('새 학생으로', '새 학생으로 넣었어요')}${Object.values(cls.students).some(x => x.ai) ? ' · 이미 채점한 학생은 다시 채점해 주세요' : ''}`, 3500); }
    else rerender();
  });
  box.addEventListener('dragend', () => { clearMark(); if (drag) { drag = null; rerender(); } });
}
function loadThumbs() {
  $$('img[data-thumb]').forEach(async im => { const u = await imgURL(im.dataset.thumb); if (u) im.src = u; });
}

// 가림 상자: 공통(모든 학생 같은 자리, except = 이 상자를 뺀 학생) + 학생별(pid = 그 학생 첫 쪽 id)
const subKey = (cls, sub) => { const p = sub && cls.pages[sub.pages[0]]; return p ? p.id : ''; };
function masksFor(cls, sub, j) {
  const k = subKey(cls, sub);
  return (cls.masks || []).filter(m => (m.page === -1 || m.page === j) && (m.pid ? m.pid === k : !(m.except || []).includes(k)));
}
function maskModal(kid, startNo) {
  const { cls } = findClass(kid);
  let si = Math.max(0, startNo != null ? cls.subs.findIndex(x => x.no === startNo) : 0), masks = JSON.parse(JSON.stringify(cls.masks || [])), scope = 0, mz = 1;
  let who = G.maskWho || 'all';
  const draw = async () => {
    const sub = cls.subs[si]; if (!sub) { toast('나뉜 답안이 없습니다.'); return; }
    const k = subKey(cls, sub);
    const pi = Math.min(scope === -1 ? 0 : scope, sub.pages.length - 1);
    const p = cls.pages[sub.pages[pi]];
    const own = new Set(masks.filter(m => m.pid || (m.except || []).length).flatMap(m => m.pid ? [m.pid] : m.except));
    const nCommon = masks.filter(m => !m.pid).length, nOne = masks.filter(m => m.pid === k).length, nOff = masks.filter(m => !m.pid && (m.except || []).includes(k)).length;
    modal(`<h2>이름 칸 가리기</h2>
      <p class="small muted">학번·이름 칸을 끌어서 <b>넉넉하게</b> 덮으세요. ${cls.anon ? 'PDF 를 만들 때' : 'AI 로 보낼 때만'} 검게 칠해요. 상자를 끌면 옮기고, 상자 위 단추로 지워요. 학생마다 이름 자리가 다르면 <b>이 학생만</b>으로 그리세요.</p>
      <div class="row mrow">
        <span class="small">학생</span><button class="btn sm" id="mprev" title="이전 학생 (←)">‹</button>
        <select class="in" id="mno" style="width:auto">${cls.subs.map((x, i) => `<option value="${i}" ${i === si ? 'selected' : ''}>${x.no}번${own.has(subKey(cls, x)) ? ' ★' : ''}</option>`).join('')}</select>
        <button class="btn sm" id="mnext" title="다음 학생 (→)">›</button>
        <span class="small" style="margin-left:8px">쪽</span>
        <select class="in" id="mscope" style="width:auto">${sub.pages.map((_, j) => `<option value="${j}" ${scope === j ? 'selected' : ''}>각 학생 ${j + 1}쪽</option>`).join('')}<option value="-1" ${scope === -1 ? 'selected' : ''}>모든 쪽</option></select>
        <span class="mwho" title="새로 그리는 상자를 어디에 적용할까요">새 상자 <button class="${who === 'all' ? 'on' : ''}" data-w="all">모든 학생 같은 자리</button><button class="${who === 'one' ? 'on' : ''}" data-w="one">${sub.no}번만</button></span>
      </div>
      <div class="mzbar"><span class="small faint">공통 ${nCommon}곳${nOne ? ` · <b class="mone-t">${sub.no}번만 ${nOne}곳</b>` : ''}${nOff ? ` · ${sub.no}번에서 뺀 공통 ${nOff}곳` : ''} · ★ = 따로 고친 학생</span><span class="sp"></span>
        <button class="btn sm ghost danger" id="mclear" title="이 쪽의 공통 상자와 이 학생 상자를 모두 지워요">이 쪽 모두 지우기</button>
        <span class="kzoom"><button class="ibtn" id="mzo" title="작게">−</button><button class="btn sm ghost" id="mzf" title="폭에 맞추기">${Math.round(mz * 100)}%</button><button class="ibtn" id="mzi" title="크게">+</button></span></div>
      <div class="maskbox" id="mbx"><div class="maskwrap" id="mw"><img id="mimg" alt="" draggable="false"></div></div>
      <div class="foot"><button class="btn" data-act="close">취소</button><button class="btn primary" id="msave">저장</button></div>`, true);
    $('#mbox').classList.add('maskm');
    $('#mimg').src = await imgURL(p.id);
    const mw = $('#mw');
    const inScope = m => m.page === scope || m.page === -1 || scope === -1;
    const paint = () => {
      $$('.mk', mw).forEach(e => e.remove());
      masks.forEach((m, i) => {
        if (!inScope(m) || (m.pid && m.pid !== k)) return;
        const off = !m.pid && (m.except || []).includes(k);
        const d = document.createElement('div'); d.className = 'mk' + (m.pid ? ' one' : '') + (off ? ' off' : ''); d.dataset.i = i;
        d.innerHTML = `<span>${off ? '이 학생은 안 가림' : noLabel(sub.no)}</span><em>${off ? `<button data-mk="on" title="이 학생도 다시 가리기">다시 가리기</button>`
          : m.pid ? `<button data-mk="del" title="${sub.no}번 상자 지우기">✕</button>`
          : `<button data-mk="off" title="${sub.no}번에서만 이 상자 빼기">${sub.no}번만 빼기</button><button data-mk="del" title="모든 학생에서 지우기">✕</button>`}</em>`;
        Object.assign(d.style, { left: m.x * 100 + '%', top: m.y * 100 + '%', width: m.w * 100 + '%', height: m.h * 100 + '%' });
        mw.appendChild(d);
      });
    };
    paint();
    let st = null, tmp = null, mv = null;
    const rel = e => { const r = mw.getBoundingClientRect(); return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) }; };
    mw.onpointerdown = e => {
      e.preventDefault();
      const btn = e.target.closest('[data-mk]'), box = e.target.closest('.mk');
      if (btn) {
        const m = masks[Number(box.dataset.i)], a = btn.dataset.mk;
        if (a === 'del') { if (!m.pid && !confirm('이 상자를 모든 학생에서 지울까요?\n(이 학생만 빼려면 \'' + sub.no + '번만 빼기\')')) return; masks.splice(Number(box.dataset.i), 1); }
        else if (a === 'off') m.except = [...new Set([...(m.except || []), k])];
        else if (a === 'on') m.except = (m.except || []).filter(x => x !== k);
        draw(); return;
      }
      mw.setPointerCapture(e.pointerId);
      if (box && !box.classList.contains('off')) { const m = masks[Number(box.dataset.i)]; mv = { m, el: box, at: rel(e), x: m.x, y: m.y, moved: false }; return; }
      st = rel(e); tmp = document.createElement('div'); tmp.className = 'mk drawing' + (who === 'one' ? ' one' : ''); mw.appendChild(tmp);
    };
    mw.onpointermove = e => {
      const q = rel(e);
      if (mv) { mv.moved = true; mv.m.x = Math.min(1 - mv.m.w, Math.max(0, mv.x + q.x - mv.at.x)); mv.m.y = Math.min(1 - mv.m.h, Math.max(0, mv.y + q.y - mv.at.y)); Object.assign(mv.el.style, { left: mv.m.x * 100 + '%', top: mv.m.y * 100 + '%' }); return; }
      if (!st) return; Object.assign(tmp.style, { left: Math.min(st.x, q.x) * 100 + '%', top: Math.min(st.y, q.y) * 100 + '%', width: Math.abs(q.x - st.x) * 100 + '%', height: Math.abs(q.y - st.y) * 100 + '%' });
    };
    mw.onpointerup = e => {
      if (mv) { const m = mv.m; mv = null; if (!m.pid && nCommon) toast('공통 상자는 모든 학생에서 함께 옮겨져요. 한 학생만 고치려면 그 학생에서 빼고 이 학생만으로 다시 그리세요.', 3500); paint(); return; }
      if (!st) return; const q = rel(e);
      const m = { x: Math.min(st.x, q.x), y: Math.min(st.y, q.y), w: Math.abs(q.x - st.x), h: Math.abs(q.y - st.y), page: scope };
      if (who === 'one') m.pid = k;
      st = null; tmp.remove();
      if (m.w > 0.01 && m.h > 0.005) { masks.push(m); if (who === 'one') { draw(); return; } }
      paint();
    };
    const bx = $('#mbx'), mim = $('#mimg');
    const fitW = () => { const r = bx.getBoundingClientRect(); const ar = (mim.naturalWidth || 1) / (mim.naturalHeight || 1); return Math.max(100, Math.min(r.width - 4, (r.height - 4) * ar)); };
    const applyFit = () => { mw.style.width = Math.round(fitW() * mz) + 'px'; };
    if (mim.complete && mim.naturalWidth) applyFit(); else mim.onload = applyFit;
    const setZ = (nz, cx, cy) => {
      nz = Math.max(1, Math.min(4, Math.round(nz * 100) / 100));
      const r = bx.getBoundingClientRect(); const px = cx == null ? r.width / 2 : cx - r.left, py = cy == null ? r.height / 2 : cy - r.top;
      const fx = (bx.scrollLeft + px) / (bx.scrollWidth || 1), fy = (bx.scrollTop + py) / (bx.scrollHeight || 1);
      mz = nz; mw.style.width = Math.round(fitW() * mz) + 'px'; $('#mzf').textContent = Math.round(mz * 100) + '%';
      bx.scrollLeft = fx * bx.scrollWidth - px; bx.scrollTop = fy * bx.scrollHeight - py;
    };
    $('#mzi').onclick = () => setZ(mz + 0.5); $('#mzo').onclick = () => setZ(mz - 0.5); $('#mzf').onclick = () => setZ(1);
    bx.addEventListener('wheel', e => { if (!e.ctrlKey) return; e.preventDefault(); setZ(mz * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX, e.clientY); }, { passive: false });
    $('#mprev').onclick = () => { si = Math.max(0, si - 1); draw(); };
    $('#mnext').onclick = () => { si = Math.min(cls.subs.length - 1, si + 1); draw(); };
    $('#mno').onchange = e => { si = Number(e.target.value); draw(); };
    $$('.mwho button').forEach(b => b.onclick = () => { who = G.maskWho = b.dataset.w; $$('.mwho button').forEach(x => x.classList.toggle('on', x === b)); });
    $('#mscope').onchange = e => { scope = Number(e.target.value); draw(); };
    $('#mclear').onclick = () => { masks = masks.filter(m => !(m.page === scope && (!m.pid || m.pid === k))); draw(); };
    const key = e => {
      if (!document.body.contains(mw)) { document.removeEventListener('keydown', key); return; }
      if (/INPUT|SELECT|TEXTAREA/.test((e.target || {}).tagName || '')) return;
      if (e.key === 'ArrowLeft' && si > 0) { e.preventDefault(); document.removeEventListener('keydown', key); si--; draw(); }
      else if (e.key === 'ArrowRight' && si < cls.subs.length - 1) { e.preventDefault(); document.removeEventListener('keydown', key); si++; draw(); }
    };
    document.addEventListener('keydown', key);
    $('#msave').onclick = () => {
      cls.masks = masks; save(); closeModal(); rerender(); toast('가림 영역을 저장했습니다.');
      const { task } = findClass(cls.id);
      if (masks.length && task && needPrep(task, cls) && (App.settings().apiKey || '').trim() && !jobFor('key:' + cls.id)) {
        toast('가린 답안지로 정답표를 미리 만들어 둘게요(오른쪽 아래).', 3500); keyJob(task, cls);
      }
    };
  };
  draw();
}

/* ================= 반(학생 목록) 화면 ================= */
// 반 화면에서 보이는 학생 번호(상태 거르기 + 찾기 + 정렬). 채점 화면의 ← → 도 이 순서를 따른다
function listNos(task, cls) {
  let nos = Array.from({ length: cls.size }, (_, i) => i + 1);
  if (F.status) nos = nos.filter(n => statusOf(cls, n) === F.status);
  if (F.q.trim()) {
    const q = F.q.trim();
    nos = nos.filter(n => {
      const s = cls.students[n] || {};
      return String(n) === q.replace(/번$/, '') || matchQ(s.seteuk, s.feedback, s.memo, s.ai && s.ai.transcript, statusOf(cls, n));
    });
  }
  if (F.sort === 'score') nos.sort((a, b) => (scoreOf(task, cls.students[b]) ?? -1) - (scoreOf(task, cls.students[a]) ?? -1) || a - b);
  if (F.sort === 'ai') nos.sort((a, b) => (aiScoreOf(task, cls.students[b]) ?? -1) - (aiScoreOf(task, cls.students[a]) ?? -1) || a - b);
  return nos;
}
function vClass(kid) {
  const { course, task, cls } = findClass(kid); if (!cls) return '<div class="card empty">반을 찾을 수 없습니다.</div>';
  scope([[course.name, '#/c/' + course.id], [task.name, '#/t/' + task.id], [cls.name]]);
  if (typeof Sync !== 'undefined') Sync.prefetch(cls);
  const n = classCounts(cls);
  const done = n['채점 완료'] + n['미제출'] + n['미응시'] + n['없음'];
  const scores = []; let nSet = 0, canSet = 0;
  for (let i = 1; i <= cls.size; i++) {
    const s = cls.students[i]; const st = statusOf(cls, i);
    if (s && s.seteuk) nSet++; else if (st === '채점 완료' || st === 'AI 채점') canSet++;
    const sc = scoreOf(task, s); if (sc != null && st === '채점 완료') scores.push(sc);
  }
  const avg = scores.length ? (sum(scores) / scores.length).toFixed(1) : '';
  const nos = listNos(task, cls);
  G.navIds = nos.slice(); G.navKid = kid;
  const max = rangeFor(task)[1];
  const rows = nos.map(no => {
    const s = cls.students[no]; const st = statusOf(cls, no); const sub = subOf(cls, no);
    const sc = scoreOf(task, s), aisc = aiScoreOf(task, s);
    const b = s && s.seteuk ? App.bytes(s.seteuk) : 0;
    const sf = s && s.form != null && s.form !== formOf(cls) ? s.form : null;
    const on = G.sel && G.sel.kid === cls.id && G.sel.set.has(no);
    return `<a class="item stu ${on ? 'sel' : ''}" href="#/g/${cls.id}/${no}" data-no="${no}">
      <span class="no" data-act="stusel" data-kid="${cls.id}" data-no="${no}" title="고르기 (Shift: 사이 모두 · Ctrl+A: 모두 · Esc: 풀기)"><i class="ck"></i>${no}</span><span>${pillOf(st)}${sf != null ? ` <span class="pill ai" title="반과 다른 시험지 형">${esc(sf || '형 없음')}${sf ? '형' : ''}</span>` : ''}${s && s.formWarn ? ` <span class="pill bad" title="${esc(s.formWarn)}">시험지?</span>` : ''}${s && s.seteuk && s.seteukStale ? ' <span class="pill ai" title="채점 판단을 바꾼 뒤라 세특을 다시 써야 해요">세특 다시</span>' : ''}</span>
      <span class="sc">${sc == null ? (aisc != null ? `<span class="aisc" title="AI 가 매긴 점수예요. 아직 선생님이 확인하지 않았어요(학생을 열어 보면 확정돼요)">AI ${aisc}</span>` : '<span class="faint">-</span>') : sc}${sc != null && aisc != null && aisc !== sc ? `<small class="faint" title="AI 가 매긴 점수"> AI ${aisc}</small>` : ''}</span>
      <span class="pv">${s && s.seteuk ? esc(s.seteuk) : `<span class="faint">${sub ? '' : '답안 없음'}</span>`}</span>
      <span class="r">${b ? `<span class="bt ${b > max ? 'bad' : ''}">${b}B</span><button class="ibtn" data-act="copyset" data-kid="${cls.id}" data-no="${no}" title="세특 복사">${ic('copy')}</button>` : ''}</span></a>`;
  }).join('');
  const nextTodo = firstTodo(cls);
  const pct = v => (v / cls.size * 100).toFixed(2) + '%';
  const TABL = { '': '전체', 'AI 채점': '확인 필요' };
  return `<div class="kcols"><div class="kleft">
  <div class="phead">
    <div class="pt"><h1 class="cname"><span data-cren="${cls.id}" title="두 번 누르면 반 이름 바꾸기">${esc(cls.name)}</span><button class="ibtn" data-act="renameclass" data-id="${cls.id}" data-inline="1" title="반 이름 바꾸기">${ic('pen')}</button></h1><div class="sub">${esc(task.name)} · ${task.maxScore}점${avg ? ` · 평균 ${avg}점` : ''}
      · <a class="lnk" href="#/t/${task.id}" title="채점 기준 보기·고치기">채점 기준</a>
      · <button class="lnk" data-act="keyview" data-id="${cls.id}" title="문항별 정답과 채점 기준 ↔ 문항">${keyOf(task, cls) ? `${formOf(cls) ? esc(formOf(cls)) + '형 ' : ''}정답표${keyOf(task, cls).checked ? '' : ' <span class="pill ai">확인 필요</span>'}` : '정답표 만들기'}</button>${Object.entries(task.keys || {}).filter(([f, k]) => k.sample && k.sample.k === cls.id && f !== formOf(cls)).map(([f, k]) => ` · <button class="lnk" data-act="keyview" data-id="${cls.id}" data-f="${esc(f)}">${f ? esc(f) + '형' : '다른 시험지'} 정답표${k.checked ? '' : ' <span class="pill ai">확인 필요</span>'}</button>`).join('')}</div></div>
    ${nextTodo ? `<a class="btn primary lg" href="#/g/${cls.id}/${nextTodo}">${ic('play')}${statusOf(cls, nextTodo) === 'AI 채점' ? '확인' : '채점'} 이어 하기 · ${nextTodo}번</a>`
      : `<a class="btn lg" href="#/g/${cls.id}/1">${ic('check')}채점 끝 · 다시 보기</a>`}
  </div>
  ${Object.keys(cls.qflags || {}).length ? `<div class="card note qflag"><b>정답이 학생마다 다를 수 있는 문항</b> — ${Object.entries(cls.qflags).map(([q, m]) => `${esc(q)}번: ${esc(m)}`).join(' · ')}
    <div class="row" style="gap:6px;margin-top:8px">${Object.keys(cls.qflags).map(q => `<button class="btn sm primary" data-act="qtostudent" data-id="${cls.id}" data-q="${esc(q)}">${esc(q)}번을 '학생 조건에 따라'로 바꾸고 다시 판단</button>`).join('')}
      <button class="btn sm" data-act="keyview" data-id="${cls.id}">정답표 보기</button><button class="btn sm ghost" data-act="qflagoff" data-id="${cls.id}">괜찮아요</button></div></div>` : ''}
  <div class="kswitch">${task.classes.map(k => `<a class="kchip ${k === cls ? 'on' : ''}" href="#/k/${k.id}">${esc(k.name)}<small>${doneCount(k)}/${k.size}</small></a>`).join('')}
    <button class="kchip add" data-act="addclass" data-id="${task.id}">${ic('plus')}반 추가</button></div>
  <div class="prog3"><div class="bar3"><i class="ok" style="width:${pct(done)}"></i><i class="ai" style="width:${pct(n['AI 채점'])}"></i></div>
    <span><b>${done}</b>/${cls.size}명 처리${n['AI 채점'] ? ` · 확인 필요 <b>${n['AI 채점']}</b>` : ''} · 세특 <b>${nSet}</b></span></div>
  <div class="tools">
    ${n['채점 전'] ? `<button class="btn" data-act="batchgrade" data-id="${cls.id}" title="채점 전 학생을 AI 가 먼저 채점">${ic('bot')}AI 채점<b class="cnt">${n['채점 전']}</b></button>` : ''}
    ${strictSeg(task)}
    ${canSet ? `<button class="btn" data-act="batchseteuk" data-id="${cls.id}" title="채점된 학생의 세특 초안 만들기">${ICON.wand}세특 만들기<b class="cnt">${canSet}</b></button>` : ''}
    <span class="small faint selhint">☑ 목록에서 학생을 고르면 다시 채점·세특</span>
    <span class="sp"></span>
    ${!cls.masks.length ? `<a class="warnchip" href="#/k/${cls.id}/pages" title="AI 로 보내기 전에 학번·이름 칸을 가리세요">${ic('eye')}이름 가리기 필요</a>` : ''}
    <details class="menu"><summary class="btn" title="더 보기">${ic('more')}</summary><div class="mlist">
      <div class="mcap">답안</div>
      <a href="#/k/${cls.id}/pages">${ICON.img}답안 나누기 · 이름 가리기</a>
      <div class="mcap">내보내기</div>
      <button data-act="copyall" data-id="${cls.id}">${ic('copy')}세특 모두 복사</button>
      <button data-act="xlsx" data-id="${cls.id}">${ic('down')}이 수행평가만 엑셀로</button>
      <a href="#/s/${course.id}/${encodeURIComponent(cls.name)}">${ICON.grad}반 종합(모든 수행평가)</a>
      <div class="mcap">반</div>
      <button data-act="renameclass" data-id="${cls.id}">${ic('pen')}반 이름 바꾸기</button>
      <button class="danger" data-act="delclass" data-id="${cls.id}">${ic('trash')}반 지우기</button></div></details>
  </div>
  <div class="tabs">${STATUS.map(([v, l]) => `<button class="tab ${F.status === v ? 'on' : ''}" data-act="fstatus" data-v="${esc(v)}">${TABL[v] || l}<b>${n[v]}</b></button>`).join('')}
    <span class="sp"></span>
    <select class="mini" data-act-change="fsort" title="순서"><option value="no" ${F.sort === 'no' ? 'selected' : ''}>번호순</option><option value="score" ${F.sort === 'score' ? 'selected' : ''}>점수순</option><option value="ai" ${F.sort === 'ai' ? 'selected' : ''}>AI 점수순</option></select></div>
  <div class="selbar ${G.sel && G.sel.kid === cls.id && G.sel.set.size ? '' : 'hide'}" id="selbar">${selBarHTML(cls)}</div>
  ${F.q ? `<div class="stat">'${esc(F.q)}' 찾는 중 · ${nos.length}명 <button class="btn sm ghost" data-act="fclear">풀기</button></div>` : ''}
  <div class="list">${rows ? `<div class="lhead"><span class="no" data-act="selvis" data-id="${cls.id}" title="보이는 학생 모두 고르기 / 풀기 (Ctrl+A · Esc)"><i class="ck" id="ckall"></i>번호</span><span>상태</span><span>점수</span><span>세특</span><span class="r">바이트</span></div>` : ''}${rows || '<div class="empty">해당 학생이 없어요.</div>'}</div></div>
  <aside class="kpeek" id="kpeek" data-kid="${cls.id}" data-first="${nextTodo || nos[0] || ''}"></aside></div>`;
}
// 목록에서 고른 학생: 다시 채점 · 세특 다시 쓰기
function selBarHTML(cls) {
  const n = G.sel && G.sel.kid === cls.id ? G.sel.set.size : 0;
  return `<b>${n}명</b> 골랐어요 <span class="small faint">Shift: 사이 모두 · Esc: 풀기</span><span class="sp"></span>
    <button class="btn sm primary" data-act="selgrade" data-id="${cls.id}">${ic('bot')}${n && [...G.sel.set].every(no => statusOf(cls, no) === '채점 전') ? 'AI 채점' : 'AI 채점 다시'}</button>
    <button class="btn sm" data-act="selseteuk" data-id="${cls.id}">${ICON.wand}세특 다시 쓰기</button>
    <button class="btn sm ghost" data-act="selnone" data-id="${cls.id}">풀기</button>`;
}
function selVisible(cls) { return $$('.list .item.stu').map(r => Number(r.dataset.no)).filter(no => !AWAY_ST(statusOf(cls, no))); }
function selPaint(cls) {
  const set = G.sel && G.sel.kid === cls.id ? G.sel.set : new Set();
  $$('.list .item.stu').forEach(r => r.classList.toggle('sel', set.has(Number(r.dataset.no))));
  const vis = selVisible(cls), k = vis.filter(n => set.has(n)).length, all = $('#ckall');
  if (all) { all.classList.toggle('on', !!vis.length && k === vis.length); all.classList.toggle('some', k > 0 && k < vis.length); }
  const b = $('#selbar'); if (b) { b.innerHTML = selBarHTML(cls); b.classList.toggle('hide', !set.size); }
}
// 오른쪽 학생 미리보기: 점수 · 문항별 판단 · 세특 전체(목록에서 마우스를 올린 학생)
function peekHTML(task, cls, no) {
  const s = cls.students[no] || {}, st = statusOf(cls, no), sc = scoreOf(task, s), ai = aiScoreOf(task, s);
  const key = s.ai ? keyFor(task, cls, no) : null;
  const crit = task.criteria.map((c, i) => {
    const a = s.ai && s.ai.criteria.find(x => x.index === i + 1); if (!a && !s.touched) return '';
    const ok = finalMet(task, s, i), ch = a && s.touched && ok !== !!a.met;
    const q = key && key.crit && key.crit[i] ? key.crit[i].qnos : '';
    return `<li class="${ok ? 'y' : 'n'}"><span class="m">${ok ? '✓' : '✗'}</span><span class="t">${esc(c.text)}${q ? ` <small>문항 ${esc(q)}</small>` : ''}${ch ? ' <small class="tch">선생님</small>' : ''}</span></li>`;
  }).join('');
  const b = s.seteuk ? App.bytes(s.seteuk) : 0, set = App.settings();
  const none = !s.seteuk && s.ai ? noSeteukBasis(task, s) : '';
  return `<div class="pk-h"><b>${no}번</b>${pillOf(st)}${s.form != null && s.form !== formOf(cls) ? `<span class="pill ai">${esc(s.form || '형 없음')}형</span>` : ''}<span class="sp"></span>
      <span class="pk-sc">${sc == null ? '-' : sc}<small>/${task.maxScore}</small>${ai != null && ai !== sc ? `<small class="faint"> AI ${ai}</small>` : ''}</span></div>
    ${crit ? `<div class="pk-sec">채점 기준</div><ul class="pk-crit">${crit}</ul>` : `<p class="small muted">${subOf(cls, no) ? '아직 채점하지 않았어요.' : '답안이 없어요.'}</p>`}
    <div class="pk-sec">세특 ${s.seteuk ? `<span class="bt ${b > rangeFor(task)[1] ? 'bad' : ''}">${b}B</span>` : ''}${s.seteukStale ? ' <span class="pill ai">판단이 바뀜 · 다시 쓰기</span>' : ''}<span class="sp"></span>${s.seteuk ? `<button class="ibtn" data-act="copyset" data-kid="${cls.id}" data-no="${no}" title="세특 복사">${ic('copy')}</button>` : ''}</div>
    <div class="pk-set">${s.seteuk ? esc(s.seteuk) : `<span class="faint">${esc(none || '아직 세특이 없어요.')}</span>`}</div>
    ${s.feedback ? `<div class="pk-sec">학생 피드백</div><div class="pk-fb">${esc(s.feedback)}</div>` : ''}
    <a class="btn primary wide" href="#/g/${cls.id}/${no}" style="margin-top:14px">${ic('play')}${no}번 채점 화면 열기</a>`;
}
function fillPeek(no) {
  const el = document.getElementById('kpeek'); if (!el || getComputedStyle(el).display === 'none') return;
  const { task, cls } = findClass(el.dataset.kid); if (!cls) return;
  no = Number(no || el.dataset.no || el.dataset.first); if (!no) { el.innerHTML = ''; return; }
  if (el.dataset.no === String(no) && el.innerHTML) return;
  el.dataset.no = no; el.innerHTML = peekHTML(task, cls, no);
  $$('.list .item.stu').forEach(r => r.classList.toggle('peek', Number(r.dataset.no) === no));
}
document.addEventListener('mouseover', e => { const r = e.target.closest && e.target.closest('.kcols .item.stu'); if (r) fillPeek(r.dataset.no); });
document.addEventListener('focusin', e => { const r = e.target.closest && e.target.closest('.kcols .item.stu'); if (r) fillPeek(r.dataset.no); });
window.addEventListener('resize', () => fillPeek());

function firstTodo(cls) {
  for (let i = 1; i <= cls.size; i++) { const st = statusOf(cls, i); if (st === '채점 전' || st === 'AI 채점') return i; }
  return null;
}

/* ================= 채점 화면 ================= */
const G = { page: 0, zoom: 1, rot: 0, tab: 'img', showMask: false, why: (() => { try { return localStorage.getItem('aigrader-why') !== '0'; } catch (e) { return true; } })(), aiOpen: false, openQ: null, addMark: null, navIds: null, navKid: '' };
// 이전/다음 학생: 반 화면에서 보던 목록(상태 거르기·정렬) 순서. 지금 학생이 목록에서 빠졌어도 그 자리에서 이어 간다
function navStep(task, cls, no, d) {
  const ids = G.navKid === cls.id && G.navIds ? G.navIds : listNos(task, cls);
  const i = ids.indexOf(no);
  if (i >= 0) return ids[i + d] || null;
  if (d > 0) return ids.find(x => x > no) || null;
  return [...ids].reverse().find(x => x < no) || null;
}
let gctx = null;
/* ---- 문항 표시(○ △ ✕): AI 가 문항 번호 자리와 짧은 이유를 주고, 선생님이 고치고·옮기고·더한다 ---- */
const QM = { O: '○', '△': '△', X: '✕' };
function normMark(m) { m = String(m || '').trim().toUpperCase(); if (/^(O|○|0|맞)/.test(m)) return 'O'; if (/^(△|▲|부분)/.test(m)) return '△'; return 'X'; }
function qmarksFrom(r) {
  const n01 = v => (v === '' || v == null || isNaN(v)) ? null : Math.min(1, Math.max(0, Number(v) / 1000));
  return (r.questions || []).map(q => ({ no: String(q.no || '').replace(/[.번\s]/g, ''), mark: normMark(q.mark), reason: String(q.reason || ''),
    page: Math.max(0, (Number(q.page) || 1) - 1), x: n01(q.x), y: n01(q.y) }));
}
function qmarkSvg(m) {
  if (m === 'O') return '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="15"/></svg>';
  if (m === '△') return '<svg viewBox="0 0 40 40"><path d="M20 4.5L36.5 34H3.5z"/></svg>';
  return '<svg viewBox="0 0 40 40"><path d="M7 7L33 33M33 7L7 33"/></svg>';
}
function qstripHTML(s) {
  const qs = s.qmarks || []; if (!qs.length) return '';
  return `<div class="qstrip">${qs.map((q, i) => `<button class="qchip q${q.mark === '△' ? 'T' : q.mark}" data-act="qopen" data-i="${i}" title="${q.x == null ? '눌러서 답안지에 자리 정하기' : '눌러서 보기·고치기'}"><b>${esc(q.no)}</b><span class="qm">${QM[q.mark]}</span><span class="qr">${esc(q.reason) || '<i>이유 없음</i>'}</span></button>`).join('')}</div>`;
}
function bindQMarks(s) {
  const wrap = $('#vwrap'); if (!wrap) return;
  $$('.qmk,.qpop', wrap).forEach(e => e.remove());
  wrap.classList.toggle('placing', G.addMark != null);
  // 자리 정하기·더하기: 답안지를 누른 곳에 표시를 둔다
  wrap.onclick = e => {
    if (G.addMark == null || e.target.closest('.qmk,.qpop')) return;
    const r = wrap.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    s.qmarks = s.qmarks || [];
    let i = G.addMark;
    if (i === -1) { const nos = s.qmarks.map(q => parseInt(q.no) || 0); s.qmarks.push({ no: String((Math.max(0, ...nos) || 0) + 1), mark: 'X', reason: '', page: G.page, x, y }); i = s.qmarks.length - 1; }
    else Object.assign(s.qmarks[i], { page: G.page, x, y });
    s.qmarksEdited = true; G.addMark = null; G.openQ = i; save(); rerender();
  };
  if (G.rot) return; // 돌려 볼 때는 자리가 맞지 않아 표시를 숨김(위쪽 문항 줄로 보기)
  (s.qmarks || []).forEach((q, i) => {
    if (q.page !== G.page || q.x == null || q.y == null) return;
    const d = document.createElement('button'); d.className = 'qmk q' + (q.mark === '△' ? 'T' : q.mark);
    Object.assign(d.style, { left: q.x * 100 + '%', top: q.y * 100 + '%' });
    d.innerHTML = qmarkSvg(q.mark); d.title = `${q.no}번 ${q.reason}`;
    // 짧게 누르면 열기, 끌면 옮기기
    d.onpointerdown = e => {
      e.preventDefault(); e.stopPropagation(); d.setPointerCapture(e.pointerId);
      const r = wrap.getBoundingClientRect(); const sx = e.clientX, sy = e.clientY; let moved = false;
      d.onpointermove = ev => {
        if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return; moved = true;
        Object.assign(d.style, { left: Math.min(100, Math.max(0, (ev.clientX - r.left) / r.width * 100)) + '%', top: Math.min(100, Math.max(0, (ev.clientY - r.top) / r.height * 100)) + '%' });
      };
      d.onpointerup = ev => {
        d.onpointermove = d.onpointerup = null;
        if (moved) { q.x = parseFloat(d.style.left) / 100; q.y = parseFloat(d.style.top) / 100; s.qmarksEdited = true; save(); }
        else { G.openQ = G.openQ === i ? null : i; bindQMarks(s); }
      };
    };
    d.onclick = e => e.stopPropagation();
    wrap.appendChild(d);
  });
  if (G.openQ != null && s.qmarks && s.qmarks[G.openQ] && s.qmarks[G.openQ].page === G.page && s.qmarks[G.openQ].x != null) openQPop(s, G.openQ);
}
function openQPop(s, i) {
  const wrap = $('#vwrap'); const q = s.qmarks[i];
  const p = document.createElement('div'); p.className = 'qpop';
  Object.assign(p.style, { left: Math.min(q.x * 100, 70) + '%', top: q.y * 100 + '%' });
  p.innerHTML = `<div class="row" style="gap:6px;flex-wrap:nowrap"><input class="in qno" value="${esc(q.no)}" title="문항 번호"><span class="small">번</span>
      <span class="seg sm">${['O', '△', 'X'].map(m => `<button data-m="${m}" class="${q.mark === m ? 'on' : ''}">${QM[m]}</button>`).join('')}</span><span class="sp"></span>
      <button class="ibtn" data-q="del" title="표시 지우기">${ic('trash')}</button><button class="ibtn" data-q="close" title="닫기">✕</button></div>
    <textarea class="in" rows="2" placeholder="이유 (예: 답안 미기재) — Enter 등록 · Shift+Enter 줄바꿈">${esc(q.reason)}</textarea>`;
  const touch = () => { s.qmarksEdited = true; save(); };
  p.onclick = e => e.stopPropagation();
  p.onpointerdown = e => e.stopPropagation();
  $('.qno', p).oninput = e => { q.no = e.target.value.trim(); touch(); };
  $('textarea', p).oninput = e => { q.reason = e.target.value; touch(); };
  let entered = false;
  const commit = () => { if (entered) return; entered = true; const t = $('textarea', p); q.reason = t.value.replace(/\n+$/, ''); touch(); G.openQ = null; rerender(); toast(`${q.no}번 표시를 등록했어요.`, 1500); };
  $('textarea', p).onkeydown = e => {
    if (e.key !== 'Enter' || e.shiftKey) return;
    e.preventDefault(); e.stopPropagation();
    if (e.isComposing || e.keyCode === 229) return; // 한글 조합 중: 글자가 들어간 뒤(손을 뗄 때) 등록
    commit();
  };
  $('textarea', p).onkeyup = e => { if (e.key === 'Enter' && !e.shiftKey) commit(); };
  $('.qno', p).onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); commit(); } };
  $$('[data-m]', p).forEach(b => b.onclick = () => { q.mark = b.dataset.m; touch(); G.openQ = i; rerender(); });
  $('[data-q="del"]', p).onclick = () => { s.qmarks.splice(i, 1); touch(); G.openQ = null; rerender(); };
  $('[data-q="close"]', p).onclick = () => { G.openQ = null; rerender(); };
  wrap.appendChild(p);
  setTimeout(() => { p.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const t = $('textarea', p); if (t && !q.reason) t.focus(); }, 30);
}
function vGrade(kid, no) {
  const { course, task, cls } = findClass(kid); if (!cls) return '<div class="card empty">반을 찾을 수 없습니다.</div>';
  task._subject = course.name;
  const stF = F.status ? ` · ${F.status}만` : '';
  scope([[course.name, '#/c/' + course.id], [task.name, '#/t/' + task.id], [cls.name + stF, '#/k/' + cls.id], [no + '번']]);
  if (!gctx || gctx.kid !== kid || gctx.no !== no) { G.page = G.goLast ? 999 : 0; G.rot = 0; G.openQ = null; G.addMark = null; }
  G.goLast = false;
  try { localStorage.setItem('aigrader-last', JSON.stringify({ kid, no })); } catch (e) {}
  const prevNo = navStep(task, cls, no, -1), nextNo = navStep(task, cls, no, 1);
  gctx = { kid, no, task, cls };
  const s = stu(cls, no); const sub = subOf(cls, no); const st = statusOf(cls, no);
  const done = Array.from({ length: cls.size }, (_, i) => i + 1).filter(i => { const x = statusOf(cls, i); return x === '채점 완료' || AWAY_ST(x); }).length;
  const opts = Array.from({ length: cls.size }, (_, i) => i + 1).map(i => `<option value="${i}" ${i === no ? 'selected' : ''}>${i}번 (${statusOf(cls, i)})</option>`).join('');
  const sc = scoreOf(task, s), aisc = aiScoreOf(task, s);
  const rng = rangeFor(task);

  // 왼쪽: 제출물
  let left;
  if (!sub) left = `<div class="vpage"><div class="tr">${st === '없음' ? '전출·결번으로 뺀 번호예요.' : st === '미응시' ? '미응시로 표시된 학생입니다.' : '이 번호에 배정된 답안이 없습니다. <a href="#/k/' + cls.id + '/pages">답안 나누기</a>에서 확인하세요.'}</div></div>`;
  else if (G.tab === 'key') {
    const k = keyFor(task, cls, no);
    const TYL = { student: '학생 조건에 따라', open: '열린 답' };
    const stuAns = q => ((s.ai && s.ai.answers) || []).filter(a => AI.sameQ(a.no, q)).map(a => a.text).join(' / ');
    left = `<div class="vpage"><div class="tr gkey">
      ${k ? `<div class="gk-h"><b>${stuForm(cls, no) ? esc(stuForm(cls, no)) + '형 ' : ''}정답표</b>${k.checked ? '' : ' <span class="pill ai">확인 전</span>'}<span class="sp"></span>
        <button class="btn sm" data-act="keyview" data-id="${cls.id}" ${stuForm(cls, no) !== formOf(cls) ? `data-f="${esc(stuForm(cls, no))}"` : ''}>${ic('pen')}고치기</button></div>
        ${task.question ? `<div class="gk-memo"><b>채점 방향 메모</b> ${esc(task.question)}</div>` : ''}
        ${(k.answers || []).map(a => `<div class="gk-r ${G.keyQ && AI.sameQ(a.no, G.keyQ) ? 'on' : ''}" data-gq="${esc(a.no)}">
          <div class="gk-no">${esc(a.no)}</div>
          <div class="gk-b">${a.q ? `<div class="gk-q">${esc(a.q)}</div>` : ''}
            <div class="gk-a"><span class="lb">정답</span>${esc(a.answer || '')}</div>
            ${a.type && a.type !== 'fixed' ? `<div class="gk-a rule"><span class="lb">${esc(TYL[a.type] || '')}</span>${esc(a.rule || '')}</div>` : ''}
            ${stuAns(a.no) ? `<div class="gk-a stu"><span class="lb">학생 답</span>${esc(stuAns(a.no))}</div>` : ''}</div></div>`).join('')}`
        : `<span class="muted">아직 정답표가 없어요. AI 채점을 하면 만들어져요.</span>`}</div></div>`;
  }
  else if (G.tab === 'txt') left = qstripHTML(s) + (s.ai && s.ai.answers ? `<div class="vpage"><div class="tr ansbox">
      <div class="small muted" style="margin-bottom:8px">AI 가 읽은 학생 답이에요. 잘못 읽은 곳을 고치고 <b>다시 판단</b>을 누르세요(그림은 다시 보내지 않아요).</div>
      ${s.ai.answers.map((a, i) => `<div class="ar"><b>${esc(a.no)}</b><textarea class="in ansin" data-ai="${i}" rows="2">${esc(a.text)}</textarea></div>`).join('')}
      <button class="btn primary" data-act="rejudge" style="margin-top:8px">${ic('bot')}고친 답으로 다시 판단</button></div></div>`
      : `<div class="vpage"><div class="tr">${s.ai && s.ai.transcript ? esc(s.ai.transcript) : '<span class="muted">AI 채점을 하면 답안을 글로 옮겨 보여 줘요.</span>'}</div></div>`);
  else {
    G.page = Math.min(G.page, sub.pages.length - 1);
    left = qstripHTML(s) + `<div class="vbar">
        <button data-act="pg" data-d="-1" title="이전 쪽 ( < )">‹</button>${sub.pages.map((_, j) => `<button class="${j === G.page ? 'on' : ''}" data-act="pgset" data-i="${j}">${j + 1}</button>`).join('')}<button data-act="pg" data-d="1" title="다음 쪽 ( > ) — 마지막 쪽에서 누르면 다음 학생">›</button>
        <span style="opacity:.4">|</span><button data-act="rot" title="돌리기">⟳</button>
        <button data-act="zoom" data-d="0" title="화면에 맞춤">${Math.round(G.zoom * 100)}%</button><button data-act="zoom" data-d="0.15" title="크게">＋</button><button data-act="zoom" data-d="-0.15" title="작게">－</button>
        <span style="opacity:.4">|</span><button data-act="qadd" class="${G.addMark != null ? 'on' : ''}" title="문항 표시 더하기 (M) — 마우스를 답안지 위에 두고 M 을 누르면 그 자리에 바로 표시">${ic('plus')}표시</button>
        <button data-act="maskview" class="${G.showMask ? 'on' : ''}" title="AI 로 보내는 모습(이름 가림)">${ic('eye')}</button>
        <span style="opacity:.4">|</span><button data-act="keyhelp" title="단축키 보기 (?)">⌨ 단축키</button>
      </div>
      <div class="vpage" id="vpage"><div style="position:relative;display:inline-block" id="vwrap"><img id="vimg" alt="" draggable="false" style="width:${G.zoom * 100}%;transform:rotate(${G.rot}deg)"></div></div>`;
  }

  // 오른쪽: 채점
  const n = task.criteria.length;
  const gkey = keyFor(task, cls, no);
  const kq = i => (gkey && gkey.crit[i] && gkey.crit[i].qnos) || '';
  const crit = task.criteria.map((c, i) => {
    const a = s.ai && s.ai.criteria.find(x => x.index === i + 1);
    const checked = s.touched ? !!s.checks[i] : false;
    const mine = s.creason && s.creason[i] != null;
    const why = G.why && (a || mine) ? `<div class="why">
        ${a && a.evidence ? `<q>${esc(a.evidence)}</q>` : ''}
        ${a && s.touched && finalMet(task, s, i) !== !!a.met && !mine ? `<div class="small" style="color:var(--accent);margin:2px 0 4px">선생님 판단(${finalMet(task, s, i) ? '충족' : '미충족'})이 최종이에요. 아래 AI 근거는 점수·세특에 쓰지 않아요.</div>` : ''}
        <textarea class="in whyin ${a && s.touched && finalMet(task, s, i) !== !!a.met && !mine ? 'dim' : ''}" data-wi="${i}" rows="2" placeholder="채점 근거">${esc(mine ? s.creason[i] : (a && a.reason) || '')}</textarea>
        ${mine && a && a.reason && s.creason[i] !== a.reason ? `<div class="aiorig"><span>AI: ${esc(a.reason)}</span><button class="lnk" data-act="whyreset" data-i="${i}">AI 것으로</button></div>` : ''}</div>` : '';
    return `<div class="citem"><label class="crow">
      ${task.mode === 'points' ? `<span class="cno">${i + 1}</span>` : `<input type="checkbox" data-act="chk" data-i="${i}" ${checked ? 'checked' : ''}>`}
      <span class="ct">${task.mode === 'points' ? '' : `<span class="cno">${i + 1}</span>`}${esc(c.text)}${kq(i) ? ` <span class="qtag" data-act="gotoq" data-q="${esc(kq(i))}" title="누르면 정답표에서 이 문항 보기 — "${esc(((gkey && gkey.answers) || []).filter(x => String(x.no).split(/[-(.\s]/)[0] === kq(i)).map(x => x.q).filter(Boolean).join(' / ') || '이 기준은 이 문항의 정답으로 판단해요')}">문항 ${esc(kq(i))}</span>` : ''}</span>
      <span class="row" style="gap:6px">${a && a.unsure ? `<span class="mark u" title="${esc(a.unsure)} — 직접 확인해 주세요">애매</span>` : ''}${a ? `<span class="mark ${a.met ? 'y' : 'n'}" title="AI 판단">${a.met ? 'AI ✓' : 'AI ✗'}</span>` : ''}${a && s.touched && finalMet(task, s, i) !== !!a.met ? `<span class="mark t" title="선생님 판단이 최종이에요(세특도 이 판단으로)">선생님 ${finalMet(task, s, i) ? '✓' : '✗'}</span>` : ''}
        ${task.mode === 'points' ? `<input class="ptinput" type="number" step="0.5" min="0" max="${c.points}" value="${s.touched ? (s.pts[i] || 0) : ''}" data-act="pt" data-i="${i}"><span class="faint small">/${c.points}</span>` : ''}</span>
    </label>${why}</div>`;
  }).join('');
  const chips = scoreChoices(task).map(v => `<button class="chip ${sc === v && s.special == null ? 'on' : ''}" data-act="setscore" data-v="${v}">${v}</button>`).join('');
  const gcourse = findTask(task.id).course, gnow = groupNow(gcourse, task, cls, no), gsp = specialOf(task, s);
  const specs = (task.specials || []).map(x => gnow.multi
    ? `<button class="chip gray ${s.special === x.score ? 'on' : ''}" data-act="special" data-v="${x.score}" title="${esc(x.label)} — ${BLANK_RE.test(x.label) ? `모든 부분이 백지·미응시면 ${esc(gnow.name)} 전체 ${x.score}점, 이 부분만이면 '하나도 충족 못함' 점수(${minScore(task)}점)로 더해요` : `${esc(gnow.name)} 전체 점수가 ${x.score}점이 돼요`}">${esc(spShort(x))}${BLANK_RE.test(x.label) ? '' : ` 전체 ${x.score}`}</button>`
    : `<button class="chip gray ${s.special === x.score ? 'on' : ''}" data-act="special" data-v="${x.score}" title="${esc(x.label)}">${esc(x.label.length > 8 ? x.label.slice(0, 8) + '…' : x.label)} ${x.score}</button>`).join('');
  const b = App.bytes(s.seteuk);
  const bcls = !s.seteuk ? '' : b > rng[1] ? 'over' : b < rng[0] ? 'under' : 'ok';
  const warns = s.seteuk ? lint(s.seteuk) : [];

  after = async () => {
    if (sub && G.tab === 'img') {
      const p = cls.pages[sub.pages[G.page]];
      const im = $('#vimg'); im.onload = restoreView; im.src = await imgURL(p.id); if (im.complete) restoreView();
      bindQMarks(s);
      // 마우스가 답안지 위 어디에 있는지(단축키 M 으로 그 자리에 표시)
      const wrap = $('#vwrap');
      if (wrap) { wrap.onmousemove = e => { const r = wrap.getBoundingClientRect(); G.mouse = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }; }; wrap.onmouseleave = () => { G.mouse = null; }; }
      if (G.showMask) {
        const wrap = $('#vwrap');
        masksFor(cls, sub, G.page).forEach(m => {
          const d = document.createElement('div');
          d.className = 'mkview'; d.textContent = noLabel(no);
          Object.assign(d.style, { position: 'absolute', background: '#000', left: m.x * 100 + '%', top: m.y * 100 + '%', width: m.w * 100 + '%', height: m.h * 100 + '%', transform: `rotate(${G.rot}deg)` });
          wrap.appendChild(d);
        });
      }
    }
    const fb = $('#tfb'); if (fb) fb.addEventListener('input', () => { s.feedback = fb.value; save(); });
    $$('.ansin').forEach(t => t.addEventListener('input', () => { const x = s.ai.answers[Number(t.dataset.ai)]; if (x) { x.text = t.value; s.ai.transcript = s.ai.answers.map(a => `${a.no}. ${a.text}`).join('\n'); save(); } }));
    $$('.whyin').forEach(t => t.addEventListener('input', () => { s.creason = s.creason || {}; s.creason[t.dataset.wi] = t.value; save(); }));
    const memo = $('#tmemo'); if (memo) {
      memo.addEventListener('input', () => { s.memo = memo.value; if (s.seteuk) s.seteukStale = true; save(); });
      memo.addEventListener('change', () => { if (s.seteuk && s.seteukStale && !$('.note.stale')) rerender(); });
    }
    const se = $('#tset'); if (se) se.addEventListener('input', () => { s.seteuk = se.value; save(); updBytes(se.value); });
    const ad = $('#aidet'); if (ad) ad.addEventListener('toggle', () => { G.aiOpen = ad.open; });
    $$('[data-act="pt"]').forEach(el => el.addEventListener('change', () => {
      if (!s.touched) { s.pts = Array(n).fill(0); s.checks = Array(n).fill(false); }
      s.pts[Number(el.dataset.i)] = Math.min(Number(el.max), Math.max(0, Number(el.value) || 0));
      s.touched = true; s.override = null; s.special = null; if (s.seteuk) s.seteukStale = true; save(); rerender();
    }));
    $('#stusel').addEventListener('change', e => location.hash = `#/g/${kid}/${e.target.value}`);
  };
  return `
  <div class="ghead">
    <a class="btn sm ghost" href="${listBack(cls.id)}" title="${G.backTo ? '반 종합으로 (Esc)' : '목록 (Esc)'}">${ICON.back}${G.backTo ? '반 종합' : '목록'}</a>
    <select class="in" id="stusel">${opts}</select>
    <span class="small muted nowrap">${done}/${cls.size}명 처리</span>
    <span class="sp"></span>
    <button class="btn sm ghost" data-act="stu" data-d="-1" ${prevNo ? '' : 'disabled'} title="이전 학생 (←)">‹${prevNo ? ` ${prevNo}번` : ''}</button>
    <button class="btn sm ghost" data-act="stu" data-d="1" ${nextNo ? '' : 'disabled'} title="다음 학생 (→)">${nextNo ? `${nextNo}번 ` : ''}›</button>
    <button class="btn primary" data-act="finish" title="채점 완료 후 다음 (Enter)">${ICON.check}채점 완료</button>
  </div>
  <div class="gbody">
    <div class="viewer">
      <div class="vtabs"><button class="vtab ${G.tab === 'img' ? 'on' : ''}" data-act="vtab" data-t="img" title="원본 (Q)">원본</button>
        <button class="vtab ${G.tab === 'txt' ? 'on' : ''}" data-act="vtab" data-t="txt" title="AI 가 읽은 글 (W)">AI 가 읽은 글</button>
        <button class="vtab ${G.tab === 'key' ? 'on' : ''}" data-act="vtab" data-t="key" title="이 학생 시험지 형의 정답표 (E)">정답표</button></div>
      ${left}
    </div>
    <div class="gside">
      <div class="gsec total">
        <div class="big">${gnow.multi && gsp ? `<b>${esc(spShort(gsp))}</b>` : `<b>${sc == null ? '-' : sc}</b><span>/ ${task.maxScore}점</span>`}</div>
        ${aisc != null ? `<span class="pill ai">AI ${aisc}</span>` : ''}${s.done ? '<span class="pill ok">완료</span>' : ''}
        <span class="sp"></span>
        <span class="seg sm">${['', '미제출', '미응시'].map(v => `<button class="${(s.status || '') === v ? 'on' : ''}" data-act="status" data-v="${v}">${v || '제출'}</button>`).join('')}</span>
        ${gnow.multi ? `<div class="gline small" title="나이스에 올리는 점수 — ${esc(awayRuleText(gcourse))}">${esc(gnow.name)} 전체 <b>${gnow.score == null ? '-' : gnow.score}</b> / ${gnow.max}점${gnow.how ? ` <span class="muted">· ${esc(gnow.how)}</span>` : ''}</div>` : ''}
      </div>
      <div class="gsec">
        <div class="sec-h">채점 기준<span class="sp"></span>${s.ai ? `<button class="lnk" data-act="why">${G.why ? '근거 접기' : '근거 보기·고치기'}</button>` : ''}</div>
        ${crit || `<p class="muted">채점 기준이 없어요. <a href="#/t/${task.id}">넣기</a></p>`}
        <div class="row" style="margin-top:12px;gap:6px">${chips}${specs}</div>
        <div class="row" style="margin-top:10px;justify-content:flex-end;gap:6px">
          ${task.mode !== 'points' && task.criteria.length > 1 ? `<button class="btn sm ghost" data-act="allcheck" data-v="1" title="모든 기준 충족">모두 ✓</button><button class="btn sm ghost" data-act="allcheck" data-v="0" title="모든 기준 미충족">모두 ✗</button>` : ''}${s.ai ? `<button class="btn sm" data-act="applyai">AI 점수 적용</button>` : ''}<button class="btn sm ghost" data-act="resetscore">초기화</button></div>
      </div>
      <div class="gsec">
        <div class="sform"><span class="small muted">시험지 형</span>
          <input class="in" list="formlist" data-sform="1" value="${esc(stuForm(cls, no))}" placeholder="없음" title="이 학생 시험지의 형. 바꾸면 그 형의 정답표로 다시 채점해요">
          <datalist id="formlist">${Object.keys(task.keys || {}).filter(Boolean).map(f => `<option value="${esc(f)}">`).join('')}</datalist>
          ${stuForm(cls, no) !== formOf(cls) ? `<span class="pill ai">반과 다른 형</span>` : ''}${s.formBy === 'teacher' ? '<span class="small faint">선생님이 고름</span>' : s.form != null && s.ai ? '<span class="small faint">AI 가 읽음</span>' : ''}
          ${s.formWarn ? `<div class="note" style="margin-top:6px">${esc(s.formWarn)}</div>` : ''}</div>
        ${s.ai ? `<div class="sec-h" style="margin-bottom:6px">${ic('bot')}AI 판단<span class="faint small" style="font-weight:400">${s.ai.strict ? esc(s.ai.strict) + ' · ' : ''}${new Date(s.ai.at).toLocaleDateString()}</span><span class="sp"></span>
            <button class="btn sm" data-act="aigrade" title="${s.done ? '채점 완료한 학생은 점수 그대로, AI 판단만 새로' : '새 AI 판단으로 체크를 바꿔요'}">${ICON.bot}다시 채점</button></div>
          <details class="aid" id="aidet" ${G.aiOpen ? 'open' : ''}><summary><span class="small muted">학생 피드백 보기</span></summary>
            ${s.ai.blank ? '<p class="note">백지 또는 답이 거의 없음</p>' : ''}${s.ai.unreadable ? '<p class="note">글씨가 흐리거나 잘림 — 원본 확인</p>' : ''}
            <div class="fb">${esc(s.ai.feedback || '')}</div>
</details>`
          : `<button class="btn primary wide" data-act="aigrade" ${sub ? '' : 'disabled'}>${ICON.wand}AI 채점</button>`}
      </div>
      <div class="gsec">
        <div class="sec-h">학생 피드백<span class="sp"></span>${s.ai && s.ai.feedback && s.feedback !== s.ai.feedback ? '<button class="lnk" data-act="copyfb">AI 피드백 쓰기</button>' : ''}</div>
        <textarea class="in" id="tfb" rows="2" placeholder="학생에게 돌려줄 말 (선택)">${esc(s.feedback)}</textarea>
      </div>
      <div class="gsec">
        <div class="sec-h">세특<span class="sp"></span><span class="bytes" id="bytes">${s.seteuk ? `<b class="${bcls}">${b}B</b>` : ''} / ${rng[0]}~${rng[1]}B</span>
          ${s.seteuk ? `<button class="ibtn" data-act="copyset" data-kid="${cls.id}" data-no="${no}" title="복사">${ic('copy')}</button>` : ''}</div>
        <textarea class="in memo" id="tmemo" rows="1" placeholder="관찰 메모 — 강조할 역량·관찰을 적으면 세특에 반드시 넣어요 (예: 이해력, 사고력)">${esc(s.memo)}</textarea>
        ${s.seteuk && s.seteukStale ? `<div class="note stale">판단이나 관찰 메모가 바뀌었어요. <button class="btn sm primary" data-act="mkseteuk">${ICON.wand}${s.memo ? '메모를 반영해' : '바뀐 판단으로'} 다시 쓰기</button></div>` : ''}
        <textarea class="in" id="tset" rows="5" placeholder="'세특 만들기'를 누르면 채점 결과로 초안을 씁니다">${esc(s.seteuk)}</textarea>
        ${s.seteuk && s.seteuk === s.seteukAI && s.seteukFrom && s.seteukFrom !== 'none' ? '<div class="small faint" style="margin-top:4px">채점하면서 함께 쓴 세특이에요. 고치면 다시 채점해도 선생님 글을 그대로 둬요.</div>' : ''}
        ${!s.seteuk && noSeteukBasis(task, s) ? `<div class="small" style="margin-top:4px;color:var(--ai)">${esc(noSeteukBasis(task, s))} 필요하면 관찰 메모를 적고 '세특 만들기'를 누르세요.</div>` : ''}
        <ul class="warns" id="warns">${warns.map(w => `<li>${esc(w)}</li>`).join('')}</ul>
        <button class="btn soft" data-act="mkseteuk" style="margin-top:8px">${ICON.wand}${s.seteuk ? '다시 만들기' : '세특 만들기'}</button>
      </div>
    </div>
  </div>`;
}
function updBytes(t) {
  const rng = rangeFor(gctx && gctx.task);
  const b = App.bytes(t);
  const cls = !t ? '' : b > rng[1] ? 'over' : b < rng[0] ? 'under' : 'ok';
  const el = $('#bytes'); if (el) el.innerHTML = `${t ? `<b class="${cls}">${b}B</b>` : ''} / ${rng[0]}~${rng[1]}B`;
  const w = $('#warns'); if (w) w.innerHTML = (t ? lint(t) : []).map(x => `<li>${esc(x)}</li>`).join('');
}

// 판단 기준·모범 답안: 채점 기준 항목마다 "무엇이 있으면 충족인지"와 문항별 정답 요지.
// 비어 있으면 첫 AI 채점 전에 저절로 만든다(이름 칸을 가린 뒤라 첫 답안지를 가린 채로 문항지로 쓴다)
const STRICT_NOTE = {
  '관대': '핵심 개념이 방향만 맞으면 용어가 서툴거나 이유가 짧아도 충족. 애매하면 충족.',
  '보통': '핵심 개념과 이유가 맞으면 충족, 핵심 이유가 빠지거나 틀리면 미충족.',
  '엄격': '요구한 요소가 모두 정확한 용어로 논리적으로 있어야 충족. 애매하면 미충족.',
};
function strictSeg(task) {
  const v = task.strict || '보통';
  return `<span class="seg" title="AI 채점 기준: ${esc(STRICT_NOTE[v])}">${['관대', '보통', '엄격'].map(x =>
    `<button class="${x === v ? 'on' : ''}" data-act="strict" data-id="${task.id}" data-v="${x}" title="${esc(STRICT_NOTE[x])}">${x}</button>`).join('')}</span>`;
}
// 학생 번호 고르기 창(다시 채점·다시 쓰기)
function pickModal(o) {
  const sel = o.sel;
  modal(`<h2>${esc(o.title)}</h2><p class="small muted" style="margin:0 0 10px">${esc(o.note)}</p>
    <div class="row" style="gap:6px;margin-bottom:8px">${o.quick.map((q, i) => `<button class="btn sm" data-q="${i}">${esc(q[0])}</button>`).join('')}<button class="btn sm" data-q="all">모두</button><button class="btn sm ghost" data-q="none">모두 해제</button></div>
    <div class="pick">${o.nos.map(no => { const t = o.tag(no); return `<button class="pk" data-no="${no}"><b>${no}</b>${t ? `<small>${esc(t)}</small>` : ''}</button>`; }).join('')}</div>
    ${o.extra || ''}
    <div class="foot"><button class="btn" data-act="close">취소</button><button class="btn primary" id="pkgo"></button></div>`);
  const paint = () => { $$('#mbox .pk').forEach(b => b.classList.toggle('on', sel.has(Number(b.dataset.no)))); const g = $('#pkgo'); g.innerHTML = `${o.go} · ${sel.size}명`; g.disabled = !sel.size; };
  $$('#mbox .pk').forEach(b => b.onclick = () => { const n = Number(b.dataset.no); sel.has(n) ? sel.delete(n) : sel.add(n); paint(); });
  $$('#mbox [data-q]').forEach(b => b.onclick = () => {
    const q = b.dataset.q; sel.clear();
    if (q === 'all') o.nos.forEach(n => sel.add(n)); else if (q !== 'none') o.nos.filter(o.quick[Number(q)][1]).forEach(n => sel.add(n));
    paint();
  });
  $('#pkgo').onclick = () => { const items = o.nos.filter(n => sel.has(n)); closeModal(true); if (items.length) o.run(items); };
  paint();
}
// ===== 정답표(시험지 형마다 하나): 문항별 정답 · 채점 기준 ↔ 문항 대응 · 판단 지침 =====
// 같은 수행평가라도 반마다 시험지 형(A형·C형…)이 다를 수 있다. 형이 같은 반끼리만 정답표를 함께 쓴다.
function hasGuide(task) { return !!Object.keys(task.keys || {}).length; }
const normForm = f => String(f || '').replace(/\s|형|\(|\)/g, '').toUpperCase();
function formOf(cls) { return normForm(cls && cls.form); }
function keyOf(task, cls) { return ensureMap(task, cls && cls.formChecked ? (task.keys || {})[formOf(cls)] || null : null); }
// 정답표의 큰 문항 번호(3-1, 3-2 → 3)를 나온 순서대로
function topNos(key) { const seen = []; ((key && key.answers) || []).forEach(a => { const t = String(a.no || '').split(/[-(.\s]/)[0]; if (t && !seen.includes(t)) seen.push(t); }); return seen; }
// 채점 기준 수와 시험지 문항 수가 같으면 순서대로 1번 기준 ↔ 1번 문항 …(내용으로 짐작하지 않음)
function orderMap(task, key) {
  const tops = topNos(key);
  if (!task.criteria.length || tops.length !== task.criteria.length) return false;
  const old = key.crit || [];
  const list = q => String(q || '').split(/[,\s]+/).map(x => x.split(/[-(.]/)[0]).filter(Boolean);
  const guideFor = q => { const ex = old.find(c => { const l = list(c.qnos); return l.length === 1 && l[0] === q; }) || old.find(c => list(c.qnos).includes(q)); return ex ? ex.guide || '' : ''; };
  key.crit = task.criteria.map((c, i) => ({ qnos: tops[i], guide: guideFor(tops[i]) }));
  key.map = 'order'; key.gmap = true; return true;
}
function ensureMap(task, k) { if (k && !k.map) { if (!orderMap(task, k)) k.map = 'ai'; save(); } return k; }
// 학생마다 시험지 형(AI 가 답을 읽을 때 함께 읽거나 선생님이 고름). 없으면 반의 형
function stuForm(cls, no) { const s = cls.students[no]; return s && s.form != null ? s.form : formOf(cls); }
function keyFor(task, cls, no) { const f = stuForm(cls, no); return ensureMap(task, (task.keys || {})[f]) || keyOf(task, cls); }
function keyFromAI(task, r, from, sample) {
  const k = {
    answers: (r.answers || []).map(a => {
      const type = ['student', 'open'].includes(a.type) ? a.type : 'fixed';
      const rule = [a.keywords ? `필수 키워드: ${a.keywords}` : '', type !== 'fixed' ? (a.rule || '') : ''].filter(Boolean).join(' · ');
      return { no: String(a.no || '').replace(/번/g, '').trim(), q: a.question || '', answer: a.answer || '', guide: [type === 'fixed' && a.rule ? a.rule : '', a.guide || ''].filter(Boolean).join(' · '), type, rule, keywords: a.keywords || '', typedBy: 'sheet' };
    }),
    crit: task.criteria.map((c, i) => { const x = (r.criteria || []).find(y => Number(y.index) === i + 1) || {}; return { qnos: String(x.questions || '').replace(/번/g, '').trim(), guide: x.guide || '' }; }),
    checked: false, at: Date.now(), from, sample,
  };
  if (!orderMap(task, k)) k.map = 'ai';
  return k;
}
// 다른 형 학생을 처음 만나면 그 학생 답안지로 그 형 정답표를 한 번만 만든다(같은 형이 여럿이어도 한 번)
const KEYMAKING = {};
async function keyForForm(task, cls, no, f) {
  task.keys = task.keys || {};
  if (task.keys[f]) return task.keys[f];
  const k = task.id + '|' + f;
  if (!KEYMAKING[k]) KEYMAKING[k] = (async () => {
    const imgs = await aiImages(cls, subOf(cls, no));
    const r = await AI.makeKey(task, imgs);
    task.keys[f] = keyFromAI(task, r, `${cls.name} ${no}번`, { k: cls.id, no });
    save();
    toast(`${cls.name} ${no}번은 ${f ? f + '형' : '다른 시험지'}이라 그 정답표를 새로 만들었어요. 반 화면에서 확인해 주세요.`, 6000);
  })().finally(() => { delete KEYMAKING[k]; });
  await KEYMAKING[k];
  return task.keys[f];
}
// 형 표시가 없어도 문항 번호가 정답표와 많이 다르면 다른 시험지일 수 있다
function qMismatch(key, answers) {
  const top = n => String(n || '').split(/[-(.\s]/)[0];
  const ks = new Set((key.answers || []).map(a => top(a.no)).filter(Boolean)), rs = [...new Set(answers.map(a => top(a.no)).filter(Boolean))];
  if (ks.size < 2 || rs.length < 2) return false;
  return rs.filter(n => ks.has(n)).length / rs.length < 0.5;
}
function sampleSub(task, cls) { const k = cls && cls.subs.length ? cls : task.classes.find(x => x.subs.length); return k ? { k, sub: k.subs[0] } : null; }
async function makeKeyFor(task, cls, onPhase) {
  task.keys = task.keys || {};
  // 같은 형의 정답표가 이미 있으면 그대로 쓴다(반마다 새로 만들지 않음)
  if (cls.form && task.keys[formOf(cls)]) { cls.formChecked = true; save(); return task.keys[formOf(cls)]; }
  if (!cls.form && Object.keys(task.keys).length && cls.subs.length) {
    onPhase && onPhase('시험지 형 확인 중…(몇 초)');
    const p = cls.pages[cls.subs[0].pages[0]]; const b = p && await getImg(p.id);
    if (b) {
      const rects = masksFor(cls, cls.subs[0], 0);
      const f = normForm((await AI.detectForm(await Parse.maskedBase64(b, rects, 900))).form);
      if (task.keys[f]) { cls.form = f; cls.formChecked = true; save(); return task.keys[f]; }
      if (f) cls.form = f;
    }
    onPhase && onPhase('새 형이라 정답표를 만드는 중… (30초 안팎)');
  }
  const sm = sampleSub(task, cls);
  const imgs = sm ? await aiImages(sm.k, sm.sub) : [];
  // 모델을 바꾸거나 기다리면 작업 카드에 그대로 알림(멈춘 것이 아님을 알 수 있게)
  const r = await AI.makeKey(task, imgs, (sec, alt, why) => onPhase && onPhase(alt
    ? `${why === 'day' ? '오늘 한도라' : why === 'quota' ? '분당 한도라' : why === 'slow' ? '답이 늦어' : '바빠서'} ${alt} 로 정답표 만드는 중…`
    : `${why === 'quota' ? '분당 한도' : '서버가 바빠'} — ${sec}초 뒤 다시 시도`));
  if (!cls.form) cls.form = normForm(r.form);
  cls.formChecked = true;
  const f = formOf(cls);
  task.keys = task.keys || {};
  if (!task.keys[f]) {
    task.keys[f] = keyFromAI(task, r, cls.name, sm ? { k: sm.k.id, no: sm.sub.no } : null);
    onPhase && onPhase('학생 몇 명의 답을 비교해 문항 유형을 확인 중… (최대 1분)');
    // 유형 정하기는 덤: 1분 안에 못 하면(한도·다른 채점과 겹침) 건너뛰고 정답표부터 보여 준다(정답표 창에서 다시 할 수 있음)
    const ac = new AbortController(); const tm = setTimeout(() => ac.abort(), 60000);
    await classifyKey(task, task.keys[f], sm ? sm.k : cls, ac.signal).catch(e => { task.keys[f].typeErr = ac.signal.aborted ? '시간이 오래 걸려 건너뛰었어요' : e.message; });
    clearTimeout(tm);
  }
  save(); return task.keys[f];
}
// 반에서 골고루 학생 4명(처음·1/3·2/3·끝)을 읽어 문항마다 정답 구조(고정/학생 조건에 따라/열린 답)를 정한다
// 정답이 하나인 문항인데 반 학생 여럿(3명 이상, 틀린 학생의 40% 이상)이 같은 '오답'을 쓰면 정답이 학생마다 다를 수 있다
function qSuspect(task, cls) {
  const flags = {}; let n = 0;
  const norm = t => String(t || '').replace(/\[조건:[^\]]*\]/g, '').normalize('NFKC').replace(/[\s.,·:;()]/g, '').toLowerCase();
  task.criteria.forEach((c, i) => {
    const wrong = {}; let w = 0, key = null;
    for (const [no, s] of Object.entries(cls.students)) {
      if (!s.ai || !s.ai.answers) continue;
      key = keyFor(task, cls, Number(no)); if (!key || key.map !== 'order') continue;
      const q = (key.crit[i] || {}).qnos; const ka = (key.answers || []).filter(a => String(a.no).split(/[-(.\s]/)[0] === q);
      if (!ka.length || ka.some(a => a.type && a.type !== 'fixed')) continue;
      if (finalMet(task, s, i)) continue;
      const t = s.ai.answers.filter(a => String(a.no).split(/[-(.\s]/)[0] === q).map(a => norm(a.text)).join('|');
      if (!t || /답없음/.test(t)) continue;
      w++; wrong[t] = (wrong[t] || 0) + 1;
    }
    const top = Math.max(0, ...Object.values(wrong));
    if (top >= 3 && top >= w * 0.4) { flags[(key && key.crit[i] || {}).qnos] = `${top}명이 같은 답을 썼는데 모두 틀림으로 판단됐어요`; n++; }
  });
  cls.qflags = flags; return n;
}
async function classifyKey(task, key, cls, signal) {
  const subs = cls.subs.filter(x => !(cls.students[x.no] || {}).status);
  if (subs.length < 2) return;
  const idx = [...new Set([0, Math.floor(subs.length / 3), Math.floor(subs.length * 2 / 3), subs.length - 1])];
  const nos = (key.answers || []).map(a => ({ no: a.no, q: a.q || "" }));
  const samples = (await Promise.all(idx.map(async i => {
    const x = subs[i], s = cls.students[x.no];
    if (s && s.ai && s.ai.answers && s.ai.answers.length) return s.ai.answers; // 이미 읽은 학생은 다시 읽지 않음
    try { return ((await AI.read(await aiImages(cls, x), nos, signal)).answers || []).map(a => ({ no: String(a.no || '').replace(/번/g, '').trim(), text: String(a.text || '') })); } catch (e) { return null; }
  }))).filter(Boolean);
  if (samples.length < 2 || (signal && signal.aborted)) throw new Error(signal && signal.aborted ? '시간 초과' : '학생 답을 충분히 읽지 못했어요');
  const r = await AI.classify(task, key, samples, signal);
  (r.questions || []).forEach(q => {
    const a = (key.answers || []).find(x => x.no === String(q.no || '').replace(/번/g, '').trim()); if (!a) return;
    a.type = ['student', 'open'].includes(q.type) ? q.type : 'fixed'; a.rule = a.type === 'fixed' ? '' : (q.rule || ''); a.why = q.why || '';
  });
  key.typed = samples.length;
}
function needPrep(task, cls) { return !!task.criteria.length && !keyOf(task, cls); }
// AI 채점 전: 이 반의 시험지 형과 정답표가 없으면 만들고, 선생님이 아직 확인하지 않았으면 확인 창
function rotDone(cls, n) {
  rerender();
  if (n) toast(`${n}쪽을 돌렸어요.${cls.masks.length ? ' 이름 칸 가리기 위치를 다시 확인해 주세요.' : ''}`, 3000);
  else if (cls.masks.length) toast('이름 칸 가리기 위치를 다시 확인해 주세요.', 3000);
}
async function prepGrade(task, cls, then) {
  if (!keyOf(task, cls)) {
    if (jobFor('key:' + cls.id)) { toast('정답표를 만드는 중이에요. 다 되면 확인 창이 떠요.', 3000); return; }
    toast('오른쪽 아래에서 정답표를 만들어요. 그동안 다른 일을 해도 돼요.', 3500);
    keyJob(task, cls, then); return;
  }
  if (needOrient(cls)) { toast('오른쪽 아래에서 쪽 방향을 맞춘 뒤 채점을 시작해요.', 3000); if (await orientJob(cls)) prepGrade(task, cls, then); return; }
  const key = keyOf(task, cls);
  if (key && !key.checked) { keyModal(task, cls, then); return; }
  then();
}
// 정답표 확인·고치기: 왼쪽 시험지, 오른쪽 문항별 정답과 기준 ↔ 문항
function keyModal(task, cls, then, form) {
  const byForm = form != null;
  const key = byForm ? (task.keys || {})[form] : keyOf(task, cls);
  if (!key) { toast('아직 정답표가 없어요.'); return; }
  const smk = key.sample && findClass(key.sample.k).cls;
  const sm = smk && subOf(smk, key.sample.no) ? { k: smk, sub: subOf(smk, key.sample.no) } : sampleSub(task, cls);
  const pages = sm ? sm.sub.pages.map(pi => sm.k.pages[pi]) : [];
  const TY = { fixed: '정답 하나', student: '학생 조건에 따라', open: '열린 답' };
  const nonFixed = a => a.type && a.type !== 'fixed';
  const rowsFor = t => Math.min(8, Math.max(2, Math.ceil(String(t || '').length / 46) + (String(t || '').match(/\n/g) || []).length));
  const ansRow = (a, i) => `<div class="kr ${nonFixed(a) ? 'nf' : ''}">
    <div class="krh"><input class="in kno" data-kno="${i}" value="${esc(a.no)}" title="문항 이름(시험지 칸 이름)" placeholder="문항">
      <select class="in kty ${nonFixed(a) ? 'on' : ''}" title="이 문항의 정답 구조">${Object.entries(TY).map(([v, l]) => `<option value="${v}" ${(a.type || 'fixed') === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <span class="sp"></span><button class="ibtn" data-kdel="${i}" title="이 문항 지우기">${ic('trash')}</button></div>
    ${a.q ? `<div class="kq">${esc(a.q)}</div>` : ''}
    <textarea class="in kans" rows="${rowsFor(a.answer)}" data-kans="${i}" placeholder="${nonFixed(a) ? '예시 답(한 학생 것)' : '정답'}">${esc(a.answer)}</textarea>
    <div class="krw ${nonFixed(a) ? '' : 'hide'}"><span class="krl">${a.type === 'open' ? '꼭 들어갈 요소' : '판단 규칙'}</span><input class="in krule" value="${esc(a.rule || '')}" placeholder="${a.type === 'open' ? '예) 근거 1가지 이상, 자기 의견' : '예) 학생이 적은 조건·관찰에서 결론을 올바르게 끌어냈는지'}"></div>
    ${a.why ? `<div class="kwhy">${esc(a.why)}</div>` : ''}</div>`;
  const others = task.classes.filter(k => k !== cls && k.formChecked && formOf(k) === formOf(cls)).map(k => k.name);
  const kf = byForm ? form : formOf(cls);
  modal(`<h2>정답표 확인 <span class="pill">${kf ? esc(kf) + '형' : '형 표시 없음'}</span></h2>
    <div class="mapwrap">
      <div class="mapsheet">${pages.length ? `<div class="row" style="gap:4px;margin-bottom:6px">${pages.map((_, j) => `<button class="chip ${j ? '' : 'on'}" data-pg="${j}">${j + 1}쪽</button>`).join('')}<span class="small muted" style="margin-left:6px">${esc(sm.k.name)} ${sm.sub.no}번 답안지</span>
        <span class="sp"></span><span class="kzoom"><button class="ibtn" id="kzo" title="작게">−</button><button class="btn sm ghost" id="kzf" title="폭에 맞추기">100%</button><button class="ibtn" id="kzi" title="크게">+</button></span></div>
        <div class="mapimg"><img id="mapimg" alt=""></div>` : '<p class="muted small">답안지가 없어요.</p>'}</div>
      <div class="mapright">
        <div class="row ${byForm ? 'hide' : ''}" style="gap:6px"><span class="small muted">시험지 형</span><input class="in" id="kform" value="${esc(formOf(cls))}" style="width:64px" placeholder="예: C"><span class="small faint">${others.length ? `같은 형: ${esc(others.join(', '))}` : '형이 같은 반은 이 정답표를 함께 써요'}</span></div>
        <div class="sec-h" style="margin:12px 0 6px">문항별 정답 <span class="faint small" style="font-weight:400">AI 가 시험지를 풀어 만든 것 — 틀린 곳을 고쳐 주세요</span><span class="sp"></span><button class="lnk" id="ktype" type="button" title="지금 정답표는 그대로 두고, 학생 4명의 답을 비교해 문항마다 정답 구조(유형)만 다시 정해요">${ic('bot')}유형 자동으로 정하기</button><button class="lnk" id="kremake" type="button" style="margin-left:10px" title="문항지를 다시 읽어 정답·유형·판단 규칙을 처음부터 새로 만들어요">↻ 정답표 다시 만들기</button></div>
        ${key.typedBy !== 'sheet' && !key.typed ? `<div class="note small" style="margin:0 0 8px">이 정답표는 문항 유형을 정하지 않은 채 만들어졌어요(모두 '정답 하나'). <b>유형 자동으로 정하기</b>나 <b>정답표 다시 만들기</b>를 눌러 주세요.</div>` : ''}
        <p class="small ${key.answers.some(a => a.type && a.type !== 'fixed') ? 'muted' : 'faint'}" style="margin:0 0 6px">${key.typed ? `학생 ${key.typed}명의 답을 비교해 문항 유형을 정했어요${key.answers.some(a => a.type && a.type !== 'fixed') ? ' — <b>학생 조건에 따라·열린 답</b> 문항은 정답 대신 규칙으로 판단해요. 맞는지 확인해 주세요.' : '. 모두 정답이 하나인 문항이에요.'}` : '문항마다 정답 구조를 고를 수 있어요(학생마다 조건이 달라 정답이 다르면 \'학생 조건에 따라\').'}</p>
        <div class="ktb" id="ktb">${key.answers.map(ansRow).join('')}</div><button class="btn sm ghost" id="kadd">+ 문항</button>
        <div class="sec-h" style="margin:14px 0 6px">채점 기준 ↔ 문항 <span class="sp"></span><button class="lnk" id="kord" type="button">문항 순서대로 1:1</button></div>
        <p class="small ${key.map === 'order' ? 'faint' : 'muted'}" style="margin:0 0 6px">${key.map === 'order' ? `기준 ${task.criteria.length}개 = 문항 ${topNos(key).length}개라 순서대로 맞췄어요. 판단은 각 문항의 정답으로 하고, 기준 문장은 참고예요.` : key.map === 'teacher' ? '선생님이 정한 대응이에요.' : `기준 ${task.criteria.length}개, 문항 ${topNos(key).length}개라 AI 가 내용으로 짐작했어요. 맞는지 확인해 주세요.`}</p>
        <div class="maptb">${task.criteria.map((c, i) => `<div class="mr"><span class="mi">${i + 1}</span><span class="mt">${esc(c.text)}</span>
          <label class="mq"><span class="small faint">문항</span><input class="in" data-mi="${i}" value="${esc((key.crit[i] || {}).qnos || '')}" placeholder="예: 3" title="${esc((key.crit[i] || {}).qnos || '')}"></label></div>`).join('')}</div>
      </div>
    </div>
    <div class="foot"><button class="btn" data-act="close">닫기</button>${then ? '<button class="btn" id="kskip">확인 없이 채점</button>' : ''}<button class="btn primary" id="kok">${ic('check')}${then ? '확인하고 채점' : '확인함'}</button></div>`, true);
  $('#mbox').classList.add('kbox');
  // 정답 칸은 글이 길어지면 저절로 늘어난다
  const grow = t => { t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight + 2, 260) + 'px'; };
  $$('#mbox .kans').forEach(grow);
  $('#mbox').addEventListener('input', e => { if (e.target.matches('.kans')) grow(e.target); });
  const show = async j => { $$('#mbox [data-pg]').forEach(b => b.classList.toggle('on', Number(b.dataset.pg) === j)); const im = $('#mapimg'); if (im) im.src = await imgURL(pages[j].id); };
  if (pages.length) { $$('#mbox [data-pg]').forEach(b => b.onclick = () => show(Number(b.dataset.pg))); show(0); }
  // 시험지 크게 보기: + / − / 폭 맞춤, Ctrl+휠, 두 번 누르면 그 자리를 크게, 끌어서 옮기기
  const box = $('#mbox .mapimg'), im = $('#mapimg');
  if (box && im) {
    let z = 1;
    const setZ = (nz, cx, cy) => {
      nz = Math.max(1, Math.min(4, Math.round(nz * 100) / 100));
      const r = box.getBoundingClientRect(); const px = cx == null ? r.width / 2 : cx - r.left, py = cy == null ? r.height / 2 : cy - r.top;
      const fx = (box.scrollLeft + px) / (box.scrollWidth || 1), fy = (box.scrollTop + py) / (box.scrollHeight || 1);
      z = nz; im.style.width = (z * 100) + '%'; box.classList.toggle('zoomed', z > 1); $('#kzf').textContent = Math.round(z * 100) + '%';
      box.scrollLeft = fx * box.scrollWidth - px; box.scrollTop = fy * box.scrollHeight - py;
    };
    $('#kzi').onclick = () => setZ(z + 0.5); $('#kzo').onclick = () => setZ(z - 0.5); $('#kzf').onclick = () => setZ(1);
    box.addEventListener('wheel', e => { if (!e.ctrlKey) return; e.preventDefault(); setZ(z * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX, e.clientY); }, { passive: false });
    im.addEventListener('dblclick', e => setZ(z > 1 ? 1 : 2.2, e.clientX, e.clientY));
    let drag = null;
    box.addEventListener('mousedown', e => { if (z <= 1 || e.button) return; drag = { x: e.clientX, y: e.clientY, l: box.scrollLeft, t: box.scrollTop }; box.classList.add('drag'); e.preventDefault(); });
    window.addEventListener('mousemove', e => { if (!drag) return; box.scrollLeft = drag.l - (e.clientX - drag.x); box.scrollTop = drag.t - (e.clientY - drag.y); });
    window.addEventListener('mouseup', () => { drag = null; box.classList.remove('drag'); });
  }
  const collect = () => {
    const rows = $$('#ktb .kr').map(r => ({ no: $('.kno', r).value.replace(/번/g, '').trim(), answer: $('.kans', r).value.trim(), type: $('.kty', r) ? $('.kty', r).value : 'fixed', rule: $('.krule', r) ? $('.krule', r).value.trim() : '' })).filter(a => a.no || a.answer);
    key.answers = rows.map(a => Object.assign({ q: '' }, (key.answers.find(x => x.no === a.no) || {}), a));
    $$('#mbox [data-mi]').forEach(inp => { const i = Number(inp.dataset.mi); key.crit[i] = key.crit[i] || { qnos: '', guide: '' }; const v = inp.value.replace(/번/g, '').trim(); if (v !== key.crit[i].qnos) key.map = 'teacher'; key.crit[i].qnos = v; });
    const nf = normForm($('#kform').value);
    if (!byForm && nf !== formOf(cls)) {
      const of = formOf(cls); task.keys = task.keys || {};
      if (!task.keys[nf]) task.keys[nf] = key;
      cls.form = nf;
      if (!task.classes.some(k => k.formChecked && formOf(k) === of)) delete task.keys[of];
    }
    save();
  };
  $('#kord').onclick = () => {
    collect(); const tops = topNos(key);
    if (tops.length !== task.criteria.length) { toast(`문항 ${tops.length}개, 기준 ${task.criteria.length}개라 순서대로 맞출 수 없어요. 번호를 직접 적어 주세요.`, 4000); return; }
    $$('#mbox [data-mi]').forEach(inp => { inp.value = tops[Number(inp.dataset.mi)]; }); collect(); key.map = 'order'; save(); toast('순서대로 맞췄어요.');
  };
  $('#kadd').onclick = () => { $('#ktb').insertAdjacentHTML('beforeend', ansRow({ no: '', answer: '' }, $$('#ktb .kr').length)); };
  $('#ktype').onclick = async () => {
    const b = $('#ktype'); collect(); b.disabled = true; b.textContent = '학생 답 비교 중…';
    try { await classifyKey(task, key, sm ? sm.k : cls); save(); toast(`학생 ${key.typed || 0}명의 답을 비교해 유형을 정했어요.`); keyModal(task, cls, then, form); }
    catch (e) { toast('유형을 정하지 못했어요: ' + e.message, 4500); b.disabled = false; b.textContent = '유형 자동으로 정하기'; }
  };
  $('#kremake').onclick = () => {
    const kf2 = byForm ? form : formOf(cls);
    const share = task.classes.filter(k => k.formChecked && formOf(k) === kf2).map(k => k.name);
    if (!confirm(`문항지를 다시 읽어 정답표를 새로 만들까요?${share.length > 1 ? `
(같은 형을 쓰는 ${share.join(', ')} 모두 새 정답표를 써요)` : ''}
고쳐 둔 내용은 사라지지만 Ctrl+Z 로 되돌릴 수 있어요.`)) return;
    snap('정답표 다시 만들기');
    delete task.keys[kf2]; save(); closeModal(true);
    const tcls = (key.sample && findClass(key.sample.k).cls) || cls;
    keyJob(task, tcls, then || (() => rerender()));
    toast('정답표를 새로 만드는 중이에요. 오른쪽 아래에서 볼 수 있어요.', 3000);
  };
  $('#ktb').onchange = e => { const t = e.target.closest('.kty'); if (!t) return; const r = t.closest('.kr'); const ru = $('.krule', r); ru.closest('.krw').classList.toggle('hide', t.value === 'fixed'); $('.krl', r).textContent = t.value === 'open' ? '꼭 들어갈 요소' : '판단 규칙'; t.classList.toggle('on', t.value !== 'fixed'); r.classList.toggle('nf', t.value !== 'fixed'); ru.placeholder = t.value === 'open' ? '꼭 들어갈 요소' : '판단 규칙: 학생이 적은 조건·관찰에서 결론을 어떻게 끌어내면 맞는지'; if (t.value !== 'fixed') ru.focus(); };
  $('#ktb').onclick = e => { const d = e.target.closest('[data-kdel]'); if (d) d.closest('.kr').remove(); };
  $('#kok').onclick = () => { collect(); (byForm ? key : (keyOf(task, cls) || key)).checked = true; save(); closeModal(true); if (then) then(); else { rerender(); toast('정답표를 확인했어요. 다음 AI 채점부터 적용돼요.'); } };
  if (then) $('#kskip').onclick = () => { collect(); closeModal(true); then(); };
}
// 근거 확인: 인용이 학생 답에 실제로 있는지(띄어쓰기·문장부호 무시, 두 글자 묶음 70% 이상)
function normTxt(t) { return String(t || '').normalize('NFKC').replace(/[\s.,·:;'"“”‘’()\[\]{}!?~…⋯\-]/g, '').toLowerCase(); }
function found(q, all) {
  const a = normTxt(all), b = normTxt(q); if (!b) return true; if (a.includes(b)) return true;
  const bg = x => { const o = new Set(); for (let i = 0; i < x.length - 1; i++) o.add(x.slice(i, i + 2)); return o; };
  const A = bg(a), B = bg(b); let hit = 0; B.forEach(x => { if (A.has(x)) hit++; });
  return B.size ? hit / B.size >= 0.7 : true;
}
// AI 채점 = 읽기(그림) → 판단(글, 두 번). 판단이 서로 다르거나 인용이 답안에 없으면 '애매'
async function runAIGrade(task, cls, no, signal) {
  const sub = subOf(cls, no); if (!sub) throw new Error('답안이 없습니다.');
  const s = stu(cls, no);
  // 그림 답을 '(그림 생략)'으로만 옮긴 학생은 다시 읽는다(그림을 말로 옮기도록 바뀜)
  const pic = s.ai && (s.ai.answers || []).some(x => /^\(그림(\s*생략)?\)\s*$/.test(String(x.text || '').trim()));
  if (cls._reuse && cls._reuse.has(no) && s.ai && s.ai.answers && s.ai.answers.length && !pic) {
    cls._reuse.delete(no);
    await judgeInto(task, cls, no, s.ai.answers, signal, { blank: s.ai.blank, unreadable: s.ai.unreadable }); await autoSeteuk(task, cls, no, signal); return;
  }
  const hint = keyFor(task, cls, no) || { answers: [] };
  const imgs = await aiImages(cls, sub);
  const qs = hint.answers.map(a => ({ no: a.no, q: a.q || '' }));
  const rd = await AI.read(imgs, qs, signal);
  let answers = (rd.answers || []).map(a => ({ no: String(a.no || '').replace(/번/g, '').trim(), text: String(a.text || '') }));
  // 정답표 문항 가운데 답이 하나도 안 붙은 것이 있으면 그 문항만 다시 찾는다(긴 활동지에서 칸을 건너뛰는 일 막기)
  const has = q => answers.some(a => AI.sameQ(a.no, q) && a.text.trim() && !/^\(답 없음\)$/.test(a.text.trim()));
  const miss = qs.filter(x => !has(x.no)).map(x => x.no);
  if (miss.length && !rd.blank && answers.length) {
    try {
      const r2 = await AI.read(imgs, qs, signal, { only: miss });
      (r2.answers || []).forEach(a => { const no = String(a.no || '').trim(), t = String(a.text || ''); if (miss.includes(no) && t.trim() && !/^\(답 없음\)$/.test(t.trim())) answers.push({ no, text: t }); });
    } catch (e) { if (e.name === 'AbortError') throw e; }
  }
  if (s.formBy !== 'teacher') {
    const rf = normForm(rd.form), base = keyOf(task, cls);
    s.form = rf && !(formOf(cls) === '' && base && !(task.keys || {})[rf] && !qMismatch(base, answers)) ? rf : formOf(cls);
  }
  const f = stuForm(cls, no);
  if (!(task.keys || {})[f]) await keyForForm(task, cls, no, f);
  const key = keyFor(task, cls, no);
  s.formWarn = key && f === formOf(cls) && qMismatch(key, answers) ? '문항 번호가 정답표와 많이 달라요 — 다른 시험지인지 확인해 주세요' : '';
  await judgeInto(task, cls, no, answers, signal, { blank: !!rd.blank, unreadable: !!rd.unreadable });
  await autoSeteuk(task, cls, no, signal);
}
// 세특 칸이 비었거나 AI 가 쓴 그대로면(선생님이 고치지 않았으면) 채점과 함께 세특도 쓴다
async function autoSeteuk(task, cls, no, signal) {
  const s = stu(cls, no);
  if (s.special != null || !s.ai) return;
  const mine = s.seteuk && s.seteuk !== s.seteukAI; // 선생님이 고친 세특은 건드리지 않음
  if (mine) return;
  const why = noSeteukBasis(task, s);
  if (why) { if (s.seteuk === s.seteukAI) { s.seteuk = ''; s.seteukAI = ''; } s.seteukFrom = 'none'; s.seteukStale = false; save(); return; }
  if (s.seteuk && s.seteukFrom === 'draft' && !s.seteukStale) return; // 초안이 이미 들어감
  try { await runSeteuk(task, cls, no, signal); } catch (e) { if (e.name === 'AbortError') throw e; }
}
async function judgeInto(task, cls, no, answers, signal, extra = {}) {
  const key = keyFor(task, cls, no) || { answers: [], crit: [] };
  const P = AI.plan();
  task._range = rangeFor(task);
  const [j1, j2] = await Promise.all([AI.judge(task, key, answers, signal, P.judge), P.judge2 ? AI.judge(task, key, answers, signal, Object.assign({ noDraft: true }, P.judge2)).catch(() => null) : null]);
  const all = answers.map(a => a.text).join(' ');
  const crit = (j1.criteria || []).map(c => {
    const idx = Number(c.index); const o = j2 && (j2.criteria || []).find(x => Number(x.index) === idx);
    const ev = c.evidence || '';
    const why = [];
    if (o && !!o.met !== !!c.met) why.push('두 번 판단이 달라요');
    if (ev && !found(ev, all)) why.push('인용한 근거가 답안에서 확인되지 않아요');
    return { index: idx, met: !!c.met, points: Number(c.points) || 0, evidence: ev, reason: c.reason || '', unsure: why.join(' · ') };
  });
  const s = stu(cls, no);
  const before = task.criteria.map((c, i) => finalMet(task, s, i)).join(); // 이전 최종 판단(손대지 않았으면 이전 AI 판단)
  s.ai = { transcript: answers.map(a => `${a.no}. ${a.text}`).join('\n'), answers, criteria: crit, feedback: j1.feedback || '', observation: j1.observation || '', obsQuotes: j1.obsQuotes || [], strengths: j1.strengths || '',
    blank: !!extra.blank, unreadable: !!extra.unreadable, at: Date.now(), model: AI.isMock() ? '모의' : P.judge.model, strict: task.strict || '보통', form: stuForm(cls, no) };
  if (s.regrade || (!s.touched && s.special == null && s.override == null)) { applyAI(task, s); s.creason = null; }
  delete s.regrade;
  if (s.seteuk && before !== task.criteria.map((c, i) => finalMet(task, s, i)).join()) s.seteukStale = true;
  if ((!s.seteuk || (s.seteuk === s.seteukAI && s.seteukFrom === 'draft')) && !noSeteukBasis(task, s)) {
    let rng = rangeFor(task); if (levelOf(task, s) === '하') rng = [Math.min(Math.round(rng[1] * 0.4), rng[0]), rng[1]];
    const ok = draftOK(task, s, rng);
    if (ok) { s.seteuk = ok.text; s.seteukAI = ok.text; s.seteukFrom = 'draft'; s.seteukStale = false; }
  }
  if (!s.feedback && j1.feedback) s.feedback = j1.feedback;
  save();
}

// 학생이 답안에 실제로 쓴 글(답 없음·빈칸·그림 생략 빼고)의 길이
function writtenLen(s) {
  if (!s || !s.ai) return 0;
  return (s.ai.answers || []).map(a => String(a.text || '').replace(/\[조건:[^\]]*\]/g, '').replace(/\((답\s*없음|그림(\s*생략)?)\)|□/g, '').replace(/\s/g, '')).join('').length;
}
// 세특을 쓸 근거가 없는 학생(백지·거의 빈칸, 맞은 기준 없음)
function noSeteukBasis(task, s) {
  if (!s || !s.ai) return '';
  if (s.ai.blank || writtenLen(s) < 15) return '답안이 비어 있어 세특을 쓰지 않았어요.';
  if (!task.criteria.some((c, i) => finalMet(task, s, i))) return '맞은 기준이 없어 세특을 쓰지 않았어요.';
  return '';
}
// 선생님이 AI 판단을 바꾼 기준이 있는지
// 세특 길이: 과목에 정해 두었으면 그것, 아니면 설정값
function rangeFor(task) {
  const d = App.settings(); const c = task && task.id ? (findTask(task.id) || {}).course : null;
  return [Number(c && c.byteMin) || d.byteMin, Number(c && c.byteMax) || d.byteMax];
}
function teacherChanged(task, s) { return !!(s.ai && s.touched && task.criteria.some((c, i) => { const a = s.ai.criteria.find(x => x.index === i + 1); return a && !!a.met !== finalMet(task, s, i); })); }
// 채점 때 함께 쓴 세특 초안을 그대로 쓸 수 있는지(판단이 그대로이고, 분량·금지어·근거가 맞을 때)
// 뜻이 바뀌지 않는 기호만 고쳐 둔다(가운뎃점 → 쉼표, 물결표 → 하이픈, 따옴표는 지움). 문항 기호(㉠ 등)는 AI 가 풀어 쓰게 한다
function tidySeteuk(t) {
  return String(t || '').replace(/\s*[·ㆍ]\s*/g, ', ').replace(/\s*[~∼〜]\s*/g, '-').replace(/[‘’“”"'「」『』]/g, '').replace(/\s+([.,])/g, '$1').replace(/ {2,}/g, ' ').trim();
}
function draftOK(task, s, rng) {
  const d = s.ai && tidySeteuk(String(s.ai.observation || '').replace(/\s+/g, ' ').trim());
  if (!d || teacherChanged(task, s) || s.special != null || s.override != null || s.memo) return null;
  if (s.feedback && s.feedback !== s.ai.feedback) return null; // 선생님이 고친 피드백이 있으면 새로 쓴다
  const b = App.bytes(d); if (b < rng[0] * 0.9 || b > rng[1] + 15) return null;
  if (lint(d, task).length) return null;
  if (!/에서는/.test(d.slice(0, 40))) return null;
  const all = s.ai.transcript || '';
  if ((s.ai.obsQuotes || []).some(q => q && !found(q, all))) return null;
  return { text: d, b };
}
async function runSeteuk(task, cls, no, signal) {
  const s = stu(cls, no);
  const why = noSeteukBasis(task, s);
  if (why && !s.memo) { s.seteuk = ''; s.seteukAI = ''; s.seteukFrom = 'none'; s.seteukStale = false; save(); return { text: '', b: 0, dist: 0, none: why }; }
  let rng = rangeFor(task);
  if (levelOf(task, s) === '하') rng = [Math.min(Math.round(rng[1] * 0.4), rng[0]), rng[1], 'low'];
  const ok = draftOK(task, s, rng);
  if (ok) { s.seteuk = ok.text; s.seteukAI = ok.text; s.seteukStale = false; s.seteukFrom = 'draft'; save(); return { text: ok.text, b: ok.b, dist: 0, draft: true }; }
  const info = seteukInfo(task, s, cls, no);
  const styles = Style.pick(task, 3);
  let best = null, prev = null, unsupported = [], fix = [];
  const all = (s.ai && s.ai.transcript) || '';
  for (let k = 0; k < 3; k++) { if (k === 2 && !(best && (best.b > rng[1] || best.lint))) break; // 세 번째는 너무 길거나 규칙에 어긋날 때만
    const r = await AI.seteuk(task, info, rng, prev, signal, styles, Object.assign(unsupported.length ? { unsupported } : {}, fix.length ? { fix } : {}));
    const text = tidySeteuk(String(r.text || '').replace(/\s+/g, ' ').trim());
    const lw = text ? lint(text, task) : [];
    const b = App.bytes(text);
    const dist = b > rng[1] ? b - rng[1] : b < rng[0] ? rng[0] - b : 0;
    // 문장마다 댄 근거 구절이 학생 답안에 실제로 있는지
    const quotes = (r.quotes || []).filter(Boolean);
    const src = (all + ' ' + (s.memo || '')).trim(); // 학생 답 + 교사 메모가 근거
    const bad = src ? quotes.filter(q => !/교사|메모/.test(q) && !found(q, src)) : (text ? [text] : []);
    if (text && !quotes.length && all) bad.push('(근거 구절 없음)');
    const score = dist + bad.length * 1000 + lw.length * 500;
    if (!best || score < best.score) best = { text, b, dist, bad, score, lint: lw.length };
    fix = lw.map(x => '- ' + x);
    if (bad.length || lw.length) { unsupported = bad.map(q => '- ' + q); prev = { text, bytes: b }; continue; }
    if (dist <= Math.round(rng[1] * 0.1) && b <= rng[1] + 15) { best = { text, b, dist }; break; } // 거의 맞으면 다시 쓰지 않음(토큰 아끼기)
    if (!dist) break;
    prev = { text, bytes: b };
  }
  s.seteuk = best.text; s.seteukAI = best.text; s.seteukStale = false; s.seteukFrom = 'write'; save();
  return best;
}

/* ================= 한꺼번에 ================= */
// 한꺼번에 하는 일은 화면 오른쪽 아래 작은 판에서 뒤로 돌린다 — 그동안 다른 반·학생을 보고 채점해도 된다
const JOBS = [];
function jobFor(key) { return JOBS.find(j => j.key === key && !j.done); }
// 도는 중인 작업을 적어 두었다가, 창을 닫아 멈췄으면 다음에 열 때 '이어서 하기'를 보여 준다
const PEND = 'aigrader-jobs';
function pendGet() { try { return JSON.parse(localStorage.getItem(PEND) || '[]'); } catch (e) { return []; } }
function pendSet(a) { try { localStorage.setItem(PEND, JSON.stringify(a)); } catch (e) {} }
function pendAdd(j) { if (!j.kind) return; pendSet(pendGet().filter(x => x.key !== j.key).concat({ key: j.key, kind: j.kind, clsId: j.clsId, title: j.title, at: Date.now() })); }
function pendDel(key) { pendSet(pendGet().filter(x => x.key !== key)); }
function leftFor(p) {
  const { task, cls } = findClass(p.clsId); if (!cls) return 0;
  if (Array.isArray(p.left)) return p.left.length;
  let n = 0;
  for (let no = 1; no <= cls.size; no++) {
    const st = statusOf(cls, no), s = cls.students[no];
    if (p.kind === 'grade' ? st === '채점 전' : (s && !s.seteuk && (st === '채점 완료' || st === 'AI 채점'))) n++;
  }
  return n;
}
function resumeJobs() {
  const list = pendGet().filter(p => findClass(p.clsId).cls && leftFor(p) > 0);
  pendSet(list);
  list.forEach(p => {
    if (JOBS.some(j => j.key === p.key)) return;
    JOBS.push({ id: uid(), key: p.key, title: p.title.replace(/ — \d+명$/, ''), resume: p, left: leftFor(p), done: true, ok: 0, fail: 0, log: [], total: 0 });
  });
  renderJobs();
  // 한도를 기다리던 작업은 앱을 다시 열면 저절로 이어서(키가 있을 때)
  if ((App.settings().apiKey || '').trim()) setTimeout(() => {
    JOBS.filter(x => x.resume && x.resume.wait).forEach(x => { toast(`${x.title}: 한도 대기 중이던 작업을 이어서 해요.`, 3500); ACT.jobresume({ dataset: { j: x.id } }); });
  }, 4000);
}
function renderJobs() {
  let box = $('#jobs');
  if (!box) { box = document.createElement('div'); box.id = 'jobs'; document.body.appendChild(box); }
  box.innerHTML = JOBS.map(j => {
    if (j.resume) return `<div class="job jresume">
      <div class="jh"><b>${esc(j.title)}</b><span class="sp"></span><button class="ibtn" data-act="jobclose" data-j="${j.id}" title="닫기">✕</button></div>
      <div class="jm">${j.resume.spend ? `이번 달 지출 한도로 멈춤 · ${spendRetry()} 이후 다시 시도하세요(지출 한도를 올리거나 무료 키로 바꾸면 바로 가능)` : j.resume.wait ? '한도를 기다리다 창이 닫혔어요' : '지난번에 창을 닫아 멈췄습니다'} · 남은 ${j.left}명</div>
      <div class="row" style="gap:6px"><button class="btn sm primary" data-act="jobresume" data-j="${j.id}">이어서 하기</button>
        <a class="btn sm" href="#/k/${j.resume.clsId}">반 화면</a></div></div>`;
    const n = j.ok + j.fail, pct = j.total ? Math.round(n / j.total * 100) : 0;
    const head = j.done && j.doneMsg ? j.doneMsg : j.done ? (j.stopped ? '멈춤' : '끝') + ` — 성공 ${j.ok}, 실패 ${j.fail}`
      : j.phase || `${n}/${j.total}명 · 성공 ${j.ok}${j.fail ? ', 실패 ' + j.fail : ''}`;
    if (j.one) return `<div class="job${j.done ? ' done' : ''}">
      <div class="jh"><span class="spin${j.done ? ' hide' : ''}"></span><b>${esc(j.title)}</b><span class="sp"></span>${j.done ? `<button class="ibtn" data-act="jobclose" data-j="${j.id}" title="닫기">✕</button>` : j.waitKind ? `<button class="btn sm" data-act="jobstop" data-j="${j.id}">멈추기</button>` : ''}</div>
      <div class="jm">${esc(head)}${!j.done && j.el > 5 ? ` <span class="faint">· ${j.el >= 60 ? Math.floor(j.el / 60) + '분 ' : ''}${j.el % 60}초째</span>` : ''}${j.where && location.hash !== j.where ? ` · <a href="${j.where}">반 화면</a>` : ''}</div>
      ${j.done ? (j.onBtn ? `<div class="row" style="gap:6px;margin-top:6px"><button class="btn sm primary" data-act="jobbtn" data-j="${j.id}">${esc(j.btnLabel || '열기')}</button></div>` : '') : '<div class="prog indet"><i></i></div>'}</div>`;
    return `<div class="job${j.done ? ' done' : ''}">
      <div class="jh"><span class="spin${j.done ? ' hide' : ''}"></span><b>${esc(j.title)}</b><span class="sp"></span>
        <button class="ibtn" data-act="jobtoggle" data-j="${j.id}" title="기록 보기">${j.open ? '▾' : '▸'}</button>
        ${j.done ? `<button class="ibtn" data-act="jobclose" data-j="${j.id}" title="닫기">✕</button>`
          : `<button class="btn sm" data-act="jobstop" data-j="${j.id}">멈추기</button>`}</div>
      <div class="jm">${esc(head)}${!j.done && j.el > 5 ? ` <span class="faint">· ${j.el >= 60 ? Math.floor(j.el / 60) + '분 ' : ''}${j.el % 60}초째</span>` : ''}${j.where && location.hash !== j.where ? ` · <a href="${j.where}">반 화면</a>` : ''}</div>
      <div class="prog"><i style="width:${j.done ? 100 : pct}%"></i></div>
      ${j.open ? `<div class="jl">${j.log.slice(-40).map(esc).join('<br>') || '…'}</div>` : ''}</div>`;
  }).join('');
  const jl = box.querySelector('.jl'); if (jl) jl.scrollTop = jl.scrollHeight;
}
window.addEventListener('hashchange', () => setTimeout(renderJobs, 0));
// 보고 있는 화면이 그 반 목록이면 조용히 새로 그린다(입력 중이거나 창이 떠 있으면 건드리지 않음)
function softRefresh(clsId, no) {
  const a = document.activeElement;
  if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) return;
  if (!$('#modal').classList.contains('hide')) return;
  const h = location.hash;
  if (h === '#/k/' + clsId || h === '' || h === '#/' || h.startsWith('#/t/') || h.startsWith('#/c/')) rerender();
  // 채점 화면: 지금 보고 있는 그 학생의 AI 결과가 막 들어왔을 때만
  else if (no != null && h === '#/g/' + clsId + '/' + no) rerender();
}
// 한 번에 끝나는 일(쪽 방향, 정답표 만들기)을 뒤에서. 화면은 막지 않는다
function bgJob(o) {
  const cur = jobFor(o.key); if (cur) return cur.promise;
  const j = { id: uid(), key: o.key, title: o.title, total: 0, ok: 0, fail: 0, log: [], done: false, open: false, where: o.where || '', phase: o.phase || '준비 중…', ctl: new AbortController(), one: true };
  JOBS.push(j); BUSY++; renderJobs();
  const t0 = Date.now(), tk = setInterval(() => { if (j.done) { clearInterval(tk); return; } j.el = Math.round((Date.now() - t0) / 1000); renderJobs(); }, 1000);
  j.promise = (async () => {
    try { for (let tryN = 0; ; tryN++) {
      try { await o.run(j); break; }
      catch (e) {
        const kind = quotaKind(e.message);
        if (kind && tryN < 6 && !j.ctl.signal.aborted) { j.left = []; await waitQuota(j, kind); if (!j.ctl.signal.aborted) continue; } // 한도면 기다렸다 다시
        j.fail = 1; j.doneMsg = '못 했어요: ' + e.message; toast(`${o.title}: ${e.message}`, 5000); break;
      }
    } }
    finally {
      BUSY--; j.done = true; j.phase = ''; renderJobs();
      if (!j.fail && !j.onBtn) setTimeout(() => { const k = JOBS.indexOf(j); if (k >= 0) { JOBS.splice(k, 1); renderJobs(); } }, 15000);
    }
    return !j.fail;
  })();
  return j.promise;
}
const needOrient = cls => !cls.oriented && !(cls.masks || []).length && cls.pages.some(p => !p.oc && !p.skip) && !!(App.settings().apiKey || '').trim();
function orientJob(cls) {
  return bgJob({ key: 'orient:' + cls.id, title: `${(findClass(cls.id).task || {}).name || ''} · ${cls.name} · 쪽 방향`, where: `#/k/${cls.id}/pages`, phase: '쪽 방향 확인 중…', run: async j => {
    const n = await autoOrient(cls, m => { j.phase = m; renderJobs(); });
    cls.oriented = true; save();
    j.doneMsg = n ? `${n}쪽을 바로 세웠어요` : '모두 바른 방향이에요';
    softRefresh(cls.id); if (location.hash === `#/k/${cls.id}/pages` && $('#modal').classList.contains('hide')) rerender();
    if (n) toast(`${cls.name}: ${n}쪽의 방향을 바로 세웠어요. 틀린 쪽은 ↻ 로 돌리세요.${cls.masks.length ? ' 이름 칸 가리기 위치도 확인해 주세요.' : ''}`, 4500);
  } });
}
// 시험지 형·정답표: 뒤에서 만들고, 다 되면 그 반을 보고 있으면 확인 창, 아니면 작업 칸의 '확인하기'
function keyJob(task, cls, then) {
  return bgJob({ key: 'key:' + cls.id, title: `${task.name} · ${cls.name} · 정답표`, where: `#/k/${cls.id}`, phase: '시험지 형과 정답표 만드는 중… (30초 안팎)', run: async j => {
    const oj = jobFor('orient:' + cls.id);
    if (oj) { j.phase = '쪽 방향을 맞추는 중이라 기다려요…'; renderJobs(); await oj.promise; }
    else if (needOrient(cls)) { j.phase = '쪽 방향 확인 중…'; renderJobs(); await autoOrient(cls, m => { j.phase = m; renderJobs(); }).catch(() => 0); cls.oriented = true; }
    j.phase = '시험지 형과 정답표 만드는 중… (30초 안팎)'; renderJobs();
    const had = new Set(Object.keys(task.keys || {}));
    const t0 = Date.now(); const key = await makeKeyFor(task, cls, m => { j.phase = m; renderJobs(); });
    if (had.has(formOf(cls)) && key && key.checked) { // 이미 확인한 정답표를 다시 씀 → 바로 이어서
      j.doneMsg = `${formOf(cls) ? formOf(cls) + '형' : '같은 시험지'} 정답표를 그대로 써요`; toast(`${cls.name}: ${j.doneMsg}`, 3000);
      if (then) then(); return;
    }
    j.doneMsg = `${Math.round((Date.now() - t0) / 1000)}초 만에 만들었어요 — 확인해 주세요`;
    if (then !== false) {
      j.onBtn = () => { const k = JOBS.indexOf(j); if (k >= 0) JOBS.splice(k, 1); renderJobs(); keyModal(task, cls, then || (() => rerender())); };
      j.btnLabel = '정답표 확인';
      const here = location.hash.startsWith('#/k/' + cls.id) || location.hash.startsWith('#/g/' + cls.id + '/');
      if (here && $('#modal').classList.contains('hide')) j.onBtn();
      else toast(`${cls.name} 정답표를 만들었어요. 오른쪽 아래 '정답표 확인'을 눌러 주세요.`, 5000);
    }
  } });
}
function spendRetry() {
  const at = AI.resetAt(), now = new Date();
  const m = now.getMonth() + 2 > 12 ? 1 : now.getMonth() + 2;
  return `${m}월 1일 ${at.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })}`;
}
// 한도 오류의 종류: minute(분당) · day(하루) · spend(월 지출 한도) · null(한도 아님)
function quotaKind(msg) {
  msg = String(msg || '');
  if (/지출 한도|spending cap/i.test(msg)) return 'spend';
  if (/오늘|하루|daily|per day/i.test(msg) && /한도|quota|limit/i.test(msg)) return 'day';
  if (/한도|quota|rate limit|429|RESOURCE_EXHAUSTED/i.test(msg)) return 'minute';
  return null;
}
// 한도가 풀릴 때까지 기다린다(분당 1분, 하루·월 한도는 5분마다 다시 시도). 멈추기를 누르면 그만
async function waitQuota(j, kind) {
  if (kind === 'day' && AI.anyLeft()) kind = 'minute'; // 한 모델만 하루 한도 → 다른 모델로 곧 다시
  const until = kind === 'minute' ? Date.now() + 65000 : kind === 'day' ? AI.resetAt().getTime() + 30000 : Date.now() + 5 * 60000;
  const what = kind === 'minute' ? '분당 한도' : kind === 'day' ? `하루 한도(${AI.resetAt().toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })}에 다시 채워짐)` : '이번 달 지출 한도';
  j.waitKind = kind;
  await new Promise(res => {
    const tick = () => {
      if (j.ctl.signal.aborted) { clearInterval(t); res(); return; }
      const left = Math.max(0, until - Date.now()), mm = Math.floor(left / 60000), ss = Math.round(left % 60000 / 1000);
      const hh = Math.floor(mm / 60);
      j.phase = `⏳ ${what} — ${hh ? hh + '시간 ' + (mm % 60) + '분' : (mm ? mm + '분 ' : '') + ss + '초'} 뒤 저절로 다시 시도해요 (성공 ${j.ok} · 남은 ${j.left.length}명)`;
      renderJobs();
      if (!left) { clearInterval(t); res(); }
    };
    const t = setInterval(tick, 1000); tick();
  });
  j.phase = ''; j.waitKind = null; renderJobs();
}
// 남은 학생을 적어 둔다(창을 닫았다 열어도 그 학생부터 이어서)
function pendLeft(j, wait) {
  if (!j.kind) return;
  const a = pendGet(); const p = a.find(x => x.key === j.key); if (!p) return;
  p.left = (j.left || []).slice(); if (wait != null) p.wait = !!wait;
  pendSet(a);
}
async function runBatch(title, items, fn, opt = {}) {
  const j = { id: uid(), key: opt.key || title, title, total: items.length, ok: 0, fail: 0, log: [], done: false, stopped: false,
    open: false, ctl: new AbortController(), where: opt.where || '', phase: '' };
  j.kind = opt.kind; j.clsId = opt.clsId;
  JOBS.push(j); BUSY++; pendAdd(j); renderJobs();
  toast('오른쪽 아래에서 진행합니다. 그동안 다른 화면에서 일해도 됩니다.', 3000);
  try {
    if (opt.pre) { j.phase = opt.preMsg || '준비 중…'; renderJobs(); await opt.pre(j); j.phase = ''; renderJobs(); }
    const q = items.slice(); j.left = q;
    let waiting = null; // 한도 대기 중이면 두 일꾼이 함께 기다린다
    const worker = async () => {
      while (q.length && !j.ctl.signal.aborted) {
        if (waiting) { await waiting; continue; }
        const it = q.shift(); pendLeft(j);
        try { const m = await fn(it, j.ctl.signal); j.ok++; j.log.push(`${it}번 완료${m ? ' — ' + m : ''}`); }
        catch (e) {
          if (e.name === 'AbortError') break;
          const kind = quotaKind(e.message);
          if (kind === 'spend') { // 이번 달엔 기다려도 안 풀림 → 멈추고 다시 할 때를 알려 줌
            q.unshift(it); pendLeft(j, false); j.spend = true; j.log.push(`${it}번에서 멈춤: 이번 달 지출 한도`); j.ctl.abort(); break;
          }
          if (kind) { // 한도: 그 학생을 다시 맨 앞에 두고 기다렸다가 이어서
            q.unshift(it); pendLeft(j, true);
            if (!waiting) { j.log.push(`${it}번에서 한도 대기: ${e.message}`); waiting = waitQuota(j, kind).finally(() => { waiting = null; pendLeft(j, false); }); }
            await waiting; continue;
          }
          j.fail++; j.log.push(`${it}번 실패: ${e.message}`); if (/키|모델/.test(e.message)) j.ctl.abort();
        }
        renderJobs(); if (opt.clsId) softRefresh(opt.clsId, it);
      }
    };
    await Promise.all([worker(), worker()]);
  } catch (e) { j.log.push('멈춤: ' + e.message); j.ctl.abort(); }
  BUSY--;
  j.done = true; j.stopped = j.ctl.signal.aborted; j.phase = ''; save(true);
  if (j.spend && j.left && j.left.length) { // 남은 학생을 '이어서 하기' 카드로 남긴다
    const p = pendGet().find(x => x.key === j.key);
    if (p) { p.spend = true; pendSet(pendGet().map(x => x.key === j.key ? p : x)); const k = JOBS.indexOf(j); if (k >= 0) JOBS.splice(k, 1, { id: uid(), key: p.key, title: p.title.replace(/ — \d+명$/, ''), resume: p, left: j.left.length, done: true, ok: 0, fail: 0, log: [], total: 0 }); }
    { renderJobs(); if (opt.clsId) softRefresh(opt.clsId); toast(`이번 달 지출 한도에 닿아 멈췄어요. ${spendRetry()} 이후 다시 시도해 주세요(남은 ${j.left.length}명은 '이어서 하기').`, 9000); return; }
  }
  pendDel(j.key); renderJobs();
  if (opt.clsId) softRefresh(opt.clsId);
  toast(`${title}: ${j.stopped ? '멈춤' : '끝'} — 성공 ${j.ok}, 실패 ${j.fail}`, 4000);
  // 실패 없이 끝난 판은 1분 뒤 저절로 치운다
  if (!j.fail) setTimeout(() => { const k = JOBS.indexOf(j); if (k >= 0 && !j.open) { JOBS.splice(k, 1); renderJobs(); } }, 60000);
}

/* ================= 반 종합(모든 수행평가 점수 · 세특) ================= */
const SET_MAX = 1500; // 과목 세특 한도(바이트)
const oneLine = t => String(t || '').replace(/\s*\n+\s*/g, ' ').trim();
// 세특을 써야 하는데 아직 없는 학생인지(백지·특수 점수처럼 쓸 근거가 없으면 제외)
function needSeteuk(task, cls, no) {
  const st = statusOf(cls, no), s = cls.students[no];
  if (st !== 'AI 채점' && st !== '채점 완료') return false;
  return !(s && (s.seteuk || s.special != null || (s.ai && noSeteukBasis(task, s))));
}
// ── 나이스 영역 하나 = 수행평가 묶음. 한 수행평가를 활동형·논술형처럼 나눠 채점했으면(splitFrom 이 같음) 다시 더한다
const nkey = v => String(v || '').replace(/\([^()]*\)\s*$/, '').replace(/[\s·.,_\-]/g, '');
const tkey = v => String(v || '').replace(/\s/g, '');
const partName = t => (t.name.match(/\(([^()]*)\)\s*$/) || [])[1] || t.name;
function groupOf(course, t) {
  if (!course || !t.splitFrom) return [t];
  const g = course.tasks.filter(x => x.splitFrom === t.splitFrom);
  return g.length > 1 ? g : [t];
}
function taskGroups(course) {
  const seen = new Set(), out = [];
  course.tasks.forEach(t => {
    if (seen.has(t)) return;
    const ts = groupOf(course, t); ts.forEach(x => seen.add(x));
    out.push({ name: ts.length > 1 ? t.splitFrom : t.name, tasks: ts, max: sum(ts.map(x => Number(x.maxScore) || 0)) });
  });
  return out;
}
// 학생에게 고른 특수 상황 점수가 무엇인지(점수만 저장돼 있으므로 같은 점수의 항목을 찾는다. 백지를 먼저)
const BLANK_RE = /백지|미참여/;
function specialOf(t, s) {
  if (!s || s.special == null) return null;
  const xs = t.specials || [];
  return xs.find(x => x.score === s.special && BLANK_RE.test(x.label)) || xs.find(x => x.score === s.special) || { label: '특수 상황', score: s.special };
}
const isBlankSp = sp => !!sp && BLANK_RE.test(sp.label);
const spShort = sp => !sp ? '' : BLANK_RE.test(sp.label) ? '백지' : /장기|결석/.test(sp.label) ? '장기' : sp.label.length > 6 ? sp.label.slice(0, 6) + '…' : sp.label;
function blankSpOf(ts) { for (const t of ts) { const x = (t.specials || []).find(y => BLANK_RE.test(y.label)); if (x) return x; } return null; }
// '하나도 충족하지 못한 경우' 점수
function minScore(t) { return t.mode === 'points' ? 0 : (countScore(t, t.criteria.map(() => false)) || 0); }
// 미응시 처리 규칙(과목마다): all = 모든 부분이 미응시·백지일 때, part = 한 부분만 미응시·백지일 때 그 부분
const AWAY_DEF = { all: 'blank', part: 'min' };
function awayRule(c) { return Object.assign({}, AWAY_DEF, (c && c.awayRule) || {}); }
function awayRuleText(c) { const r = awayRule(c); return `모두 미응시 → ${r.all === 'blank' ? '백지 제출 점수' : '빈칸'} · 한 부분만 미응시 → ${r.part === 'min' ? "'하나도 충족 못함' 점수" : '0점'}`; }
// 묶음 점수. xs = 묶음의 부분마다 { t, st, score, s } (이 반에 없는 부분은 null)
//  ① 백지가 아닌 특수 상황(장기 결석 등) → 그 점수가 수행평가 전체 점수
//  ② 모든 부분이 미응시·미제출(점수 없음)·백지 → 백지 제출 점수(규칙이 '빈칸'이면 미응시만 빈칸)
//  ③ 한 부분만 미응시·백지 → 그 부분은 '하나도 충족 못함' 점수(규칙이 '0점'이면 0)로 더함
function groupScore(c, g, xs) {
  if (!xs.length || xs.some(x => !x)) return { score: null, how: '' };
  const rule = awayRule(c), multi = xs.length > 1;
  const sps = xs.map(x => specialOf(x.t, x.s));
  const other = sps.find(sp => sp && !isBlankSp(sp));
  if (other) return { score: other.score, how: multi ? `${other.label} → 전체 ${other.score}점` : '' };
  const away = xs.map((x, i) => !sps[i] && x.score == null && (x.st === '미응시' || x.st === '미제출'));
  const blank = sps.map(isBlankSp);
  if (xs.every((x, i) => away[i] || blank[i])) {
    if (!multi && blank[0]) return { score: xs[0].score, how: '' };
    if (blank.some(Boolean) || rule.all === 'blank') {
      const bs = blankSpOf(g.tasks);
      const what = away.every(Boolean) ? xs[0].st : away.some(Boolean) ? '백지·미응시' : '백지';
      if (bs) return { score: bs.score, how: `${multi ? '모두 ' : ''}${what} → ${bs.label} ${bs.score}점`, auto: true };
      return { score: null, how: `${what}인데 백지 제출 점수가 없음(수행평가 설정의 특수 상황 점수)` };
    }
    return { score: null, how: '' };
  }
  if (xs.some((x, i) => x.score == null && !away[i] && !blank[i])) return { score: null, how: '' };
  if (!multi) return { score: Number(xs[0].score), how: '' };
  let total = 0; const hows = [];
  xs.forEach((x, i) => {
    if (away[i] || blank[i]) { const v = rule.part === 'min' ? minScore(x.t) : 0; total += v; hows.push(`${partName(x.t)} ${blank[i] ? '백지' : x.st} → ${v}점`); }
    else total += Number(x.score);
  });
  return { score: Math.round(total * 100) / 100, how: hows.join(', '), auto: hows.length > 0 };
}
// 같은 묶음의 다른 부분(같은 이름의 반, 같은 번호)까지 모아 묶음 점수를 낸다(채점 화면에서 씀)
function groupNow(course, task, cls, no) {
  const ts = groupOf(course, task);
  const xs = ts.map(t => {
    const k = t === task ? cls : t.classes.find(k => tkey(k.name) === tkey(cls.name));
    if (!k || no > k.size) return null;
    const s = k.students[no] || {};
    return { t, st: statusOf(k, no), score: scoreOf(t, s), s };
  });
  return Object.assign({ name: ts.length > 1 ? task.splitFrom : task.name, max: sum(ts.map(x => Number(x.maxScore) || 0)), multi: ts.length > 1 }, groupScore(course, { tasks: ts }, xs));
}
function skipNos(c, cname) { return ((c.skipNos || {})[tkey(cname)] || []).map(Number); }
// 한 반의 모든 수행평가를 번호로 모은다. 합계는 모든 수행평가에 점수가 있을 때만(일부만 더한 점수를 합계로 보이지 않게)
function classTotal(c, cname) {
  const key = tkey;
  const pairs = [], missing = [], dup = [];
  c.tasks.forEach(t => {
    const ks = t.classes.filter(k => key(k.name) === key(cname));
    if (!ks.length) missing.push(t.name); else { pairs.push({ t, k: ks[0] }); if (ks.length > 1) dup.push(t.name); }
  });
  const gmeta = taskGroups(c).map(g => ({ name: g.name, max: g.max, tasks: g.tasks, multi: g.tasks.length > 1, idx: g.tasks.map(t => pairs.findIndex(p => p.t === t)) }));
  const size = pairs.length ? Math.max(...pairs.map(x => x.k.size)) : 0;
  const skip = new Set(skipNos(c, cname)), ghost = [];
  const sumUp = { grade: 0, seteuk: 0, confirm: 0, stale: 0, noScore: 0, over: 0 };
  const rows = [];
  for (let no = 1; no <= size; no++) {
    const notes = [], awayNote = {};
    const cells = pairs.map(({ t, k }, i) => {
      if (no > k.size) return { t, st: '명단에 없음', score: null, seteuk: '', s: {} };
      const s = k.students[no] || {}, st = statusOf(k, no), away = st === '미응시' || st === '미제출';
      // 점수는 채점 화면에 보이는 그대로. 미제출·미응시라도 점수가 입력돼 있으면 채점된 것으로 보고 더한다
      const score = scoreOf(t, s);
      const text = oneLine(s.seteuk);
      if (st === '채점 전') { notes.push(`${t.name}: 채점 전`); sumUp.grade++; }
      else if (away) {
        if (score == null) { awayNote[i] = `${t.name}: ${st}(점수 없음)`; if (text) notes.push(`${t.name}: ${st}인데 세특이 있음`); }
        // 답안이 없어졌는데 예전 AI 점수만 남은 경우(선생님이 정한 점수가 아님)는 확인하도록 알린다
        else if (s.ai && !s.done && s.special == null && s.override == null) { notes.push(`${t.name}: ${st}인데 AI 채점 점수가 있음(확인 전)`); sumUp.confirm++; }
      }
      else {
        if (score == null) { notes.push(`${t.name}: 점수 없음`); sumUp.noScore++; }
        if (st === 'AI 채점') { notes.push(`${t.name}: 선생님 확인 전`); sumUp.confirm++; }
        if (needSeteuk(t, k, no)) { notes.push(`${t.name}: 세특 없음`); sumUp.seteuk++; }
        if (text && s.seteukStale) { notes.push(`${t.name}: 판단이 바뀌어 세특을 다시 써야 함`); sumUp.stale++; }
      }
      return { t, st, score, seteuk: text, s };
    });
    // 모든 수행평가가 미응시·미제출이고 점수·세특이 없으면 없는 번호일 수 있다
    const empty = cells.length && cells.every(x => x.score == null && !x.seteuk && (x.st === '미응시' || x.st === '미제출' || x.st === '명단에 없음'));
    if (skip.has(no)) continue;
    if (empty) ghost.push(no);
    const gs = gmeta.map(g => {
      const r = groupScore(c, g, g.idx.map(i => i < 0 ? null : cells[i]));
      if (r.score == null) g.idx.forEach(i => { if (awayNote[i]) notes.push(awayNote[i]); });
      if (r.how) notes.push(`${g.name}: ${r.how}`);
      return r;
    });
    missing.forEach(n => notes.push(`${n}: 이 반 답안 없음`));
    const full = !missing.length && gs.length && gs.every(x => x.score != null);
    const total = full ? Math.round(sum(gs.map(x => Number(x.score))) * 100) / 100 : null;
    const text = cells.map(x => x.seteuk).filter(Boolean).join(' '), bytes = App.bytes(text);
    if (bytes > SET_MAX) { notes.push(`세특이 ${SET_MAX.toLocaleString()}B를 넘음`); sumUp.over++; }
    rows.push({ no, cells, gs, total, text, bytes, notes });
  }
  const todo = missing.length || dup.length || sumUp.grade || sumUp.seteuk || sumUp.noScore || !pairs.length;
  const check = sumUp.confirm || sumUp.stale || sumUp.over;
  return { pairs, gmeta, missing, dup, rows, skipped: [...skip].sort((a, b) => a - b), ghost, max: sum(c.tasks.map(t => Number(t.maxScore) || 0)), n: sumUp, state: todo ? 'todo' : check ? 'check' : 'ok' };
}
// 표·엑셀의 열 차례: 나눈 수행평가는 '계'(수행평가 이름) 열이 먼저, 그 뒤에 부분 열들. 하나뿐이면 한 열
function totCols(d) {
  const out = [];
  d.gmeta.forEach((g, j) => {
    if (g.multi) { out.push({ k: 'g', j }); g.idx.forEach(i => { if (i >= 0) out.push({ k: 'p', i, j }); }); }
    else out.push({ k: 's', i: g.idx[0], j });
  });
  return out;
}
// 남은 일을 짧게
function totalLeft(d) {
  return [d.missing.length ? `아직 이 반이 없는 수행평가: ${d.missing.join(', ')}` : '', d.dup.length ? `같은 이름의 반이 둘 이상(첫 번째만 씀): ${d.dup.join(', ')}` : '',
    d.n.grade ? `채점 전 ${d.n.grade}건` : '', d.n.noScore ? `점수 없음 ${d.n.noScore}건` : '', d.n.seteuk ? `세특 없음 ${d.n.seteuk}건` : '',
    d.n.confirm ? `선생님 확인 전 ${d.n.confirm}건` : '', d.n.stale ? `세특 다시 쓰기 ${d.n.stale}건` : '', d.n.over ? `세특 ${SET_MAX.toLocaleString()}B 넘음 ${d.n.over}명` : ''].filter(Boolean);
}
function totalBadge(d) {
  return d.state === 'ok' ? '<b class="kbadge ok">✓ 모두 끝남</b>' : d.state === 'check' ? '<b class="kbadge ai">확인할 것 있음</b>' : '<b class="kbadge">진행 중</b>';
}
function vSeteuk(cid, cname) {
  const c = findCourse(cid); if (!c) return '<div class="card empty">과목을 찾을 수 없습니다.</div>';
  crumb([[c.name, '#/c/' + c.id], [cname + ' 종합']]);
  const d = classTotal(c, cname), left = totalLeft(d);
  if (!d.pairs.length) return '<div class="card empty">이 반의 답안이 아직 없어요.</div>';
  const cols = totCols(d);
  const link = (r, i, inner) => `<a class="tlink" href="#/g/${d.pairs[i].k.id}/${r.no}" title="${esc(d.pairs[i].t.name)} — 채점 화면 열기">${inner}</a>`;
  const cell = (r, col) => {
    const g = r.gs[col.j];
    if (col.k === 'g') return `<span title="${esc(g.how || '부분 점수의 합')}">${g.score != null ? `<b>${esc(g.score)}</b>${g.auto ? '<small>규칙</small>' : ''}` : '<span class="faint">-</span>'}</span>`;
    if (col.i < 0) return '<span class="faint">-</span>';
    if (r.no > d.pairs[col.i].k.size) return '<span class="faint">-</span>';
    const x = r.cells[col.i], away = x.st === '미제출' || x.st === '미응시', sp = specialOf(x.t, x.s);
    if (col.k === 'p') {
      if (isBlankSp(sp)) return link(r, col.i, '백지');
      return link(r, col.i, x.score != null ? esc(x.score) + (away ? `<small>${esc(x.st)}</small>` : '') : `<span class="faint small">${esc(x.st === 'AI 채점' || x.st === '채점 완료' ? '점수 없음' : x.st)}</span>`);
    }
    // 하나뿐인 수행평가: 규칙으로 정한 점수(미응시 → 백지 점수)까지 보인다
    if (g.score != null) return link(r, col.i, esc(g.score) + (g.auto ? `<small>${esc(x.st)} → 백지</small>` : away ? `<small>${esc(x.st)}</small>` : ''));
    return link(r, col.i, `<span class="faint small">${esc(x.st === 'AI 채점' || x.st === '채점 완료' ? '점수 없음' : x.st)}</span>`);
  };
  const rows = d.rows.map(r => `<tr><td class="c"><b>${r.no}</b></td>${cols.map(col => `<td class="c${col.k === 'g' ? ' tgrp' : ''}">${cell(r, col)}</td>`).join('')}
      <td class="c tsum">${r.total == null ? '<span class="faint">-</span>' : r.total}</td>
      <td>${r.text ? `<div class="ttxt${G.totOpen && G.totOpen.has(cid + cname + r.no) ? ' open' : ''}" data-act="totmore" data-k="${esc(cid + cname + r.no)}" title="누르면 펼치고 접어요">${esc(r.text)}</div>` : '<span class="faint">-</span>'}</td>
      <td class="tnote">${r.bytes ? `<span class="pill ${r.bytes > SET_MAX ? 'bad' : 'ok'}">${r.bytes.toLocaleString()}B</span>` : ''}${r.notes.map(x => `<div>${esc(x)}</div>`).join('')}</td></tr>`).join('');
  const n = cols.length;
  const head = col => {
    const g = d.gmeta[col.j];
    if (col.k === 'g') return `<th class="c tgrp" title="${esc(g.name)} — 나이스에 올리는 점수"><span class="tname">${esc(g.name)}</span><small>계 ${g.max}점</small></th>`;
    const t = col.i >= 0 ? d.pairs[col.i].t : g.tasks[0];
    return `<th class="c" title="${esc(t.name)}"><span class="tname">${esc(col.k === 'p' ? partName(t) : t.name)}</span><small>${t.maxScore}점</small></th>`;
  };
  const ghost = d.ghost.length ? `<div class="card note" style="margin-bottom:12px"><b>${d.ghost.join(', ')}번</b>은 모든 수행평가가 미응시·미제출이에요. 전출·결번이면 빼 주세요(그대로 두면 백지 점수가 나가요). <button class="btn sm" data-act="skipadd" data-id="${c.id}" data-n="${esc(cname)}" data-v="${d.ghost.join(',')}">명단에서 빼기</button></div>` : '';
  return `<div class="row between" style="margin-bottom:14px"><div><div class="title">${esc(cname)} 종합 ${totalBadge(d)}</div>
    <div class="sub">${esc(c.name)} · 수행평가 ${d.pairs.length}/${c.tasks.length}개 · 만점 합계 ${d.max}점 · 세특은 수행평가 순서대로 이어 붙여요(한도 ${SET_MAX.toLocaleString()}B)</div></div>
    <div class="row"><button class="btn" data-act="totall">${G.totAll ? '세특 모두 접기' : '세특 모두 펼치기'}</button><button class="btn" data-act="seteukx" data-id="${c.id}" data-n="${esc(cname)}" title="번호·세특·바이트만">${ICON.down}세특 엑셀</button><button class="btn" data-act="neis" data-id="${c.id}" data-n="${esc(cname)}" title="나이스 파일일괄등록 양식에 점수를 채워요">${ICON.down}나이스 점수 파일</button><button class="btn primary" data-act="xlsxall" data-id="${c.id}" data-n="${esc(cname)}">${ICON.down}${d.state === 'todo' ? '지금까지 결과 엑셀' : '종합 엑셀'}</button></div></div>
    ${left.length ? `<div class="card note" style="margin-bottom:12px"><b>${d.state === 'todo' ? '아직 남은 일' : '내보내기 전에 확인할 것'}</b> — ${left.map(esc).join(' · ')}</div>` : ''}${ghost}
    <div class="trule small muted"><span>미응시 처리: ${esc(awayRuleText(c))}</span><button class="lnk" data-act="awayrule" data-id="${c.id}">바꾸기</button>
      <span>· 없는 번호(전출·결번): ${d.skipped.length ? esc(d.skipped.join(', ')) : '없음'}</span><button class="lnk" data-act="skipedit" data-id="${c.id}" data-n="${esc(cname)}">고치기</button></div>
    <div class="card totwrap"><table class="tb ttot${G.totAll ? ' all' : ''}" style="min-width:${48 + 84 * n + 64 + 190 + 300}px">
      <colgroup><col style="width:48px">${'<col style="width:84px">'.repeat(n)}<col style="width:64px"><col><col style="width:190px"></colgroup>
      <thead><tr><th class="c">번호</th>${cols.map(head).join('')}<th class="c">합계<small>${d.max}점</small></th><th>세특(이어 붙임)</th><th>바이트·확인할 점</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="small muted" style="margin-top:8px">나눠서 채점한 수행평가는 '계' 열이 나이스에 올리는 점수예요. 합계는 모든 수행평가에 점수가 있는 학생만 나와요. 점수가 없으면 칸을 눌러 채점 화면에서 정하세요.</p>`;
}

/* ================= 설정 ================= */
const KEY_URL = 'https://aistudio.google.com/apikey';
function cachedModels() { try { return JSON.parse(localStorage.getItem('aigrader-models') || '[]'); } catch (e) { return []; } }
function modelOptions(ids, cur) {
  const list = ids.length ? ids.map(AI.describe) : [AI.describe(cur)];
  if (!list.some(m => m.id === cur)) list.unshift(AI.describe(cur));
  const groups = {};
  list.forEach(m => { const g = m.latest ? '항상 최신(추천)' : m.ver ? `Gemini ${m.ver}` : '기타'; (groups[g] = groups[g] || []).push(m); });
  return Object.entries(groups).map(([g, ms]) => `<optgroup label="${esc(g)}">${ms.map(m => `<option value="${esc(m.id)}" ${m.id === cur ? 'selected' : ''}>${esc(m.label)}  —  ${esc(m.id)}</option>`).join('')}</optgroup>`).join('');
}
function settingsModal() {
  const s = App.settings();
  modal(`<h2>설정</h2>
    <div class="sset">
      <h3>${ic('key')}AI</h3>
      <label class="f">Gemini API 키 <a href="${KEY_URL}" target="_blank" rel="noopener">무료 발급 ↗</a></label>
      <div class="row" style="flex-wrap:nowrap"><input class="in" id="skey" type="password" value="${esc(s.apiKey)}" placeholder="AIza…" autocomplete="off"><button class="btn sm" id="sshow">보기</button></div>
      <label class="f">채점 방식</label>
      <div class="row"><span class="seg" id="smode">${[['auto', '자동(아껴 쓰기)'], ['accurate', '정확하게'], ['fast', '빠르게']].map(([m, l]) => `<button data-m="${m}" class="${(s.mode || 'auto') === m ? 'on' : ''}">${l}</button>`).join('')}</span></div>
      <p class="small muted" id="smodenote" style="margin:6px 0 0"></p>
      <label class="f">오늘 사용량 <button class="lnk" data-act="quotahelp">무료 한도 안내</button></label>
      <div id="susage">${usageHTML()}</div>
      <details style="margin-top:8px"><summary class="small muted" style="cursor:pointer">모델 직접 고르기 <span class="faint">— '빠르게'와 계획서 분석에 씀</span></summary>
        <div class="row" style="flex-wrap:nowrap;margin-top:6px"><select class="in" id="smodel">${modelOptions(cachedModels(), s.model)}</select><button class="btn sm" id="stest" title="키가 맞는지 보고 쓸 수 있는 모델을 새로 불러옵니다">확인</button></div>
        <p class="small muted" id="stestmsg" style="margin:6px 0 0"></p></details>
    </div>
    <div class="sset">
      <h3>${ICON.grad}세특</h3>
      <div class="row" style="gap:8px;align-items:center"><span class="small">길이</span><input class="in num" id="smin" type="number" value="${s.byteMin}"><span class="small">~</span><input class="in num" id="smax" type="number" value="${s.byteMax}"><span class="small muted">바이트(나이스 기준)</span></div>
      <label class="f">문체 본보기 <span class="faint">— 예전에 쓴 세특 엑셀로 문장 구조를 맞춤</span></label>
      <div class="row"><button class="btn sm" id="ssty">${ICON.up}엑셀 불러오기</button><span class="small muted" id="sstymsg"></span><button class="btn sm ghost" id="sstyclr">지우기</button></div>
      <input type="file" id="sstyfile" multiple accept=".xlsx,.xls,.csv" class="hide">
      <details id="sstyview" style="margin-top:6px"><summary class="small muted" style="cursor:pointer">본보기 보기</summary><div class="small" id="sstylist" style="max-height:160px;overflow:auto;margin-top:6px"></div></details>
    </div>
    <div class="sset">
      <h3>${ic('cloud')}저장</h3>
      ${typeof Sync !== 'undefined' && Sync.enabled() ? `<div class="row">${Sync.signedIn()
        ? `<span class="small">${ic('check')} <b>${esc(Sync.status().user)}</b> 드라이브에 저장 중</span><span class="sp"></span><button class="btn sm" data-act="gsyncnow">지금 맞추기</button><button class="btn sm ghost" data-act="glogout">로그아웃</button>`
        : `<button class="btn sm primary" data-act="glogin">${GICON}구글 로그인</button><span class="small muted">다른 컴퓨터에서도 이어서 하기</span>`}</div>` : ''}
      <div class="row" style="margin-top:10px"><button class="btn sm" data-act="backup">${ICON.down}백업 파일 저장</button><button class="btn sm" data-act="restore">${ICON.up}백업 불러오기</button></div>
      <p class="small faint" style="margin:10px 0 0">무료 키로 보낸 답안은 Google 이 서비스 개선에 쓸 수 있어요. 이름 칸 가리기를 꼭 하세요.</p>
    </div>
    <div class="foot"><button class="btn" data-act="close">닫기</button><button class="btn primary" id="ssave">저장</button></div>`);
  const MN = { auto: '가장 적게·빠르게: 답 읽기·판단·세특은 모두 Flash-Lite(값이 가장 싸고 하루 한도가 가장 큼), 형마다 한 번인 정답표만 Flash(막히면 Gemini 4 Hydrogen) · 다른 모델이 막히면 Flash-Lite 로', accurate: '모두 Flash, 판단은 깊게 생각하고 한 번 더 확인 · 1명 약 20~40초 · 무료 한도를 빨리 씀', fast: '아래에서 고른 모델 하나로 빠르게 · 1명 약 5초 · 애매한 판단이 늘 수 있어요' };
  const modeNote = () => { $('#smodenote').textContent = MN[$('#smode button.on').dataset.m]; };
  $$('#smode button').forEach(b => b.onclick = () => { $$('#smode button').forEach(x => x.classList.toggle('on', x === b)); modeNote(); });
  modeNote();
  const note = () => { const d = AI.describe($('#smodel').value); $('#stestmsg').innerHTML = d.note ? `${esc(d.label)}: ${esc(d.note)}` : ''; };
  note(); $('#smodel').onchange = note;
  $('#sshow').onclick = () => { const k = $('#skey'); k.type = k.type === 'password' ? 'text' : 'password'; };
  const test = async quiet => {
    const key = $('#skey').value.trim();
    if (!key) { if (!quiet) $('#stestmsg').textContent = '키를 먼저 넣어 주세요.'; return; }
    const tmp = App.settings(); const changed = tmp.apiKey !== key; tmp.apiKey = key; App.saveSettings(tmp);
    if (changed) AI.clearLimits(); // 이전 키의 한도 표시는 지움
    $('#stestmsg').textContent = '키 확인과 모델 목록을 불러오는 중…';
    try {
      const list = await AI.listModels();
      try { localStorage.setItem('aigrader-models', JSON.stringify(list.map(m => m.id))); } catch (e) {}
      const cur = $('#smodel').value;
      const keep = list.some(m => m.id === cur);
      const pick = keep ? cur : AI.recommend(list);
      $('#smodel').innerHTML = modelOptions(list.map(m => m.id), pick);
      const newest = list.find(m => !m.latest);
      $('#stestmsg').innerHTML = `<b style="color:var(--ok)">키가 맞습니다.</b> 쓸 수 있는 모델 ${list.length}개 · 가장 새 모델: ${esc(newest ? newest.label : '-')}` +
        (keep ? '' : `<br>추천 모델 <b>${esc(AI.describe(pick).label)}</b> 로 골랐습니다.`);
      // 한도에 막혔는지 바로 확인(아주 짧은 요청 하나)
      const pr = await AI.probe(); const el = $('#susage'); if (el) el.innerHTML = usageHTML(); renderQuota();
      if (pr === 'spend') $('#stestmsg').innerHTML += `<br><b style="color:var(--bad)">이 키는 이번 달 지출 한도에 막혀 있어요.</b> ${spendRetry()} 이후 다시 쓰거나, 지출 한도를 올리거나 다른 키를 넣어 주세요.`;
      else if (pr === 'day') $('#stestmsg').innerHTML += `<br><b style="color:var(--bad)">이 키는 오늘 무료 한도를 다 썼어요.</b> ${resetText()}에 다시 채워져요.`;
      else if (pr === 'ok') $('#stestmsg').innerHTML += `<br><b style="color:var(--ok)">지금 바로 쓸 수 있어요</b>(한도 막힘 없음).`;
    } catch (e) { $('#stestmsg').innerHTML = `<span style="color:var(--bad)">${esc(e.message)}</span>`; }
  };
  $('#stest').onclick = () => test(false);
  const styList = () => { const a = Style.get(); $('#sstymsg').textContent = a.length ? `본보기 ${a.length}개 저장됨` : '아직 없음';
    $('#sstylist').innerHTML = a.slice(0, 60).map(t => `<p style="margin:0 0 6px">${esc(t)}</p>`).join('') + (a.length > 60 ? `<p class="faint">… 외 ${a.length - 60}개</p>` : ''); };
  styList();
  $('#ssty').onclick = () => $('#sstyfile').click();
  $('#sstyfile').onchange = async e => {
    const fs = [...e.target.files]; if (!fs.length) return;
    $('#sstymsg').textContent = '읽는 중…';
    try {
      const r = await Style.fromFiles(fs);
      if (!r.segs.length) { $('#sstymsg').textContent = `세특 칸 ${r.cells}개에서 '…에서는'으로 시작하는 활동 문장을 찾지 못했습니다.`; return; }
      const merged = [...new Set(r.segs.concat(Style.get()))].slice(0, 400);
      if (!Style.set(merged)) { $('#sstymsg').textContent = '브라우저 저장 공간이 부족합니다.'; return; }
      styList(); $('#sstymsg').textContent = `세특 ${r.cells}칸에서 활동 문장 ${r.segs.length}개를 뽑았습니다 · 모두 ${merged.length}개`;
    } catch (err) { $('#sstymsg').textContent = '읽지 못했습니다: ' + err.message; }
    e.target.value = '';
  };
  $('#sstyclr').onclick = () => { if (Style.get().length && confirm('저장된 문체 본보기를 모두 지울까요?')) { localStorage.removeItem(Style.KEY); styList(); } };
  $('#skey').addEventListener('change', () => test(true));
  $('#ssave').onclick = () => {
    App.saveSettings({ apiKey: $('#skey').value.trim(), model: $('#smodel').value || 'gemini-flash-latest', byteMin: Number($('#smin').value) || 250, byteMax: Number($('#smax').value) || 300, mode: $('#smode button.on').dataset.m });
    closeModal(); rerender(); toast('저장했습니다.');
  };
}

// 오늘 쓴 양(모델별 요청 수·토큰)과 무료 한도 도달 여부
// 무료로 쓸 수 있는 모델만(Flash · Gemini 4 Hydrogen · Flash-Lite). 유료 전용 Gemini 4(neon·carbon·argon)는 빼고, 그 밖의 모델은 쓴 적이 있을 때만
const FREE_ROWS = ['Flash', 'Gemini 4 Hydrogen', 'Flash-Lite'];
function usageRows() {
  const u = AI.usageToday(), m = {};
  Object.entries(u.m).forEach(([k, x]) => {
    if (/^gemini-4-hydrogen$/i.test(k)) k = 'Gemini 4 Hydrogen';
    if (/^gemini-4-(neon|carbon|argon)/i.test(k)) return;
    const y = m[k]; if (!y) { m[k] = Object.assign({}, x); return; }
    y.n += x.n; y.tin += x.tin; y.tout += x.tout; if (x.limit && (!y.limitAt || x.limitAt > y.limitAt)) Object.assign(y, { limit: x.limit, limitAt: x.limitAt, until: x.until });
  });
  FREE_ROWS.forEach(k => { m[k] = m[k] || { n: 0, tin: 0, tout: 0 }; });
  const sp = Object.values(m).find(x => x.limit === 'spend');
  if (sp) Object.values(m).forEach(x => { x.limit = 'spend'; x.limitAt = sp.limitAt; });
  const order = k => { const i = FREE_ROWS.indexOf(k); return i < 0 ? 9 : i; };
  return Object.entries(m).filter(([k, x]) => FREE_ROWS.includes(k) || x.n).sort((a, b) => order(a[0]) - order(b[0]));
}
// 한도가 풀리기까지 남은 ms(0 = 풀림, null = 정해지지 않음 · 월 지출 한도)
function limitLeft(x) {
  if (!x || !x.limit) return 0;
  if (x.limit === 'spend') return null;
  const until = x.until || (x.limit === 'minute' ? (x.limitAt || 0) + 65000 : AI.resetAt().getTime());
  return Math.max(0, until - Date.now());
}
const hms = ms => { const t = Math.ceil(ms / 1000), h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), sc = t % 60; return h ? `${h}:${String(m).padStart(2, '0')}:${String(sc).padStart(2, '0')}` : `${m}:${String(sc).padStart(2, '0')}`; };
function limitPill(x) {
  const left = limitLeft(x);
  if (x.limit === 'spend') return '<span class="pill bad">지출 한도로 막힘</span>';
  if (!x.limit || !left) return '<span class="pill ok">쓸 수 있음</span>';
  return x.limit === 'day' ? `<span class="pill bad">하루 한도&nbsp;·&nbsp;<b class="cd">${hms(left)}</b> 뒤 채워짐</span>` : `<span class="pill ai">분당 한도&nbsp;·&nbsp;<b class="cd">${hms(left)}</b> 뒤 풀림</span>`;
}
function usageHTML() {
  const rows = usageRows();
  const spend = rows.some(([, x]) => x.limit === 'spend');
  return `${spend ? `<div class="qh-now bad" style="margin-bottom:8px">이 API 키는 <b>이번 달 지출 한도</b>에 닿아 <b>모든 모델</b>이 막혔어요(한도는 모델별이 아니라 키 전체에 걸려요). ${spendRetry()} 이후 다시 쓰거나, AI Studio 에서 지출 한도를 올리거나 무료 키로 바꿔 주세요.</div>` : ''}<div class="usage">${rows.map(([k, x]) => `<div class="ur"><b>${esc(k)}</b><span>${x.n}회</span><span class="faint">${Math.round((x.tin + x.tout) / 1000)}천 토큰</span>${limitPill(x)}</div>`).join('')}</div>
    <p class="small faint" style="margin:6px 0 0">하루 한도는 <b>${resetText()}</b>에 다시 채워져요. 넘으면 다른 모델로 저절로 바꿔 이어 가고, 풀리면 알려 드려요.</p>`;
}
// 1초마다: 남은 시간 고치기 + 한도가 풀린 모델을 알림
let QLIVE = null;
function quotaTick() {
  if (typeof AI === 'undefined') return;
  const now = new Set(usageRows().filter(([, x]) => x.limit && limitLeft(x) !== 0).map(([k]) => k));
  if (QLIVE) {
    const freed = [...QLIVE].filter(k => !now.has(k));
    if (freed.length) {
      toast(`✅ ${freed.join('·')} 한도가 풀렸어요. 다시 쓸 수 있어요.`, 7000);
      try { if (document.hidden && 'Notification' in window && Notification.permission === 'granted') new Notification('AI 서논술형 채점', { body: `${freed.join('·')} 한도가 풀렸어요.` }); } catch (e) {}
    }
  }
  const was = QLIVE; QLIVE = now;
  // 막힌 동안 + 풀린 그 순간에 한 번 더 그린다(안 그러면 '0:01'에서 멈춰 보임)
  if (now.size || (was && was.size)) { renderQuota(); const el = $('#susage'); if (el) el.innerHTML = usageHTML(); }
  else if (!(quotaTick.n = ((quotaTick.n || 0) + 1) % 15)) renderQuota(); // 그 밖에도 15초마다
}
// 다음 초기화 시각: '오늘 오후 5:00 (3시간 20분 뒤)'
function resetText() {
  const at = AI.resetAt(), left = Math.max(0, at - Date.now());
  const same = at.toDateString() === new Date().toDateString();
  const hm = at.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' });
  const h = Math.floor(left / 3600000), m = Math.round(left % 3600000 / 60000);
  return `${same ? '오늘' : '내일'} ${hm}(${h ? h + '시간 ' : ''}${m}분 뒤)`;
}
// 무료 한도를 쉽게 풀어 쓴 안내
function quotaHelp(back) {
  const day = usageRows().filter(([, x]) => (x.limit === 'day' || x.limit === 'spend') && limitLeft(x) !== 0).map(([k]) => k);
  modal(`<h2>무료 한도 안내</h2>
    ${day.length ? `<div class="qh-now bad"><b>${esc(day.join('·'))}</b> 오늘 한도를 다 썼어요. <b>${resetText()}</b>에 다시 채워져요. 그 전까지는 다른 모델로 이어 가요.</div>`
      : `<div class="qh-now">지금은 여유가 있어요. 다음 초기화: <b>${resetText()}</b></div>`}
    <div class="qh">
      <div class="qhr"><b>한도는 두 가지</b><span><b>분당</b>: 1분에 보낼 수 있는 요청 수 — 넘으면 1분 안에 저절로 풀려요(앱이 기다렸다 이어 감).<br><b>하루</b>: 하루에 보낼 수 있는 요청 수 — 넘으면 다음 초기화 때까지 그 모델은 쉬어요.</span></div>
      <div class="qhr"><b>언제 다시 채워지나</b><span>하루 한도는 미국 태평양 시각 자정에 초기화돼요. 한국 시각으로 <b>오후 5시</b>(3~11월 초 서머타임 때는 <b>오후 4시</b>)예요.</span></div>
      <div class="qhr"><b>얼마나 쓰나</b><span>학생 1명 채점 = 요청 약 2번(답 읽기 1 + 판단 1, 세특은 판단과 함께), 모두 Flash-Lite 로 해서 가장 적게 써요. 정답표만 형마다 한 번 Flash. 계획서 읽기 = 1~2번.<br>무료 한도는 모델마다 하루 수백~천 번 안팎이라 보통 한 반(30명 안팎)은 넉넉해요.</span></div>
      <div class="qhr"><b>넘으면 어떻게</b><span>앱이 Flash ↔ Gemini 4 Hydrogen ↔ Flash-Lite 로 저절로 바꿔 이어 가요. 일괄 채점은 한도가 풀릴 때까지 기다렸다 그 학생부터 이어 가고, 풀리면 알려 드려요(위쪽 단추에 남은 시간). 둘 다 다 쓰면 초기화 뒤 남은 학생만 이어서 하면 돼요(한 결과는 저장돼 있어요).</span></div>
      <div class="qhr"><b>한도를 늘리려면</b><span>Google AI Studio 에서 결제(유료)를 등록하면 크게 늘어나요. 무료로 쓸 때는 필요 없어요.</span></div>
    </div>
    <p class="small faint" style="margin:10px 0 0">정확한 숫자는 Google 이 모델·계정마다 정하고 바꿀 수 있어요. <a href="https://aistudio.google.com/docs/rate-limits" target="_blank" rel="noopener">Google 원문 ↗</a></p>
    <div class="foot">${back ? '<button class="btn" data-act="settings">← 설정으로</button>' : ''}<button class="btn primary" data-act="close">알겠어요</button></div>`);
}
function renderQuota() {
  const b = $('#quota'); if (!b || typeof AI === 'undefined') return;
  const rows = usageRows();
  const lim = rows.filter(([, x]) => x.limit && limitLeft(x) !== 0);
  const n = rows.reduce((t, [, x]) => t + x.n, 0);
  b.classList.toggle('hide', !n && !lim.length); b.classList.toggle('warn', !!lim.length);
  // 정확도용(Flash·Hydrogen)이 모두 막혔는지, 가장 먼저 풀리는 것
  const soon = lim.filter(([, x]) => limitLeft(x) != null).sort((a, c) => limitLeft(a[1]) - limitLeft(c[1]))[0];
  const spend = lim.find(([, x]) => x.limit === 'spend');
  b.innerHTML = `${ic('bot')}<span class="lb">${spend ? '월 지출 한도' : soon ? `${esc(soon[0])} 한도 · ${hms(limitLeft(soon[1]))}` : `오늘 ${n}회`}</span>`;
  b.title = rows.map(([k, x]) => `${k}: ${x.n}회${x.limit && limitLeft(x) !== 0 ? (x.limit === 'spend' ? ' (월 지출 한도)' : ` (${hms(limitLeft(x))} 뒤 풀림)`) : ''}`).join('\n') + `\n하루 초기화: ${resetText()}\n누르면 무료 한도 안내`;
}

/* ================= 도움말 ================= */
const HELP = [
  ['start', '시작하기', `<ol class="hsteps">
    <li><b>⚙ 설정</b>에 API 키 넣기 <a href="${KEY_URL}" target="_blank" rel="noopener">무료 발급 ↗</a></li>
    <li><b>평가계획서</b> 올리기</li>
    <li><b>반 추가</b> → 답안 PDF</li>
    <li><b>이름 가리기</b> → <b>AI 채점</b></li>
    <li>확인 → <b>채점 완료</b> → 세특 복사</li></ol>`],
  ['grade', '채점·세특', `<ul>
    <li><b>채점 방향 메모</b> — AI 가 가장 먼저 따라요</li>
    <li><b>체크 바꾸기</b> — 점수·세특이 선생님 판단대로</li>
    <li><b>관찰 메모</b> — 적은 역량은 세특에 꼭 들어가요</li>
    <li><b>정답표</b> — 채점 화면 왼쪽 탭에서 보기</li></ul>`],
  ['pages', '답안 나누기', `<ul>
    <li>쪽을 <b>끌어서</b> 옮기기</li>
    <li>쪽 <b>오른쪽</b>에 놓기 = 그 학생에 붙이기</li>
    <li>첫 쪽 <b>왼쪽</b>에 놓기 = 새 학생</li>
    <li><b>↻</b> 돌리기 · <b>⋯</b> 파일 바꾸기·지우기</li>
    <li><b>익명화 PDF 받기</b> — 이름 칸을 번호로 바꾼 PDF</li></ul>`],
  ['anon', '답안 익명화', `<ul>
    <li>채점 없이 <b>익명화만</b>: 왼쪽 아래 <b>답안 익명화</b></li>
    <li>PDF 올리기 → <b>가릴 곳 정하기</b> → <b>PDF 받기</b></li>
    <li>학생당 쪽 수 · 첫 번호 · <b>건너뛸 번호</b>(결번)</li>
    <li>파일은 저장·업로드되지 않아요</li></ul>`],
  ['keys', '단축키', `<div class="kgrid">
    <span><span class="kbd">←</span><span class="kbd">→</span></span><span>이전·다음 학생</span>
    <span><span class="kbd">&lt;</span><span class="kbd">&gt;</span></span><span>이전·다음 쪽(끝 쪽이면 학생 이동)</span>
    <span><span class="kbd">1</span>~<span class="kbd">9</span></span><span>기준 체크</span>
    <span><span class="kbd">Q</span><span class="kbd">W</span><span class="kbd">E</span></span><span>원본·AI 글·정답표</span>
    <span><span class="kbd">M</span></span><span>마우스 자리에 표시</span>
    <span><span class="kbd">Esc</span></span><span>표시 닫기 · 목록으로</span>
    <span><span class="kbd">Enter</span></span><span>채점 완료 후 다음 · 표시 이유 칸에서는 등록(Shift+Enter 줄바꿈)</span>
    <span><span class="kbd">Ctrl</span><span class="kbd">Z</span></span><span>되돌리기</span>
    <span><span class="kbd">/</span></span><span>찾기</span></div>`],
];

function helpModal(sec) {
  if (!sec) { const p = routeParts(); sec = p[0] === 'anon' ? 'anon' : p[0] === 'g' ? 'keys' : p[2] === 'pages' ? 'pages' : ''; }
  modal(`<h2 style="margin-bottom:12px">도움말</h2>
    <div class="help2">${HELP.map(h => `<section id="h-${h[0]}" class="${h[0] === sec ? 'on' : ''}"><h3>${esc(h[1])}</h3>${h[2]}</section>`).join('')}</div>
    <p class="small faint" style="margin:12px 0 0">기록은 이 브라우저에 저장돼요. 구글 로그인하면 다른 컴퓨터에서도 이어 해요.</p>
    <div class="foot"><button class="btn primary" data-act="close">알겠어요</button></div>`);
  $('#mbox').classList.add('helpbox');
}

/* ================= 엑셀 ================= */
function fname(s) { return String(s).replace(/[\\/:*?"<>|]/g, '_'); }
function xlsxClass(kid) {
  const { course, task, cls } = findClass(kid);
  const head = ['번호', '상태', ...task.criteria.map((c, i) => `기준${i + 1}`), 'AI 점수', '점수', '문항 표시', '채점 근거', '피드백', '세특', '세특 바이트'];
  const rows = [head];
  for (let no = 1; no <= cls.size; no++) {
    const s = cls.students[no] || {}; const st = statusOf(cls, no);
    const marks = task.criteria.map((c, i) => !s.touched ? '' : task.mode === 'points' ? (s.pts[i] || 0) : (s.checks[i] ? 'O' : 'X'));
    const qm = (s.qmarks || []).map(q => `${q.no} ${QM[q.mark]}${q.reason ? ' ' + q.reason : ''}`).join(' / ');
    const why = task.criteria.map((c, i) => { const a = s.ai && s.ai.criteria.find(x => x.index === i + 1); const r = s.creason && s.creason[i] != null ? s.creason[i] : a && a.reason; return r ? `${i + 1}. ${r}` : ''; }).filter(Boolean).join('\n');
    rows.push([no, st, ...marks, aiScoreOf(task, s) ?? '', scoreOf(task, s) ?? '', qm, why, s.feedback || '', s.seteuk || '', s.seteuk ? App.bytes(s.seteuk) : '']);
  }
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = head.map((h, i) => ({ wch: h === '세특' || h === '피드백' ? 60 : h === '문항 표시' || h === '채점 근거' ? 50 : i === 1 ? 10 : 8 }));
  const crit = [['번호', '채점 기준', '판단 기준', '배점']].concat(task.criteria.map((c, i) => [i + 1, c.text, c.guide || '', task.mode === 'points' ? c.points : '']));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, '채점 결과');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(crit), '채점 기준');
  XLSX.writeFile(wb, fname(`${course.name}_${task.name}_${cls.name}.xlsx`));
}
function xlsxAll(cid, cname) {
  const c = findCourse(cid), d = classTotal(c, cname); if (!d.pairs.length) { toast('이 반의 답안이 아직 없어요.'); return; }
  const wb = XLSX.utils.book_new(), col = XLSX.utils.encode_col;
  const show = x => isBlankSp(specialOf(x.t, x.s)) ? '백지' : x.score != null ? Number(x.score) : x.st === 'AI 채점' || x.st === '채점 완료' ? '점수 없음' : x.st;
  // ① 종합: 수행평가별 점수 + (나눈 것은 부분 열과 '계' 열) + 합계 + 이어 붙인 세특
  const cols = totCols(d), n = cols.length;
  const head = ['번호', ...cols.map(k => { const g = d.gmeta[k.j]; if (k.k === 'g') return `${g.name} 계 (${g.max}점)`; const t = k.i >= 0 ? d.pairs[k.i].t : g.tasks[0]; return `${t.name} (${t.maxScore}점)`; }), `합계 (${d.max}점)`, '세특', '세특 바이트', '확인할 점'];
  const val = (r, k) => {
    const g = r.gs[k.j];
    if (k.k === 'p') { if (k.i < 0) return ''; const x = r.cells[k.i], sp = specialOf(x.t, x.s); return sp ? spShort(sp) : show(x); }
    if (k.k === 's') return g.score != null ? Number(g.score) : k.i >= 0 ? show(r.cells[k.i]) : '';
    return g.score != null ? Number(g.score) : '';
  };
  const ws = XLSX.utils.aoa_to_sheet([head, ...d.rows.map(r => [r.no, ...cols.map(k => val(r, k)), r.total == null ? '' : r.total, r.text, r.bytes, r.notes.join(' / ')])]);
  // '계'는 부분 점수가 모두 숫자이고 규칙을 쓰지 않았으면 더하기 수식, 아니면 규칙으로 정한 값
  // 합계는 수식으로(점수를 고치면 함께 바뀜). 묶음 점수가 하나라도 비면 빈칸
  const gcol = []; cols.forEach((k, x) => { if (k.k !== 'p') gcol.push(col(x + 1)); });
  d.rows.forEach((r, i) => {
    const R = i + 2;
    cols.forEach((k, x) => {
      if (k.k !== 'g') return;
      const g = r.gs[k.j], ps = [];
      cols.forEach((q, y) => { if (q.k === 'p' && q.j === k.j) ps.push(y); });
      if (g.score != null && !g.auto && ps.every(y => typeof val(r, cols[y]) === 'number')) ws[`${col(x + 1)}${R}`] = { t: 'n', v: g.score, f: ps.map(y => `${col(y + 1)}${R}`).join('+') };
    });
    if (!d.missing.length) { const rg = gcol.map(L => `${L}${R}`).join(','); ws[`${col(n + 1)}${R}`] = { t: r.total == null ? 's' : 'n', v: r.total == null ? '' : r.total, f: `IF(COUNT(${rg})=${gcol.length},SUM(${rg}),"")` }; }
  });
  ws['!cols'] = head.map((h, i) => ({ wch: i === 0 ? 6 : i <= n ? Math.min(26, Math.max(12, h.length * 1.4)) : i === n + 1 ? 13 : i === n + 2 ? 100 : i === n + 3 ? 11 : 50 }));
  ws['!autofilter'] = { ref: `A1:${col(head.length - 1)}${d.rows.length + 1}` };
  XLSX.utils.book_append_sheet(wb, ws, '종합');
  // ② 채점 기준별: 수행평가마다 기준 충족(O/X) 또는 항목 배점
  const h1 = ['번호'], h2 = [''], merges = [{ s: { r: 0, c: 0 }, e: { r: 1, c: 0 } }];
  d.pairs.forEach(({ t }) => {
    const at = h1.length, w = t.criteria.length + 2;
    h1.push(t.name, ...Array(w - 1).fill('')); h2.push('상태', ...t.criteria.map((_, i) => `기준${i + 1}`), '점수');
    merges.push({ s: { r: 0, c: at }, e: { r: 0, c: at + w - 1 } });
  });
  const ws2 = XLSX.utils.aoa_to_sheet([h1, h2, ...d.rows.map(r => [r.no, ...r.cells.flatMap((x, i) => {
    const t = d.pairs[i].t;
    const marks = t.criteria.map((_, k) => x.st === '채점 전' || !x.s.touched || x.s.special != null ? '' : t.mode === 'points' ? ((x.s.pts || [])[k] || 0) : ((x.s.checks || [])[k] ? 'O' : 'X'));
    return [x.st === 'AI 채점' ? '확인 필요' : x.st, ...marks, x.score != null ? Number(x.score) : ''];
  })])]);
  ws2['!merges'] = merges; ws2['!cols'] = h2.map((h, i) => ({ wch: i && h === '상태' ? 10 : 7 }));
  XLSX.utils.book_append_sheet(wb, ws2, '채점 기준별');
  // ③ 수행평가별 세특(따로 볼 때)
  const ws3 = XLSX.utils.aoa_to_sheet([['번호', ...d.pairs.flatMap(x => [x.t.name, '바이트'])], ...d.rows.map(r => [r.no, ...r.cells.flatMap(x => [x.seteuk, x.seteuk ? App.bytes(x.seteuk) : ''])])]);
  ws3['!cols'] = [{ wch: 6 }, ...d.pairs.flatMap(() => [{ wch: 70 }, { wch: 8 }])];
  XLSX.utils.book_append_sheet(wb, ws3, '수행평가별 세특');
  // ④ 채점 기준 글
  const ws4 = XLSX.utils.aoa_to_sheet([['수행평가', '만점', '기준', '채점 기준', '배점'], ...d.pairs.flatMap(({ t }) => t.criteria.map((k, i) => [t.name, Number(t.maxScore) || '', `기준${i + 1}`, k.text, t.mode === 'points' ? k.points : '']))]);
  ws4['!cols'] = [{ wch: 30 }, { wch: 6 }, { wch: 8 }, { wch: 90 }, { wch: 6 }];
  XLSX.utils.book_append_sheet(wb, ws4, '채점 기준');
  XLSX.writeFile(wb, fname(`${c.name}_${cname}_종합.xlsx`));
  const left = totalLeft(d);
  toast(left.length ? `엑셀로 내보냈어요. 확인할 것: ${left.join(' · ')}` : '모든 수행평가의 점수와 세특을 엑셀로 내보냈어요.', left.length ? 6000 : 3000);
}

// 세특만(번호·세특·바이트). names = { 번호: { ban, name } } 를 주면 반·이름도
function xlsxSeteuk(cid, cname, names) {
  const c = findCourse(cid), d = classTotal(c, cname); if (!d.pairs.length) { toast('이 반의 답안이 아직 없어요.'); return; }
  const wn = !!names;
  const head = [...(wn ? ['반', '번호', '성명', '웹앱 번호'] : ['번호']), '세특', '바이트', '확인할 점'];
  const rows = (wn ? names.list : d.rows.map(r => ({ no: r.no }))).map(x => {
    const r = d.rows.find(y => y.no === x.no);
    const note = !r ? '웹앱에 이 번호가 없음' : !r.text ? '세특 없음' : r.bytes > SET_MAX ? `${SET_MAX.toLocaleString()}B 넘음` : '';
    return [...(wn ? [x.ban, x.num, x.name, r ? r.no : ''] : [x.no]), r ? r.text : '', r && r.text ? r.bytes : '', note];
  });
  const ws = XLSX.utils.aoa_to_sheet([head, ...rows]);
  ws['!cols'] = head.map(h => ({ wch: h === '세특' ? 110 : h === '확인할 점' ? 22 : h === '성명' ? 10 : 7 }));
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, '세특');
  XLSX.writeFile(wb, fname(`${c.name}_${cname}_세특.xlsx`));
}
// ── 나이스 [수행평가 파일일괄등록] 양식: 1행 영역 이름, 2행 '만점(25)', 3행 '점수', 4행부터 과목·반·번호·성명·점수(모두 글자)
const XNS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const refCol = r => r.replace(/\d+/g, ''), refRow = r => Number(r.replace(/\D+/g, ''));
const colNum = L => [...L].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
async function neisRead(buf) {
  const zip = await JSZip.loadAsync(buf, { createFolders: false });
  const wbx = new DOMParser().parseFromString(await zip.file('xl/workbook.xml').async('string'), 'application/xml');
  const first = wbx.getElementsByTagNameNS(XNS, 'sheet')[0];
  const rid = first && (first.getAttribute('r:id') || first.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'));
  let path = 'xl/worksheets/sheet1.xml';
  const rels = zip.file('xl/_rels/workbook.xml.rels');
  if (rels && rid) { const rx = new DOMParser().parseFromString(await rels.async('string'), 'application/xml'); const r = [...rx.getElementsByTagName('Relationship')].find(x => x.getAttribute('Id') === rid); if (r) { const tg = r.getAttribute('Target').replace(/^\/?xl\//, '').replace(/^\//, ''); path = 'xl/' + tg; } }
  if (!zip.file(path)) throw new Error('엑셀 안에서 시트를 찾지 못했어요.');
  const ssf = zip.file('xl/sharedStrings.xml'), ss = [];
  if (ssf) { const sx = new DOMParser().parseFromString(await ssf.async('string'), 'application/xml'); [...sx.getElementsByTagNameNS(XNS, 'si')].forEach(si => ss.push([...si.getElementsByTagNameNS(XNS, 't')].map(t => t.textContent).join(''))); }
  const doc = new DOMParser().parseFromString(await zip.file(path).async('string'), 'application/xml');
  const cells = {};
  [...doc.getElementsByTagNameNS(XNS, 'c')].forEach(c => {
    const t = c.getAttribute('t'), v = c.getElementsByTagNameNS(XNS, 'v')[0];
    const txt = t === 'inlineStr' ? [...c.getElementsByTagNameNS(XNS, 't')].map(x => x.textContent).join('') : t === 's' ? (ss[Number(v && v.textContent)] || '') : v ? v.textContent : '';
    cells[c.getAttribute('r')] = String(txt).trim();
  });
  // 머리: '과목'·'반'·'번호'·'성명' 이 있는 행
  let hr = 0; for (let r = 1; r <= 10 && !hr; r++) if (Object.keys(cells).some(k => refRow(k) === r && /^성명$|^이름$/.test(cells[k]))) hr = r;
  if (!hr) throw new Error("'성명' 칸이 있는 머리 행을 찾지 못했어요. 나이스에서 받은 양식이 맞는지 확인해 주세요.");
  const hcol = re => { const k = Object.keys(cells).find(k => refRow(k) === hr && re.test(cells[k])); return k ? refCol(k) : null; };
  const cBan = hcol(/^반$/), cNo = hcol(/^번호$/), cName = hcol(/^성명$|^이름$/), cSub = hcol(/^과목/);
  const fixed = new Set([cBan, cNo, cName, cSub].filter(Boolean));
  const areas = Object.keys(cells).filter(k => refRow(k) === hr && cells[k] && !fixed.has(refCol(k))).map(k => {
    const L = refCol(k), mx = cells[L + (hr + 1)] || '';
    return { col: L, name: cells[k], max: Number((mx.match(/[\d.]+/) || [])[0]) || null };
  }).sort((a, b) => colNum(a.col) - colNum(b.col));
  let r0 = hr + 1; while (r0 < hr + 6 && !/^\d+$/.test(cells[(cNo || 'C') + r0] || '')) r0++;
  const list = [];
  const last = Math.max(...Object.keys(cells).map(refRow));
  for (let r = r0; r <= last; r++) {
    const num = cells[(cNo || 'C') + r] || '';
    if (!/^\d+$/.test(num)) continue;
    list.push({ row: r, ban: cells[(cBan || 'B') + r] || '', num: Number(num), name: cells[(cName || 'D') + r] || '', sub: cSub ? cells[cSub + r] || '' : '' });
  }
  if (!areas.length || !list.length) throw new Error('영역(수행평가) 열이나 학생 행을 찾지 못했어요.');
  return { zip, path, doc, areas, list, hr, cName: cName || 'D' };
}
function neisFill(N, vals) {
  const doc = N.doc, rowsEl = new Map([...doc.getElementsByTagNameNS(XNS, 'row')].map(r => [Number(r.getAttribute('r')), r]));
  const ns = doc.documentElement.namespaceURI || XNS;
  const styleOf = L => { for (const x of N.list) { const c = [...(rowsEl.get(x.row) || { getElementsByTagNameNS: () => [] }).getElementsByTagNameNS(XNS, 'c')].find(c => c.getAttribute('r') === L + x.row); if (c && c.getAttribute('s')) return c.getAttribute('s'); } return null; };
  const st = {};
  Object.entries(vals).forEach(([ref, text]) => {
    const R = refRow(ref), L = refCol(ref);
    let row = rowsEl.get(R);
    if (!row) return;
    let c = [...row.getElementsByTagNameNS(XNS, 'c')].find(x => x.getAttribute('r') === ref);
    if (!c) {
      c = doc.createElementNS(ns, 'c'); c.setAttribute('r', ref);
      if (!(L in st)) st[L] = styleOf(L);
      // 점수 칸 서식이 없으면(빈 양식) 같은 행의 성명 칸 서식(테두리)을 빌린다
      const sty = st[L] || (() => { const nm = [...row.getElementsByTagNameNS(XNS, 'c')].find(x => refCol(x.getAttribute('r')) === N.cName); return nm && nm.getAttribute('s'); })();
      if (sty) c.setAttribute('s', sty);
      const after = [...row.getElementsByTagNameNS(XNS, 'c')].find(x => colNum(refCol(x.getAttribute('r'))) > colNum(L));
      row.insertBefore(c, after || null);
    }
    while (c.firstChild) c.removeChild(c.firstChild);
    if (text === '' || text == null) { c.removeAttribute('t'); return; }
    c.setAttribute('t', 'inlineStr');
    const is = doc.createElementNS(ns, 'is'), t = doc.createElementNS(ns, 't'); t.textContent = String(text); is.appendChild(t); c.appendChild(is);
  });
  let xml = new XMLSerializer().serializeToString(doc);
  if (!/^<\?xml/.test(xml)) xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' + xml;
  N.zip.file(N.path, xml);
  return N.zip.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
function blobSave(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fname(name);
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function neisModal(cid, cname) {
  const c = findCourse(cid); if (!c) return;
  const M = { N: null, file: '', map: {}, mode: 'no' };
  const draw = () => {
    const box = $('#nview'); if (!box) return;
    if (!M.N) { box.innerHTML = ''; return; }
    const d = classTotal(c, cname), byNo = new Map(d.rows.map(r => [r.no, r]));
    const N = M.N, gs = d.gmeta;
    const appNo = (x, i) => M.mode === 'no' ? x.num : i + 1;
    const used = new Set(N.list.map(appNo));
    const extra = d.rows.filter(r => !used.has(r.no)).map(r => r.no);
    let empty = 0, warn = 0;
    const tr = N.list.map((x, i) => {
      const r = byNo.get(appNo(x, i)), notes = [];
      if (!r) notes.push(d.skipped.includes(appNo(x, i)) ? '웹앱에서 뺀 번호' : '웹앱에 없는 번호');
      const tds = N.areas.map(a => {
        const j = M.map[a.col]; if (j == null || j < 0) return '<td class="c faint">-</td>';
        const g = r && r.gs[j];
        if (!g || g.score == null) { empty++; return '<td class="c"><span class="pill bad">빈칸</span></td>'; }
        if (g.how) notes.push(`${gs[j].name}: ${g.how}`);
        return `<td class="c">${esc(g.score)}</td>`;
      }).join('');
      if (notes.length) warn++;
      return `<tr><td class="c">${esc(x.ban)}</td><td class="c">${x.num}</td><td>${esc(x.name)}</td><td class="c faint">${r ? r.no : '-'}</td>${tds}<td class="small muted">${notes.map(esc).join('<br>')}</td></tr>`;
    }).join('');
    const opts = a => `<select class="in" data-nmap="${a.col}"><option value="-1">(채우지 않음)</option>${gs.map((g, j) => `<option value="${j}" ${M.map[a.col] === j ? 'selected' : ''}>${esc(g.name)} (${g.max}점)</option>`).join('')}</select>`;
    const maxWarn = N.areas.filter(a => M.map[a.col] >= 0 && a.max != null && gs[M.map[a.col]] && Number(gs[M.map[a.col]].max) !== a.max).map(a => `${a.name}: 나이스 만점 ${a.max} ≠ 웹앱 ${gs[M.map[a.col]].max}`);
    box.innerHTML = `<div class="row" style="gap:8px;margin:10px 0 6px"><span class="small">학생 맞추기</span><span class="seg sm">${[['no', '번호로'], ['order', '순서로']].map(([v, l]) => `<button class="${M.mode === v ? 'on' : ''}" data-nmode="${v}">${l}</button>`).join('')}</span>
        <span class="small muted">${M.mode === 'no' ? '양식의 번호 = 웹앱 번호' : '양식의 몇 번째 학생 = 웹앱 번호(여러 반이 섞인 강의실)'}</span></div>
      ${maxWarn.length ? `<div class="note" style="margin:6px 0">${maxWarn.map(esc).join('<br>')}</div>` : ''}
      ${extra.length ? `<div class="note" style="margin:6px 0">웹앱에만 있는 번호(나이스 명단에 없어 빼요): ${extra.join(', ')}</div>` : ''}
      <div class="totwrap" style="max-height:52vh;overflow:auto;border:1px solid var(--line);border-radius:10px"><table class="tb ntab"><thead><tr><th>반</th><th>번호</th><th>성명</th><th title="이 학생에게 쓴 웹앱 번호">웹앱</th>${N.areas.map(a => `<th class="c"><div>${esc(a.name)}</div><small class="faint">만점 ${a.max ?? '?'}</small>${opts(a)}</th>`).join('')}<th>확인할 점</th></tr></thead><tbody>${tr}</tbody></table></div>
      <div class="row between" style="margin-top:12px"><span class="small muted">${N.list.length}명 · 빈칸 ${empty}칸 · 확인할 점 ${warn}명</span>
        <div class="row"><button class="btn" id="nset">${ICON.down}세특 엑셀(이름 포함)</button><button class="btn primary" id="ngo">${ICON.down}점수 채운 양식 받기</button></div></div>`;
    $$('[data-nmap]', box).forEach(s => s.onchange = () => { M.map[s.dataset.nmap] = Number(s.value); draw(); });
    $$('[data-nmode]', box).forEach(b => b.onclick = () => { M.mode = b.dataset.nmode; draw(); });
    $('#nset').onclick = () => xlsxSeteuk(cid, cname, { list: N.list.map((x, i) => Object.assign({}, x, { no: appNo(x, i) })) });
    $('#ngo').onclick = async () => {
      if (empty && !confirm(`점수가 없는 칸이 ${empty}개 있어요. 그 칸은 비워 둔 채로 만들까요?`)) return;
      const vals = {};
      N.list.forEach((x, i) => { const r = byNo.get(appNo(x, i)); N.areas.forEach(a => { const j = M.map[a.col]; if (j == null || j < 0) return; const g = r && r.gs[j]; vals[a.col + x.row] = g && g.score != null ? String(g.score) : ''; }); });
      const blob = await neisFill(M.N, vals);
      blobSave(blob, M.file.replace(/\.xlsx$/i, '') + '_점수.xlsx');
      toast('나이스 양식에 점수를 채웠어요. 나이스 [파일일괄등록]에 그대로 올리세요.', 4000);
      M.N = await neisRead(M.buf); // 다시 만들 수 있게 새로 읽어 둔다
    };
  };
  modal(`<h2>나이스 점수 파일</h2>
    <p class="small muted" style="margin:0 0 10px">나이스 <b>수행평가 → 파일일괄등록</b>에서 내려받은 엑셀 양식을 올리면, 이 반(${esc(cname)})의 점수를 채워 같은 양식으로 돌려줘요. 나눠서 채점한 수행평가는 더한 점수로, 미응시는 '${esc(awayRuleText(c))}'로 채워요. 양식의 이름은 이 창에서만 쓰고 저장하지 않아요.</p>
    <div class="row"><button class="btn primary" id="nfbtn">${ICON.up}나이스 양식 올리기</button><span class="small muted" id="nfmsg">또는 이 창에 파일을 끌어 놓으세요</span></div>
    <input type="file" id="nfile" accept=".xlsx" class="hide"><div id="nview"></div>`, true);
  $('#nfbtn').onclick = () => $('#nfile').click();
  // 창 어디에나 끌어 놓아도 올라가게
  const box = $('#mbox'), ov = $('#modal');
  ov.ondragover = e => { if ([...(e.dataTransfer.types || [])].includes('Files')) { e.preventDefault(); box.classList.add('ndrop'); } };
  ov.ondragleave = e => { if (!ov.contains(e.relatedTarget)) box.classList.remove('ndrop'); };
  ov.ondrop = e => { e.preventDefault(); e.stopPropagation(); box.classList.remove('ndrop'); const f = [...e.dataTransfer.files].find(x => /\.xlsx$/i.test(x.name)); if (f) load(f); else toast('나이스에서 받은 .xlsx 파일을 끌어 놓아 주세요.', 3000); };
  $('#nfile').onchange = e => { const f = e.target.files[0]; if (f) load(f); e.target.value = ''; };
  const load = async f => {
    try {
      M.buf = await f.arrayBuffer(); M.N = await neisRead(M.buf); M.file = f.name;
      const d = classTotal(c, cname);
      M.map = {}; M.N.areas.forEach(a => { const k = nkey(a.name); let j = d.gmeta.findIndex(g => nkey(g.name) === k); if (j < 0) j = d.gmeta.findIndex(g => nkey(g.name).includes(k) || k.includes(nkey(g.name))); M.map[a.col] = j; });
      M.mode = new Set(M.N.list.map(x => x.ban)).size > 1 ? 'order' : 'no';
      $('#nfmsg').textContent = `${f.name} · ${M.N.list.length}명 · 영역 ${M.N.areas.length}개`;
      draw();
    } catch (err) { $('#nfmsg').textContent = ''; toast(err.message || String(err), 5000); }
  };
}
function awayRuleModal(cid) {
  const c = findCourse(cid); if (!c) return; const r = awayRule(c);
  modal(`<h2>미응시 처리</h2>
    <p class="small muted" style="margin:0 0 12px">반 종합·엑셀·나이스 파일에서 점수가 없는 미응시·미제출 학생을 어떻게 셀지 정해요(${esc(c.name)} 전체). 채점 화면에서 점수를 직접 넣은 학생은 그 점수를 써요.</p>
    <label class="f">모든 부분이 미응시(또는 백지)일 때</label>
    <span class="seg" id="ar-all">${[['blank', '백지 제출 점수'], ['none', '빈칸(직접 정함)']].map(([v, l]) => `<button data-v="${v}" class="${r.all === v ? 'on' : ''}">${l}</button>`).join('')}</span>
    <label class="f" style="margin-top:12px">활동형·논술형처럼 나눈 것 중 한 부분만 미응시(또는 백지)일 때 그 부분</label>
    <span class="seg" id="ar-part">${[['min', "'하나도 충족 못함' 점수"], ['zero', '0점']].map(([v, l]) => `<button data-v="${v}" class="${r.part === v ? 'on' : ''}">${l}</button>`).join('')}</span>
    <p class="small muted" style="margin-top:12px">백지 제출 점수는 그 수행평가의 특수 상황 점수(이름에 '백지'가 든 것)를 써요. 장기 결석처럼 다른 특수 상황 점수를 고르면 수행평가 전체 점수가 그 점수가 돼요.</p>
    <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn primary" id="ar-ok">닫기</button></div>`);
  ['all', 'part'].forEach(k => $$(`#ar-${k} button`).forEach(b => b.onclick = () => { c.awayRule = Object.assign(awayRule(c), { [k]: b.dataset.v }); save(); $$(`#ar-${k} button`).forEach(x => x.classList.toggle('on', x === b)); }));
  $('#ar-ok').onclick = () => { closeModal(); rerender(); };
}
function skipModal(cid, cname) {
  const c = findCourse(cid); if (!c) return;
  modal(`<h2>없는 번호(전출·결번)</h2>
    <p class="small muted" style="margin:0 0 10px">${esc(cname)}에 없는 번호(결번·전출 등)를 쉼표로 적어요. 반 종합·엑셀·나이스 파일에서 빠져요. 채점 자료는 지우지 않아요.</p>
    <input class="in" id="skin" value="${esc(skipNos(c, cname).join(', '))}" placeholder="예: 15, 22">
    <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn primary" id="skok">저장</button></div>`);
  const ok = () => { const v = [...new Set(($('#skin').value.match(/\d+/g) || []).map(Number))].sort((a, b) => a - b); c.skipNos = c.skipNos || {}; c.skipNos[tkey(cname)] = v; save(); closeModal(); rerender(); };
  $('#skok').onclick = ok; $('#skin').onkeydown = e => { if (e.key === 'Enter') ok(); }; $('#skin').focus();
}

/* ================= 동작 ================= */
const ACT = {
  totmore(el) {
    if (String(window.getSelection())) return; // 글을 끌어서 고르는 중
    const t = el.closest('.ttot'); if (t.classList.contains('all')) return;
    G.totOpen = G.totOpen || new Set(); const on = el.classList.toggle('open');
    if (on) G.totOpen.add(el.dataset.k); else G.totOpen.delete(el.dataset.k);
  },
  totall() { G.totAll = !G.totAll; G.totOpen = new Set(); rerender(); },
  navback() { history.back(); },
  navfwd() { history.forward(); },
  undo() { undoMove(UNDO.stack, UNDO.redo, '되돌렸'); },
  redo() { undoMove(UNDO.redo, UNDO.stack, '다시 했'); },
  close: closeModal,
  sg(el) { const g = el.closest('.sg'); if (g.classList.contains('sheet')) { closeSheet(); return; } const o = !g.classList.contains('open'); g.classList.toggle('open', o); setSideOpen(el.dataset.k, o); },
  sheet(el) {
    const g = $(`.sg[data-k="${el.dataset.k}"]`); const was = g.classList.contains('sheet');
    closeSheet(); if (was) return;
    g.classList.add('sheet'); el.classList.add('open'); $('#mback').classList.add('on');
  },
  sheetclose() { closeSheet(); document.body.classList.remove('msearch'); },
  msearch() { closeSheet(); const on = document.body.classList.toggle('msearch'); if (on) { $('#mback').classList.add('on'); const q = $('#q'); q && q.focus(); } },
  sidetoggle() {
    const b = document.body;
    if (b.classList.contains('grading')) b.classList.toggle('side-show'); else b.classList.toggle('side-off');
    try { localStorage.setItem('aigrader-sideoff', b.classList.contains('side-off') ? '1' : ''); } catch (e) {}
  },
  fstatus(el) {
    const v = el.tagName === 'SELECT' ? el.value : el.dataset.v;
    F.status = el.tagName === 'SELECT' ? v : (F.status === v ? '' : v);
    const ctx = curCtx();
    if (ctx.cls && location.hash.startsWith('#/g/')) { G.navIds = listNos(ctx.task, ctx.cls); G.navKid = ctx.cls.id; }
    rerender();
  },
  fsort(el) { F.sort = el.value; rerender(); },
  fclear() { F.status = ''; F.q = ''; route(); },
  pickplan() {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.hwp,.hwpx,.pdf,.txt';
    inp.onchange = () => inp.files[0] && startPlan({ file: inp.files[0] });
    inp.click();
  },
  stusel(el, e) {
    e && (e.preventDefault(), e.stopPropagation());
    const { cls } = findClass(el.dataset.kid); const no = Number(el.dataset.no);
    if (!G.sel || G.sel.kid !== cls.id) G.sel = { kid: cls.id, set: new Set(), last: null };
    const set = G.sel.set;
    if (e && e.shiftKey && G.sel.last != null) {
      const ids = $$('.list .item.stu').map(r => Number(r.dataset.no)); const a = ids.indexOf(G.sel.last), b = ids.indexOf(no);
      if (a >= 0 && b >= 0) { const on = !set.has(no); ids.slice(Math.min(a, b), Math.max(a, b) + 1).forEach(n => on ? set.add(n) : set.delete(n)); }
    } else set.has(no) ? set.delete(no) : set.add(no);
    G.sel.last = no; selPaint(cls);
  },
  selvis(el, e) {
    e && (e.preventDefault(), e.stopPropagation());
    const { cls } = findClass(el.dataset.id); const vis = selVisible(cls);
    if (!G.sel || G.sel.kid !== cls.id) G.sel = { kid: cls.id, set: new Set(), last: null };
    const allOn = vis.length && vis.every(n => G.sel.set.has(n));
    vis.forEach(n => allOn ? G.sel.set.delete(n) : G.sel.set.add(n));
    selPaint(cls);
  },
  selall(el) {
    const { cls } = findClass(el.dataset.id);
    if (!G.sel || G.sel.kid !== cls.id) G.sel = { kid: cls.id, set: new Set(), last: null };
    $$('.list .item.stu').forEach(r => { const no = Number(r.dataset.no); if (!AWAY_ST(statusOf(cls, no))) G.sel.set.add(no); });
    selPaint(cls);
  },
  selnone(el) { const { cls } = findClass(el.dataset.id); G.sel = null; selPaint(cls); },
  selgrade(el) { const { cls } = findClass(el.dataset.id); if (!G.sel || !G.sel.set.size) return; ACT.regrade({ dataset: { id: cls.id }, pre: [...G.sel.set] }); },
  selseteuk(el) { const { cls } = findClass(el.dataset.id); if (!G.sel || !G.sel.set.size) return; ACT.reseteuk({ dataset: { id: cls.id }, pre: [...G.sel.set] }); },
  async copyset(el, e) {
    e && e.preventDefault();
    const { cls } = findClass(el.dataset.kid); const s = cls.students[Number(el.dataset.no)];
    if (await copyText(s.seteuk)) toast(`${el.dataset.no}번 세특을 복사했습니다(${App.bytes(s.seteuk)}바이트).`);
  },
  async copyall(el) {
    const { cls } = findClass(el.dataset.id);
    const lines = []; for (let i = 1; i <= cls.size; i++) { const s = cls.students[i]; if (s && s.seteuk) lines.push(i + '\t' + s.seteuk); }
    if (!lines.length) { toast('복사할 세특이 없습니다.'); return; }
    if (await copyText(lines.join('\n'))) toast(`세특 ${lines.length}명분을 복사했습니다(번호[탭]세특 — 엑셀에 바로 붙여 넣기).`, 3500);
  },
  settings: settingsModal,
  help(el) { helpModal(el && el.dataset && el.dataset.sec); },
  keyhelp() { helpModal('keys'); },
  theme() {
    const r = document.documentElement; const dark = r.dataset.theme ? r.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    r.dataset.theme = dark ? 'light' : 'dark'; try { localStorage.setItem('aigrader-theme', r.dataset.theme); } catch (e) {}
    themeLabel();
  },
  pasteplan() {
    modal(`<h2>계획서 글 붙여넣기</h2><p class="small muted">한글 파일에서 수행평가 부분(채점 기준 표)을 복사해 붙여 넣으세요.</p>
      <textarea class="in" id="ptxt" rows="14"></textarea><div class="foot"><button class="btn" data-act="close">취소</button><button class="btn primary" id="pgo">AI 로 분석</button></div>`);
    $('#pgo').onclick = () => { const t = $('#ptxt').value.trim(); if (t) startPlan({ text: t }); };
  },
  newcourse() {
    const name = prompt('과목 이름', ''); if (!name) return;
    const c = { id: uid(), name, grade: '', semester: '', year: '', planName: '', planText: '', createdAt: Date.now(), tasks: [newTask()] };
    S.courses.unshift(c); save(); location.hash = '#/t/' + c.tasks[0].id;
  },
  renamecourse(el) { const c = findCourse(el.dataset.id); const n = prompt('과목 이름', c.name); if (n) { c.name = n; save(); rerender(); } },
  showplan(el) { const c = findCourse(el.dataset.id); modal(`<h2>계획서 글</h2><pre style="white-space:pre-wrap;font:13px/1.6 inherit;max-height:65vh;overflow:auto">${esc(c.planText)}</pre><div class="foot"><button class="btn" data-act="close">닫기</button></div>`, true); },
  async delcourse(el) {
    const c = findCourse(el.dataset.id);
    if (!confirm(`'${c.name}' 과목과 그 안의 채점 기록·답안 그림을 모두 지울까요? 되돌릴 수 없습니다.`)) return;
    for (const t of c.tasks) for (const k of t.classes) await delImgs(k.id + ':');
    S.courses = S.courses.filter(x => x !== c); save(true); location.hash = '#/';
  },
  addtask(el) { const c = findCourse(el.dataset.id); const t = newTask(); c.tasks.push(t); save(); location.hash = '#/t/' + t.id; },
  deltask(el) {
    const { course, task } = findTask(el.dataset.id);
    if (!confirm(`'${task.name}' 수행평가와 그 채점 기록을 지울까요? (바로 되돌릴 수 있어요)`)) return;
    snap(`'${task.name}' 지우기`); task.classes.forEach(k => gcLater(k.id));
    course.tasks = course.tasks.filter(t => t !== task); save();
    if (el.dataset.stay && !location.hash.startsWith('#/t/')) rerender(); else location.hash = '#/c/' + course.id;
    undoToast(`'${task.name}'을 지웠어요.`);
  },
  addcrit() { const t = curTask(); t.criteria.push({ text: '', guide: '', points: 0 }); save(); rerender(); },
  delcrit(el) { const t = curTask(); snap(`채점 기준 ${Number(el.dataset.i) + 1} 지우기`); t.criteria.splice(Number(el.dataset.i), 1); save(); rerender(); },
  addscale() { const t = curTask(); t.scale.push({ count: 0, score: 0 }); save(); rerender(); },
  delscale(el) { const t = curTask(); t.scale.splice(Number(el.dataset.i), 1); save(); rerender(); },
  addspec() { const t = curTask(); t.specials.push({ label: '백지 제출', score: 0 }); save(); rerender(); },
  delspec(el) { const t = curTask(); t.specials.splice(Number(el.dataset.i), 1); save(); rerender(); },
  async guide_old(el) {
    const { course, task } = findTask(el.dataset.id); task._subject = course.name;
    if (!task.criteria.length) { toast('채점 기준 항목을 먼저 넣어 주세요.'); return; }
    const k = task.classes.find(x => x.subs.length);
    modal(`<h2>판단 기준 만들기</h2><p>${k ? `${esc(k.name)} 첫 답안지(이름 가림)를 문항지로 읽고 ` : ''}채점 기준마다 판단 기준과 모범 답안 요지를 만드는 중…</p><div class="prog"><i style="width:60%"></i></div>`);
    try {
      await makeKeyFor(task, k);
      closeModal(); rerender(); toast('판단 기준을 채웠습니다. 읽어 보고 고쳐 주세요.', 3500);
    } catch (e) { closeModal(); toast(e.message, 4500); }
  },
  addclass(el) { addClassModal(el.dataset.id); },
  resplit(el) {
    const { cls } = findClass(el.dataset.id);
    cls.size = Math.max(1, Number($('#psize').value) || cls.size);
    snap('답안 다시 나누기'); splitEvery(cls, Math.max(1, Number($('#pper').value) || 1)); save(); rerender();
  },
  togstart(el) {
    const { cls } = gPages(); const i = Number(el.dataset.i);
    const firstLive = cls.pages.findIndex(p => !p.skip);
    if (i === firstLive) return;
    snap(`${i + 1}쪽 ${cls.starts.includes(i) ? '이어붙이기' : '새 학생'}`);
    if (cls.starts.includes(i)) cls.starts = cls.starts.filter(x => x !== i); else cls.starts.push(i);
    rebuildSubs(cls); save(); rerender();
  },
  tonext(el) {
    const { cls } = gPages(); const i = Number(el.dataset.i), j = Number(el.dataset.j), no = el.dataset.no;
    snap(`${i + 1}쪽을 ${no}번에`);
    cls.starts = cls.starts.filter(x => x !== j); if (!cls.starts.includes(i)) cls.starts.push(i);
    rebuildSubs(cls); save(); rerender();
    const got = cls.subs.find(x => x.pages.includes(i));
    toast(`${i + 1}쪽을 ${got ? got.no : no}번 학생의 첫 쪽으로 옮겼어요.`);
  },
  ptostu() {
    const { cls } = gPages(); const no = Number($('#pstu').value);
    const sub = cls.subs.find(x => x.no === no);
    if (!sub) { toast(no ? `${no}번 학생이 없어요.` : '붙일 학생 번호를 적어 주세요.'); $('#pstu').focus(); return; }
    const idx = cls.pages.map((p, i) => G.psel.has(p.id) ? i : -1).filter(i => i >= 0 && !sub.pages.includes(i));
    if (!idx.length) { toast('이미 그 학생의 쪽이에요.'); return; }
    const to = sub.pages.filter(x => !idx.includes(x)).pop();
    snap(`${idx.length}쪽을 ${no}번에`);
    if (movePages(cls, idx, to, true)) {
      G.psel.clear(); save(); rerender(); toast(`${idx.length}쪽을 ${no}번 학생에 붙였어요.`);
    }
  },
  pmove(el) {
    const { cls } = gPages(); const to = Number($('#pmto').value) - 1;
    if (!(to >= 0 && to < cls.pages.length)) { toast('옮길 쪽 번호를 적어 주세요.'); $('#pmto').focus(); return; }
    const idx = cls.pages.map((p, i) => G.psel.has(p.id) ? i : -1).filter(i => i >= 0);
    if (idx.includes(to)) { toast('고른 쪽이 아닌 쪽 번호를 적어 주세요.'); return; }
    const hint = dropHint(cls, to, el.dataset.w === 'after');
    snap(`${idx.length}쪽 옮기기`);
    if (movePages(cls, idx, to, el.dataset.w === 'after')) { G.psel.clear(); save(); rerender(); toast(`${idx.length}쪽 옮김 · ${hint.replace('붙이기', '붙였어요').replace('새 학생으로', '새 학생으로 넣었어요')}`); }
  },
  async prot(el) { const { cls } = gPages(); snap(`${Number(el.dataset.i) + 1}쪽 돌리기`); BUSY++; try { await rotatePages(cls, [Number(el.dataset.i)], 90); } finally { BUSY--; } rotDone(cls); },
  async protsel(el) { const { cls } = gPages(); snap(`${G.psel.size}쪽 돌리기`); const idx = cls.pages.map((p, i) => G.psel.has(p.id) ? i : -1).filter(i => i >= 0); BUSY++; try { await rotatePages(cls, idx, Number(el.dataset.d)); } finally { BUSY--; } rotDone(cls, idx.length); },
  async protall(el) { const { cls } = gPages(); snap('모든 쪽 돌리기'); toast('모든 쪽을 돌리는 중…', 1500); BUSY++; try { await rotatePages(cls, cls.pages.map((_, i) => i), Number(el.dataset.d)); } finally { BUSY--; } rotDone(cls, cls.pages.length); },
  async autoorient(el) {
    const { cls } = findClass(el.dataset.id);
    if (!(App.settings().apiKey || '').trim()) { toast('설정에 API 키를 넣으면 방향을 자동으로 맞춰요.'); return; }
    cls.pages.forEach(p => { p.oc = false; }); cls.oriented = false;
    toast('오른쪽 아래에서 방향을 맞춰요. 그동안 다른 일을 해도 돼요.', 3000); orientJob(cls);
  },
  pskip() { const { cls } = gPages(); snap(`${G.psel.size}쪽 빼기`); cls.pages.forEach(p => { if (G.psel.has(p.id)) p.skip = true; }); G.psel.clear(); rebuildSubs(cls); save(); rerender(); },
  pclear() { G.psel.clear(); G.plast = null; rerender(); },
  pall() { const { cls } = gPages(); cls.pages.forEach(p => G.psel.add(p.id)); rerender(); },
  pdel() {
    const { cls } = gPages(); const n = G.psel.size; if (!n) return;
    snap(`${n}쪽 지우기`); removePages(cls, p => G.psel.has(p.id)); G.psel.clear(); save(true); rerender();
    undoToast(`${n}쪽을 지웠어요.`);
  },
  pdelall(el) {
    const { cls } = findClass(el.dataset.id); if (!cls.pages.length) return;
    if (!confirm(`'${cls.name}'의 답안 그림 ${cls.pages.length}쪽을 모두 지울까요? 채점 기록은 남아요. (바로 되돌릴 수 있어요)`)) return;
    snap(`그림 ${cls.pages.length}쪽 모두 지우기`); removePages(cls, () => true); save(true); rerender();
    undoToast('답안 그림을 모두 지웠어요. 새 파일을 올리세요.');
  },
  replacefiles(el) { filePick(true, el.dataset.id, true); },
  pcount(el, e) {
    e && (e.preventDefault(), e.stopPropagation());
    const { cls } = gPages(); const i = Number(el.dataset.i), d = Number(el.dataset.d);
    const g = cls.subs.find(x => x.pages[0] === i); if (!g) return;
    const want = g.pages.length + d; if (want < 1) return;
    snap(`${g.no}번 ${want}쪽으로`);
    const r = setStuPages(cls, g, want); if (!r) return;
    save(); rerender();
    toast(`${g.no}번을 ${r.n}쪽으로 바꿨어요. 뒤 학생 ${r.after}명은 ${r.per}쪽씩 다시 나눴어요(번호는 이어서). 다른 학생도 쪽 수가 다르면 그 학생의 − + 를 누르세요.`, 5000);
  },
  detach(el) {
    const { cls } = gPages(); const pi = Number(el.dataset.i), pid = cls.pages[pi].id;
    const g = cls.subs.find(x => x.pages.includes(pi)); if (!g || g.pages.length < 2) return;
    snap(`${pi + 1}쪽 떼기`);
    const no = g.no, rest = g.pages.filter(x => x !== pi).map(x => cls.pages[x].id), last = g.pages[g.pages.length - 1];
    if (pi !== last) reorderInGroup(cls, g, pi, last, true); // 그 학생의 맨 뒤로 옮긴 뒤 떼기(나머지 쪽은 한 학생으로 남음)
    const ni = cls.pages.findIndex(p => p.id === pid);
    if (!cls.starts.includes(ni)) cls.starts.push(ni);
    rebuildSubs(cls);
    // 남은 쪽은 원래 번호, 뗀 쪽은 빈 번호
    const remain = cls.subs.find(x => x.pages.some(i => rest.includes(cls.pages[i].id)));
    if (remain && remain.no !== no) { const other = cls.subs.find(x => x !== remain && x.no === no); if (other) other.no = remain.no; remain.no = no; }
    const mine = cls.subs.find(x => x.pages.includes(ni));
    save(); rerender();
    toast(`${pi + 1}쪽을 ${no}번에서 떼어 ${mine ? mine.no + '번으로 ' : ''}따로 뒀어요. 다른 학생에 붙이려면 →N번·이어붙이기, 채점에서 빼려면 '제외'.`, 4500);
  },
  togskip(el) { const { cls } = gPages(); snap(`${Number(el.dataset.i) + 1}쪽 ${cls.pages[Number(el.dataset.i)].skip ? '되살리기' : '빼기'}`); const p = cls.pages[Number(el.dataset.i)]; p.skip = !p.skip; rebuildSubs(cls); save(); rerender(); },
  toggone(el) {
    const { cls } = gPages(); const no = Number(el.dataset.no), c = courseOfCls(cls); if (!c) return;
    c.skipNos = c.skipNos || {}; const k = tkey(cls.name), cur = new Set(skipNos(c, cls.name));
    if (cur.has(no)) cur.delete(no); else { cur.add(no); const s = cls.students[no]; if (s && s.status === '미응시') s.status = ''; cls.subs.forEach(x => { if (x.no === no) x.fixed = false; }); }
    c.skipNos[k] = [...cur].sort((a, b) => a - b);
    rebuildSubs(cls, true); save(); rerender();
    toast(cur.has(no) ? `${no}번을 없는 번호로 뺐어요(이 과목의 모든 수행평가).` : `${no}번을 다시 넣었어요.`, 2500);
  },
  togabsent(el) {
    const { cls } = gPages(); const no = Number(el.dataset.no); const s = stu(cls, no);
    s.status = s.status === '미응시' ? '' : '미응시';
    cls.subs.forEach(x => { if (!x.fixed) return; if (x.no === no && s.status === '미응시') x.fixed = false; });
    rebuildSubs(cls, true); save(); rerender();
  },
  async bigpage(el) {
    const { cls } = gPages(); let i = Number(el.dataset.i);
    modal(`<div class="bigbar"><button class="ibtn" id="bvp" title="앞 쪽 (←)">‹</button><b id="bvl"></b><button class="ibtn" id="bvn" title="다음 쪽 (→)">›</button><span class="small faint" id="bvw"></span>
        <span class="sp"></span><span class="kzoom"><button class="ibtn" id="bzo" title="작게">−</button><button class="btn sm ghost" id="bzf" title="폭에 맞추기">100%</button><button class="ibtn" id="bzi" title="크게">+</button></span></div>
      <div class="bigbox"><img id="bigimg" alt="" draggable="false"></div>
      <div class="foot"><span class="small faint">Ctrl+휠·두 번 누르기로 크게, 끌어서 옮기기</span><span class="sp"></span><button class="btn" data-act="close">닫기</button></div>`, true);
    $('#mbox').classList.add('bigpv');
    const box = $('#mbox .bigbox'), im = $('#bigimg');
    const z = attachZoom(box, im, $('#bzi'), $('#bzo'), $('#bzf'));
    const show = async () => {
      const p = cls.pages[i]; if (!p) return;
      const x = cls.subs.find(s => s.pages.includes(i));
      $('#bvl').textContent = `${i + 1}쪽`; $('#bvw').textContent = x ? `${x.no}번 학생 ${x.pages.indexOf(i) + 1}/${x.pages.length}` : (p.skip ? '뺀 쪽' : '');
      im.src = await imgURL(p.id); z.reset();
    };
    $('#bvp').onclick = () => { if (i > 0) { i--; show(); } };
    $('#bvn').onclick = () => { if (i < cls.pages.length - 1) { i++; show(); } };
    // 방향키는 한 번에 한 쪽씩(미리보기를 여러 번 열어도 처리기는 하나만)
    if (window.__bvKey) document.removeEventListener('keydown', window.__bvKey, true);
    const key = e => {
      if ($('#modal').classList.contains('hide') || !$('#mbox').classList.contains('bigpv')) { document.removeEventListener('keydown', key, true); window.__bvKey = null; return; }
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat && Date.now() - (key.t || 0) < 120) return; key.t = Date.now();
      if (e.key === 'ArrowLeft') { if (i > 0) { i--; show(); } } else if (i < cls.pages.length - 1) { i++; show(); }
    };
    window.__bvKey = key; document.addEventListener('keydown', key, true);
    show();
  },
  masks(el) { maskModal(el.dataset.id); },
  anonpdf(el) { anonPdf(el.dataset.id); },
  anonmask(el) { if (ANON.cls) maskModal(ANON.cls.id, Number(el.dataset.no)); },
  tool(el) { try { sessionStorage.setItem('aigrader-tool', el.dataset.v); } catch (e) {} if (el.dataset.v === 'anon') { location.hash = '#/anon'; return; }
    let last = ''; try { last = localStorage.getItem('aigrader-route') || ''; } catch (e) {}
    location.hash = last && !/^#\/(start|anon)/.test(last) && routeAlive(last) ? last : '#/'; },
  anonpick() { anonPick(); },
  anonreset() { if (confirm('지금 파일과 가릴 곳을 지우고 처음부터 할까요?')) { anonClean(true); rerender(); } },
  anonskip(el) { const p = ANON.cls && ANON.cls.pages[Number(el.dataset.i)]; if (!p) return; p.skip = !p.skip; anonSplit(); rerender(); },
  morefiles(el) { filePick(true, el.dataset.id); },
  relink(el) { filePick(false, el.dataset.id); },
  renameclass(el) { if (document.querySelector(`[data-cren="${el.dataset.id}"]`)) { startClassRename(el.dataset.id); return; } const { cls } = findClass(el.dataset.id); const n = prompt('반 이름', cls.name); if (n && n.trim()) { snap(`'${cls.name}' 반 이름 바꾸기`); cls.name = n.trim(); save(); rerender(); } },
  async delclass(el) {
    const { task, cls } = findClass(el.dataset.id);
    if (!confirm(`'${cls.name}' 반의 답안 그림과 채점 기록을 모두 지울까요? (바로 되돌릴 수 있어요)`)) return;
    snap(`'${cls.name}' 반 지우기`); gcLater(cls.id);
    task.classes = task.classes.filter(k => k !== cls); save(true); location.hash = '#/t/' + task.id;
    undoToast(`'${cls.name}' 반을 지웠어요.`);
  },
  async batchgrade(el, e, only) {
    const { course, task, cls } = findClass(el.dataset.id); task._subject = course.name;
    if (!App.settings().apiKey) { settingsModal(); return; }
    if (!cls.masks.length && e !== 'again' && !confirm('이름 칸 가리기를 하지 않았습니다. 그래도 답안을 그대로 AI 로 보낼까요?')) return;
    const items = only || []; if (!only) for (let no = 1; no <= cls.size; no++) { const st = statusOf(cls, no); if (st === '채점 전') items.push(no); }
    if (!items.length) { toast('AI 채점할 학생이 없습니다(모두 채점했거나 답안이 없음).'); return; }
    if (jobFor('grade:' + cls.id)) { toast('이 반은 이미 AI 채점 중입니다.'); return; }
    if (needPrep(task, cls) || (keyOf(task, cls) && !keyOf(task, cls).checked && e !== 'again')) { prepGrade(task, cls, () => ACT.batchgrade(el, 'again', items)); return; }
    const lv = task.strict || '보통';
    const done = runBatch(`${task.name} · ${cls.name} AI 채점(${lv}) — ${items.length}명`, items,
      async (no, sig) => { await runAIGrade(task, cls, no, sig); const st = cls.students[no]; return 'AI ' + aiScoreOf(task, st) + '점' + (st.seteuk ? ' · 세특 ' + App.bytes(st.seteuk) + 'B' : ''); },
      { key: 'grade:' + cls.id, kind: 'grade', clsId: cls.id, where: '#/k/' + cls.id,
 });
    Promise.resolve(done).then(() => { const n = qSuspect(task, cls); if (n) { save(); softRefresh(cls.id); toast(`${n}개 문항은 학생마다 정답이 다를 수 있어요. 반 화면에서 확인해 주세요.`, 6000); } });
  },
  batchseteuk(el, e, only) {
    const { course, task, cls } = findClass(el.dataset.id); task._subject = course.name;
    if (!App.settings().apiKey) { settingsModal(); return; }
    const items = only || []; if (!only) for (let no = 1; no <= cls.size; no++) { const s = cls.students[no]; const st = statusOf(cls, no); if (s && !s.seteuk && (st === '채점 완료' || st === 'AI 채점')) items.push(no); }
    if (!items.length) { toast('세특을 만들 학생이 없습니다(채점된 학생 중 세특이 빈 학생만 만듭니다).'); return; }
    if (jobFor('seteuk:' + cls.id)) { toast('이 반은 이미 세특을 만드는 중입니다.'); return; }
    runBatch(`${task.name} · ${cls.name} 세특 — ${items.length}명`, items, async (no, sig) => { const r = await runSeteuk(task, cls, no, sig); return r.b + 'B'; },
      { key: 'seteuk:' + cls.id, kind: 'seteuk', clsId: cls.id, where: '#/k/' + cls.id });
  },
  xlsx(el) { xlsxClass(el.dataset.id); },
  mapview(el) { const { task } = findTask(el.dataset.id); const k = task.classes.find(x => keyOf(task, x)) || task.classes[0]; if (k) ACT.keyview({ dataset: { id: k.id } }); else toast('반을 먼저 추가해 주세요.'); },
  keyview(el) {
    const { course, task, cls } = findClass(el.dataset.id); task._subject = course.name;
    if (el.dataset.f != null) { keyModal(task, cls, null, el.dataset.f); return; }
    if (keyOf(task, cls)) { keyModal(task, cls); return; }
    if (!App.settings().apiKey) { settingsModal(); return; }
    prepGrade(task, cls, () => rerender());
  },
  async rejudge(el) {
    const { task, cls, no } = gctx; const s = stu(cls, no); if (!s.ai || !s.ai.answers) return;
    $$('.ansin').forEach(t => { const a = s.ai.answers[Number(t.dataset.ai)]; if (a) a.text = t.value; });
    el.disabled = true; el.textContent = '다시 판단하는 중…';
    if (!s.done) Object.assign(s, { touched: false, override: null, special: null, checks: [], pts: [], creason: null });
    try { await judgeInto(task, cls, no, s.ai.answers, undefined, { blank: s.ai.blank, unreadable: s.ai.unreadable }); await autoSeteuk(task, cls, no); if (gctx && gctx.no === no) rerender(); toast('고친 답으로 다시 판단했어요.'); }
    catch (e) { toast(e.message, 5000); el.disabled = false; el.textContent = '고친 답으로 다시 판단'; }
  },
  // AI 채점 다시: 학생을 골라서(채점 완료한 학생은 점수 그대로, AI 판단만 새로)
  regrade(el) {
    const { task, cls } = findClass(el.dataset.id);
    const nos = []; for (let no = 1; no <= cls.size; no++) { if (!AWAY_ST(statusOf(cls, no))) nos.push(no); }
    if (!nos.length) { toast('채점할 답안이 없어요.'); return; }
    const sel = new Set(el.pre ? nos.filter(no => el.pre.includes(no)) : nos.filter(no => statusOf(cls, no) !== '채점 완료'));
    const tag = no => ({ '채점 완료': '완료', 'AI 채점': '확인', '채점 전': '전' }[statusOf(cls, no)] || '') + (cls.students[no] && !cls.students[no].seteuk ? '·세특 없음' : '');
    pickModal({
      title: 'AI 채점 다시', note: "고른 학생만 다시 채점해요. '채점 완료'한 학생은 점수 그대로, AI 판단만 새로.",
      nos, sel, tag, quick: [['확인 필요', no => statusOf(cls, no) !== '채점 완료'], ['세특 없는 학생', no => !(cls.students[no] || {}).seteuk], ['채점 완료', no => statusOf(cls, no) === '채점 완료']],
      extra: `<div class="row" style="margin-top:12px"><span class="small muted">채점 기준</span>${strictSeg(task)}<span class="sp"></span><button class="lnk" data-act="keyview" data-id="${cls.id}">정답표 보기</button></div>
        <label class="f" style="margin-top:12px">채점 방향 메모 <span class="faint small">— AI 가 가장 먼저 따라요</span></label>
        <textarea class="in" id="rgdir" rows="2" placeholder="예) 물어본 것에 성실히 답하고 칸을 채웠으면 충족(내용의 깊이는 보지 않음)">${esc(task.question || '')}</textarea>
        <label class="opt" style="margin-top:10px"><input type="checkbox" id="rgread"><span>답안도 다시 읽기 <small class="faint">— 끄면 이미 읽은 답으로 판단만 다시 해요(빠르고 한도 절반). 쪽을 돌렸거나 잘못 읽었을 때 켜세요.</small></span></label>`,
      go: `${ic('bot')}다시 채점`,
      run: items => {
        cls._reuse = reread ? null : new Set(items);
        items.forEach(no => { const s = stu(cls, no); if (!s.done) s.regrade = true; });
        save(); G.sel = null; ACT.batchgrade({ dataset: { id: cls.id } }, null, items);
      },
    });
    let reread = false; const rg = $('#rgread'); if (rg) rg.onchange = () => { reread = rg.checked; };
    const rd = $('#rgdir'); if (rd) rd.oninput = () => { task.question = rd.value; save(); };
  },
  // 세특 다시 쓰기: 학생을 골라서(직접 고친 세특은 처음에 빼 둠)
  reseteuk(el) {
    const { cls } = findClass(el.dataset.id);
    const nos = [], edited = new Set();
    for (let no = 1; no <= cls.size; no++) {
      const s = cls.students[no]; const st = statusOf(cls, no);
      if (!s || !(st === '채점 완료' || st === 'AI 채점')) continue;
      nos.push(no); if (s.seteuk && s.seteukAI && s.seteuk !== s.seteukAI) edited.add(no);
    }
    if (!nos.length) { toast('먼저 채점해 주세요.'); return; }
    pickModal({
      title: '세특 다시 쓰기', note: edited.size ? `고른 학생만 새로 써요. 직접 고친 세특(${edited.size}명, '고침')은 빼 두었어요.` : '고른 학생만 새로 써요.',
      nos, sel: new Set(el.pre ? nos.filter(no => el.pre.includes(no)) : nos.filter(no => !edited.has(no))), tag: no => edited.has(no) ? '고침' : (cls.students[no].seteuk ? '' : '없음'),
      quick: [['세특 없는 학생', no => !cls.students[no].seteuk], ['직접 고친 것 빼고', no => !edited.has(no)]],
      go: `${ICON.wand}다시 쓰기`,
      run: items => { G.sel = null; ACT.batchseteuk({ dataset: { id: cls.id } }, null, items); },
    });
  },
  glogin() { closeModal(true); Sync.login().then(() => rerender()); },
  async glogout() {
    if (!confirm('구글 드라이브 저장을 끌까요? 이 컴퓨터의 기록은 그대로 남고, 드라이브의 기록도 지워지지 않습니다.')) return;
    await Sync.logout(); closeModal(true); rerender(); toast('로그아웃했습니다. 이제 이 컴퓨터에만 저장합니다.');
  },
  async gsyncnow() { closeModal(true); if (Sync.status().state === 'need') { await Sync.login(); return; } toast('드라이브와 맞추는 중…'); if (!(await Sync.pull())) await Sync.push(); },
  gsync() {
    const st = Sync.status();
    if (!st.user || st.state === 'need' || st.state === 'off') { Sync.login().then(() => rerender()); return; }
    settingsModal();
  },
  jobstop(el) { const j = JOBS.find(x => x.id === el.dataset.j); if (j) { j.ctl.abort(); j.phase = '멈추는 중…(지금 보낸 학생까지)'; renderJobs(); } },
  jobclose(el) { const k = JOBS.findIndex(x => x.id === el.dataset.j); if (k >= 0) { if (JOBS[k].resume) pendDel(JOBS[k].key); JOBS.splice(k, 1); } renderJobs(); },
  jobresume(el) {
    const k = JOBS.findIndex(x => x.id === el.dataset.j); if (k < 0) return;
    const p = JOBS[k].resume; JOBS.splice(k, 1); pendDel(p.key); renderJobs();
    const only = Array.isArray(p.left) && p.left.length ? p.left : undefined; // 남은 학생부터
    ACT[p.kind === 'grade' ? 'batchgrade' : 'batchseteuk']({ dataset: { id: p.clsId } }, only ? 'again' : undefined, only);
  },
  qtostudent(el) {
    const { course, task, cls } = findClass(el.dataset.id); task._subject = course.name; const q = el.dataset.q;
    const key = keyOf(task, cls); if (!key) return;
    (key.answers || []).filter(a => String(a.no).split(/[-(.\s]/)[0] === q).forEach(a => { a.type = 'student'; a.rule = a.rule || '학생이 적은 조건·관찰 결과에서 결론을 올바르게 끌어냈는지(자기 자료와 결론이 서로 맞으면 맞음)'; });
    delete cls.qflags[q]; save();
    const i = key.crit.findIndex(c => c.qnos === q);
    const items = Object.keys(cls.students).map(Number).filter(no => { const s = cls.students[no]; return s.ai && s.ai.answers && !s.done && i >= 0 && !finalMet(task, s, i); });
    if (!items.length) { rerender(); toast('다시 판단할 학생이 없어요.'); return; }
    cls._reuse = new Set(items);
    items.forEach(no => { const s = stu(cls, no); if (!s.done) s.regrade = true; });
    toast(`${q}번을 학생 조건에 따라 판단하도록 바꿨어요. 틀림이었던 ${items.length}명을 다시 판단해요(이미 읽은 답 사용).`, 4000);
    ACT.batchgrade({ dataset: { id: cls.id } }, 'again', items);
  },
  qflagoff(el) { const { cls } = findClass(el.dataset.id); cls.qflags = {}; save(); rerender(); },
  jobbtn(el) { const j = JOBS.find(x => x.id === el.dataset.j); if (j && j.onBtn) j.onBtn(); },
  jobtoggle(el) { const j = JOBS.find(x => x.id === el.dataset.j); if (j) { j.open = !j.open; renderJobs(); } },
  strict(el) {
    const { task } = findTask(el.dataset.id); if (!task) return;
    task.strict = el.dataset.v; save(); rerender();
    $$('#mbox .seg button').forEach(b => b.classList.toggle('on', b.dataset.v === el.dataset.v));
    toast(`${el.dataset.v} 기준 — 다음 AI 채점부터 적용`, 2500);
  },
  xlsxall(el) { xlsxAll(el.dataset.id, el.dataset.n); },
  seteukx(el) { xlsxSeteuk(el.dataset.id, el.dataset.n); },
  neis(el) { neisModal(el.dataset.id, el.dataset.n); },
  awayrule(el) { awayRuleModal(el.dataset.id); },
  skipedit(el) { skipModal(el.dataset.id, el.dataset.n); },
  skipadd(el) {
    const c = findCourse(el.dataset.id); if (!c) return;
    c.skipNos = c.skipNos || {}; const k = tkey(el.dataset.n);
    c.skipNos[k] = [...new Set([...(c.skipNos[k] || []), ...el.dataset.v.split(',').map(Number)])].sort((a, b) => a - b);
    save(); rerender(); toast(`${el.dataset.v}번을 명단에서 뺐어요. '뺀 번호 고치기'로 되돌릴 수 있어요.`, 3500);
  },
  // ---- 채점 화면
  vtab(el) { G.tab = el.dataset.t; rerender(); },
  gotoq(el, e) {
    if (e) { e.preventDefault(); e.stopPropagation(); }
    G.tab = 'key'; G.keyQ = String(el.dataset.q).split(/\s*,\s*/)[0]; rerender();
    setTimeout(() => { const r = document.querySelector('.gkey .gk-r.on'); if (r) r.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 50);
  },
  pg(el) { const sub = subOf(gctx.cls, gctx.no); G.page = Math.max(0, Math.min(sub.pages.length - 1, G.page + Number(el.dataset.d))); rerender(); },
  pgset(el) { G.page = Number(el.dataset.i); rerender(); },
  rot() { G.rot = (G.rot + 90) % 360; rerender(); },
  zoom(el) { const d = Number(el.dataset.d); G.zoom = d ? Math.max(0.4, Math.min(3, G.zoom + d)) : 1; rerender(); },
  maskview() { G.showMask = !G.showMask; rerender(); },
  splittask(el) {
    const { course, task } = findTask(el.dataset.id);
    splitAsk(course, [task], () => { if (!el.dataset.stay) location.hash = '#/c/' + course.id; rerender(); });
  },
  splitask(el) { const c = findCourse(el.dataset.id); splitAsk(c, c.tasks.filter(t => partsOf(t) && !t.classes.length), () => rerender()); },
  copytask(el) {
    const { course, task } = findTask(el.dataset.id); snap(`'${task.name}' 복사`);
    const c = copyTask(course, task);
    if (el.dataset.stay) { rerender(); toast(`'${c.name}'을 만들었어요. 카드 제목을 두 번 눌러 이름을 바꿀 수 있어요.`, 3500); return; }
    toast('복사본을 만들었어요. 이름과 채점 기준을 고쳐 쓰세요.', 3000);
    location.hash = '#/t/' + c.id;
  },
  tree(el) {
    toggleTree(el.dataset.id);
  },
  renametask(el) { startRename(el.dataset.id); },
  mergetask(el) { const { course } = findTask(el.dataset.id); mergeAsk(course, el.dataset.id); },
  mergeask(el) { mergeAsk(findCourse(el.dataset.id), ''); },
  quotahelp(el) { quotaHelp(!!el.closest('#mbox')); },
  why() { G.why = !G.why; try { localStorage.setItem('aigrader-why', G.why ? '1' : '0'); } catch (e) {} rerender(); },
  whyreset(el) { const s = stu(gctx.cls, gctx.no); if (s.creason) delete s.creason[el.dataset.i]; save(); rerender(); },
  qopen(el) {
    const s = stu(gctx.cls, gctx.no); const i = Number(el.dataset.i); const q = s.qmarks[i];
    G.tab = 'img';
    if (q.x == null) { G.addMark = i; G.openQ = null; G.page = q.page; toast(`${q.no}번 표시를 둘 자리를 답안지에서 누르세요.`, 3000); }
    else { G.addMark = null; G.page = q.page; G.openQ = i; G.rot = 0; }
    rerender();
  },
  qadd() { G.addMark = G.addMark === -1 ? null : -1; G.openQ = null; if (G.addMark != null) { G.tab = 'img'; G.rot = 0; toast('답안지에서 표시를 둘 자리를 누르세요.', 2500); } rerender(); },
  stu(el) { const n = navStep(gctx.task, gctx.cls, gctx.no, Number(el.dataset.d)); if (n) location.hash = `#/g/${gctx.kid}/${n}`; },
  status(el) {
    const s = stu(gctx.cls, gctx.no); s.status = el.dataset.v;
    if (s.status === '미응시' && subOf(gctx.cls, gctx.no)) toast('이 번호에 답안이 배정돼 있습니다. 답안 나누기에서 번호를 확인하세요.', 4000);
    save(); rerender();
  },
  chk(el) {
    const { task, cls, no } = gctx; const s = stu(cls, no); const n = task.criteria.length;
    if (!s.touched) { s.checks = Array(n).fill(false); s.pts = Array(n).fill(0); }
    s.checks[Number(el.dataset.i)] = el.checked; s.touched = true; s.override = null; s.special = null; if (s.seteuk) s.seteukStale = true; save(); rerender();
  },
  setscore(el) { const s = stu(gctx.cls, gctx.no); s.override = Number(el.dataset.v); s.special = null; save(); rerender(); },
  special(el) { const s = stu(gctx.cls, gctx.no); const v = Number(el.dataset.v); s.special = s.special === v ? null : v; save(); rerender(); },
  allcheck(el) { const s = stu(gctx.cls, gctx.no); const v = el.dataset.v === '1'; s.checks = gctx.task.criteria.map(() => v); s.touched = true; s.override = null; s.special = null; if (s.seteuk) s.seteukStale = true; save(); rerender(); },
  resetscore() { const s = stu(gctx.cls, gctx.no); Object.assign(s, { checks: [], pts: [], touched: false, override: null, special: null, done: false }); save(); rerender(); },
  applyai() { const s = stu(gctx.cls, gctx.no); applyAI(gctx.task, s); save(); rerender(); toast('AI 판단을 적용했습니다.'); },
  copyfb() { const s = stu(gctx.cls, gctx.no); s.feedback = s.ai.feedback; save(); rerender(); },
  async aigrade(el, e) {
    const { task, cls, no } = gctx;
    if (!App.settings().apiKey) { settingsModal(); return; }
    if (!cls.masks.length && e !== 'again' && !confirm('이름 칸 가리기를 하지 않았습니다. 답안을 그대로 AI 로 보낼까요?')) return;
    if (needPrep(task, cls) || (keyOf(task, cls) && !keyOf(task, cls).checked && e !== 'again')) { prepGrade(task, cls, () => { const b = $('[data-act="aigrade"]'); if (b) ACT.aigrade(b, 'again'); }); return; }
    el.disabled = true;
    el.innerHTML = 'AI 가 답안을 읽고 판단하는 중…';
    const s0 = stu(cls, no);
    if (s0.ai && !s0.done) Object.assign(s0, { touched: false, override: null, special: null, checks: [], pts: [], creason: null });
    try { await runAIGrade(task, cls, no); if (gctx && gctx.no === no) rerender(); toast(`${no}번 AI 채점: ${aiScoreOf(task, cls.students[no])}점`); }
    catch (e) { toast(e.message, 5000); el.disabled = false; el.textContent = 'AI 채점 실행'; }
  },
  async mkseteuk(el) {
    const { task, cls, no } = gctx;
    if (!App.settings().apiKey) { settingsModal(); return; }
    const s = stu(cls, no);
    if (!s.touched && !s.ai && s.special == null && s.override == null) { toast('먼저 채점하거나 AI 채점을 실행해 주세요.'); return; }
    el.disabled = true; el.textContent = '세특 쓰는 중…';
    try { const r = await runSeteuk(task, cls, no); if (gctx && gctx.no === no) rerender(); if (r.none) { toast(r.none + ' 관찰 메모를 적으면 그 내용으로 쓸 수 있어요.', 4500); return; } toast(`세특 ${r.b}바이트${r.dist ? ' — 목표 범위를 벗어나 직접 다듬어 주세요' : ''}`, 3500); }
    catch (e) { toast(e.message, 5000); el.disabled = false; el.textContent = '세특 만들기'; }
  },
  finish() {
    const { task, cls, no } = gctx; const s = stu(cls, no);
    if (scoreOf(task, s) == null && !s.status) { toast('점수를 정하거나 미제출·미응시를 고르세요.'); return; }
    s.done = true; save();
    if (s.seteuk && s.seteukStale && App.settings().apiKey) { // 선생님 판단대로 세특을 뒤에서 다시
      const n0 = no; runSeteuk(task, cls, n0).then(r => { toast(`${n0}번 세특을 선생님 판단대로 다시 썼어요(${r.b}B).`, 3000); softRefresh(cls.id, n0); }).catch(e => toast(`${n0}번 세특 다시 쓰기 실패: ${e.message}`, 4000));
    }
    // 보던 목록 순서에서 다음으로 채점할 학생(채점 전·AI 채점)으로
    const todo = x => { const st = statusOf(cls, x); return st === '채점 전' || st === 'AI 채점'; };
    let next = null, x = no;
    while ((x = navStep(task, cls, x, 1))) { if (todo(x)) { next = x; break; } }
    if (!next) next = firstTodo(cls);
    if (next) location.hash = `#/g/${cls.id}/${next}`; else { rerender(); toast('이 반 채점을 모두 마쳤습니다.'); }
  },
  // ---- 백업
  backup() {
    const blob = new Blob([JSON.stringify({ app: 'ai-grader', v: 1, savedAt: new Date().toISOString(), state: S }, null, 1)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = `ai-grader-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click();
    toast('채점 기록을 저장했습니다(답안 그림은 빠짐).');
  },
  restore() {
    closeModal(true);
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json';
    inp.onchange = async () => {
      try {
        const j = JSON.parse(await inp.files[0].text());
        if (j.app !== 'ai-grader') throw new Error('이 앱의 백업 파일이 아닙니다.');
        if (!confirm('지금 기록을 백업 파일 내용으로 바꿀까요?')) return;
        S = j.state; save(true); route(); toast('불러왔습니다. 답안 그림은 반 화면에서 PDF 를 다시 연결하세요.', 4000);
      } catch (e) { toast(e.message, 4000); }
    };
    inp.click();
  },
};
function curTask() { const id = location.hash.split('/')[2]; return findTask(id).task; }
function gPages() { return findClass(location.hash.split('/')[2]); }
function filePick(more, kid, replace) {
  const { cls } = findClass(kid);
  const inp = document.createElement('input'); inp.type = 'file'; inp.multiple = true; inp.accept = '.pdf,image/*';
  inp.onchange = async () => {
    if (!inp.files.length) return;
    if (replace) { snap('파일 바꾸기'); removePages(cls, () => true); cls.oriented = false; }
    modal(`<h2>${replace ? '파일 바꾸기' : more ? '파일 더 올리기' : 'PDF 다시 연결'}</h2><p id="fmsg" class="small"></p><div class="prog"><i id="fbar"></i></div>`);
    $('#modal').dataset.lock = '1';
    try {
      const n = await addPages(cls, [...inp.files], (m, f) => { $('#fmsg').textContent = m; $('#fbar').style.width = f * 100 + '%'; }, more ? null : cls.pages.map(p => p.id));
      if (more) { if (!cls.starts.length) splitEvery(cls, cls.perStudent || 1); else rebuildSubs(cls); }
      else { cls._noimg = false; if (n !== cls.pages.length) toast(`쪽 수가 다릅니다(원래 ${cls.pages.length}쪽, 올린 파일 ${n}쪽). 같은 파일인지 확인하세요.`, 5000); }
      save(true);
    } catch (e) { toast(e.message, 4000); }
    delete $('#modal').dataset.lock; closeModal(); rerender();
    if (replace) { undoToast('새 파일로 바꿨어요.'); if (needOrient(cls)) orientJob(cls); }
  };
  inp.click();
}

document.addEventListener('click', e => {
  // 열린 '더 보기' 메뉴: 안의 항목을 누르거나 바깥을 누르면 닫는다
  $$('details.menu[open]').forEach(d => { if (!d.contains(e.target) || e.target.closest('.mlist a,.mlist button')) d.open = false; });
  const go = e.target.closest('[data-go]');
  const a = e.target.closest('[data-act]');
  if (a && a.tagName !== 'INPUT' || a && a.type === 'checkbox' || a && a.type === 'radio') {
    const fn = ACT[a.dataset.act];
    if (fn) { if (a.tagName === 'BUTTON') a.blur(); fn(a, e); return; }
  }
  if (go && !e.target.closest('a,button,input,select,textarea')) location.hash = go.dataset.go;
});
// 반 이름을 제목에서 바로 바꾸기
function startClassRename(kid) {
  const { cls } = findClass(kid); const el = document.querySelector(`[data-cren="${kid}"]`); if (!cls || !el) return;
  const inp = document.createElement('input'); inp.className = 'in cname-in'; inp.value = cls.name; inp.placeholder = '예: 1학년 5반';
  el.replaceWith(inp); inp.focus(); inp.select();
  let done = false;
  const end = ok => { if (done) return; done = true; const v = inp.value.trim(); if (ok && v && v !== cls.name) { snap(`'${cls.name}' 반 이름 바꾸기`); cls.name = v; save(); toast(`'${v}'(으)로 바꿨어요.`); } rerender(); };
  inp.onkeydown = e => { if (e.key === 'Enter') end(true); else if (e.key === 'Escape') end(false); };
  inp.onblur = () => end(true);
}
document.addEventListener('dblclick', e => { const t = e.target.closest && e.target.closest('[data-cren]'); if (t) startClassRename(t.dataset.cren); });
function startRename(tid) {
  const { task } = findTask(tid); if (!task) return;
  const el = document.querySelector(`[data-ren="${tid}"]`);
  if (!el) { const n = prompt('수행평가 이름', task.name); if (n && n.trim()) { task.name = n.trim(); save(); rerender(); } return; }
  const inp = document.createElement('input'); inp.className = 'in tk-in'; inp.value = task.name;
  el.replaceWith(inp); inp.focus(); inp.select();
  let done = false;
  const end = ok => { if (done) return; done = true; if (ok && inp.value.trim() && inp.value.trim() !== task.name) { snap(`'${task.name}' 이름 바꾸기`); task.name = inp.value.trim(); save(); toast('이름을 바꿨어요. (Ctrl+Z 되돌리기)'); } rerender(); };
  inp.onkeydown = e => { if (e.key === 'Enter') end(true); else if (e.key === 'Escape') end(false); };
  inp.onblur = () => end(true);
}
// 채점 화면의 답안 그림: 크게 보면 손 모양으로 잡아 끌어 옮긴다(표시 넣기 중에는 끄지 않음)
let VPAN = null;
const vpScroll = vp => vp.scrollWidth > vp.clientWidth + 1 || vp.scrollHeight > vp.clientHeight + 1;
document.addEventListener('mouseover', e => { const vp = e.target.closest && e.target.closest('#vpage'); if (vp) vp.classList.toggle('pannable', vpScroll(vp) && !G.addMark); });
document.addEventListener('mousedown', e => {
  const vp = e.target.closest && e.target.closest('#vpage');
  if (!vp || e.button || G.addMark || e.target.closest('button,input,textarea,select,a,[data-act],.tr') || !vpScroll(vp)) return;
  VPAN = { vp, x: e.clientX, y: e.clientY, l: vp.scrollLeft, t: vp.scrollTop }; vp.classList.add('drag'); e.preventDefault();
});
document.addEventListener('dragstart', e => { if (e.target.closest && e.target.closest('#vpage, .kbox .mapimg')) e.preventDefault(); });
document.addEventListener('mousemove', e => { if (!VPAN) return; VPAN.vp.scrollLeft = VPAN.l - (e.clientX - VPAN.x); VPAN.vp.scrollTop = VPAN.t - (e.clientY - VPAN.y); });
document.addEventListener('mouseup', () => { if (VPAN) { VPAN.vp.classList.remove('drag'); VPAN = null; } });
document.addEventListener('dblclick', e => { const t = e.target.closest('[data-ren]'); if (t) startRename(t.dataset.ren); });
document.addEventListener('change', e => {
  if (e.target.matches && e.target.matches('[data-cbyte]')) {
    const c = findCourse(e.target.dataset.id); if (!c) return;
    const v = Math.max(0, Number(e.target.value) || 0);
    if (e.target.dataset.cbyte === 'min') c.byteMin = v || null; else c.byteMax = v || null;
    save(); const r = rangeFor(c.tasks[0] || null);
    toast(c.byteMin || c.byteMax ? `${c.name} 세특은 ${c.byteMin || App.settings().byteMin}~${c.byteMax || App.settings().byteMax}바이트로 써요.` : `${c.name}은 설정값 길이를 써요.`, 3000);
    return;
  }
  if (e.target.matches && e.target.matches('[data-sform]') && typeof gctx !== 'undefined' && gctx) {
    const { task, cls, no } = gctx; const s = stu(cls, no); const f = normForm(e.target.value);
    if (f === stuForm(cls, no) && s.formBy === 'teacher') return;
    s.form = f; s.formBy = 'teacher'; s.formWarn = ''; save();
    if (!s.ai) { rerender(); toast(`${f ? f + '형' : '형 없음'}으로 정했어요.`); return; }
    toast(`${f ? f + '형' : '형 없음'}으로 바꿨어요. ${(task.keys || {})[f] ? '그 형의 정답표로' : '그 형의 정답표를 만든 뒤'} 다시 채점해요.`, 3500);
    const b = $('[data-act="aigrade"]'); if (b) ACT.aigrade(b, 'again'); else rerender();
    return;
  }
  const a = e.target.closest('[data-act-change]');
  if (a && ACT[a.dataset.actChange]) ACT[a.dataset.actChange](a, e);
});
document.addEventListener('keydown', e => {
  // Ctrl+Z 되돌리기, Ctrl+Y·Ctrl+Shift+Z 다시 하기(글을 쓰는 칸에서는 그 칸의 되돌리기)
  if ((e.ctrlKey || e.metaKey) && !e.altKey && /^[zy]$/i.test(e.key) && !(e.target.closest && e.target.closest('input,textarea,select,[contenteditable]'))) {
    e.preventDefault(); if (e.key.toLowerCase() === 'y' || e.shiftKey) ACT.redo(); else ACT.undo(); return;
  }
  const typingAny = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
  if (e.key === '?' && !typingAny && $('#modal').classList.contains('hide')) { helpModal(); return; }
  if (e.key === '/' && !typingAny && $('#modal').classList.contains('hide')) { e.preventDefault(); const q = $('#q'); if (q) { if (getComputedStyle($('.sbox')).display === 'none') document.body.classList.add('msearch'); q.focus(); q.select(); } return; }
  if (e.key === 'Escape' && $('.sg.sheet')) { closeSheet(); return; }
  if (!location.hash.startsWith('#/g/') || !gctx) { if (e.key === 'Escape') closeModal(); return; }
  if (!$('#modal').classList.contains('hide')) { if (e.key === 'Escape') closeModal(); return; }
  const typing = typingAny && document.activeElement.type !== 'checkbox' && document.activeElement.type !== 'radio';
  if (e.ctrlKey && e.key === 'Enter') { e.preventDefault(); ACT.finish(); return; }
  if (typing) return;
  // Enter 만 눌러도 채점 완료 후 다음(단추·링크에 초점이 있으면 그 단추를 누르게 둔다)
  if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && !e.isComposing && !e.repeat && !/BUTTON|^A$/.test(document.activeElement.tagName)) { e.preventDefault(); ACT.finish(); return; }
  if (!e.ctrlKey && !e.metaKey && !e.altKey && ['KeyQ', 'KeyW', 'KeyE'].includes(e.code)) { e.preventDefault(); G.tab = { KeyQ: 'img', KeyW: 'txt', KeyE: 'key' }[e.code]; G.addMark = null; rerender(); return; }
  if (!e.ctrlKey && !e.metaKey && !e.altKey && (e.code === 'KeyM' || e.key === '+' || e.code === 'NumpadAdd')) { e.preventDefault(); markAtMouse(); return; }
  if (!e.ctrlKey && !e.metaKey && !e.altKey && (e.code === 'Comma' || e.code === 'Period')) { e.preventDefault(); pageStep(e.code === 'Period' ? 1 : -1); return; }
  if (e.key === 'ArrowLeft') ACT.stu({ dataset: { d: -1 } });
  else if (e.key === 'ArrowRight') ACT.stu({ dataset: { d: 1 } });
  else if (e.key === 'Escape') { if (G.openQ != null) { G.openQ = null; rerender(); } else location.hash = listBack(gctx.kid); }
  else if (/^[1-9]$/.test(e.key)) {
    const box = $(`[data-act="chk"][data-i="${Number(e.key) - 1}"]`);
    if (box) { box.checked = !box.checked; ACT.chk(box); }
  }
});

// < > : 이 학생의 쪽을 하나씩, 첫·마지막 쪽을 넘으면 이전·다음 학생으로
function pageStep(d) {
  const sub = subOf(gctx.cls, gctx.no), n = sub ? sub.pages.length : 1;
  if (G.tab !== 'img') { G.tab = 'img'; }
  const p = G.page + d;
  if (sub && p >= 0 && p < n) { G.page = p; G.openQ = null; G.addMark = null; rerender(); return; }
  const nx = navStep(gctx.task, gctx.cls, gctx.no, d);
  if (!nx) { toast(d > 0 ? '마지막 학생의 마지막 쪽이에요.' : '첫 학생의 첫 쪽이에요.', 1500); return; }
  G.goLast = d < 0; location.hash = `#/g/${gctx.kid}/${nx}`;
}
// 마우스가 답안지 위에 있으면 그 자리에 바로 표시, 아니면 '표시' 모드(누른 곳에 표시)
function markAtMouse() {
  if (G.tab !== 'img' || G.rot || !G.mouse) { ACT.qadd(); return; }
  const { x, y } = G.mouse; if (x < 0 || x > 1 || y < 0 || y > 1) { ACT.qadd(); return; }
  const s = stu(gctx.cls, gctx.no); s.qmarks = s.qmarks || [];
  const nos = s.qmarks.map(q => parseInt(q.no) || 0);
  s.qmarks.push({ no: String((Math.max(0, ...nos) || 0) + 1), mark: 'X', reason: '', page: G.page, x, y });
  s.qmarksEdited = true; G.addMark = null; G.openQ = s.qmarks.length - 1; save(); rerender();
}
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; }
  catch (e) {
    const ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (e2) {} ta.remove();
    if (!ok) toast('복사하지 못했습니다. 글을 직접 선택해 복사해 주세요.'); return ok;
  }
}
function themeLabel() {
  const r = document.documentElement; const dark = r.dataset.theme ? r.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  const l = $('#themelb'); if (l) l.textContent = dark ? '밝게' : '어둡게';
}
// 오래 걸리는 일(PDF 그리기·한꺼번에 채점) 중에 창을 닫으려 하면 한 번 묻는다
let BUSY = 0;
window.addEventListener('beforeunload', e => { if (BUSY > 0) { e.preventDefault(); e.returnValue = ''; } });
// 창을 닫거나 다른 창으로 넘어갈 때: 고치던 칸을 반영하고 곧바로 저장(0.3초 기다리지 않음)
function flushNow() {
  const a = document.activeElement;
  if (a && a.matches && a.matches('[data-f]')) a.dispatchEvent(new Event('change', { bubbles: true }));
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; save(true); }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushNow(); });
window.addEventListener('pagehide', flushNow);
// 마지막으로 본 화면을 기억했다가 다시 열면 그 화면에서 시작
window.addEventListener('hashchange', () => { try { localStorage.setItem('aigrader-route', location.hash); } catch (e) {} });
function routeAlive(h) {
  const m = (h || '').match(/^#\/(c|t|k|g|s)\/([^/]+)(?:\/(.+))?$/);
  if (!m) return false;
  if (m[1] === 'c' || m[1] === 's') return !!findCourse(m[2]);
  if (m[1] === 't') return !!findTask(m[2]).task;
  const { cls } = findClass(m[2]);
  if (!cls) return false;
  return m[1] === 'k' || Number(m[3]) <= cls.size;
}

// 처음 화면 어디에든 계획서 파일을 끌어 놓으면 분석
let dragN = 0;
document.addEventListener('dragenter', e => { if (curCtx().kind === 'home' && [...(e.dataTransfer.types || [])].includes('Files')) { dragN++; document.body.classList.add('dragging'); } });
document.addEventListener('dragleave', () => { if (--dragN <= 0) { dragN = 0; document.body.classList.remove('dragging'); } });
document.addEventListener('dragover', e => { if (curCtx().kind === 'home') e.preventDefault(); });
document.addEventListener('drop', e => {
  dragN = 0; document.body.classList.remove('dragging');
  if (curCtx().kind !== 'home' || e.target.closest('.drop')) return;
  e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) startPlan({ file: f });
});

const GICON = '<svg class="ic" viewBox="0 0 24 24"><path d="M7.7 3h8.6l5.2 9-4.3 7.5H6.8L2.5 12z"/><path d="M7.7 3l8.6 16.5M16.3 3L7.7 19.5M2.5 12h19"/></svg>';
function renderGsync() {
  const b = $('#gsync'); if (!b || typeof Sync === 'undefined' || !Sync.enabled()) return;
  const st = Sync.status();
  // 로그인·로그아웃이 바뀌면 화면(첫 화면 안내, 메뉴 아래 문구)도 다시 그린다
  if (renderGsync.user !== undefined && renderGsync.user !== (st.user || '')) setTimeout(() => route({ keepSide: true }), 0);
  renderGsync.user = st.user || '';
  b.classList.remove('hide', 'ok', 'need', 'busy', 'err');
  if (!st.user) { b.innerHTML = `${GICON}<span class="lb">로그인</span>`; b.title = '구글 로그인 — 내 드라이브에 저장하고 다른 컴퓨터에서 이어서 하기'; return; }
  const cls = { ok: 'ok', need: 'need', busy: 'busy', error: 'err' }[st.state] || '';
  if (cls) b.classList.add(cls);
  const lb = st.state === 'need' ? '다시 연결' : st.state === 'error' ? '오류' : '';
  b.classList.toggle('q', !lb);
  b.innerHTML = `${GICON}${lb ? `<span class="lb">${lb}</span>` : ''}`;
  b.title = `${st.user}\n${st.note || ''}`;
}
/* ================= 시작 ================= */
(async () => {
  try { const th = localStorage.getItem('aigrader-theme'); if (th) document.documentElement.dataset.theme = th; } catch (e) {}
  try { if (localStorage.getItem('aigrader-sideoff')) document.body.classList.add('side-off'); } catch (e) {}
  themeLabel();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', themeLabel);
  if (!gateOK()) await showGate(); else VISITS = visits(); // 시작 화면 잠금
  try { const st = await DB.get('kv', 'state'); if (st && st.courses) S = st; }
  catch (e) { toast('저장소를 열 수 없습니다(사생활 보호 창?). 이 창을 닫으면 기록이 사라집니다.', 6000); }
  // 브라우저가 공간이 부족할 때 기록을 지우지 않도록 요청(지원하는 브라우저만)
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}
  let picked = ''; try { picked = sessionStorage.getItem('aigrader-tool') || ''; } catch (e) {}
  if (!picked && (!location.hash || location.hash === '#/' || location.hash === '#')) history.replaceState(null, '', '#/start');
  else if (!location.hash || location.hash === '#/' || location.hash === '#') {
    let last = ''; try { last = localStorage.getItem('aigrader-route') || ''; } catch (e) {}
    if (last && last !== '#/' && routeAlive(last)) { history.replaceState(null, '', last); toast('지난번에 보던 화면에서 이어 갑니다.', 2500); }
  }
  try { const m = mergeSameCourses(); if (m) { save(); setTimeout(() => toast(`이름이 같은 과목 ${m}개를 하나로 모았어요.`, 3500), 1500); } } catch (e) {}
  // 예전 '다시 채점'이 중간에 멈춰 점수가 비어 있던 학생: 이전 AI 판단을 넣어 두고, 아직 남은 작업이면 '다시 채점' 표시
  try {
    const left = new Map(); pendGet().forEach(p => (p.left || []).forEach(no => left.set(p.clsId + ':' + no, 1)));
    let fixed = 0;
    S.courses.forEach(c => c.tasks.forEach(t => t.classes.forEach(k => Object.entries(k.students || {}).forEach(([no, x]) => {
      if (x.ai && x.ai.criteria && !x.touched && x.special == null && x.override == null && !x.done) { applyAI(t, x); if (left.has(k.id + ':' + no)) x.regrade = true; fixed++; }
    }))));
    if (fixed) save();
  } catch (e) {}
  route();
  resumeJobs();
  setTimeout(gcImgs, 8000); setTimeout(anonClean, 9000);
  if (typeof Sync !== 'undefined') { Sync.onChange(renderGsync); renderGsync(); Sync.boot(); }
  AI.onUsage((u, ev) => {
    renderQuota(); const el = $('#susage'); if (el) el.innerHTML = usageHTML();
    if (ev && ev.kind === 'day') toast(`${ev.model} 오늘 무료 한도를 다 써서 ${ev.next || '다른 모델'}(으)로 이어 가요.`, 5000);
  });
  renderQuota(); setInterval(quotaTick, 1000);
})();
