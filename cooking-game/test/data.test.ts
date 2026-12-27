import { describe, expect, it } from 'vitest';
import {
  CHOP, COLS, COOKS, ITEM_NAME, RECIPES, ROWS, STAGES, cookAccepts, guide, matchCook, matchRecipe, plateAccepts, stageCooks, stageMap, subset,
} from '../src/shared/data.ts';

describe('레시피 판정', () => {
  it('순서와 상관없이 재료가 정확히 맞아야 완성', () => {
    expect(matchRecipe(0, ['tomato_c', 'lettuce_c'])?.id).toBe('salad2');
    expect(matchRecipe(0, ['tomato_c'])).toBeUndefined();
    expect(matchRecipe(1, ['bun', 'patty_k', 'cheese'])?.id).toBe('burger2');
  });
  it('어떤 레시피로도 이어지지 않는 조합은 접시에 담기지 않는다', () => {
    expect(plateAccepts(0, ['lettuce_c'], 'tomato_c')).toBe(true);
    expect(plateAccepts(0, ['lettuce_c'], 'lettuce_c')).toBe(false);
    expect(plateAccepts(0, [], 'lettuce')).toBe(false);
    expect(plateAccepts(1, ['cheese', 'bun'], 'tomato_c')).toBe(false);
  });
  it('냄비 조합 요리는 재료가 다 모여야 조리된다', () => {
    expect(cookAccepts(2, 'pot', ['tteok'], 'gochujang')).toBe(true);
    expect(cookAccepts(2, 'pot', ['tteok'], 'tteok')).toBe(false);
    expect(cookAccepts(2, 'pot', ['rice'], 'tteok')).toBe(false);
    expect(cookAccepts(2, 'pan', [], 'rice')).toBe(false);
    expect(matchCook(2, 'pot', ['gochujang', 'tteok'])).toBeUndefined();
    expect(matchCook(2, 'pot', ['gochujang', 'tteok', 'eomuk_c'])?.out).toBe('tteokbokki');
  });
  it('한 조리법이 다른 조리법의 부분집합이면 안 된다(먼저 조리가 시작돼 버림)', () => {
    STAGES.forEach((_, s) => {
      const ks = stageCooks(s);
      for (const a of ks) for (const b of ks) if (a !== b && a.tool === b.tool) expect(subset(a.in, b.in)).toBe(false);
    });
  });
});

describe.each(STAGES.map((s, i) => [s.name, i] as const))('스테이지 데이터: %s', (_, i) => {
  const def = STAGES[i]!, map = stageMap(i);
  it('지도 크기와 시작 위치가 올바르다', () => {
    expect(def.map).toHaveLength(ROWS);
    def.map.forEach((r) => expect(r).toHaveLength(COLS));
    expect(map.spawns).toHaveLength(4);
    map.spawns.forEach(([x, y], a) => {
      expect(map.index[Math.floor(y) * COLS + Math.floor(x)]).toBe(-1);
      map.spawns.slice(a + 1).forEach(([u, v]) => expect(Math.hypot(u - x, v - y)).toBeGreaterThan(1.9));
    });
    map.tiles.forEach((t) => { if (t.t === 'box') expect(ITEM_NAME[t.box]).toBeTruthy(); });
    for (const t of ['rack', 'sink', 'return', 'serve', 'trash', 'board'] as const) expect(map.tiles.some((v) => v.t === t)).toBe(true);
  });
  it('네 사람 모두 모든 시설에 걸어서 닿을 수 있다(주방 분리 없음)', () => {
    const free = (x: number, y: number) => x >= 0 && y >= 0 && x < COLS && y < ROWS && map.index[y * COLS + x]! < 0;
    for (const [sx, sy] of map.spawns) {
      const seen = new Set<number>(), q = [[Math.floor(sx), Math.floor(sy)]];
      while (q.length) {
        const [x, y] = q.pop() as [number, number];
        if (!free(x, y) || seen.has(y * COLS + x)) continue;
        seen.add(y * COLS + x);
        q.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
      }
      for (const t of map.tiles) {
        if (t.t === 'counter') continue;
        const ok = [[0, 1], [0, -1], [1, 0], [-1, 0]].some(([dx, dy]) => seen.has((t.y + dy!) * COLS + t.x + dx!));
        expect(ok, `${t.t} ${t.box} (${t.x},${t.y})`).toBe(true);
      }
    }
  });
  it('모든 레시피를 이 주방의 상자와 도구로 만들 수 있다', () => {
    const canMake = (id: string): boolean => {
      if (map.tiles.some((t) => t.box === id)) return true;
      const raw = Object.keys(CHOP).find((r) => CHOP[r] === id);
      if (raw) return canMake(raw);
      const k = COOKS.find((c) => c.out === id);
      return !!k && map.tiles.some((t) => t.t === k.tool) && k.in.every(canMake);
    };
    for (const r of def.recipes) for (const c of RECIPES[r]!.comps) expect(canMake(c), `${r}/${c}`).toBe(true);
  });
  it('임시로 내려놓을 조리대가 넉넉하다', () => {
    expect(map.tiles.filter((t) => t.t === 'counter').length).toBeGreaterThanOrEqual(12);
  });
  it('쓰지 않는 재료 상자가 없다', () => {
    const used = new Set(def.recipes.flatMap((r) => guide(RECIPES[r]!)).flatMap((g) => g.leaves.map((l) => l.raw)));
    def.boxes.forEach((b) => expect(used.has(b), b).toBe(true));
  });
});
