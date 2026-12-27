// 라운드 시뮬레이션(순수 로직). 서버 DO와 혼자 연습 모드가 같은 코드를 쓴다.
import {
  CHOP, COLS, ROWS, RECIPES, STAGES, cookAccepts, matchCook, matchRecipe, plateAccepts, same, stageMap,
  type StationType, type Tool,
} from './data.ts';

export type Item =
  | { k: 'i'; id: string } // 재료
  | { k: 'p'; c: string[] } // 깨끗한 접시 + 담긴 것
  | { k: 'd'; n: number }; // 더러운 접시 더미

export const CS = { IDLE: 0, COOK: 1, DONE: 2, WARN: 3, BURNT: 4 } as const;

export interface Station {
  t: StationType; x: number; y: number; box: string;
  item: Item | null; // 조리대/도마 위
  prog: number; // 썰기·설거지·살리기 진행도 0~1
  c: string[]; // 조리도구 내용물
  cs: number; // 조리 상태
  ct: number; // 현재 조리 상태 경과(초)
  n: number; // 선반/싱크대/반납구의 접시 수
}

export interface Stats { chop: number; cook: number; plate: number; serve: number; wash: number; dash: number; dist: number; rescue: number; ping: number }
export const newStats = (): Stats => ({ chop: 0, cook: 0, plate: 0, serve: 0, wash: 0, dash: 0, dist: 0, rescue: 0, ping: 0 });

export interface Mover {
  x: number; y: number; fx: number; fy: number; ix: number; iy: number; dashT: number; dashCd: number;
}
export interface Player extends Mover {
  hold: Item | null;
  act: boolean; // 버튼 누르는 중
  press: boolean; // 처리 대기 중인 누름
  actCd: number;
  work: number; // 홀드 작업 중인 스테이션(-1 없음)
  pingCd: number;
  seq: number; age: number; // 클라이언트 예측 보정용
  stats: Stats;
}
export interface Order { id: number; r: string; left: number; max: number; late: boolean }
export interface GameEvent { k: string; x?: number; y?: number; p?: number; v?: number; s?: string }

export interface GameState {
  stage: number; solo: boolean;
  time: number; // 남은 시간
  score: number; tips: number; served: number; missed: number; combo: number; bestCombo: number;
  players: Player[]; stations: Station[]; orders: Order[];
  nextOrder: number; orderId: number; rng: number; lastR: string[];
  dirty: number[]; // 반납 대기 중인 접시 타이머
  events: GameEvent[];
  over: boolean;
}

// ---- 조정값 ----
export const SPEED = 3.9;
export const DASH_SPEED = 9.5;
export const DASH_TIME = 0.17;
export const DASH_CD = 0.75;
export const RADIUS = 0.31;
export const REACH = 0.82;
export const ACT_CD = 0.12;
export const CHOP_TIME = 1.8;
export const WASH_TIME = 2.0;
export const RESCUE_TIME = 1.5;
export const DUO_BONUS = 2.6; // 둘이 같이 하면 2배보다 더 빠르다
export const DONE_GRACE = 11; // 완성 후 경고까지
export const WARN_GRACE = 9; // 경고 후 탈 때까지
export const DIRTY_DELAY = 4;
export const LATE_STAY = 50; // 늦은 주문이 기다려 주는 시간
export const PING_CD = 0.8;
/** 인원별 난이도(1~4명). every·limit·stars는 스테이지 값에 곱하고, orders·plates는 더한다 */
export const CREW = [
  { every: 1.5, limit: 1.5, stars: 0.55, orders: -9, plates: 0 },
  { every: 1, limit: 1, stars: 1, orders: 0, plates: 0 },
  { every: 0.75, limit: 0.95, stars: 1.25, orders: 1, plates: 1 },
  { every: 0.6, limit: 0.88, stars: 1.5, orders: 2, plates: 2 },
];
export const MAX_COMBO = 4;

