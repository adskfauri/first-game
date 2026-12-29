// 헤드리스 Chromium 통합 검증. 실제 키보드·마우스·터치 입력으로 진행하고, 먼 거리·긴 시간은 ?test 훅으로 건너뛴다.
// 실행: node test/e2e.mjs   (playwright가 설치된 환경 필요. SHOTS=1이면 test/shots/에 화면 저장)
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '../scripts/serve.mjs';

const require = createRequire(import.meta.url), { chromium } = require('playwright');
const shots = join(dirname(fileURLToPath(import.meta.url)), 'shots'); if (process.env.SHOTS) mkdirSync(shots, { recursive: true });
const { server, port } = await serve(), results = [], problems = [];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const only = process.argv.slice(2); // 시나리오 이름 일부를 주면 그것만 실행
const DESK = { viewport: { width: 1280, height: 720 } }, PORT = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, LAND = { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true };

async function scenario(name, ctxOpt, fn) {
  if (only.length && !only.some((o) => name.includes(o))) return;
  const ctx = await browser.newContext(ctxOpt), page = await ctx.newPage(); page.setDefaultTimeout(60000);
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GL Driver Message/.test(m.text())) problems.push(`${name}: ${m.text().slice(0, 300)}`); }); page.on('pageerror', (e) => problems.push(`${name}: ${e.message}`)); page.on('requestfailed', (r) => problems.push(`${name}: ${r.url()}`));
  const check = (label, ok, info = '') => { results.push(ok); console.log(`${ok ? '✓' : '✗'} [${name}] ${label}${info !== '' ? ` — ${info}` : ''}`); };
  const ready = () => page.waitForFunction(() => window.__t?.state === 'title');
  const g = (f, a) => page.evaluate(f, a), until = async (f, a, ms = 20000) => { try { await page.waitForFunction(f, a, { timeout: ms }); return true; } catch { return false; } };
  // 소프트웨어 렌더링이라 내부 해상도만 낮춘다 (레이아웃·입력·로직은 그대로). 화면 저장 때만 원래 해상도
  const scale = (k) => page.evaluate((v) => { __t.renderer.scale = v; __t.renderer.resize(__t.renderer.cssW, __t.renderer.cssH); }, k), light = () => scale(0.15);
  const shot = async (n) => { if (!process.env.SHOTS) return; await scale(1); await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); await page.screenshot({ path: join(shots, n + '.png') }); await light(); };
  const overflow = () => g(() => { const W = document.documentElement.clientWidth, H = innerHeight, bad = []; for (const e of document.querySelectorAll('button,#status,#right,#goal,#hot,.box,.inner,h1')) { const b = e.getBoundingClientRect(), v = getComputedStyle(e); if (!b.width || v.visibility === 'hidden') continue; if (b.left < -0.5 || b.right > W + 0.5) bad.push((e.id || e.dataset.act || e.className || e.tagName) + ' 가로'); if (!e.closest('.scroll') && !e.closest('ul') && (b.top < -0.5 || b.bottom > H + 0.5)) bad.push((e.id || e.dataset.act || e.className) + ' 세로'); } if (document.documentElement.scrollWidth > W) bad.push('문서 가로 스크롤'); return bad; });
  const overlap = () => g(() => { const L = [...document.querySelectorAll('#btns button,#hot,#joy .base,#status,#clockbox,#goal')].map((e) => [e.id || e.dataset.act || e.className, e.getBoundingClientRect(), !!e.dataset.act]).filter(([, b]) => b.width), bad = []; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const [n, a, ra] = L[i], [m, b, rb] = L[j]; if (ra && rb) { if (Math.hypot(a.x + a.width / 2 - b.x - b.width / 2, a.y + a.height / 2 - b.y - b.height / 2) < (a.width + b.width) / 2 - 1) bad.push(`${n}/${m}`); } else if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) bad.push(`${n}/${m}`); } return bad; });
  try { await page.goto(`http://localhost:${port}/?test&q=low`); await ready(); await light(); await fn({ page, check, g, until, shot, overflow, overlap, ready, light }); } catch (e) { check('시나리오 완주', false, e.message.split('\n')[0]); }
  await ctx.close();
}
const START = async ({ page }) => { await page.click('#newgame'); await page.waitForFunction(() => window.__t.state === 'play' && window.__t.game); };

