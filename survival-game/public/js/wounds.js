// 부상·감염·옷 보호. 상처 감염(눈에 보이고 고칠 수 있다)과 좀비 바이러스(숨기고, 고칠 수 없다)를 따로 다룬다.
// 바이러스 상태(p.virus)는 화면 어디에도 직접 보여 주지 않는다. 화면은 symptoms()만 읽는다.
import { clamp } from './util.js';
import { ITEMS, makeItem } from './items.js';
import * as CH from './self.js';

/** virus: 바이러스가 옮을 확률, bleed: 처음 출혈 단계, heal: 붕대를 감고 아물기까지 시간, dirty: 곪기 쉬운 정도 */
export const KIND = {
  scratch: { name: '긁힘', virus: 0.07, bleed: 1, heal: 20, dirty: 0.5 },
  tear: { name: '찢김', virus: 0.25, bleed: 1, heal: 48, dirty: 1 },
  bite: { name: '물림', virus: 1, bleed: 2, heal: 84, dirty: 1.5 },
};
export const PARTS = { head: '머리·목', body: '몸통', arm: '팔', hand: '손', leg: '다리' };
/** 맞은 방향별 상처가 날 확률과 [긁힘, 찢김, 물림] 비율. 정면은 긁힘, 등 뒤는 물림이 많다 */
export const CHANCE = { front: 0.5, side: 0.55, back: 0.65 };
export const MIX = { front: [0.7, 0.25, 0.05], side: [0.5, 0.3, 0.2], back: [0.25, 0.3, 0.45] };
const AIM = { front: [0.08, 0.2, 0.37, 0.25, 0.1], side: [0.12, 0.25, 0.38, 0.13, 0.12], back: [0.3, 0.32, 0.25, 0.03, 0.1] };
/** 붕대로 쓸 수 있는 것: 더러워지기까지 시간 */
export const BAND = { cloth: 10, bandage: 24, sterile: 36 };
export const CLEAN = 24; // 소독 효과가 남는 시간
export const SLOTS = { head: '머리', neck: '목', top: '상의', vest: '조끼', hand: '손', leg: '하의' };
export const QUEASY = [12, 18], DEATH = [48, 72]; // 바이러스: 감염 뒤 첫 증상 / 사망까지 시간
const MAX = 10;

const pick = (r, w) => { let v = r() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < w.length; i++) if ((v -= w[i]) < 0) return i; return w.length - 1; };
const round = (v) => Math.round(v * 100) / 100;
export const wound = (k, part, o) => ({ k, part, b: KIND[k].bleed, band: null, dirt: 0, clean: 0, inf: 0, heal: KIND[k].heal, age: 0, ...o });
export const isDirty = (w) => !!w.band && w.dirt >= 1;
export const needBand = (w) => !w.band || w.dirt >= 1;
export const needClean = (w) => w.clean <= 0;

// ── 옷 ──
/** 그 부위 옷이 상처를 막을 확률. 겹쳐 입으면 합쳐진다 */
export function guard(p, part, k) { let m = 1; for (const it of Object.values(p.wear)) { const d = ITEMS[it.id]; if (d.parts.includes(part)) m *= 1 - (k === 'bite' ? d.bite : d.scratch); } return Math.min(0.9, 1 - m); }
export const wearWeight = (p) => Object.values(p.wear).reduce((s, it) => s + ITEMS[it.id].w * 0.3, 0);
export function wear(g, it) {
  const p = g.p, d = ITEMS[it.id], old = p.wear[d.slot], i = p.inv.indexOf(it); if (i < 0) return; p.inv.splice(i, 1); if (old) p.inv.push(old); p.wear[d.slot] = it; p.hot = p.hot.map((v) => (v === it.id ? null : v)); g.sfx('cloth'); g.toast(`${d.name} 착용`); g.emit('inv');
}
export function takeOff(g, slot) { const p = g.p, it = p.wear[slot]; if (!it) return; if (p.inv.length >= g.slots()) return g.toast('가방이 가득 찼다', 1); delete p.wear[slot]; p.inv.push(it); g.sfx('cloth'); g.emit('inv'); }
/** 막았든 뚫렸든 그 자리의 옷이 상한다. 다 해지면 천 조각이 된다 */
function fray(g, part, n) { const p = g.p; for (const [s, it] of Object.entries(p.wear)) { const d = ITEMS[it.id]; if (!d.parts.includes(part)) continue; it.dur -= n; if (it.dur <= 0) { delete p.wear[s]; g.give(makeItem('cloth', 1), true); g.toast(`${d.name} — 해져서 못 쓰게 됐다`, 1); } } }

