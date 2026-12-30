import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../public/js/game.js';
import * as WT from '../public/js/wet.js';

const mk = (t) => { const g = new Game({ seed: 11 }); g.zombies = []; g.t = t; g.town.w = g.town.p = 999; g.town.off = []; return g; };
test('배율: 범위를 넘지 않고, 휠은 위로 굴리면 커지며 이상한 값은 무시한다', () => {
  let z = 1; for (let i = 0; i < 40; i++) z = WT.zoomBy(z, WT.wheel(-100)); assert.equal(z, WT.ZOOM[1]); for (let i = 0; i < 40; i++) z = WT.zoomBy(z, WT.wheel(100)); assert.equal(z, WT.ZOOM[0]); assert.equal(WT.zoomBy(1, NaN), 1); assert.equal(WT.zoomBy(1, 0), 1); assert.ok(Math.abs(WT.wheel(3, 1) - WT.wheel(99)) < 1e-9); assert.ok(Math.abs(WT.wheel(-100) * WT.wheel(100) - 1) < 1e-9);
});
test('빗방울: 화면이 움직여도 땅의 같은 자리에 떨어지고, 화면을 고르게 덮는다', () => {
  let same = 0; const q = [0, 0, 0, 0]; for (let i = 0; i < 400; i++) { const a = WT.drop(i, 50, 60, 60, 24), b = WT.drop(i, 50, 61, 60.5, 24); if (Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6) same++; assert.ok(Math.abs(a.x - 60) <= 12 && Math.abs(a.y - 60) <= 12 && a.z >= 0 && a.z <= WT.FALL); assert.equal(a.hit >= 0, a.f > WT.LAND); q[(a.x > 60) * 2 + (a.y > 60)]++; } assert.ok(same > 340, `${same}`); assert.ok(Math.min(...q) > 60, q.join());
});
test('불빛: 밤에 전기가 있을 때만 켜지고, 단전되면 꺼진다. 우리 집은 제 불만 쓴다', () => {
  const g = mk(22), n = () => g.world.wins.filter((w) => WT.winGlow(g, w) > 0).length, on = n(); assert.ok(on > 8 && on < g.world.wins.length * 0.6, `${on}/${g.world.wins.length}`); assert.ok(g.world.wins.every((w) => w.b !== 0 || !WT.winGlow(g, w))); const b = g.world.buildings.find((v) => v.sign === 1); assert.ok(WT.signGlow(g, b) > 0.9); g.t = 12; assert.equal(n(), 0); assert.equal(WT.signGlow(g, b), 0); g.t = 22; g.town.p = 0; assert.equal(n(), 0); assert.deepEqual(WT.spill(g, 90, 78, 40), []);
});
test('불빛: 깨진 창은 꺼지고 커튼과 판자는 가린다', () => { const g = mk(22), w = g.world.wins.find((v) => WT.winGlow(g, v) > 0.9); w.cur = 2; assert.ok(WT.winGlow(g, w) < 0.4); w.cur = 0; w.boards = 2; assert.ok(WT.winGlow(g, w) < 0.6); w.boards = 0; w.st = 2; assert.equal(WT.winGlow(g, w), 0); });
test('새는 빛은 건물 밖에 놓이고 가까운 것부터 나온다', () => { const g = mk(22), L = WT.spill(g, 70, 78, 22); assert.ok(L.length); for (const l of L) assert.ok(g.world.buildingAt(l.x, l.y) < 0, `${l.x},${l.y}`); for (let i = 1; i < L.length; i++) assert.ok(L[i].d >= L[i - 1].d); assert.ok(WT.spill(g, 70, 78, 22, () => true).length > L.length || !L.some((l) => l.z === 1.5)); });
