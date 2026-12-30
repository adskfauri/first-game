import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, IDLE, HOUR } from '../public/js/game.js';
import * as MD from '../public/js/moods.js';
import * as WD from '../public/js/wounds.js';

const copy = (v) => JSON.parse(JSON.stringify(v));
const mk = (o = {}) => { const g = new Game({ seed: 5 }); g.zombies = []; g.rain = g.rainTo = 0; g.cyc = Math.floor(g.t / 5); Object.assign(g.p, { food: 100, water: 100, fatigue: 0 }, o); return g; };
/** 제자리에서 게임 시간만 보낸다 */
const wait = (g, h, f) => { for (let i = 0; i < h * 40 && !g.p.dead; i++) { f?.(g); g.vitals(HOUR / 40, 1 / 40); } };
const out = (g) => { Object.assign(g.p, { x: 60, y: 81 }); g.inB = -1; return g; };

test('무들 14종이 모두 4단계이고, 단계가 오를수록 벌칙이 줄지 않는다', () => {
  assert.equal(Object.keys(MD.MOOD).length, 14);
  for (const [k, d] of Object.entries(MD.MOOD)) {
    assert.equal(d.n.length, 4, k); assert.equal(d.at.length, 4, k); assert.ok(d.fix, k); assert.deepEqual([...d.at].sort((a, b) => a - b), d.at);
    for (const [f, a] of Object.entries(d.fx)) { assert.equal(a.length, 4, `${k}.${f}`); const up = ['swing', 'act', 'miss', 'use'].includes(f); for (let i = 1; i < 4; i++) assert.ok(up ? a[i] >= a[i - 1] : a[i] <= a[i - 1], `${k}.${f}`); }
    for (let n = 1; n <= 4; n++) assert.ok(!/undefined|NaN/.test(MD.effect(k, n)), MD.effect(k, n)); assert.notEqual(MD.effect(k, 4), '아직은 괜찮다', k);
  }
});
test('멀쩡하면 벌칙이 없고, 모두 겹쳐도 움직일 수는 있다', () => {
  const g = mk(); assert.deepEqual(MD.list(g), []); assert.deepEqual(MD.mods(g), { sp: 1, rest: 1, use: 1, dmg: 1, swing: 1, act: 1, heal: 1, miss: 0, view: 1 });
  Object.assign(g.p, { food: 0, water: 0, fatigue: 100, stam: 0, panic: 100, stress: 100, bored: 100, sad: 100, wet: 100, cold: 100, sore: 100 }); g.p.wounds = Array.from({ length: 5 }, () => WD.wound('bite', 'arm')); g.p.inv.push({ id: 'plank', n: 40 });
  assert.equal(MD.list(g).length, 14); assert.ok(MD.list(g).every((m) => m.n === 4), JSON.stringify(MD.list(g))); const m = MD.mods(g); assert.ok(m.sp >= 0.45 && m.dmg >= 0.3 && m.miss <= 0.5);
});
test('지치면 공격력이 절반, 더 느리게 휘두른다', () => { const g = mk({ stam: 3 }); assert.equal(MD.mods(g).dmg, 0.5); assert.ok(MD.mods(g).swing > 1.4); g.p.stam = 60; assert.equal(MD.mods(g).dmg, 1); });
test('공포: 쫓기면 오르고, 벗어나면 가라앉는다. 많이 잡아 본 사람은 덜 겁낸다', () => {
  const run = (kills) => { const g = out(mk()); g.stats.kills = kills; for (let i = 0; i < 4; i++) g.zombie(62 + i * 0.7, 81, { st: 'chase', stun: 99 }); for (let i = 0; i < 80; i++) MD.tick(g, 0.05, 0); return g; };
  const a = run(0), b = run(80); assert.ok(a.p.panic > 60, `${a.p.panic}`); assert.ok(b.p.panic < a.p.panic * 0.7); a.zombies = []; for (let i = 0; i < 500; i++) MD.tick(a, 0.05, 0); assert.equal(a.p.panic, 0);
});
test('비를 맞으면 젖고, 젖으면 더 춥고, 집에 들어가거나 수건으로 닦으면 마른다', () => {
  const g = out(mk()); g.t = 23; g.rain = g.rainTo = 1; wait(g, 2, () => { g.t = 23; }); assert.ok(g.p.wet > 80); const wet = g.p.cold; assert.ok(MD.level(g, 'cold') >= 3, `${wet}`);
  const d = out(mk()); wait(d, 2, () => { d.t = 23; }); assert.ok(d.p.cold < wet - 25); const w = g.p.wet; g.give({ id: 'towel', n: 1 }); g.use(g.p.inv.find((i) => i.id === 'towel')); for (let i = 0; i < 80; i++) g.step(0.05, IDLE); assert.ok(g.p.wet < w - 40); assert.equal(g.count('towel'), 1);
  Object.assign(g.p, g.world.spawn); g.inB = 0; g.t = 12; g.rain = 0; wait(g, 5, () => { g.t = 12; }); assert.equal(g.p.wet, 0); assert.equal(MD.level(g, 'cold'), 0);
});
test('두꺼운 옷은 추위를 막고, 저체온증은 죽음에 이른다', () => {
  const g = out(mk()), d = out(mk()); d.p.wear = { top: { id: 'jumper', n: 1, dur: 90 }, neck: { id: 'scarf', n: 1, dur: 90 } }; for (const v of [g, d]) wait(v, 3, () => { v.t = 1; }); assert.ok(d.p.cold < g.p.cold - 25, `${d.p.cold} ${g.p.cold}`);
  const f = out(mk()); wait(f, 40, () => { f.t = 1; f.p.wet = 100; f.rain = 1; f.p.food = f.p.water = 30; }); assert.equal(f.over?.cause, 'cold');
});
test('실내에서 가만히 있으면 지루해지고 우울해진다. 만화책과 바깥바람이 푼다', () => {
  const g = mk(); g.inB = 0; wait(g, 12, () => { g.t = 12; g.p.food = g.p.water = 100; g.p.fatigue = 0; }); assert.ok(MD.level(g, 'bored') >= 3 && g.p.sad > 5, `${g.p.bored} ${g.p.sad}`);
  const b = g.p.bored; g.give({ id: 'comic', n: 1 }); g.use(g.p.inv.find((i) => i.id === 'comic')); for (let i = 0; i < 200; i++) g.step(0.05, IDLE); assert.ok(g.p.bored < b - 35); assert.equal(g.count('comic'), 0); out(g); wait(g, 5, () => { g.t = 12; }); assert.equal(g.p.bored, 0);
});
test('통증은 상처에서 오고 진통제로 줄인다', () => { const g = mk(); g.p.wounds = [WD.wound('bite', 'arm'), WD.wound('tear', 'leg')]; WD.sum(g.p); const a = MD.pain(g.p); assert.ok(MD.level(g, 'pain') >= 2); assert.ok(MD.mods(g).dmg < 1); g.give({ id: 'pills', n: 1 }); g.consume('pills'); assert.ok(MD.pain(g.p) <= a - 40); });
test('저장: 무들이 이어지고, 무들이 없던 옛 저장은 0에서 시작한다', () => {
  const g = mk({ stress: 41.5, wet: 20, cold: 33, bored: 12, sad: 9, numb: 2 }), s = copy(g.save()), h = new Game({ save: s }); for (const k of ['stress', 'wet', 'cold', 'bored', 'sad', 'numb']) assert.equal(h.p[k], g.p[k], k);
  delete s.p.mood; const o = new Game({ save: s }); assert.equal(o.p.stress, 0); for (let i = 0; i < 50; i++) o.step(0.05, IDLE); assert.ok(Number.isFinite(o.p.cold + o.p.stress));
});
test('평범한 첫날: 낮에 돌아다니고 저녁에 집에 있으면 심한 상태(3단계)가 생기지 않는다', () => { const g = out(mk({ food: 78, water: 70, fatigue: 12 })); wait(g, 9, () => { g.t += 1 / 40; }); g.inB = 0; Object.assign(g.p, g.world.spawn); wait(g, 3, () => { g.t += 1 / 40; }); assert.ok(MD.list(g).every((m) => m.n < 3), JSON.stringify(MD.list(g))); });
