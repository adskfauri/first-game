// Canvas 2D 렌더러. 정적인 것(바닥·가구)은 미리 그려 두고, 매 프레임은 움직이는 것만 그린다.
import { COLS, ROWS, STAGES, matchCook, type Theme } from '../shared/data.ts';
import { CS, isTool, type GameEvent, type Item, type Station } from '../shared/game.ts';
import { Juice, Reaction, isMine, reactTo, squash, stationAt } from './juice.ts';
import type { GameView, ViewPlayer } from './view.ts';
import { sprite } from './sprites.ts';

type C = CanvasRenderingContext2D;
const LIFT = 0.2; // 가구 높이(타일 단위)
export const PCOL = [
  { main: '#3b9fe8', dark: '#1f6fae', light: '#d7eefe' },
  { main: '#ff7597', dark: '#c4405f', light: '#ffe1e8' },
  { main: '#3fb765', dark: '#237a40', light: '#d6f5de' },
  { main: '#f79a1e', dark: '#a85f08', light: '#ffecc9' },
];

interface Particle { x: number; y: number; vx: number; vy: number; g: number; life: number; max: number; r: number; kind: 'puff' | 'dot' | 'star' | 'heart' | 'chip' | 'bubble' | 'ring'; col: string; rot: number }
interface Floater { x: number; y: number; t: number; text: string; col: string; size: number }
interface PingMark { x: number; y: number; t: number; k: number; p: number }

const itemKey = (it: Item) => (it.k === 'i' ? it.id : it.k === 'd' ? 'dirty' : `plate:${it.c.join(',')}`);

export class Renderer {
  private cv: HTMLCanvasElement; private g: C;
  private dpr = 1; private W = 0; private H = 0; private T = 50; private ox = 0; private oy = 0;
  private bg: HTMLCanvasElement | null = null;
  private strips: HTMLCanvasElement[] = [];
  private stage = -1;
  private parts: Particle[] = [];
  private floats: Floater[] = [];
  private pings: PingMark[] = [];
  private t = 0;
  private acc = 0;
  private juice = new Juice(); private view: GameView | null = null; private work = -1;
  private press = new Map<Station, { pop: number; amp: number }>(); private reacts = PCOL.map(() => new Reaction());
  names: string[] = [];

  constructor(cv: HTMLCanvasElement) { this.cv = cv; this.g = cv.getContext('2d', { alpha: false })!; }

  /** fitH: 주방 크기를 맞출 높이. 라운드 중 주소창이 사라져 화면이 조금 커져도 주방이 튀지 않게 따로 받는다 */
  resize(w: number, h: number, fitH: number, hud: number, safe: { l: number; r: number; b: number }) {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.W = w; this.H = h;
    this.cv.width = Math.round(w * this.dpr); this.cv.height = Math.round(h * this.dpr);
    const side = Math.min(84, w * 0.13); // 오른쪽 버튼이 주방을 가리지 않을 여백
    const aw = w - safe.l - safe.r - 6 - side, ah = fitH - hud - safe.b - 6;
    this.T = Math.min(aw / (COLS + 0.2), ah / (ROWS + LIFT + 0.12), 110);
    this.ox = Math.max(safe.l + 6, Math.min((w - this.T * COLS) / 2, w - safe.r - side - this.T * COLS));
    this.oy = hud + this.T * LIFT + (ah - this.T * (ROWS + LIFT + 0.12)) / 2;
    if (this.stage >= 0) this.bake(this.stage);
  }
  setStage(stage: number) { this.stage = stage; this.parts = []; this.floats = []; this.pings = []; this.bake(stage); }

