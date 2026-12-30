// 음식의 신선도. 묶음마다 상한 정도 a(게임 시간)를 들고 다니고, 차가운 냉장고 안에서는 천천히 는다.
import { ITEMS } from './items.js';
import { power } from './town.js';

export const COLD = 0.15; // 전기가 들어오는 냉장고 안에서 상하는 빠르기
export const STAGE = ['신선함', '상하기 시작', '썩음'];
/** 0 신선, 1 상하기 시작, 2 썩음. 통조림처럼 상하지 않는 것은 -1 */
export const stage = (it) => { const R = ITEMS[it.id].rot; return !R ? -1 : (it.a ?? 0) < R * 0.5 ? 0 : (it.a ?? 0) < R ? 1 : 2; };
/** 같은 것끼리 합치기. 신선도는 섞인 만큼 평균이 된다 */
export function join(to, it, n = it.n) { if (ITEMS[it.id].rot) to.a = Math.round((((to.a ?? 0) * to.n + (it.a ?? 0) * n) / (to.n + n)) * 100) / 100; to.n += n; }

/** 우리 집은 발전기로도 전기가 들어온다 */
export const wired = (g, b) => power(g) || b === 0 && g.town.go === 1 && g.town.gf > 0;
export const cold = (g, c) => (c.table === 'fridge' || c.table === 'cooler') && wired(g, c.b);
const age = (L, h) => { for (const it of L) if (ITEMS[it.id].rot) it.a = Math.round(((it.a ?? 0) + h) * 100) / 100; };
/** 매 스텝 호출. 15분(게임 시간)마다 모아서 센다 */
export function update(g, h) { g.rotH = (g.rotH ?? 0) + h; if (g.rotH < 0.25) return; const k = g.rotH; g.rotH = 0; age(g.p.inv, k); for (const d of g.drops) age([d.it], k); for (const c of g.world.containers) if (c.items.length) age(c.items, k * (cold(g, c) ? COLD : 1)); for (const e of g.events) if (e.box) age(e.box.items, k); }
/** 뒤지지 않은 상자는 저장되지 않으므로, 불러올 때 지난 시간만큼 상하게 한다 */
export function catchUp(g) { const t = g.t - 8, on = Math.min(t, Math.max(0, g.town.p - 8)); for (const c of g.world.containers) if (!c.searched && !c.re && c.items.length) age(c.items, c.table === 'fridge' || c.table === 'cooler' ? on * COLD + t - on : t); }

// ── 먹기 ──
/** 먹은 것의 상태에 따른 배부름 배율. 상하거나 날것이면 탈이 날 수 있다 */
export function eat(g, it) {
  const d = ITEMS[it.id], p = g.p, s = stage(it); let k = 1, odds = d.taint ?? d.raw ?? 0, h = 6; if (s === 1) { k = 0.75; p.sad = Math.min(100, p.sad + 4); odds = Math.max(odds, 0.08); } if (s === 2) { k = 0.45; p.sad = Math.min(100, p.sad + 14); odds = 0.85; h = 12; }
  if (g.r() < odds) { p.sick = Math.min(24, Math.max(p.sick, h)); g.toast(d.taint ? '물이 이상하다. 배가 뒤틀린다' : s === 2 ? '썩은 음식이다. 속이 뒤집힌다' : '날것이 탈을 냈다. 속이 메스껍다', 1); } return k;
}
/** 식중독: 허기와 갈증이 빨라지고, 심하면 몸이 상한다 (체력 20까지) */
export function poison(g, h) { const p = g.p; if (!p.sick || g.god) return; p.food = Math.max(0, p.food - 1.5 * h); p.water = Math.max(0, p.water - 2 * h); if (p.sick > 8 && p.hp > 20) p.hp = Math.max(20, p.hp - 2.5 * h); }

// ── 요리 ──
/** 불이 있는 곳: 전기·가스가 들어오는 건물의 가스레인지, 거리의 드럼통 불 */
export function heat(g) { const p = g.p, near = (x, y) => Math.hypot(x - p.x, y - p.y) < 1.6; return g.world.fires.some((f) => near(f.x, f.y)) || g.world.furniture.some((f) => f.kind === 'stove' && near(f.cx, f.cy) && f.b === g.inB && wired(g, f.b)); }
/** 요리 재료로 쓸 수 있는가: 썩은 것은 안 된다 */
export const usable = (g, id) => { const it = g.p.inv.find((v) => v.id === id); return !it || stage(it) < 2; };

// ── 자동으로 마시기 ──
export const AUTO_DRINK = 60;
/** 목이 마르면 가진 깨끗한 물을 알아서 마신다 */
export function sip(g, dt) { g.sipT = (g.sipT ?? 0) - dt; const p = g.p; if (g.sipT > 0 || p.water > AUTO_DRINK || g.sleep || p.act || p.swing || p.grab || p.hop || g.threat(8) || !g.count('water')) return; g.sipT = 5; g.consume('water', null, true); g.sfx('drink'); if (!g.known.has('sip')) { g.known.add('sip'); g.toast('목이 말라 물병의 물을 마셨다'); } }
