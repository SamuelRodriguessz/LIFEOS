// ================================================================
// LifeOS — dashboard.js
// ================================================================

// ── Datetime ──
function updateDatetime() {
  const el = document.getElementById('topbarDatetime');
  if (!el) return;
  const now = new Date();
  const opts = { weekday:'short', day:'2-digit', month:'short', hour:'2-digit', minute:'2-digit' };
  el.textContent = now.toLocaleString('pt-BR', opts);
}
updateDatetime();
setInterval(updateDatetime, 30000);

// ── Perfil (salvo pela página pages/perfil.html) ──
function getProfile() {
  try { return JSON.parse(localStorage.getItem('lifeos_profile')) || {}; } catch { return {}; }
}

// ── Greeting ──
function setGreeting() {
  const el = document.getElementById('heroGreeting');
  if (!el) return;
  const profile = getProfile();
  const firstName = (profile.nickname || profile.name || '').trim().split(/\s+/)[0];
  const who = firstName ? `, ${firstName}` : '';
  const h = new Date().getHours();
  if (h < 12) el.textContent = `Bom dia${who}`;
  else if (h < 18) el.textContent = `Boa tarde${who}`;
  else el.textContent = `Boa noite${who}`;

  // Data por extenso acima da saudação (ex.: "Sexta-feira, 20 de novembro")
  const dateEl = document.getElementById('heroDate');
  if (dateEl) {
    const txt = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
    dateEl.textContent = txt.charAt(0).toUpperCase() + txt.slice(1);
  }

  // Aviso "complete seu perfil": some quando o perfil já tem nome
  const notice = document.getElementById('profileNotice');
  if (notice && (profile.name || profile.nickname)) notice.remove();
}
setGreeting();

// ── Daily Quotes ──
const quotes = [
  'A disciplina é a ponte entre metas e realizações.',
  'Foco não é sobre o que você faz, mas sobre o que você escolhe não fazer.',
  'Progresso, não perfeição.',
  'Um passo por vez constrói qualquer montanha.',
  'Clareza antes de velocidade.',
  'Comece onde você está. Use o que você tem. Faça o que puder.',
  'A consistência supera a intensidade.',
];
function setDailyQuote() {
  const el = document.getElementById('dailyQuote');
  if (!el) return;
  const idx = new Date().getDate() % quotes.length;
  el.textContent = quotes[idx];
}
setDailyQuote();

// ================================================================
// TASKS (LocalStorage)
// ================================================================
function getTasks() {
  // Tolerante a dados corrompidos (versões antigas podiam gravar "undefined")
  try {
    const list = JSON.parse(localStorage.getItem('lifeos_tasks') || '[]');
    return Array.isArray(list) ? list : [];
  } catch { return []; }
}
function saveTasks(tasks) {
  localStorage.setItem('lifeos_tasks', JSON.stringify(tasks));
  renderOnboarding();
}

// ================================================================
// PRIMEIROS PASSOS
// ================================================================
const ONBOARD_HIDDEN_KEY = 'lifeos_onboarding_hidden';

