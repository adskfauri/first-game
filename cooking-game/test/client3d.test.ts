import { describe, expect, it } from 'vitest';
import { food3d, hasFood } from '../src/client/foods.ts';
import { Quality, TIERS, firstTier } from '../src/client/quality.ts';
import { COOKS, ITEM_NAME, RECIPES, STAGES } from '../src/shared/data.ts';

const run = (q: Quality, ms: (tier: number) => number, frames = 2000) => { for (let i = 0; i < frames; i++) q.feed(ms(q.tier)); return q; };

describe('화질 자동 조절', () => {
  it('60fps·120fps면 그대로 둔다', () => {
    expect(run(new Quality(0), () => 16.7).tier).toBe(0);
    expect(run(new Quality(0), () => 8.3).tier).toBe(0);
  });
  it('느리면 충분히 빨라질 때까지만 내린다', () => {
    expect(run(new Quality(0), (t) => [30, 24, 16.7, 12][t]!).tier).toBe(2);
    expect(run(new Quality(0), () => 90).tier).toBe(TIERS.length - 1);
  });
  it('내려도 그대로 30fps면(저전력 모드) 보기 좋은 화질로 되돌리고 고정한다', () => {
    const q = run(new Quality(0), () => 33.3);
    expect(q.tier).toBe(1); expect(q.locked).toBe(true);
  });
  it('탭 전환처럼 한 번 튄 프레임은 무시한다', () => {
    const q = new Quality(0);
    for (let i = 0; i < 1000; i++) q.feed(i % 50 ? 16.7 : 3000);
    expect(q.tier).toBe(0);
  });
  it('사양이 낮은 기기는 낮은 단계에서 시작한다', () => {
    expect(firstTier({ deviceMemory: 8, hardwareConcurrency: 8 })).toBe(0);
    expect(firstTier({ hardwareConcurrency: 6 })).toBe(0); // iPhone은 메모리를 알려 주지 않는다
    expect(firstTier({ deviceMemory: 4, hardwareConcurrency: 4 })).toBe(1);
    expect(firstTier({ deviceMemory: 2, hardwareConcurrency: 8 })).toBe(2);
  });
});

describe('3D 모델', () => {
  const size = (key: string) => { const g = food3d(key); g.computeBoundingBox(); return { b: g.boundingBox!, tri: g.index!.count / 3 }; };
  it('모든 재료·요리에 모델이 있고 한 칸을 넘지 않는다', () => {
    for (const id of Object.keys(ITEM_NAME)) expect(hasFood(id), id).toBe(true);
    for (const key of [...Object.keys(ITEM_NAME), ...Object.keys(RECIPES).map((r) => `dish:${r}`), 'dirty:5', 'rack:5']) {
      const { b, tri } = size(key);
      expect(tri, key).toBeGreaterThan(20);
      expect(tri, key).toBeLessThan(9000);
      expect(Math.max(b.max.x - b.min.x, b.max.z - b.min.z), key).toBeLessThan(0.95);
      expect(b.min.y, key).toBeGreaterThan(-0.06);
    }
  });
  it('조리 중·상자·덜 담은 접시도 빈 모델이 없다', () => {
    for (const c of COOKS) for (let n = 1; n <= c.in.length; n++) expect(size(`${c.tool === 'pot' ? 'pot' : 'on'}:${c.in.slice(0, n).join()}`).tri).toBeGreaterThan(20);
    for (const s of STAGES) {
      for (const id of s.boxes) expect(size(`box:${id}`).tri).toBeGreaterThan(20);
      for (const r of s.recipes) for (const comp of RECIPES[r]!.comps) expect(size(`plate:${comp}`).tri).toBeGreaterThan(size('plate:').tri);
    }
  });
});
