import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, IDLE } from '../public/js/game.js';
import { readdirSync, readFileSync } from 'node:fs';
import * as LP from '../public/js/longplay.js';
import * as HM from '../public/js/home.js';

const copy = (v) => JSON.parse(JSON.stringify(v));
const load = (g) => new Game({ save: copy(g.save()) });
/** 하루를 빨리 돌린다: 사건 갱신만 시간대별로 부른다 */
const day = (g, d) => { for (const h of [6.5, 7.1, 14, 20]) { g.t = (d - 1) * 24 + h; LP.update(g, 0.01); } };
/** 새 게임을 이어지는 목표 단계까지 넘긴다 */
const late = (seed) => { const g = new Game({ seed }); g.goal = Game.GOALS.length - 1; g.zombies = []; return g; };

test('목표 체인: 60개를 이어서 달성해도 끊기지 않고 매번 노하우를 준다', () => {
  for (const seed of [1, 2, 3]) {
    const g = late(seed); g.t = 24 * 3 + 9; g.evDay = 4; const seen = new Set();
    for (let i = 0; i < 60; i++) {
      const o = g.objective(), q = g.quest, before = g.questN, pt = g.points; assert.ok(q, `${i}번째 목표가 없다`); assert.ok(o.text && !/undefined|NaN/.test(o.text), o.text); seen.add(q.t);
      if (o.to) assert.ok(Number.isFinite(o.to.x + o.to.y));
      if (q.t === 'stock') g.p.inv.push({ id: q.id, n: q.n }); if (q.t === 'board') g.stats.boards += q.n; if (q.t === 'hunt') g.stats.kills += q.n; if (q.t === 'loot') g.stats.loot += q.n; if (q.t === 'scout') g.visited.add(q.b); if (q.t === 'part') g.known.add('part' + q.k); if (q.t === 'base') g.base[q.id] = g.day; if (q.t === 'event') g.known.add('ev' + q.id); if (q.t === 'day') g.t = (q.n - 1) * 24 + 7;
      g.objective(); assert.ok(g.questN > before, `목표가 안 넘어간다: ${q.t}`); assert.ok(g.points > pt); g.p.inv = g.p.inv.filter((v) => v.id !== q.id);
      if (!g.events.some((e) => e.box && !e.box.searched)) LP.startEvent(g, 'supply');
    }
    assert.ok(g.base.radio, '부품 3개로 무전기 완성'); for (const t of ['stock', 'board', 'scout', 'part', 'base', 'event', 'hunt', 'day', 'loot']) assert.ok(seen.has(t), `안 나온 목표 ${t}`);
  }
});
test('무전기 부품은 걸어서 갈 수 있는 바닥에 놓이고, 주우면 목표가 끝난다', () => {
  for (let seed = 1; seed <= 10; seed++) { const g = late(seed); g.questN = 3; g.objective(); const d = g.drops.find((v) => v.it.id === 'part'); assert.ok(d); assert.equal(g.world.overlaps(d.x, d.y, 0.24), false); const n = g.drops.length; const h = load(g); h.objective(); assert.equal(h.drops.length, n, '불러온 뒤 부품이 또 생기면 안 된다'); }
});
test('사건 일정: 30일 동안 빈 날이 이어지지 않고 뒤로 갈수록 종류가 늘어난다', () => {
  for (let seed = 1; seed <= 20; seed++) { let gap = 0; for (let d = 2; d <= 30; d++) { gap = LP.plan(seed, d).length ? 0 : gap + 1; assert.ok(gap <= 1); } const kinds = (a, b) => { const s = new Set(); for (let d = a; d <= b; d++) LP.plan(seed, d).forEach((t) => s.add(t)); return s.size; }; assert.ok(kinds(1, 3) < kinds(1, 9)); assert.deepEqual(LP.plan(seed, 9), LP.plan(seed, 9)); }
});
test('재스폰 균형: 동네를 다 털어도 다시 차되, 하루 상한을 넘지 않고 처음보다 훨씬 적다', () => {
  for (const seed of [1, 2, 3, 4]) {
    const g = late(seed), C = g.world.containers, first = C.filter((c) => c.items.length).length; for (const c of C) if (c.b !== 0) Object.assign(c, { searched: true, items: [], sd: 1 }); let total = 0;
    for (let d = 2; d <= 21; d++) { g.zombies = []; day(g, d); const L = C.filter((c) => c.b !== 0 && !c.searched && c.items.length); if (d <= 3) assert.ok(L.length <= LP.NEST_MAX, '사흘은 둥지 말고는 비어 있다'); assert.ok(L.length <= LP.RESTOCK + LP.NEST_MAX); total += L.length; for (const c of L) Object.assign(c, { searched: true, items: [], sd: d }); }
    console.log(`# 시드 ${seed}: 처음 ${first}상자, 이후 하루 평균 ${(total / 18).toFixed(1)}상자`); assert.ok(total >= 60, `너무 적다 ${total}`); assert.ok(total / 18 < first * 0.12, `하루 ${total / 18} / 처음 ${first}`);
  }
});
test('보관한 물건은 재스폰이 덮어쓰지 않고, 상자 한도를 넘기지 못한다', () => {
  const g = late(5), c = g.world.containers.find((v) => v.b === 1); Object.assign(c, { searched: true, items: [], sd: 1 }); const it = { id: 'water', n: 3 }; g.p.inv.push(it); g.stash(c, it); assert.ok(!g.p.inv.includes(it)); for (let d = 2; d < 15; d++) { g.zombies = []; day(g, d); } assert.deepEqual(c.items, [{ id: 'water', n: 3 }]);
  const big = { id: 'plank', n: 500 }; g.p.inv.push(big); g.stash(c, big); assert.ok(big.n > 0 && g.p.inv.includes(big));
});
test('시설: 재료를 써서 만들고, 산출물은 상한에서 멈춘다', () => {
  const g = late(6); g.t = 9; for (const k of Object.keys(LP.BASE)) { for (const [id, n] of Object.entries(LP.BASE[k].need)) g.p.inv.push({ id, n }); Object.assign(g.p, g.world.spawn); g.inB = 0; LP.build(g, k); for (let i = 0; i < 200 && !g.base[k]; i++) g.step(0.05, IDLE); assert.ok(g.base[k], k); }
  g.rain = 1; const f = g.world.containers.find((v) => v.b === 0 && v.table === 'fridge'); f.items = []; for (let i = 0; i < 60; i++) HM.update(g, 0, 1); assert.equal(g.town.rw, HM.RAIN_MAX);
  for (let d = 2; d < 20; d++) { g.zombies = []; day(g, d); } assert.equal(f.items.find((i) => i.id === 'potato').n, 6);
});
test('사건 상자는 닿을 수 있는 곳에 생기고, 치우면 길막기도 사라진다', () => {
  for (let seed = 1; seed <= 12; seed++) { const g = late(seed), before = [...g.world.blocked].join(''); g.t = 24 + 8; LP.startEvent(g, 'supply'); const e = g.events[0]; assert.ok(e); assert.ok(e.box.items.length >= 4); const h = load(g); assert.equal(h.events.length, 1); assert.deepEqual(copy(h.events[0].box.items), copy(e.box.items)); assert.equal(h.world.overlaps(e.x, e.y, 0.2), true); for (const G of [g, h]) { G.events[0].until = 0; G.t = 48 + 7.5; G.evDay = 2; LP.update(G, 0.01); assert.ok(!G.events.some((v) => v.id === e.id)); } if (!g.events.some((v) => v.box)) assert.equal([...g.world.blocked].join(''), before); }
});
test('저장 호환: 이전 버전 저장을 읽고, 새 상태는 왕복해도 같다', () => {
  const g = new Game({ seed: 9 }); g.t = 24 * 4 + 12; g.goal = Game.GOALS.length - 1; g.world.containers[3].searched = true; g.world.containers[3].items = [];
  // 1.0 형식: lp 없음, 상자 2칸, 좀비 10칸
  const old = copy(g.save()); delete old.lp; old.box = old.box.map((b) => (b ? b.slice(0, 2) : 0)); old.z = old.z.map((z) => z.slice(0, 10)); const h = new Game({ save: old }); assert.equal(h.day, 5); assert.equal(h.zombies.length, g.zombies.length); assert.ok(h.objective().text); for (let i = 0; i < 100; i++) h.step(0.05, IDLE); assert.ok(Number.isFinite(h.p.hp));
  day(h, 6); h.points = 3; LP.learn(h, 'pack'); LP.restock(h); const a = copy(h.save()), b = copy(new Game({ save: a }).save()); assert.deepEqual(b.lp, a.lp); assert.deepEqual(b.box, a.box); assert.deepEqual(b.drops, a.drops);
});
test('20일을 이어 돌려도 개체·저장 크기가 한없이 늘지 않는다', () => {
  const g = new Game({ seed: 4 }); g.god = 1; for (let d = 1; d <= 20; d++) { for (const h of [6.9, 13, 20.9]) { g.t = Math.max(g.t, (d - 1) * 24 + h); g.p.hp = g.p.food = g.p.water = 100; g.p.wounds = []; for (let i = 0; i < 160; i++) g.step(0.05, IDLE); } }
  assert.equal(g.p.dead ?? false, false); assert.ok(g.zombies.length <= 170, `좀비 ${g.zombies.length}`); assert.ok(g.events.length <= 6, `사건 ${g.events.length}`); assert.ok(g.log.length <= 30); const size = JSON.stringify(g.save()).length; assert.ok(size < 200000, `저장 ${size}`); console.log(`# 20일차: 좀비 ${g.zombies.length}, 사건 ${g.events.length}, 저장 ${(size / 1024).toFixed(1)}KB`);
});
test('오프라인 보관 목록에 모든 JS 파일이 있다', () => {
  const at = (p) => new URL('../public/' + p, import.meta.url), sw = readFileSync(at('sw.js'), 'utf8'); for (const f of readdirSync(at('js'))) assert.ok(sw.includes(`'${f.replace('.js', '')}'`), f);
});
