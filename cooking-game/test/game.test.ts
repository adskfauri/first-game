import { describe, expect, it } from 'vitest';
import { STAGES } from '../src/shared/data.ts';
import {
  CHOP_TIME, CS, DIRTY_DELAY, DONE_GRACE, DUO_BONUS, LATE_STAY, MAX_COMBO, RADIUS, RESCUE_TIME, WARN_GRACE, WASH_TIME,
  actionFor, applyInput, findTarget, makeResult, maxOrders, movePlayer, newGame, newPlayer, newStats, orderProgress, orderReward, pickBadges, starsFor, targets, tick,
  type GameState, type StationIndexHint,
} from './helpers.ts';

const DT = 1 / 40;
let seq = 1;
const run = (g: GameState, sec: number) => { for (let i = 0; i < Math.round(sec / DT); i++) tick(g, DT); };
const find = (g: GameState, t: StationIndexHint, n = 0) => g.stations.filter((s) => s.t === t || s.box === t)[n]!;
/** 스테이션 바로 앞에 세우고 바라보게 한다 */
function stand(g: GameState, pi: number, s: { x: number; y: number }) {
  const p = g.players[pi]!;
  const [dx, dy] = s.y === 0 ? [0, 1] : s.y === 5 ? [0, -1] : s.x === 0 ? [1, 0] : s.x === 12 ? [-1, 0] : [0, 1];
  p.x = s.x + 0.5 + dx! * (0.5 + RADIUS); p.y = s.y + 0.5 + dy! * (0.5 + RADIUS);
  p.fx = -dx!; p.fy = -dy!;
}
function press(g: GameState, pi = 0, hold = 0) {
  const p = g.players[pi]!;
  applyInput(p, seq++, 0, 0, true, false);
  run(g, Math.max(hold, DT));
  applyInput(p, seq++, 0, 0, false, false);
  run(g, 0.15);
}
const at = (g: GameState, s: { x: number; y: number }, pi = 0, hold = 0) => { stand(g, pi, s); press(g, pi, hold); };

describe('조리 흐름', () => {
  it('상자 → 도마 썰기(홀드) → 접시 → 서빙 → 점수', () => {
    const g = newGame(0, 2, 7);
    const p = g.players[0]!;
    at(g, find(g, 'lettuce'));
    expect(p.hold).toEqual({ k: 'i', id: 'lettuce' });
    const board = find(g, 'board');
    at(g, board, 0, CHOP_TIME + 0.1);
    expect(board.item).toEqual({ k: 'i', id: 'lettuce_c' });
    at(g, board);
    at(g, find(g, 'rack'));
    expect(p.hold).toEqual({ k: 'p', c: ['lettuce_c'] });
    expect(orderProgress(g)[0]).toEqual(['lettuce_c']);
    at(g, find(g, 'serve'));
    expect(p.hold).toBeNull();
    expect(g.served).toBe(1);
    expect(g.score).toBe(30 + g.tips);
    expect(g.tips).toBeGreaterThan(0);
    run(g, DIRTY_DELAY);
    expect(find(g, 'return').n).toBe(1);
  });

  it('버튼을 떼면 썰기가 멈추고 진행도는 남는다', () => {
    const g = newGame(0, 2, 7);
    const b = find(g, 'board');
    b.item = { k: 'i', id: 'tomato' };
    at(g, b, 0, CHOP_TIME / 2);
    const v = b.prog;
    expect(v).toBeGreaterThan(0.4);
    run(g, 1);
    expect(b.prog).toBe(v);
    expect(b.item).toEqual({ k: 'i', id: 'tomato' });
  });

  it('둘이 같이 설거지하면 혼자보다 두 배 넘게 빠르다', () => {
    const time = (n: number) => {
      const g = newGame(0, 2, 7);
      const s = find(g, 'sink'); s.n = 1;
      for (let i = 0; i < n; i++) { stand(g, i, s); applyInput(g.players[i]!, seq++, 0, 0, true, false); }
      let t = 0;
      while (s.n && t < 10) { tick(g, DT); t += DT; }
      expect(find(g, 'rack').n).toBe(STAGES[0]!.plates + 1);
      return t;
    };
    expect(time(1)).toBeCloseTo(WASH_TIME, 0);
    expect(time(1) / time(2)).toBeCloseTo(DUO_BONUS, 0);
  });

  it('조리 → 완성 → 경고 → 탐 → 살리기', () => {
    const g = newGame(1, 2, 7);
    const pan = find(g, 'pan');
    g.players[0]!.hold = { k: 'i', id: 'patty' };
    at(g, pan);
    expect(pan.cs).toBe(CS.COOK);
    run(g, 7);
    expect(pan.cs).toBe(CS.DONE);
    run(g, DONE_GRACE);
    expect(pan.cs).toBe(CS.WARN);
    expect(actionFor(g, null, pan)).toBe('cookTake'); // 경고 중에도 멀쩡히 꺼낼 수 있다
    run(g, WARN_GRACE);
    expect(pan.cs).toBe(CS.BURNT);
    expect(actionFor(g, { k: 'p', c: ['bun'] }, pan)).toBe('rescue');
    at(g, pan, 0, RESCUE_TIME + 0.1);
    expect(pan.cs).toBe(CS.DONE);
    at(g, pan);
    expect(g.players[0]!.hold).toEqual({ k: 'i', id: 'patty_k' });
    expect(g.players[0]!.stats.rescue).toBe(1);
  });

  it('주문에 없는 요리는 제출되지 않고 손에 남는다', () => {
    const g = newGame(0, 2, 7);
    g.orders = [{ id: 9, r: 'salad3', left: 50, max: 70, late: false }];
    g.players[0]!.hold = { k: 'p', c: ['lettuce_c'] };
    at(g, find(g, 'serve'));
    expect(g.served).toBe(0);
    expect(g.players[0]!.hold).toEqual({ k: 'p', c: ['lettuce_c'] });
  });

  it('쓰레기통은 내용물만 버리고 접시는 남긴다', () => {
    const g = newGame(0, 2, 7);
    g.players[0]!.hold = { k: 'p', c: ['lettuce_c'] };
    at(g, find(g, 'trash'));
    expect(g.players[0]!.hold).toEqual({ k: 'p', c: [] });
  });
});

