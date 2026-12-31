import { build } from 'esbuild';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';

mkdirSync('dist/files', { recursive: true });
const r = await build({
  entryPoints: { app: 'src/client/main.ts', style: 'public/style.css' },
  bundle: true, minify: true, format: 'esm', target: ['es2022', 'safari15.4'], outdir: 'dist',
  entryNames: '[name]-[hash]', external: ['./files/*'], metafile: true, logLevel: 'info',
});
const out = Object.keys(r.metafile.outputs).map((f) => f.replace('dist/', ''));
const js = out.find((f) => f.startsWith('app-')), css = out.find((f) => f.startsWith('style-'));
// 실행 중인 wrangler dev가 자산 목록을 놓치지 않도록, 폴더째 지우지 않고 지난 빌드 파일만 치운다
for (const f of readdirSync('dist')) if (/^(app|style)-/.test(f) && f !== js && f !== css) rmSync(`dist/${f}`);
writeFileSync('dist/index.html', readFileSync('public/index.html', 'utf8').replace('%JS%', `/${js}`).replace('%CSS%', `/${css}`));
for (const f of ['manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png', '_headers']) cpSync(`public/${f}`, `dist/${f}`);

// 한글 폰트(Jua, OFL)는 유니코드 조각으로 나뉘어 있어 쓰는 글자만 내려받는다
cpSync('node_modules/@fontsource/jua/files', 'dist/files', { recursive: true, filter: (f) => !f.endsWith('.woff') });
cpSync('node_modules/@fontsource/jua/LICENSE', 'dist/files/LICENSE.txt');
writeFileSync('dist/jua.css', readFileSync('node_modules/@fontsource/jua/400.css', 'utf8').replace(/, url\([^)]*\.woff\) format\('woff'\)/g, ''));
