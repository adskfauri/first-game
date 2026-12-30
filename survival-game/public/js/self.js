// 사람: 시작할 때 고르는 특성, 해 본 만큼 느는 실력, 근육통, 수면 품질.
import { clamp } from './util.js';
import * as MD from './moods.js';

/** 특성. pt: 음수면 점수를 쓰고 양수면 점수를 번다. fx는 곱하는 값(cap만 더하는 kg), up은 시작 실력, no는 함께 고를 수 없는 묶음 */
export const TRAITS = {
  strong: { n: '타고난 힘', d: '근접 피해 +12%, 한도 +2kg', pt: -6, fx: { dmg: 1.12, cap: 2 }, up: { str: 2 }, no: 'body' },
  runner: { n: '달리기 선수', d: '기력 소모 -15%', pt: -5, fx: { use: 0.85 }, up: { fit: 2 }, no: 'lung' },
  brawler: { n: '싸움꾼', d: '근접 실력 3에서 시작', pt: -4, fx: {}, up: { melee: 3 } },
  soft: { n: '가벼운 발', d: '발소리 -20%', pt: -4, fx: { noise: 0.8 }, up: { sneak: 1 }, no: 'foot' },
  handy: { n: '손재주꾼', d: '손 쓰는 시간 -12%', pt: -4, fx: { act: 0.88 }, up: { craft: 2 }, no: 'hand' },
  brave: { n: '담력', d: '공포 -40%', pt: -3, fx: { panic: 0.6 }, no: 'nerve' },
  gut: { n: '무쇠 위장', d: '배탈 확률 절반', pt: -2, fx: { gut: 0.5 }, no: 'gut' },
  owl: { n: '잠이 적음', d: '피로가 25% 천천히 쌓인다', pt: -3, fx: { tired: 0.75 }, no: 'sleep' },
  nurse: { n: '간호 경험', d: '치료 실력 3에서 시작', pt: -3, fx: {}, up: { aid: 3 } },
  frail: { n: '약골', d: '근접 피해 -15%, 한도 -2kg', pt: 6, fx: { dmg: 0.85, cap: -2 }, no: 'body' },
  asthma: { n: '천식', d: '기력 소모 +25%', pt: 5, fx: { use: 1.25 }, no: 'lung' },
  stomp: { n: '쿵쿵 걸음', d: '발소리 +25%', pt: 3, fx: { noise: 1.25 }, no: 'foot' },
  thumbs: { n: '서툰 손', d: '손 쓰는 시간 +15%', pt: 3, fx: { act: 1.15 }, no: 'hand' },
  coward: { n: '겁쟁이', d: '공포 +50%', pt: 3, fx: { panic: 1.5 }, no: 'nerve' },
  weakgut: { n: '약한 위장', d: '배탈 확률 1.6배', pt: 2, fx: { gut: 1.6 }, no: 'gut' },
  sleepy: { n: '잠꾸러기', d: '피로가 30% 빨리 쌓인다', pt: 3, fx: { tired: 1.3 }, no: 'sleep' },
  hungry: { n: '대식가', d: '허기 +30%', pt: 3, fx: { food: 1.3 } },
  thirsty: { n: '물 먹는 하마', d: '갈증 +30%', pt: 3, fx: { water: 1.3 } },
  light: { n: '잠귀가 밝음', d: '잠이 20% 덜 풀린다', pt: 3, fx: { sleep: 0.8 } },
};
export const points = (L) => L.reduce((s, k) => s + TRAITS[k].pt, 0);
/** 모르는 것, 겹치는 것, 점수를 넘는 것을 걸러낸다 */
export function legal(L) { const out = []; for (const k of Array.isArray(L) ? L : []) if (TRAITS[k] && !out.includes(k) && !(TRAITS[k].no && out.some((o) => TRAITS[o].no === TRAITS[k].no))) out.push(k); return points(out) < 0 ? [] : out; }
/** 누를 때마다 넣고 뺀다. 같은 묶음의 다른 특성은 자리를 비켜 준다 */
export const toggle = (L, k) => (L.includes(k) ? L.filter((o) => o !== k) : [...L.filter((o) => !TRAITS[k].no || TRAITS[o].no !== TRAITS[k].no), k]);
export function mul(g, f) { let v = 1; for (const k of g.traits) v *= TRAITS[k].fx[f] ?? 1; return v; }

