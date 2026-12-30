// 장기 플레이: 이어지는 목표, 날짜별 사건, 느린 재보급, 거점 시설, 노하우.
// 저장 호환 때문에 지도·가구의 순서는 건드리지 않고, 새 상태는 모두 "없으면 기본값"으로 읽는다.
import { rng, clamp } from './util.js';
import { W } from './world.js';
import { ITEMS, rollLoot, makeItem } from './items.js';

export const PERKS = {
  pack: ['짐꾼', '무게 한도 +2kg'], arm: ['완력', '근접 피해 +7%'], lung: ['지구력', '기력 소모 -7%'], hand: ['손재주', '수색·제작·판자 시간 -8%'], foot: ['발소리', '이동 소음 반경 -7%'], heal: ['회복력', '치료·자연 회복 +10%'],
};
export const PERK_MAX = 5;
export const BASE = {
  rain: { name: '빗물받이', desc: '비가 오면 우리 집 냉장고에 생수가 쌓인다 (최대 6병)', need: { plank: 3, cloth: 2, tape: 1 }, time: 3, icon: 'water' },
  garden: { name: '텃밭 상자', desc: '이틀마다 감자가 우리 집 냉장고에 쌓인다 (최대 6개)', need: { plank: 4, stick: 2, bottle: 2 }, time: 3, icon: 'potato' },
  door: { name: '현관 보강', desc: '우리 집 바깥문 내구도 2배, 지금 바로 수리', need: { plank: 4, nail: 16 }, time: 4, icon: 'hammer' },
  alarm: { name: '깡통 경보줄', desc: '좀비가 집 12m 안에 오면 먼저 알려 준다', need: { nail: 4, bottle: 3, cloth: 1 }, time: 2, icon: 'nail' },
};
export const DOOR_HP = 110;
export const STASH_CAP = 40; // 상자 하나에 보관할 수 있는 무게(kg)

const SUPPLY = [['medkit', 2, 1, 1], ['ammo9', 4, 8, 14], ['shell', 3, 4, 8], ['spam', 5, 1, 3], ['corn', 4, 1, 3], ['water', 6, 2, 3], ['antibiotic', 3, 1, 1], ['nail', 4, 8, 14], ['plank', 4, 2, 4], ['tape', 3, 1, 2], ['battery', 3, 1, 2], ['axe', 1, 1, 1], ['hikebag', 1, 1, 1]];
const CAMP = [['spam', 4, 1, 2], ['ramen', 4, 1, 3], ['water', 5, 1, 2], ['cloth', 4, 2, 4], ['bottle', 3, 1, 3], ['stick', 3, 1, 2], ['battery', 3, 1, 1], ['pills', 3, 1, 1], ['spear', 1, 1, 1], ['shell', 2, 2, 5], ['energy', 3, 1, 2]];
function pickItems(table, n, r) {
  const left = [...table], out = [];
  for (; n > 0 && left.length; n--) { let v = r() * left.reduce((s, e) => s + e[1], 0), i = 0; while (i < left.length - 1 && (v -= left[i][1]) > 0) i++; const [id, , a, b] = left.splice(i, 1)[0]; out.push(makeItem(id, r.int(a, b), r)); }
  return out;
}

