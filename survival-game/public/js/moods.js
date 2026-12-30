// 무들: 몸과 마음의 상태 14가지를 0~4단계로 나누고, 단계마다 벌칙을 준다.
// 벌칙과 화면 설명은 같은 표(fx)에서 나온다. 수치를 고치면 설명도 따라 바뀐다.
import { clamp, smooth } from './util.js';
import { ITEMS } from './items.js';
import * as WD from './wounds.js';
import * as CH from './self.js';

/** 벌칙 종류: [이름, 곱하는 값인가]. miss는 더하는 값(빗맞을 확률, 총은 흔들림) */
const FX = { sp: '이동', rest: '기력 회복', use: '기력 소모', dmg: '근접 피해', swing: '휘두르는 시간', act: '손 쓰는 시간', heal: '체력 회복', miss: '빗맞음', view: '시야' };
/** at: 단계가 시작되는 값, n: 단계 이름, fx: 단계별 배율, sub: 표로 못 쓰는 영향, fix: 푸는 법 */
export const MOOD = {
  bleed: { ic: 'blood', n: ['출혈', '심한 출혈', '대량 출혈', '치명적 출혈'], at: [1, 2, 3, 4], fx: { rest: [1, 0.9, 0.8, 0.65] }, sub: ['체력이 계속 준다', 0, 0, 0], fix: '붕대나 천 조각을 감는다' },
  food: { ic: 'food', n: ['출출함', '배고픔', '심한 배고픔', '굶주림'], at: [45, 62, 82, 95], fx: { rest: [1, 0.85, 0.65, 0.45], dmg: [1, 1, 0.85, 0.7], heal: [1, 0.5, 0, 0] }, sub: [0, 0, 0, '바닥나면 체력이 준다'], fix: '음식을 먹는다' },
  water: { ic: 'drop', n: ['목마름', '갈증', '심한 갈증', '탈수'], at: [45, 62, 82, 95], fx: { rest: [1, 0.85, 0.65, 0.45], act: [1, 1.05, 1.15, 1.3], heal: [1, 0.5, 0, 0] }, sub: [0, 0, 0, '바닥나면 체력이 빨리 준다'], fix: '물을 마신다' },
  tired: { ic: 'zzz', n: ['졸림', '피곤함', '몹시 피곤함', '탈진'], at: [50, 65, 80, 92], fx: { rest: [0.9, 0.75, 0.58, 0.42], dmg: [1, 0.95, 0.85, 0.7], miss: [0, 0.03, 0.08, 0.15] }, sub: [0, '시야가 좁아진다', '시야가 좁아진다', '시야가 아주 좁아진다'], fix: '침대나 소파에서 잔다. 에너지 음료로 잠깐 버틴다' },
  lung: { ic: 'lung', n: ['숨참', '헐떡임', '지침', '기진맥진'], at: [45, 70, 85, 95], fx: { dmg: [1, 0.85, 0.7, 0.5], swing: [1, 1.1, 1.25, 1.45], miss: [0, 0.1, 0.25, 0.35] }, sub: [0, 0, 0, '달릴 수 없다'], fix: '멈춰 서서 숨을 고른다' },
  heavy: { ic: 'bag', n: ['무거움', '버거움', '과적', '짓눌림'], at: [1.001, 1.25, 1.45, 1.6], fx: { sp: [0.92, 0.8, 0.65, 0.48], rest: [0.95, 0.8, 0.6, 0.4], use: [1.15, 1.35, 1.6, 2] }, sub: [0, 0, '달릴 수 없다', '달릴 수 없고, 움직이면 체력이 준다'], fix: '짐을 버리거나 집 상자에 넣는다. 배낭을 메면 덜 무겁다' },
  pain: { ic: 'pain', n: ['가벼운 통증', '통증', '심한 통증', '극심한 통증'], at: [10, 28, 52, 78], fx: { sp: [1, 0.95, 0.88, 0.8], dmg: [1, 0.9, 0.75, 0.6], act: [1, 1.05, 1.15, 1.3] }, fix: '상처를 치료하고 진통제를 먹는다' },
  sore: { ic: 'sore', n: ['뻐근함', '근육통', '심한 근육통', '꼼짝하기 힘듦'], at: [18, 38, 60, 82], fx: { swing: [1, 1.07, 1.16, 1.3], dmg: [1, 0.97, 0.9, 0.8], sp: [1, 1, 0.95, 0.88] }, sub: ['무리한 다음 날 온다', 0, 0, 0], fix: '덜 뛰고 덜 휘두르며 푹 잔다. 진통제가 잠깐 가려 준다' },
  panic: { ic: 'panic', n: ['불안', '긴장', '공포', '극심한 공포'], at: [15, 38, 62, 85], fx: { miss: [0, 0.05, 0.12, 0.2], view: [1, 1, 0.94, 0.86] }, sub: [0, 0, '스트레스가 쌓인다', '스트레스가 빨리 쌓인다'], fix: '놈들에게서 멀어진다. 진통제가 조금 가라앉힌다' },
  stress: { ic: 'stress', n: ['초조함', '스트레스', '심한 스트레스', '한계에 달함'], at: [25, 48, 70, 88], fx: { act: [1, 1.08, 1.18, 1.3], miss: [0, 0.03, 0.07, 0.12] }, sub: [0, 0, '잠이 덜 풀린다', '잠이 잘 안 온다'], fix: '안전한 집에서 쉬고, 자고, 만화책을 본다' },
  bored: { ic: 'bored', n: ['심심함', '지루함', '무료함', '무기력'], at: [30, 50, 70, 88], fx: { act: [1, 1, 1.05, 1.1] }, sub: [0, '우울해진다', '우울해진다', '빨리 우울해진다'], fix: '밖에 나가 움직이고, 만들고, 만화책을 본다' },
  sad: { ic: 'sad', n: ['가라앉음', '우울함', '깊은 우울', '절망'], at: [25, 48, 70, 88], fx: { act: [1, 1.12, 1.25, 1.45], rest: [1, 1, 0.9, 0.8] }, fix: '초코바·과자처럼 단것을 먹고, 목표를 이루고, 푹 잔다' },
  wet: { ic: 'wet', n: ['축축함', '젖음', '흠뻑 젖음', '물에 빠진 꼴'], at: [15, 40, 65, 88], fx: { rest: [1, 0.96, 0.92, 0.86] }, sub: ['추위를 더 탄다', '추위를 더 탄다', '추위를 훨씬 더 탄다', '추위를 훨씬 더 탄다'], fix: '지붕 아래로 들어가 수건으로 닦는다. 불가가 가장 빠르다' },
  cold: { ic: 'cold', n: ['쌀쌀함', '추위', '심한 추위', '저체온증'], at: [32, 52, 72, 90], fx: { sp: [1, 0.96, 0.9, 0.8], rest: [1, 0.9, 0.75, 0.55], act: [1, 1.08, 1.2, 1.4] }, sub: [0, 0, 0, '체력이 준다'], fix: '실내로 들어가고, 옷을 입고, 몸을 말린다' },
};
const KEYS = Object.keys(MOOD), LOW = { sp: 0.45, rest: 0.2, use: 1, dmg: 0.3, swing: 1, act: 1, heal: 0, view: 0.7 };
export const fresh = () => ({ panic: 0, stress: 0, bored: 0, sad: 0, wet: 0, cold: 0, numb: 0, strain: 0, sore: 0 });

