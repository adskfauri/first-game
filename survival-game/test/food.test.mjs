import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, IDLE } from '../public/js/game.js';
import { RECIPES, ITEMS, makeItem } from '../public/js/items.js';
import * as FD from '../public/js/food.js';
import * as HM from '../public/js/home.js';
import * as WD from '../public/js/wounds.js';

const mk = (t = 12) => { const said = [], ev = [], g = new Game({ seed: 11, on: (k, d) => { if (k === 'toast') said.push(d.m); ev.push(k); } }); g.zombies = []; g.t = t; g.town.w = g.town.p = 999; Object.assign(g.p, g.world.spawn, { food: 40, water: 80 }); g.inB = 0; g.said = said; g.ev = ev; return g; };
const go = (g, sec) => { for (let i = 0; i < sec / 0.05; i++) g.step(0.05, IDLE); };
const rc = (id) => RECIPES.find((r) => r.id === id);
const atStove = (g) => { const f = g.world.furniture.find((v) => v.kind === 'stove' && v.b === 0); for (let a = 0; a < 6.28; a += 0.2) { const x = f.cx + Math.cos(a) * 0.95, y = f.cy + Math.sin(a) * 0.95; if (!g.world.overlaps(x, y, 0.27) && g.world.buildingAt(x, y) === 0) { Object.assign(g.p, { x, y, a: a + Math.PI }); return f; } } assert.fail('자리 없음'); };

test('신선도에 따라 배부름이 줄고, 썩은 것은 대개 탈이 난다', () => { const fill = (a) => { const g = mk(); let sick = 0; for (let i = 0; i < 60; i++) { g.p.food = 20; g.p.sick = 0; g.p.inv = [{ id: 'bread', n: 1, a }]; g.consume('bread'); sick += g.p.sick > 0; } return [g.p.food - 20, sick / 60]; }; const [f, s] = fill(0), [f1] = fill(40), [f2, s2] = fill(80); assert.ok(f > f1 && f1 > f2 && f2 > 0, `${f} ${f1} ${f2}`); assert.equal(s, 0); assert.ok(s2 > 0.7); });
test('날고기는 자주 탈이 나고 구우면 안전하며 더 배부르다', () => { const g = mk(); let n = 0; for (let i = 0; i < 100; i++) { g.p.sick = 0; g.p.inv = [makeItem('meat')]; g.consume('meat'); n += g.p.sick > 0; } assert.ok(n > 40 && n < 80, `${n}`); n = 0; for (let i = 0; i < 50; i++) { g.p.sick = 0; g.p.inv = [makeItem('steak')]; g.consume('steak'); n += g.p.sick > 0; } assert.equal(n, 0); assert.ok(ITEMS.steak.food > ITEMS.meat.food * 2); });
test('요리: 전기가 들어오는 가스레인지나 드럼통 불 앞에서만 되고, 썩은 재료는 못 쓴다', () => {
  const g = mk(); g.p.inv = [makeItem('meat')]; assert.equal(g.canCraft(rc('steak')), false); atStove(g); assert.equal(g.canCraft(rc('steak')), true); g.craft(rc('steak')); go(g, 3.6); assert.equal(g.count('steak'), 1); g.p.inv = [{ id: 'meat', n: 1, a: 40 }]; assert.equal(g.canCraft(rc('steak')), false);
  g.p.inv = [makeItem('meat')]; g.town.p = 0; assert.equal(g.canCraft(rc('steak')), false); g.town.go = 1; g.town.gf = 5; assert.equal(g.canCraft(rc('steak')), true); g.town.go = 0; const f = g.world.fires[0]; Object.assign(g.p, { x: f.x + 0.8, y: f.y }); assert.equal(g.canCraft(rc('steak')), true);
});
test('가스레인지 앞에는 요리하기가 뜬다', () => { const g = mk(), f = atStove(g); const t = g.target(); assert.equal(t.o.f, f); const i = HM.alts(g, t).findIndex((v) => v[0] === '요리하기'); assert.ok(i >= 0); HM.alt(g, i); assert.ok(g.ev.includes('cook')); });
test('오염된 물은 탈이 나기 쉽고, 끓이면 생수가 된다', () => { const g = mk(); let n = 0; for (let i = 0; i < 100; i++) { g.p.sick = 0; g.p.inv = [makeItem('rawwater')]; g.consume('rawwater'); n += g.p.sick > 0; } assert.ok(n > 35 && n < 75, `${n}`); g.p.inv = [makeItem('rawwater', 2)]; atStove(g); g.p.water = 90; g.craft(rc('boil')); go(g, 2.8); assert.equal(g.count('water'), 1); assert.equal(g.count('rawwater'), 1); });
test('식중독: 허기와 갈증이 빨라지고 체력은 20까지만 깎인다', () => { const g = mk(), p = g.p; p.sick = 24; p.hp = 30; p.food = p.water = 100; FD.poison(g, 10); assert.equal(p.hp, 20); assert.ok(p.food < 90 && p.water < 85); assert.equal(WD.symptoms(g).queasy, 2); p.sick = 3; assert.equal(WD.symptoms(g).queasy, 1); });
test('목이 마르면 깨끗한 물만 알아서 마신다', () => { const g = mk(); g.p.water = 50; g.p.inv = [makeItem('rawwater', 2), makeItem('water', 1)]; go(g, 1); assert.equal(g.count('water'), 0); assert.equal(g.count('rawwater'), 2); assert.equal(g.count('bottle'), 1); assert.ok(g.p.water > 80); g.p.water = 50; go(g, 6); assert.equal(g.count('rawwater'), 2); });
test('목마르지 않거나 쫓기는 동안에는 자동으로 마시지 않는다', () => { const g = mk(); g.p.inv = [makeItem('water', 2)]; g.p.water = 75; go(g, 1); assert.equal(g.count('water'), 2); g.p.water = 50; g.god = true; g.zombie(g.p.x + 4, g.p.y, { st: 'chase', lost: 9, stun: 9 }); go(g, 1); assert.equal(g.count('water'), 2); });