// ── 목표 체인 ──
// start: 시작할 때 기준값·대상 기록, prog: [현재, 필요], to: 화살표가 가리킬 곳
const QUEST = {
  stock: { text: (q) => `${ITEMS[q.id].name} ${q.n}개를 비축하자 (가방 + 우리 집)`, prog: (g, q) => [g.count(q.id) + homeStock(g, q.id), q.n] },
  board: { text: (q) => `문에 판자를 ${q.n}장 더 박자`, start: (g, q) => { q.base = g.stats.boards; }, prog: (g, q) => [g.stats.boards - q.base, q.n], to: (g) => (g.count('plank') ? g.world.buildings[0] : nearest(g, 'hardware')) },
  hunt: { text: (q) => `좀비 ${q.n}마리를 정리하자`, start: (g, q) => { q.base = g.stats.kills; }, prog: (g, q) => [g.stats.kills - q.base, q.n] },
  loot: { text: (q) => `새로운 곳 ${q.n}군데를 뒤지자`, start: (g, q) => { q.base = g.stats.loot; }, prog: (g, q) => [g.stats.loot - q.base, q.n] },
  scout: { text: (q, g) => `먼 구역 정찰: ${g.world.buildings[q.b].name}`, start: (g, q) => { q.b = scoutTarget(g, q.b); }, prog: (g, q) => [g.visited.has(q.b) || q.done || g.inB === q.b ? 1 : 0, 1], to: (g, q) => g.world.buildings[q.b] },
  part: { text: (q, g) => `무전기 부품을 찾자: ${g.world.buildings[q.b].name} 바닥`, start: (g, q) => { q.b = nearest(g, q.type).i; if (!g.known.has('part' + q.k)) { const s = g.freeSpot2(g.world.buildings[q.b]) ?? [g.p.x, g.p.y]; g.drops.push({ x: s[0], y: s[1], it: { id: 'part', n: 1, q: q.k } }); } }, prog: (g, q) => [g.known.has('part' + q.k) ? 1 : 0, 1], to: (g, q) => { const d = g.drops.find((v) => v.it.q === q.k); return d ? { x: d.x, y: d.y, w: 0, h: 0 } : g.world.buildings[q.b]; }, end: (g, q) => { if (q.k === 3) { g.take('part', g.count('part')); g.base.radio = 1; g.note('무전기를 고쳤다. 이제 내일 벌어질 일을 미리 들을 수 있다'); } } },
  base: { text: (q) => `우리 집에 ${BASE[q.id].name}을(를) 만들자 (제작 탭)`, prog: (g, q) => [g.base[q.id] ? 1 : 0, 1], to: (g) => g.world.buildings[0] },
  event: { text: (q, g) => { const e = g.events.find((v) => v.id === q.id); return e ? `${e.name}: 가서 확보하자` : '사건 현장으로 가자'; }, start: (g, q) => { const e = g.events.find((v) => !eventDone(g, v)); if (e) q.id = e.id; else q.skip = 1; }, prog: (g, q) => { const e = g.events.find((v) => v.id === q.id); if (!e && !g.known.has('ev' + q.id)) q.skip = 1; return [g.known.has('ev' + q.id) || (e && eventDone(g, e)) ? 1 : 0, 1]; }, to: (g, q) => { const e = g.events.find((v) => v.id === q.id); return e && { x: e.x, y: e.y, w: 0, h: 0 }; } },
  day: { text: (q) => `${q.n}일차 아침까지 살아남자`, prog: (g, q) => [g.day + (g.hour >= 6 ? 0 : -1) >= q.n ? 1 : 0, 1], to: (g) => (g.night ? g.world.buildings[0] : null) },
};
const CHAIN = [
  { t: 'stock', id: 'water', n: 3 }, { t: 'board', n: 3 }, { t: 'scout' }, { t: 'part', k: 1, type: 'police' }, { t: 'event' }, { t: 'base', id: 'rain' }, { t: 'part', k: 2, type: 'ware' }, { t: 'hunt', n: 8 }, { t: 'part', k: 3, type: 'hardware' }, { t: 'base', id: 'door' }, { t: 'scout' }, { t: 'base', id: 'garden' }, { t: 'event' }, { t: 'board', n: 6 }, { t: 'base', id: 'alarm' }, { t: 'day', n: 8 },
];
/** 정해진 체인이 끝나면 난이도를 천천히 올리며 끝없이 만든다 */
function questAt(g, k) {
  if (k < CHAIN.length) return { ...CHAIN[k] };
  const r = rng(g.seed + k * 7919), lv = k - CHAIN.length, i = lv % 6;
  return [{ t: 'event' }, { t: 'loot', n: Math.min(12, 6 + (lv >> 2)) }, { t: 'hunt', n: Math.min(30, 10 + lv) }, { t: 'stock', ...r.pick([{ id: 'water', n: 4 }, { id: 'bandage', n: 4 }, { id: 'nail', n: 20 }, { id: 'plank', n: 5 }]) }, { t: 'scout' }, { t: 'day', n: g.day + 2 }][i];
}
const homeStock = (g, id) => g.world.containers.reduce((s, c) => s + (c.b === 0 && c.searched ? c.items.reduce((a, i) => a + (i.id === id ? i.n : 0), 0) : 0), 0);
const nearest = (g, type) => g.world.buildings.filter((b) => b.type === type).sort((a, b) => Math.hypot(a.x - g.p.x, a.y - g.p.y) - Math.hypot(b.x - g.p.x, b.y - g.p.y))[0];
function scoutTarget(g) { const h = g.world.buildings[0], L = g.world.buildings.filter((b) => !b.home && !g.visited.has(b.i)).sort((a, b) => Math.hypot(a.x - h.x, a.y - h.y) - Math.hypot(b.x - h.x, b.y - h.y)); return L.length ? L[Math.floor(L.length / 2)].i : -1; }
const eventDone = (g, e) => (e.box ? e.box.searched : e.type === 'nest' && !g.zombies.some((z) => g.world.buildingAt(z.x, z.y) === e.b));

