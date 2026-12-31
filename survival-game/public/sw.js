// 신호가 끊긴 곳에서 다시 열어도 이어하기가 되도록 파일을 기기에 둔다.
// 한 판본의 파일을 통째로 받아 두고 그 묶음으로만 연다. 신호가 약해도 새 파일과 옛 파일이 섞이지 않는다.
// 새 판본은 뒤에서 다 받은 뒤 첫 화면에서 바꾼다(main.js). VERSION은 npm run build가 파일 내용으로 적는다.
const VERSION = '281bb9210ac9';
const PRE = 'last-neighborhood-', CACHE = PRE + VERSION;
const FILES = ['./', 'style.css', 'icon.svg', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', ...['audio', 'food', 'game', 'home', 'horde', 'human', 'input', 'items', 'longplay', 'main', 'materials', 'mesh', 'moods', 'moves', 'pace', 'render', 'self', 'shaders', 'skin', 'store', 'town', 'ui', 'util', 'wet', 'world', 'wounds'].map((n) => `js/${n}.js`)];
const URLS = new Set(FILES.map((f) => new URL(f, self.registration.scope).href)), ROOT = new URL('./', self.registration.scope).href;
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((all) => Promise.all(all.filter((k) => k.startsWith(PRE) && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('message', (e) => { if (e.data === 'use') self.skipWaiting(); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return; let url = e.request.url.split(/[?#]/)[0]; if (url === ROOT + 'index.html') url = ROOT; if (!URLS.has(url)) return;
  e.respondWith(caches.open(CACHE).then((c) => c.match(url)).then((r) => r ?? fetch(e.request)));
});
