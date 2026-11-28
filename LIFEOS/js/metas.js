// ================================================================
// LifeOS — metas.js
// Shared goals utilities
// ================================================================

const LifeOSMetas = {
  getAll() {
    return JSON.parse(localStorage.getItem('lifeos_metas') || '[]');
  },
  save(metas) {
    localStorage.setItem('lifeos_metas', JSON.stringify(metas));
  },
  add(title, options = {}) {
    const metas = this.getAll();
    const meta = {
      id: Date.now().toString(),
      title,
      desc: options.desc || '',
      tipo: options.tipo || 'longo',
      deadline: options.deadline || '',
      progress: 0,
      status: 'ativa',
      created: Date.now(),
    };
    metas.push(meta);
    this.save(metas);
    return meta;
  },
  updateProgress(id, progress) {
    const metas = this.getAll();
    const m = metas.find(m => m.id === id);
    if (m) {
      m.progress = Math.min(100, Math.max(0, progress));
      if (m.progress === 100) m.status = 'concluida';
      this.save(metas);
    }
    return m;
  },
  delete(id) {
    this.save(this.getAll().filter(m => m.id !== id));
  },
  getActive() {
    return this.getAll().filter(m => m.status !== 'concluida');
  },
  getStats() {
    const all = this.getAll();
    return {
      total: all.length,
      ativas: all.filter(m => m.status === 'ativa').length,
      concluidas: all.filter(m => m.status === 'concluida').length,
      avgProgress: all.length > 0
        ? Math.round(all.reduce((sum, m) => sum + m.progress, 0) / all.length)
        : 0,
    };
  }
};

if (typeof module !== 'undefined') module.exports = LifeOSMetas;