/** 현재 목표를 확인하고, 끝났으면 다음으로 넘긴다 */
export function objective(g) {
  for (let guard = 0; guard < 12; guard++) {
    if (!g.quest) { const q = questAt(g, g.questN); QUEST[q.t].start?.(g, q); if (q.t === 'scout' && q.b < 0) q.skip = 1; g.quest = q; }
    const q = g.quest, d = QUEST[q.t], [a, n] = q.skip ? [0, 1] : d.prog(g, q);
    if (q.skip) { g.quest = null; g.questN++; continue; }
    if (a < n) { let to = d.to?.(g, q) ?? null; if (to && to.i !== undefined && g.inB === to.i) to = null; return { text: d.text(q, g) + (n > 1 ? ` ${Math.max(0, a)}/${n}` : ''), to: to ? { x: to.x + to.w / 2, y: to.y + to.h / 2 } : null }; }
    d.end?.(g, q); g.quest = null; g.questN++; g.points++; g.p.sad = Math.max(0, g.p.sad - 20); g.stats.quests = (g.stats.quests ?? 0) + 1; g.toast('목표 달성 — 노하우 1점 (가방 → 목표)'); g.sfx('craft'); g.emit('goal');
  }
  return { text: '버틸 수 있는 만큼 버텨라', to: null };
}
export function learn(g, k) { if (g.points < 1 || (g.perk[k] ?? 0) >= PERK_MAX) return false; g.points--; g.perk[k] = (g.perk[k] ?? 0) + 1; g.sfx('craft'); g.emit('goal'); return true; }

// ── 날짜별 사건 ──
/** 그날의 사건. 시드와 날짜로만 정해져 무전기 예보와 실제가 항상 같다 */
export function plan(seed, d) {
  const r = rng(seed ^ (d * 104729)); r(); const out = [];
  if (d >= 2 && d % 3 === 2) out.push('supply'); if (d >= 3 && d % 3 === 0) out.push('nest'); if (d >= 4 && d % 3 === 1) out.push('camp');
  if (d >= 4 && d % 5 === 4) out.push('fog'); if (d >= 7 && d % 7 === 0) out.push('red'); if (d >= 8 && d % 7 === 1) out.push('supply');
  if (d >= 2 && r() < 0.6) out.push('alarm');
  return out;
}
export const EVENT_NAME = { supply: '보급 상자 낙하', nest: '감염 둥지', camp: '떠돌이의 은닉처', fog: '짙은 안개', red: '붉은 밤', alarm: '도난 경보' };