await Promise.all([
  scenario('탐색·파밍', DESK, async (T) => {
    const { page, check, g, until, shot, overflow } = T;
    check('첫 화면에 제목·조작 안내·목표가 보인다', await page.isVisible('text=마지막 동네') && await page.isVisible('text=살아남는 법')); check('첫 화면 넘침 없음', !(await overflow()).length, (await overflow()).join()); check('첫 입력 전 오디오 미생성', await g(() => __t.audio.ctx === null)); await shot('title');
    await START(T); check('첫 입력 뒤 오디오 시작', await until(() => __t.audio.ctx?.state === 'running'));
    // 좀비가 끼어들면 결과가 들쭉날쭉하므로 이 경로에서는 잠시 비운다
    await g(() => { __t.game.keep = __t.game.zombies; __t.game.zombies = []; });
    const p0 = await g(() => ({ x: __t.game.p.x, y: __t.game.p.y })); await page.keyboard.down('KeyS'); await until((p) => Math.hypot(__t.game.p.x - p.x, __t.game.p.y - p.y) > 0.35, p0); await page.keyboard.up('KeyS');
    const mv = await g((p) => Math.hypot(__t.game.p.x - p.x, __t.game.p.y - p.y), p0); check('WASD로 스폰 지점에서 이동', mv > 0.35, mv.toFixed(2) + 'm');
    await page.keyboard.press('KeyE'); check('E로 손전등 줍기', await until(() => __t.game.count('flashlight') === 1));
    await page.keyboard.press('KeyF'); check('F로 손전등 켜기', await g(() => __t.game.p.flash)); await shot('home');
    // 옷장까지 걸어가 수색
    await g(() => { const w = __t.game.world, c = w.containers.find((v) => v.b === 0 && v.table === 'kitchen'); c.items = [{ id: 'tuna', n: 1 }, { id: 'water', n: 1 }]; Object.assign(__t.game.p, { x: c.x, y: c.y + 0.75, food: 40, water: 40 }); __t.game.p.a = -Math.PI / 2; });
    await until(() => __t.ui.tgt?.type === 'box'); await page.keyboard.press('KeyE'); check('E로 수색 게이지 시작', await until(() => __t.game.p.act?.type === 'search')); check('수색이 끝나면 루팅 창이 열린다', await until(() => __t.ui.loot)); await shot('loot');
    await page.click('#takeall'); check('모두 줍기 → 가방', await g(() => __t.game.count('tuna') >= 1 && __t.game.count('water') >= 1));
    await page.keyboard.press('KeyI'); await until(() => !document.querySelector('#panel').hidden); const f0 = await g(() => __t.game.p.food); await page.locator('#list li', { hasText: '참치캔' }).locator('[data-use]').click(); check('아이템 사용으로 허기 회복', await until((f) => __t.game.p.food > f + 20, f0), `${f0.toFixed(0)} → ${(await g(() => __t.game.p.food)).toFixed(0)}`);
    await g(() => { __t.game.give({ id: 'cloth', n: 4 }); }); await page.click('[data-tab=craft]'); const b0 = await g(() => __t.game.count('bandage')); await page.locator('#list li', { hasText: '붕대' }).first().locator('[data-craft]').click(); check('천 2 → 붕대 제작', await until((b) => __t.game.count('bandage') === b + 1, b0)); await shot('craft'); await page.click('[data-tab=map]'); check('지도 표시', await page.isVisible('#map')); check('패널 넘침 없음', !(await overflow()).length, (await overflow()).join()); await page.keyboard.press('Escape');
    // 편의점 진입: 문을 열고 걸어 들어가면 지붕이 걷힌다
    await g(() => { const G = __t.game, b = G.world.buildings[1], d = G.world.doors.find((v) => v.b === 1 && v.side === 's'); Object.assign(G.p, { x: d.cx, y: d.cy + 0.7, a: -Math.PI / 2 }); __t.b = b.i; }); await until(() => __t.ui.tgt?.type === 'door'); await page.keyboard.press('KeyE'); check('E로 문 열기', await until(() => __t.game.world.doors.find((v) => v.b === 1 && v.side === 's').open));
    await page.keyboard.down('KeyW'); await page.keyboard.down('KeyA'); const inn = await until(() => __t.game.inB === 1); await page.keyboard.up('KeyW'); await page.keyboard.up('KeyA'); check('걸어서 건물 진입', inn); check('들어가면 지붕이 투명해진다', await until(() => __t.renderer.reveal.get(1) === 1)); await shot('store');
  }),
  scenario('전투·저장', DESK, async (T) => {
    const { page, check, g, until, shot, ready, light } = T; await START(T); await g(() => { __t.game.zombies = []; });
    await g(() => { const G = __t.game; G.give({ id: 'bat', n: 1, dur: 60 }); G.p.weapon = G.p.inv.find((i) => i.id === 'bat'); Object.assign(G.p, { x: 68.5, y: 78, stam: 100 }); G.zombie(68.5, 76.7, { hp: 60, a: 1.5, spd: 1.4 }); __t.z = G.zombies[0]; __t.hs = 0; const o = G.tick.bind(G); G.tick = (...a) => { if (G.hitstop > 0) __t.hs++; if (__t.z.stun > 0) __t.st = true; return o(...a); }; });
    const aim = async () => { const s = await g(() => { const z = __t.game.zombies[0]; return z ? __t.renderer.project(z.x, z.y, 1.1) : null; }); if (s) await page.mouse.move(s.x, s.y); return s; }; for (let i = 0; i < 40 && await aim(); i++) { await page.mouse.down(); await page.waitForTimeout(120); await page.mouse.up(); }
    check('마우스 조준·클릭으로 좀비 처치', await g(() => __t.game.stats.kills === 1)); check('타격 시 히트스톱·경직', await g(() => __t.hs > 0 && __t.st)); check('시체·핏자국이 남는다', await g(() => __t.game.corpses.length === 1 && __t.game.decals.length > 0)); await shot('fight');
    await g(() => { const G = __t.game; G.give({ id: 'pistol', n: 1, mag: 2 }); G.give({ id: 'ammo9', n: 10 }); G.p.weapon = G.p.inv.find((i) => i.id === 'pistol'); }); await page.keyboard.press('KeyR'); check('R 재장전', await until(() => __t.game.p.weapon.mag === 8)); await page.mouse.down(); await page.waitForTimeout(100); await page.mouse.up(); check('총소리 링 반경 = AI 인지 반경(32m)', await until(() => __t.game.stats.shots > 0 && Math.abs(__t.game.lastNoise.r - 32) < 8.1), await g(() => __t.game.lastNoise.r.toFixed(1)));
    check('빈 탄창 없이 8발에서 1발 소모', await g(() => __t.game.p.weapon.mag === 7));
    // 바리케이드
    await g(() => { const G = __t.game, d = G.world.doors[0]; d.open = false; G.give({ id: 'plank', n: 2 }); G.give({ id: 'nail', n: 6 }); Object.assign(G.p, { x: d.cx - (d.d === 'v' ? 0.6 : 0), y: d.cy - (d.d === 'h' ? 0.6 : 0), vx: 0, vy: 0 }); }); await page.keyboard.press('KeyB'); check('B로 문에 판자 박기', await until(() => __t.game.world.doors[0].boards === 1));
    // 자동 저장 → 새로고침 → 이어하기
    await g(() => { __t.game.t = 11.5; localStorage.removeItem('last-neighborhood:save'); }); check('자동 저장(15초 주기)', await until(() => localStorage.getItem('last-neighborhood:save'), null, 60000)); const before = await g(() => { __t.save(); const G = __t.game; return { x: G.p.x, y: G.p.y, k: G.stats.kills, inv: JSON.stringify(G.p.inv.map((i) => [i.id, i.n])), t: G.t, boards: G.world.doors[0].boards, w: G.p.weapon.id }; });
    await page.reload(); await ready(); await light(); check('이어하기 버튼 표시', await page.isVisible('#continue')); await page.click('#continue'); await until(() => __t.state === 'play'); const after = await g(() => { const G = __t.game; return { x: G.p.x, y: G.p.y, k: G.stats.kills, inv: JSON.stringify(G.p.inv.map((i) => [i.id, i.n])), t: G.t, boards: G.world.doors[0].boards, w: G.p.weapon.id }; }); check('위치·처치·가방·무기·바리케이드 복원', Math.hypot(before.x - after.x, before.y - after.y) < 0.1 && ['k', 'inv', 'boards', 'w'].every((k) => before[k] === after[k]) && Math.abs(before.t - after.t) < 0.1, `가방 ${JSON.parse(after.inv).length}종`);
    await page.keyboard.press('Escape'); check('일시정지', await until(() => __t.state === 'pause')); await page.click('#sound2'); check('음소거 저장', await g(() => __t.audio.muted && JSON.parse(localStorage.getItem('last-neighborhood:options')).mute));
  }),
  scenario('밤·수면·사망', DESK, async (T) => {
    const { page, check, g, until, shot } = T; await START(T); await g(() => { __t.game.zombies = []; const G = __t.game, f = G.world.furniture.find((v) => v.kind === 'bed' && v.b === 0); Object.assign(G.p, { x: f.x + f.w + 0.4, y: f.cy + 0.3, a: Math.PI, fatigue: 60 }); G.t = 22; G.hordeDay = 1; });
    check('밤에는 주변광이 낮의 절반 아래', await g(() => { const G = __t.game, n = G.light().amb[1]; G.t = 13; const d = G.light().amb[1]; G.t = 22; return n < d * 0.5; })); await until(() => __t.ui.tgt?.type === 'bed'); await page.keyboard.press('KeyE'); check('E로 침대에서 수면 시작', await until(() => __t.game.sleep)); await shot('sleep'); const t0 = 22; check('수면 중 시간이 빨리 흐르고 피로 회복', await until((t) => __t.game.t > t + 1 && __t.game.p.fatigue < 50, t0, 40000), await g(() => `${__t.game.t.toFixed(1)}시 피로 ${__t.game.p.fatigue.toFixed(0)}`));
    await g(() => { const G = __t.game, z = G.zombie(G.p.x + 1.5, G.p.y + 0.2, {}); G.aggro(z); }); check('위험이 오면 수면 중단', await until(() => !__t.game.sleep));
    await g(() => { const G = __t.game; G.zombies = []; G.t = 24 * 2 + 21.45; G.hordeDay = 2; G.p.food = G.p.water = 90; G.p.hp = 100; }); check('3일차 밤 무리 등장', await until(() => __t.game.zombies.filter((z) => z.horde).length >= 8), await g(() => __t.game.zombies.filter((z) => z.horde).length + '마리'));
    await g(() => { const G = __t.game; Object.assign(G.p, { x: 60, y: 81, hp: 60, a: 0, flash: false }); G.give({ id: 'flashlight', n: 1 }); G.p.flash = true; G.zombies.slice(0, 6).forEach((z, i) => { z.x = 63 + (i % 3); z.y = 80 + i * 0.4; G.aggro(z); }); }); check('쫓는 좀비 방향 표시', await until(() => __t.ui.threatN > 0 || __t.game.p.hp < 60)); await shot('horde'); check('한 대에 죽지 않고 여러 번 맞아 사망', await until(() => __t.game.p.dead, null, 60000)); check('사망 요약 표시', await until(() => __t.state === 'dead')); await shot('dead');
    const o = await g(() => ({ cause: document.querySelector('#d-cause').textContent, txt: document.querySelector('#d-stats').textContent, save: localStorage.getItem('last-neighborhood:save'), rec: JSON.parse(localStorage.getItem('last-neighborhood:records')).length })); check('사망 원인·생존·처치 표시', !!o.cause && /3일차/.test(o.txt) && /처치/.test(o.txt), o.cause); check('저장 폐기·기록 추가', o.save === null && o.rec === 1); await page.click('#d-title'); check('첫 화면에 기록, 이어하기 없음', await page.isVisible('#records li b') && !(await page.isVisible('#continue')));
  }),
  scenario('모바일 세로 390px', PORT, async (T) => {
    const { page, check, g, until, shot, overflow, overlap } = T; check('첫 화면 넘침 없음', !(await overflow()).length, (await overflow()).join()); check('터치용 조작 안내', await page.isVisible('.mo') && !(await page.isVisible('.pc'))); await shot('m-title'); await page.tap('#newgame'); await until(() => __t.state === 'play'); await g(() => { __t.game.zombies = []; });
    const all = () => g(() => document.querySelectorAll('#btns .gone').forEach((b) => b.classList.remove('gone'))); await all(); let v = await overlap(); check('버튼·조이스틱·HUD 겹침 없음', !v.length, v.join()); v = await overflow(); check('플레이 화면 넘침 없음', !v.length, v.join());
    const cdp = await page.context().newCDPSession(page), touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] }); const q0 = await g(() => ({ x: __t.game.p.x, y: __t.game.p.y })); await touch('touchStart', 90, 660); await touch('touchMove', 90, 720); const m = await until((p) => Math.hypot(__t.game.p.x - p.x, __t.game.p.y - p.y) > 0.3, q0); await touch('touchEnd'); check('조이스틱 이동', m); check('손을 떼면 멈춤', await until(() => __t.game.p.speed < 0.1));
    await g(() => Object.assign(__t.game.p, __t.game.world.spawn, { vx: 0, vy: 0, a: 1.2 })); await until(() => __t.ui.tgt?.type === 'drop'); await page.tap('[data-act=interact]'); check('줍기 원탭', await until(() => __t.game.count('flashlight') === 1)); await page.tap('[data-act=flash]'); check('손전등 버튼', await g(() => __t.game.p.flash)); await page.tap('[data-act=run]'); check('달리기 버튼 켜짐', await g(() => __t.input.run));
    await g(() => { const G = __t.game; G.p.stam = 100; Object.assign(G.p, { x: 60, y: 81 }); G.zombie(G.p.x + 0.9, G.p.y, { hp: 5, a: 0, st: 'x' }); }); await page.tap('[data-act=attack]'); check('공격 원탭 자동 조준 처치', await until(() => __t.game.stats.kills === 1));
    await g(() => { const G = __t.game, z = G.zombie(G.p.x + 0.7, G.p.y, { hp: 90 }); G.p.grab = z; G.p.struggle = 0; G.p.shoveCd = 0; }); await page.tap('[data-act=shove]'); await until(() => __t.game.p.shoveCd <= 0); await page.tap('[data-act=shove]'); check('밀치기로 붙잡힘 탈출', await until(() => !__t.game.p.grab)); await g(() => { __t.game.zombies = []; __t.ui.openLoot({ name: '찬장', items: [{ id: 'tuna', n: 1 }, { id: 'nail', n: 5 }], x: __t.game.p.x, y: __t.game.p.y }); }); await shot('m-loot'); v = await overflow(); check('루팅 창 넘침 없음', !v.length, v.join()); await page.tap('[data-take="0"]'); check('루팅 원탭 줍기', await g(() => __t.game.count('tuna') === 1)); await page.tap('#close');
    await page.setViewportSize({ width: 390, height: 690 }); check('주소창 변화(844→690)에 캔버스 추종', await until(() => document.querySelector('#view').getBoundingClientRect().height === 690)); v = [...await overflow(), ...await overlap()]; check('줄어든 높이에서도 넘침·겹침 없음', !v.length, v.join()); check('touch-action: none', await g(() => getComputedStyle(document.body).touchAction === 'none' && getComputedStyle(document.querySelector('#view')).touchAction === 'none')); await shot('m-play');
  }),
  scenario('모바일 가로 844×390', LAND, async (T) => { const { page, check, g, until, shot, overflow, overlap } = T; let v = await overflow(); check('첫 화면 넘침 없음', !v.length, v.join()); await page.tap('#newgame'); await until(() => __t.state === 'play'); await g(() => document.querySelectorAll('#btns .gone').forEach((b) => b.classList.remove('gone'))); v = [...await overlap(), ...await overflow()]; check('버튼·HUD 겹침·넘침 없음', !v.length, v.join()); await shot('l-play'); await page.tap('[data-act=bag]'); v = await overflow(); check('가방 창 넘침 없음', !v.length, v.join()); await shot('l-bag'); }),
]);
await browser.close(); server.close();
console.log(`\n콘솔 오류·경고 ${problems.length}건`); problems.forEach((p) => console.log('  ' + p));
const bad = results.filter((v) => !v).length; console.log(`결과: ${results.length - bad}/${results.length} 통과`); process.exit(bad || problems.length ? 1 : 0);
