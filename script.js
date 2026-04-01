/* ── Firebase ───────────────────────────────────────── */
const firebaseConfig = {
  apiKey:            'AIzaSyBZ8D8CLGGFk80zo4DfyYS16nkRwFmP_5o',
  authDomain:        'selfcarekh-todo-backend.firebaseapp.com',
  projectId:         'selfcarekh-todo-backend',
  storageBucket:     'selfcarekh-todo-backend.firebasestorage.app',
  messagingSenderId: '1092975657088',
  appId:             '1:1092975657088:web:d58812481042176275e665',
  databaseURL:       'https://selfcarekh-todo-backend-default-rtdb.firebaseio.com',
};

firebase.initializeApp(firebaseConfig);
const todoRef = firebase.database().ref('todos/main');

/* ── State ─────────────────────────────────────────── */
const SECTIONS = ['today', 'tomorrow', 'memo'];
const CACHE_KEY = 'todo-cache';

let state = { today: [], tomorrow: [], memo: [] };
let initialized = false;
let pendingWrites = 0;

// 로컬 캐시 즉시 복원 → 페이지 로드 시 빈 화면 없음
(function applyCache() {
  try {
    const cached = localStorage.getItem(CACHE_KEY);
    if (cached) {
      const parsed = JSON.parse(cached);
      state.today    = parsed.today    ?? [];
      state.tomorrow = parsed.tomorrow ?? [];
      state.memo     = parsed.memo     ?? [];
    }
  } catch (_) {}
})();

function saveState() {
  const data = { today: state.today, tomorrow: state.tomorrow, memo: state.memo };
  localStorage.setItem(CACHE_KEY, JSON.stringify(data));
  pendingWrites++;
  todoRef.set(data)
    .then(() => { pendingWrites = Math.max(0, pendingWrites - 1); })
    .catch(e => { pendingWrites = Math.max(0, pendingWrites - 1); console.error('RTDB save failed:', e); });
}

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

/* ── Render ─────────────────────────────────────────── */
function buildItemEl(item, section) {
  const li = document.createElement('li');
  li.className = `task-item${item.done ? ' done' : ''}`;
  li.dataset.id = item.id;
  li.dataset.section = section;

  const checkBtn = document.createElement('button');
  checkBtn.className = 'task-check';
  checkBtn.setAttribute('aria-label', item.done ? '완료 취소' : '완료');
  applyCheckColor(checkBtn, item);

  const body = document.createElement('div');
  body.className = 'task-body';

  const textSpan = document.createElement('span');
  textSpan.className = 'task-text';
  textSpan.textContent = item.text;
  body.appendChild(textSpan);

  const actions = document.createElement('div');
  actions.className = 'task-actions';
  actions.innerHTML = `
    <button class="btn-edit" title="수정" aria-label="수정">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
        <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
      </svg>
    </button>
    <button class="btn-delete" title="삭제" aria-label="삭제">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
      </svg>
    </button>`;

  li.append(checkBtn, body, actions);
  return li;
}

function applyCheckColor(checkBtn, item) {
  if (!item.done && item.color) {
    checkBtn.style.borderColor = item.color;
    checkBtn.style.borderWidth = '2.5px';
  } else {
    checkBtn.style.borderColor = '';
    checkBtn.style.borderWidth = '';
  }
}

function syncEmptyState(section) {
  const list = document.getElementById(`list-${section}`);
  const existing = list.querySelector('.empty-state');
  if (!state[section].length) {
    if (!existing) {
      const li = document.createElement('li');
      li.className = 'empty-state';
      li.textContent = '항목이 없습니다';
      list.appendChild(li);
    }
  } else {
    if (existing) existing.remove();
  }
}

// Full re-render only on initial load
function renderSection(section) {
  const list = document.getElementById(`list-${section}`);
  list.innerHTML = '';
  state[section].forEach(item => list.appendChild(buildItemEl(item, section)));
  syncEmptyState(section);
}

function renderAll() {
  SECTIONS.forEach(renderSection);
}

// Add a single new item without touching existing DOM
function domAddItem(section, item) {
  const list = document.getElementById(`list-${section}`);
  const el = buildItemEl(item, section);
  list.appendChild(el);
  syncEmptyState(section);
}

// Toggle done state in-place without re-render
function domToggleItem(section, id) {
  const list = document.getElementById(`list-${section}`);
  const li = list.querySelector(`[data-id="${id}"]`);
  if (!li) return;
  const item = state[section].find(t => t.id === id);
  if (!item) return;
  li.classList.toggle('done', item.done);
  const checkBtn = li.querySelector('.task-check');
  checkBtn.setAttribute('aria-label', item.done ? '완료 취소' : '완료');
  applyCheckColor(checkBtn, item);
}

// Update text/color in-place without re-render
function domUpdateItem(section, id) {
  const list = document.getElementById(`list-${section}`);
  const li = list.querySelector(`[data-id="${id}"]`);
  if (!li) return;
  const item = state[section].find(t => t.id === id);
  if (!item) return;
  li.querySelector('.task-text').textContent = item.text;
  applyCheckColor(li.querySelector('.task-check'), item);
}

// Remove item with fade-out animation
function domRemoveItem(section, id) {
  const list = document.getElementById(`list-${section}`);
  const li = list.querySelector(`[data-id="${id}"]`);
  if (!li) return;
  li.style.transition = 'opacity 0.18s ease, transform 0.18s ease';
  li.style.opacity = '0';
  li.style.transform = 'translateX(12px)';
  setTimeout(() => {
    li.remove();
    syncEmptyState(section);
  }, 190);
}

