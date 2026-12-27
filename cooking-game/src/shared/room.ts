// 방 상태 기계: 로비 → 카운트다운 → 플레이 ↔ 일시정지 → 결과. 네트워크와 무관한 순수 로직.
import { STAGES } from './data.ts';
import { applyInput, makeResult, newGame, ping, tick, type GameState, type Result } from './game.ts';
import type { RoundRecord } from './profile.ts';
import type { ClientMsg, Phase, RoomInfo, ServerMsg, Snap, SnapStation } from './protocol.ts';

export const TICK = 1 / 40;
export const SNAP_EVERY = 2; // 40Hz 시뮬레이션, 20Hz 스냅샷
export const COUNTDOWN = 4;
export const RESUME_COUNTDOWN = 3;
export const MAX_CREW = 4;

export interface Slot { id: string; name: string; ready: boolean; online: boolean }
/** 입장하는 사람. id는 프로필 열쇠, prog는 해금된 스테이지 */
export interface Joiner { id: string; name: string; prog: number }
/** 아직 프로필에 저장하지 못한 라운드 결과 */
export interface Pending { id: string; rec: RoundRecord }
export interface RoomSave {
  v: 1; code: string; solo: boolean; slots: (Slot | null)[]; phase: Phase; cd: number; stage: number; unlocked: number;
  reason: string; alone: boolean; game: GameState | null; result: Result | null; round: number;
  uid: string; pending: Pending[];
}

const r2 = (v: number) => Math.round(v * 100) / 100;
const r3 = (v: number) => Math.round(v * 1000) / 1000;

export class RoomCore {
  s: RoomSave;
  /** slot이 null이면 전원에게 */
  private out: (slot: number | null, msg: ServerMsg) => void;
  private seed: () => number;
  /** 시작할 때 빈자리를 당기면서 자리 번호가 바뀌면 알린다. to[옛 번호] = 새 번호 */
  private moved: (to: number[]) => void;
  /** 테스트용 라운드 길이(초). 0이면 스테이지 기본값 */
  private roundTime: number;
  private ticks = 0;
  private lastSt = '';
  private lastOr = '';
  private clock = 0;

  constructor(
    init: { code: string; solo: boolean; uid?: string } | RoomSave,
    io: { out: (slot: number | null, msg: ServerMsg) => void; seed: () => number; roundTime?: number; moved?: (to: number[]) => void },
  ) {
    this.out = io.out; this.seed = io.seed; this.roundTime = io.roundTime ?? 0; this.moved = io.moved ?? (() => {});
    this.s = 'v' in init ? init : {
      v: 1, code: init.code, solo: init.solo, slots: init.solo ? [null] : Array<null>(MAX_CREW).fill(null), phase: 'lobby', cd: 0, stage: 0,
      unlocked: 0, reason: '', alone: false, game: null, result: null, round: 0,
      uid: init.uid ?? '', pending: [],
    };
    while (!this.s.solo && this.s.slots.length < MAX_CREW) this.s.slots.push(null); // 2인용이던 때 저장된 방
  }

  /** 저장된 방을 되살릴 때: 접속이 모두 끊긴 상태로 보고, 진행 중이던 라운드는 멈춰 둔다. */
  markRestored(onlineSlots: number[]) {
    this.s.slots.forEach((p, i) => { if (p) p.online = onlineSlots.includes(i); });
    if (this.active) { this.s.phase = 'paused'; this.s.reason = 'offline'; }
  }

  get active() { return this.s.phase === 'playing' || this.s.phase === 'countdown'; }
  get anyOnline() { return this.s.slots.some((p) => p?.online); }
  private get allOnline() { return this.s.slots.every((p) => !p || p.online); }
  private get seated() { return this.s.slots.filter((p) => p).length; }

  // ---- 입장/퇴장 ----
  /**
   * 앉을 자리: 내가 앉았던 자리 → 빈자리 → (라운드 중이 아니면) 끊긴 자리. 없으면 -1
   * 라운드 중에는 하던 사람만 돌아올 수 있다.
   */
  pickSlot(id: string): number {
    const { slots, phase } = this.s;
    const mine = slots.findIndex((p) => p?.id === id);
    if (mine >= 0) return mine;
    if (phase !== 'lobby' && phase !== 'result') return -1;
    const empty = slots.findIndex((p) => !p);
    return empty >= 0 ? empty : slots.findIndex((p) => !p!.online);
  }

