import { afterEach, describe, expect, it, vi } from 'vitest';
import { GameView } from '../src/client/view.ts';
import { SPEED } from '../src/shared/game.ts';
import type { ServerMsg } from '../src/shared/protocol.ts';
import { RoomCore, TICK } from '../src/shared/room.ts';

afterEach(() => { vi.restoreAllMocks(); });

/** 지연과 흔들림이 있는 회선에서 1번은 조작하고 2번은 지켜본다 */
function simulate(delay: () => number) {
  let now = 1000;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  const down: { at: number; to: number | null; m: ServerMsg }[] = [], up: { at: number; f: () => void }[] = [];
  let lastDown = 0, lastUp = 0, n = 0;
  const room = new RoomCore({ code: '1', solo: false }, {
    out: (to, m) => { lastDown = Math.max(lastDown, now + delay()); down.push({ at: lastDown, to, m: structuredClone(m) }); },
    token: () => `t${n++}`, seed: () => 3,
  });
  for (const name of ['a', 'b']) room.join({ name, prog: 0 });
  room.handle(0, { t: 'ready', v: true }); room.handle(1, { t: 'ready', v: true });
  const views = [new GameView(0, 0), new GameView(0, 1)];
  let nextTick = now, seq = 0, maxStep = 0, maxRemote = 0, prev: [number, number] | null = null, prevR: [number, number] | null = null;
  const dirs = [[1, 0], [0, 1], [0.7, -0.7], [-1, 0], [0, 0], [1, 0], [0, -1], [-0.7, 0.7]];
  let moved = 0;
  for (let ms = 0; ms < 15000; ms += 16) {
    now += 16;
    while (nextTick <= now) { room.tick(); nextTick += TICK * 1000; }
    while (up[0] && up[0].at <= now) up.shift()!.f();
    while (down[0] && down[0].at <= now) { const { m } = down.shift()!; if (m.t === 'snap') views.forEach((v) => v.apply(m)); }
    if (views[0]!.phase === 'playing' && ms % 384 === 0) {
      const [x, y] = ms > 13500 ? [0, 0] : dirs[(ms / 384) % dirs.length]!;
      const s = ++seq;
      views[0]!.onSent(s, x!, y!, false);
      lastUp = Math.max(lastUp, now + delay());
      up.push({ at: lastUp, f: () => room.handle(0, { t: 'in', s, x: x!, y: y!, a: false, d: false }) });
    }
    views.forEach((v) => v.update(0.016));
    const me = views[0]!.players[0], re = views[1]!.players[0];
    if (me && views[0]!.phase === 'playing') {
      if (prev) { const d = Math.hypot(me.x - prev[0], me.y - prev[1]); maxStep = Math.max(maxStep, d); moved += d; }
      prev = [me.x, me.y];
    }
    if (re) { if (prevR) maxRemote = Math.max(maxRemote, Math.hypot(re.x - prevR[0], re.y - prevR[1])); prevR = [re.x, re.y]; }
  }
  const sv = room.s.game!.players[0]!, me = views[0]!.players[0]!, re = views[1]!.players[0]!;
  return { maxStep, maxRemote, moved, err: Math.hypot(sv.x - me.x, sv.y - me.y), errR: Math.hypot(sv.x - re.x, sv.y - re.y) };
}

describe('클라이언트 예측/보간', () => {
  const frame = SPEED * 0.016;
  it.each([['와이파이(편도 15ms)', 15, 5], ['LTE(편도 60±20ms)', 60, 20]] as const)('%s에서 튀지 않고 서버 위치로 수렴한다', (_, base, jitter) => {
    let s = 7;
    const r = simulate(() => { s = (s * 16807) % 2147483647; return base + ((s / 2147483647) * 2 - 1) * jitter; });
    expect(r.moved).toBeGreaterThan(10);
    expect(r.maxStep).toBeLessThan(frame + 0.06); // 한 프레임에 눈에 띄는 순간이동이 없다
    expect(r.maxRemote).toBeLessThan(frame * 3.5);
    expect(r.err).toBeLessThan(0.03);
    expect(r.errR).toBeLessThan(0.03);
  });
});