// ── 맞았을 때 ──
export const sideOf = (off) => (off > 1.75 ? 'back' : off > 1.05 ? 'side' : 'front');
/** 상처 굴림. 'miss'(타박만) | 'block'(옷이 막음) | 상처 */
export function hit(g, z, side) {
  const p = g.p, r = g.r; if (p.grab === z && side === 'front') side = 'side'; if (r() >= CHANCE[side]) return 'miss';
  const k = z.weak ? 'scratch' : Object.keys(KIND)[pick(r, MIX[side])], part = Object.keys(PARTS)[pick(r, AIM[side])];
  if (r() < guard(p, part, k)) { fray(g, part, k === 'bite' ? 14 : 8); g.toast(`옷이 막아 줬다 (${PARTS[part]})`); return 'block'; }
  fray(g, part, k === 'bite' ? 20 : 12); return injure(g, k, part, !z.weak);
}
export function injure(g, k, part, dirty = true) {
  const p = g.p, w = wound(k, part); p.wounds.push(w); if (p.wounds.length > MAX) { const o = p.wounds.shift(); w.b = Math.max(w.b, o.b); w.inf = o.inf; }
  if (dirty && !p.virus && g.r() < KIND[k].virus) p.virus = { t: g.t, q: g.r.range(...QUEASY), d: g.r.range(...DEATH), s: 0 };
  sum(p); g.toast(`${PARTS[part]} ${KIND[k].name} — 피가 난다`, 1); g.emit('inv'); return w;
}
/** 화면·저장·옛 코드가 읽는 합계: 출혈 단계(0~3)와 가장 심한 상처 감염(0~100) */
export function sum(p) { let b = 0, f = 0; for (const w of p.wounds) { b += w.b; f = Math.max(f, w.inf); } p.bleed = Math.min(3, b); p.infect = f; }

// ── 시간 경과 ──
export function tick(g, h) {
  const p = g.p, care = 1 + 0.1 * (g.perk?.heal ?? 0) + 0.04 * CH.lv(g, 'aid');
  for (const w of p.wounds) {
    w.age += h; w.clean = Math.max(0, w.clean - h); if (w.b && w.k === 'scratch' && w.age > 1) w.b = 0; // 긁힌 상처는 한 시간이면 저절로 멎는다
    if (w.band) { const d = w.dirt; w.dirt += h / BAND[w.band]; if (d < 1 && w.dirt >= 1) g.toast(`${PARTS[w.part]} 붕대가 더러워졌다 — 갈아야 한다`, 1); }
    const bad = needBand(w);
    if (w.inf > 0) w.inf = clamp(w.inf + (bad ? 2.4 : w.clean > 0 ? -3 * care : 1) * h, 0, 100);
    else if (w.clean <= 0 && g.r() < (isDirty(w) ? 0.09 : w.band ? 0.012 : 0.05) * KIND[w.k].dirty * h) { w.inf = 5; g.toast(`${PARTS[w.part]} 상처가 곪기 시작했다 — 소독하자`, 1); }
    if (!w.inf && !w.b) w.heal -= h * (bad ? 0.5 : 1) * care;
  }
  const done = p.wounds.filter((w) => w.heal <= 0); if (done.length) { p.wounds = p.wounds.filter((w) => w.heal > 0); g.toast(`${PARTS[done[0].part]} 상처가 아물었다`); g.emit('inv'); }
  sum(p); p.sick = Math.max(0, p.sick - h);
  // 시체가 쌓인 곳에 오래 있으면 바이러스가 아니어도 속이 메스껍다
  let n = 0; for (const c of g.corpses) if (Math.abs(c.x - p.x) < 4 && Math.abs(c.y - p.y) < 4) n++; p.stink = Math.max(0, p.stink + (n > 2 ? h : -h)); if (p.stink > 1) { p.stink = 0; if (!p.sick) g.toast('썩는 냄새에 속이 메스껍다', 1); p.sick = 4; }
  const s = stage(g), v = p.virus; if (v && s > v.s) { v.s = s; g.toast(['', '속이 메스껍다', '몸이 으슬으슬 떨리고 열이 난다', '온몸이 불덩이다. 서 있기도 힘들다'][s], 1); }
}
const fever = (v) => v.q + (v.d - v.q) * 0.35;
/** 0 증상 없음, 1 메스꺼움, 2 발열, 3 고열, 4 사망 */
export function stage(g) { const v = g.p.virus; if (!v) return 0; const e = g.t - v.t; return e < v.q ? 0 : e < fever(v) ? 1 : e < v.q + (v.d - v.q) * 0.7 ? 2 : e < v.d ? 3 : 4; }
/** 열이 나면 체력 상한이 서서히 0까지 내려간다. 회복약으로는 늦출 수 없다 */
export function hpCap(g) { const v = g.p.virus; if (!v) return 100; const e = g.t - v.t, f = fever(v); return e <= f ? 100 : clamp(100 * (1 - (e - f) / (v.d - f)), 0, 100); }
/** 화면에 보여 줄 증상. 바이러스가 아닌 원인(시체 냄새, 상한 음식, 심한 상처 감염)도 같은 이름으로 나온다 */
export function symptoms(g) { const p = g.p, s = Math.min(3, stage(g)); return { queasy: s > 1 ? 2 : p.sick > 8 ? 2 : s || p.sick > 0 ? 1 : 0, fever: Math.max(s - 1, p.infect >= 75 ? 2 : p.infect >= 40 ? 1 : 0, 0) }; }

