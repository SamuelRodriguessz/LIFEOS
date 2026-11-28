// ================================================================
// LifeOS — sincronização das Tarefas com o Google Agenda
//
// Como funciona (tarefas de HOJE até daysAhead dias pra frente):
//  • Tarefa com horário criada no LifeOS  → vira evento na agenda.
//    Editar, concluir (✓ no título) ou excluir no LifeOS atualiza o evento.
//    Mudar o horário/título no Google atualiza a tarefa; apagar o evento
//    no Google apaga a tarefa.
//  • Compromissos desses dias que já estão na agenda → entram como tarefas
//    (etiqueta "Agenda"). Concluir aqui não altera o evento original;
//    excluir aqui só esconde o compromisso no LifeOS.
//
// Login: Google Identity Services (token de 1 hora, guardado neste
// navegador). Quando expira, o próximo clique na página renova.
// ================================================================
(function () {
  'use strict';

  const DEFAULTS = { clientId: '', calendarId: 'primary', eventMinutes: 30, syncEveryMinutes: 5, daysAhead: 7 };
  const cfg = () => Object.assign({}, DEFAULTS, window.LIFEOS_GCAL || {});

  const SCOPE = 'https://www.googleapis.com/auth/calendar.events';
  const API = 'https://www.googleapis.com/calendar/v3';
  const KEY = {
    tasks: 'lifeos_tasks',
    token: 'lifeos_gcal_token',
    connected: 'lifeos_gcal_connected',
    state: 'lifeos_gcal_state',
    device: 'lifeos_gcal_device',
  };
  const PRIORITY_COLOR = { alta: '11', media: '5', baixa: '8' }; // tomate, banana, grafite
  const DONE_COLOR = '8';
  const DONE_PREFIX = '✓ ';

  // ── Armazenamento ──────────────────────────────────────────────
  const store = {
    get(k, fallback) {
      try { const v = localStorage.getItem(k); return v == null ? fallback : JSON.parse(v); }
      catch { return fallback; }
    },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
    del(k) { try { localStorage.removeItem(k); } catch {} },
  };

  function readTasks() {
    const list = store.get(KEY.tasks, []);
    return Array.isArray(list) ? list : [];
  }

  function deviceId() {
    let id = store.get(KEY.device, null);
    if (!id) {
      id = 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      store.set(KEY.device, id);
    }
    return id;
  }

  function getState() {
    return Object.assign({ imported: [], hidden: [], lastSync: 0, lastError: '' }, store.get(KEY.state, {}));
  }
  function patchState(fields) { store.set(KEY.state, Object.assign(getState(), fields)); }

  // ── Datas ──────────────────────────────────────────────────────
  const pad = n => String(n).padStart(2, '0');
  const timeZone = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return undefined; } })();

  // Janela sincronizada: do começo de hoje até o fim do dia hoje + daysAhead
  function windowBounds() {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const days = Math.min(60, Math.max(0, Math.floor(Number(cfg().daysAhead) || 0)));
    const end = new Date(start); end.setDate(end.getDate() + days + 1);
    return [start, end];
  }
  function inWindow(t, bounds) {
    const d = new Date(t.date);
    if (isNaN(d)) return false;
    return d >= bounds[0] && d < bounds[1];
  }
  function toRfc3339(d) {
    const off = -d.getTimezoneOffset();
    const sign = off >= 0 ? '+' : '-';
    const a = Math.abs(off);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:00${sign}${pad(Math.floor(a / 60))}:${pad(a % 60)}`;
  }
  function taskStart(t) {
    const d = new Date(t.date);
    const [h, m] = t.time.split(':').map(Number);
    d.setHours(h, m, 0, 0);
    return d;
  }
  const hhmm = d => pad(d.getHours()) + ':' + pad(d.getMinutes());

  // ── Conversão tarefa ⇄ evento ──────────────────────────────────
  const fingerprint = t => [t.title, t.time, t.done ? 1 : 0, t.priority, t.date].join('|');

  function eventFromTask(t) {
    const start = taskStart(t);
    const end = new Date(start.getTime() + cfg().eventMinutes * 60000);
    const prio = { alta: 'alta', media: 'média', baixa: 'baixa' }[t.priority] || 'média';
    return {
      summary: (t.done ? DONE_PREFIX : '') + t.title,
      description: `Tarefa do LifeOS · prioridade ${prio}`,
      start: { dateTime: toRfc3339(start), timeZone },
      end: { dateTime: toRfc3339(end), timeZone },
      colorId: t.done ? DONE_COLOR : (PRIORITY_COLOR[t.priority] || '5'),
      extendedProperties: { private: { lifeosId: t.id, lifeosDevice: deviceId() } },
    };
  }

  function taskFieldsFromEvent(ev) {
    const raw = (ev.summary || '(sem título)').trim();
    const done = raw.startsWith(DONE_PREFIX.trim());
    const title = done ? raw.slice(DONE_PREFIX.trim().length).trim() : raw;
    let time = '', date;
    if (ev.start && ev.start.dateTime) {
      const d = new Date(ev.start.dateTime);
      time = hhmm(d);
      date = d.toDateString();
    } else {
      const [y, mo, da] = ((ev.start && ev.start.date) || '').split('-').map(Number);
      date = new Date(y, (mo || 1) - 1, da || 1).toDateString();
    }
    return { title, text: title, time, date, done };
  }

  // ── Login (Google Identity Services) ───────────────────────────
  let gisPromise = null;

  function loadGis() {
    if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
    if (gisPromise) return gisPromise;
    gisPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => { gisPromise = null; reject(new Error('Não foi possível carregar o login do Google. Verifique a internet.')); };
      document.head.appendChild(s);
    });
    return gisPromise;
  }

  function validToken() {
    const t = store.get(KEY.token, null);
    return t && t.access_token && t.expires_at - 60000 > Date.now() ? t.access_token : null;
  }
  const isConnected = () => store.get(KEY.connected, false) === true;

  function requestToken(prompt) {
    return loadGis().then(() => new Promise((resolve, reject) => {
      const client = google.accounts.oauth2.initTokenClient({
        client_id: cfg().clientId,
        scope: SCOPE,
        callback: resp => {
          if (!resp || resp.error) {
            reject(new Error(resp && (resp.error_description || resp.error) || 'Login não concluído.'));
            return;
          }
          store.set(KEY.token, {
            access_token: resp.access_token,
            expires_at: Date.now() + (Number(resp.expires_in) || 3600) * 1000,
          });
          store.set(KEY.connected, true);
          resolve(resp.access_token);
        },
        error_callback: err => {
          const closed = err && (err.type === 'popup_closed' || err.type === 'popup_failed_to_open');
          reject(new Error(closed ? 'O login do Google foi fechado ou bloqueado pelo navegador.' : 'Não foi possível abrir o login do Google.'));
        },
      });
      client.requestAccessToken({ prompt });
    }));
  }

  // ── API do Google Agenda ───────────────────────────────────────
  function authError() { const e = new Error('A conexão com o Google expirou.'); e.auth = true; return e; }

  async function api(method, path, body, query) {
    const token = validToken();
    if (!token) throw authError();
    const url = new URL(API + path);
    if (query) Object.entries(query).forEach(([k, v]) => url.searchParams.set(k, v));
    const res = await fetch(url.toString(), {
      method,
      headers: Object.assign({ Authorization: 'Bearer ' + token }, body ? { 'Content-Type': 'application/json' } : {}),
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 401) { store.del(KEY.token); throw authError(); }
    if (res.status === 404 || res.status === 410) return null;
    if (res.status === 204) return {};
    if (!res.ok) {
      let msg = 'erro ' + res.status;
      try { const j = await res.json(); msg = (j.error && j.error.message) || msg; } catch {}
      throw new Error('Google Agenda: ' + msg);
    }
    return res.json();
  }
  const eventsPath = () => `/calendars/${encodeURIComponent(cfg().calendarId)}/events`;
  const eventPath = id => `${eventsPath()}/${encodeURIComponent(id)}`;

  // ── Reconciliação ──────────────────────────────────────────────
  async function reconcile() {
    const bounds = windowBounds();
    const [start, end] = bounds;
    const me = deviceId();
    const st = getState();
    const tasks = readTasks();
    const taskIds = new Set(tasks.map(t => t.id));
    const ops = [];
    const set = (id, fields) => ops.push({ type: 'set', id, fields });

    const page = await api('GET', eventsPath(), null, {
      timeMin: start.toISOString(),
      timeMax: end.toISOString(),
      singleEvents: 'true',
      orderBy: 'startTime',
      maxResults: '250',
    });
    const events = ((page && page.items) || []).filter(ev => ev.status !== 'cancelled');

    const own = new Map();   // eventos criados por este LifeOS, por id da tarefa
    const external = [];     // compromissos da agenda
    for (const ev of events) {
      const p = (ev.extendedProperties && ev.extendedProperties.private) || {};
      if (p.lifeosId && p.lifeosDevice === me) own.set(p.lifeosId, ev);
      else external.push(ev);
    }

    // 1) Tarefas do LifeOS (dentro da janela, com horário) → eventos
    for (const t of tasks) {
      if (t.source === 'gcal' || !t.time || !inWindow(t, bounds)) continue;
      const ev = own.get(t.id);
      own.delete(t.id);

      if (ev) {
        const localChanged = fingerprint(t) !== t.gcalHash;
        const remoteChanged = ev.updated !== t.gcalUpdated;
        if (localChanged || !t.gcalUpdated) {
          const upd = await api('PATCH', eventPath(ev.id), eventFromTask(t));
          if (upd) set(t.id, { gcalEventId: ev.id, gcalUpdated: upd.updated, gcalHash: fingerprint(t) });
        } else if (remoteChanged) {
          const f = taskFieldsFromEvent(ev);
          const merged = Object.assign({}, t, f, { time: f.time || t.time });
          set(t.id, { title: f.title, text: f.title, time: merged.time, done: f.done, gcalUpdated: ev.updated, gcalHash: fingerprint(merged) });
        }
      } else if (t.gcalEventId) {
        // Já foi sincronizada, mas o evento saiu da janela: apagado ou movido no Google
        const remote = await api('GET', eventPath(t.gcalEventId));
        if (!remote || remote.status === 'cancelled') {
          ops.push({ type: 'remove', id: t.id });
        } else {
          const f = taskFieldsFromEvent(remote);
          const merged = Object.assign({}, t, f, { time: f.time || t.time });
          set(t.id, { title: f.title, text: f.title, time: merged.time, date: f.date, done: f.done, gcalUpdated: remote.updated, gcalHash: fingerprint(merged) });
        }
      } else {
        const created = await api('POST', eventsPath(), eventFromTask(t));
        if (created) set(t.id, { gcalEventId: created.id, gcalUpdated: created.updated, gcalHash: fingerprint(t), gcalLink: created.htmlLink });
      }
    }

    // 2) Eventos do LifeOS cuja tarefa foi excluída aqui → apaga o evento
    for (const [lifeosId, ev] of own) {
      if (!taskIds.has(lifeosId)) await api('DELETE', eventPath(ev.id));
    }

    // 3) Compromissos da agenda → tarefas com a etiqueta "Agenda"
    const hidden = new Set(st.hidden);
    const wasImported = new Set(st.imported);
    const imported = new Map(tasks.filter(t => t.source === 'gcal').map(t => [t.gcalEventId, t]));
    const nowImported = [];

    for (const ev of external) {
      if (hidden.has(ev.id)) continue;
      const local = imported.get(ev.id);
      const f = taskFieldsFromEvent(ev);
      if (local) {
        imported.delete(ev.id);
        nowImported.push(ev.id);
        if (ev.updated !== local.gcalUpdated) {
          set(local.id, { title: f.title, text: f.title, time: f.time, date: f.date, gcalUpdated: ev.updated, gcalLink: ev.htmlLink });
        }
      } else if (wasImported.has(ev.id)) {
        hidden.add(ev.id); // a pessoa excluiu este compromisso no LifeOS
      } else {
        nowImported.push(ev.id);
        ops.push({ type: 'add', task: {
          id: 'gcal_' + ev.id,
          title: f.title, text: f.title, time: f.time, date: f.date,
          done: false, priority: 'media',
          source: 'gcal', gcalEventId: ev.id, gcalUpdated: ev.updated, gcalLink: ev.htmlLink,
          created: Date.now(),
        } });
      }
    }
    // Compromissos da janela que sumiram da agenda saem do LifeOS
    for (const t of imported.values()) {
      if (inWindow(t, bounds)) ops.push({ type: 'remove', id: t.id });
    }

    applyOps(ops);
    patchState({ imported: nowImported, hidden: [...hidden].slice(-500), lastSync: Date.now(), lastError: '' });
  }

  // Aplica as mudanças sobre a versão MAIS RECENTE das tarefas,
  // para não perder o que a pessoa fez enquanto a sincronização rodava.
  function applyOps(ops) {
    if (!ops.length) return;
    let list = readTasks();
    for (const op of ops) {
      if (op.type === 'set') list = list.map(t => (t.id === op.id ? Object.assign({}, t, op.fields) : t));
      else if (op.type === 'remove') list = list.filter(t => t.id !== op.id);
      else if (op.type === 'add' && !list.some(t => t.id === op.task.id)) list.push(op.task);
    }
    store.set(KEY.tasks, list);
    if (typeof window.loadTasks === 'function') window.loadTasks();
    if (typeof window.renderDashTasks === 'function') window.renderDashTasks();
  }

  // ── Orquestração ───────────────────────────────────────────────
  let running = false, again = false, debounce = null, gestureTried = false;

  function canSync() {
    return location.protocol !== 'file:' && !!cfg().clientId && isConnected();
  }

  async function sync(opts) {
    const interactive = !!(opts && opts.interactive);
    if (!canSync()) { renderBar(); return; }
    if (running) { again = true; return; }
    if (!validToken()) {
      if (!interactive) { renderBar(); return; }
      try { await requestToken(''); }
      catch (e) { patchState({ lastError: e.message }); renderBar(); return; }
    }
    running = true;
    renderBar();
    try {
      await reconcile();
    } catch (e) {
      if (!e.auth) patchState({ lastError: e.message || 'Erro ao sincronizar.' });
      console.warn('[LifeOS] Google Agenda:', e);
    } finally {
      running = false;
      renderBar();
      if (again) { again = false; syncSoon(); }
    }
  }

  function syncSoon() {
    clearTimeout(debounce);
    debounce = setTimeout(() => sync(), 1200);
  }

  async function connect() {
    try {
      await requestToken('');
      patchState({ lastError: '' });
      await sync({ interactive: true });
    } catch (e) {
      patchState({ lastError: e.message });
      renderBar();
    }
  }

  function disconnect() {
    const t = store.get(KEY.token, null);
    try { if (t && window.google && google.accounts && google.accounts.oauth2) google.accounts.oauth2.revoke(t.access_token, () => {}); } catch {}
    store.del(KEY.token);
    store.set(KEY.connected, false);
    patchState({ lastError: '' });
    renderBar();
  }

  // ── Barra de status ────────────────────────────────────────────
  // Nas Tarefas ela só aparece quando precisa de você (conectar,
  // reconectar ou erro); com tudo sincronizado, fica escondida.
  // No Perfil (data-always="true") mostra sempre o status completo,
  // com "Sincronizar agora" e "Desconectar".
  function renderBar() {
    const bar = document.getElementById('gcalBar');
    if (!bar) return;
    const st = getState();
    const c = cfg();
    let text, buttons = [], tone = '';

    const allGood = location.protocol !== 'file:' && c.clientId && isConnected() && validToken() && (running || !st.lastError);
    if (allGood && bar.dataset.always !== 'true') {
      bar.dataset.tone = '';
      bar.innerHTML = ''; // vazia = escondida (.gcal-bar:empty)
      return;
    }

    if (location.protocol === 'file:') {
      text = 'Para usar o Google Agenda, abra o LifeOS pelo arquivo iniciar.bat (o login do Google não funciona com o arquivo aberto direto).';
    } else if (!c.clientId) {
      text = 'Google Agenda: falta colar o ID do cliente em js/gcal-config.js. O passo a passo está em GOOGLE-AGENDA.md.';
    } else if (!isConnected()) {
      text = 'Conecte o Google Agenda: suas tarefas com horário viram eventos e os compromissos dos próximos dias aparecem aqui.';
      buttons.push(['Conectar Google Agenda', connect, true]);
    } else if (running) {
      text = 'Sincronizando com o Google Agenda…';
      tone = 'busy';
    } else if (!validToken()) {
      text = 'A conexão com o Google expirou. Reconecte para continuar sincronizando.';
      buttons.push(['Reconectar', connect, true]);
    } else if (st.lastError) {
      text = st.lastError;
      tone = 'error';
      buttons.push(['Tentar de novo', () => sync({ interactive: true }), false]);
    } else {
      const when = st.lastSync ? new Date(st.lastSync).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '—';
      text = `Sincronizado com o Google Agenda às ${when}.`;
      tone = 'ok';
      buttons.push(['Sincronizar agora', () => sync({ interactive: true }), false]);
      buttons.push(['Desconectar', disconnect, false]);
    }

    bar.dataset.tone = tone;
    bar.innerHTML = '';
    const label = document.createElement('span');
    label.className = 'gcal-text';
    label.textContent = text;
    bar.appendChild(label);
    if (buttons.length) {
      const wrap = document.createElement('span');
      wrap.className = 'gcal-actions';
      for (const [title, fn, primary] of buttons) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = title;
        if (primary) b.className = 'is-primary';
        b.addEventListener('click', fn);
        wrap.appendChild(b);
      }
      bar.appendChild(wrap);
    }
  }

  // ── Inicialização ──────────────────────────────────────────────
  function init() {
    // Toda gravação de tarefas dispara uma sincronização (Tarefas e Dashboard)
    if (typeof window.saveTasks === 'function') {
      const original = window.saveTasks;
      window.saveTasks = function () {
        const result = original.apply(this, arguments);
        if (canSync()) syncSoon();
        return result;
      };
    }

    // Token expirado: o primeiro clique na página renova sem pedir permissão de novo
    document.addEventListener('click', e => {
      if (gestureTried || !canSync() || validToken()) return;
      if (e.target.closest && e.target.closest('#gcalBar')) return;
      gestureTried = true;
      requestToken('').then(() => sync()).catch(() => renderBar());
    }, true);

    document.addEventListener('visibilitychange', () => { if (!document.hidden && canSync()) syncSoon(); });
    setInterval(() => { if (canSync()) sync(); }, Math.max(1, cfg().syncEveryMinutes) * 60000);

    renderBar();
    if (canSync()) sync();
  }

  window.LifeOSGCal = { sync, syncSoon, connect, disconnect, renderBar };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
