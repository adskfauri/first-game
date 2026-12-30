import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, IDLE } from '../public/js/game.js';
import * as MV from '../public/js/moves.js';
import * as LP from '../public/js/longplay.js';

const DT = 1 / 60, copy = (v) => JSON.parse(JSON.stringify(v));
const mk = (weapon) => { const g = new Game({ seed: 11 }); g.zombies = []; g.inB = -1; Object.assign(g.p, { x: 60, y: 81, a: 0, stam: 100 }); if (weapon) { g.p.inv.push({ id: weapon, n: 1, dur: 90, mag: 5 }); g.p.weapon = g.p.inv[0]; } return g; };
const go = (g, sec, inp) => { for (let i = 0; i < sec / DT; i++) g.step(DT, { ...IDLE, ...(typeof inp === 'function' ? inp(g) : inp) }); };
/** 앞뒤로 설 자리가 있는 울타리 한 칸과 그 앞에 선 플레이어 */
const atFence = () => { const g = mk('bat'), w = g.world; for (const [d, a, b0, b1] of w.fences) for (let i = b0; i < b1; i++) { const px = d === 'h' ? i + 0.5 : a - 0.5, py = d === 'h' ? a - 0.5 : i + 0.5; if (!w.overlaps(px, py, 0.27) && w.over(d, d === 'h' ? i : a, d === 'h' ? a : i, px, py)) { Object.assign(g.p, { x: px, y: py, a: d === 'h' ? 1.57 : 0 }); return { g, d, a }; } } assert.fail('울타리 없음'); };
const atWin = (st, seed = 11) => { const g = mk('bat'), w = g.world; g.seed = seed; for (const v of w.wins) for (const s of [-0.5, 0.5]) { const px = v.d === 'h' ? v.cx : v.x + s, py = v.d === 'h' ? v.y + s : v.cy; if (w.buildingAt(px, py) >= 0 || w.overlaps(px, py, 0.27)) continue; const was = v.st; v.st = 1; const ok = w.over(v.d, v.x, v.y, px, py); v.st = was; if (!ok) continue; v.st = st; Object.assign(g.p, { x: px, y: py, a: Math.atan2(v.cy - py, v.cx - px) }); return { g, v }; } assert.fail('창문 없음'); };