/** 상처에서 오는 통증 0~100. 진통제가 듣는 동안은 덜 아프다 */
export function pain(p) { let s = 0; for (const w of p.wounds) s += { scratch: 7, tear: 16, bite: 30 }[w.k] * (needsCare(w) ? 1 : 0.6) + w.inf * 0.4; return clamp(s - (p.numb > 0 ? 40 : 0), 0, 100); }
const needsCare = (w) => WD.needBand(w);
/** 상태별 지금 값. at과 견줄 수 있는 크기로 맞춘다 */
export function value(g, k) {
  const p = g.p; switch (k) {
    case 'bleed': return p.wounds.reduce((s, w) => s + w.b, 0); case 'food': return 100 - p.food; case 'water': return 100 - p.water; case 'tired': return p.fatigue; case 'lung': return 100 - p.stam;
    case 'heavy': return g.weight() / g.cap(); case 'pain': return pain(p); case 'sore': return p.sore - (p.numb > 0 ? 25 : 0); default: return p[k];
  }
}
export function level(g, k) { const v = value(g, k), at = MOOD[k].at; let n = 0; while (n < 4 && v >= at[n]) n++; return n; }
/** 지금 벌칙을 모두 합친 값. 겹쳐도 바닥이 있어 아예 못 움직이는 일은 없다 */
export function mods(g) {
  const m = { sp: 1, rest: 1, use: 1, dmg: 1, swing: 1, act: 1, heal: 1, miss: 0, view: 1 };
  for (const k of KEYS) { const n = level(g, k); if (n) for (const f in MOOD[k].fx) { const v = MOOD[k].fx[f][n - 1]; if (f === 'miss') m.miss += v; else m[f] *= v; } }
  for (const f in LOW) m[f] = Math.max(LOW[f], m[f]); m.miss = Math.min(0.5, m.miss); m.use *= CH.bodyUse(g); m.dmg *= CH.blow(g); if (g.t < g.fresh) m.rest *= 1.12; return m;
}
const pct = (f, v) => (f === 'miss' ? v && `${FX[f]} +${Math.round(v * 100)}%` : v !== 1 && `${FX[f]} ${v > 1 ? '+' : '-'}${Math.round(Math.abs(v - 1) * 100)}%`);
/** 단계의 벌칙을 사람이 읽을 글로 */
export function effect(k, n) { const d = MOOD[k]; return [...Object.entries(d.fx).map(([f, a]) => pct(f, a[n - 1])), d.sub?.[n - 1]].filter(Boolean).join(' · ') || '아직은 괜찮다'; }
/** 지금 느끼는 것들. 심한 것부터 */
export const list = (g) => KEYS.map((k) => ({ k, n: level(g, k) })).filter((m) => m.n).sort((a, b) => b.n - a.n).map((m) => ({ ...m, ic: MOOD[m.k].ic, name: MOOD[m.k].n[m.n - 1] }));