/** crew = 함께 하는 사람 수 */
export const targets = (stage: number, crew: number): number[] =>
  STAGES[stage]!.stars.map((s) => Math.round((s * CREW[crew - 1]!.stars) / 10) * 10);
/** 카드가 더 많으면 작은 폰에서 알아보기 어려워 6장까지만 */
export const maxOrders = (stage: number, crew: number) => Math.min(6, Math.max(3, STAGES[stage]!.maxOrders + CREW[crew - 1]!.orders));
export const starsFor = (stage: number, crew: number, score: number) =>
  targets(stage, crew).filter((t) => score >= t).length;

export function newPlayer(x: number, y: number): Player {
  return {
    x, y, fx: 0, fy: 1, ix: 0, iy: 0, dashT: 0, dashCd: 0, hold: null, act: false, press: false, actCd: 0,
    work: -1, pingCd: 0, seq: 0, age: 0, stats: newStats(),
  };
}

export function newStations(stage: number): Station[] {
  return stageMap(stage).tiles.map((t) => ({
    t: t.t, x: t.x, y: t.y, box: t.box, item: null, prog: 0, c: [], cs: 0, ct: 0, n: 0,
  }));
}

export function newGame(stage: number, playerCount: number, seed: number): GameState {
  const map = stageMap(stage);
  const def = STAGES[stage]!;
  const stations = newStations(stage);
  stations.find((s) => s.t === 'rack')!.n = def.plates + CREW[playerCount - 1]!.plates;
  const g: GameState = {
    stage, solo: playerCount === 1, time: def.time, score: 0, tips: 0, served: 0, missed: 0, combo: 0, bestCombo: 0,
    players: Array.from({ length: playerCount }, (_, i) => newPlayer(...map.spawns[i]!)),
    stations, orders: [], nextOrder: 0, orderId: 1, rng: seed >>> 0 || 1, lastR: [], dirty: [], events: [], over: false,
  };
  addOrder(g, def.recipes[0]!);
  g.nextOrder = 5;
  return g;
}

