// 비 오는 밤거리: 빗방울이 떨어질 자리, 창문과 간판의 불빛, 화면 배율. 그리기 전 계산만 있어 Node에서 검증한다.
import { clamp } from './util.js';
import * as TW from './town.js';

const h1 = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); }, wrap = (v, s) => ((v % s) + s) % s;

// ── 화면 배율 ──
export const ZOOM = [0.6, 1.8], NOTCH = 1.16;
export const zoomBy = (z, k) => clamp(z * (Number.isFinite(k) && k > 0 ? k : 1), ...ZOOM);
/** 휠 한 칸은 대략 100. 트랙패드의 잘게 나뉜 값도 같은 빠르기가 된다 */
export const wheel = (dy, mode = 0) => Math.exp(-clamp(dy * (mode === 1 ? 33 : mode === 2 ? 300 : 1), -160, 160) * 0.0012);

// ── 비 ──
export const FALL = 9, LAND = 0.82, WIND = 0.09;
/** i번째 빗방울. 자리는 땅에 붙어 있어 화면이 움직여도 끌려오지 않는다. f가 LAND를 넘으면 땅에 닿아 튀는 중이다 */
export function drop(i, t, cx, cy, S, o = {}) {
  const k = t / (0.72 + 0.25 * h1(i + 0.5)) + h1(i + 7.3), n = Math.floor(k); o.f = k - n; const a = h1(i * 1.37 + (n % 997) * 3.11), b = h1(i * 2.19 + (n % 991) * 5.27);
  o.x = cx + wrap(a * S - cx, S) - S / 2; o.y = cy + wrap(b * S - cy, S) - S / 2; o.z = Math.max(0, FALL * (1 - o.f / LAND)); o.hit = o.f > LAND ? (o.f - LAND) / (1 - LAND) : -1; return o;
}

// ── 불빛 ──
/** 밤이고 전기가 들어올 때만 켜진다. 끊기면 동네가 깜깜해진다 */
const live = (g) => (TW.power(g) ? clamp((g.nightK() - 0.2) / 0.4, 0, 1) : 0);
/** 켜진 채 버려진 집. 우리 집은 직접 켜고 끄므로 뺀다 */
export const abandoned = (g, b) => b > 0 && !g.town.off.includes(b) && (g.world.buildings[b].sign !== undefined ? h1(b + 2.6) < 0.75 : h1(b + 40.3) < 0.4);
/** 창문이 내는 빛 0~1. 깨지거나 열린 창은 빛나지 않고, 커튼과 판자는 가린다 */
export function winGlow(g, w) { if (w.st || !abandoned(g, w.b) || h1(w.i * 1.7 + 3) > 0.72) return 0; return live(g) * (w.cur === 2 ? 0.3 : 1) * Math.max(0, 1 - w.boards * 0.27); }
/** 창 안쪽 모습: 0 커튼, 1 블라인드, 2 맨 유리 */
export const winLook = (w) => Math.floor(h1(w.i * 2.3 + 11) * 3);
const TUBE = [1, 1, 2, 1, 2, 0, 1]; // 간판 등: 0 죽음, 1 멀쩡, 2 껌뻑임
export function signGlow(g, b) { const k = TUBE[b.sign]; if (!k) return 0; const v = live(g); if (k === 1 || !v) return v; const s = Math.sin(g.now * 37 + b.i) * Math.sin(g.now * 2.3 + b.i * 2); return v * (s > 0.35 ? 0.12 : 0.8); }
export const SIGN_LIGHT = [[0.35, 0.95, 0.7], [0.75, 0.95, 0.78], [1, 0.42, 0.26], [0.42, 0.6, 1], [1, 0.72, 0.26], [0, 0, 0], [1, 0.4, 0.34]];
/** 창과 간판에서 밖으로 새는 빛. inside(b)가 참인 집은 들여다보는 중이라 방 안도 밝힌다 */
export function spill(g, x, y, R, inside = () => false) {
  const out = [], w = g.world; if (!live(g)) return out;
  for (const v of w.wins) {
    if (Math.abs(v.cx - x) > R || Math.abs(v.cy - y) > R) continue; const k = winGlow(g, v); if (!k) continue; const h = v.d === 'h', s = w.buildingAt(h ? v.cx : v.cx - 0.5, h ? v.cy - 0.5 : v.cy) === v.b ? 1 : -1, shop = v.sill < 0.9, c = shop ? [0.8, 0.86, 0.8] : [1.05, 0.72, 0.36], d = Math.hypot(v.cx - x, v.cy - y);
    out.push({ x: v.cx + (h ? 0 : s * 0.3), y: v.cy + (h ? s * 0.3 : 0), z: 1.5, r: 4.6, c: c.map((q) => q * k * 0.8), d, fix: 1 }); if (inside(v.b) && v.b !== g.inB) out.push({ x: v.cx - (h ? 0 : s * 1.3), y: v.cy - (h ? s * 1.3 : 0), z: 2.2, r: 6, c: c.map((q) => q * k * 0.7), d, fix: 1 });
  }
  for (const b of w.buildings) { if (b.sign === undefined) continue; const k = signGlow(g, b), e = b.signSide === 'e', X = e ? b.x + b.w + 0.7 : b.x + b.w / 2, Y = e ? b.y + b.h / 2 : b.y + b.h + 0.7; if (k && Math.abs(X - x) < R + 2 && Math.abs(Y - y) < R + 2) for (const o of [-1.1, 1.1]) out.push({ x: X + (e ? 0 : o), y: Y + (e ? o : 0), z: 2.4, r: 6.5, c: SIGN_LIGHT[b.sign].map((q) => q * k * 0.8), d: Math.hypot(X - x, Y - y), fix: 1 }); }
  return out.sort((a, b) => a.d - b.d);
}
