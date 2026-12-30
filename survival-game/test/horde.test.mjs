import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, IDLE } from '../public/js/game.js';
import * as ZB from '../public/js/horde.js';
import * as HM from '../public/js/home.js';
import * as MV from '../public/js/moves.js';

const mk = (t = 12, seed = 11) => { const said = [], heard = [], g = new Game({ seed, on: (k, d) => { if (k === 'toast') said.push(d.m); if (k === 'sfx') heard.push(d.name); } }); g.zombies = []; g.god = true; g.t = t; g.town.w = g.town.p = 0; Object.assign(g.town, { wo: 1, po: 1 }); g.rain = g.rainTo = 0; g.cyc = Math.floor(t / 5); g.said = said; g.heard = heard; return g; };
const go = (g, sec, f) => { for (let i = 0; i < sec / 0.04; i++) { g.step(0.04, IDLE); if (f?.(i)) return i * 0.04; } return sec; };
/** 양쪽이 트인 울타리: 플레이어는 아래, 놈은 위 */
const atFence = (g) => { const w = g.world; for (const [d, a, b0, b1] of w.fences) if (d === 'h') for (let x = b0 + 2; x < b1 - 2; x++) if ([-3, -2, -1, 0, 1, 2, 3].every((k) => !w.overlaps(x + 0.5, a + 0.5 + k, 0.4)) && w.hoppable('h', x, a)) return { x: x + 0.5, y: a }; assert.fail('울타리 없음'); };
const home = (g) => { Object.assign(g.p, g.world.spawn); g.inB = 0; };

