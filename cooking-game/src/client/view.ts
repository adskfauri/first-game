// 서버 스냅샷을 화면용 상태로 바꾼다. 내 캐릭터는 예측, 다른 사람은 100ms 뒤를 보간.
import { COLS, ROWS, stageMap } from '../shared/data.ts';
import { findTarget, movePlayer, newStations, tryDash, type GameEvent, type Item, type Mover, type Order, type Station, type Target } from '../shared/game.ts';
import type { Phase, Snap } from '../shared/protocol.ts';

const INTERP_MS = 100;
const BUMP_RUN = 0.5; // 이만큼은 달려온 대시만 부딪힌 것으로 친다(칸)
export interface ViewPlayer { x: number; y: number; fx: number; fy: number; hold: Item | null; work: number; moving: boolean; dash: boolean; walk: number }
interface Sample { t: number; x: number; y: number; fx: number; fy: number; m: number; d: number }

export class GameView {
  stage: number; me: number;
  stations: Station[]; orders: Order[] = [];
  players: ViewPlayer[] = [];
  phase: Phase = 'countdown';
  time = 0; score = 0; combo = 0; served = 0; cd = 0;
  pred: Mover | null = null;
  target: Target | null = null;
  private samples: Sample[][] = [];
  private offset: number | null = null;
  private hist: { t: number; x: number; y: number }[] = [];
  private sent = new Map<number, number>();
  /** 대시로 세게 부딪힌 순간들(화면 연출용). 쓰는 쪽에서 비운다 */
  bumps: GameEvent[] = [];
  private runs: ({ x: number; y: number; hit: boolean } | null)[] = [];
  lastSnap = performance.now();
  ordersRev = 0;

  constructor(stage: number, me: number) { this.stage = stage; this.me = me; this.stations = newStations(stage); }

  apply(s: Snap) {
    const now = performance.now();
    this.lastSnap = now;
    this.phase = s.ph; this.time = s.time; this.score = s.score; this.combo = s.combo; this.served = s.served; this.cd = s.cd;
    if (s.st) {
      for (const v of this.stations) { v.item = null; v.prog = 0; v.c = []; v.cs = 0; v.ct = 0; v.n = 0; }
      for (const o of s.st) {
        const v = this.stations[o.i]!;
        v.item = o.it ?? null; v.prog = o.p ?? 0; v.c = o.c ?? []; v.cs = o.s ?? 0; v.ct = o.ct ?? 0; v.n = o.n ?? 0;
      }
    }
    if (s.or) this.orders = s.or;
    this.ordersRev++;
    const off = now - s.now;
    if (this.offset === null || Math.abs(off - this.offset) > 250) { this.offset = off; this.samples = []; }
    else this.offset += (off - this.offset) * (off < this.offset ? 0.2 : 0.04); // 빠르게 도착한 쪽을 더 믿는다
    s.pl.forEach((p, i) => {
      const v = (this.players[i] ??= { x: p.x, y: p.y, fx: p.fx, fy: p.fy, hold: null, work: -1, moving: false, dash: false, walk: 0 });
      v.hold = p.h; v.work = p.w;
      if (i === this.me) this.reconcile(p, now);
      else {
        const b = (this.samples[i] ??= []);
        b.push({ t: s.now, x: p.x, y: p.y, fx: p.fx, fy: p.fy, m: p.m, d: p.d });
        if (b.length > 30) b.shift();
      }
    });
  }

