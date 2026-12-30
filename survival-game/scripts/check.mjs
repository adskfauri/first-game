// 번들 과정은 없다. 배포 전에 정적 파일이 온전한지만 확인한다.
import { readFileSync, readdirSync, existsSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { version, LINE } from './version.mjs';

const pub = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
let bad = 0;
const fail = (m) => { console.error('✗ ' + m); bad++; };

const html = readFileSync(join(pub, 'index.html'), 'utf8');
for (const [, ref] of html.matchAll(/(?:src|href)="(?!data:|https?:|#)([^"]+)"/g)) {
  if (!existsSync(join(pub, ref))) fail(`index.html → ${ref} 없음`);
}
if (/https?:\/\//.test(html.replace(/http:\/\/www\.w3\.org\S*/g, ''))) fail('index.html에 외부 주소가 있음');

const js = readdirSync(join(pub, 'js')).filter((f) => f.endsWith('.js'));
for (const f of js) {
  const path = join(pub, 'js', f);
  try { execFileSync(process.execPath, ['--check', path], { stdio: 'pipe' }); }
  catch (e) { fail(`${f} 문법 오류\n${e.stderr}`); }
  for (const [, ref] of readFileSync(path, 'utf8').matchAll(/from '(\.[^']+)'/g)) {
    if (!existsSync(join(pub, 'js', ref))) fail(`${f} → ${ref} 없음`);
  }
}
// 배포 설정: 이름과 자산 경로가 어긋나면 다른 Worker를 덮거나 빈 화면이 뜬다
const cfg = JSON.parse(readFileSync(join(pub, '..', 'wrangler.jsonc'), 'utf8').replace(/^\s*\/\/.*$/gm, ''));
if (cfg.name !== 'last-neighborhood') fail(`Worker 이름이 ${cfg.name}`);
if (!existsSync(join(pub, '..', cfg.assets.directory, 'index.html'))) fail('assets.directory에 index.html 없음');
if (/(?:src|href)="\//.test(html)) fail('index.html에 절대 경로 자산이 있음');

// 앱 정보와 오프라인 보관 목록
for (const i of JSON.parse(readFileSync(join(pub, 'manifest.webmanifest'), 'utf8')).icons) if (!existsSync(join(pub, i.src))) fail(`manifest → ${i.src} 없음`);
if (bad) process.exit(1);
const sw = readFileSync(join(pub, 'sw.js'), 'utf8'), v = version(pub);
if (sw.match(LINE)[1] !== v) { writeFileSync(join(pub, 'sw.js'), sw.replace(LINE, `const VERSION = '${v}';`)); console.log(`  오프라인 판본을 ${v}로 바꿈 (public/sw.js도 함께 커밋)`); }
console.log(`✓ 정적 파일 확인 완료 (JS ${js.length}개, 빌드 산출물 없음 → public/ 그대로 배포)`);