  private layer(w: number, h: number): [HTMLCanvasElement, C] {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w * this.dpr)); c.height = Math.max(1, Math.ceil(h * this.dpr));
    const g = c.getContext('2d')!; g.scale(this.dpr, this.dpr);
    return [c, g];
  }

  // ---- 정적 레이어 ----
  private bake(stage: number) {
    if (!this.W) return;
    const { T, ox, oy, W, H } = this, th = STAGES[stage]!.theme, map = STAGES[stage]!.map;
    const [bg, g] = this.layer(W, H);
    backdrop(g, W, H, th, T, ox, oy);
    // 바닥판
    g.fillStyle = 'rgba(0,0,0,.18)'; g.beginPath(); g.roundRect(ox - 5, oy - T * LIFT + 6, T * COLS + 10, T * (ROWS + LIFT) + 5, 12); g.fill();
    g.fillStyle = th.edge; g.beginPath(); g.roundRect(ox - 5, oy - T * LIFT - 3, T * COLS + 10, T * (ROWS + LIFT) + 8, 12); g.fill();
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      g.fillStyle = (x + y) % 2 ? th.floorB : th.floorA;
      g.fillRect(ox + x * T, oy + y * T, T + 0.5, T + 0.5);
      if (th.kind === 'camp' && (x * 7 + y * 13) % 5 === 0) {
        g.strokeStyle = '#7fb25d'; g.lineWidth = 2; g.lineCap = 'round';
        const gx = ox + (x + 0.3) * T, gy = oy + (y + 0.6) * T;
        g.beginPath(); g.moveTo(gx - 4, gy - 6); g.lineTo(gx, gy); g.lineTo(gx + 1, gy - 8); g.moveTo(gx, gy); g.lineTo(gx + 5, gy - 5); g.stroke();
      } else if (th.kind !== 'camp') {
        g.strokeStyle = th.kind === 'night' ? 'rgba(255,255,255,.05)' : 'rgba(255,255,255,.45)'; g.lineWidth = 1;
        g.strokeRect(ox + x * T + 1.5, oy + y * T + 1.5, T - 3, T - 3);
      }
    }
    // 가구 그림자
    g.fillStyle = 'rgba(40,20,10,.15)'; g.beginPath();
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (!'.12'.includes(map[y]![x]!)) g.rect(ox + x * T - 2, oy + y * T, T + 7, T + 6);
    g.fill();
    this.bg = bg;

    this.strips = map.map((row, y) => {
      const [c, s] = this.layer(W, T * (1 + LIFT + 0.6));
      s.translate(ox, T * (LIFT + 0.3));
      for (let x = 0; x < COLS; x++) {
        if ('.12'.includes(row[x]!)) continue;
        const open = (dx: number, dy: number) => { const r = map[y + dy]; return !r || dx + x < 0 || dx + x >= COLS || '.12'.includes(r[x + dx]!); };
        this.block(s, x * T, T, th, open(0, 1), open(-1, 0), open(1, 0));
      }
      return c;
    });
    // 스테이션 장식은 view.stations 기준으로 별도 굽기
    this.decorated = false;
  }
  private decorated = false;

  private block(g: C, x: number, T: number, th: Theme, front: boolean, l: boolean, r: boolean) {
    const L = T * LIFT, rl = l ? 7 : 0, rrr = r ? 7 : 0;
    if (front) {
      g.fillStyle = th.front; g.beginPath(); g.roundRect(x, T - L - 4, T + 0.5, L + 4, [0, 0, rrr, rl]); g.fill();
      g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(x, T - L, T + 0.5, 3);
      g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(x + T * 0.12, T - L * 0.55, T * 0.76, 2);
    }
    g.fillStyle = th.top; g.beginPath(); g.roundRect(x, -L, T + 0.5, T + (front ? 0 : 1), [rl, rrr, front ? rrr : 0, front ? rl : 0]); g.fill();
    g.fillStyle = 'rgba(120,80,40,.07)'; g.fillRect(x + T * 0.08, -L + T * 0.08, T * 0.84, T * 0.84);
    g.strokeStyle = 'rgba(90,60,30,.13)'; g.lineWidth = 1; g.strokeRect(x + 0.5, -L + 0.5, T, T - 1);
    if (th.kind === 'camp') {
      g.strokeStyle = 'rgba(110,65,25,.35)'; g.lineWidth = 1.5;
      for (const k of [0.3, 0.6]) { g.beginPath(); g.moveTo(x + 2, -L + T * k); g.lineTo(x + T - 2, -L + T * k); g.stroke(); }
    }
  }

  private decorate(v: GameView) {
    this.decorated = true;
    const { T, ox } = this;
    v.stations.forEach((s) => {
      const g = this.strips[s.y]!.getContext('2d')!;
      g.save();
      g.setTransform(this.dpr, 0, 0, this.dpr, (ox + (s.x + 0.5) * T) * this.dpr, (T * (LIFT + 0.3) + T * (0.5 - LIFT)) * this.dpr);
      g.scale(T / 100, T / 100);
      furniture(g, s);
      g.restore();
      if (s.t === 'box') {
        g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        const sp = sprite(s.box, T * 0.66 * this.dpr);
        g.drawImage(sp, ox + (s.x + 0.17) * T, T * (LIFT + 0.3) + T * (0.13 - LIFT), T * 0.66, T * 0.66);
      }
    });
  }

  // ---- 이벤트 → 연출 ----
  event(e: GameEvent) {
    const x = e.x ?? 0, y = (e.y ?? 0) - LIFT;
    const burst = (n: number, kind: Particle['kind'], cols: string[], sp = 2, life = 0.6, g = 4, r = 0.07) => {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * 7, v = sp * (0.4 + Math.random() * 0.8);
        this.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - sp * 0.4, g, life: life * (0.7 + Math.random() * 0.6), r: r * (0.7 + Math.random() * 0.7), kind, col: cols[i % cols.length]! });
      }
    };
    const v = this.view, at = v ? stationAt(v, e) : undefined;
    const press = (amp: number) => { if (at) this.press.set(at, { pop: 1, amp }); };
    if (v) { this.juice.hit(e.k, isMine(v, e, this.work)); if (!this.juice.calm) reactTo(v, e, (i, nx, ny, amp, sway) => this.reacts[i]?.kick(nx, ny, amp, sway)); }
    switch (e.k) {
      case 'bump': burst(6, 'star', ['#ffe066', '#ffffff', '#ffb84d'], 2.4, 0.35, 0, 0.07); press(0.14); break;
      case 'put': press(0.24); burst(4, 'puff', ['rgba(255,255,255,.8)'], 1, 0.3, 0, 0.08); break;
      case 'plated': press(0.28); burst(10, 'star', ['#ffe066', '#ffffff', '#ff8fab'], 2.3, 0.6, 3, 0.1); break;
      case 'plate': press(0.2); burst(5, 'star', ['#fff3a8', '#ffffff'], 1.4, 0.4, 0, 0.07); break;
      case 'chop': press(0.14); burst(4, 'chip', ['#9fdc6a', '#ffd9a0', '#ff9a86'], 2.2, 0.4, 9, 0.05); break;
      case 'chopped': case 'rescued': press(0.28); burst(9, 'star', ['#ffe066', '#fff'], 2.2, 0.5, 0, 0.09); break;
      case 'sizzle': burst(6, 'puff', ['rgba(255,255,255,.75)'], 0.9, 0.7, -1.5, 0.13); break;
      case 'done': burst(12, 'star', ['#ffe066', '#ffb84d', '#fff'], 2.4, 0.7, 0, 0.1); this.float(x, y - 0.4, '완성!', '#ff9d1c', 0.36); break;
      case 'warn': this.float(x, y - 0.4, '타기 직전!', '#ff5a36', 0.34); break;
      case 'burnt': burst(12, 'puff', ['rgba(60,55,60,.7)'], 1.2, 1, -1.5, 0.18); this.float(x, y - 0.4, '꾹 눌러 살려요', '#5a4b52', 0.3); break;
      case 'splash': case 'scrub': burst(5, 'bubble', ['#d9f3ff'], 1.3, 0.7, -1, 0.08); break;
      case 'washed': burst(8, 'star', ['#bdefff', '#fff'], 2, 0.6, 0, 0.1); break;
      case 'trash': burst(5, 'puff', ['rgba(120,120,120,.6)'], 1.2, 0.4, 0, 0.1); break;
      case 'serve':
        burst(18, 'star', ['#ffd43b', '#ff8fab', '#74d3ff', '#a6e36e'], 3.6, 0.9, 5, 0.11); burst(5, 'heart', ['#ff6b8b'], 1.6, 1.1, -1, 0.13);
        this.float(x, y - 0.5, `+${e.v}`, '#ff8a00', 0.6); break;
      case 'combo': this.float(x, y - 1.05, `콤보 x${e.v}!`, '#e8447a', 0.42); break;
      case 'noorder': this.float(x, y - 0.5, '아직 낼 수 없어요', '#7a5a4a', 0.3); break;
      case 'nope': break;
      case 'ping': this.pings = this.pings.filter((p) => p.p !== e.p); this.pings.push({ x, y, t: 0, k: e.v ?? 0, p: e.p ?? 0 }); break;
      case 'dash': burst(6, 'puff', ['rgba(255,255,255,.75)'], 1.2, 0.35, 0, 0.11); break;
    }
  }
  private add(p: Omit<Particle, 'max' | 'rot'>) { if (this.parts.length < 260) this.parts.push({ ...p, max: p.life, rot: Math.random() * 7 }); }
  private float(x: number, y: number, text: string, col: string, size: number) { this.floats.push({ x: Math.max(1, Math.min(COLS - 1, x)), y, t: 0, text, col, size }); }

  // ---- 매 프레임 ----
  draw(v: GameView, real: number) {
    if (v.stage !== this.stage) this.setStage(v.stage);
    if (!this.bg) return;
    if (!this.decorated) this.decorate(v);
    this.view = v; this.work = v.players[v.me]?.work ?? -1;
    const dt = this.juice.step(real); // 멈춤·느린 화면이 반영된 연출용 시간
    this.t += dt; this.reacts.forEach((r) => r.step(dt));
    for (const [s, o] of this.press) if ((o.pop -= dt * 3.4) <= 0) this.press.delete(s);
    const { g, T, ox, oy, dpr } = this;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.bg, 0, 0);
    const sx = this.juice.shakeX * T, sh = this.juice.shakeY * T;
    g.setTransform(dpr, 0, 0, dpr, (ox + sx) * dpr, (oy + sh) * dpr);

    this.emitters(v, dt);
    const tg = v.phase === 'playing' && v.target?.act ? v.stations[v.target.i]! : null;
    const order = v.players.map((p, i) => ({ y: p.y, i })).sort((a, b) => a.y - b.y);
    let pi = 0;
    for (let r = 0; r < ROWS; r++) {
      while (pi < order.length && order[pi]!.y < r + 0.3) this.chef(v, order[pi++]!.i);
      g.drawImage(this.strips[r]!, -ox, r * T - T * (LIFT + 0.3), this.strips[r]!.width / dpr, this.strips[r]!.height / dpr);
      if (tg && tg.y === r) this.highlight(tg);
      for (const s of v.stations) if (s.y === r) this.station(v, s);
    }
    while (pi < order.length) this.chef(v, order[pi++]!.i);
    for (const s of v.stations) this.overlay(v, s);
    this.particles(dt);
    this.drawPings(v, real);
    this.names.length > 1 && v.players.forEach((p, i) => this.label(p, i));
    this.drawFloats(dt);
  }

  private img(key: string, x: number, y: number, size: number) {
    const { g, T } = this, s = size * T;
    g.drawImage(sprite(key, s * this.dpr), x * T - s / 2, y * T - s / 2, s, s);
  }
  private highlight(s: Station) {
    const { g, T } = this, k = 0.5 + Math.sin(this.t * 7) * 0.5, m = 2 - k * 2;
    g.save(); g.lineJoin = 'round';
    g.beginPath(); g.roundRect(s.x * T + m, (s.y - LIFT) * T + m, T - m * 2, T - m * 2, T * 0.16);
    g.fillStyle = `rgba(255,240,140,${0.22 + k * 0.16})`; g.fill();
    g.strokeStyle = '#ffffff'; g.lineWidth = 6; g.stroke(); g.strokeStyle = '#ffb300'; g.lineWidth = 3.4; g.stroke();
    g.restore();
  }

  private station(v: GameView, s: Station) {
    const { g, T } = this, cx = s.x + 0.5, cy = s.y + 0.5 - LIFT;
    if (s.item) {
      const o = this.press.get(s), q = o ? squash(o.pop, o.amp) : 0, by = (cy + 0.25) * T;
      g.save(); g.translate(cx * T, by); g.scale(1 + q * 0.6, 1 - q); g.translate(-cx * T, -by);
      this.img(itemKey(s.item), cx, cy - 0.03, s.t === 'board' ? 0.62 : 0.78); g.restore();
    }
    if (s.item?.k === 'd' && s.item.n > 1) this.count(cx + 0.28, cy + 0.2, s.item.n);
    if (isTool(s.t) && s.c.length) {
      const wob = s.cs === CS.COOK ? Math.sin(this.t * 18 + s.x) * 0.012 : 0;
      const k = s.cs >= CS.COOK ? matchCook(v.stage, s.t, s.c) : undefined;
      if (s.t === 'pot') {
        g.save(); g.beginPath(); g.ellipse(cx * T, (cy - 0.06) * T, T * 0.25, T * 0.17, 0, 0, 7);
        g.fillStyle = s.cs === CS.BURNT ? '#2b2526' : s.c.includes('gochujang') || s.c.includes('ramen') ? '#e8683a' : '#dcecf3'; g.fill(); g.clip();
        if (s.cs !== CS.BURNT) s.c.forEach((id, i) => this.img(id, cx + (i - (s.c.length - 1) / 2) * 0.17, cy - 0.06 + wob, 0.32));
        if (s.cs === CS.COOK) { g.fillStyle = 'rgba(255,255,255,.75)'; for (let i = 0; i < 3; i++) { const q = (this.t * 1.7 + i * 0.37) % 1; g.beginPath(); g.arc((cx + Math.sin(i * 9 + Math.floor(this.t * 1.7 + i * 0.37) * 3) * 0.17) * T, (cy - 0.05) * T, q * T * 0.05, 0, 7); g.fill(); } }
        g.restore();
      } else {
        if (s.cs === CS.BURNT) this.img(`burnt:${k?.out ?? s.c[0]!}`, cx, cy - 0.04, 0.5);
        else if (s.cs >= CS.DONE && k) this.img(k.out, cx, cy - 0.04, 0.52);
        else s.c.forEach((id, i) => this.img(id, cx + (i - (s.c.length - 1) / 2) * 0.24, cy - 0.04 + wob, s.c.length > 1 ? 0.38 : 0.5));
      }
    }
    if (s.t === 'rack') {
      for (let i = 0; i < Math.min(s.n, 5); i++) this.img('plate:', cx, cy + 0.06 - i * 0.055, 0.66);
      this.count(cx + 0.3, cy + 0.24, s.n);
    }
    if (s.t === 'return' && s.n) { for (let i = 0; i < Math.min(s.n, 4); i++) this.img('dirty', cx, cy + 0.03 - i * 0.055, 0.66); if (s.n > 1) this.count(cx + 0.3, cy + 0.24, s.n); }
    if (s.t === 'sink' && s.n) { for (let i = 0; i < Math.min(s.n, 3); i++) this.img('dirty', cx - 0.02, cy + 0.03 - i * 0.06, 0.5); this.count(cx + 0.3, cy + 0.24, s.n); }
    if (s.t === 'serve') { // 움직이는 화살표
      g.save(); g.translate(cx * T, cy * T);
      const d = s.x === 0 ? Math.PI : s.x === COLS - 1 ? 0 : s.y === 0 ? -Math.PI / 2 : Math.PI / 2;
      g.rotate(d); g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = T * 0.07; g.lineCap = g.lineJoin = 'round';
      for (let i = 0; i < 2; i++) { const q = ((this.t * 0.9 + i * 0.5) % 1) - 0.5; g.globalAlpha = 1 - Math.abs(q) * 2; g.beginPath(); g.moveTo((q * 0.7 - 0.07) * T, -0.15 * T); g.lineTo((q * 0.7 + 0.07) * T, 0); g.lineTo((q * 0.7 - 0.07) * T, 0.15 * T); g.stroke(); }
      g.restore();
    }
  }
  private count(x: number, y: number, n: number) {
    const { g, T } = this;
    g.beginPath(); g.arc(x * T, y * T, T * 0.15, 0, 7); g.fillStyle = n ? '#4a3b35' : '#e0483a'; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke();
    g.fillStyle = '#fff'; g.font = `${T * 0.21}px Jua, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), x * T, y * T + 1);
  }

  /** 가구 위에 뜨는 진행 막대·상태 풍선(항상 맨 위) */
  private overlay(v: GameView, s: Station) {
    const { g, T } = this, cx = s.x + 0.5, top = s.y - LIFT;
    const bar = (k: number, col: string) => {
      const w = 0.78 * T, h = Math.max(6, 0.14 * T), x = cx * T - w / 2, y = (top - 0.04) * T;
      g.fillStyle = '#4a3b35'; g.beginPath(); g.roundRect(x - 2, y - 2, w + 4, h + 4, h); g.fill();
      g.fillStyle = '#fff6e3'; g.beginPath(); g.roundRect(x, y, w, h, h / 2); g.fill();
      if (k > 0.02) { g.fillStyle = col; g.beginPath(); g.roundRect(x, y, w * Math.min(1, k), h, h / 2); g.fill(); }
    };
    const badge = (bgc: string, draw: () => void, pop = 0) => {
      const y = top + 0.02 - pop;
      g.save(); g.translate((cx + 0.3) * T, y * T);
      g.beginPath(); g.arc(0, 0, T * 0.21, 0, 7); g.fillStyle = bgc; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.stroke();
      draw(); g.restore();
    };
    const glyph = (t: string) => { g.fillStyle = '#fff'; g.font = `${T * 0.3}px Jua, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 0, 1); };
    if (s.t === 'board' && s.prog > 0) bar(s.prog, '#6cc24a');
    if (s.t === 'sink' && s.n && s.prog > 0) bar(s.prog, '#4db8ee');
    if (!isTool(s.t) || !s.c.length) return;
    if (s.cs === CS.IDLE) { // 재료를 더 기다리는 중
      const n = s.c.length, w = (n * 0.27 + 0.32) * T, h = 0.36 * T, x = cx * T - w / 2, y = (top - 0.3) * T;
      g.fillStyle = 'rgba(255,255,255,.95)'; g.strokeStyle = '#6b5a50'; g.lineWidth = 1.5; g.beginPath(); g.roundRect(x, y, w, h, h / 2); g.fill(); g.stroke();
      s.c.forEach((id, i) => this.img(id, x / T + 0.17 + i * 0.27, y / T + 0.18, 0.28));
      g.fillStyle = '#ff7a3c'; g.font = `${T * 0.28}px Jua, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('+', x + w - 0.16 * T, y + h / 2 + 1);
    } else if (s.cs === CS.COOK) bar(s.ct / matchCook(v.stage, s.t, s.c)!.time, '#ffa62b');
    else if (s.cs === CS.DONE) badge('#4cb848', () => { g.strokeStyle = '#fff'; g.lineWidth = T * 0.06; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(-0.09 * T, 0); g.lineTo(-0.02 * T, 0.07 * T); g.lineTo(0.1 * T, -0.07 * T); g.stroke(); }, Math.abs(Math.sin(this.t * 4)) * 0.07);
    else if (s.cs === CS.WARN) { if (this.t % 0.4 < 0.28) badge('#ff4b2b', () => glyph('!'), 0.04); bar(1 - s.ct / 9, '#ff4b2b'); }
    else if (s.prog > 0) bar(s.prog, '#8ad05c');
    else badge('#4a3b45', () => this.img('icon:pan', 0, 0, 0.26));
  }

  private emitters(v: GameView, dt: number) {
    this.acc += dt;
    if (this.acc < 0.12) return;
    this.acc = 0;
    if (v.phase !== 'playing') return;
    for (const s of v.stations) {
      if (!isTool(s.t) || s.cs === CS.IDLE) continue;
      const n = s.cs === CS.BURNT ? 1 : s.cs === CS.WARN ? 0.9 : s.cs === CS.COOK ? 0.45 : 0.2;
      if (Math.random() > n) continue;
      const col = s.cs === CS.BURNT ? 'rgba(50,45,52,.55)' : s.cs === CS.WARN ? 'rgba(130,120,120,.5)' : 'rgba(255,255,255,.6)';
      this.add({ x: s.x + 0.5 + (Math.random() - 0.5) * 0.3, y: s.y + 0.2 - LIFT, vx: (Math.random() - 0.5) * 0.2, vy: -0.7, g: -0.2, life: 1, r: 0.12, kind: 'puff', col });
    }
    v.players.forEach((p) => {
      if (p.dash) this.add({ x: p.x, y: p.y + 0.2, vx: -p.fx, vy: -p.fy, g: 0, life: 0.3, r: 0.13, kind: 'puff', col: 'rgba(255,255,255,.75)' });
      const s = p.work >= 0 ? v.stations[p.work] : null;
      if (s?.t === 'sink') this.add({ x: s.x + 0.3 + Math.random() * 0.4, y: s.y + 0.3 - LIFT, vx: 0, vy: -0.5, g: -0.3, life: 0.8, r: 0.07, kind: 'bubble', col: '#d9f3ff' });
    });
  }

  private particles(dt: number) {
    const { g, T } = this;
    this.parts = this.parts.filter((p) => (p.life -= dt) > 0);
    for (const p of this.parts) {
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt; p.vx *= 1 - dt * 1.5;
      const k = p.life / p.max, x = p.x * T, y = p.y * T, r = p.r * T;
      g.save(); g.globalAlpha = Math.min(1, k * 1.6); g.translate(x, y); g.fillStyle = p.col;
      switch (p.kind) {
        case 'puff': g.beginPath(); g.arc(0, 0, r * (1.7 - k * 0.8), 0, 7); g.fill(); break;
        case 'bubble': g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.strokeStyle = '#7cc8ee'; g.lineWidth = 1.2; g.stroke(); break;
        case 'chip': g.rotate(p.rot + p.life * 9); g.fillRect(-r, -r * 0.6, r * 2, r * 1.2); break;
        case 'heart': { const s = r * 1.1; g.beginPath(); g.moveTo(0, s); g.bezierCurveTo(-s * 1.8, -s * 0.2, -s * 0.9, -s * 1.5, 0, -s * 0.5); g.bezierCurveTo(s * 0.9, -s * 1.5, s * 1.8, -s * 0.2, 0, s); g.fill(); break; }
        case 'star': g.rotate(p.rot + p.life * 3); star(g, r * (0.5 + k * 0.7)); g.fill(); break;
        case 'ring': break;
      }
      g.restore();
    }
  }
  private drawFloats(dt: number) {
    const { g, T } = this;
    this.floats = this.floats.filter((f) => (f.t += dt) < 1.3);
    for (const f of this.floats) {
      const pop = Math.min(1, f.t * 7), y = f.y - f.t * 0.55;
      g.save(); g.globalAlpha = Math.min(1, (1.3 - f.t) * 3); g.translate(f.x * T, Math.max(-0.05, y) * T); g.scale(pop, pop);
      g.font = `${f.size * T}px Jua, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      const half = g.measureText(f.text).width / 2, px = f.x * T;
      g.translate(Math.max(0, half + 4 - px) - Math.max(0, px + half + 4 - COLS * T), 0);
      g.strokeStyle = '#fff'; g.lineWidth = f.size * T * 0.24; g.strokeText(f.text, 0, 0); g.fillStyle = f.col; g.fillText(f.text, 0, 0);
      g.restore();
    }
  }
  private drawPings(v: GameView, dt: number) {
    const { g, T } = this;
    this.pings = this.pings.filter((p) => (p.t += dt) < 3.2);
    for (const p of this.pings) {
      const col = PCOL[p.p]!, x = p.x * T, y = p.y * T;
      for (let i = 0; i < 2; i++) { const q = (p.t * 1.1 + i * 0.5) % 1; g.globalAlpha = (1 - q) * 0.9; g.strokeStyle = p.k ? '#ff5a36' : col.main; g.lineWidth = 4; g.beginPath(); g.arc(x, y, T * (0.3 + q * 0.6), 0, 7); g.stroke(); }
      g.globalAlpha = Math.min(1, (3.2 - p.t) * 3);
      const text = p.k ? '이거 먼저!' : '여기 봐!', by = Math.max(T * 0.05, y - T * 0.85 - Math.abs(Math.sin(p.t * 5)) * T * 0.12);
      g.font = `${T * 0.34}px Jua, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      const w = g.measureText(text).width + T * 0.36, bx = Math.max(w / 2, Math.min(COLS * T - w / 2, x));
      g.fillStyle = p.k ? '#ff5a36' : col.main; g.strokeStyle = '#fff'; g.lineWidth = 3;
      g.beginPath(); g.roundRect(bx - w / 2, by - T * 0.26, w, T * 0.52, T * 0.26); g.fill(); g.stroke();
      g.fillStyle = '#fff'; g.fillText(text, bx, by + 1); g.globalAlpha = 1;
    }
    void v;
  }

  private label(p: ViewPlayer, i: number) {
    const n = this.names[i]; if (!n) return;
    const { g, T } = this, y = (p.y + 0.44) * T;
    g.font = `${Math.max(10, T * 0.21)}px Jua, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineJoin = 'round'; g.strokeStyle = PCOL[i]!.dark; g.lineWidth = 4; g.strokeText(n, p.x * T, y); g.fillStyle = '#fff'; g.fillText(n, p.x * T, y);
  }

  // ---- 요리사 ----
  private chef(v: GameView, i: number) {
    const p = v.players[i]!, { g, T } = this, col = PCOL[i]!;
    const work = p.work >= 0;
    const step = Math.sin(p.walk), bob = p.moving ? Math.abs(step) * 5 : Math.sin(this.t * 2.6 + i) * 1.2;
    const { fx, fy } = p, back = fy < -0.55;
    const r = this.reacts[i]!;
    g.save(); g.translate((p.x + r.nx * r.push) * T, (p.y + r.ny * r.push) * T); g.scale(T / 100, T / 100);
    g.fillStyle = 'rgba(40,20,10,.22)'; g.beginPath(); g.ellipse(0, 24, 29, 11, 0, 0, 7); g.fill();
    if (i === v.me) { g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 4; g.beginPath(); g.ellipse(0, 24, 35, 14, 0, 0, 7); g.stroke(); g.strokeStyle = col.main; g.lineWidth = 2.5; g.setLineDash([9, 7]); g.lineDashOffset = -this.t * 20; g.beginPath(); g.ellipse(0, 24, 35, 14, 0, 0, 7); g.stroke(); g.setLineDash([]); }
    if (r.reel) { g.translate(0, 24); g.rotate((r.nx || 0.6) * r.reel); g.translate(0, -24); }
    if (p.dash) { g.rotate(fx * 0.16); g.scale(1.06, 0.95); }
    const O = '#4b352d';
    const oval = (x: number, y: number, rx: number, ry: number, f: string, lw = 3, rot = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, 7); g.fillStyle = f; g.fill(); if (lw) { g.strokeStyle = O; g.lineWidth = lw; g.stroke(); } };
    // 발
    oval(-11, 22 - (p.moving ? Math.max(0, step) * 8 : 0), 9, 6, '#5b4038'); oval(11, 22 - (p.moving ? Math.max(0, -step) * 8 : 0), 9, 6, '#5b4038');
    g.translate(0, -bob);
    const hold = p.hold;
    const swing = work ? Math.sin(this.t * 26) * 9 : 0;
    const hx = fx * 25, hy = -2 + fy * 13;
    const drawHold = () => { if (!hold) return; const s = 62; g.drawImage(sprite(itemKey(hold), s * (T / 100) * this.dpr), hx - s / 2, hy - 12 - s / 2, s, s); if (hold.k === 'd' && hold.n > 1) { g.save(); g.scale(100 / T, 100 / T); this.count((hx + 24) / 100, (hy + 6) / 100, hold.n); g.restore(); } };
    const hands = () => { const w = hold ? 17 : 21, px = -fy, py = fx; for (const s of [-1, 1]) oval(hx * (hold ? 1 : 0.75) + px * w * s * 0.9, hy + 4 + py * w * s * 0.45 + (s > 0 ? swing : 0), 7, 7, '#ffd9b8', 2.5); };
    if (back) { drawHold(); hands(); }
    // 몸통 + 앞치마
    g.beginPath(); g.roundRect(-22, -13, 44, 36, 16); g.fillStyle = col.main; g.fill(); g.strokeStyle = O; g.lineWidth = 3; g.stroke();
    if (!back) { g.beginPath(); g.roundRect(-13 + fx * 7, -5, 26, 25, 8); g.fillStyle = '#fff'; g.fill(); g.fillStyle = col.light; g.beginPath(); g.roundRect(-7 + fx * 7, 7, 14, 8, 3); g.fill(); }
    else { g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); g.moveTo(-20, 6); g.lineTo(20, 6); g.stroke(); oval(-5, 7, 5, 3.5, '#fff', 0, 0.4); oval(5, 7, 5, 3.5, '#fff', 0, -0.4); }
    g.fillStyle = col.dark; g.beginPath(); g.roundRect(-14, -16, 28, 7, 3.5); g.fill();
    // 머리
    const hair = i % 2 ? '#7a4632' : '#3e3130';
    if (i) { oval(-25 - fx * 4, -26, 8, 10, hair, 2.5); oval(25 - fx * 4, -26, 8, 10, hair, 2.5); }
    oval(0, -33, 28, 24, '#ffe0c2');
    if (back) oval(0, -34, 27.5, 23.5, hair, 0);
    else {
      g.save(); g.beginPath(); g.ellipse(0, -33, 26.5, 22.5, 0, 0, 7); g.clip();
      g.fillStyle = hair; g.beginPath(); g.ellipse(-fx * 7, -54, 30, 14, 0, 0, 7); g.fill();
      if (fx > 0.5) { g.beginPath(); g.ellipse(-26, -36, 11, 20, 0, 0, 7); g.fill(); } if (fx < -0.5) { g.beginPath(); g.ellipse(26, -36, 11, 20, 0, 0, 7); g.fill(); }
      g.restore();
      const ex = fx * 11, ey = -32 + fy * 3, blink = (this.t + i * 1.7) % 3.4 < 0.12;
      g.fillStyle = '#35231d';
      for (const s of [-1, 1]) {
        const x = ex + s * 9.5 * (1 - Math.abs(fx) * 0.25);
        if (blink || work) { g.strokeStyle = '#35231d'; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - 4, ey); g.lineTo(x + 4, ey + (work ? -s * 2 : 0)); g.stroke(); }
        else { g.beginPath(); g.ellipse(x, ey, 3.7, 5, 0, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x + 1.2, ey - 1.8, 1.4, 0, 7); g.fill(); g.fillStyle = '#35231d'; }
        g.fillStyle = 'rgba(255,120,110,.5)'; g.beginPath(); g.ellipse(ex + s * 16 * (1 - Math.abs(fx) * 0.3), ey + 8, 5, 3, 0, 0, 7); g.fill(); g.fillStyle = '#35231d';
      }
      g.strokeStyle = '#8a3b34'; g.lineWidth = 2.5; g.lineCap = 'round'; g.beginPath();
      if (work) g.arc(ex, ey + 10, 2.4, 0, 7); else g.arc(ex, ey + 6.5, 4.5, 0.3, 2.84); g.stroke();
    }
    // 모자
    g.save(); g.translate(-fx * 2, -52); g.rotate(fx * 0.06 + (p.moving ? step * 0.05 : 0));
    g.fillStyle = '#fff'; g.strokeStyle = O; g.lineWidth = 3;
    g.beginPath(); g.moveTo(-17, 2); g.bezierCurveTo(-34, -8, -27, -28, -13, -25); g.bezierCurveTo(-9, -37, 11, -37, 14, -25); g.bezierCurveTo(28, -28, 34, -8, 17, 2); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.roundRect(-19, -4, 38, 11, 5); g.fillStyle = col.main; g.fill(); g.stroke();
    if (!back) { g.fillStyle = '#fff'; g.translate(fx * 6, 1.5); if (i) { g.scale(0.8, 0.8); g.beginPath(); g.moveTo(0, 4); g.bezierCurveTo(-8, -1, -4, -6, 0, -2); g.bezierCurveTo(4, -6, 8, -1, 0, 4); g.fill(); } else { star(g, 4.2); g.fill(); } }
    g.restore();
    if (!back) { drawHold(); hands(); }
    if (work && v.stations[p.work]?.t === 'board' && !back) { g.save(); g.translate(hx + 12, hy - 4 + swing); g.drawImage(sprite('icon:knife', 34 * (T / 100) * this.dpr), -17, -17, 34, 34); g.restore(); }
    g.restore();
  }
}