// ── 치료 ──
const worst = (L) => L.sort((a, b) => b.b - a.b || b.inf - a.inf || b.dirt - a.dirt || KIND[b.k].bleed - KIND[a.k].bleed)[0];
/** 이 약을 쓸 상처. 급한 것부터 고른다 */
export const target = (p, id) => worst(p.wounds.filter(BAND[id] ? needBand : needClean));
export function useful(g, id) { const p = g.p, d = ITEMS[id]; if (BAND[id] || id === 'antiseptic') return !!target(p, id); if (id === 'antibiotic') { const s = symptoms(g); return p.infect > 0 || s.queasy > 0 || s.fever > 0; } return p.hp < 100 || (d.all && p.wounds.length > 0) || (!!d.numb && ((p.wounds.length > 0 && p.numb < 1) || p.panic > 30)); }
/** 약의 효과. 항생제는 상처 감염만 고치고 바이러스에는 듣지 않는다 */
export function apply(g, id, w) {
  const p = g.p, wrap = (v, b) => { v.b = 0; v.band = b; v.dirt = 0; if (b === 'sterile') v.clean = Math.max(v.clean, CLEAN); }, wash = (v) => { v.clean = CLEAN; v.inf = Math.max(0, v.inf - 25); };
  if (BAND[id]) wrap(w, id); else if (id === 'antiseptic') wash(w); else if (id === 'antibiotic') for (const v of p.wounds) v.inf = 0; else if (ITEMS[id].all) for (const v of p.wounds) { wash(v); wrap(v, 'sterile'); }
  sum(p);
}
/** 몸 화면의 붕대 버튼이 쓸 것: 좋은 것부터 */
export const bestBand = (g) => ['sterile', 'bandage', 'cloth'].find((k) => g.count(k)) ?? null;

// ── 저장 ──
export function dump(p) { return { wounds: p.wounds.map((w) => { const o = { ...w }; for (const k of ['dirt', 'clean', 'inf', 'heal', 'age']) o[k] = round(o[k]); return o; }), wear: p.wear, virus: p.virus && { t: round(p.virus.t), q: round(p.virus.q), d: round(p.virus.d), s: p.virus.s }, sick: round(p.sick) }; }
/** 상처 목록이 없던 옛 저장은 출혈·감염 값을 상처로 바꿔 이어 간다. 바이러스는 없던 것으로 본다 */
export function restore(p, s) {
  p.wear = s.wear ?? {}; p.virus = s.virus ?? null; p.sick = s.sick ?? 0; p.stink = 0; if (s.wounds) p.wounds = s.wounds; else { p.wounds = []; const n = Math.max(s.bleed ?? 0, s.infect > 0 ? 1 : 0), at = ['arm', 'leg', 'body']; for (let i = 0; i < n; i++) p.wounds.push(wound('tear', at[i], { b: i < (s.bleed ?? 0) ? 1 : 0, inf: i ? 0 : s.infect ?? 0 })); }
  sum(p);
}