// ── 시간 경과 ──
const warm = (p) => Object.values(p.wear).reduce((s, it) => s + (ITEMS[it.id].warm ?? 0), 0);
/** 지금 자리에서 몸이 향하는 추위 0~100 */
export function chill(g) {
  const p = g.p, inn = g.inB >= 0, n = g.nightK(), v = p.virus || p.infect > 40 ? 6 : 0;
  return clamp((inn ? 4 + 18 * n : 12 + 38 * n + 14 * g.rain) + p.wet * 0.5 + v - Math.min(45, warm(p) * 100) * (1 - p.wet * 0.005) - (p.speed > 3 ? 12 : 0) - (g.sleep ? 8 : 0) - fire(g) * 90, 0, 100);
}
/** 불가에 얼마나 가까운가 0~1 */
export function fire(g) { let k = 0; for (const f of g.world.fires) k = Math.max(k, 1 - smooth(1.5, 4.5, Math.hypot(f.x - g.p.x, f.y - g.p.y))); return k; }
const to = (v, goal, step) => v + clamp(goal - v, -step, step);
/** 매 스텝. h는 지난 게임 시간, dt는 실제 초 */
export function tick(g, dt, h) {
  const p = g.p, inn = g.inB >= 0, was = p.panic; p.numb = Math.max(0, p.numb - h);
  // 공포: 눈에 보이는 놈들과 붙잡힘. 많이 겪을수록 무뎌진다. 초 단위로 오르고 천천히 내린다
  if ((p.fearT = (p.fearT ?? 0) - dt) <= 0) { p.fearT = 0.25; let s = 0; if (!g.sleep) for (const z of g.zombies) { const d = Math.hypot(z.x - p.x, z.y - p.y); if (d < 9 && !(z.down > 0) && g.world.los(p.x, p.y, z.x, z.y)) s += (z.st === 'chase' || z.st === 'bash' ? 17 : 7) * (d < 3 ? 1.4 : 1) * (z.k === 'brute' ? 2 : 1); } p.fear = clamp(s * (1 - Math.min(0.5, g.stats.kills * 0.006)) + (p.grab ? 45 : 0) + (p.hurtT > 0 ? 20 : 0), 0, 100) * CH.mul(g, 'panic'); p.fear = Math.min(100, p.fear); }
  p.panic = to(p.panic, p.fear ?? 0, (p.fear > p.panic ? 28 : 5) * dt);
  // 스트레스: 공포가 오래가거나 굶고 아플 때 쌓이고, 안전한 집과 잠에서 풀린다
  const lv = (k) => level(g, k), bad = Math.max(0, lv('panic') - 2) * 14 + (g.sleep ? 0 : Math.max(0, lv('pain') - 1) * 1.5 + Math.max(0, lv('food') - 2) * 1.5 + Math.max(0, lv('water') - 2) * 1.5) + (g.night && !inn ? 2 : 0);
  p.stress = clamp(p.stress + (bad - (g.sleep ? 7 : inn && p.panic < 15 ? 4 : 1.5)) * h, 0, 100);
  // 지루함: 실내에서 가만히 있으면 쌓이고, 밖에 나가 움직이거나 손을 쓰면 풀린다
  p.bored = clamp(p.bored + (g.sleep ? -2 : p.panic > 15 ? -30 : p.act ? -10 : !inn ? -12 : p.speed > 0.5 ? 3 : 8) * h, 0, 100);
  // 우울: 지루함과 고생이 길어지면 깊어진다
  const gloom = Math.max(0, lv('bored') - 1) * 1.6 + Math.max(0, lv('food') - 2) + Math.max(0, lv('pain') - 1) + Math.max(0, lv('stress') - 2) * 1.2 + (g.rain > 0.4 && !g.sleep ? 0.4 : 0); p.sad = clamp(p.sad + (gloom - (g.sleep ? 2.5 : 0.7)) * h, 0, 100);
  // 젖음과 추위
  CH.sore(g, h);
  const f = fire(g), wool = 1 - Math.min(0.6, Object.values(p.wear).reduce((s, it) => s + (ITEMS[it.id].dry ?? 0), 0)); p.wet = clamp(p.wet + ((inn ? -14 : g.rain > 0.08 ? g.rain * 55 * wool : -9) - f * 80) * h, 0, 100);
  const c = chill(g); p.cold = to(p.cold, c, (c > p.cold ? 30 + p.wet * 0.3 : 42 + f * 150) * h);
  if (was < 62 && p.panic >= 62) g.emit('panic');
}
/** 추위로 잃는 체력(게임 시간당) */
export const freeze = (g) => (level(g, 'cold') === 4 ? 6 : 0);
/** 먹고 쓰는 것이 마음에 주는 영향 */
export function cheer(p, d) { for (const k of ['stress', 'bored', 'sad', 'panic', 'wet']) if (d[k]) p[k] = clamp(p[k] + d[k], 0, 100); if (d.numb) p.numb = Math.max(p.numb, d.numb); }

// ── 저장 ──
export function dump(p) { const o = {}; for (const k of Object.keys(fresh())) o[k] = Math.round(p[k] * 100) / 100; return { mood: o }; }
/** 무들이 없던 옛 저장은 모두 0에서 시작한다 */
export function restore(p, s) { delete p.mood; Object.assign(p, fresh(), s.mood); }
