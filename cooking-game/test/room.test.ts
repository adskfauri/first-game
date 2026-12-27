import { describe, expect, it } from 'vitest';
import { STAGES } from '../src/shared/data.ts';
import { parseClient, type ServerMsg, type Snap } from '../src/shared/protocol.ts';
import { COUNTDOWN, RESUME_COUNTDOWN, RoomCore, TICK, type Joiner, type RoomSave } from '../src/shared/room.ts';
import { bot, newMem } from './bot.ts';

function make(solo = false, save?: RoomSave) {
  const log: { to: number | null; m: ServerMsg }[] = [];
  const room = new RoomCore(save ?? { code: '12345', solo, uid: 'u' }, {
    out: (to, m) => log.push({ to, m: structuredClone(m) }), seed: () => 42,
  });
  const run = (sec: number) => { for (let i = 0; i < Math.round(sec / TICK); i++) room.tick(); };
  const last = <T extends ServerMsg['t']>(t: T) => log.filter((l) => l.m.t === t).at(-1)?.m as Extract<ServerMsg, { t: T }>;
  return { room, log, run, last };
}
const J = (name: string): Joiner => ({ id: name, name, prog: 0 });
function started(names = ['남편', '아내']) {
  const r = make();
  names.forEach((n) => r.room.join(J(n)));
  names.forEach((_, i) => r.room.handle(i, { t: 'ready', v: true }));
  r.run(COUNTDOWN + 0.1);
  return r;
}

const last3 = (log: { m: ServerMsg }[]) => (log.filter((l) => l.m.t === 'result').at(-1)!.m as Extract<ServerMsg, { t: 'result' }>).badges.length;