function escHtml(str) {
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

/* ── Modal ──────────────────────────────────────────── */
const overlay    = document.getElementById('modalOverlay');
const modal      = document.getElementById('modal');
const modalTitle = document.getElementById('modalTitle');
const modalInput = document.getElementById('modalInput');
const colorOpts  = document.getElementById('colorOptions');
const btnSave    = document.getElementById('btnSave');
const btnCancel  = document.getElementById('btnCancel');
const modalClose = document.getElementById('modalClose');

let editContext = { section: null, id: null };
let selectedColor = '';

function openModal({ title, text = '', color = '', section, id = null }) {
  modalTitle.textContent = title;
  modalInput.value = text;
  selectedColor = color;
  editContext = { section, id };

  // Highlight selected color
  colorOpts.querySelectorAll('.color-dot').forEach(dot => {
    dot.classList.toggle('selected', dot.dataset.color === color);
  });

  overlay.classList.add('open');
  setTimeout(() => modalInput.focus(), 60);
}

function closeModal() {
  overlay.classList.remove('open');
  editContext = { section: null, id: null };
}

function saveModal() {
  const text = modalInput.value.trim();
  if (!text) {
    modalInput.focus();
    modalInput.style.borderBottomColor = '#ff3b30';
    setTimeout(() => modalInput.style.borderBottomColor = '', 800);
    return;
  }

  const { section, id } = editContext;

  if (id) {
    const idx = state[section].findIndex(t => t.id === id);
    if (idx !== -1) {
      state[section][idx] = { ...state[section][idx], text, color: selectedColor };
      saveState();
      domUpdateItem(section, id);
    }
  } else {
    const newItem = { id: uid(), text, color: selectedColor, done: false };
    state[section].push(newItem);
    saveState();
    domAddItem(section, newItem);
  }

  closeModal();
}

/* ── Color selection ────────────────────────────────── */
colorOpts.addEventListener('click', e => {
  const dot = e.target.closest('.color-dot');
  if (!dot) return;
  selectedColor = dot.dataset.color;
  colorOpts.querySelectorAll('.color-dot').forEach(d => d.classList.remove('selected'));
  dot.classList.add('selected');
});

/* ── Modal events ───────────────────────────────────── */
btnSave.addEventListener('click', saveModal);
btnCancel.addEventListener('click', closeModal);
modalClose.addEventListener('click', closeModal);
overlay.addEventListener('click', e => { if (e.target === overlay) closeModal(); });

modalInput.addEventListener('keydown', e => {
  if (e.key === 'Enter') saveModal();
  if (e.key === 'Escape') closeModal();
});

/* ── Section add buttons ────────────────────────────── */
document.querySelectorAll('.btn-add').forEach(btn => {
  btn.addEventListener('click', () => {
    const section = btn.dataset.section;
    const labels = { today: 'Today', tomorrow: 'Tomorrow', memo: 'Memo' };
    openModal({ title: `Add to ${labels[section]}`, section });
  });
});

/* ── Task list events (toggle / edit / delete) ──────── */
SECTIONS.forEach(section => {
  const list = document.getElementById(`list-${section}`);

  list.addEventListener('click', e => {
    const li = e.target.closest('.task-item');
    if (!li) return;
    const id = li.dataset.id;
    const taskIdx = state[section].findIndex(t => t.id === id);
    if (taskIdx === -1) return;

    // Edit — only pencil icon
    if (e.target.closest('.btn-edit')) {
      const task = state[section][taskIdx];
      const labels = { today: 'Today', tomorrow: 'Tomorrow', memo: 'Memo' };
      openModal({ title: `Edit ${labels[section]}`, text: task.text, color: task.color, section, id });
      return;
    }

    // Delete
    if (e.target.closest('.btn-delete')) {
      state[section].splice(taskIdx, 1);
      saveState();
      domRemoveItem(section, id);
      return;
    }

    // Toggle done — anywhere else on the item
    state[section][taskIdx].done = !state[section][taskIdx].done;
    saveState();
    domToggleItem(section, id);
  });
});


/* ── 항목 정규화 (Firebase 키 순서 차이 무시) ────────── */
function normalizeItem(item) {
  return {
    id:    item.id    ?? '',
    text:  item.text  ?? '',
    color: item.color ?? '',
    done:  !!item.done,
  };
}

function normalizeSection(arr) {
  return Array.isArray(arr) ? arr.map(normalizeItem) : [];
}

function stateSignature(s) {
  return JSON.stringify({
    today:    normalizeSection(s.today),
    tomorrow: normalizeSection(s.tomorrow),
    memo:     normalizeSection(s.memo),
  });
}

/* ── Init ───────────────────────────────────────────── */
// 캐시 데이터로 즉시 렌더
renderAll();

// Firebase 실시간 동기화
todoRef.on('value', (snapshot) => {
  // 내가 저장 중인 동안은 무시 (중복 렌더 방지)
  if (pendingWrites > 0) {
    initialized = true;
    return;
  }

  const data = snapshot.val();
  const incoming = {
    today:    normalizeSection(data && data.today),
    tomorrow: normalizeSection(data && data.tomorrow),
    memo:     normalizeSection(data && data.memo),
  };

  // 현재 상태와 동일하면 재렌더 생략 (초기 로드 포함)
  if (stateSignature(incoming) === stateSignature(state)) {
    initialized = true;
    return;
  }

  state.today    = incoming.today;
  state.tomorrow = incoming.tomorrow;
  state.memo     = incoming.memo;
  localStorage.setItem(CACHE_KEY, JSON.stringify(state));
  renderAll();
  initialized = true;
}, (error) => {
  console.error('RTDB listener error:', error);
});
