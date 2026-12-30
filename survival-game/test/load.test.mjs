import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, IDLE, OVER } from '../public/js/game.js';
import * as MD from '../public/js/moods.js';

const mk = (bag, kg = 0) => { const g = new Game({ seed: 5 }); g.zombies = []; g.p.bag = bag ?? null; if (kg) g.p.inv.push({ id: 'cloth', n: Math.round(kg * 10) }); return g; };
const go = (g, sec, inp) => { for (let i = 0; i < sec * 20; i++) g.step(0.05, { ...IDLE, ...inp }); };
const road = (g) => { Object.assign(g.p, { x: 45, y: 81, stam: 100 }); g.inB = -1; return g; };

test('과적 4단계: 한도를 넘으면 단계가 오르고, 한도의 1.75배에서 멈춘다', () => {
  assert.deepEqual([13, 15, 18, 21, 23].map((k) => MD.level(mk(null, k), 'heavy')), [0, 1, 2, 3, 4]);
  const g = mk(); g.p.inv.push({ id: 'plank', n: 1 }); const n = g.give({ id: 'plank', n: 99 }); assert.ok(n > 10 && g.weight() <= g.cap() * OVER); assert.equal(g.give({ id: 'plank', n: 1 }, true), 0);
});
test('모두 줍기는 한도까지만 챙긴다', () => { const g = mk(); g.give({ id: 'plank', n: 99 }, true, 1); assert.ok(g.weight() <= g.cap() && g.weight() > g.cap() - 1.2); });
test('가방은 넣은 만큼 가볍게 하고, 옷은 30%만 무겁다', () => {
  const a = mk(null, 14), b = mk('backpack', 14), c = mk('hikebag', 14); assert.ok(Math.abs(a.weight() - 14) < 0.01); assert.ok(Math.abs(b.weight() - 3.8) < 0.01, `${b.weight()}`); assert.ok(c.weight() < b.weight()); a.p.wear.top = { id: 'leather', n: 1, dur: 90 }; assert.ok(Math.abs(a.weight() - 14.72) < 0.01);
  for (const bag of [null, 'backpack', 'hikebag']) for (const kg of [0, 3, 20]) for (const k of [1, OVER]) { const g = mk(bag, kg), r = g.room(k); g.p.inv.push({ id: 'cloth', n: r * 10 }); assert.ok(Math.abs(g.weight() - g.cap() * k) < 1e-6, `${bag} ${kg}`); }
});
test('예전 가방 한도(배낭 24kg, 등산 가방 34kg)만큼 들어도 과적이 아니다', () => { assert.equal(MD.level(mk('backpack', 24), 'heavy'), 0); assert.equal(MD.level(mk('hikebag', 34), 'heavy'), 0); });
test('단계가 오를수록 느리고, 기력이 빨리 닳고, 3단계부터 못 달리고, 4단계는 몸이 상한다', () => {
  const run = (kg) => { const g = road(mk(null, kg)), x = g.p.x; go(g, 4, { mx: 1, run: true }); return { d: g.p.x - x, s: g.p.stam, hp: g.p.hp, v: g.p.speed }; }, r = [10, 16, 19, 21, 24].map(run);
  for (let i = 1; i < 5; i++) assert.ok(r[i].d < r[i - 1].d, r.map((v) => v.d.toFixed(1)).join(' ')); assert.ok(r[1].s < r[0].s - 3); assert.ok(r[3].v < 1.6); assert.equal(r[3].hp, 100); assert.ok(r[4].hp < 99.5 && r[4].d > 2);
  const g = road(mk(null, 24)); g.p.hp = 26; go(g, 20, { mx: 1 }); assert.ok(g.p.hp > 20, '짐만으로는 죽지 않는다');
});