  /** 서버가 확인한 입력 시점의 내 과거 예측 위치와 비교해, 어긋난 만큼 부드럽게 당긴다 */
  private reconcile(p: Snap['pl'][number], now: number) {
    if (!this.pred || this.phase !== 'playing') {
      this.pred = { x: p.x, y: p.y, fx: p.fx, fy: p.fy, ix: 0, iy: 0, dashT: 0, dashCd: 0 };
      this.hist = [];
      return;
    }
    const sentAt = this.sent.get(p.a);
    if (sentAt === undefined) return;
    for (const q of this.sent.keys()) if (q < p.a) this.sent.delete(q);
    const t = sentAt + p.g;
    if (t > now + 5) return;
    let h = this.hist[0];
    for (let i = this.hist.length - 1; i >= 0; i--) if (this.hist[i]!.t <= t) {
      const a = this.hist[i]!, b = this.hist[i + 1] ?? a, k = b.t > a.t ? Math.min(1, (t - a.t) / (b.t - a.t)) : 0;
      h = { t, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
      break;
    }
    if (!h) return;
    const ex = p.x - h.x, ey = p.y - h.y, e = Math.hypot(ex, ey);
    if (e < 0.02) return;
    const k = e > 1.5 ? 1 : e > 0.4 ? 0.3 : 0.12;
    this.pred.x += ex * k; this.pred.y += ey * k;
    for (const v of this.hist) { v.x += ex * k; v.y += ey * k; }
  }

  /** 입력을 서버로 보낸 순간 호출한다. */
  onSent(seq: number, x: number, y: number, dash: boolean): boolean {
    this.sent.set(seq, performance.now());
    const p = this.pred;
    if (!p || this.phase !== 'playing') return false;
    p.ix = x; p.iy = y;
    const m = Math.hypot(x, y);
    if (dash && m > 0.1) { p.fx = x / m; p.fy = y / m; }
    return dash && tryDash(p);
  }

  update(dt: number) {
    const now = performance.now(), me = this.players[this.me], p = this.pred;
    if (me && p) {
      if (this.phase === 'playing') movePlayer(p, dt, this.stage);
      this.hist.push({ t: now, x: p.x, y: p.y });
      while (this.hist.length > 180) this.hist.shift();
      me.x = p.x; me.y = p.y; me.fx = p.fx; me.fy = p.fy;
      me.moving = Math.hypot(p.ix, p.iy) > 0.1 && this.phase === 'playing'; me.dash = p.dashT > 0;
      if (me.work >= 0 && !me.moving) {
        const s = this.stations[me.work]!, dx = s.x + 0.5 - p.x, dy = s.y + 0.5 - p.y, d = Math.hypot(dx, dy) || 1;
        me.fx = dx / d; me.fy = dy / d;
      }
      this.target = findTarget(this, p, me.hold);
    }
    const rt = now - (this.offset ?? now) - INTERP_MS;
    this.players.forEach((v, i) => {
      if (i !== this.me) {
        const b = this.samples[i];
        if (!b?.length) return;
        let j = b.length - 1;
        while (j > 0 && b[j]!.t > rt) j--;
        const a = b[j]!, n = b[j + 1] ?? a, k = n.t > a.t ? Math.max(0, Math.min(1, (rt - a.t) / (n.t - a.t))) : 0;
        v.x = a.x + (n.x - a.x) * k; v.y = a.y + (n.y - a.y) * k;
        const fx = a.fx + (n.fx - a.fx) * k, fy = a.fy + (n.fy - a.fy) * k, m = Math.hypot(fx, fy) || 1;
        v.fx = fx / m; v.fy = fy / m; v.moving = n.m === 1 && this.phase === 'playing'; v.dash = n.d === 1;
      }
      v.walk = v.moving || v.dash ? v.walk + dt * (v.dash ? 22 : 13) : 0;
    });
    this.players.forEach((_, i) => this.bump(i));
  }
  /** 대시 중 바로 앞이 가구나 다른 요리사면 한 번만 알린다. 위치는 바꾸지 않는다 */
  private bump(i: number) {
    const v = this.players[i]!;
    if (!v.dash || this.phase !== 'playing') { this.runs[i] = null; return; }
    const r = (this.runs[i] ??= { x: v.x, y: v.y, hit: false });
    if (r.hit || Math.hypot(v.x - r.x, v.y - r.y) < BUMP_RUN) return;
    const x = v.x + v.fx * 0.4, y = v.y + v.fy * 0.4, tx = Math.floor(x), ty = Math.floor(y);
    const who = this.players.findIndex((o, k) => k !== i && Math.hypot(o.x - x, o.y - y) < 0.3);
    if (who < 0 && tx >= 0 && ty >= 0 && tx < COLS && ty < ROWS && this.map.index[ty * COLS + tx]! < 0) return;
    r.hit = true;
    this.bumps.push({ k: 'bump', x, y, p: i, ...(who < 0 ? {} : { v: who }) });
  }
  get map() { return stageMap(this.stage); }
}
