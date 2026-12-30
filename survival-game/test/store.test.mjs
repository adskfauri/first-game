import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Game } from '../public/js/game.js';
import { ITEMS } from '../public/js/items.js';
import { KEY, VER, Vault, pack, unpack, valid } from '../public/js/store.js';
import { version, LINE } from '../scripts/version.mjs';

const copy = (o) => JSON.parse(JSON.stringify(o));
/** 용량이 정해진 가짜 localStorage */
const disk = (cap = Infinity) => { const m = new Map(), size = () => [...m].reduce((a, [k, v]) => a + k.length + v.length, 0); return { m, cap, getItem: (k) => m.get(k) ?? null, removeItem: (k) => void m.delete(k), setItem(k, v) { const old = m.get(k); m.set(k, String(v)); if (size() > this.cap) { if (old === undefined) m.delete(k); else m.set(k, old); throw new Error('Quota'); } } }; };
const save = (t = 12) => { const g = new Game({ seed: 5 }); g.t = t; g.give({ id: 'tuna', n: 2 }); return copy(g.save()); };
const open = (d, clock = { t: 1e6 }) => { const v = new Vault(() => d, () => clock.t); v.claim(); return v; };

test('저장: 쓰고 읽고 1분마다 예비본을 남긴다', () => {
  const d = disk(), c = { t: 1e6 }, v = open(d, c); assert.equal(v.state(), 'none'); assert.equal(v.write(save(10)), 'ok'); assert.equal(v.state(), 'ok'); v.write(save(11)); assert.equal(v.list()[0].s.t, 11); assert.equal(v.list()[1].s.t, 10); c.t += 5000; v.write(save(12)); assert.equal(v.list()[1].s.t, 10); c.t += 61000; v.write(save(13)); assert.equal(v.list()[1].s.t, 12);
});
test('저장: 이전 판에서 만든 v1 저장을 그대로 읽는다', () => { const d = disk(); d.setItem(KEY.save, JSON.stringify(save(30))); const v = new Vault(() => d); assert.equal(v.state(), 'ok'); assert.equal(new Game({ save: v.list()[0].s }).t, 30); });
test('저장: 깨지면 예비본, 둘 다 깨지면 이유를 알리고 지우지 않는다', () => {
  const d = disk(), v = open(d), s = JSON.stringify(save()); d.setItem(KEY.save, s.slice(0, 300)); d.setItem(KEY.bak, s); assert.equal(v.state(), 'ok'); assert.equal(v.list()[0].k, KEY.bak); v.write(save(15)); assert.ok(valid(v.get(KEY.bak)), '깨진 저장이 예비본을 덮지 않는다');
  d.setItem(KEY.save, 'x'); d.setItem(KEY.bak, 'y'); assert.equal(v.state(), 'broken'); assert.equal(pack(v), 'x'); assert.equal(d.getItem(KEY.save), 'x');
});
test('저장: 더 새로운 저장은 열지 않고 구분한다', () => { const d = disk(), v = open(d), s = { ...save(), v: VER + 1 }; d.setItem(KEY.save, JSON.stringify(s)); d.setItem(KEY.bak, JSON.stringify(save())); assert.equal(v.state(), 'newer'); assert.equal(JSON.parse(pack(v)).v, VER + 1); assert.throws(() => unpack(JSON.stringify(s), ITEMS), /새로운/); });
test('저장: 두 창이 열리면 나중에 시작한 창만 쓴다', () => { const d = disk(), a = open(d); a.write(save(10)); const b = open(d); assert.equal(b.write(save(20)), 'ok'); assert.equal(a.write(save(11)), 'lost'); assert.equal(b.list()[0].s.t, 20); d.removeItem(KEY.own); assert.equal(a.write(save(12)), 'ok'); });
test('저장: 공간이 모자라면 최신 저장을 살리고, 막혀 있으면 있던 것을 지킨다', () => {
  const n = JSON.stringify(save()).length, d = disk(n * 1.6), v = open(d); d.setItem(KEY.bak, JSON.stringify(save(9))); assert.equal(v.write(save(14)), 'ok'); assert.equal(v.list()[0].s.t, 14);
  const e = disk(), w = open(e); e.setItem(KEY.bak, JSON.stringify(save(9))); e.cap = [...e.m].reduce((q, [k, v]) => q + k.length + v.length, 0); assert.equal(w.write({ ...save(), pad: 'x'.repeat(n) }), 'full'); e.cap = Infinity; assert.equal(w.list()[0].s.t, 9);
  const z = new Vault(() => { throw new Error('막힘'); }); z.claim(); assert.equal(z.state(), 'none'); assert.equal(z.write(save()), 'full');
});
test('내보내기 → 가져오기: 같은 상태로 돌아온다', () => { const v = open(disk()), s = save(33); v.write(s); const r = unpack(pack(v), ITEMS); assert.deepEqual(r, s); assert.deepEqual(copy(new Game({ save: copy(r) }).save()), copy(new Game({ save: copy(s) }).save())); });
test('가져오기: 저장이 아니거나 꾸며 낸 파일을 거른다', () => {
  const bad = (f, re) => { const s = save(); f(s); assert.throws(() => unpack(JSON.stringify(s), ITEMS), re); };
  for (const t of ['', 'hello', '[]', 'null', '{}', JSON.stringify({ app: 'other', save: save() })]) assert.throws(() => unpack(t, ITEMS)); assert.throws(() => unpack('x'.repeat(2e6 + 1), ITEMS), /크다/);
  bad((s) => { s.lp.lg = [{ t: 1, m: '<img src=x onerror=alert(1)>' }]; }, /깨졌다/); bad((s) => { s.p.inv.push({ id: 'nuke', n: 1 }); }, /물건/); bad((s) => { s.p.inv.push({ id: 'constructor', n: 1 }); }, /물건/); bad((s) => { s.p.inv.push({ id: 'nuke' }); }, /물건/); bad((s) => { s.box[0] = [1, [{ id: 'nuke', n: 1 }], 1]; }, /물건/); bad((s) => { s.p.inv[0].n = '9'; }, /물건/); bad((s) => { s.p.hot = ['nope']; }, /물건/); bad((s) => { s.p.hp = 0; }, /깨졌다/);
});
test('오프라인 판본이 지금 파일과 맞다 (다르면 npm run build)', () => { const pub = fileURLToPath(new URL('../public', import.meta.url)); assert.equal(readFileSync(pub + '/sw.js', 'utf8').match(LINE)[1], version(pub)); });
