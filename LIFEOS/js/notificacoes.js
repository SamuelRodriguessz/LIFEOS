// LifeOS — Sistema Global de Notificações + Som
// Inclua em TODAS as páginas: <script src="../js/notificacoes.js"></script>

const LifeOSNotifications = (() => {

  const STORAGE_KEY = 'lifeos_notifications_settings';

  const DEFAULTS = {
    permission: false,
    sound: { enabled: true, volume: 0.6, type: 'chime' }, // tipos: chime | soft | pulse | custom
    customSoundUrl: '',  // URL de um .mp3 se quiser música própria
    routine:    { enabled: true,  minutesBefore: 10 },
    habits:     { enabled: true,  time: '21:00' },
    goals:      { enabled: true,  weekday: 0 },
    checklist:  { enabled: true,  time: '08:00' },
    audiobooks: { enabled: true,  time: '20:00' },
  };

  function getSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      return {
        ...DEFAULTS,
        ...saved,
        sound: { ...DEFAULTS.sound, ...(saved.sound || {}) },
        routine: { ...DEFAULTS.routine, ...(saved.routine || {}) },
        habits: { ...DEFAULTS.habits, ...(saved.habits || {}) },
        goals: { ...DEFAULTS.goals, ...(saved.goals || {}) },
        checklist: { ...DEFAULTS.checklist, ...(saved.checklist || {}) },
        audiobooks: { ...DEFAULTS.audiobooks, ...(saved.audiobooks || {}) },
      };
    } catch { return { ...DEFAULTS }; }
  }

  function saveSettings(s) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  }

  // ── Web Audio API — sons gerados sem arquivo externo ─────────────────────
  let _audioCtx = null;
  function getAudioCtx() {
    if (!_audioCtx) _audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    return _audioCtx;
  }

  const SOUNDS = {
    // Chime suave (3 notas ascendentes)
    chime(vol) {
      const ctx = getAudioCtx();
      const notes = [523.25, 659.25, 783.99]; // C5, E5, G5
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain); gain.connect(ctx.destination);
        osc.type = 'sine';
        osc.frequency.value = freq;
        const t = ctx.currentTime + i * 0.18;
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(vol, t + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
        osc.start(t); osc.stop(t + 0.5);
      });
    },

    // Nota suave única (como notificação de app)
    soft(vol) {
      const ctx = getAudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain); gain.connect(ctx.destination);
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.4);
      gain.gain.setValueAtTime(vol, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
      osc.start(); osc.stop(ctx.currentTime + 0.6);
    },

    // Pulse duplo (bip bip)
    pulse(vol) {
      const ctx = getAudioCtx();
      [0, 0.22].forEach(delay => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain); gain.connect(ctx.destination);
        osc.type = 'square';
        osc.frequency.value = 660;
        const t = ctx.currentTime + delay;
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(vol * 0.3, t + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
        osc.start(t); osc.stop(t + 0.18);
      });
    },
  };

  // Som customizado via URL de arquivo .mp3
  function playCustomSound(url, vol) {
    const audio = new Audio(url);
    audio.volume = vol;
    audio.play().catch(() => {});
  }

  function playSound() {
    const s = getSettings();
    if (!s.sound.enabled) return;
    const vol = s.sound.volume ?? 0.6;
    try {
      if (s.sound.type === 'custom' && s.customSoundUrl) {
        playCustomSound(s.customSoundUrl, vol);
      } else {
        (SOUNDS[s.sound.type] || SOUNDS.chime)(vol);
      }
    } catch (e) { console.warn('LifeOS Sound error:', e); }
  }

  // ── Testar som (chama do painel de config) ───────────────────────────────
  function testSound() {
    // Força desbloqueio do AudioContext após gesto do usuário
    if (_audioCtx && _audioCtx.state === 'suspended') _audioCtx.resume();
    playSound();
  }

  // ── Solicitar permissão ──────────────────────────────────────────────────
  async function requestPermission() {
    if (!('Notification' in window)) return false;
    const result = await Notification.requestPermission();
    const granted = result === 'granted';
    const s = getSettings(); s.permission = granted; saveSettings(s);
    return granted;
  }

  // ── Disparar notificação + som ───────────────────────────────────────────
  function notify(title, body, icon = '⬡') {
    playSound();
    if (Notification.permission !== 'granted') return;
    new Notification(`${icon} ${title}`, { body, icon: '/favicon.ico' });
  }

  // ── Agendadores ──────────────────────────────────────────────────────────
  function scheduleAt(timeStr, fn) {
    const [h, m] = timeStr.split(':').map(Number);
    const now = new Date(), target = new Date(now);
    target.setHours(h, m, 0, 0);
    if (target <= now) target.setDate(target.getDate() + 1);
    setTimeout(() => { fn(); scheduleAt(timeStr, fn); }, target - now);
  }

  function scheduleWeekly(weekday, timeStr, fn) {
    function next() {
      const now = new Date(), target = new Date(now);
      const [h, m] = timeStr.split(':').map(Number);
      target.setHours(h, m, 0, 0);
      const daysAhead = (weekday - now.getDay() + 7) % 7 || 7;
      target.setDate(target.getDate() + daysAhead);
      setTimeout(() => { fn(); next(); }, target - now);
    }
    next();
  }

  function scheduleRoutineNotifications(minutesBefore = 10) {
    try {
      const blocks = JSON.parse(localStorage.getItem('lifeos_routine') || '[]');
      const now = new Date();
      blocks.forEach(block => {
        if (!block.time || block.done) return;
        const [h, m] = block.time.split(':').map(Number);
        const target = new Date(now);
        target.setHours(h, m - minutesBefore, 0, 0);
        if (target <= now) return;
        setTimeout(() => notify('Rotina', `"${block.title}" começa em ${minutesBefore} min ⏰`, '◈'), target - now);
      });
    } catch {}
  }

  // ── Init ─────────────────────────────────────────────────────────────────
  function init() {
    if (Notification.permission !== 'granted') return;
    const s = getSettings();
    if (s.habits.enabled)     scheduleAt(s.habits.time,     () => notify('Hábitos',      'Não esqueça de marcar seus hábitos de hoje! 🔥', '◉'));
    if (s.checklist.enabled)  scheduleAt(s.checklist.time,  () => notify('Lista do Dia', 'Planeje suas tarefas para hoje 📋', '◻'));
    if (s.audiobooks.enabled) scheduleAt(s.audiobooks.time, () => notify('Audiolivros',  'Você ainda não ouviu nada hoje 🎧', '◈'));
    if (s.goals.enabled)      scheduleWeekly(s.goals.weekday, '09:00', () => notify('Metas', 'Hora de revisar suas metas da semana! 🎯', '◎'));
    if (s.routine.enabled)    scheduleRoutineNotifications(s.routine.minutesBefore);
  }

  // ── Painel de configurações ──────────────────────────────────────────────
  function renderSettingsPanel(containerId) {
    const el = document.getElementById(containerId);
    if (!el) return;
    const s = getSettings();
    const permitted = Notification.permission === 'granted';

    el.innerHTML = `
      <div class="notif-panel">

        <div class="notif-header">
          <span style="font-family:var(--font-display);font-size:1rem;color:var(--text)">Central de Notificações</span>
          ${!permitted
            ? `<button class="btn btn-primary btn-sm" id="btnEnableNotif">Ativar Notificações</button>`
            : `<span class="badge-green">✓ Ativas</span>`}
        </div>

        <!-- SOM -->
        <div class="notif-section-title">🔊 Som</div>
        <div class="notif-row">
          <label class="toggle"><input type="checkbox" id="tog-sound" ${s.sound.enabled ? 'checked' : ''}><span class="toggle-slider"></span></label>
          <span class="notif-row-label">Som ativo</span>
          <div class="notif-row-desc" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
            <select id="soundType" class="notif-select">
              <option value="chime"  ${s.sound.type==='chime'  ? 'selected':''}>🎵 Chime (3 notas)</option>
              <option value="soft"   ${s.sound.type==='soft'   ? 'selected':''}>🎶 Suave</option>
              <option value="pulse"  ${s.sound.type==='pulse'  ? 'selected':''}>📳 Bip duplo</option>
              <option value="custom" ${s.sound.type==='custom' ? 'selected':''}>📂 Arquivo .mp3</option>
            </select>
            <input type="range" id="soundVol" min="0" max="1" step="0.1" value="${s.sound.volume}" style="width:80px">
            <button class="btn btn-ghost btn-sm" id="btnTestSound">▶ Testar</button>
          </div>
        </div>

        <!-- URL arquivo customizado -->
        <div id="customSoundRow" class="notif-row" style="${s.sound.type==='custom' ? '' : 'display:none'}">
          <span class="notif-row-label" style="width:110px">URL do .mp3</span>
          <input type="url" id="customSoundUrl" class="notif-select" placeholder="https://..." value="${s.customSoundUrl || ''}" style="flex:1">
        </div>

        <!-- LEMBRETES -->
        <div class="notif-section-title" style="margin-top:16px">🔔 Lembretes</div>
        <div class="notif-rows" style="${!permitted ? 'opacity:.4;pointer-events:none' : ''}">
          ${row('routine',   '◈ Rotina',      `Avisar <input type="number" id="nMinutes" value="${s.routine.minutesBefore}" min="1" max="60" style="width:44px;${inputStyle}"> min antes`, s.routine.enabled)}
          ${row('habits',    '◉ Hábitos',      `Diário às <input type="time" id="nHabitsTime" value="${s.habits.time}" style="${inputStyle}">`, s.habits.enabled)}
          ${row('checklist', '◻ Checklist',    `Manhã às <input type="time" id="nCheckTime" value="${s.checklist.time}" style="${inputStyle}">`, s.checklist.enabled)}
          ${row('audiobooks','🎧 Audiolivros', `Diário às <input type="time" id="nAudioTime" value="${s.audiobooks.time}" style="${inputStyle}">`, s.audiobooks.enabled)}
          ${row('goals',     '◎ Metas',        'Revisão toda semana (domingo)', s.goals.enabled)}
        </div>

        <div style="margin-top:16px;display:flex;justify-content:flex-end">
          <button class="btn btn-primary btn-sm" id="btnSaveNotif">Salvar configurações</button>
        </div>
      </div>

      <style>
        .notif-panel { background:var(--bg3); border:1px solid var(--border); border-radius:var(--radius-lg); padding:20px; display:flex; flex-direction:column; gap:10px; }
        .notif-header { display:flex; justify-content:space-between; align-items:center; }
        .notif-section-title { font-family:var(--font-mono); font-size:.72rem; color:var(--text3); letter-spacing:.08em; text-transform:uppercase; margin-top:4px; }
        .notif-rows { display:flex; flex-direction:column; gap:8px; }
        .notif-row { display:flex; align-items:center; gap:12px; background:var(--bg2); border:1px solid var(--border); border-radius:var(--radius); padding:11px 14px; flex-wrap:wrap; }
        .notif-row-label { font-family:var(--font-mono); font-size:.75rem; color:var(--text); width:110px; flex-shrink:0; }
        .notif-row-desc { font-size:.8rem; color:var(--text2); flex:1; }
        .notif-select { background:var(--bg2); border:1px solid var(--border); border-radius:6px; color:var(--text); padding:4px 8px; font-size:.8rem; }
        .toggle { position:relative; width:36px; height:20px; flex-shrink:0; }
        .toggle input { opacity:0; width:0; height:0; }
        .toggle-slider { position:absolute; inset:0; background:var(--bg4,#333); border-radius:99px; cursor:pointer; transition:.2s; }
        .toggle input:checked + .toggle-slider { background:var(--accent); }
        .toggle-slider:before { content:''; position:absolute; width:14px; height:14px; left:3px; top:3px; background:#fff; border-radius:50%; transition:.2s; }
        .toggle input:checked + .toggle-slider:before { transform:translateX(16px); }
        .badge-green { background:rgba(52,211,153,.15); color:#34d399; font-size:.7rem; font-family:var(--font-mono); padding:4px 10px; border-radius:99px; }
      </style>
    `;

    // Mostrar/esconder campo de URL customizada
    document.getElementById('soundType')?.addEventListener('change', e => {
      document.getElementById('customSoundRow').style.display = e.target.value === 'custom' ? '' : 'none';
    });

    // Testar som
    document.getElementById('btnTestSound')?.addEventListener('click', () => {
      const s2 = getSettings();
      s2.sound.type   = document.getElementById('soundType').value;
      s2.sound.volume = parseFloat(document.getElementById('soundVol').value);
      s2.customSoundUrl = document.getElementById('customSoundUrl')?.value || '';
      saveSettings(s2);
      testSound();
    });

    // Ativar notificações
    document.getElementById('btnEnableNotif')?.addEventListener('click', async () => {
      const ok = await requestPermission();
      if (ok) { renderSettingsPanel(containerId); init(); }
      else alert('Permissão negada. Verifique as configurações do navegador.');
    });

    // Salvar tudo
    document.getElementById('btnSaveNotif')?.addEventListener('click', () => {
      const cur = getSettings();
      cur.sound.enabled   = document.getElementById('tog-sound').checked;
      cur.sound.type      = document.getElementById('soundType').value;
      cur.sound.volume    = parseFloat(document.getElementById('soundVol').value);
      cur.customSoundUrl  = document.getElementById('customSoundUrl')?.value || '';
      cur.routine.enabled    = document.getElementById('tog-routine').checked;
      cur.habits.enabled     = document.getElementById('tog-habits').checked;
      cur.checklist.enabled  = document.getElementById('tog-checklist').checked;
      cur.audiobooks.enabled = document.getElementById('tog-audiobooks').checked;
      cur.goals.enabled      = document.getElementById('tog-goals').checked;
      cur.routine.minutesBefore = parseInt(document.getElementById('nMinutes')?.value) || 10;
      cur.habits.time        = document.getElementById('nHabitsTime')?.value || '21:00';
      cur.checklist.time     = document.getElementById('nCheckTime')?.value  || '08:00';
      cur.audiobooks.time    = document.getElementById('nAudioTime')?.value  || '20:00';
      saveSettings(cur);
      if (typeof showToast === 'function') showToast('Notificações salvas! ✓');
    });
  }

  const inputStyle = 'background:var(--bg3);border:1px solid var(--border);border-radius:6px;color:var(--text);padding:2px 6px;font-size:.8rem';

  function row(id, label, desc, checked) {
    return `
      <div class="notif-row">
        <label class="toggle"><input type="checkbox" id="tog-${id}" ${checked ? 'checked' : ''}><span class="toggle-slider"></span></label>
        <span class="notif-row-label">${label}</span>
        <span class="notif-row-desc">${desc}</span>
      </div>`;
  }

  document.addEventListener('DOMContentLoaded', init);

  return { init, requestPermission, notify, playSound, testSound, renderSettingsPanel, scheduleRoutineNotifications };

})();