// ── 실력 ──
export const SKILL = {
  melee: ['근접', '근접 피해 +3%', '놈들을 때린다'], gun: ['사격', '탄 퍼짐 -5%', '총으로 맞힌다'], str: ['근력', '한도 +0.4kg, 밀쳐 넘어뜨릴 확률 +1.5%', '무거운 짐을 지고 걷고, 밀친다'], fit: ['체력', '기력 소모 -2.5%, 근육통 -5%', '달린다'],
  sneak: ['은신', '발소리 -3%', '놈들 가까이서 숨죽여 걷는다'], loot: ['수색', '뒤지는 시간 -4%', '가구와 시체를 뒤진다'], craft: ['제작', '제작·판자 시간 -4%', '만들고 판자를 박는다'], cook: ['요리', '만든 요리의 허기 회복 +4%', '불에 요리한다'], aid: ['치료', '치료 시간 -4%, 상처 회복 +4%', '상처를 돌본다'],
};
export const MAX_LV = 10, STEP = 40;
/** n레벨에 필요한 누적 경험치 */
export const need = (n) => STEP * n * (n + 1) / 2;
export function lv(g, k) { const x = g.xp[k] ?? 0; let n = 0; while (n < MAX_LV && x >= need(n + 1)) n++; return n; }
export const part = (g, k) => { const n = lv(g, k); return n >= MAX_LV ? 1 : clamp((g.xp[k] - need(n)) / (need(n + 1) - need(n)) || 0, 0, 1); };
export function gain(g, k, v) { const a = lv(g, k); g.xp[k] = Math.min(need(MAX_LV), (g.xp[k] ?? 0) + v); const b = lv(g, k); if (b > a) { g.sfx('craft'); g.toast(`${SKILL[k][0]} 실력이 ${b}이(가) 됐다`); g.emit('goal'); } }

// ── 실력과 특성이 닿는 곳 ──
export const cap = (g) => g.traits.reduce((s, k) => s + (TRAITS[k].fx.cap ?? 0), 0) + 0.4 * lv(g, 'str');
export const bodyUse = (g) => mul(g, 'use') * (1 - 0.025 * lv(g, 'fit'));
export const blow = (g) => mul(g, 'dmg') * (1 + 0.03 * lv(g, 'melee'));
export const steps = (g) => mul(g, 'noise') * (1 - 0.03 * lv(g, 'sneak'));
export const hands = (g, a) => mul(g, 'act') * (1 - 0.04 * lv(g, a.skill ?? { search: 'loot', craft: 'craft', board: 'craft' }[a.type] ?? '-'));
/** 걷고 뛰는 동안 몸에 쌓이는 것 */
export function train(g, dt, run) {
  const p = g.p, load = g.weight() / g.cap(); if (p.speed < 0.5) return; if (run && p.speed > 2.5) { gain(g, 'fit', dt * 0.5); ache(g, dt * 0.28); } if (load > 0.75) { gain(g, 'str', dt * 0.25); if (load > 1) ache(g, dt * 0.22 * load); }
  if (p.sneak && (p.sly = (p.sly ?? 0) - dt) <= 0) { p.sly = 0.5; if (g.zombies.some((z) => (z.st === 'idle' || z.st === 'wander') && Math.hypot(z.x - p.x, z.y - p.y) < 10)) gain(g, 'sneak', 0.6); }
}

// ── 근육통 ──
/** 무리하면 바로가 아니라 몇 시간 뒤부터 쑤신다 */
export function ache(g, v) { if (!g.god) g.p.strain = clamp(g.p.strain + v * (1 - 0.05 * lv(g, 'fit')), 0, 100); }
export function sore(g, h) { const p = g.p, k = p.strain * (1 - Math.exp(-0.22 * h)); p.strain -= k; p.sore = clamp(p.sore + k - (g.sleep ? 4 * (g.sleep.q ?? 1) : 1.6) * h, 0, 100); }

