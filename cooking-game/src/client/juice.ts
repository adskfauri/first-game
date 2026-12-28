// 손맛(타격감): 짧은 멈춤·느린 화면·흔들림·찌그러짐·밀려남의 타이밍을 한곳에 모은 순수 로직.
// 화면 연출 시간만 늦춘다. 이동·입력·서버 시뮬레이션은 멈추지 않으므로 상대와 어긋나지 않는다.
import { matchRecipe } from '../shared/data.ts';
import type { GameEvent, Station } from '../shared/game.ts';
import type { GameView } from './view.ts';

/** stop: 멈춤(초), slow: 느린 화면(초), shake: 흔들림(칸), all: 내가 하지 않은 일에도 적용 */
interface Feel { stop?: number; slow?: number; shake?: number; all?: boolean }
const FEEL: Record<string, Feel> = {
  chop: { stop: 0.025 },
  chopped: { stop: 0.07, shake: 0.025 },
  plated: { stop: 0.06 },
  bump: { stop: 0.045, shake: 0.045 },
  noorder: { shake: 0.02 },
  burnt: { shake: 0.03, all: true },
  serve: { stop: 0.05, slow: 0.45, shake: 0.06, all: true },
};
const SLOW = 0.35; // 느린 화면의 속도
export const FLASH = 0.09; // 하얗게 번쩍이는 시간(초)

/** 기기에서 '동작 줄이기'를 켰는지 */
const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export class Juice {
  calm: boolean; // 동작 줄이기: 멈춤·느린 화면·흔들림·번쩍임·휘청임을 끈다
  private stop = 0; private slow = 0; private amp = 0; private now = 0;
  constructor(calm = reduced()) { this.calm = calm; }

  hit(k: string, mine: boolean) {
    const f = FEEL[k];
    if (!f || this.calm || !(mine || f.all)) return;
    this.stop = Math.max(this.stop, f.stop ?? 0); this.slow = Math.max(this.slow, f.slow ?? 0); this.amp = Math.max(this.amp, f.shake ?? 0);
  }
  /** 실제로 흐른 dt를 넣으면 연출에 쓸 dt를 돌려준다 */
  step(dt: number): number {
    this.now += dt; this.amp = this.amp < 0.002 ? 0 : this.amp * Math.exp(-dt * 9);
    const held = Math.min(this.stop, dt), rest = dt - held;
    this.stop -= held;
    if (this.slow <= 0 || rest <= 0) return rest;
    const k = Math.min(1, this.slow / 0.15); // 끝날 때는 부드럽게 원래 속도로
    this.slow = Math.max(0, this.slow - rest);
    return rest * (1 + (SLOW - 1) * k);
  }
  /** 흔들림(칸) */
  get shakeX() { return Math.sin(this.now * 71) * this.amp * 0.6; }
  get shakeY() { return Math.sin(this.now * 93) * this.amp; }
}

/** 찌그러짐. pop은 1(부딪힌 순간) → 0, 결과가 +면 납작하고 -면 길쭉하다 */
export const squash = (pop: number, amp: number) => (pop <= 0 ? 0 : amp * pop * pop * Math.cos((1 - pop) * Math.PI * 3));

/** 요리사 한 명의 밀려남과 휘청임. 보이는 위치만 잠깐 밀렸다가 제자리로 돌아온다 */
export class Reaction {
  nx = 0; ny = 0; // 밀리는 방향
  private amp = 0; private sway = 0; private t = 9;
  kick(nx: number, ny: number, amp: number, sway: number) {
    const d = Math.hypot(nx, ny) || 1;
    this.nx = nx / d; this.ny = ny / d; this.amp = amp; this.sway = sway; this.t = 0;
  }
  step(dt: number) { this.t += dt; }
  /** 밀려난 거리(칸): 빠르게 밀리고 천천히 돌아온다 */
  get push() { return this.t >= 0.3 ? 0 : Math.sin(Math.PI * Math.sqrt(this.t / 0.3)) * this.amp; }
  /** 기울기(라디안): 좌우로 휘청이다 멎는다 */
  get reel() { return this.t >= 0.55 ? 0 : (1 - this.t / 0.55) ** 2 * Math.sin(this.t * 20) * this.sway; }
  get dizzy() { return this.sway > 0.2 && this.t < 0.4; }
}

/** 이벤트에 따라 누가 어느 쪽으로 얼마나 밀리는지 */
export function reactTo(v: GameView, e: GameEvent, kick: (i: number, nx: number, ny: number, amp: number, sway: number) => void) {
  const p = e.p === undefined ? undefined : v.players[e.p], x = e.x ?? 0, y = e.y ?? 0;
  if (e.k === 'burnt') v.players.forEach((q, i) => { if (Math.hypot(q.x - x, q.y - y) < 1.6) kick(i, q.x - x, q.y - y, 0.07, 0.25); });
  if (!p) return;
  if (e.k === 'put') kick(e.p!, p.x - x, p.y - y, 0.03, 0);
  else if (e.k === 'noorder') kick(e.p!, p.x - x, p.y - y, 0.13, 0.35);
  else if (e.k === 'bump') {
    kick(e.p!, -p.fx, -p.fy, 0.12, 0.3);
    if (e.v !== undefined) kick(e.v, p.fx, p.fy, 0.18, 0.45);
  }
}

export const stationAt = (v: GameView, e: GameEvent): Station | undefined => v.stations.find((s) => s.x === Math.floor(e.x ?? -1) && s.y === Math.floor(e.y ?? -1));

/** 내가 한 일이거나 내가 함께 작업하던 자리의 일인지. work는 직전 프레임에 내가 일하던 스테이션 */
export const isMine = (v: GameView, e: GameEvent, work: number) =>
  e.p === v.me || (e.k === 'bump' && e.v === v.me) || (work >= 0 && (e.k === 'chop' || e.k === 'chopped') && v.stations[work] === stationAt(v, e));

/** 방금 담은 접시가 메뉴 하나로 완성됐는지 */
export function isPlated(v: GameView, e: GameEvent): boolean {
  const h = e.p === undefined ? null : v.players[e.p]?.hold, it = h?.k === 'p' ? h : stationAt(v, e)?.item;
  return it?.k === 'p' && !!matchRecipe(v.stage, it.c);
}