describe('방 상태 전이', () => {
  it('네 명까지만 들어올 수 있다', () => {
    const { room } = make();
    expect(['a', 'b', 'c', 'd', 'e'].map((n) => room.join(J(n)))).toEqual([0, 1, 2, 3, -1]);
  });
  it.each([3, 4])('%i명: 모두 준비해야 시작하고 사람 수만큼 요리사가 나온다', (n) => {
    const { room, last } = make();
    for (let i = 0; i < n; i++) room.join(J(`p${i}`));
    for (let i = 0; i < n; i++) { expect(room.s.phase).toBe('lobby'); room.handle(i, { t: 'ready', v: true }); }
    expect(room.s.phase).toBe('countdown');
    expect(last('snap').pl).toHaveLength(n);
  });
  it('가운데 자리가 비면 시작할 때 당겨 앉고 새 번호를 알린다', () => {
    const { room, log, run } = make();
    for (const n of ['a', 'b', 'c', 'd']) room.join(J(n));
    room.handle(1, { t: 'leave' });
    for (const i of [0, 2]) room.handle(i, { t: 'ready', v: true });
    log.length = 0;
    room.handle(3, { t: 'ready', v: true });
    expect(room.s.slots.map((p) => p?.name)).toEqual(['a', 'c', 'd', undefined]);
    expect(room.s.game!.players).toHaveLength(3);
    expect(log.slice(0, 3).map((l) => l.m)).toEqual([0, 1, 2].map((you) => ({ t: 'welcome', you, code: '12345' })));
    run(COUNTDOWN + STAGES[0]!.time + 1);
    expect(room.s.pending.map((p) => p.id)).toEqual(['a', 'c', 'd']);
    expect(last3(log)).toBe(3);
  });
  it('남은 사람이 모두 준비한 상태에서 한 명이 나가면 바로 시작한다', () => {
    const { room } = make();
    for (const n of ['a', 'b', 'c']) room.join(J(n));
    room.handle(0, { t: 'ready', v: true }); room.handle(1, { t: 'ready', v: true });
    room.handle(2, { t: 'leave' });
    expect(room.s.phase).toBe('countdown');
  });
  it('끊긴 사람만 뺄 수 있고, 혼자 남으면 시작하지 않는다', () => {
    const { room } = make();
    for (const n of ['a', 'b', 'c']) room.join(J(n));
    room.handle(0, { t: 'kick', i: 1 });
    expect(room.s.slots[1]?.name).toBe('b');
    room.disconnect(1); room.disconnect(2);
    room.handle(0, { t: 'ready', v: true });
    room.handle(0, { t: 'kick', i: 1 }); room.handle(0, { t: 'kick', i: 2 }); room.handle(0, { t: 'kick', i: 3 });
    expect(room.s.slots.filter((p) => p)).toHaveLength(1);
    expect(room.s.phase).toBe('lobby');
  });
  it('요리 중에는 빈자리가 있어도 새 사람이 못 들어오고, 끝나면 들어와 다음 판부터 함께한다', () => {
    const { room, run } = started();
    expect(room.join(J('손님'))).toBe(-1);
    run(STAGES[0]!.time + 1);
    expect(room.s.phase).toBe('result');
    expect(room.join(J('손님'))).toBe(2);
    room.handle(0, { t: 'retry' });
    expect(room.s.game!.players).toHaveLength(3);
  });
  it('셋 중 한 명이 끊기면 멈추고, 남은 둘이 이어 가다 돌아오면 합류한다', () => {
    const { room, run } = started(['a', 'b', 'c']);
    room.disconnect(1);
    expect(room.s.phase).toBe('paused');
    room.handle(2, { t: 'alone' });
    run(RESUME_COUNTDOWN + 0.1);
    expect(room.s.phase).toBe('playing');
    expect(room.join(J('b'))).toBe(1);
    expect(room.s.phase).toBe('playing');
  });
  it('2인용이던 때 저장된 방도 이어지고 네 자리로 늘어난다', () => {
    const { room, run } = started();
    run(5);
    const save = JSON.parse(JSON.stringify(room.s)) as RoomSave;
    save.slots.length = 2;
    const b = make(false, save);
    b.room.markRestored([0, 1]);
    b.room.handle(0, { t: 'resume' });
    b.run(RESUME_COUNTDOWN + 1);
    expect(b.room.s.phase).toBe('playing');
    b.room.handle(0, { t: 'pause' }); b.room.handle(0, { t: 'lobby' });
    expect(b.room.join(J('c'))).toBe(2);
  });
  it('둘 다 준비해야 카운트다운 → 플레이', () => {
    const { room, run } = make();
    room.join(J('a'));
    room.handle(0, { t: 'ready', v: true });
    expect(room.s.phase).toBe('lobby');
    room.join(J('b'));
    room.handle(1, { t: 'ready', v: true });
    expect(room.s.phase).toBe('countdown');
    run(COUNTDOWN + 0.05);
    expect(room.s.phase).toBe('playing');
  });
  it('잠긴 스테이지는 고를 수 없고, 스테이지를 바꾸면 준비가 풀린다', () => {
    const { room } = make();
    room.join({ ...J('a'), prog: 1 }); room.join(J('b'));
    room.handle(0, { t: 'ready', v: true });
    room.handle(1, { t: 'stage', i: 3 });
    expect(room.s.stage).toBe(0);
    room.handle(1, { t: 'stage', i: 1 });
    expect(room.s.stage).toBe(1);
    expect(room.s.slots[0]!.ready).toBe(false);
  });
  it('이탈하면 멈추고, 같은 프로필로 돌아오면 이어서 시작한다', () => {
    const { room, run } = started();
    run(5);
    const time = room.s.game!.time;
    room.disconnect(1);
    expect(room.s.phase).toBe('paused');
    run(5);
    expect(room.s.game!.time).toBe(time);
    expect(room.join(J('아내'))).toBe(1);
    expect(room.s.phase).toBe('countdown');
    run(RESUME_COUNTDOWN + 0.05);
    expect(room.s.phase).toBe('playing');
    expect(room.s.game!.time).toBeCloseTo(time, 0);
  });
  it('상대가 없어도 혼자 계속할 수 있고, 나중에 상대가 합류할 수 있다', () => {
    const { room, run } = started();
    room.disconnect(0);
    room.handle(1, { t: 'resume' });
    expect(room.s.phase).toBe('paused');
    room.handle(1, { t: 'alone' });
    run(RESUME_COUNTDOWN + 0.1);
    expect(room.s.phase).toBe('playing');
    expect(room.join(J('남편'))).toBe(0);
    expect(room.s.phase).toBe('playing');
  });
  it('라운드 중 끊긴 자리는 남이 앉을 수 없고, 로비에서는 앉을 수 있다', () => {
    const { room } = started();
    room.disconnect(1);
    expect(room.join(J('손님'))).toBe(-1);
    room.handle(0, { t: 'lobby' });
    expect(room.join(J('손님'))).toBe(1);
    expect(room.s.slots.filter((p) => p)).toHaveLength(2);
  });
  it('라운드가 끝나면 두 사람 몫의 기록이 저장 대기열에 쌓이고, 혼자 연습은 쌓이지 않는다', () => {
    const { room, run } = started();
    run(STAGES[0]!.time + 1);
    expect(room.s.pending.map((p) => p.id)).toEqual(['남편', '아내']);
    expect(room.s.pending[0]!.rec).toMatchObject({ key: 'u:1', stage: 0, score: 0, stars: 0 });
    const solo = make(true);
    solo.room.join(J('나')); solo.room.handle(0, { t: 'ready', v: true });
    solo.run(COUNTDOWN + STAGES[0]!.time + 1);
    expect(solo.room.s.phase).toBe('result');
    expect(solo.room.s.pending).toEqual([]);
  });
  it('일시정지와 재개', () => {
    const { room, run } = started();
    room.handle(0, { t: 'pause' });
    expect(room.s.phase).toBe('paused');
    room.handle(1, { t: 'resume' });
    run(RESUME_COUNTDOWN + 0.05);
    expect(room.s.phase).toBe('playing');
  });
  it('새로고침(일시정지 직후 끊김)도 돌아오면 자동으로 이어진다', () => {
    const { room } = started();
    room.handle(1, { t: 'pause' });
    room.disconnect(1);
    room.join(J('아내'));
    expect(room.s.phase).toBe('countdown');
  });
  it('결과 → 재도전 / 별 1개면 다음 스테이지 해금', () => {
    const { room, run, last } = started();
    run(STAGES[0]!.time + 1);
    expect(room.s.phase).toBe('result');
    expect(last('result').stars).toBe(0);
    expect(room.s.unlocked).toBe(0);
    room.handle(0, { t: 'next' });
    expect(room.s.phase).toBe('result');
    room.handle(0, { t: 'retry' });
    expect(room.s.phase).toBe('countdown');
    run(COUNTDOWN + 1);
    room.s.game!.score = STAGES[0]!.stars[0];
    run(STAGES[0]!.time);
    expect(last('result').stars).toBe(1);
    expect(room.s.unlocked).toBe(1);
    room.handle(1, { t: 'next' });
    expect(room.s.stage).toBe(1);
    expect(room.s.phase).toBe('countdown');
  });
  it('로비에서 나가면 자리가 비고 새 사람이 들어올 수 있다', () => {
    const { room } = make();
    room.join(J('a')); room.join(J('b'));
    room.handle(0, { t: 'leave' });
    expect(room.s.slots[0]).toBeNull();
    expect(room.join(J('c'))).toBe(0);
  });
  it('저장했다가 되살려도 라운드가 이어진다', () => {
    const { room, run } = started();
    run(10);
    const save = JSON.parse(JSON.stringify(room.s)) as RoomSave;
    const b = make(false, structuredClone(save));
    b.room.markRestored([]);
    expect(b.room.s.phase).toBe('paused');
    b.room.join(J('남편'));
    expect(b.room.s.phase).toBe('paused');
    b.room.join(J('아내'));
    b.run(RESUME_COUNTDOWN + 1);
    expect(b.room.s.phase).toBe('playing');
    expect(b.room.s.game!.time).toBeLessThan(save.game!.time);
  });
  it('순서가 뒤바뀐 입력은 무시한다', () => {
    const { room } = started();
    room.handle(0, { t: 'in', s: 5, x: 1, y: 0, a: false, d: false });
    room.handle(0, { t: 'in', s: 4, x: -1, y: 0, a: false, d: false });
    expect(room.s.game!.players[0]!.ix).toBe(1);
  });
  it('스냅샷은 초당 20회', () => {
    const { log, run } = started();
    log.length = 0; run(1);
    expect(log.filter((l) => l.m.t === 'snap')).toHaveLength(20);
  });
  it('변하지 않은 스테이션/주문은 스냅샷에서 생략한다', () => {
    const { log, run } = started();
    log.length = 0; run(0.4);
    const snaps = log.map((l) => l.m).filter((m): m is Snap => m.t === 'snap');
    expect(snaps.filter((s) => s.st).length).toBeLessThan(3);
  });
});