  /** 성공하면 자리 번호, 자리가 없으면 -1 */
  join(m: Joiner): number {
    const { slots } = this.s;
    const i = this.pickSlot(m.id);
    if (i < 0) return -1;
    if (slots[i]?.id !== m.id) slots[i] = { id: m.id, name: m.name, ready: false, online: true };
    else Object.assign(slots[i]!, { online: true, name: m.name });
    this.s.unlocked = Math.max(this.s.unlocked, m.prog);
    this.out(i, { t: 'welcome', you: i, code: this.s.code });
    this.stopPlayer(i);
    if (this.s.phase === 'paused' && this.s.reason === 'offline' && this.allOnline) this.countdown(RESUME_COUNTDOWN);
    this.lastSt = this.lastOr = '';
    this.sendRoom();
    if (this.s.game) this.sendSnap();
    if (this.s.phase === 'result' && this.s.result) this.out(i, { t: 'result', ...this.s.result });
    return i;
  }

  disconnect(i: number) {
    const p = this.s.slots[i];
    if (!p || !p.online) return;
    p.online = false; p.ready = false;
    this.stopPlayer(i);
    if (this.active && !(this.s.alone && this.anyOnline)) { this.s.phase = 'paused'; this.s.reason = 'offline'; }
    // 새로고침·앱 전환은 "일시정지 후 끊김"으로 들어온다. 돌아오면 자동으로 이어지게 한다
    else if (this.s.phase === 'paused' && this.s.reason === `player${i}`) this.s.reason = 'offline';
    if (!this.anyOnline) this.s.alone = false;
    this.sendRoom();
  }

  private leave(i: number) {
    const mid = this.active || this.s.phase === 'paused';
    this.disconnect(i);
    if (!mid) { this.s.slots[i] = null; if (this.s.phase === 'result') this.toLobby(); else if (!this.tryStart()) this.sendRoom(); }
    // 라운드 중이면 자리를 남겨 두어 다시 들어올 수 있게 한다
  }

  private stopPlayer(i: number) {
    const p = this.s.game?.players[i];
    if (p) { p.ix = p.iy = 0; p.act = p.press = false; p.work = -1; p.seq = 0; p.age = 0; }
  }

  // ---- 메시지 ----
  handle(i: number, m: ClientMsg) {
    const s = this.s, me = s.slots[i];
    if (!me) return;
    switch (m.t) {
      case 'in': {
        const p = s.game?.players[i];
        if (s.phase === 'playing' && p && m.s > p.seq) applyInput(p, m.s, m.x, m.y, m.a, m.d);
        return;
      }
      case 'ping':
        if (s.phase === 'playing' && s.game) ping(s.game, i, m.k);
        return;
      case 'stage':
        if (s.phase !== 'lobby' || m.i > s.unlocked || m.i === s.stage) return;
        s.stage = m.i;
        s.slots.forEach((p) => { if (p) p.ready = false; });
        this.sendRoom();
        return;
      case 'ready':
        if (s.phase !== 'lobby') return;
        me.ready = m.v;
        if (!this.tryStart()) this.sendRoom();
        return;
      case 'kick': // 연결이 끊긴 채 돌아오지 않는 사람 때문에 시작하지 못하는 일이 없게
        if ((s.phase !== 'lobby' && s.phase !== 'result') || !s.slots[m.i] || s.slots[m.i]!.online) return;
        s.slots[m.i] = null;
        if (!this.tryStart()) this.sendRoom();
        return;
      case 'pause':
        if (!this.active) return;
        s.phase = 'paused'; s.reason = `player${i}`;
        s.game!.players.forEach((_, k) => this.stopPlayer(k));
        this.sendRoom();
        return;
      case 'resume':
        if (s.phase !== 'paused' || (!this.allOnline && !s.alone)) return;
        this.countdown(RESUME_COUNTDOWN); this.sendRoom();
        return;
      case 'alone':
        if (s.phase !== 'paused' || this.allOnline) return;
        s.alone = true; this.countdown(RESUME_COUNTDOWN); this.sendRoom();
        return;
      case 'retry': case 'next': {
        const midRetry = m.t === 'retry' && s.phase === 'paused';
        if (s.phase !== 'result' && !midRetry) return;
        if (!this.allOnline || (!s.solo && this.seated < 2)) { this.out(i, { t: 'err', code: 'partner', msg: '모두 돌아오면 시작할 수 있어요. 로비에서 빈자리를 정리해도 돼요.' }); return; }
        const to = m.t === 'next' ? s.stage + 1 : s.stage;
        if (to <= s.unlocked && STAGES[to]) this.start(to);
        return;
      }
      case 'lobby':
        if (s.phase === 'result' || s.phase === 'paused') this.toLobby();
        return;
      case 'leave': this.leave(i); return;
      case 'join': return;
    }
  }

  private toLobby() {
    const s = this.s;
    s.phase = 'lobby'; s.game = null; s.result = null; s.alone = false; s.reason = '';
    s.slots.forEach((p, i) => { if (p) { p.ready = false; if (!p.online) s.slots[i] = null; } });
    this.sendRoom();
  }

