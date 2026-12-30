// 몸 쓰는 동작: 울타리·창문 넘기, 창문 여닫고 깨기, 넘어진 좀비 밟기, 소리쳐 끌어내기.
import { clamp, angDiff } from './util.js';
import * as WD from './wounds.js';
import * as MD from './moods.js';
import { trip } from './town.js';

/** 발로 밟기. 무기가 닳지 않고 넘어진 놈에게만 통한다 */
export const STOMP = { name: '밟기', kind: 'melee', dmg: 42, reach: 0.85, time: 0.8, stam: 9, kb: 0.4, arc: 1.25, style: 'stomp' };
export const CALL = { loud: 17, soft: 7 };
export const WIN_NOISE = 11;

/** 바로 앞에 넘어진 놈이 있고, 서 있는 놈은 손 닿는 곳에 없을 때만 밟는다 */
export function stompAt(g, d) {
  const p = g.p, near = (z, r, arc) => { const q = Math.hypot(z.x - p.x, z.y - p.y); return q < r && (q < 0.5 || Math.abs(angDiff(Math.atan2(z.y - p.y, z.x - p.x), p.a)) < arc) && g.world.los(p.x, p.y, z.x, z.y, true); };
  if (g.zombies.some((z) => !(z.down > 0) && near(z, d.kind === 'gun' ? 5 : d.reach + 0.3, 1.1))) return null; return g.zombies.find((z) => z.down > 0.2 && near(z, 1.1, 1.2)) ?? null;
}

// ── 넘기 ──
/** 지금 칸을 두른 네 경계 가운데 넘을 수 있는 울타리 */
export function fenceAt(g) {
  const p = g.p, w = g.world, x = Math.floor(p.x), y = Math.floor(p.y); let best = null, bd = 0.75;
  for (const [d, X, Y, q] of [['h', x, y, p.y - y], ['h', x, y + 1, y + 1 - p.y], ['v', x, y, p.x - x], ['v', x + 1, y, x + 1 - p.x]]) { if ((d === 'h' ? w.wallN : w.wallW)[w.e(X, Y)] !== 4 || q > bd) continue; const to = w.over(d, X, Y, p.x, p.y); if (to) { bd = q; best = { d, x: X, y: Y, cx: d === 'h' ? X + 0.5 : X, cy: d === 'h' ? Y : Y + 0.5, to }; } }
  return best;
}
/** 창문이 바로 앞인가 (옆으로 비켜서면 안 된다) */
export const facing = (p, w) => (w.d === 'h' ? Math.abs(p.y - w.y) < 0.85 && Math.abs(p.x - w.cx) < 0.6 : Math.abs(p.x - w.x) < 0.85 && Math.abs(p.y - w.cy) < 0.6);
/** 넘기 시작. 무겁거나 지치면 느리고, 달리다 넘으면 빠르지만 잘 넘어진다 */
export function hop(g, o) {
  const p = g.p, w = g.world, to = w.over(o.d, o.x, o.y, p.x, p.y); if (!to || p.hop || p.grab || p.trip > 0) return; const hv = MD.level(g, 'heavy'), lg = MD.level(g, 'lung'), run = p.speed > 3, T = (run ? 0.7 : 1.05) * (1 + 0.14 * hv + 0.08 * lg);
  p.act = null; p.swing = null; p.hop = { x0: p.x, y0: p.y, x1: to[0], y1: to[1], t: 0, T, h: o.win ? o.sill * 0.8 : 0.92, glass: o.st === 2, odds: 0.02 + 0.05 * lg + 0.08 * hv + (run ? 0.12 : 0) + (p.hp < 35 ? 0.05 : 0) }; g.sfx('cloth'); g.noise(p.x, p.y, 4, 0.25); g.known.add('hop');
}
export function hopping(g, dt) {
  const p = g.p, h = p.hop, ox = p.x, oy = p.y; h.t += dt; const k = clamp(h.t / h.T, 0, 1), e = k * k * (3 - 2 * k); p.x = h.x0 + (h.x1 - h.x0) * e; p.y = h.y0 + (h.y1 - h.y0) * e; p.hopZ = h.h * Math.sin(Math.PI * k); p.vx = p.vy = p.kx = p.ky = 0; p.crouchA += (Math.sin(Math.PI * k) - p.crouchA) * Math.min(1, dt * 12);
  const a = Math.atan2(h.y1 - h.y0, h.x1 - h.x0); p.a += clamp(angDiff(a, p.a), -9 * dt, 9 * dt); p.speed = Math.hypot(p.x - ox, p.y - oy) / dt; p.go = 0.5; p.phase += dt * 5;
  if (k < 1) return; p.hop = null; p.hopZ = 0; g.world.collide(p, 0.27); g.sfx('stepout', p.x, p.y, 1); g.noise(p.x, p.y, 5, 0.3);
  // 깨진 창틀에는 유리가 남아 있다. 장갑이 있으면 덜 베인다
  if (h.glass && g.r() < 0.4 && !g.god) { if (g.r() < WD.guard(p, 'hand', 'scratch')) g.toast('장갑이 유리를 막아 줬다'); else WD.injure(g, 'scratch', 'hand', false); }
  if (g.r() < h.odds) { p.trip = 1.1; p.stam = Math.max(0, p.stam - 8); g.sfx('punch'); g.toast('발이 걸려 넘어졌다', 1); }
}

