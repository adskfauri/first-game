// 오프라인 보관 묶음의 판본: 담기는 파일 내용으로 만든다
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export function version(pub) {
  const h = createHash('sha256'), files = readdirSync(pub, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && f.name !== 'sw.js').map((f) => join(f.parentPath, f.name)).sort();
  for (const f of files) h.update(f.slice(pub.length)).update(readFileSync(f)); return h.digest('hex').slice(0, 12);
}
export const LINE = /const VERSION = '([^']*)';/;