function rand(g: GameState): number {
  g.rng = (g.rng + 0x6d2b79f5) >>> 0;
  let t = g.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// ---- 이동 ----
/** 서버와 클라이언트 예측이 공유하는 이동 함수. 플레이어끼리는 부딪히지 않는다. */
export function movePlayer(p: Mover, dt: number, stage: number): number {
  p.dashCd = Math.max(0, p.dashCd - dt);
  const mag = Math.hypot(p.ix, p.iy);
  if (mag > 0.1) { p.fx = p.ix / mag; p.fy = p.iy / mag; }
  let vx: number, vy: number;
  if (p.dashT > 0) {
    p.dashT = Math.max(0, p.dashT - dt);
    vx = p.fx * DASH_SPEED; vy = p.fy * DASH_SPEED;
  } else if (mag > 0.1) {
    vx = p.ix * SPEED; vy = p.iy * SPEED;
  } else return 0;
  const ox = p.x, oy = p.y;
  const n = Math.max(1, Math.ceil((Math.hypot(vx, vy) * dt) / 0.15));
  for (let i = 0; i < n; i++) {
    p.x += (vx * dt) / n; p.y += (vy * dt) / n;
    collide(p, stage);
  }
  return Math.hypot(p.x - ox, p.y - oy);
}

export function tryDash(p: Mover): boolean {
  if (p.dashCd > 0) return false;
  p.dashT = DASH_TIME; p.dashCd = DASH_CD;
  return true;
}

function collide(p: Mover, stage: number) {
  const idx = stageMap(stage).index;
  const cx = Math.floor(p.x), cy = Math.floor(p.y);
  // 면 접촉(가까운 타일)부터 밀어내야 모서리에 걸리지 않는다
  for (const [dx, dy] of NEIGHBORS) {
    const tx = cx + dx!, ty = cy + dy!;
    if (tx >= 0 && ty >= 0 && tx < COLS && ty < ROWS && idx[ty * COLS + tx]! < 0) continue;
    const nx = Math.max(tx, Math.min(p.x, tx + 1)), ny = Math.max(ty, Math.min(p.y, ty + 1));
    const ex = p.x - nx, ey = p.y - ny;
    const d = Math.hypot(ex, ey);
    if (d >= RADIUS || d === 0) continue;
    p.x = nx + (ex / d) * RADIUS; p.y = ny + (ey / d) * RADIUS;
  }
  p.x = Math.max(1 + RADIUS, Math.min(COLS - 1 - RADIUS, p.x));
  p.y = Math.max(1 + RADIUS, Math.min(ROWS - 1 - RADIUS, p.y));
}
const NEIGHBORS = [[0, -1], [0, 1], [-1, 0], [1, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]];

// ---- 상호작용 ----
export type Act =
  | 'take' | 'put' | 'stack' | 'plate' | 'chopPut' | 'chop' | 'cookAdd' | 'cookTake' | 'cookUndo' | 'rescue'
  | 'box' | 'boxReturn' | 'rackTake' | 'rackPut' | 'sinkPut' | 'wash' | 'returnTake' | 'serve' | 'trash';
export const HOLD_ACTS: ReadonlySet<Act> = new Set<Act>(['chop', 'wash', 'rescue']);
export const isTool = (t: StationType): t is Tool => t === 'pot' || t === 'pan' || t === 'grill';

type View = Pick<GameState, 'stage' | 'orders'>;

/** 이 스테이션에서 지금 할 수 있는 행동. 없으면 null */
export function actionFor(g: View, hold: Item | null, s: Station): Act | null {
  const accepts = (plate: string[], id: string) => plateAccepts(g.stage, plate, id);
  switch (s.t) {
    case 'counter':
      if (!hold) return s.item ? 'take' : null;
      if (!s.item) return 'put';
      if (hold.k === 'i' && s.item.k === 'p' && accepts(s.item.c, hold.id)) return 'plate';
      if (hold.k === 'p' && s.item.k === 'i' && accepts(hold.c, s.item.id)) return 'plate';
      if (hold.k === 'd' && s.item.k === 'd') return 'stack';
      return null;
    case 'board':
      if (!s.item) return hold?.k === 'i' && CHOP[hold.id] ? 'chopPut' : null;
      if (s.item.k !== 'i') return null;
      if (CHOP[s.item.id]) return hold ? null : 'chop';
      if (!hold) return 'take';
      return hold.k === 'p' && accepts(hold.c, s.item.id) ? 'plate' : null;
    case 'pot': case 'pan': case 'grill':
      if (s.cs === CS.BURNT) return 'rescue';
      if (s.cs === CS.DONE || s.cs === CS.WARN) {
        if (!hold) return 'cookTake';
        return hold.k === 'p' && accepts(hold.c, matchCook(g.stage, s.t, s.c)!.out) ? 'plate' : null;
      }
      if (s.cs === CS.COOK) return null;
      if (hold?.k === 'i' && cookAccepts(g.stage, s.t, s.c, hold.id)) return 'cookAdd';
      return !hold && s.c.length ? 'cookUndo' : null;
    case 'box':
      if (!hold) return 'box';
      if (hold.k === 'i' && hold.id === s.box) return 'boxReturn';
      return hold.k === 'p' && accepts(hold.c, s.box) ? 'plate' : null;
    case 'rack':
      if (!hold) return s.n > 0 ? 'rackTake' : null;
      if (hold.k === 'p' && !hold.c.length) return 'rackPut';
      return hold.k === 'i' && s.n > 0 && accepts([], hold.id) ? 'plate' : null;
    case 'sink':
      if (hold?.k === 'd') return 'sinkPut';
      return !hold && s.n > 0 ? 'wash' : null;
    case 'return':
      if (s.n <= 0) return null;
      return !hold ? 'returnTake' : hold.k === 'd' ? 'stack' : null;
    case 'serve': {
      if (hold?.k !== 'p') return null;
      const r = matchRecipe(g.stage, hold.c);
      return r && g.orders.some((o) => o.r === r.id) ? 'serve' : null;
    }
    case 'trash':
      return hold?.k === 'i' || (hold?.k === 'p' && hold.c.length) ? 'trash' : null;
  }
}

/** 의도와 다를 가능성이 큰 행동은 정면으로 볼 때만 고르도록 거리를 더한다 */
const PENALTY: Partial<Record<Act, number>> = { put: 0.22, trash: 0.45, cookUndo: 0.25, boxReturn: 0.3, rackPut: 0.2 };

const rectDist = (p: { x: number; y: number }, s: Station) =>
  Math.hypot(p.x - Math.max(s.x, Math.min(p.x, s.x + 1)), p.y - Math.max(s.y, Math.min(p.y, s.y + 1)));

export interface Target { i: number; act: Act | null }
/** 자석 보정: 닿는 범위에서 바라보는 방향·거리를 종합해 가장 가까운 "유효한" 스테이션을 고른다. */
export function findTarget(
  g: View & { stations: Station[] }, p: { x: number; y: number; fx: number; fy: number }, hold: Item | null,
): Target | null {
  let best: Target | null = null, bestScore = Infinity;
  for (let i = 0; i < g.stations.length; i++) {
    const s = g.stations[i]!;
    if (Math.abs(s.x + 0.5 - p.x) > 1.5 || Math.abs(s.y + 0.5 - p.y) > 1.5) continue;
    const d = rectDist(p, s);
    if (d > REACH) continue;
    const dx = s.x + 0.5 - p.x, dy = s.y + 0.5 - p.y, len = Math.hypot(dx, dy) || 1;
    const facing = (dx * p.fx + dy * p.fy) / len;
    const act = actionFor(g, hold, s);
    // 서빙대 정면에서 엉뚱하게 옆 조리대에 내려놓지 않도록, 못 내는 요리여도 서빙대를 대상으로 둔다
    const score = d + (len - 0.8) * 0.5 + (1 - facing) * 0.55 + (act ? PENALTY[act] ?? 0 : s.t === 'serve' && hold?.k === 'p' && hold.c.length ? 0.1 : 10);
    if (score < bestScore) { bestScore = score; best = { i, act }; }
  }
  return best;
}

const emit = (g: GameState, k: string, s: Station | Player | null, p?: number, extra?: Partial<GameEvent>) => {
  const e: GameEvent = { k, ...extra };
  if (s) { const c = 't' in s ? 0.5 : 0; e.x = +(s.x + c).toFixed(2); e.y = +(s.y + c).toFixed(2); }
  if (p !== undefined) e.p = p;
  if (g.events.length < 40) g.events.push(e);
};

function applyAction(g: GameState, pi: number, si: number, act: Act) {
  const p = g.players[pi]!, s = g.stations[si]!;
  const h = p.hold;
  switch (act) {
    case 'take': p.hold = s.item; s.item = null; s.prog = 0; emit(g, 'pick', s, pi); break;
    case 'put': s.item = h; p.hold = null; emit(g, 'put', s, pi); break;
    case 'stack': {
      const n = (h as { n: number }).n;
      if (s.t === 'return') { (h as { n: number }).n = n + s.n; s.n = 0; emit(g, 'pick', s, pi); }
      else { (s.item as { n: number }).n += n; p.hold = null; emit(g, 'put', s, pi); }
      break;
    }
    case 'plate': {
      p.stats.plate++;
      emit(g, 'plate', s, pi);
      if (h!.k === 'i') {
        if (s.t === 'rack') { s.n--; p.hold = { k: 'p', c: [h!.id] }; }
        else { (s.item as { c: string[] }).c.push(h!.id); p.hold = null; }
      } else if (h!.k === 'p') {
        if (s.t === 'box') h!.c.push(s.box);
        else if (isTool(s.t)) h!.c.push(takeCooked(g, s));
        else { h!.c.push((s.item as { id: string }).id); s.item = null; s.prog = 0; }
      }
      break;
    }
    case 'chopPut': s.item = h; s.prog = 0; p.hold = null; p.work = si; emit(g, 'put', s, pi); break;
    case 'chop': case 'wash': case 'rescue': p.work = si; break;
    case 'cookAdd':
      s.c.push((h as { id: string }).id); p.hold = null;
      if (matchCook(g.stage, s.t as Tool, s.c)) { s.cs = CS.COOK; s.ct = 0; p.stats.cook++; emit(g, 'sizzle', s, pi); }
      else emit(g, 'put', s, pi);
      break;
    case 'cookTake': p.hold = { k: 'i', id: takeCooked(g, s) }; emit(g, 'pick', s, pi); break;
    case 'cookUndo': p.hold = { k: 'i', id: s.c.pop()! }; emit(g, 'pick', s, pi); break;
    case 'box': p.hold = { k: 'i', id: s.box }; emit(g, 'pick', s, pi); break;
    case 'boxReturn': p.hold = null; emit(g, 'put', s, pi); break;
    case 'rackTake': s.n--; p.hold = { k: 'p', c: [] }; emit(g, 'pick', s, pi); break;
    case 'rackPut': s.n++; p.hold = null; emit(g, 'put', s, pi); break;
    case 'sinkPut': s.n += (h as { n: number }).n; p.hold = null; p.work = si; emit(g, 'splash', s, pi); break;
    case 'returnTake': p.hold = { k: 'd', n: s.n }; s.n = 0; emit(g, 'pick', s, pi); break;
    case 'trash': p.hold = h!.k === 'p' ? { k: 'p', c: [] } : null; emit(g, 'trash', s, pi); break;
    case 'serve': serve(g, pi, s); break;
  }
}

function takeCooked(g: GameState, s: Station): string {
  const out = matchCook(g.stage, s.t as Tool, s.c)!.out;
  s.c = []; s.cs = CS.IDLE; s.ct = 0; s.prog = 0;
  return out;
}

function serve(g: GameState, pi: number, s: Station) {
  const p = g.players[pi]!;
  const r = matchRecipe(g.stage, (p.hold as { c: string[] }).c)!;
  // 같은 메뉴가 여럿이면 가장 급한 주문부터. 이미 늦은 주문보다 보너스가 남은 주문을 우선한다.
  const o = g.orders.filter((v) => v.r === r.id).sort((a, b) => +a.late - +b.late || a.left - b.left)[0]!;
  g.orders.splice(g.orders.indexOf(o), 1);
  const { tip, combo } = orderReward(o, g.combo);
  g.combo = combo; g.bestCombo = Math.max(g.bestCombo, combo);
  g.score += r.price + tip; g.tips += tip; g.served++;
  p.hold = null; p.stats.serve++;
  g.dirty.push(DIRTY_DELAY);
  emit(g, 'serve', s, pi, { v: r.price + tip, s: r.id });
  if (tip) emit(g, 'tip', s, pi, { v: tip });
  if (combo >= 2 && !o.late) emit(g, 'combo', s, pi, { v: combo });
  if (!g.orders.length) g.nextOrder = Math.min(g.nextOrder, 1);
}

/** 팁은 남은 시간 비율(3단계) × 콤보. 늦은 주문은 기본 점수만 받고 콤보는 그대로 유지된다. */
export function orderReward(o: Order, combo: number): { tip: number; combo: number } {
  if (o.late) return { tip: 0, combo };
  const next = Math.min(MAX_COMBO, combo + 1);
  return { tip: Math.max(1, Math.ceil((o.left / o.max) * 3)) * 4 * next, combo: next };
}

function addOrder(g: GameState, r?: string) {
  const def = STAGES[g.stage]!;
  if (!r) {
    // 처음엔 쉬운 메뉴 위주, 진행될수록 전체 메뉴. 같은 메뉴 3연속은 피한다.
    const pool = def.recipes.slice(0, Math.max(2, Math.ceil(def.recipes.length * Math.min(1, (g.orderId + 1) / 5))));
    const [a, b] = g.lastR;
    const cand = a === b ? pool.filter((v) => v !== a) : pool;
    r = cand[Math.floor(rand(g) * cand.length)]!;
  }
  g.lastR = [r, g.lastR[0] ?? ''];
  const max = def.limit * CREW[g.players.length - 1]!.limit;
  g.orders.push({ id: g.orderId++, r, left: max, max, late: false });
  emit(g, 'order', null);
}

function tickOrders(g: GameState, dt: number) {
  for (const o of g.orders) {
    const before = o.left;
    o.left -= dt;
    if (!o.late && o.left <= 0) { o.late = true; o.left = LATE_STAY; o.max = LATE_STAY; emit(g, 'late', null, undefined, { v: o.id }); }
    else if (!o.late && before > 15 && o.left <= 15) emit(g, 'hurry', null, undefined, { v: o.id });
  }
  const n = g.orders.length;
  g.orders = g.orders.filter((o) => !(o.late && o.left <= 0)); // 감점 없이 조용히 떠난다
  if (g.orders.length < n) { g.missed += n - g.orders.length; g.combo = 0; emit(g, 'leave', null); }
  g.nextOrder -= g.orders.length <= 1 ? dt * 2 : dt; // 손이 비면 다음 주문이 빨리 온다
  const def = STAGES[g.stage]!;
  if (g.nextOrder <= 0) {
    if (g.orders.length < maxOrders(g.stage, g.players.length)) {
      addOrder(g);
      g.nextOrder = def.every * CREW[g.players.length - 1]!.every;
    } else g.nextOrder = 0;
  }
}

function tickCooker(g: GameState, s: Station, dt: number) {
  if (s.cs === CS.IDLE || s.cs === CS.BURNT) return;
  s.ct += dt;
  if (s.cs === CS.COOK && s.ct >= matchCook(g.stage, s.t as Tool, s.c)!.time) { s.cs = CS.DONE; s.ct = 0; emit(g, 'done', s); }
  else if (s.cs === CS.DONE && s.ct >= DONE_GRACE) { s.cs = CS.WARN; s.ct = 0; emit(g, 'warn', s); }
  else if (s.cs === CS.WARN && s.ct >= WARN_GRACE) { s.cs = CS.BURNT; s.ct = 0; s.prog = 0; emit(g, 'burnt', s); }
}

function tickWork(g: GameState, dt: number) {
  const workers = new Map<number, number[]>();
  g.players.forEach((p, i) => {
    if (p.work < 0) return;
    const s = g.stations[p.work]!;
    const a = actionFor(g, p.hold, s);
    if (!p.act || !a || !HOLD_ACTS.has(a) || rectDist(p, s) > REACH) { p.work = -1; return; }
    workers.set(p.work, [...(workers.get(p.work) ?? []), i]);
    const dx = s.x + 0.5 - p.x, dy = s.y + 0.5 - p.y, d = Math.hypot(dx, dy) || 1;
    if (Math.hypot(p.ix, p.iy) < 0.1) { p.fx = dx / d; p.fy = dy / d; }
  });
  for (const [si, ps] of workers) {
    const s = g.stations[si]!;
    const time = s.t === 'board' ? CHOP_TIME : s.t === 'sink' ? WASH_TIME : RESCUE_TIME;
    const before = s.prog;
    s.prog += (dt * (ps.length > 1 ? DUO_BONUS : 1)) / time;
    if (s.t !== 'sink' && Math.floor(before * 6) !== Math.floor(s.prog * 6)) emit(g, s.t === 'board' ? 'chop' : 'scrape', s, ps[0]);
    if (s.t === 'sink' && Math.floor(before * 3) !== Math.floor(s.prog * 3)) emit(g, 'scrub', s, ps[0]);
    if (s.prog < 1) continue;
    s.prog = 0;
    if (s.t === 'board') {
      s.item = { k: 'i', id: CHOP[(s.item as { id: string }).id]! };
      for (const i of ps) { g.players[i]!.stats.chop++; g.players[i]!.work = -1; }
      emit(g, 'chopped', s, ps[0]);
    } else if (s.t === 'sink') {
      s.n--;
      g.stations.find((v) => v.t === 'rack')!.n++;
      for (const i of ps) g.players[i]!.stats.wash++;
      emit(g, 'washed', s, ps[0]);
    } else {
      s.cs = CS.DONE; s.ct = 0;
      for (const i of ps) { g.players[i]!.stats.rescue++; g.players[i]!.work = -1; }
      emit(g, 'rescued', s, ps[0]);
    }
  }
}

/** 라운드를 dt초 진행한다. */
export function tick(g: GameState, dt: number) {
  if (g.over) return;
  g.players.forEach((p, i) => {
    p.age += dt;
    p.actCd = Math.max(0, p.actCd - dt);
    p.pingCd = Math.max(0, p.pingCd - dt);
    p.stats.dist += movePlayer(p, dt, g.stage);
    if (p.press && p.actCd <= 0) {
      p.press = false; p.actCd = ACT_CD;
      const t = findTarget(g, p, p.hold);
      if (t?.act) applyAction(g, i, t.i, t.act);
      else if (t && g.stations[t.i]!.t === 'serve' && p.hold?.k === 'p') emit(g, 'noorder', g.stations[t.i]!, i);
      else emit(g, 'nope', p, i);
    }
  });
  tickWork(g, dt);
  for (const s of g.stations) if (isTool(s.t)) tickCooker(g, s, dt);
  for (let i = g.dirty.length - 1; i >= 0; i--) {
    g.dirty[i]! -= dt;
    if (g.dirty[i]! <= 0) {
      g.dirty.splice(i, 1);
      const s = g.stations.find((v) => v.t === 'return')!;
      s.n++; emit(g, 'dirty', s);
    }
  }
  tickOrders(g, dt);
  const before = g.time;
  g.time = Math.max(0, g.time - dt);
  for (const m of [30, 10, 5, 4, 3, 2, 1]) if (before > m && g.time <= m) emit(g, 'clock', null, undefined, { v: m });
  if (g.time <= 0) g.over = true;
}

// ---- 입력 ----
/** 검증이 끝난 입력을 반영한다. act의 눌림 순간(edge)만 행동으로 처리된다. */
export function applyInput(p: Player, seq: number, x: number, y: number, act: boolean, dash: boolean) {
  const m = Math.hypot(x, y);
  if (m > 1) { x /= m; y /= m; }
  p.ix = x; p.iy = y;
  if (act && !p.act) p.press = true;
  p.act = act;
  if (dash) {
    if (m > 0.1) { p.fx = x / Math.hypot(x, y); p.fy = y / Math.hypot(x, y); }
    if (tryDash(p)) p.stats.dash++;
  }
  p.seq = seq; p.age = 0;
}

export function ping(g: GameState, pi: number, kind: number): boolean {
  const p = g.players[pi]!;
  if (p.pingCd > 0) return false;
  p.pingCd = PING_CD; p.stats.ping++;
  const t = findTarget(g, p, p.hold);
  const s = t ? g.stations[t.i]! : null;
  emit(g, 'ping', s ?? p, pi, { v: kind });
  return true;
}

// ---- 결과 ----
export interface Badge { emoji: string; title: string; line: string }
const BADGES: { key: keyof Stats; norm: number; b: Badge }[] = [
  { key: 'chop', norm: 9, b: { emoji: '🔪', title: '칼질 장인', line: '도마가 남아나질 않아요. {n}번이나 썰었습니다!' } },
  { key: 'serve', norm: 6, b: { emoji: '🏃', title: '서빙 스프린터', line: '손님 눈빛만 봐도 압니다. {n}접시 배달 완료!' } },
  { key: 'wash', norm: 5, b: { emoji: '🫧', title: '설거지 요정', line: '반짝반짝 접시 {n}장. 집에서도 부탁해요.' } },
  { key: 'cook', norm: 7, b: { emoji: '🔥', title: '불맛 마스터', line: '불 앞을 지킨 {n}번의 조리, 존경합니다.' } },
  { key: 'plate', norm: 14, b: { emoji: '🎨', title: '플레이팅 예술가', line: '{n}번 정성껏 담아낸 손끝 감성.' } },
  { key: 'dist', norm: 260, b: { emoji: '👟', title: '주방 마라토너', line: '오늘 주방에서만 {n}칸을 뛰었어요.' } },
  { key: 'dash', norm: 45, b: { emoji: '💨', title: '대시 중독자', line: '걷는 법을 잊으셨나요? 대시 {n}번!' } },
  { key: 'rescue', norm: 2, b: { emoji: '🚒', title: '탄 요리 구조대', line: '숯이 될 뻔한 요리를 {n}번 살려냈습니다.' } },
  { key: 'ping', norm: 12, b: { emoji: '📣', title: '사랑의 잔소리꾼', line: '핑 {n}번! 다 애정에서 나온 겁니다.' } },
];
const DEFAULT_BADGE: Badge = { emoji: '🧸', title: '주방의 마스코트', line: '존재만으로 힘이 됐어요. 진짜로요.' };

/** 행동 통계로 유머 배지를 고른다. 배지는 서로 겹치지 않는다. */
export function pickBadges(stats: Stats[]): Badge[] {
  const cand = stats.flatMap((s, p) => BADGES.map((d, bi) => {
    const others = stats.filter((_, i) => i !== p).map((o) => o[d.key]);
    const lead = others.length ? s[d.key] / (s[d.key] + Math.max(...others) || 1) : 0.6;
    return { p, bi, v: (s[d.key] / d.norm) * (0.4 + lead), n: Math.round(s[d.key]) };
  })).filter((c) => c.n > 0).sort((a, b) => b.v - a.v);
  const out: (Badge | undefined)[] = stats.map(() => undefined);
  const used = new Set<number>();
  for (const c of cand) {
    if (out[c.p] || used.has(c.bi)) continue;
    used.add(c.bi);
    const b = BADGES[c.bi]!.b;
    out[c.p] = { ...b, line: b.line.replace('{n}', String(c.n)) };
  }
  return out.map((b) => b ?? DEFAULT_BADGE);
}

export interface Result {
  stage: number; solo: boolean; score: number; tips: number; served: number; missed: number; bestCombo: number;
  stars: number; targets: number[]; badges: Badge[]; stats: Stats[]; unlocked: number;
}
export function makeResult(g: GameState): Omit<Result, 'unlocked'> {
  return {
    stage: g.stage, solo: g.solo, score: g.score, tips: g.tips, served: g.served, missed: g.missed, bestCombo: g.bestCombo,
    stars: starsFor(g.stage, g.players.length, g.score), targets: targets(g.stage, g.players.length),
    badges: pickBadges(g.players.map((p) => p.stats)), stats: g.players.map((p) => p.stats),
  };
}

/** 주문 카드의 재료 체크: 접시마다 가장 잘 맞는 주문 하나에 배정한다. 결과는 주문별로 담긴 comp 목록 */
export function orderProgress(g: Pick<GameState, 'orders' | 'stations' | 'players' | 'stage'>): string[][] {
  const plates: string[][] = [];
  const see = (it: Item | null) => { if (it?.k === 'p' && it.c.length) plates.push(it.c); };
  g.players.forEach((p) => see(p.hold));
  g.stations.forEach((s) => see(s.item));
  return g.orders.map((o) => {
    const comps = RECIPES[o.r]!.comps;
    let bi = -1;
    plates.forEach((c, i) => {
      const fits = c.every((v) => comps.includes(v)) && c.length <= comps.length;
      const better = bi < 0 || c.length > plates[bi]!.length;
      if (fits && better && (same(c, comps) || !matchRecipe(g.stage, c) || !g.orders.some((q) => same(c, RECIPES[q.r]!.comps)))) bi = i;
    });
    return bi < 0 ? [] : plates.splice(bi, 1)[0]!;
  });
}