function star(g: C, r: number) {
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2, q = i % 2 ? r * 0.48 : r; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); }
  g.closePath();
}

/** 가구 위 장식. 원점은 상판 중앙, 100단위 = 한 칸 */
function furniture(g: C, s: Station) {
  const box = (x: number, y: number, w: number, h: number, r: number, f: string, st = '', lw = 3) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = f; g.fill(); if (st) { g.strokeStyle = st; g.lineWidth = lw; g.stroke(); } };
  const oval = (x: number, y: number, rx: number, ry: number, f: string, st = '', lw = 3) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); if (f) { g.fillStyle = f; g.fill(); } if (st) { g.strokeStyle = st; g.lineWidth = lw; g.stroke(); } };
  switch (s.t) {
    case 'board':
      box(-40, -32, 80, 66, 10, '#c98f52'); box(-40, -36, 80, 66, 10, '#edbf82', '#a9713a');
      g.strokeStyle = 'rgba(150,95,45,.35)'; g.lineWidth = 2; for (const y of [-20, -4, 12]) { g.beginPath(); g.moveTo(-32, y); g.lineTo(26, y); g.stroke(); }
      g.save(); g.translate(31, 6); g.rotate(1.5); g.drawImage(sprite('icon:knife', 96), -24, -24, 48, 48); g.restore();
      break;
    case 'pot': case 'pan': case 'grill':
      box(-44, -42, 88, 84, 10, '#4b5264', '#2f3442'); box(-38, -36, 76, 62, 8, '#5d6579');
      for (const x of [-22, 0, 22]) oval(x, 34, 5, 5, s.t === 'grill' ? '#ff8f3a' : '#e9edf5', '#2f3442', 2);
      if (s.t === 'grill') {
        box(-36, -33, 72, 58, 7, '#c8431c', '#2b2320', 4); g.fillStyle = '#ff9c3c'; for (const [x, y] of [[-22, -18], [4, -22], [20, -6], [-10, 2], [12, 12], [-26, 12]] as const) { g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); }
        g.strokeStyle = '#2b2320'; g.lineWidth = 4; for (let x = -26; x <= 26; x += 10.4) { g.beginPath(); g.moveTo(x, -32); g.lineTo(x, 24); g.stroke(); }
      } else if (s.t === 'pot') {
        box(-46, -12, 92, 12, 6, '#3f4656'); oval(0, 6, 33, 25, '#7d8aa3', '#3a4253', 4); box(-33, -8, 66, 16, 0, '#7d8aa3'); oval(0, -7, 33, 23, '#aab6cc', '#3a4253', 4); oval(0, -6, 26, 17, '#4c566b');
      } else {
        g.strokeStyle = '#6b4128'; g.lineWidth = 12; g.lineCap = 'round'; g.beginPath(); g.moveTo(20, 14); g.lineTo(38, 30); g.stroke();
        oval(-2, -3, 36, 30, '#353b4a', '#20242e', 4); oval(-2, -5, 28, 23, '#4d5568');
      }
      break;
    case 'sink':
      box(-43, -38, 86, 76, 12, '#dfe7ee', '#8a99a8'); box(-34, -24, 68, 54, 10, '#7cc7ec', '#5a93b3');
      g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 3; g.beginPath(); g.moveTo(-22, 12); g.quadraticCurveTo(-10, 4, 2, 12); g.quadraticCurveTo(12, 19, 24, 11); g.stroke();
      g.strokeStyle = '#75838f'; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, -36); g.lineTo(0, -16); g.stroke(); oval(-13, -34, 5, 5, '#ff7d6b'); oval(13, -34, 5, 5, '#5aa9f0');
      break;
    case 'rack':
      box(-42, -36, 84, 74, 10, '#bfe3d3', '#6fa892'); g.strokeStyle = '#6fa892'; g.lineWidth = 3; for (let x = -30; x <= 30; x += 12) { g.beginPath(); g.moveTo(x, -28); g.lineTo(x, 30); g.stroke(); }
      break;
    case 'return':
      box(-42, -36, 84, 74, 10, '#f3d6b0', '#b48a55'); g.strokeStyle = '#b48a55'; g.lineWidth = 5; g.lineCap = g.lineJoin = 'round';
      g.beginPath(); g.moveTo(18, -14); g.lineTo(-6, -14); g.arc(-6, 2, 16, -1.57, 1.57, true); g.lineTo(18, 18); g.moveTo(8, -24); g.lineTo(19, -14); g.lineTo(8, -4); g.stroke();
      break;
    case 'serve':
      box(-47, -46, 94, 92, 8, '#37a86b', '#1f7347', 4); box(-38, -37, 76, 74, 6, '#2c8f59');
      break;
    case 'trash':
      oval(0, 8, 32, 26, '#69727f', '#434a55'); box(-32, -12, 64, 20, 0, '#69727f'); oval(0, -12, 32, 24, '#8e98a6', '#434a55'); oval(0, -12, 23, 16, '#2f343c');
      g.strokeStyle = '#434a55'; g.lineWidth = 3; for (const x of [-16, 0, 16]) { g.beginPath(); g.moveTo(x, 16); g.lineTo(x * 0.9, 29); g.stroke(); }
      break;
    case 'box':
      box(-43, -40, 86, 80, 9, '#b9783f', '#7d4c22'); box(-36, -34, 72, 60, 6, '#fff3d9'); g.fillStyle = '#d29455'; g.fillRect(-41, 27, 82, 11); g.fillStyle = '#7d4c22'; for (const x of [-32, 32]) { g.beginPath(); g.arc(x, 32.5, 2.6, 0, 7); g.fill(); }
      break;
    case 'counter': break;
  }
}