export function addEvent(g, e) {
  if (e.box) { e.s = g.world.solid(e.x - 0.45, e.y - 0.45, e.x + 0.45, e.y + 0.45); g.world.blocked[(e.y | 0) * W + (e.x | 0)] = 1; Object.assign(e.box, { x: e.x, y: e.y, name: e.type === 'supply' ? '보급 상자' : '은닉 상자', time: 2.2, b: -1 }); }
  g.events.push(e); g.flow = null;
}
function removeEvent(g, e) { g.events.splice(g.events.indexOf(e), 1); if (e.s) { g.world.unsolid(e.s); g.world.blocked[(e.y | 0) * W + (e.x | 0)] = 0; } g.flow = null; }
function spot(g, lo, hi) { const h = g.world.buildings[0]; return g.freeSpot((x, y) => { const d = Math.hypot(x - h.x - 4, y - h.y - 4), w = g.world; return d > lo && d < hi && w.buildingAt(x, y) < 0 && Math.hypot(x - g.p.x, y - g.p.y) > 14 && ![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => w.blocked[((y + b) | 0) * W + ((x + a) | 0)] || w.solidEdge(a ? 'v' : 'h', (x + Math.max(0, a)) | 0, (y + Math.max(0, b)) | 0)); }, 400); }
const guards = (g, x, y, n) => { for (let i = 0; i < n && g.zombies.length < 125; i++) { const q = g.freeSpot((a, b) => Math.hypot(a - x, b - y) < 8 && g.world.buildingAt(a, b) < 0 && Math.hypot(a - g.p.x, b - g.p.y) > 12, 500); if (q) g.zombie(...q, special(g)); } };
/** 날이 갈수록 섞이는 변종: 5일차부터 질주형, 8일차부터 거구 */
export function special(g, brute) {
  const d = g.day; if (brute || (d >= 8 && g.r() < 0.05)) return { k: 'brute', v: 3, hp: 210 + Math.min(120, d * 5), spd: 1.2 };
  if (d >= 5 && g.r() < Math.min(0.2, 0.04 + d * 0.01)) return { k: 'run', v: 1, hp: 46, spd: 3 };
  return {};
}
export function startEvent(g, type) {
  const d = g.day, r = g.r, id = `${d}${type}`;
  if (type === 'supply') { const q = spot(g, 24, 62); if (!q) return; addEvent(g, { id, type, name: '보급 상자', x: q[0], y: q[1], until: g.t + 44, box: { items: pickItems(SUPPLY, d >= 8 ? 5 : 4, r), searched: false } }); guards(g, ...q, 2 + Math.min(6, d >> 1)); g.note('붉은 연기를 뿜는 보급 상자가 떨어졌다. 놈들도 몰려든다'); g.sfx('horde'); }
  if (type === 'camp') { const q = spot(g, 18, 60); if (!q) return; addEvent(g, { id, type, name: '떠돌이의 은닉처', x: q[0], y: q[1], until: g.t + 60, box: { items: pickItems(CAMP, 3, r), searched: false } }); guards(g, ...q, 1 + Math.min(3, d >> 2)); g.note('누군가 급히 떠난 은닉처가 보인다'); }
  if (type === 'nest') {
    // 이미 턴 건물에 새 무리가 자리 잡고, 놈들이 끌고 온 물건이 다시 쌓인다
    const w = g.world, L = w.buildings.filter((b) => !b.home && b.i !== g.inB && Math.hypot(b.x + b.w / 2 - g.p.x, b.y + b.h / 2 - g.p.y) > 18).map((b) => [w.containers.filter((c) => c.b === b.i && c.searched && !c.items.length).length + r(), b]).sort((a, b) => b[0] - a[0]); if (!L.length) return; const b = L[0][1];
    let k = 0; for (const c of w.containers) if (k < NEST_MAX && c.b === b.i && c.searched && !c.items.length && refill(g, c, 1)) k++;
    for (let i = 0; i < 3 + Math.min(6, d >> 1) && g.zombies.length < 125; i++) { const q = g.freeSpot2(b); if (q) g.zombie(...q, i === 0 && d >= 8 ? special(g, 1) : special(g)); }
    g.events.push({ id, type, name: `감염 둥지 (${b.name})`, x: b.x + b.w / 2, y: b.y + b.h / 2, b: b.i, until: g.t + 70 }); g.note(`${b.name}에 새 무리가 자리 잡았다. 안에는 물건도 있을 것이다`);
  }
  if (type === 'fog') { g.fogDay = d; g.note('안개가 짙다. 나도 놈들도 멀리 보지 못한다'); }
  if (type === 'red') g.note('하늘이 붉다. 오늘 밤은 평소보다 훨씬 많은 무리가 온다');
}
/** 자동차 경보: 지금 있는 곳의 좀비를 다른 데로 끌어낸다. 위험이자 기회 */
function carAlarm(g) { const L = g.world.furniture.filter((f) => f.kind === 'car' && !f.burnt && Math.hypot(f.cx - g.p.x, f.cy - g.p.y) > 16 && Math.hypot(f.cx - g.p.x, f.cy - g.p.y) < 45); if (!L.length) return; const f = g.r.pick(L); g.noise(f.cx, f.cy, 26, 0.6, true); g.sfx('alarm', f.cx, f.cy, 3); g.note('어딘가에서 차 경보가 울린다. 놈들이 그쪽으로 몰린다'); }

