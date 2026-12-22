// Busca sempre a versão nova na internet; sem internet, usa a guardada.
const CACHE = 'financas-23';
const BASE = ['./', 'index.html', 'css/app.css', 'fontes/display.woff2', 'fontes/texto.woff2', 'js/config.js', 'js/nucleo.js', 'js/pdf.js', 'js/dados.js', 'js/app.js', 'vendor/firebase-app-compat.js', 'vendor/firebase-auth-compat.js', 'vendor/firebase-firestore-compat.js', 'manifest.webmanifest', 'icons/icone-192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(BASE)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k.startsWith('financas-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/') || u.pathname.startsWith('/__/')) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(CACHE).then(k => k.put(e.request, c))); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || Response.error())));
});
// Avisos de limite e "já pagou?"
self.addEventListener('push', e => {
  let m = {}; try { m = e.data.json(); } catch (x) { /* sem texto */ }
  e.waitUntil(self.registration.showNotification(m.titulo || 'Finora', { body: m.texto || 'Abra o Finora para ver.', icon: 'icons/icone-192.png', badge: 'icons/icone-192.png', tag: m.pagar ? 'finora-' + m.pagar : m.semana ? 'finora-semana' : 'finora-limites', data: { pagar: m.pagar || '', semana: !!m.semana }, ...(m.pagar ? { requireInteraction: true, actions: [{ action: 'sim', title: 'Já paguei' }, { action: 'nao', title: 'Ainda não' }] } : {}) }));
});
self.addEventListener('notificationclick', e => {
  const k = (e.notification.data || {}).pagar, sem = (e.notification.data || {}).semana, r = e.action || '';
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(l => {
    if (l.length) { if (k || sem) l[0].postMessage({ pagar: k, r, semana: sem }); return l[0].focus(); }
    return self.clients.openWindow('./index.html' + (k ? '?pagar=' + encodeURIComponent(k) + (r ? '&r=' + r : '') : sem ? '?semana=1' : ''));
  }));
});
