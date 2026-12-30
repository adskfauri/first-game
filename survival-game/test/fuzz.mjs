import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, IDLE } from '../public/js/game.js';

export const fuzz = (from, to) => test(`무작위 입력 시드 ${from}~${to} × 게임 30시간: 예외·NaN 없이 돌고 벽을 뚫지 않는다`, () => {
  for (let s = from; s <= to; s++) {
    const g = new Game({ seed: s }), r = g.r; g.god = 1; let inp = IDLE; for (let i = 0; i < 21600; i++) { if (i % 25 === 0) { const a = r() * 6.28; inp = { mx: Math.cos(a), my: Math.sin(a), run: r() < 0.4, sneak: r() < 0.2, aim: null, attack: r() < 0.3 }; if (r() < 0.4) g.interact(); if (r() < 0.05) g.shove(); if (r() < 0.05) g.hot(r.int(0, 4)); } const x = g.p.x, y = g.p.y; g.step(0.05, inp); if (Math.hypot(g.p.x - x, g.p.y - y) > 0.9) assert.fail('순간이동'); } while (g.p.hop) g.step(0.05, IDLE);
    assert.ok(Number.isFinite(g.p.x + g.p.y + g.p.stam + g.p.food)); assert.equal(g.world.overlaps(g.p.x, g.p.y, 0.24), false); assert.ok(g.zombies.every((z) => Number.isFinite(z.x + z.y)));
  }
});
