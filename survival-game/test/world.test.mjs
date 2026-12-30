import test from 'node:test';
import assert from 'node:assert/strict';
import { World, W, H, FURN } from '../public/js/world.js';
import { ITEMS, RECIPES, LOOT, iconSvg } from '../public/js/items.js';

const w = new World(1);
const reach = () => {
  // 스폰에서 문을 열고 갈 수 있는 모든 칸
  const d = w.flow(w.spawn.x, w.spawn.y, 1200);
  return (x, y) => w.inside(x | 0, y | 0) && d[(y | 0) * W + (x | 0)] < 1200;
};

test('스폰 위치가 벽·가구와 겹치지 않고 사방으로 움직일 수 있다', () => {
  const { x, y } = w.spawn;
  assert.equal(w.overlaps(x, y, 0.28), false);
  let free = 0;
  for (let a = 0; a < 8; a++) if (!w.overlaps(x + Math.cos(a * Math.PI / 4) * 0.4, y + Math.sin(a * Math.PI / 4) * 0.4, 0.28)) free++;
  assert.ok(free >= 6, `자유 방향 ${free}/8`);
});

test('모든 건물 안, 모든 상자 앞까지 스폰에서 걸어갈 수 있다', () => {
  const ok = reach();
  const bad = [];
  for (const b of w.buildings) {
    let n = 0;
    for (let j = 0; j < b.h; j++) for (let i = 0; i < b.w; i++) if (ok(b.x + i, b.y + j)) n++;
    if (n < b.w * b.h * 0.3) bad.push(`${b.name} 진입 칸 ${n}`);
  }
  for (const c of w.containers) {
    // 상자 가장자리에서 1.2m 안에 서 있을 수 있는 칸이 있고, 벽 너머가 아니어야 한다
    let can = false;
    for (let j = Math.floor(c.f.y) - 1; j <= c.f.y + c.f.d + 1 && !can; j++) for (let i = Math.floor(c.f.x) - 1; i <= c.f.x + c.f.w + 1; i++) {
      if (!w.inside(i, j) || !ok(i, j)) continue;
      const nx = Math.max(c.f.x + 0.05, Math.min(i + 0.5, c.f.x + c.f.w - 0.05)), ny = Math.max(c.f.y + 0.05, Math.min(j + 0.5, c.f.y + c.f.d - 0.05));
      if (Math.hypot(nx - i - 0.5, ny - j - 0.5) < 1.25 && w.los(i + 0.5, j + 0.5, nx, ny, true)) { can = true; break; }
    }
    if (!can) bad.push(`${w.buildings[c.b]?.name ?? '야외'} ${c.name}(${c.x.toFixed(1)},${c.y.toFixed(1)}) 접근 불가`);
  }
  assert.deepEqual(bad, []);
});

test('문 앞뒤 칸이 막혀 있지 않다', () => {
  const bad = [];
  for (const d of w.doors) {
    const cells = d.d === 'h' ? [[d.x, d.y - 1], [d.x, d.y]] : [[d.x - 1, d.y], [d.x, d.y]];
    for (const [x, y] of cells) if (w.blocked[y * W + x]) bad.push(`${w.buildings[d.b].name} 문(${d.x},${d.y})`);
  }
  assert.deepEqual(bad, []);
});

test('가구끼리, 가구와 벽이 겹치지 않는다', () => {
  const bad = [];
  for (let i = 0; i < w.furniture.length; i++) for (let j = i + 1; j < w.furniture.length; j++) {
    const a = w.furniture[i], b = w.furniture[j];
    if (a.x < b.x + b.w - 0.01 && b.x < a.x + a.w - 0.01 && a.y < b.y + b.d - 0.01 && b.y < a.y + a.d - 0.01) bad.push(`${a.kind}/${b.kind} @${a.x.toFixed(1)},${a.y.toFixed(1)}`);
  }
  for (const f of w.furniture) {
    if (f.b < 0) { if (w.buildingAt(f.cx, f.cy) >= 0) bad.push(`야외 ${f.kind}가 건물 안`); continue; }
    const b = w.buildings[f.b];
    if (f.x < b.x || f.y < b.y || f.x + f.w > b.x + b.w || f.y + f.d > b.y + b.h) bad.push(`${b.name} ${f.kind} 벽 밖`);
  }
  assert.deepEqual(bad, []);
});

test('건물 종류별 루팅 특성이 지켜진다 (시드 30개)', () => {
  for (let s = 1; s <= 30; s++) {
    const v = new World(s), has = (type, ...ids) => v.containers.some((c) => v.buildings[c.b]?.type === type && c.items.some((i) => ids.includes(i.id)));
    assert.ok(has('conv', 'tuna', 'ramen', 'spam', 'corn', 'snack'), '편의점 식량');
    assert.ok(has('pharm', 'antibiotic'), '약국 항생제');
    assert.ok(has('police', 'pistol') && has('police', 'ammo9'), '파출소 권총/탄약');
    assert.ok(has('hardware', 'plank') || has('hardware', 'nail'), '철물점 판자/못');
  }
});

test('아이템·제작·루팅표 참조가 모두 유효하다', () => {
  for (const id of Object.keys(ITEMS)) assert.match(iconSvg(id), /<svg/);
  for (const r of RECIPES) { for (const k of Object.keys(r.need)) assert.ok(ITEMS[k], k); if (r.out) assert.ok(ITEMS[r.out]); }
  for (const t of Object.values(LOOT)) for (const [id, , a, b] of t) assert.ok(ITEMS[id] && a <= b, id);
  for (const f of Object.values(FURN)) if (f[4]) assert.ok(LOOT[f[4]], f[4]);
});

test('길찾기: 좀비가 나타날 수 있는 자리는 모두 집과 이어져 있다', () => {
  for (const seed of [1, 36, 82]) {
    const w = new World(seed), h = w.buildings[0], f = w.flow(h.x + 2.5, h.y + 2.5, 2000), bad = [];
    for (let y = 1; y < 119; y++) for (let x = 1; x < 119; x++) if (!w.blocked[y * 120 + x] && !w.sealed.has(y * 120 + x) && !w.overlaps(x + 0.5, y + 0.5, 0.27) && f[y * 120 + x] >= 1e8) bad.push([x, y]);
    assert.deepEqual(bad, []); assert.ok(w.sealed.size < 20, `갇힌 칸 ${w.sealed.size}`);
  }
});
