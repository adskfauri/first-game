import { RoomDO, type Env } from './room-do.ts';
export { RoomDO };

const json = (v: unknown, status = 200) =>
  new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

function sameOrigin(req: Request, url: URL): boolean {
  const o = req.headers.get('Origin');
  if (!o) return true; // 브라우저가 아닌 클라이언트(스모크 테스트 등)
  try { return new URL(o).host === url.host; } catch { return false; }
}

function randomCode(): string {
  const n = crypto.getRandomValues(new Uint32Array(1))[0]!;
  return String(10000 + (n % 90000));
}

export default {
  async fetch(req, env): Promise<Response> {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    if (!sameOrigin(req, url)) return json({ error: 'origin' }, 403);

    if (url.pathname === '/api/rooms' && req.method === 'POST') {
      for (let i = 0; i < 8; i++) {
        const code = randomCode();
        if (await env.ROOM.getByName(code).create(code)) return json({ code });
      }
      return json({ error: 'busy' }, 503);
    }
    const m = url.pathname.match(/^\/api\/rooms\/(\d{5})\/ws$/);
    if (m) {
      if (req.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return json({ error: 'upgrade' }, 426);
      return env.ROOM.getByName(m[1]!).fetch(req);
    }
    return json({ error: 'not_found' }, 404);
  },
} satisfies ExportedHandler<Env>;