/** 주방 바깥 배경 */
function backdrop(g: C, W: number, H: number, th: Theme, T: number, ox: number, oy: number) {
  g.fillStyle = th.bg; g.fillRect(0, 0, W, H);
  const rnd = (n: number) => { const v = Math.sin(n * 127.1) * 43758.5; return v - Math.floor(v); };
  if (th.kind === 'indoor') {
    g.fillStyle = th.bg2; const s = 34;
    for (let y = 0; y * s < H + s; y++) for (let x = 0; x * s < W + s; x++) if ((x + y) % 2) { g.beginPath(); g.arc(x * s, y * s, 6, 0, 7); g.fill(); }
  } else if (th.kind === 'night') {
    g.fillStyle = '#fff8d8';
    for (let i = 0; i < 90; i++) { g.globalAlpha = 0.25 + rnd(i) * 0.6; g.beginPath(); g.arc(rnd(i + 5) * W, rnd(i + 99) * H, 0.7 + rnd(i + 31) * 1.6, 0, 7); g.fill(); }
    g.globalAlpha = 1; const mx = W - ox * 0.5, my = H * 0.36, r = Math.min(30, ox * 0.32);
    if (r > 8) { g.fillStyle = '#ffe9a3'; g.beginPath(); g.arc(mx, my, r, 0, 7); g.fill(); g.fillStyle = th.bg; g.beginPath(); g.arc(mx - r * 0.45, my - r * 0.2, r * 0.85, 0, 7); g.fill(); }
  } else {
    for (let i = 0; i < 46; i++) {
      const side = i % 2, x = side ? W - rnd(i) * Math.max(14, ox * 0.9) : rnd(i) * Math.max(14, ox * 0.9), y = (i / 46) * (H + 40), r = T * (0.35 + rnd(i + 7) * 0.3);
      g.fillStyle = '#7a5232'; g.fillRect(x - 3, y, 6, r * 0.8);
      for (const [k, c] of [[1, '#2f6b45'], [0.72, '#3b8054'], [0.42, '#4d9966']] as const) { g.fillStyle = c; g.beginPath(); g.moveTo(x - r * k, y + r * (k - 0.7)); g.lineTo(x + r * k, y + r * (k - 0.7)); g.lineTo(x, y - r * 1.5 * (1.4 - k)); g.fill(); }
    }
    g.fillStyle = 'rgba(255,240,170,.9)'; for (let i = 0; i < 18; i++) { g.beginPath(); g.arc(rnd(i + 3) * W, rnd(i + 71) * oy, 1.6, 0, 7); g.fill(); }
  }
}
