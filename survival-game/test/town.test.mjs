import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, IDLE } from '../public/js/game.js';
import * as TW from '../public/js/town.js';
import * as MV from '../public/js/moves.js';
import { plan } from '../public/js/longplay.js';

const copy = (v) => JSON.parse(JSON.stringify(v));
const mk = (seed = 11, t = 12) => { const said = [], heard = [], g = new Game({ seed, on: (k, d) => { if (k === 'toast') said.push(d.m); if (k === 'sfx') heard.push(d.name); } }); g.zombies = []; g.god = true; g.t = t; g.said = said; g.heard = heard; return g; };
const go = (g, sec) => { for (let i = 0; i < sec / 0.05; i++) g.step(0.05, IDLE); };

test('단수는 4~7일차, 단전은 5~9일차 낮에 오고 시드마다 다르다', () => { const W = new Set(); for (let s = 1; s < 200; s++) { const { w, p } = TW.outage(s), d = (t) => Math.floor(t / 24) + 1; assert.ok(d(w) >= 4 && d(w) <= 7 && d(p) >= 5 && d(p) <= 9, `${s}`); W.add(d(w)); } assert.equal(W.size, 4); });
test('물이 끊기면 싱크대가 마르고 알림은 한 번만 뜬다', () => { const g = mk(); const f = g.world.furniture.find((v) => v.kind === 'sink' && v.b === 0); assert.ok(f); g.t = g.town.w - 0.05; assert.ok(TW.water(g)); go(g, 4); assert.ok(!TW.water(g)); go(g, 4); assert.equal(g.said.filter((m) => m.startsWith('수도가 끊겼다')).length, 1); });
test('전기가 나가면 가로등과 방 등이 함께 꺼진다', () => { const g = mk(); g.p.x = g.world.spawn.x; g.inB = 0; g.t = 22; assert.ok(TW.roomLight(g)); const on = g.lights().length; g.town.p = 0; assert.equal(TW.roomLight(g), null); assert.ok(g.lights().length < on); });
test('집 경보: 들어가면 한 번 울려 놈들을 부르고, 전기가 없으면 조용하다', () => {
  const g = mk(), b = g.world.buildings.find((v) => TW.guarded(g, v)); assert.ok(b); const cx = b.x + b.w / 2, cy = b.y + b.h / 2; g.zombie(cx + 18, cy, {}); TW.trip(g, b.i); assert.equal(g.sirens.length, 1); go(g, 0.2); assert.equal(g.zombies[0].st, 'investigate'); TW.trip(g, b.i); assert.equal(g.sirens.length, 1); go(g, TW.SIREN.house[1] + 1); assert.equal(g.sirens.length, 0);
  const h = mk(); h.town.p = 0; TW.trip(h, b.i); assert.equal(h.sirens.length, 0); const o = mk(), w = o.world.wins.find((v) => v.b === b.i && !v.st); if (w) { MV.breakWin(o, w); assert.equal(o.sirens.length, 1); }
});
test('우리 집과 시작 지점 둘레에는 경보기가 없다', () => { for (let s = 1; s < 12; s++) { const g = mk(s); for (const b of g.world.buildings) if (TW.guarded(g, b)) assert.ok(!b.home && Math.hypot(b.x + b.w / 2 - g.world.spawn.x, b.y + b.h / 2 - g.world.spawn.y) > 26); } });
test('헬리콥터: 6~8일차에 와서 밖에 있으면 따라붙고, 안에 숨으면 멀어진다', () => {
  const [h] = TW.heliDays(11, 20); assert.ok(h.d >= 6 && h.d <= 8); const run = (inside) => { const g = mk(11, h.t + 0.01); g.town.w = g.town.p = 999; const b = g.world.buildings[0]; if (inside) Object.assign(g.p, { x: g.world.spawn.x, y: g.world.spawn.y }); else Object.assign(g.p, { x: 60, y: 81 }); assert.ok(b); let near = 0, n = 0; for (let i = 0; i < 1500; i++) { g.step(0.05, IDLE); g.zombies = []; if (i > 500 && g.heli) { n++; near += Math.hypot(g.heli.x - g.p.x, g.heli.y - g.p.y) < 16; } } return [near / n, g]; };
  const [out, g] = run(false), [ins] = run(true); assert.ok(out > 0.85, `${out}`); assert.ok(ins < 0.5, `${ins}`); go(g, 60); assert.equal(g.heli, null); go(g, 10); assert.equal(g.heli, null);
});
test('먼 총소리는 놈들을 그쪽으로 끌고 간다', () => { let d = 3; while (TW.shotAt(11, d) === null) d++; const g = mk(11, TW.shotAt(11, d) - 0.01); g.town.sd = d - 1; g.town.bd = d; for (let i = 0; i < 36; i++) g.zombie(10 + (i % 6) * 20, 10 + ((i / 6) | 0) * 20, { st: 'idle', t: 99 }); go(g, 1); assert.ok(g.heard.includes('farshot')); assert.ok(g.zombies.some((z) => z.st === 'investigate')); });
test('긴급방송이 말한 일은 그 시각에 반드시 일어난다', () => {
  for (const seed of [3, 11, 29]) { const g = mk(seed, 80); for (; g.t < 220; g.t += 24) for (const v of TW.bulletin(g)) { const d = Math.floor(v.t / 24) + 1; if (v.m.startsWith('수돗물')) assert.equal(v.t, g.town.w); else if (v.m.startsWith('전기')) assert.equal(v.t, g.town.p); else if (v.m.startsWith('군 헬')) assert.ok(TW.heliDays(seed, 20).some((h) => h.t === v.t)); else assert.ok(plan(seed, d).some((k) => ({ red: '대', fog: '짙', supply: '구' })[k] === v.m[0]), v.m); } }
});
test('라디오: 우리 집 거실에 하나 있고, 가지고 있으면 아침마다 스스로 알려 준다', () => { const g = mk(); assert.ok(g.world.containers.some((c) => c.b === 0 && c.items.some((i) => i.id === 'radio'))); g.give({ id: 'radio', n: 1 }); g.use(g.p.inv.find((i) => i.id === 'radio')); assert.ok(g.said.some((m) => m.startsWith('긴급방송'))); const day = Math.floor(g.town.w / 24) + 1; g.t = (day - 1) * 24 + 7.1; g.town.w = (day - 1) * 24 + 12; g.town.bd = day - 1; g.said.length = 0; go(g, 8); assert.ok(g.said.some((m) => m.startsWith('긴급방송') && m.includes('수돗물')), g.said.join()); });
test('저장: 끊긴 시각과 울린 경보가 이어지고, 옛 저장은 예전 날짜를 지킨다', () => { const g = mk(); g.town.al.push(5); const s = copy(g.save()), h = new Game({ save: s }); assert.deepEqual(h.town, g.town); delete s.tw; s.t = 100; const o = new Game({ save: s }); assert.equal(TW.water(o), false); assert.equal(TW.power(o), true); o.t = 145; assert.equal(TW.power(o), false); });