describe('자석 보정', () => {
  it('살짝 빗나가도 가까운 유효 스테이션을 고른다', () => {
    const g = newGame(0, 2, 7);
    const b = find(g, 'board');
    // 도마 옆 조리대 앞에 섰지만 도마를 비스듬히 바라보는 상황
    const t = findTarget(g, { x: b.x + 1.25, y: 1.4, fx: -0.6, fy: -0.8 }, { k: 'i', id: 'tomato' });
    expect(g.stations[t!.i]).toBe(b);
    expect(t!.act).toBe('chopPut');
  });
  it('멀리 있는 스테이션은 잡히지 않는다', () => {
    const g = newGame(0, 2, 7);
    expect(findTarget(g, { x: 6.5, y: 3.9, fx: 0, fy: 1 }, null)?.act ?? null).toBeNull();
  });
});

describe('이동', () => {
  it('벽과 조리대를 통과하지 못한다', () => {
    for (let a = 0; a < 16; a++) {
      const p = newPlayer(2.5, 2.5);
      p.ix = Math.cos((a * Math.PI) / 8); p.iy = Math.sin((a * Math.PI) / 8);
      for (let i = 0; i < 200; i++) {
        if (i % 40 === 0) p.dashT = 0.2;
        movePlayer(p, 0.05, 3);
        expect(p.x).toBeGreaterThanOrEqual(1 + RADIUS - 1e-6);
        expect(p.x).toBeLessThanOrEqual(12 - RADIUS + 1e-6);
        expect(p.y).toBeGreaterThanOrEqual(1 + RADIUS - 1e-6);
        expect(p.y).toBeLessThanOrEqual(5 - RADIUS + 1e-6);
      }
    }
  });
  it('대시는 쿨다운이 있다', () => {
    const p = newPlayer(3, 3);
    applyInput(p, 1, 1, 0, false, true);
    applyInput(p, 2, 1, 0, false, true);
    expect(p.stats.dash).toBe(1);
  });
  it('입력 크기는 1로 제한된다', () => {
    const p = newPlayer(3, 3);
    applyInput(p, 1, 1, 1, false, false);
    expect(Math.hypot(p.ix, p.iy)).toBeCloseTo(1);
  });
});