function renderOnboarding() {
  const box = document.getElementById('onboarding');
  if (!box) return;

  let hidden = false;
  try { hidden = localStorage.getItem(ONBOARD_HIDDEN_KEY) === '1'; } catch {}

  const readList = key => {
    try { const v = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(v) ? v : []; }
    catch { return []; }
  };
  const today = new Date().toDateString();
  const profile = getProfile();

  const steps = [
    { title: 'Preencha seu perfil', text: 'Nome e objetivo principal.', href: 'pages/perfil.html',
      done: !!(profile.name || profile.nickname) },
    { title: 'Leia o guia', text: 'Rotina de 5 min e sugestões prontas.', href: 'pages/guia.html',
      done: localStorage.getItem('lifeos_guide_seen') === '1' },
    { title: 'Crie uma meta', text: 'Algo grande que quer alcançar.', href: 'pages/metas.html',
      done: readList('lifeos_metas').length > 0 },
    { title: 'Adicione tarefas de hoje', text: 'Passos pequenos rumo à meta.', href: '#quickTaskInput',
      done: getTasks().some(t => t.date === today) },
    { title: 'Defina o foco do dia', text: 'A única coisa que precisa sair hoje.', href: '#focusDayInput',
      done: !!localStorage.getItem('lifeos_focus_' + today) },
  ];

  const doneCount = steps.filter(s => s.done).length;
  const allDone = doneCount === steps.length;
  box.hidden = hidden || allDone;
  if (box.hidden) return;

  document.getElementById('onboardCount').textContent = `${doneCount}/${steps.length}`;
  document.getElementById('onboardFill').style.width = (doneCount / steps.length * 100) + '%';

  const list = document.getElementById('onboardSteps');
  list.innerHTML = '';
  steps.forEach((s, i) => {
    const li = document.createElement('li');
    li.className = 'onboard-step' + (s.done ? ' done' : '');
    li.innerHTML = `
      <a href="${s.href}">
        <span class="onboard-num">${s.done ? '✓' : i + 1}</span>
        <span class="onboard-step-title">${s.title}</span>
        <span class="onboard-step-text">${s.text}</span>
      </a>`;
    // Passos do próprio Dashboard: rola até o campo e foca nele
    if (s.href.startsWith('#')) {
      li.querySelector('a').addEventListener('click', e => {
        const target = document.querySelector(s.href);
        if (!target) return;
        e.preventDefault();
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(() => target.focus(), 300);
      });
    }
    list.appendChild(li);
  });
}

document.addEventListener('DOMContentLoaded', () => {
  const hideBtn = document.getElementById('onboardHide');
  if (hideBtn) hideBtn.addEventListener('click', () => {
    try { localStorage.setItem(ONBOARD_HIDDEN_KEY, '1'); } catch {}
    renderOnboarding();
    showToast('Primeiros passos ocultos. O Guia continua no menu.');
  });
  renderOnboarding();
});

function renderDashTasks() {
  const list = document.getElementById('dashTaskList');
  if (!list) return;
  const tasks = getTasks();
  const today = new Date().toDateString();
  const todayTasks = tasks.filter(t => t.date === today);

  // Update task count
  const pending = todayTasks.filter(t => !t.done).length;
  const countEl = document.getElementById('taskCount');
  if (countEl) countEl.textContent = pending;

  // Stats
  const statVal = document.getElementById('statTarefasVal');
  const statFill = document.getElementById('statTarefasFill');
  if (statVal) statVal.textContent = todayTasks.length;
  if (statFill) {
    const pct = todayTasks.length > 0
      ? Math.round((todayTasks.filter(t => t.done).length / todayTasks.length) * 100)
      : 0;
    statFill.style.width = pct + '%';
  }

  if (todayTasks.length === 0) {
    list.innerHTML = '<li class="task-empty">Nenhuma tarefa. Adicione uma acima!</li>';
    return;
  }

  list.innerHTML = '';
  todayTasks.slice(-8).reverse().forEach(task => {
    const li = document.createElement('li');
    li.className = 'task-item' + (task.done ? ' done' : '');
    li.innerHTML = `
      <div class="task-checkbox ${task.done ? 'done' : ''}" onclick="toggleTask('${task.id}')"></div>
      <span class="task-text">${escHtml(task.text || task.title || "")}</span>
      <button class="task-delete" onclick="deleteTask('${task.id}')">✕</button>
    `;
    list.appendChild(li);
  });
}

function quickAddTask() {
  const input = document.getElementById('quickTaskInput');
  if (!input) return;
  const text = input.value.trim();
  if (!text) return;
  const tasks = getTasks();
  tasks.push({
    id: Date.now().toString(),
    text,
    done: false,
    date: new Date().toDateString(),
    created: Date.now(),
    priority: 'normal',
    category: 'geral',
  });
  saveTasks(tasks);
  input.value = '';
  renderDashTasks();
  showToast('Tarefa adicionada!');
}

function toggleTask(id) {
  const tasks = getTasks();
  const t = tasks.find(t => t.id === id);
  if (t) { t.done = !t.done; saveTasks(tasks); renderDashTasks(); }
}

function deleteTask(id) {
  const tasks = getTasks().filter(t => t.id !== id);
  saveTasks(tasks);
  renderDashTasks();
}