describe('봇 플레이로 클리어 가능 검증', () => {
  it.each(STAGES.map((s, i) => [s.name, i] as const))('%s: 1~4명 모두 별 1개 이상', (_, stage) => {
    for (const n of [1, 2, 3, 4]) {
      const { room, last } = make(n === 1);
      for (let i = 0; i < n; i++) room.join({ ...J(`봇${i}`), prog: 5 });
      room.handle(0, { t: 'stage', i: stage });
      for (let i = 0; i < n; i++) room.handle(i, { t: 'ready', v: true });
      const mem = Array.from({ length: n }, newMem);
      for (let s = 1; room.s.phase !== 'result' && s < 20000; s++) {
        if (room.s.phase === 'playing') for (let i = 0; i < n; i++) {
          const o = bot(room.s.game!, i, mem[i]!, mem);
          room.handle(i, { t: 'in', s, x: o.x, y: o.y, a: o.act, d: o.dash });
        }
        room.tick();
      }
      expect(last('result').stars).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('클라이언트 메시지 검증', () => {
  it('범위를 벗어난 입력과 깨진 메시지를 버린다', () => {
    const ok = { t: 'in', s: 1, x: 0.5, y: -0.5, a: 1, d: 0 };
    expect(parseClient(JSON.stringify(ok))).toEqual({ t: 'in', s: 1, x: 0.5, y: -0.5, a: true, d: false });
    for (const bad of [{ ...ok, x: 9 }, { ...ok, y: null }, { ...ok, s: 1.5 }, { t: 'stage', i: 99 }, { t: 'ping', k: 7 }, { t: 'kick', i: 4 }, { t: 'kick' }, { t: 'hack' }, null, 3]) {
      expect(parseClient(JSON.stringify(bad))).toBeNull();
    }
    expect(parseClient('{')).toBeNull();
    expect(parseClient('x'.repeat(600))).toBeNull();
    expect(parseClient(new ArrayBuffer(4))).toBeNull();
  });
  it('입장에는 올바른 닉네임과 세션이 필요하다', () => {
    const ok = { t: 'join', name: '여보', session: 'a'.repeat(64) };
    expect(parseClient(JSON.stringify(ok))).toEqual(ok);
    for (const bad of [{ ...ok, session: '' }, { ...ok, session: 'A'.repeat(64) }, { ...ok, name: '나' }, { t: 'join', name: '여보' }]) expect(parseClient(JSON.stringify(bad))).toBeNull();
  });
});
