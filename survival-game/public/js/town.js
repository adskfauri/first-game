// 동네에서 벌어지는 일: 단수·단전, 헬리콥터, 집·차 경보, 먼 총소리, 라디오 긴급방송.
// 시각은 모두 시드와 날짜로만 정해진다. 그래서 긴급방송이 말한 일은 반드시 일어난다.
import { rng, clamp } from './util.js';
import { plan } from './longplay.js';
import { wired } from './food.js';

export const SIREN = { car: [26, 12], house: [30, 20] }; // [들리는 거리, 울리는 초]
export const HELI = { noise: 34, height: 10, hours: 2.4 };
const hm = (t) => `${Math.floor(t / 24) + 1}일차 ${Math.floor(t % 24)}시`;

/** 물은 4~7일차, 전기는 5~9일차에 끊긴다 (시작부터 잰 시각) */
export function outage(seed) { const r = rng(seed ^ 0x3d7f); r(); return { w: r.int(3, 6) * 24 + r.int(7, 18), p: r.int(4, 8) * 24 + r.int(7, 20) }; }
/** 헬리콥터: 6~8일차에 처음, 그 뒤로 8~10일마다 */
export function heliDays(seed, to) { const r = rng(seed ^ 0x6e1d), L = []; r(); for (let d = r.int(6, 8); d <= to; d += r.int(8, 10)) L.push({ d, t: (d - 1) * 24 + r.int(10, 14) }); return L; }
/** 멀리서 나는 총소리: 3일차부터 이틀에 한 번꼴 */
export function shotAt(seed, d) { const r = rng(seed ^ (d * 7561)); r(); return d >= 3 && r() < 0.5 ? (d - 1) * 24 + r.int(9, 20) + 0.5 : null; }
/** 경보기가 달린 건물. 시작한 집 가까이는 없다 */
export function guarded(g, b) { const s = g.world.spawn; return !!b && !b.home && Math.hypot(b.x + b.w / 2 - s.x, b.y + b.h / 2 - s.y) > 26 && rng(g.seed ^ (b.i * 9973 + 17))() < (b.type === 'police' || b.type === 'pharm' ? 0.6 : 0.2); }
/** 아직 울리지 않은 경보기가 살아 있는가 */
export const armed = (g, i) => i >= 0 && power(g) && !g.town.al.includes(i) && guarded(g, g.world.buildings[i]);

export const water = (g) => g.t < g.town.w, power = (g) => g.t < g.town.p;
export const initial = (seed) => ({ ...outage(seed), hd: 0, sd: 1, al: [], bd: 0, wo: 0, po: 0, off: [], rw: 0, gf: 0, go: 0 });
export const dump = (g) => ({ ...g.town });
/** 전에는 4일차가 지나면 단수, 6일차가 지나면 단전이었다. 옛 저장은 그 약속을 지킨다 */
export const restore = (g, s) => { g.town = s.tw ? { ...g.town, ...s.tw } : { ...g.town, w: 96, p: 144, hd: g.day, sd: g.day, wo: g.t >= 96 ? 1 : 0, po: g.t >= 144 ? 1 : 0 }; };

// ── 경보 ──
export function siren(g, kind, x, y, b) { if (g.sirens.some((s) => Math.hypot(s.x - x, s.y - y) < 2)) return; const [r, T] = SIREN[kind]; g.sirens.push({ x, y, r, T, b, t: 0 }); }
/** 경보기 달린 집에 들어가거나 창·문을 열면 울린다. 전기가 끊기면 조용하다 */
export function trip(g, i) { if (!armed(g, i)) return; const b = g.world.buildings[i]; g.town.al.push(i); siren(g, 'house', b.x + b.w / 2, b.y + b.h / 2, i); g.note('집 경보가 울린다! 놈들이 몰려오기 전에 빠져나가자', 1); }
/** 차를 뒤지다 경보를 건드린다 */
export function carTrip(g, x, y) { if (g.r() > 0.12 || g.day < 2) return; siren(g, 'car', x, y); g.note('차 경보를 건드렸다! 자리를 피하자', 1); }

// ── 긴급방송 ──
export const tuned = (g) => !!g.base.radio || g.count('radio') > 0;
/** 앞으로 두 날 동안의 소식 [시각, 내용] */
export function bulletin(g, span = 48) {
  const L = [], a = g.t, b = a + span, add = (t, m) => { if (t > a && t <= b) L.push([t, m]); }, T = g.town; add(T.w, '수돗물 공급 중단'); add(T.p, '전기 공급 중단'); for (const h of heliDays(g.seed, g.day + 3)) add(h.t, '군 헬리콥터 저공 비행 — 실내에 머물 것');
  for (let d = g.day; d <= g.day + 2; d++) { const P = plan(g.seed, d); if (P.includes('red')) add((d - 1) * 24 + 21.5, '대규모 무리 이동 — 외출 금지'); if (P.includes('fog')) add((d - 1) * 24 + 7, '짙은 안개'); if (P.includes('supply')) add((d - 1) * 24 + 7, '구호물자 투하'); }
  return L.sort((p, q) => p[0] - q[0]).map(([t, m]) => ({ t, m, at: hm(t) }));
}
export function listen(g) { const L = bulletin(g); g.sfx('radio'); g.noise(g.p.x, g.p.y, 5, 0.25); g.known.add('radio'); g.note(L.length ? `긴급방송: ${L.slice(0, 2).map((v) => `${v.at} ${v.m}`).join(' / ')}` : '긴급방송: 새 소식이 없다. 잡음만 들린다'); }