// Enter key for quick add
document.addEventListener('DOMContentLoaded', () => {
  const inp = document.getElementById('quickTaskInput');
  if (inp) inp.addEventListener('keydown', e => { if (e.key === 'Enter') quickAddTask(); });
});

// ================================================================
// STATS from other modules
// ================================================================
function loadOtherStats() {
  // Metas
  const metas = JSON.parse(localStorage.getItem('lifeos_metas') || '[]');
  const activeMetas = metas.filter(m => m.status !== 'concluida').length;
  const metaEl = document.getElementById('statMetasVal');
  const metaFill = document.getElementById('statMetasFill');
  if (metaEl) metaEl.textContent = activeMetas;
  if (metaFill) metaFill.style.width = Math.min(activeMetas * 20, 100) + '%';

  // Carreira
  const candidaturas = JSON.parse(localStorage.getItem('lifeos_candidaturas') || '[]');
  const carrEl = document.getElementById('statCarreiraVal');
  const carrFill = document.getElementById('statCarreiraFill');
  if (carrEl) carrEl.textContent = candidaturas.length;
  if (carrFill) carrFill.style.width = Math.min(candidaturas.length * 10, 100) + '%';

  // Inglês streak
  const streak = parseInt(localStorage.getItem('lifeos_ingles_streak') || '0');
  const ingEl = document.getElementById('statInglesVal');
  const ingFill = document.getElementById('statInglesFill');
  if (ingEl) ingEl.innerHTML = streak + '<small>d</small>';
  if (ingFill) ingFill.style.width = Math.min(streak * 5, 100) + '%';
}

// ================================================================
// WEEKLY BARS
// ================================================================
function renderWeekBars() {
  const container = document.getElementById('weekBars');
  if (!container) return;
  const days = ['D','S','T','Q','Q','S','S'];
  const today = new Date().getDay();
  const tasks = getTasks();

  container.innerHTML = '';
  for (let i = 0; i < 7; i++) {
    const d = new Date();
    d.setDate(d.getDate() - (today - i));
    const dateStr = d.toDateString();
    const dayTasks = tasks.filter(t => t.date === dateStr);
    const done = dayTasks.filter(t => t.done).length;
    const total = dayTasks.length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    const isToday = i === today;

    const wrap = document.createElement('div');
    wrap.className = 'week-bar-wrap';
    wrap.innerHTML = `
      <div class="week-bar ${isToday ? 'today' : ''}" style="height:${Math.max(pct * 0.52, 4)}px"></div>
      <div class="week-day ${isToday ? 'today' : ''}">${days[i]}</div>
    `;
    container.appendChild(wrap);
  }
}

// ================================================================
// FOCUS DO DIA
// ================================================================
function saveFocus() {
  const input = document.getElementById('focusDayInput');
  if (!input) return;
  const val = input.value.trim();
  if (!val) return;
  localStorage.setItem('lifeos_focus_' + new Date().toDateString(), val);
  showToast('Foco salvo!');
  renderOnboarding();
}
function loadFocus() {
  const input = document.getElementById('focusDayInput');
  if (!input) return;
  const saved = localStorage.getItem('lifeos_focus_' + new Date().toDateString());
  if (saved) input.value = saved;
}

// ================================================================
// MOBILE SIDEBAR TOGGLE
// ================================================================
document.addEventListener('DOMContentLoaded', () => {
  // Create overlay
  const overlay = document.createElement('div');
  overlay.className = 'sidebar-overlay';
  document.body.appendChild(overlay);

  const toggle = document.getElementById('menuToggle');
  const sidebar = document.querySelector('.sidebar');
  if (toggle && sidebar) {
    toggle.addEventListener('click', () => {
      sidebar.classList.toggle('open');
      overlay.classList.toggle('open');
    });
    overlay.addEventListener('click', () => {
      sidebar.classList.remove('open');
      overlay.classList.remove('open');
    });
  }

  renderDashTasks();
  loadOtherStats();
  renderWeekBars();
  loadFocus();
});

// ================================================================
// UTILS
// ================================================================
function escHtml(str) {
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

function showToast(msg) {
  const old = document.querySelector('.toast');
  if (old) old.remove();
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = msg;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 2500);
}