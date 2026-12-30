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