// ── 헬리콥터 ──
function startHeli(g, T = HELI.hours) { const a = g.r() * 6.28; g.heli = { x: g.p.x + Math.cos(a) * 60, y: g.p.y + Math.sin(a) * 60, a: a + 3.14, vx: 0, vy: 0, T, t: 0, n: 0, tx: g.p.x, ty: g.p.y, seen: 0 }; g.note('헬리콥터 소리가 다가온다. 밖에 있으면 놈들이 따라온다', 1); }
function fly(g, dt, h) {
  const q = g.heli, p = g.p; q.t += h; q.T -= h; const out = g.inB < 0 && !p.dead, end = q.T <= 0;
  // 밖에 있는 사람을 보면 따라다니고, 안으로 숨으면 마지막 본 곳에서 점점 멀어진다
  if (out && Math.hypot(p.x - q.x, p.y - q.y) < 45) { q.tx = p.x; q.ty = p.y; q.seen = 1; } else { q.wa = (q.wa ?? g.r() * 6.28) + dt * 0.05; q.tx += Math.cos(q.wa) * dt * 1.6; q.ty += Math.sin(q.wa) * dt * 1.6; }
  const o = g.now * 0.42, gx = end ? q.x + Math.cos(q.a) * 30 : q.tx + Math.cos(o) * 10, gy = end ? q.y + Math.sin(q.a) * 30 : q.ty + Math.sin(o) * 10, d = Math.hypot(gx - q.x, gy - q.y) || 1, v = clamp(d * 0.8, 3, 11), l = 1 - Math.exp(-dt * 0.9);
  q.vx += ((gx - q.x) / d * v - q.vx) * l; q.vy += ((gy - q.y) / d * v - q.vy) * l; q.x += q.vx * dt; q.y += q.vy * dt; q.a = Math.atan2(q.vy, q.vx); q.n -= dt;
  if (q.n <= 0) { q.n = 2.4; g.noise(q.x, q.y, HELI.noise, 0.12, true); g.sfx('heli', q.x, q.y, 3); if (g.sleep && g.near(q, 30)) g.wake('헬리콥터 소리에 깼다', 1); }
  if (end && Math.hypot(q.x - p.x, q.y - p.y) > 55 || q.T < -1) { g.heli = null; g.toast('헬리콥터가 멀어졌다'); }
}

/** 매 스텝 호출. h는 지난 게임 시간 */
export function update(g, dt, h) {
  const T = g.town, d = g.day, hr = g.hour;
  if (!T.wo && !water(g)) { T.wo = 1; g.note('수도가 끊겼다. 빗물이나 생수를 구해야 한다', 1); } if (!T.po && !power(g)) { T.po = 1; g.note('전기가 나갔다. 가로등도 냉장고도 멈췄다', 1); g.sfx('powerdown'); }
  if (hr >= 7.2 && T.bd < d) { T.bd = d; if (tuned(g) && bulletin(g, 24).length && !g.sleep) listen(g); }
  if (!g.heli && T.hd < d) for (const q of heliDays(g.seed, d)) if (q.d === d && g.t >= q.t) { T.hd = d; if (g.t < q.t + HELI.hours) startHeli(g, q.t + HELI.hours - g.t); }
  if (T.sd < d) { const t = shotAt(g.seed, d); if (t === null) T.sd = d; else if (g.t >= t) { T.sd = d; const a = g.r() * 6.28, R = g.r.range(38, 55), x = clamp(g.p.x + Math.cos(a) * R, 4, 116), y = clamp(g.p.y + Math.sin(a) * R, 4, 116); g.noise(x, y, 42, 0, true); g.sfx('farshot', x, y, 3); g.note('멀리서 총소리가 들렸다. 놈들이 그쪽으로 움직인다'); } }
  if (g.heli) fly(g, dt, h);
  for (const s of [...g.sirens]) { const k = Math.floor(s.t / 2.4); s.t += dt; if (k !== Math.floor(s.t / 2.4) || s.t === dt) { g.noise(s.x, s.y, s.r, 0.5, true); g.sfx(s.b === undefined ? 'alarm' : 'bellalarm', s.x, s.y, 3); if (g.sleep && g.near(s, 30)) g.wake('경보 소리에 깼다', 1); } if (s.t > s.T || s.b !== undefined && !power(g)) g.sirens.splice(g.sirens.indexOf(s), 1); }
}
/** 전기가 들어오는 동안 지금 있는 건물에는 등이 켜져 있다. 끈 건물과 잘 때는 어둡다 */
export function roomLight(g) { const b = g.world.buildings[g.inB]; if (!b || g.sleep || g.town.off.includes(g.inB) || !wired(g, g.inB)) return null; const f = Math.sin(g.now * 31) * Math.sin(g.now * 1.7) > 0.93 ? 0.5 : 1; const X = g.p.x - b.x, Y = g.p.y - b.y, q = b.floors.find(([x0, y0, x1, y1]) => X >= x0 && X < x1 && Y >= y0 && Y < y1) ?? [0, 0, b.w, b.h]; return { x: b.x + (q[0] + q[2]) / 2, y: b.y + (q[1] + q[3]) / 2, z: 2.35, r: Math.max(8, Math.hypot(q[2] - q[0], q[3] - q[1]) * 0.9), f }; } // 지금 있는 방의 등
