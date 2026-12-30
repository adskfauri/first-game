import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, IDLE } from '../public/js/game.js';
import { ITEMS } from '../public/js/items.js';
import { pose, handMatrix, HIT, NB } from '../public/js/human.js';
import { Pace, STEPS } from '../public/js/pace.js';

const DT = 1 / 60, diff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
/** 사방이 트인 자리에 선 플레이어 */
const mk = (weapon) => {
  const g = new Game({ seed: 11 }), w = g.world; g.zombies = []; let at = null; for (let y = 12; y < 108 && !at; y++) for (let x = 12; x < 108 && !at; x++) { let ok = true; for (let i = -6; i <= 6 && ok; i++) for (let j = -6; j <= 6 && ok; j++) ok = !w.overlaps(x + i, y + j, 0.5); if (ok) at = [x, y]; }
  Object.assign(g.p, { x: at[0], y: at[1], a: 0, stam: 100 }); if (weapon) { g.give({ id: weapon, n: 1, dur: 90 }); g.p.weapon = g.p.inv.find((i) => i.id === weapon); } else g.p.weapon = null; return g;
};
const go = (g, sec, inp) => { for (let i = 0; i < Math.round(sec / DT); i++) g.step(DT, { ...IDLE, ...inp }); };

test('마우스만 움직여서는 몸이 돌지 않고 고개만 따라간다', () => { const g = mk('bat'), p = g.p; go(g, 1, { look: { x: p.x + 1, y: p.y + 4 } }); assert.equal(p.a, 0); assert.ok(p.look > 0.3); });
test('몸은 정해진 빠르기 안에서만 돈다', () => {
  for (const inp of [{ mx: -1 }, { mx: -1, run: true }, { aim: 1 }]) { const g = mk('bat'), p = g.p; if (inp.aim) inp.aim = { x: p.x - 5, y: p.y + 0.5 }; let was = p.a, top = 0, t = 0; while (diff(p.a, Math.PI) > 0.2 && t < 2) { g.step(DT, { ...IDLE, ...inp }); top = Math.max(top, diff(p.a, was) / DT); was = p.a; t += DT; } assert.ok(top < 9, `${top.toFixed(1)}rad/s`); assert.ok(t > 0.3 && t < 1, `${t.toFixed(2)}초`); }
});
test('서서히 빨라지고, 달리다 멈추면 미끄러지지 않을 만큼 나아가 선다', () => {
  const g = mk(), p = g.p; g.step(DT, { ...IDLE, mx: 1 }); assert.ok(Math.hypot(p.vx, p.vy) < 0.3); go(g, 0.5, { mx: 1 }); assert.ok(Math.abs(p.vx - 2.15) < 0.05); go(g, 0.8, { mx: 1, run: true }); assert.ok(p.vx > 4.2); assert.equal(p.leanF > -0.2, true);
  const x = p.x; go(g, 0.1, {}); assert.ok(p.leanF < -0.2, '멈출 때 몸이 뒤로 버틴다'); go(g, 0.6, {}); assert.ok(p.x - x > 0.3 && p.x - x < 1, `${(p.x - x).toFixed(2)}m`); assert.ok(p.speed < 0.05 && p.go < 0.1);
});
test('겨눈 채로 뒷걸음은 앞걸음보다 느리다', () => { const v = [1, -1].map((s) => { const g = mk('bat'), p = g.p; for (let i = 0; i < 60; i++) g.step(DT, { ...IDLE, mx: s, aim: { x: p.x + 5, y: p.y } }); return Math.abs(p.vx); }); assert.ok(v[0] < 1.8 && v[1] < v[0] * 0.75, v.join(' ')); });
test('등 뒤를 클릭하면 먼저 돌아선 다음 휘두르고, 휘두르는 동안 방향이 바뀌지 않는다', () => {
  const g = mk('bat'), p = g.p, aim = { x: p.x - 5, y: p.y + 0.3 }; g.step(DT, { ...IDLE, aim, attack: true }); assert.equal(p.swing, null); let t = 0; while (!p.swing && t < 1) { g.step(DT, { ...IDLE, aim, attack: true }); t += DT; }
  assert.ok(t > 0.2 && t < 0.8, `${t.toFixed(2)}초`); assert.ok(diff(p.a, Math.PI) < 0.45); while (p.swing.t < p.swing.T * 0.3) g.step(DT, { ...IDLE, aim }); const a = p.a; while (p.swing) { g.step(DT, { ...IDLE, aim: { x: p.x + 5, y: p.y } }); if (p.swing) assert.equal(p.a, a); }
});
test('맞는 순간 무기 끝이 앞을 향하고 디딘 발은 움직이지 않는다', () => {
  const o = Array.from({ length: NB }, () => new Float32Array(16)), c = (id, q) => pose({ x: 0, y: 0, z: 0, a: 0, phase: 1.5, speed: 0, go: 0, time: 1, weapon: 'melee', stance: 1, two: ITEMS[id].two, style: ITEMS[id].style, swing: q }, o);
  for (const id of ['bat', 'axe', 'knife', 'hammer', 'spear', 'crowbar']) { c(id, HIT); const m = handMatrix(o, false, false); assert.ok(m[0] > 0.8, `${id} 끝 ${m[0].toFixed(2)}`); assert.ok(m[12] > 0.45, `${id} 손 ${m[12].toFixed(2)}`); c(id, 0.02); const f = o[13].slice(12, 15); for (let q = 0.05; q < 1; q += 0.05) { c(id, q); const d = Math.hypot(...f.map((v, i) => v - o[13][12 + i])); assert.ok(d < 0.09, `${id} ${q.toFixed(2)} 뒷발 ${d.toFixed(3)}`); } }
});
test('거리 감각: 적정 거리가 가장 아프고, 끝에 스치거나 너무 붙으면 약하다', () => {
  const hit = (d) => { let s = 0; for (let k = 0; k < 40; k++) { const g = mk('bat'), p = g.p; g.zombie(p.x + d, p.y, { st: 'x', hp: 999, stun: 30, a: 3.1 }); const z = g.zombies[0]; g.p.swing = { t: 0, T: 1, hit: true, d: g.weaponDef() }; g.melee(g.weaponDef()); s += 999 - z.hp; } return s / 40; };
  const near = hit(0.5), best = hit(1.2), tip = hit(1.75), out = hit(2.3); assert.ok(best > near * 1.3 && best > tip * 1.6 && out === 0, [near, best, tip, out].map((v) => v.toFixed(0)).join(' '));
});
test('넘어진 좀비는 공격하지 못하고 잠시 뒤 일어난다', () => { const g = mk('bat'), p = g.p; g.zombie(p.x + 0.8, p.y, { st: 'chase', a: 3.1, hp: 200 }); const z = g.zombies[0]; g.knock(z); assert.ok(z.down > 1.9); go(g, 1, {}); assert.equal(p.hp, 100); assert.ok(g.fallen(z) > 0.95); go(g, 2.2, {}); assert.equal(g.fallen(z), 0); });
test('밀치기: 뒤에 붙은 좀비 쪽으로 돌아서며 밀고, 방향에 따라 다른 확률로 넘어뜨린다', () => {
  const rate = (za, o = {}) => { let n = 0; for (let k = 0; k < 400; k++) { const g = rate.g ??= mk('bat'), p = g.p; Object.assign(p, { stam: o.stam ?? 100, shoveCd: 0, a: 0, grab: null }); g.zombies = []; g.xp = {}; g.zombie(p.x - 0.9, p.y, { st: 'chase', a: za, hp: 200, k: o.k, stun: o.stun ?? 0 }); g.shove(); if (g.zombies[0].down > 0) n++; } return n / 400; };
  const front = rate(0), back = rate(Math.PI), again = rate(0, { stun: 0.5 }), tired = rate(0, { stam: 20 }), brute = rate(0, { k: 'brute' });
  assert.ok(Math.abs(front - 0.45) < 0.08 && Math.abs(back - 0.8) < 0.08 && again > front + 0.1 && tired < front - 0.1 && brute < 0.2, [front, back, again, tired, brute].join(' '));
  const g = mk('bat'), p = g.p; g.zombie(p.x - 0.9, p.y, { st: 'x', a: 0, hp: 200, stun: 9 }); g.shove(); go(g, 0.3, {}); assert.ok(Math.cos(p.a) < -0.8, `방향 ${p.a.toFixed(2)}`);
});

