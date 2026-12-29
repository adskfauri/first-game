import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, IDLE, HOUR, NOISE, BOARD_HP } from '../public/js/game.js';

const mk = (on) => { const g = new Game({ seed: 11, on }); g.zombies = []; return g; };
const run = (g, sec, inp = IDLE) => { for (let i = 0; i < sec / 0.05 && !g.p.dead; i++) g.step(0.05, inp); };

test('소음 링 반경과 좀비 인지 반경이 같다', () => {
  const g = mk(); g.zombie(60 + 8.9, 81, { a: 0, st: 'idle', t: 99 }); g.zombie(60 - 9.1, 81, { a: 3.1, st: 'idle', t: 99 });
  g.noise(60, 81, NOISE.run); assert.equal(g.rings.at(-1).r, 9); assert.equal(g.zombies[0].st, 'investigate'); assert.equal(g.zombies[1].st, 'idle');
});
test('1일차 밤: 정찰 무리 4마리는 집에 들어오거나 문을 부수지 않는다', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const g = new Game({ seed }); g.zombies = []; g.t = 21.4; let n = 0; g.on = (t, d) => { if (t === 'toast' && /무리/.test(d.m)) n = g.zombies.length; }; run(g, HOUR * 8);
    assert.equal(n, 4); assert.equal(g.p.hp, 100); const home = g.world.doors.filter((d) => d.b === 0 && d.ext); assert.ok(home.every((d) => d.hp === 110 && !d.broken));
  }
});
test('첫 좀비는 골목에서 1:1: 반경 10m 안에 다른 야외 좀비가 없다', () => {
  for (let seed = 1; seed <= 20; seed++) { const g = new Game({ seed }), f = g.zombies.find((z) => z.first); assert.equal(g.zombies.filter((z) => z !== f && g.world.buildingAt(z.x, z.y) < 0 && Math.hypot(z.x - f.x, z.y - f.y) < 10 && Math.hypot(z.x - g.p.x, z.y - g.p.y) < 24).length, 0); assert.ok(!g.zombies.some((z) => g.world.buildingAt(z.x, z.y) === 0)); }
});
test('밤 무리는 닫힌 문으로 몰려와 바리케이드를 차례로 부순다 (피격 간격 0.4초 이상, 균열 단계 0→3)', () => {
  const g = mk(); g.god = 1; g.p.x = 54.5; g.p.y = 69; g.t = 24 * 2 + 22; g.hordeDay = 3; const d = g.world.doors.find((v) => v.b === 0 && v.side === 's'); d.boards = 2; d.bhp = 2 * BOARD_HP; const e = g.world.doors.find((v) => v.b === 0 && v.side === 'e'); e.boards = 4; e.bhp = 4 * BOARD_HP;
  for (let i = 0; i < 6; i++) g.zombie(53 + i * 0.7, 76, { st: 'horde', horde: true, lost: 0 }); let last = -9, gap = 9; const stages = new Set(), o = g.hitDoor.bind(g); g.hitDoor = (x, k) => { const r = o(x, k); if (r && x === d) { gap = Math.min(gap, g.now - last); last = g.now; stages.add(g.boardStage(d)); } return r; };
  let t = 0; while (!d.broken && t < 200) { run(g, 1); t++; } assert.ok(d.broken, '문이 뚫려야 한다'); assert.ok(gap >= 0.399, `최소 간격 ${gap}`); assert.deepEqual([...stages].sort(), [0, 1, 2, 3]); assert.ok(t > 30, `너무 빨리 뚫림 ${t}초`);
});
test('만피에서 한 번의 공격으로 죽지 않고, 체력 25 초과면 최소 8이 남는다', () => {
  const g = mk(); const z = g.zombie(g.p.x + 0.8, g.p.y); g.p.hp = 26; g.hurtPlayer(500, z); assert.equal(g.p.hp, 8); assert.equal(g.p.dead, false); g.hurtPlayer(500, z); assert.equal(g.p.hp, 8, '피격 직후 무적');
});
test('좀비 공격은 0.4초 이상 예고 동작 뒤에 들어온다', () => {
  const g = mk(); g.p.x = 60; g.p.y = 81; const z = g.zombie(60.8, 81); g.aggro(z); let t0 = null; for (let i = 0; i < 200 && g.p.hp === 100; i++) { g.step(0.05, IDLE); if (t0 === null && z.atkT > 0) t0 = g.now; } assert.ok(g.p.hp < 100 && g.now - t0 >= 0.39, `예고 ${(g.now - t0).toFixed(2)}초`);
});
test('피로는 이동속도에 영향이 없고 시야와 기력 회복만 줄인다', () => {
  const go = (f) => { const g = mk(); Object.assign(g.p, { x: 50, y: 81, fatigue: f, stam: 40 }); const x = g.p.x; run(g, 2, { ...IDLE, mx: 1 }); return [g.p.x - x, g.p.stam, g.light().viewR]; }; const a = go(0), b = go(99); assert.ok(Math.abs(a[0] - b[0]) < 0.01); assert.ok(b[1] < a[1]); assert.ok(b[2] < a[2]);
});
test('굶주림·탈수·출혈·감염이 각각 사망 원인으로 기록된다', () => {
  for (const [set, cause] of [[{ food: 0, hp: 1 }, 'starve'], [{ water: 0, hp: 1 }, 'thirst'], [{ bleed: 2, hp: 1 }, 'bleed'], [{ infect: 100, hp: 1 }, 'infect']]) { const g = mk(); Object.assign(g.p, set); run(g, 60); assert.equal(g.over?.cause, cause); }
});
test('저장 → 불러오기에서 상태가 유지된다', () => {
  const g = new Game({ seed: 9 }); g.give({ id: 'axe', n: 1, dur: 40 }); g.world.doors[0].boards = 2; g.world.doors[0].bhp = 370; g.world.containers[3].searched = true; g.world.containers[3].items = []; const h = new Game({ save: JSON.parse(JSON.stringify(g.save())) }); assert.equal(h.p.weapon.id, 'axe'); assert.equal(h.world.doors[0].boards, 2); assert.equal(h.world.containers[3].searched, true); assert.equal(h.zombies.length, g.zombies.length); assert.equal(h.seed, g.seed); assert.deepEqual(h.world.containers[9].items, g.world.containers[9].items);
});
