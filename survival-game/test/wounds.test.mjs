import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, IDLE, HOUR } from '../public/js/game.js';
import * as WD from '../public/js/wounds.js';
import { rng } from '../public/js/util.js';
import { makeItem, ITEMS } from '../public/js/items.js';

const mk = (seed = 5) => { const g = new Game({ seed }); g.zombies = []; g.corpses = []; g.r = rng(seed); return g; };
/** 배고픔·졸음 없이 게임 시간만 보낸다 */
const wait = (g, h) => { for (let i = 0; i < h * 20 && !g.p.dead; i++) { g.p.food = g.p.water = 100; g.p.fatigue = 0; g.t += 0.05; g.vitals(0.05 * HOUR, 0.05); } };
const near = (v, want, tol, m) => assert.ok(Math.abs(v - want) < tol, `${m}: ${v.toFixed(3)} (목표 ${want})`);
const Z = {};

test('바이러스: 긁힘 7%, 찢김 25%, 물림 100%', () => {
  const g = mk(); for (const [k, want] of [['scratch', 0.07], ['tear', 0.25], ['bite', 1]]) { let n = 0; for (let i = 0; i < 8000; i++) { g.p.virus = null; WD.injure(g, k, 'arm'); if (g.p.virus) n++; } near(n / 8000, want, 0.015, k); }
});
test('방향: 정면은 긁힘이, 등 뒤는 물림이 가장 많다', () => {
  const g = mk(), count = (side) => { const c = { scratch: 0, tear: 0, bite: 0, miss: 0 }; for (let i = 0; i < 8000; i++) { const w = WD.hit(g, Z, side); c[w.k ?? w]++; } return c; }; const f = count('front'), b = count('back');
  assert.ok(f.scratch > f.tear && f.tear > f.bite); assert.ok(b.bite > b.tear && b.bite > b.scratch); assert.ok(b.miss < f.miss); near(f.bite / (8000 - f.miss), 0.05, 0.02, '정면 물림'); near(b.bite / (8000 - b.miss), 0.45, 0.03, '뒤 물림');
});
test('방향: 실제 피격도 바라보는 쪽을 기준으로 갈린다', () => {
  const bites = (dx) => { let n = 0; const g = mk(); for (let i = 0; i < 1500; i++) { Object.assign(g.p, { a: 0, hp: 100, inv0: 0, grab: null, wounds: [] }); g.hurtPlayer(1, { x: g.p.x + dx, y: g.p.y }); n += g.p.wounds.some((w) => w.k === 'bite'); } return n; }; assert.ok(bites(-0.8) > bites(0.8) * 5);
});
test('옷: 표시된 확률만큼 상처를 막고, 겹치면 합쳐지고, 막을수록 해진다', () => {
  const g = mk(); g.p.wear = { top: { id: 'leather', n: 1, dur: 100 }, vest: { id: 'vest', n: 1, dur: 100 } }; near(WD.guard(g.p, 'body', 'bite'), 1 - 0.62 * 0.5, 1e-9, '몸통'); near(WD.guard(g.p, 'arm', 'bite'), 0.38, 1e-9, '팔'); assert.equal(WD.guard(g.p, 'leg', 'bite'), 0);
  let hit = 0, block = 0; for (let i = 0; i < 12000; i++) { g.p.wear = { top: { id: 'leather', n: 1, dur: 100 } }; g.p.wounds = []; const w = WD.hit(g, Z, 'front'); if (w === 'block') block++; else if (w.part === 'arm' || w.part === 'body') hit++; } near(block / (block + hit), 0.6 * 0.95 + 0.38 * 0.05, 0.02, '막은 비율');
  g.p.wear = { top: { id: 'jumper', n: 1, dur: 30 } }; for (let i = 0; i < 80; i++) WD.hit(g, Z, 'front'); assert.equal(g.p.wear.top, undefined, '해지면 사라진다');
});
test('옷: 빈자리면 주울 때 바로 입고, 갈아입으면 입던 옷이 가방으로 간다', () => {
  const g = mk(); g.give({ id: 'jumper', n: 1, dur: 80 }); assert.equal(g.p.wear.top.id, 'jumper'); g.give({ id: 'leather', n: 1, dur: 90 }); assert.equal(g.p.wear.top.id, 'jumper'); g.use(g.p.inv.find((i) => i.id === 'leather')); assert.equal(g.p.wear.top.id, 'leather'); assert.equal(g.count('jumper'), 1); WD.takeOff(g, 'top'); assert.equal(g.p.wear.top, undefined); assert.equal(g.count('leather'), 1);
});
test('바이러스 경과: 12~18시간 메스꺼움 → 발열·체력 하락 → 48~72시간 사망', () => {
  for (let s = 1; s <= 20; s++) {
    const g = mk(s); WD.injure(g, 'bite', 'arm'); g.p.wounds = []; const t0 = g.t, at = {}; while (!g.p.dead && g.t - t0 < 90) { wait(g, 0.25); at[WD.stage(g)] ??= g.t - t0; if (WD.stage(g) === 3) assert.ok(g.p.hp < 60, '고열이면 체력이 낮다'); }
    assert.ok(at[1] >= 12 && at[1] <= 18.3, `메스꺼움 ${at[1]}`); assert.ok(at[2] > at[1] && at[3] > at[2]); assert.ok(g.t - t0 >= 47.9 && g.t - t0 <= 72.3, `사망 ${g.t - t0}`); assert.equal(g.over.cause, 'virus');
  }
});
test('바이러스: 어떤 약으로도 낫지 않고, 화면용 값에는 감염 여부가 나오지 않는다', () => {
  const g = mk(); WD.injure(g, 'bite', 'arm'); const v = JSON.stringify(g.p.virus); for (const id of ['antiseptic', 'sterile', 'antibiotic', 'medkit']) { g.give(makeItem(id)); g.consume(id, g.p.wounds[0]); } assert.equal(JSON.stringify(g.p.virus), v); assert.deepEqual(WD.symptoms(g), { queasy: 0, fever: 0 });
  const h = mk(); h.p.sick = 2; assert.equal(WD.symptoms(h).queasy, 1, '바이러스가 아니어도 메스껍다'); assert.equal(h.p.virus, null);
});
test('상처 감염: 방치하면 곪고, 소독하고 붕대를 갈면 낫는다. 바이러스와는 별개다', () => {
  const bad = (f) => { let n = 0; for (let s = 1; s <= 60; s++) { const g = mk(s); g.god = 1; g.p.wounds = [WD.wound('tear', 'arm', { b: 0 })]; f(g.p.wounds[0]); let hit = 0; g.toast = (m) => { if (/곪기/.test(m)) hit = 1; }; wait(g, 24); n += hit; assert.equal(g.p.virus, null); } return n / 60; };
  const open = bad(() => {}), band = bad((w) => { w.band = 'bandage'; }), clean = bad((w) => { w.band = 'bandage'; w.clean = 24; }); assert.ok(open > 0.5 && band < 0.4 && clean < 0.05, `${open} ${band} ${clean}`);
  const g = mk(); g.p.wounds = [WD.wound('tear', 'arm', { b: 0, inf: 40, band: 'bandage', dirt: 1.1 })]; for (const id of ['antiseptic', 'bandage']) { g.give(makeItem(id)); g.treat(id); g.p.act.done(); } wait(g, 8); assert.equal(g.p.infect, 0);
});
test('치료: 급한 상처부터 고르고, 깨끗한 붕대 위에는 또 감지 않으며, 긁힘은 저절로 멎는다', () => {
  const g = mk(); g.give({ id: 'bandage', n: 5 }); g.p.wounds = [WD.wound('scratch', 'leg', { b: 0 }), WD.wound('bite', 'arm')]; WD.sum(g.p); g.treat('bandage'); g.p.act.done(); g.p.act = null; assert.equal(g.p.wounds[1].band, 'bandage'); assert.equal(g.p.bleed, 0);
  g.treat('bandage'); g.p.act.done(); g.p.act = null; assert.equal(g.count('bandage'), 3); g.treat('bandage'); assert.equal(g.p.act, null); assert.equal(g.count('bandage'), 3);
  g.p.wounds = [WD.wound('scratch', 'arm')]; wait(g, 1.2); assert.equal(g.p.bleed, 0); assert.ok(!g.p.dead);
});
test('저장: 상처·옷·바이러스가 이어지고, 옛 저장의 출혈·감염은 상처로 바뀐다', () => {
  const g = mk(); WD.injure(g, 'bite', 'arm'); g.p.wear.top = { id: 'jumper', n: 1, dur: 70 }; const s = JSON.parse(JSON.stringify(g.save())), h = new Game({ save: s }); assert.equal(h.p.wounds[0].k, 'bite'); assert.equal(h.p.wear.top.dur, 70); near(h.p.virus.d, g.p.virus.d, 0.01, '사망 시각');
  for (const k of ['wounds', 'wear', 'virus', 'sick']) delete s.p[k]; Object.assign(s.p, { bleed: 2, infect: 40 }); const o = new Game({ save: s }); assert.equal(o.p.bleed, 2); assert.equal(o.p.infect, 40); assert.equal(o.p.virus, null); assert.deepEqual(o.p.wear, {}); for (let i = 0; i < 40; i++) o.step(0.05, IDLE);
});
test('옷은 옷장·철물점·파출소 등에서 실제로 나온다', async () => {
  const { rollLoot } = await import('../public/js/items.js'), r = rng(3), seen = new Set(); for (const t of ['clothes', 'hardware', 'police', 'car', 'zombie', 'zcop']) for (let i = 0; i < 600; i++) for (const it of rollLoot(t, r)) if (ITEMS[it.id].kind === 'wear') { seen.add(it.id); assert.ok(it.dur > 0 && it.n === 1); } assert.equal(seen.size, 7);
});
