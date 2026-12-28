import { describe, expect, it } from 'vitest';
import { Juice, Reaction, isPlated, squash } from '../src/client/juice.ts';
import { GameView } from '../src/client/view.ts';
import { RECIPES, STAGES } from '../src/shared/data.ts';

const DT = 1 / 60;
const run = (j: Juice, sec: number) => { let t = 0; for (let i = 0; i < Math.round(sec / DT); i++) t += j.step(DT); return t; };

describe('멈춤·느린 화면·흔들림', () => {
  it('평소에는 시간이 그대로 흐른다', () => { expect(run(new Juice(false), 1)).toBeCloseTo(1); });
  it('다 썰면 잠깐 멈췄다가 바로 풀린다', () => {
    const j = new Juice(false); j.hit('chopped', true);
    expect(j.step(0.05)).toBe(0);
    expect(run(j, 1)).toBeCloseTo(1 - 0.02);
  });
  it('여러 번 겹쳐도 멈춤이 쌓이지 않는다', () => {
    const j = new Juice(false); for (let i = 0; i < 10; i++) j.hit('chopped', true);
    expect(run(j, 1)).toBeCloseTo(1 - 0.07);
  });
  it('상대의 칼질에는 내 화면이 멈추지 않고, 서빙은 모두 함께 느려진다', () => {
    const j = new Juice(false); j.hit('chopped', false); expect(run(j, 1)).toBeCloseTo(1);
    j.hit('serve', false); const t = run(j, 1);
    expect(t).toBeGreaterThan(0.6); expect(t).toBeLessThan(0.8);
    expect(run(j, 1)).toBeCloseTo(1);
  });
  it('흔들림은 작고 금방 멎는다', () => {
    const j = new Juice(false); j.hit('serve', true);
    let max = 0; for (let i = 0; i < 60; i++) { j.step(DT); max = Math.max(max, Math.abs(j.shakeX), Math.abs(j.shakeY)); }
    expect(max).toBeGreaterThan(0.01); expect(max).toBeLessThan(0.07);
    expect(Math.abs(j.shakeX) + Math.abs(j.shakeY)).toBe(0);
  });
  it('동작 줄이기를 켜면 적용하지 않는다', () => {
    const j = new Juice(true); j.hit('serve', true);
    expect(run(j, 1)).toBeCloseTo(1); expect(Math.abs(j.shakeY)).toBe(0);
  });
});

describe('찌그러짐·밀려남', () => {
  it('부딪힌 순간 가장 납작하고 끝나면 제 모양이다', () => {
    expect(squash(1, 0.3)).toBeCloseTo(0.3); expect(squash(0.66, 0.3)).toBeLessThan(0); expect(squash(0, 0.3)).toBe(0);
  });
  it('밀려났다가 제자리로 돌아온다', () => {
    const r = new Reaction(); expect(r.push).toBe(0);
    r.kick(3, 4, 0.1, 0.3); expect(Math.hypot(r.nx, r.ny)).toBeCloseTo(1);
    let max = 0; for (let i = 0; i < 60; i++) { r.step(DT); max = Math.max(max, r.push); }
    expect(max).toBeGreaterThan(0.09); expect(max).toBeLessThan(0.101);
    expect(r.push).toBe(0); expect(r.reel).toBe(0);
  });
});

/** 1번 자리에서 오른쪽으로 대시한다. other가 있으면 그 자리에 상대를 세운다 */
function dash(x: number, y: number, dx: number, dy: number, other?: [number, number]) {
  const v = new GameView(0, 0), mk = (px: number, py: number) => ({ x: px, y: py, fx: dx, fy: dy, hold: null, work: -1, moving: false, dash: false, walk: 0 });
  v.phase = 'playing'; v.players = [mk(x, y)]; if (other) v.players.push(mk(...other));
  v.pred = { x, y, fx: dx, fy: dy, ix: 0, iy: 0, dashT: 0, dashCd: 0 };
  v.onSent(1, dx, dy, true);
  for (let i = 0; i < 20; i++) v.update(DT);
  return v.bumps;
}
describe('대시로 부딪히기', () => {
  // 가구가 없는 가로줄에서 벽까지의 자리를 찾는다
  const m = new GameView(0, 0).map, at = (x: number, y: number) => m.index[y * 13 + x];
  it('지도 폭이 예상과 같다', () => { expect(STAGES[0]!.map[0]!.length).toBe(13); });
  let y = 1, x = 1; for (y = 1; y < 7; y++) { x = 1; while (at(x, y)! < 0) x++; if (x > 4) break; }
  it('달려와 가구에 부딪히면 한 번만 알린다', () => {
    const b = dash(x - 1.5, y + 0.5, 1, 0);
    expect(b.length).toBe(1); expect(b[0]!.p).toBe(0); expect(b[0]!.v).toBe(undefined);
  });
  it('가구 바로 앞에서 누른 대시나 빈 곳에서의 대시는 부딪힘이 아니다', () => {
    expect(dash(x - 0.35, y + 0.5, 1, 0).length).toBe(0);
    expect(dash(1.5, y + 0.5, 1, 0).length).toBe(0);
  });
  it('상대에게 부딪히면 누구인지 알린다', () => { expect(dash(1.5, y + 0.5, 1, 0, [2.8, y + 0.5])[0]!.v).toBe(1); });
});

describe('접시 완성', () => {
  it('메뉴와 재료가 모두 맞을 때만 완성이다', () => {
    const v = new GameView(0, 0), r = STAGES[0]!.recipes.map((k) => RECIPES[k]!).sort((a, b) => b.comps.length - a.comps.length)[0]!;
    const e = { k: 'plate', x: 0.5, y: 0.5, p: 0 };
    v.players = [{ x: 1, y: 1, fx: 0, fy: 1, hold: { k: 'p', c: [...r.comps] }, work: -1, moving: false, dash: false, walk: 0 }];
    expect(isPlated(v, e)).toBe(true);
    v.players[0]!.hold = { k: 'p', c: [] }; expect(isPlated(v, e)).toBe(false);
  });
});