  /** 앉은 사람이 모두 준비했으면 시작한다. 혼자 연습이 아니면 두 명부터 */
  private tryStart(): boolean {
    const s = this.s;
    if (s.phase !== 'lobby' || this.seated < (s.solo ? 1 : 2) || !s.slots.every((p) => !p || (p.online && p.ready))) return false;
    this.start(s.stage);
    return true;
  }

  /** 게임은 0번부터 빈틈없이 앉은 자리로 돌아간다 */
  private packSlots() {
    const s = this.s, size = s.slots.length, to: number[] = [];
    let n = 0;
    s.slots.forEach((p, i) => { to[i] = p ? n++ : -1; });
    if (to.every((v, i) => v < 0 || v === i)) return;
    s.slots = s.slots.filter((p) => p);
    while (s.slots.length < size) s.slots.push(null);
    this.moved(to);
    for (let i = 0; i < n; i++) this.out(i, { t: 'welcome', you: i, code: s.code });
  }

  private countdown(sec: number) {
    this.s.phase = 'countdown'; this.s.cd = sec; this.s.reason = '';
    this.s.game!.players.forEach((_, k) => this.stopPlayer(k));
  }

  private start(stage: number) {
    const s = this.s;
    this.packSlots();
    s.stage = stage; s.round++; s.alone = false; s.result = null;
    s.game = newGame(stage, this.seated, this.seed());
    if (this.roundTime > 0) s.game.time = this.roundTime;
    this.lastSt = this.lastOr = '';
    this.countdown(COUNTDOWN);
    this.sendRoom(); this.sendSnap();
  }

  // ---- 진행 ----
  /** TICK 간격으로 호출한다. */
  tick() {
    const s = this.s, g = s.game;
    if (!g || !this.active) return;
    this.clock += TICK;
    if (s.phase === 'countdown') {
      s.cd -= TICK;
      if (s.cd <= 0) { s.cd = 0; s.phase = 'playing'; this.sendRoom(); }
    } else {
      tick(g, TICK);
      if (g.over) { this.finish(); return; }
    }
    if (++this.ticks % SNAP_EVERY === 0) this.sendSnap();
  }

  private finish() {
    const s = this.s;
    this.sendSnap();
    const r = makeResult(s.game!);
    if (r.stars > 0) s.unlocked = Math.max(s.unlocked, Math.min(STAGES.length - 1, s.stage + 1));
    s.result = { ...r, unlocked: s.unlocked };
    if (!s.solo) s.slots.forEach((p, i) => {
      if (p) s.pending.push({ id: p.id, rec: { key: `${s.uid}:${s.round}`, stage: s.stage, score: r.score, stars: r.stars, served: r.stats[i]!.serve, badge: r.badges[i]!.title } });
    });
    s.phase = 'result';
    s.slots.forEach((p) => { if (p) p.ready = false; });
    this.sendRoom();
    this.out(null, { t: 'result', ...s.result });
  }

  sendRoom() {
    const s = this.s;
    const msg: RoomInfo = {
      t: 'room', phase: s.phase, solo: s.solo, stage: s.stage, unlocked: s.unlocked, reason: s.reason, round: s.round,
      players: s.slots.map((p) => p && { name: p.name, ready: p.ready, online: p.online }),
    };
    this.out(null, msg);
  }

  /** 스테이션·주문은 바뀐 경우에만 싣는다(순서가 보장되는 WebSocket이라 안전). */
  private sendSnap() {
    const s = this.s, g = s.game!;
    const st: SnapStation[] = [];
    g.stations.forEach((v, i) => {
      if (!v.item && !v.prog && !v.c.length && !v.n) return;
      const o: SnapStation = { i };
      if (v.item) o.it = v.item;
      if (v.prog) o.p = r2(v.prog);
      if (v.c.length) { o.c = v.c; o.s = v.cs; o.ct = Math.round(v.ct * 5) / 5; }
      if (v.n) o.n = v.n;
      st.push(o);
    });
    const or = g.orders.map((o) => ({ ...o, left: Math.round(o.left * 2) / 2 }));
    const msg: Snap = {
      t: 'snap', ph: s.phase, cd: r2(s.cd), now: Math.round(this.clock * 1000), time: r2(g.time), score: g.score, combo: g.combo,
      served: g.served,
      pl: g.players.map((p) => ({
        x: r3(p.x), y: r3(p.y), fx: r2(p.fx), fy: r2(p.fy), h: p.hold, w: p.work, d: p.dashT > 0 ? 1 : 0,
        m: Math.hypot(p.ix, p.iy) > 0.1 ? 1 : 0, a: p.seq, g: Math.round(p.age * 1000),
      })),
    };
    const a = JSON.stringify(st), b = JSON.stringify(or);
    if (a !== this.lastSt) { msg.st = st; this.lastSt = a; }
    if (b !== this.lastOr) { msg.or = or; this.lastOr = b; }
    if (g.events.length) { msg.ev = g.events; g.events = []; }
    this.out(null, msg);
  }
}
