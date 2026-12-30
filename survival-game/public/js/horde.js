// 좀비의 몸과 습성: 눈과 귀, 무리 짓기, 담·창문 넘기, 두드리기. 그리고 시체 치우기.
import { clamp, angDiff, angLerp } from './util.js';
import { ITEMS } from './items.js';

const frac = (v) => v - Math.floor(v);
/** 눈은 한 마리마다 0.8~1.2배로 다르다 */
export const eye = (z) => 0.8 + 0.4 * frac(z.seed * 7.3);
/** 귀는 모두 같다: 화면의 소리 링이 곧 들리는 거리다. 벽을 사이에 두면 작은 소리는 덜 들리고, 총소리·경보처럼 큰 소리는 그대로다 */
export const MUFFLE = 0.75;
export const hears = (g, z, x, y, d, r, hot) => d <= r * (hot ? 1 : g.world.buildingAt(x, y) !== g.world.buildingAt(z.x, z.y) ? MUFFLE : 1);

// ── 무리 ──
export const HERD = 7;
/** 할 일 없는 놈은 가까운 놈을 따라다니며 뭉친다. 이끄는 놈은 멀리 걷고 나머지는 곁을 맴돈다 */
export function roam(g, z) {
  let b = z.boss; if (b && (b.hp <= 0 || b.boss || Math.hypot(b.x - z.x, b.y - z.y) > 18)) b = z.boss = null; const a = g.r() * 6.28;
  if (!b && !g.zombies.some((o) => o.boss === z)) { const inn = g.world.buildingAt(z.x, z.y); let bd = 12; for (const o of g.zombies) { if (o === z || o.boss || o.first || o.st !== 'idle' && o.st !== 'wander' || g.world.buildingAt(o.x, o.y) !== inn) continue; const d = Math.hypot(o.x - z.x, o.y - z.y); if (d < bd && g.zombies.reduce((n, v) => n + (v.boss === o), 0) < HERD) { bd = d; b = o; } } z.boss = b; }
  if (b) { const R = 0.9 + g.r() * 1.5; z.tx = b.x + Math.cos(a) * R; z.ty = b.y + Math.sin(a) * R; z.t = 9; return; }
  const R = g.zombies.some((o) => o.boss === z) ? 8 : 4; z.tx = clamp(z.x + Math.cos(a) * R, 2, 118); z.ty = clamp(z.y + Math.sin(a) * R, 2, 118); if (R > 4) z.t = 12;
}
/** 한 놈이 알아채면 바로 곁의 놈들도 고개를 돌린다 */
export function stir(g, z) { for (const o of g.zombies) if (o !== z && (o.st === 'idle' || o.st === 'wander') && !o.first && Math.hypot(o.x - z.x, o.y - z.y) < 4 && g.r() < 0.5 && g.world.los(o.x, o.y, z.x, z.y)) { o.st = 'investigate'; o.wake = 'noise'; o.tx = z.lx; o.ty = z.ly; o.lost = 10; } }

// ── 담과 창문 ──
const T_HOP = 1.25;
/** 가려는 쪽 바로 앞의 담·창문. 넘기 시작하거나(true) 두드릴 창문을 돌려준다 */
export function crossing(g, z, tx, ty, eager) {
  const w = g.world, x = Math.floor(z.x), y = Math.floor(z.y), dx = tx - z.x, dy = ty - z.y, L = [['v', dx > 0 ? x + 1 : x, y, dx > 0 ? x + 1 - z.x : z.x - x, Math.abs(dx)], ['h', x, dy > 0 ? y + 1 : y, dy > 0 ? y + 1 - z.y : z.y - y, Math.abs(dy)]].sort((a, b) => b[4] - a[4]);
  for (const [d, X, Y, q, far] of L) { if (far < 0.25 || q > 0.5 || !w.hoppable(d, X, Y)) continue; const v = w.win(d, X, Y); if (v && (v.boards || !v.st)) { if (eager) return v; continue; } const to = w.over(d, X, Y, z.x, z.y); if (!to) continue; z.hop = { x0: z.x, y0: z.y, x1: to[0], y1: to[1], t: 0, T: T_HOP * (z.spd > 2.6 ? 0.65 : 1), h: v ? v.sill * 0.75 : 0.85, win: !!v }; z.atkT = 0; return true; }
  return null;
}
/** 넘는 동안은 무방비다. 넘고 나면 대개 고꾸라진다 */
export function hopping(g, z, dt) {
  const h = z.hop, ox = z.x, oy = z.y; h.t += dt; const k = clamp(h.t / h.T, 0, 1), e = k * k * (3 - 2 * k); z.x = h.x0 + (h.x1 - h.x0) * e; z.y = h.y0 + (h.y1 - h.y0) * e; z.hopZ = h.h * Math.sin(Math.PI * k); z.speed = Math.hypot(z.x - ox, z.y - oy) / dt; z.phase += dt * 4; z.go = 0.5; z.vx = z.vy = 0; z.a = angLerp(z.a, Math.atan2(h.y1 - h.y0, h.x1 - h.x0), Math.min(1, dt * 7));
  if (k < 1) return; z.hop = null; z.hopZ = 0; z.path = 0; g.world.collide(z, 0.27); if (z.hp > 0 && g.r() < (h.win ? 0.75 : 0.6) && z.k !== 'brute') { z.down = z.downT = 1.3 + g.r() * 0.7; z.fd = 1; g.sfx('punch', z.x, z.y, 0.7); } else g.sfx('stepout', z.x, z.y);
}
export function unhop(g, z) { z.hop = null; z.hopZ = 0; g.world.collide(z, 0.27); }

