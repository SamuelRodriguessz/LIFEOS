// ================================================================
// LifeOS — service worker
// Deixa o app instalável e abrindo mesmo sem internet.
//  • Páginas: tenta a internet primeiro (pra pegar sempre a versão nova);
//    sem internet, usa a cópia guardada.
//  • CSS, JS e ícones: usa a cópia guardada e atualiza por trás.
//  • Google (login, agenda) e fontes: nunca passam por aqui.
// Ao publicar uma versão nova, aumente o número em CACHE.
// ================================================================
const CACHE = 'lifeos-v0.7.1';

const CORE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/style.css',
  './css/responsive.css',
  './js/main.js',
  './js/pwa.js',
  './js/dashboard.js',
  './js/notificacoes.js',
  './js/gcal-config.js',
  './js/gcal.js',
  './js/metas.js',
  './js/tarefas.js',
  './pages/tarefas.html',
  './pages/metas.html',
  './pages/treinos.html',
  './pages/carreira.html',
  './pages/ingles.html',
  './pages/audiolivros.html',
  './pages/perfil.html',
  './pages/guia.html',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      // Um arquivo que falhar não impede a instalação dos outros
      .then(cache => Promise.all(CORE.map(url => cache.add(url).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Google, fontes, Spotify: direto pela internet

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then(res => {
          if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
          return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: true })
          .then(hit => hit || matchWithoutHtml(url) || caches.match('./index.html')))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then(hit => {
      const fresh = fetch(req)
        .then(res => {
          if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
          return res;
        })
        .catch(() => hit);
      return hit || fresh;
    })
  );
});

// A Netlify serve "pages/metas" no lugar de "pages/metas.html": procura as duas formas
function matchWithoutHtml(url) {
  const path = url.pathname;
  const alt = path.endsWith('.html') ? path.slice(0, -5) : (path.endsWith('/') ? path + 'index.html' : path + '.html');
  return caches.match(alt);
}
