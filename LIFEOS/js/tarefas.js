// ================================================================
// LifeOS — tarefas.js
// ================================================================

const LifeOSTarefas = {
  getAll() {
    return JSON.parse(localStorage.getItem('lifeos_tasks') || '[]');
  },
  save(tasks) {
    localStorage.setItem('lifeos_tasks', JSON.stringify(tasks));
  },
  add(text, options = {}) {
    const tasks = this.getAll();
    const task = {
      id: Date.now().toString(),
      text,
      done: false,
      priority: options.priority || 'normal',
      category: options.category || 'geral',
      date: options.date || new Date().toDateString(),
      created: Date.now(),
    };
    tasks.push(task);
    this.save(tasks);
    return task;
  },
  toggle(id) {
    const tasks = this.getAll();
    const t = tasks.find(t => t.id === id);
    if (t) { t.done = !t.done; this.save(tasks); }
    return t;
  },
  delete(id) {
    this.save(this.getAll().filter(t => t.id !== id));
  },
  getToday() {
    const today = new Date().toDateString();
    return this.getAll().filter(t => t.date === today);
  },
  getStats() {
    const all = this.getAll();
    const today = new Date().toDateString();
    const todayTasks = all.filter(t => t.date === today);
    return {
      total: all.length,
      done: all.filter(t => t.done).length,
      pending: all.filter(t => !t.done).length,
      todayTotal: todayTasks.length,
      todayDone: todayTasks.filter(t => t.done).length,
    };
  }
};

if (typeof module !== 'undefined') module.exports = LifeOSTarefas;