test('울타리: 쫓는 놈이 넘어오고, 넘는 동안은 공격하지 못하며, 대개 고꾸라진다', () => {
  let fell = 0, n = 0; for (let s = 0; s < 14; s++) { const g = mk(12, 20 + s), q = atFence(g); Object.assign(g.p, { x: q.x, y: q.y + 2.6 }); const z = g.zombie(q.x, q.y - 1.6, { st: 'chase', lost: 9, a: 1.57, spd: 1.6, hp: 400 }); let hop = 0, top = 0; go(g, 9, () => { z.lost = 9; if (z.hop) { hop = 1; top = Math.max(top, z.hopZ ?? 0); assert.ok(z.atkT <= 0); } return hop && !z.hop; }); assert.ok(hop && z.y > q.y, `${s}`); assert.ok(top > 0.6); n++; fell += z.down > 0; } assert.ok(fell / n > 0.3 && fell / n < 0.95, `${fell}/${n}`);
});
test('넘는 중에 맞으면 넘기가 끊긴다', () => { const g = mk(), q = atFence(g); Object.assign(g.p, { x: q.x, y: q.y + 2.6 }); const z = g.zombie(q.x, q.y - 0.5, { st: 'chase', lost: 9, a: 1.57, hp: 400 }); go(g, 6, () => z.hop); assert.ok(z.hop); g.knock(z); go(g, 0.1); assert.equal(z.hop, null); assert.equal(z.hopZ, 0); });
test('창문: 무리는 막지 않은 창을 깨고 넘어오고, 판자가 있으면 판자부터 부순다', () => {
  const run = (boards) => { const g = mk(60); home(g); for (const d of g.world.doors) if (d.b === 0 && d.ext) { d.boards = 4; d.bhp = 800; } for (const w of g.world.wins) if (w.b === 0) { w.boards = boards; w.bhp = boards * 200; } const b = g.world.buildings[0]; for (let i = 0; i < 6; i++) { const s = g.freeSpot((x, y) => g.world.buildingAt(x, y) < 0 && Math.hypot(x - b.x - 4, y - b.y - 4) < 14 && Math.hypot(x - b.x - 4, y - b.y - 4) > 6, 900); g.zombie(...s, { st: 'horde', horde: true, lost: 0 }); } g.hordeDay = 9; return [go(g, 70, () => g.zombies.some((z) => g.world.buildingAt(z.x, z.y) === 0)), g]; };
  const [t, g] = run(0); assert.ok(t < 60, `${t}`); assert.ok(g.world.wins.some((w) => w.b === 0 && w.st === 2)); const [t2] = run(3); assert.ok(t2 >= 70, `${t2}`);
});
test('두드리기: 집으로 숨으면 문이나 창을 두드려 보다가 조용하면 떠난다', () => {
  const g = mk(), v = g.world.doors.find((d) => d.b === 0 && d.ext && d.side === 's'); home(g); let knocked = 0, idle = 0; for (let k = 0; k < 8 && !knocked; k++) { g.zombies = []; const z = g.zombie(v.cx, v.cy + 0.9, { st: 'investigate', lost: 1, tx: v.cx, ty: v.cy + 0.6, a: -1.57 }); go(g, 3); if (z.st === 'knock') { knocked = 1; go(g, 14); idle = z.st !== 'knock'; } } assert.ok(knocked && idle); assert.ok(g.heard.includes('knock')); assert.ok(!v.broken);
});
test('무리: 어슬렁거리던 놈들이 시간이 지나면 뭉친다', () => {
  const g = mk(); home(g); for (let i = 0; i < 26; i++) { const s = g.freeSpot((x, y) => g.world.buildingAt(x, y) < 0 && x > 70 && y > 40 && y < 80, 900); if (s) g.zombie(...s); } const near = () => { let s = 0; for (const z of g.zombies) s += Math.min(...g.zombies.filter((o) => o !== z).map((o) => Math.hypot(o.x - z.x, o.y - z.y))); return s / g.zombies.length; }; const a = near(); go(g, 60); assert.ok(near() < a * 0.8, `${a} → ${near()}`); for (const z of g.zombies) assert.ok(g.zombies.filter((o) => o.boss === z).length <= ZB.HERD);
});
test('귀: 벽 너머의 작은 소리는 덜 들리고 큰 소리는 그대로다', () => { const g = mk(); home(g); const p = g.p, b = g.world.buildings[0], z = g.zombie(b.x - 5, p.y, { st: 'idle', t: 99 }), d = Math.hypot(z.x - p.x, z.y - p.y); assert.equal(ZB.hears(g, z, p.x, p.y, d, d * 1.1), false); assert.equal(ZB.hears(g, z, p.x, p.y, d, d * 1.1, true), true); assert.equal(ZB.hears(g, z, p.x, p.y, d, d * 1.5), true); });
test('눈: 몸을 낮추면 담이 가려 준다', () => { const run = (sneak) => { const g = mk(), q = atFence(g); Object.assign(g.p, { x: q.x, y: q.y + 1 }); const z = g.zombie(q.x, q.y - 2.2, { st: 'idle', t: 99, a: 1.57, stun: 0 }); for (let i = 0; i < 40; i++) g.step(0.05, { ...IDLE, sneak }); return z.st; }; assert.equal(run(true), 'idle'); assert.equal(run(false), 'chase'); });
test('시체: 끌어 옮기고, 끄는 동안은 느리고 싸울 수 없다', () => { const g = mk(), p = g.p; g.world.furniture = []; Object.assign(p, { x: 72, y: 81, a: 0, stam: 100 }); g.killZombie(g.zombie(72.6, 81), 0); const c = g.corpses[0]; c.searched = true; c.items = []; const t = g.target(); assert.equal(t.type, 'corpse'); assert.equal(HM.alts(g, t)[0][0], '시체 끌기'); HM.alt(g, 0); assert.equal(p.drag, c); const x = c.x; for (let i = 0; i < 60; i++) g.step(0.05, { ...IDLE, mx: 1, run: true }); assert.ok(c.x > x + 0.8 && p.speed < 1.4, `${c.x - x} ${p.speed}`); g.attack(); assert.equal(p.drag, null); assert.equal(p.swing, null); });
test('시체 태우기: 연료 한 통으로 둘레의 시체를 함께 없앤다. 집 안에서는 안 된다', () => { const g = mk(), p = g.p; Object.assign(p, { x: 60, y: 81, a: 0 }); for (const d of [0.6, 1.4, 2, 9]) g.killZombie(g.zombie(60 + d, 81), 0); g.p.inv = [{ id: 'fuel', n: 1 }]; const c = g.corpses[0]; g.inB = -1; ZB.burn(g, c); go(g, 3); assert.equal(g.count('fuel'), 0); assert.equal(g.pyres.length, 1); assert.ok(g.lights().some((l) => l.x === c.x)); go(g, ZB.BURN.T + 1); assert.equal(g.corpses.length, 1); g.inB = 0; g.p.inv = [{ id: 'fuel', n: 1 }]; ZB.burn(g, g.corpses[0]); assert.equal(p.act, null); });
test('두드리는 놈은 제가 낸 소리에 다시 끌리지 않고, 큰 소리에는 돌아선다', () => { const g = mk(), z = g.zombie(60, 81, { st: 'knock', t: 9 }); g.noise(60.5, 81, 5, 0.25); assert.equal(z.st, 'knock'); g.noise(66, 81, 15); assert.equal(z.st, 'investigate'); });
