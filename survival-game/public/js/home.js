// 거점: 빗물받이 통, 발전기, 커튼과 불빛, 그리고 대상 옆에 뜨는 두 번째 동작들.
import { W } from './world.js';
import { ITEMS, makeItem } from './items.js';
import * as FD from './food.js';
import * as MV from './moves.js';
import { roomLight } from './town.js';
import { corpseAlts } from './horde.js';

export const RAIN_MAX = 12, FUEL_CAN = 10, FUEL_MAX = 30, GEN_NOISE = 13, CURTAIN_CLOTH = 2, GLOW = 18;
export const SITES = ['rain', 'gen'];

/** 우리 집 바깥벽에 붙은 빈자리. 문·창문 앞과 좁은 골목은 피한다. 항상 같은 자리다 */
export function yard(w) {
  if (w.yard) return w.yard; const b = w.buildings[0], L = [], out = []; for (let i = 0; i < b.w; i++) L.push([i, -1, 0, -1], [i, b.h, 0, 1]); for (let j = 0; j < b.h; j++) L.push([-1, j, -1, 0], [b.w, j, 1, 0]);
  for (const [i, j, dx, dy] of L) { const x = b.x + i, y = b.y + j, free = (X, Y) => !w.blocked[Y * W + X] && !w.sealed.has(Y * W + X) && w.buildingAt(X, Y) < 0; let ok = 1; for (let k = 0; k < 3; k++) for (let s = -1; s <= 1; s++) if ((k || !s) && !free(x + dx * k + (dx ? 0 : s), y + dy * k + (dy ? 0 : s))) ok = 0; const cx = x + 0.5 - dx * 0.12, cy = y + 0.5 - dy * 0.12; if (!ok || [...w.doors, ...w.wins].some((d) => Math.hypot(d.cx - cx, d.cy - cy) < (d.win ? 0.9 : 2.2)) || out.some((o) => Math.hypot(o.x - cx, o.y - cy) < 1.6)) continue; out.push({ x: cx, y: cy, a: Math.atan2(dy, dx) }); }
  return (w.yard = out);
}
/** 만든 시설을 마당에 놓는다 (만들 때와 불러올 때) */
export function place(g) { for (const k of SITES) { if (!g.base[k] || g.sites[k]) continue; const q = yard(g.world)[SITES.indexOf(k)]; if (!q) continue; g.sites[k] = { ...q, k }; g.world.solid(q.x - 0.33, q.y - 0.33, q.x + 0.33, q.y + 0.33); g.world.blocked[(q.y | 0) * W + (q.x | 0)] = 1; g.flow = null; } }

const T = (g) => g.town, hrs = (v) => `${Math.floor(v)}시간`;
export function siteLabel(g, s) {
  const t = T(g); if (s.k === 'rain') return t.rw >= 1 ? `빗물 받기 (${Math.floor(t.rw)}병 분량)` : '빗물 통이 비었다';
  return t.go ? `발전기 끄기 (연료 ${hrs(t.gf)})` : t.gf > 0 ? `발전기 켜기 (연료 ${hrs(t.gf)})` : g.count('fuel') ? '발전기에 연료 넣기' : '발전기 (연료 없음)';
}
export const siteEmpty = (g, s) => (s.k === 'rain' ? T(g).rw < 1 : !T(g).gf && !g.count('fuel'));
export function useSite(g, s) {
  const t = T(g), p = g.p; if (s.k === 'gen') return !t.go && !t.gf ? refuel(g) : toggleGen(g); if (t.rw < 1) return g.toast('통이 비었다. 비를 기다리자');
  g.startAct({ type: 'use', T: 1.2, label: '빗물 받는 중', done: () => { const n = Math.min(g.count('bottle'), Math.floor(t.rw)); if (n) { g.take('bottle', n); const k = g.give(makeItem('rawwater', n), true); if (k < n) g.give(makeItem('bottle', n - k), true); t.rw -= k; g.toast(`빗물 ${k}병을 담았다. 끓여서 마시자`); } else if (p.water < 40) { t.rw -= 1; p.water = Math.min(100, p.water + 35); FD.eat(g, { id: 'rawwater' }); } else g.toast('빈 물병이 있으면 담아 갈 수 있다'); g.emit('inv'); } }); g.sfx('drink');
}
function toggleGen(g) { const t = T(g); t.go = t.go ? 0 : 1; g.sfx(t.go ? 'genstart' : 'powerdown', g.sites.gen.x, g.sites.gen.y); g.toast(t.go ? '발전기를 켰다. 냉장고와 등이 돌아온다. 소리가 놈들을 부른다' : '발전기를 껐다'); }
function refuel(g) { const t = T(g); if (t.gf > FUEL_MAX - FUEL_CAN / 2) return g.toast('연료통이 거의 찼다'); g.startAct({ type: 'use', T: 1.8, label: '연료 넣는 중', done: () => { if (!g.take('fuel')) return; t.gf = Math.min(FUEL_MAX, t.gf + FUEL_CAN); g.toast(`연료 ${hrs(t.gf)} 분량`); g.emit('inv'); } }); g.sfx('drink'); }