// ── 두드리기 ──
/** 쫓던 사람을 놓친 문·창 앞에서 한동안 두드려 본다. 그 소리에 다른 놈들도 모인다 */
export function wantsKnock(g, z) { if (g.inB < 0 || z.knocked > g.now || g.p.dead) return null; const b = g.inB, L = [...g.world.doors, ...g.world.wins].filter((d) => d.b === b && !d.open && !d.broken && !d.st && (d.ext || d.win) && Math.hypot(d.cx - z.x, d.cy - z.y) < 1.5); return L.length && g.world.buildingAt(z.x, z.y) !== b && g.r() < 0.7 ? L[0] : null; }
export function knock(g, z, dt) {
  const d = z.door; z.t -= dt; if (z.t <= 0 || !d || d.open || d.broken || d.st || g.inB < 0) { z.st = 'idle'; z.t = 2 + g.r() * 3; z.door = null; z.knocked = g.now + 25; return; } z.a = angLerp(z.a, Math.atan2(d.cy - z.y, d.cx - z.x), Math.min(1, dt * 6)); z.speed = 0; z.go += -z.go * Math.min(1, dt * 7);
  if (z.cd <= 0) { z.cd = 1.3 + g.r() * 0.9; z.atkW = z.atkT = 0.45; z.struck = true; g.sfx('knock', d.cx, d.cy); g.noise(d.cx, d.cy, 5, 0.25); d.shake = Math.max(d.shake, 0.35); if (d.boards) d.bhp = Math.max(1, d.bhp - 1); else d.hp -= 1.2; if (d.hp <= 0) g.hitDoor(d, 1); if (g.sleep && g.near(d, 9)) g.wake('누군가 문을 두드리는 소리에 깼다', 1); if (!g.known.has('knock') && g.near(d, 12)) { g.known.add('knock'); g.toast('밖에서 두드린다. 조용히 있으면 곧 흥미를 잃는다', 1); } }
}

// ── 시체 치우기 ──
export const BURN = { r: 2.6, T: 14 };
export function drag(g, c) { const p = g.p; if (p.drag) return drop(g); if (p.stam < 10) return g.toast('기력이 없다', 1); p.drag = c; g.sfx('cloth'); if (!g.known.has('drag')) { g.known.add('drag'); g.toast('시체를 끌고 간다. 느리고 싸울 수 없다'); } }
export function drop(g) { if (g.p.drag) { g.p.drag = null; g.sfx('punch', g.p.x, g.p.y, 0.5); } }
/** 끌리는 시체는 등 뒤에서 따라온다 */
export function haul(g, dt) { const p = g.p, c = p.drag; if (!c) return; if (p.dead || p.grab || p.hop || p.trip > 0 || !g.corpses.includes(c)) return drop(g); const d = Math.hypot(c.x - p.x, c.y - p.y); if (d > 2.2) return drop(g); if (d > 0.75) { const k = (d - 0.75) / d; c.x += (p.x - c.x) * k; c.y += (p.y - c.y) * k; const a = Math.atan2(p.y - c.y, p.x - c.x) + (c.dir > 0 ? 0 : Math.PI); c.a += angDiff(a, c.a) * Math.min(1, dt * 5); g.world.collide(c, 0.2); if (g.r() < dt * 0.6) g.blood(c.x, c.y, 0.3); } if (p.speed > 0.3) { p.stam = Math.max(0, p.stam - dt * 5); if (p.stam <= 0) { drop(g); g.toast('힘이 빠져 놓쳤다', 1); } } }
export const near = (g, c) => g.corpses.filter((o) => Math.hypot(o.x - c.x, o.y - c.y) < BURN.r);
export function burn(g, c) {
  if (g.inB >= 0 || g.world.buildingAt(c.x, c.y) >= 0) return g.toast('집 안에서는 태울 수 없다', 1); const L = near(g, c); g.startAct({ type: 'use', T: 2.4, label: `시체 ${L.length}구 태우는 중`, done: () => { if (!g.take('fuel')) return; drop(g); g.pyres.push({ x: c.x, y: c.y, t: 0, L }); g.sfx('ignite', c.x, c.y); g.noise(c.x, c.y, 8, 0.3); g.emit('inv'); } }); g.sfx('drink');
}
export function pyres(g, dt) { for (const q of [...g.pyres]) { q.t += dt; for (const c of q.L) if (g.near(c, 18) && g.r() < dt * 7) { g.part(c.x + g.r.range(-0.3, 0.3), c.y + g.r.range(-0.3, 0.3), 0.2, { c: [1, 0.42, 0.1], v: 0.15, s: 0.3, T: 0.6, g: -2.6, o: 0.75 }); if (g.r() < 0.5) g.part(c.x, c.y, 0.8, { c: [0.06, 0.06, 0.06], v: 0.2, s: 0.4, T: 2.6, g: -0.6, grow: 2.4, o: 0.4 }); } if (Math.hypot(q.x - g.p.x, q.y - g.p.y) < 0.8 && g.r() < dt * 1.5 && !g.god) g.p.hp = Math.max(1, g.p.hp - 3); if (q.t > BURN.T) { g.corpses = g.corpses.filter((c) => !q.L.includes(c)); g.pyres.splice(g.pyres.indexOf(q), 1); } } }
/** 시체 옆에 뜨는 두 번째 동작 */
export function corpseAlts(g, c) { const L = [['시체 끌기', () => drag(g, c)]]; if (g.count('fuel') && g.inB < 0) L.push([`시체 태우기 (${ITEMS.fuel.name})`, () => burn(g, c)]); return L; }
