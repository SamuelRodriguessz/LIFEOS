// ================================================================
// LifeOS — main.js  (compartilhado entre todas as páginas)
// ================================================================

document.addEventListener('DOMContentLoaded', () => {

  // ── Datetime ──
  function updateDatetime() {
    const el = document.getElementById('topbarDatetime');
    if (!el) return;
    el.textContent = new Date().toLocaleString('pt-BR', {
      weekday: 'short', day: '2-digit', month: 'short',
      hour: '2-digit', minute: '2-digit'
    });
  }
  updateDatetime();
  setInterval(updateDatetime, 30000);

  // ── Marcar nav-item ativo pelo URL atual ──
  const currentPage = window.location.pathname.split('/').pop();
  document.querySelectorAll('.nav-item').forEach(link => {
    const linkPage = link.getAttribute('href').split('/').pop();
    if (linkPage === currentPage) {
      link.classList.add('active');
    } else {
      link.classList.remove('active');
    }
  });

  // ── Sidebar mobile ──
  const overlay = document.createElement('div');
  overlay.className = 'sidebar-overlay';
  document.body.appendChild(overlay);

  const toggle  = document.getElementById('menuToggle');
  const sidebar = document.querySelector('.sidebar');

  function closeSidebar() {
    sidebar.classList.remove('open');
    overlay.classList.remove('open');
  }

  if (toggle && sidebar) {
    toggle.addEventListener('click', () => {
      sidebar.classList.toggle('open');
      overlay.classList.toggle('open');
    });

    // Fecha ao clicar no overlay (fora do sidebar)
    overlay.addEventListener('click', closeSidebar);

    // Fecha ao clicar em qualquer link do sidebar
    sidebar.querySelectorAll('.nav-item').forEach(link => {
      link.addEventListener('click', closeSidebar);
    });
  }

});

// ── Toast ──
function showToast(msg) {
  const old = document.querySelector('.toast');
  if (old) old.remove();
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = msg;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 2500);
}

// ── Escape HTML ──
function escHtml(str) {
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}
