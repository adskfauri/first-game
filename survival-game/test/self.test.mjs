import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, HOUR, IDLE } from '../public/js/game.js';
import * as CH from '../public/js/self.js';
import * as MD from '../public/js/moods.js';
import { ITEMS } from '../public/js/items.js';
import * as WD from '../public/js/wounds.js';

const mk = (traits = [], o = {}) => { const said = [], g = new Game({ seed: 11, traits, on: (k, d) => { if (k === 'toast') said.push(d.m); } }); g.zombies = []; g.rain = g.rainTo = 0; g.said = said; Object.assign(g.p, o); return g; };
const go = (g, sec, inp = IDLE) => { for (let i = 0; i < sec / 0.05; i++) { g.step(0.05, inp); g.zombies = g.keep ? g.zombies : []; g.rain = g.rainTo = 0; } };

test('특성: 점수가 모자라거나 겹치거나 모르는 것은 걸러낸다', () => {
  assert.deepEqual(CH.legal(['strong']), []); assert.deepEqual(CH.legal(['frail', 'strong', 'hungry', 'soft', '??']), ['frail', 'hungry', 'soft']); assert.deepEqual(CH.legal(null), []); assert.deepEqual(CH.toggle(['frail', 'soft'], 'strong'), ['soft', 'strong']); assert.deepEqual(CH.toggle(['soft'], 'soft'), []);
  for (const [k, t] of Object.entries(CH.TRAITS)) { assert.ok(t.n && t.d && t.pt, k); for (const s in t.up ?? {}) assert.ok(CH.SKILL[s], s); }
});
test('특성이 몸에 닿는다: 힘, 기력, 발소리, 허기, 공포', () => {
  const n = mk(), a = mk(['frail', 'asthma', 'hungry', 'coward']), b = mk(['frail', 'thirsty', 'soft']); assert.ok(a.cap() < n.cap()); assert.ok(MD.mods(a).dmg < 1 && MD.mods(a).use > 1.2); assert.ok(CH.steps(b) < 0.8); go(n, HOUR * 2); go(a, HOUR * 2); assert.ok(78 - a.p.food > (78 - n.p.food) * 1.25);
  const fear = (tr) => { const g = mk(tr); Object.assign(g.p, { x: 60, y: 81 }); g.zombie(62, 81, { st: 'chase', stun: 99 }); MD.tick(g, 0.05, 0); return g.p.fear; }; assert.ok(fear(['coward']) > fear([]) * 1.4);
});
test('실력: 때리면 근접이 늘고, 오르면 피해가 는다. 10에서 멈춘다', () => {
  const g = mk(); g.god = true; Object.assign(g.p, { x: 60, y: 81, a: 0 }); assert.equal(MD.mods(g).dmg, 1); for (let i = 0; i < 8; i++) { g.zombies = [g.zombie(60.8, 81, { hp: 500 })]; g.melee({ dmg: 10, reach: 1.2, arc: 1, kb: 1, time: 0.5 }); } assert.ok(g.xp.melee >= 8, `${g.xp.melee}`); CH.gain(g, 'melee', 1e6); assert.equal(CH.lv(g, 'melee'), 10); assert.ok(Math.abs(MD.mods(g).dmg - 1.3) < 1e-9); assert.ok(g.said.some((m) => /근접 실력/.test(m))); assert.equal(CH.part(g, 'melee'), 1);
});
test('실력: 달리면 체력, 뒤지면 수색, 만들면 제작이 는다', () => {
  const g = mk([], { x: 60, y: 81 }); go(g, 4, { ...IDLE, mx: 1, run: true }); assert.ok(g.xp.fit > 0.8, `${g.xp.fit}`); const c = { x: g.p.x, y: g.p.y, items: [], name: '상자', b: -1 }; g.p.speed = 0; g.target = () => ({ type: 'box', o: c }); g.interact(); go(g, 3); assert.equal(g.xp.loot, 5); const T = (k, n) => { const q = mk(); q.xp[k] = CH.need(n); q.startAct({ type: { loot: 'search', craft: 'craft' }[k], T: 1, label: 'x', done() {} }); return q.p.act.T; }; assert.ok(T('loot', 5) < 0.85 && T('craft', 10) < 0.65); assert.equal(T('loot', 0), 1);
});
test('근육통: 무리하면 몇 시간 뒤에 오고, 쉬면 풀린다', () => {
  const g = mk(); CH.ache(g, 60); assert.equal(MD.level(g, 'sore'), 0); for (let i = 0; i < 6; i++) CH.sore(g, 1); assert.ok(MD.level(g, 'sore') >= 1, `${g.p.sore}`); assert.ok(MD.mods(g).swing >= 1); const top = g.p.sore; g.p.numb = 2; assert.ok(MD.value(g, 'sore') < top); g.p.numb = 0; for (let i = 0; i < 48; i++) CH.sore(g, 1); assert.equal(MD.level(g, 'sore'), 0);
});
const bed = (g) => { const f = g.world.furniture.find((v) => v.kind === 'bed'); Object.assign(g.p, g.world.spawn); g.inB = 0; return f; };
test('수면 품질: 편하면 푹 자고, 춥고 아프면 설친다', () => {
  const run = (hurt) => { const g = mk([], { fatigue: 80, food: 100, water: 100 }), f = bed(g); g.god = true; g.t = 12; if (hurt) for (let i = 0; i < 3; i++) g.p.wounds.push({ ...WD.wound('bite', 'arm'), b: 0 }); WD.sum(g.p); g.trySleep(f); assert.ok(g.sleep); let t = 0; while (g.sleep && t++ < 900) go(g, 0.5); return [t, g]; }; const [a, ga] = run(false), [b, gb] = run(true);
  assert.ok(b > a * 1.2, `${a} ${b}`); assert.ok(ga.said.some((m) => /푹 자서/.test(m)), ga.said.join()); assert.ok(gb.said.some((m) => /설쳤다 \(상처/.test(m)), gb.said.join()); assert.ok(ga.t < ga.fresh); assert.ok(MD.mods(ga).rest > 1);
});
test('저장: 특성·실력·근육통이 남고, 옛 저장은 평범한 사람으로 열린다', () => {
  const g = mk(['frail', 'soft']); CH.gain(g, 'cook', 130); g.p.sore = 33; g.fresh = 40; const s = JSON.parse(JSON.stringify(g.save())), b = new Game({ save: structuredClone(s) }); assert.deepEqual(b.traits, ['frail', 'soft']); assert.equal(CH.lv(b, 'cook'), 2); assert.equal(b.p.sore, 33); assert.equal(b.fresh, 40);
  delete s.ch; delete s.p.mood.sore; delete s.p.mood.strain; const o = new Game({ save: s }); assert.deepEqual(o.traits, []); assert.equal(o.p.sore, 0); assert.equal(o.cap(), 14); go(o, 1);
});
