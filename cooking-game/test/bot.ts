// 규칙대로만 플레이하는 테스트용 봇. 모든 스테이지가 실제로 클리어 가능한지, 별 기준이 적당한지 확인한다.
import { CHOP, COLS, COOKS, RECIPES, ROWS, stageMap } from '../src/shared/data.ts';
import { CS, HOLD_ACTS, actionFor, findTarget, isTool, type GameState, type Item } from '../src/shared/game.ts';

export interface BotMem { order: number; plate: number; pulse: number; stuck: number; pot: number }
export const newMem = (): BotMem => ({ order: -1, plate: -1, pulse: 0, stuck: 0, pot: -1 });
export interface BotOut { x: number; y: number; act: boolean; dash: boolean }

const RAW: Record<string, string> = Object.fromEntries(Object.entries(CHOP).map(([a, b]) => [b, a]));

export function bot(g: GameState, pi: number, mem: BotMem, others: BotMem[] = []): BotOut {
  const p = g.players[pi]!, h = p.hold, st = g.stations;
  if (mem.pulse > 0) { mem.pulse--; return { x: 0, y: 0, act: false, dash: false }; }
  const goal = plan();
  if (goal < 0) return { x: 0, y: 0, act: false, dash: false };
  const t = findTarget(g, p, h);
  if (t?.i === goal && t.act) {
    if (t.act === 'put' && h?.k === 'p') mem.plate = goal;
    if (HOLD_ACTS.has(t.act)) return { x: 0, y: 0, act: true, dash: false };
    if (t.act === 'take' && goal === mem.plate) mem.plate = -1;
    mem.pulse = 5;
    return { x: 0, y: 0, act: true, dash: false };
  }
  return { ...steer(goal), act: false, dash: false };

  function near(pred: (i: number) => boolean): number {
    let b = -1, bd = 1e9;
    st.forEach((s, i) => {
      if (!pred(i)) return;
      const d = Math.abs(s.x + 0.5 - p.x) + Math.abs(s.y + 0.5 - p.y);
      if (d < bd) { bd = d; b = i; }
    });
    return b;
  }
  function itemAt(i: number, id: string) { const it = st[i]!.item; return it?.k === 'i' && it.id === id; }
  function freeCounter() {
    return near((i) => st[i]!.t === 'counter' && !st[i]!.item && !(st[i]!.x % 12 === 0 && st[i]!.y % 5 === 0));
  }
  function plan(): number {
    let o = g.orders.find((v) => v.id === mem.order);
    if (!o) {
      o = g.orders.find((v) => !others.some((m) => m !== mem && m.order === v.id));
      mem.order = o?.id ?? -1;
    }
    const pl: Item | null = mem.plate >= 0 ? st[mem.plate]!.item : null;
    if (mem.plate >= 0 && pl?.k !== 'p') mem.plate = -1;
    const have = h?.k === 'p' ? h.c : pl?.k === 'p' ? pl.c : [];
    const comps = o ? RECIPES[o.r]!.comps : [];
    const wrong = have.some((c) => !comps.includes(c));
    const missing = comps.filter((c) => !have.includes(c));
    const rack = near((i) => st[i]!.t === 'rack');

    if (h?.k === 'd') return near((i) => st[i]!.t === 'sink');
    if (h?.k === 'p') {
      if (!o) return freeCounter();
      if (wrong) return near((i) => st[i]!.t === 'trash');
      if (!missing.length) return near((i) => st[i]!.t === 'serve');
      const src = near((i) => {
        const s = st[i]!;
        return missing.some((c) => s.box === c || itemAt(i, c) || (isTool(s.t) && (s.cs === CS.DONE || s.cs === CS.WARN) && out(i) === c));
      });
      return src >= 0 ? src : freeCounter();
    }
    if (h?.k === 'i') {
      if (missing.includes(h.id)) {
        if (mem.plate >= 0) return mem.plate;
        if (st[rack]!.n > 0 && actionFor(g, h, st[rack]!)) return rack;
        return freeCounter();
      }
      const need = missing.flatMap((c) => COOKS.find((k) => k.out === c)?.in ?? []);
      if (need.includes(h.id)) {
        if (mem.pot >= 0 && actionFor(g, h, st[mem.pot]!) === 'cookAdd') return mem.pot;
        const c = near((i) => isTool(st[i]!.t) && st[i]!.c.length > 0 && actionFor(g, h, st[i]!) === 'cookAdd');
        if (c >= 0) return c;
        const e = near((i) => isTool(st[i]!.t) && actionFor(g, h, st[i]!) === 'cookAdd');
        return e >= 0 ? e : freeCounter();
      }
      const chopped = CHOP[h.id];
      if (chopped && (missing.includes(chopped) || need.includes(chopped))) {
        const b = near((i) => st[i]!.t === 'board' && !st[i]!.item);
        return b >= 0 ? b : freeCounter();
      }
      return near((i) => st[i]!.t === 'trash');
    }
    const burnt = near((i) => st[i]!.cs === CS.BURNT);
    if (burnt >= 0) return burnt;
    const chore = () => {
      const sink = near((i) => st[i]!.t === 'sink');
      if (st[sink]!.n > 0) return sink;
      const ret = near((i) => st[i]!.t === 'return');
      return st[ret]!.n > 0 ? ret : -1;
    };
    if (st[rack]!.n === 0 && mem.plate < 0) { const c = chore(); if (c >= 0) return c; }
    if (!o) return chore();
    if (mem.plate >= 0 && (!missing.length || wrong)) return mem.plate;
    const cooked = missing.filter((c) => COOKS.some((k) => k.out === c));
    for (const c of [...cooked, ...missing.filter((v) => !cooked.includes(v))]) {
      const s = step(c);
      if (s >= 0) return s;
    }
    return chore();
  }
  function out(i: number) {
    const s = st[i]!;
    return COOKS.find((k) => k.tool === s.t && k.in.length === s.c.length && k.in.every((v) => s.c.includes(v)))?.out;
  }
  function step(comp: string): number {
    const lying = near((i) => itemAt(i, comp));
    if (lying >= 0) return lying;
    if (st.some((s) => s.box === comp)) return near((i) => st[i]!.box === comp);
    if (RAW[comp]) {
      const raw = RAW[comp]!;
      const b = near((i) => st[i]!.t === 'board' && itemAt(i, raw));
      if (b >= 0) return b;
      const free = near((i) => st[i]!.t === 'board' && !st[i]!.item);
      if (free < 0) return near((i) => st[i]!.t === 'board');
      const l = near((i) => itemAt(i, raw));
      return l >= 0 ? l : near((i) => st[i]!.box === raw);
    }
    const k = COOKS.find((c) => c.out === comp)!;
    const mine = near((i) => out(i) === comp);
    if (mine >= 0) return st[mine]!.cs === CS.COOK ? -1 : mine;
    const fits = (i: number) => (st[i]!.t === k.tool && st[i]!.cs === CS.IDLE && st[i]!.c.every((v) => k.in.includes(v)) ? st[i]!.c.length : 0);
    const most = Math.max(...st.map((_, i) => fits(i))); // 두 냄비 사이에서 왔다 갔다 하지 않게 가장 많이 찬 것부터
    const partial = mem.pot >= 0 && fits(mem.pot) > 0 ? mem.pot : near((i) => most > 0 && fits(i) === most);
    mem.pot = partial;
    if (partial < 0 && near((i) => st[i]!.t === k.tool && !st[i]!.c.length) < 0) {
      const done = near((i) => st[i]!.t === k.tool && st[i]!.cs !== CS.COOK && st[i]!.cs !== CS.IDLE);
      return done;
    }
    const got = partial >= 0 ? st[partial]!.c : [];
    for (const v of k.in) if (!got.includes(v)) { const s = step(v); if (s >= 0) return s; }
    return -1;
  }
  function steer(goalI: number) {
    const s = st[goalI]!;
    const idx = stageMap(g.stage).index;
    const free = (x: number, y: number) => x >= 0 && y >= 0 && x < COLS && y < ROWS && idx[y * COLS + x]! < 0;
    const cx = Math.floor(p.x), cy = Math.floor(p.y);
    const dist = new Map<number, number>();
    const q: number[] = [];
    for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const x = s.x + dx!, y = s.y + dy!;
      if (free(x, y)) { dist.set(y * COLS + x, 0); q.push(y * COLS + x); }
    }
    for (let i = 0; i < q.length; i++) {
      const c = q[i]!, x = c % COLS, y = (c - x) / COLS;
      for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        const n = (y + dy!) * COLS + x + dx!;
        if (free(x + dx!, y + dy!) && !dist.has(n)) { dist.set(n, dist.get(c)! + 1); q.push(n); }
      }
    }
    const here = dist.get(cy * COLS + cx) ?? 99;
    let tx: number, ty: number;
    if (here === 0) {
      // 옆 칸 스테이션이 대신 잡히지 않게 칸 중앙을 맞춘 뒤 정면으로 붙는다
      const horiz = s.x !== cx;
      const off = horiz ? cy + 0.5 - p.y : cx + 0.5 - p.x;
      if (Math.abs(off) > 0.12) { tx = horiz ? p.x : cx + 0.5; ty = horiz ? cy + 0.5 : p.y; }
      else { tx = s.x + 0.5; ty = s.y + 0.5; }
    } else {
      tx = cx + 0.5; ty = cy + 0.5;
      let b = here;
      for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        const d = dist.get((cy + dy!) * COLS + cx + dx!);
        if (d !== undefined && d < b && free(cx + dx!, cy + dy!)) { b = d; tx = cx + dx! + 0.5; ty = cy + dy! + 0.5; }
      }
    }
    const dx = tx - p.x, dy = ty - p.y, m = Math.hypot(dx, dy) || 1, sp = Math.min(1, Math.max(0.3, m * 4));
    return { x: (dx / m) * sp, y: (dy / m) * sp };
  }
}