function refill(g, c, rolls) { const bt = g.world.buildings[c.b]?.type; let t = c.table; if (t === 'crate' && bt === 'conv') t = 'store'; if (t === 'armory') t = 'police'; let L = rollLoot(t, g.r); while (L.length > rolls) L.splice(Math.floor(g.r() * L.length), 1); for (const i of L) if (i.n > 1) i.n = Math.ceil(i.n * 0.6); if (!L.length) return false; c.items = L; c.searched = false; c.re = 1; delete c.sd; return true; }
export const RESTOCK = 9, NEST_MAX = 7; // 하루 최대 재보급 상자 수, 둥지 하나가 다시 채우는 상자 수
/** 매일 아침: 턴 지 사흘 지난 빈 상자 몇 곳만 조금씩 다시 찬다 */
export function restock(g) {
  const L = g.world.containers.filter((c) => c.b !== 0 && c.searched && !c.items.length && g.day - (c.sd ?? g.day) >= 3 && Math.hypot(c.x - g.p.x, c.y - g.p.y) > 18); let n = 0;
  for (let k = 0; L.length && n < RESTOCK; k++) { const c = L.splice(Math.floor(g.r() * L.length), 1)[0]; if (refill(g, c, 1)) n++; }
  return n;
}
/** 우리 집 냉장고에 거점 시설 산출물을 넣는다 */
function deliver(g, id, max) { const c = g.world.containers.find((v) => v.b === 0 && v.table === 'fridge'), it = c.items.find((i) => i.id === id); if ((it?.n ?? 0) >= max) return false; if (it) it.n++; else c.items.push(makeItem(id, 1)); return true; }

