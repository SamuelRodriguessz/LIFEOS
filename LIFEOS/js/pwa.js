// ================================================================
// LifeOS — registra o service worker (app instalável e offline).
// Só funciona num endereço http(s) — Netlify ou iniciar.bat —,
// não com o arquivo aberto direto (file://).
// ================================================================
(function () {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  // O sw.js fica na raiz do projeto, um nível acima desta pasta js/
  const script = document.currentScript && document.currentScript.src;
  const swUrl = script ? new URL('../sw.js', script).href : 'sw.js';
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(swUrl).catch(err => console.warn('[LifeOS] Service worker:', err));
  });
})();