test('밟기: 넘어진 놈만 앞에 있으면 무기를 아끼고 밟는다. 서 있는 놈이 가까우면 무기를 쓴다', () => {
  const g = mk('bat'), p = g.p; g.zombie(p.x + 0.7, p.y, { hp: 300, st: 'x' }); const z = g.zombies[0]; z.down = z.downT = 3; g.attack(); assert.equal(p.swing.d, MV.STOMP); const dur = p.weapon.dur; go(g, 0.7); assert.ok(z.hp < 260 && z.hp > 170, `${z.hp}`); assert.equal(p.weapon.dur, dur); assert.ok(z.down > 0);
  go(g, 0.5); z.down = 3; g.zombie(p.x + 1.1, p.y + 0.3, { hp: 300, st: 'x' }); g.attack(); assert.notEqual(p.swing.d, MV.STOMP);
});
test('맨손으로도 넘어뜨리고 밟아 처치할 수 있다', () => { const g = mk(), p = g.p; g.zombie(p.x + 0.7, p.y, { hp: 80, st: 'x', stun: 9 }); g.knock(g.zombies[0]); g.zombies[0].down = 9; for (let i = 0; i < 4 && g.zombies.length; i++) { g.attack(); go(g, 1); } assert.equal(g.zombies.length, 0); });
test('무기 끝 거리(사거리의 66~90%)가 몸에 붙은 거리보다 30% 넘게 아프다', () => { const hit = (d) => { let s = 0; for (let k = 0; k < 60; k++) { const g = hit.g ??= mk('baton'), p = g.p; g.zombies = []; Object.assign(p, { stam: 100, a: 0 }); g.zombie(p.x + d, p.y, { st: 'x', hp: 999, stun: 30 }); const z = g.zombies[0]; p.swing = { t: 0, T: 1, hit: true }; p.weapon.dur = 90; g.melee(g.weaponDef()); s += 999 - z.hp; } return s / 60; }; const near = hit(0.75), tip = hit(1.15); assert.ok(tip > near * 1.2, `${near} ${tip}`); });
test('겨눈 채 뒷걸음질하면 적을 보면서 물러난다', () => { const g = mk('bat'), p = g.p, x = p.x; go(g, 1.5, () => ({ mx: -1, aim: { x: p.x + 3, y: p.y } })); assert.ok(p.x < x - 1.2, `${x - p.x}`); assert.ok(Math.cos(p.a) > 0.95); });
test('울타리: 다가가 E를 누르면 넘고, 그동안 순간이동하지 않는다', () => {
  const { g, d } = atFence(), p = g.p, k = d === 'h' ? 'y' : 'x', from = p[k]; assert.equal(g.target()?.type, 'fence'); g.interact(); assert.ok(p.hop); let was = p[k], top = 0; while (p.hop) { g.step(DT, IDLE); assert.ok(Math.abs(p[k] - was) < 0.05); was = p[k]; top = Math.max(top, p.hopZ); } assert.ok(p[k] > from + 0.7 && top > 0.8 && p.hopZ === 0); assert.equal(g.world.overlaps(p.x, p.y, 0.26), false);
});
test('울타리 너머로 긴 무기가 닿고, 놈은 길을 돌아온다', () => { const { g, d } = atFence(), p = g.p; const zx = p.x + (d === 'h' ? 0 : 1.3), zy = p.y + (d === 'h' ? 1.3 : 0); g.zombie(zx, zy, { hp: 200, st: 'x' }); p.swing = { t: 0, T: 1, hit: true }; g.melee(g.weaponDef()); assert.ok(g.zombies[0].hp < 200); });
test('창문: 닫힌 창은 막고, 열면 넘을 수 있고, 깨면 크게 소리가 난다', () => {
  const { g, v } = atWin(0), p = g.p; assert.equal(g.world.los(p.x, p.y, 2 * v.cx - p.x, 2 * v.cy - p.y, 2), false); assert.equal(g.target()?.label, '창문 열기'); g.interact(); assert.equal(v.st, 1); assert.equal(g.world.los(p.x, p.y, 2 * v.cx - p.x, 2 * v.cy - p.y, 2), true); g.interact(); assert.ok(p.hop); go(g, 2); assert.equal(g.inB, v.b);
  const b = atWin(0); b.g.melee(b.g.weaponDef()); assert.equal(b.v.st, 2); assert.ok(b.g.lastNoise.r >= MV.WIN_NOISE);
});
test('깨진 창을 맨손으로 넘으면 가끔 베인다. 장갑이 줄인다', () => { const cut = (glove) => { let n = 0; const { g, v } = atWin(2), at = [g.p.x, g.p.y]; for (let i = 0; i < 200; i++) { Object.assign(g.p, { x: at[0], y: at[1], hop: null, trip: 0, wounds: [], wear: glove ? { hand: { id: 'gloves', n: 1, dur: 100 } } : {}, stam: 100, hp: 100, act: null }); MV.hop(g, v); for (let k = 0; k < 40 && g.p.hop; k++) MV.hopping(g, 0.05); n += g.p.wounds.length; } return n / 200; }; const a = cut(false), b = cut(true); assert.ok(a > 0.25 && a < 0.55 && b < a * 0.75, `${a} ${b}`); });
test('무겁고 지치면 넘다가 넘어질 확률이 커지고, 넘어지면 잠시 못 움직인다', () => { const odds = (f) => { const { g } = atFence(); f(g); MV.hop(g, MV.fenceAt(g)); return g.p.hop.odds; }; assert.ok(odds((g) => { g.p.stam = 3; g.p.inv.push({ id: 'plank', n: 15 }); }) > odds(() => {}) + 0.3); const g = mk(); g.p.trip = 1.1; const x = g.p.x; go(g, 0.8, { mx: 1 }); assert.ok(Math.abs(g.p.x - x) < 0.05); assert.ok(g.p.fall > 0.5); go(g, 1, { mx: 1 }); assert.equal(g.p.fall, 0); assert.ok(g.p.x > x + 0.5); });
test('부르기: 은신 중에는 가까운 놈만 온다', () => { const n = (sneak) => { const g = mk(), p = g.p; p.sneak = sneak; for (const d of [4, 6, 10, 14, 25]) g.zombie(p.x + d, p.y, { a: 0 }); MV.call(g); return g.zombies.filter((z) => z.st === 'investigate').length; }; assert.equal(n(true), 2); assert.equal(n(false), 4); });
test('저장: 열고 깬 창문이 이어지고, 창문이 없던 옛 저장도 읽는다', () => { const { g, v } = atWin(0); MV.openWin(g, v); const w2 = g.world.wins.find((w) => !w.st && w !== v); MV.breakWin(g, w2); const s = copy(g.save()), h = new Game({ save: s }); assert.equal(h.world.wins[v.i].st, 1); assert.equal(h.world.wins[w2.i].st, 2); delete s.wn; const o = new Game({ save: s }); assert.equal(o.world.wins[v.i].st, 0); });