// ── 창문 ──
const mark = (g, w) => { w.ch = 1; g.flow = null; g.emit('win'); };
export function openWin(g, w) { if (w.st || w.boards) return; w.st = 1; mark(g, w); trip(g, w.b); g.sfx('door', w.cx, w.cy); g.noise(w.cx, w.cy, 3, 0.25); }
export function closeWin(g, w) { if (w.st !== 1) return; w.st = 0; mark(g, w); g.sfx('doorclose', w.cx, w.cy); g.noise(w.cx, w.cy, 2.5, 0.2); }
/** 유리를 깬다. 소리가 크다 */
export function breakWin(g, w, hot = false, theirs = false) {
  if (w.st === 2) return; w.st = 2; w.hp = 0; mark(g, w); if (!theirs) trip(g, w.b); else if (g.near(w, 16)) g.toast('창문이 깨졌다! 놈들이 넘어온다', 1); g.sfx('glass', w.cx, w.cy, 1.4); g.noise(w.cx, w.cy, WIN_NOISE, 0.6, hot);
  for (let i = 0; i < 14; i++) g.part(w.cx, w.cy, w.sill + g.r() * 0.9, { c: [0.45, 0.52, 0.55], v: 2, s: 0.035, T: 0.7 });
}
/** 휘둘러 닿는 닫힌 창 */
export function winAhead(g, reach = 1.1) { const p = g.p; return g.world.wins.find((w) => !w.st && !w.boards && Math.hypot(w.cx - p.x, w.cy - p.y) < reach && Math.abs(angDiff(Math.atan2(w.cy - p.y, w.cx - p.x), p.a)) < 0.65); }
/** 총알이 지나간 창 */
export function shotWins(g, x, y, dx, dy, l) { for (const w of g.world.wins) { if (w.st || Math.abs(w.cx - x) > l + 1 || Math.abs(w.cy - y) > l + 1) continue; const t = w.d === 'h' ? (w.y - y) / (dy || 1e-9) : (w.x - x) / (dx || 1e-9); if (t > 0 && t < l && (w.d === 'h' ? Math.abs(x + dx * t - w.cx) : Math.abs(y + dy * t - w.cy)) < 0.5) breakWin(g, w, true); } }

// ── 소리쳐 부르기 ──
/** 무리를 원하는 쪽으로 끌거나, 한둘씩 떼어 낼 때 쓴다. 은신 중에는 속삭여 가까운 놈만 부른다 */
export function call(g) { const p = g.p; if (p.dead || g.sleep || (p.callCd ?? 0) > g.now) return; p.callCd = g.now + 1.2; g.sfx(p.sneak ? 'hey' : 'shout'); g.noise(p.x, p.y, p.sneak ? CALL.soft : CALL.loud, 0.7); if (!g.known.has('call')) { g.known.add('call'); g.toast('링 안의 놈들이 다가온다. 은신 중에 부르면 가까운 놈만 온다'); } }

export const dumpWins = (w) => w.wins.filter((v) => v.ch).map((v) => [v.i, v.st, v.boards, Math.round(v.bhp), Math.round(v.hp), v.cur]);
export function loadWins(w, L) { for (const [i, st, boards, bhp, hp, cur] of L ?? []) if (w.wins[i]) Object.assign(w.wins[i], { st, boards, bhp, hp, cur, ch: 1 }); }
