// 신호가 끊긴 곳에서 다시 열어도 이어하기가 되도록 파일을 기기에 둔다.
// 네트워크 우선: 연결되면 항상 최신 파일을 쓰고, 실패하거나 4초 넘게 걸릴 때만 보관본을 쓴다.
const CACHE = 'last-neighborhood-files';
const FILES = ['./', 'style.css', 'icon.svg', ...['audio', 'game', 'human', 'input', 'items', 'longplay', 'main', 'materials', 'mesh', 'render', 'shaders', 'skin', 'ui', 'util', 'world'].map((n) => `js/${n}.js`)];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const saved = () => caches.match(e.request, { ignoreSearch: true });
  const net = fetch(e.request).then((r) => { if (r.ok && !r.redirected) { const c = r.clone(); e.waitUntil(caches.open(CACHE).then((k) => k.put(e.request.url.split('?')[0], c))); } return r; });
  const late = new Promise((ok) => setTimeout(ok, 4000)).then(saved).then((r) => r ?? net);
  e.respondWith(Promise.race([net, late]).catch(async () => (await saved()) ?? Response.error()));
});