/** 매 스텝 호출. h는 지난 게임 시간 */
export function update(g, h) {
  const d = g.day, hr = g.hour;
  if (hr >= 7 && g.evDay < d) {
    g.evDay = d; const P = plan(g.seed, d); for (const e of [...g.events]) if (e.until < g.t) removeEvent(g, e);
    const n = restock(g); for (const t of P) if (t !== 'alarm') startEvent(g, t);
    if (n && d % 2) g.note('밤사이 누군가 다녀간 듯, 몇 곳에 물건이 다시 보인다');
    if (g.base.garden && (d - g.base.garden) % 2 === 0) { let k = 0; for (let i = 0; i < 3; i++) if (deliver(g, 'potato', 6)) k++; if (k) g.note(`텃밭에서 감자 ${k}개를 거뒀다 (냉장고)`); }
    if (d === 5) g.note('수도가 끊겼다. 빗물이나 생수를 구해야 한다'); if (d === 7) g.note('가로등이 모두 꺼졌다'); g.emit('save');
  }
  if (hr >= 13 && hr < 17 && g.alDay < d) { g.alDay = d; if (plan(g.seed, d).includes('alarm')) carAlarm(g); }
  if (g.base.rain) { g.base.w = (g.base.w ?? 0) + h * (0.03 + g.rain * 0.75); if (g.base.w >= 1) { g.base.w = 0; deliver(g, 'water', 6); } }
  if (g.base.alarm && g.inB === 0 && g.now > (g.alT ?? 0)) { const b = g.world.buildings[0], cx = b.x + b.w / 2, cy = b.y + b.h / 2; if (g.zombies.some((z) => Math.hypot(z.x - cx, z.y - cy) < 12)) { g.alT = g.now + 45; g.sfx('reload', cx, cy); if (g.sleep) g.wake('경보줄이 울려 잠에서 깼다', 1); else g.toast('경보줄이 흔들린다. 집 근처에 뭔가 있다', 1); } }
  for (const e of g.events) { if (eventDone(g, e) && !g.known.has('ev' + e.id)) g.known.add('ev' + e.id); if (e.type === 'supply' && !e.box.searched && g.near(e, 26) && g.r() < h * 36 * 7) g.part(e.x, e.y, 0.9, { c: [0.5, 0.07, 0.05], v: 0.25, s: 0.4, T: 2.6, g: -0.55, grow: 2.4, o: 0.4 }); }
}
export function build(g, id) {
  const b = BASE[id]; if (g.base[id]) return; if (g.inB !== 0) return g.toast('우리 집 안에서만 만들 수 있다', 1); if (!canBuild(g, id)) return g.toast('재료가 부족하다', 1);
  g.startAct({ type: 'build', label: `${b.name} 만드는 중`, T: b.time, done: () => { if (!canBuild(g, id)) return; for (const [k, n] of Object.entries(b.need)) g.take(k, n); g.base[id] = g.day; if (id === 'door') for (const d of g.world.doors) if (d.b === 0 && d.ext && !d.broken) d.hp = DOOR_HP * 2; if (id === 'rain' || id === 'garden') g.world.containers.find((v) => v.b === 0 && v.table === 'fridge').searched = true; g.sfx('wood'); g.note(`${b.name}을(를) 만들었다`); g.emit('inv'); } }); g.sfx('hammer');
}
export const canBuild = (g, id) => !g.base[id] && Object.entries(BASE[id].need).every(([k, n]) => g.count(k) >= n);
/** 무전기가 있으면 내일 일을 알려 준다 */
export const forecast = (g) => (g.base.radio ? plan(g.seed, g.day + 1).filter((t) => t !== 'alarm').map((t) => EVENT_NAME[t]).join(', ') || '특별한 소식 없음' : null);

export const initial = () => ({ quest: null, questN: 0, points: 0, perk: {}, base: {}, events: [], log: [], evDay: 1, alDay: 1, fogDay: 0 });
export const dump = (g) => ({ q: g.quest, qn: g.questN, pt: g.points, pk: g.perk, bs: g.base, lg: g.log, ed: g.evDay, ad: g.alDay, fd: g.fogDay, ev: g.events.map(({ s, box, ...e }) => ({ ...e, ...(box && { box: { items: box.items, searched: box.searched } }) })) });
export function restore(g, s) {
  // 1.0 저장에는 lp가 없다: 다음 날 아침부터 사건이 시작된다
  const l = s.lp; if (!l) { Object.assign(g, { evDay: g.day, alDay: g.day }); return; }
  Object.assign(g, { quest: l.q, questN: l.qn, points: l.pt, perk: l.pk, base: l.bs, log: l.lg, evDay: l.ed, alDay: l.ad, fogDay: l.fd }); for (const e of l.ev) addEvent(g, e);
}
export const perk = (g, k) => clamp(g.perk[k] ?? 0, 0, PERK_MAX);