describe('주문과 점수', () => {
  it('시간이 지나도 실패하지 않고 보너스만 사라진다', () => {
    const g = newGame(0, 2, 7);
    g.time = 999; g.combo = 2;
    run(g, STAGES[0]!.limit + 0.1);
    const o = g.orders[0]!;
    expect(o.late).toBe(true);
    expect(g.score).toBe(0);
    g.players[0]!.hold = { k: 'p', c: ['lettuce_c'] };
    g.orders = [o];
    at(g, find(g, 'serve'));
    expect(g.score).toBe(30);
    expect(g.combo).toBe(2);
  });
  it('늦은 주문은 한참 뒤 감점 없이 떠난다', () => {
    const g = newGame(0, 2, 7);
    g.time = 999; g.score = 100;
    run(g, STAGES[0]!.limit + LATE_STAY + 0.2);
    expect(g.missed).toBeGreaterThanOrEqual(1);
    expect(g.orders.some((o) => o.id === 1)).toBe(false);
    expect(g.score).toBe(100);
  });
  it('팁은 남은 시간과 콤보에 비례한다', () => {
    const o = (left: number, late = false) => ({ id: 1, r: 'salad1', left, max: 90, late });
    expect(orderReward(o(90), 0)).toEqual({ tip: 12, combo: 1 });
    expect(orderReward(o(10), 0)).toEqual({ tip: 4, combo: 1 });
    expect(orderReward(o(90), 9)).toEqual({ tip: 12 * MAX_COMBO, combo: MAX_COMBO });
    expect(orderReward(o(10, true), 3)).toEqual({ tip: 0, combo: 3 });
  });
  it('주문 수는 상한을 넘지 않고, 모두 비면 곧 새로 온다', () => {
    const g = newGame(0, 2, 7);
    for (let i = 0; i < 100; i++) { run(g, 1); expect(g.orders.length).toBeLessThanOrEqual(STAGES[0]!.maxOrders); }
    g.orders = []; g.time = 100; g.nextOrder = 1;
    run(g, 1);
    expect(g.orders.length).toBe(1);
  });
  it('별 기준과 혼자 모드 완화', () => {
    const [a, b, c] = STAGES[0]!.stars;
    expect([a - 1, a, b, c].map((s) => starsFor(0, 2, s))).toEqual([0, 1, 2, 3]);
    expect(targets(0, 1)[0]).toBeLessThan(a);
  });
  it('사람이 늘수록 주문이 많고 별 기준이 높다', () => {
    STAGES.forEach((d, st) => {
      const [two, three, four] = [2, 3, 4].map((n) => {
        const g = newGame(st, n, 7);
        expect(g.players).toHaveLength(n);
        run(g, 60);
        expect(g.orders.length).toBeLessThanOrEqual(maxOrders(st, n));
        return { made: g.orderId, star: targets(st, n)[0]!, plates: newGame(st, n, 7).stations.find((s) => s.t === 'rack')!.n };
      });
      expect(targets(st, 2)).toEqual(d.stars);
      expect(three!.made).toBeGreaterThanOrEqual(two!.made);
      expect(four!.made).toBeGreaterThan(two!.made);
      expect(two!.star).toBeLessThan(three!.star); expect(three!.star).toBeLessThan(four!.star);
      expect([three!.plates, four!.plates]).toEqual([d.plates + 1, d.plates + 2]);
    });
  });
  it('시간이 끝나면 라운드가 끝난다', () => {
    const g = newGame(0, 1, 7);
    run(g, STAGES[0]!.time + 0.1);
    expect(g.over).toBe(true);
    expect(makeResult(g).stars).toBe(0);
  });
});

describe('MVP 배지', () => {
  it('가장 두드러진 행동으로 고르고 서로 겹치지 않는다', () => {
    const a = { ...newStats(), chop: 20, serve: 2 }, b = { ...newStats(), chop: 15, serve: 9 };
    const [x, y] = pickBadges([a, b]);
    expect(x!.title).toBe('칼질 장인');
    expect(y!.title).toBe('서빙 스프린터');
    expect(x!.line).toContain('20');
  });
  it('아무것도 안 해도 배지는 있다', () => {
    expect(pickBadges([newStats()])[0]!.title).toBe('주방의 마스코트');
  });
});
