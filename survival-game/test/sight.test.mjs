import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../public/js/game.js';
import { Renderer } from '../public/js/render.js';

const mk = () => { const g = new Game({ seed: 11 }); g.zombies = []; return g; }, home = (g) => g.world.buildings[0];
const look = (g, x, y, o = {}) => { Object.assign(g.p, { x, y, speed: 1, ...o }); g.inB = g.world.buildingAt(x, y); return new Map([...Renderer.prototype.opened.call({ open: new Map() }, g, 0.1)].map(([i, v]) => [i, v.cut])); };

test('시야: 들어간 건물과, 나를 가로막은 건물은 지붕을 걷는다', () => {
  const g = mk(), b = home(g), mid = b.x + b.w / 2; assert.ok(look(g, g.world.spawn.x, g.world.spawn.y).has(0), '안'); assert.ok(look(g, mid, b.y - 1).has(0), '북쪽 뒤'); assert.ok(look(g, b.x - 1, b.y + b.h / 2).has(0), '서쪽 뒤');
  assert.ok(!look(g, mid, b.y - 5).has(0), '멀리 떨어진 뒤'); assert.ok(!look(g, mid, b.y + b.h + 4).has(0), '앞마당');
});
test('시야: 앞쪽에서는 열린 문 앞에서만 걷고, 닫힌 문을 지나칠 때는 그대로 둔다', () => {
  const g = mk(), d = g.world.doors.find((v) => v.b === 0 && v.side === 's'); d.open = false; assert.ok(!look(g, d.cx, d.cy + 1.2).has(0)); d.open = true; assert.ok(look(g, d.cx, d.cy + 1.2).get(0) > 2, '앞벽까지 낮춘다'); assert.ok(!look(g, d.cx, d.cy + 4).has(0));
});
test('시야: 건물을 따라 걸어도 지붕이 깜빡이지 않는다', () => {
  const g = mk(), b = home(g), R = { open: new Map() }; for (const y of [b.y - 1, b.y + b.h + 1]) { let n = 0, was = null; for (let x = b.x - 5; x < b.x + b.w + 5; x += 0.05) { Object.assign(g.p, { x, y, speed: 2.4 }); g.inB = g.world.buildingAt(x, y); const on = Renderer.prototype.opened.call(R, g, 0.02).has(0); if (was !== null && on !== was) n++; was = on; } assert.ok(n <= 2, `${n}번 바뀜`); }
});