// ── 수면 품질 ──
/** 지금 잠자리가 얼마나 편한가(1이 온전). why는 가장 크게 방해하는 것 */
export function rest(g) {
  const p = g.p, l = (k) => MD.level(g, k), L = [[[1, 1, 1, 0.8, 0.6][l('stress')], '마음이 뒤숭숭하다'], [[1, 1, 0.85, 0.7, 0.55][l('cold')], '춥다'], [[1, 1, 0.92, 0.85, 0.8][l('wet')], '옷이 젖었다'], [[1, 1, 0.9, 0.78, 0.65][l('pain')], '상처가 아프다'], [[1, 1, 0.95, 0.88, 0.8][l('sore')], '온몸이 쑤신다'], [[1, 1, 1, 0.88, 0.8][Math.max(l('food'), l('water'))], '배고프고 목마르다'], [[1, 1, 0.9, 0.8, 0.7][l('panic')], '무섭다'], [g.town.go && g.sites.gen && Math.hypot(g.sites.gen.x - p.x, g.sites.gen.y - p.y) < 9 ? 0.88 : 1, '발전기가 시끄럽다'], [mul(g, 'sleep'), '작은 소리에도 깬다']];
  let q = 1, low = 1, why = null; for (const [v, m] of L) { q *= v; if (v < low) { low = v; why = m; } } return { q: Math.max(0.4, q), why };
}
/** 자는 동안 매 스텝. 피로가 풀리는 빠르기를 돌려준다 */
export function doze(g, h) { const s = g.sleep, r = rest(g); s.q = r.q; s.sum = (s.sum ?? 0) + r.q * h; s.h = (s.h ?? 0) + h; if (r.why) (s.bad ??= {})[r.why] = (s.bad[r.why] ?? 0) + h * (1 - r.q); return s.rate * r.q; }
/** 깨어나서: 세 시간 넘게 잤으면 잠의 질이 하루를 가른다 */
export function woke(g, s) {
  if (!s.h || s.h < 3) return ''; const p = g.p, q = s.sum / s.h, why = Object.entries(s.bad ?? {}).sort((a, b) => b[1] - a[1])[0]?.[0];
  if (q >= 0.9 && s.f.kind === 'bed') { g.fresh = g.t + 8; p.stress = Math.max(0, p.stress - 8); p.sad = Math.max(0, p.sad - 6); return ' · 푹 자서 몸이 가볍다'; }
  if (q < 0.72) { p.stress = Math.min(100, p.stress + 6); return ` · 잠을 설쳤다 (${why})`; } return s.f.kind === 'bed' ? ' · 그럭저럭 잤다' : ' · 소파라 몸이 배긴다';
}

// ── 저장 ──
export function initial(L) { const t = legal(L), xp = {}; for (const k of t) for (const [s, n] of Object.entries(TRAITS[k].up ?? {})) xp[s] = Math.max(xp[s] ?? 0, need(n)); return { traits: t, xp, fresh: 0 }; }
export const dump = (g) => ({ tr: g.traits, xp: Object.fromEntries(Object.entries(g.xp).map(([k, v]) => [k, Math.round(v * 10) / 10])), fr: Math.round(g.fresh * 100) / 100 });
/** 특성과 실력이 없던 옛 저장은 평범한 사람으로 이어 간다 */
export function restore(g, s) { const c = s.ch; g.traits = legal(c?.tr); g.xp = {}; for (const k in SKILL) if (c?.xp?.[k] > 0) g.xp[k] = Math.min(need(MAX_LV), +c.xp[k]); g.fresh = +c?.fr || 0; }

/** 특성을 고르는 화면 */
export function traitCards(L) { const card = ([k, t]) => `<button type="button" data-trait="${k}" aria-pressed="${L.includes(k)}" class="${t.pt < 0 ? 'good' : 'bad'}"><b>${t.n}</b><em>${t.pt > 0 ? '+' : ''}${t.pt}</em><small>${t.d}${t.up && Object.keys(t.fx).length ? `, ${Object.entries(t.up).map(([s, n]) => `${SKILL[s][0]} ${n}`).join(' ')}` : ''}</small></button>`, A = Object.entries(TRAITS); return [A.filter((a) => a[1].pt < 0).map(card).join(''), A.filter((a) => a[1].pt > 0).map(card).join('')]; }
/** 목표 탭에 넣는 실력표 */
export function sheet(g) { return `<li class="sec">실력 <small>해 본 만큼 는다</small></li>` + Object.entries(SKILL).map(([k, [n, d, how]]) => `<li class="skill"><span class="tx"><b>${n} ${lv(g, k)}</b><small>레벨마다 ${d}. ${how}</small><i style="--k:${part(g, k).toFixed(2)}"></i></span></li>`).join('') + (g.traits.length ? '<li class="sec">특성</li>' + g.traits.map((k) => `<li><span class="tx"><b>${TRAITS[k].n}</b><small>${TRAITS[k].d}</small></span></li>`).join('') : ''); }
