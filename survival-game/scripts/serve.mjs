// 로컬 확인용 정적 서버: node scripts/serve.mjs [포트]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

/** edit: 테스트에서 응답을 바꿔 새 판본을 흉내 낼 때 쓴다 */
export function serve(port = 0, edit = (file, body) => body) {
  const server = createServer(async (req, res) => {
    try {
      const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      const file = normalize(join(root, url === '/' ? 'index.html' : url));
      if (!file.startsWith(root + sep)) throw new Error('범위 밖');
      const body = edit(file, await readFile(file));
      res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(body);
    } catch {
      res.writeHead(404).end('없음');
    }
  });
  return new Promise((ok) => server.listen(port, () => ok({ server, port: server.address().port })));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { port } = await serve(Number(process.argv[2] ?? 8080));
  console.log(`http://localhost:${port}`);
}