const feed = (p, sec, f) => { let t = 0, i = 0; while (t < sec) { const r = f(p, i++); p.add(r, 0.002); t += r; } return p.lv; };
test('화질 조절: 주기를 지키면 그대로, 한 번 튄 것으로는 낮추지 않는다', () => { assert.equal(feed(new Pace(), 20, () => 1 / 60), 0); assert.equal(feed(new Pace(), 20, (_, i) => (i % 200 === 7 ? 0.08 : 1 / 60)), 0); });
test('화질 조절: 16과 33ms가 섞이면 3초 안에 낮추고, 가벼워지면 멈춘다', () => { const p = new Pace(); feed(p, 3, (_, i) => (i % 4 ? 1 / 60 : 1 / 30)); assert.ok(p.lv >= 1); const q = new Pace(), lv = feed(q, 60, (c, i) => (c.lv < 3 && i % 3 === 0 ? 1 / 30 : 1 / 60)); assert.ok(lv >= 2 && lv < STEPS.length - 1, String(lv)); });
test('화질 조절: 30fps로 묶인 기기에서는 화질을 떨어뜨리지 않는다', () => { const p = new Pace(); feed(p, 3, () => 1 / 60); feed(p, 25, () => 1 / 30); assert.equal(p.lv, 0); });
test('화질 조절: 계산이 느려 늦은 것은 화질 탓으로 보지 않는다', () => { const p = new Pace(); for (let i = 0; i < 600; i++) p.add(i % 3 ? 1 / 60 : 1 / 30, i % 3 ? 0.002 : 0.03); assert.equal(p.lv, 0); });
test('시간 간격: 떨림은 다듬고 전체 시간은 어긋나지 않는다', () => { const p = new Pace(); let a = 0, b = 0, lo = 1, hi = 0; for (let i = 0; i < 6000; i++) { const r = 1 / 60 + Math.sin(i * 1.7) * 0.0025; a += r; const d = p.dt(r); b += d; lo = Math.min(lo, d); hi = Math.max(hi, d); } assert.ok(Math.abs(a - b) < 0.02); assert.ok(hi - lo < 0.0032, `${(hi - lo) * 1000}ms`); });