// ── 커튼과 불빛 ──
/** cur: 0 없음, 1 걷힘, 2 쳐짐. 쳐 두면 안팎으로 시야가 막힌다 */
export const inside = (g, w) => g.inB === w.b;
function curtain(g, w) { if (!w.cur) { g.startAct({ type: 'use', T: 1.6, label: '커튼 다는 중', done: () => { if (w.cur || !g.take('cloth', CURTAIN_CLOTH)) return; w.cur = 2; w.ch = 1; g.known.add('curtain'); g.emit('inv'); } }); } else { w.cur = 3 - w.cur; w.ch = 1; g.known.add('curtain'); } g.sfx('cloth', w.cx, w.cy); }
const dark = (g) => g.town.off.includes(g.inB);
export const lit = (g) => !!roomLight(g) || g.p.flash;
/** 밤에 불을 켠 집: 가리지 않은 창으로 새는 빛을 보고 어슬렁거리던 놈이 다가온다 */
function glow(g) {
  if (g.inB < 0 || g.nightK() < 0.6 || g.sleep || !lit(g)) return; for (const w of g.world.wins) {
    if (w.b !== g.inB || w.cur === 2 || w.boards >= 2) continue; const s = g.world.buildingAt(w.d === 'h' ? w.cx : w.x + 0.5, w.d === 'h' ? w.y + 0.5 : w.cy) === w.b ? -1 : 1, x = w.cx + (w.d === 'v' ? s * 0.6 : 0), y = w.cy + (w.d === 'h' ? s * 0.6 : 0);
    for (const z of g.zombies) if ((z.st === 'idle' || z.st === 'wander') && !z.first && Math.hypot(z.x - x, z.y - y) < GLOW && g.r() < 0.4 && g.world.los(z.x, z.y, x, y)) { z.st = 'investigate'; z.wake = 'light'; z.tx = x; z.ty = y; z.lost = 16; if (!g.known.has('glow')) { g.known.add('glow'); g.toast('창으로 새는 불빛을 보고 놈이 다가온다. 커튼을 치거나 문 옆에서 불을 끄자', 1); } }
  }
}

// ── 두 번째 동작 ──
/** 지금 대상에 할 수 있는 다른 일들 [글자, 실행]. 화면에는 두 개까지 뜬다 */
export function alts(g, t) {
  const L = [], o = t?.o; if (!t) return L;
  if (t.type === 'win' && inside(g, o)) { if (o.cur) L.push([o.cur === 2 ? '커튼 걷기' : '커튼 치기', () => curtain(g, o)]); else if (g.count('cloth') >= CURTAIN_CLOTH) L.push([`커튼 달기 (천 ${CURTAIN_CLOTH})`, () => curtain(g, o)]); }
  if (t.type === 'win' && o.st === 1 && !o.boards) L.push(['창문 닫기', () => MV.closeWin(g, o)]);
  if (t.type === 'box' && o.f?.kind === 'stove' && FD.wired(g, o.b)) L.push(['요리하기', () => g.emit('cook')]);
  if (t.type === 'corpse' || t.type === 'box' && g.corpses.includes(o)) L.push(...corpseAlts(g, o));
  if (t.type === 'door' && g.inB >= 0 && g.inB === o.b && FD.wired(g, o.b)) L.push([dark(g) ? '불 켜기' : '불 끄기', () => { const F = g.town.off, i = F.indexOf(g.inB); if (i >= 0) F.splice(i, 1); else F.push(g.inB); g.sfx('click'); }]);
  if (t.type === 'site' && o.k === 'gen' && g.count('fuel') && g.town.gf > 0) L.push(['연료 넣기', () => refuel(g)]);
  return L.slice(0, 2);
}
export function alt(g, i) { const p = g.p; if (p.dead || g.sleep || p.act) return; alts(g, g.target())[i]?.[1](); }

/** 매 스텝 호출. h는 지난 게임 시간 */
export function update(g, dt, h) {
  const t = T(g), q = g.sites.gen; if (g.base.rain) t.rw = Math.min(RAIN_MAX, t.rw + h * g.rain * 1.6);
  if (t.go) { t.gf = Math.max(0, t.gf - h); if (!t.gf) { t.go = 0; g.note('발전기 연료가 떨어졌다', 1); g.sfx('powerdown', q?.x, q?.y); } g.genT = (g.genT ?? 0) - dt; if (q && g.genT <= 0) { g.genT = 1.5; g.sfx('gen', q.x, q.y); g.genN = ((g.genN ?? 0) + 1) % 3; if (!g.genN) g.noise(q.x, q.y, GEN_NOISE, 0.1); } }
  g.glT = (g.glT ?? 3) - dt; if (g.glT <= 0) { g.glT = 3; glow(g); }
}
