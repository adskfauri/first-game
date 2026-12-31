// 게임 규칙 전체. DOM·WebGL을 쓰지 않으므로 Node에서 빠르게 돌려 검증할 수 있다.
import { rng, clamp, lerp, smooth, angDiff, angLerp } from './util.js';
import { World, W, H } from './world.js';
import { HIT } from './human.js';
import * as LP from './longplay.js';
import * as WD from './wounds.js';
import * as MD from './moods.js';
import * as MV from './moves.js';
import * as TW from './town.js';
import * as FD from './food.js';
import * as HM from './home.js';
import * as ZB from './horde.js';
import * as CH from './self.js';
import { ITEMS, FIST, RECIPES, rollLoot, makeItem, stackable } from './items.js';

export const HOUR = 36;           // 게임 1시간 = 36초
export const START_HOUR = 8;
/** 마지막으로 맞은 뒤 출혈만으로는 이 시간 안에 죽지 않는다 */
export const BLEED_WINDOW = 45;
const PR = 0.27, ZR = 0.27;       // 플레이어·좀비 반지름
export const NOISE = { walk: 3.2, sneak: 1.2, run: 9, shove: 4, melee: 5, bash: 7, breakDoor: 15, hammer: 9, search: 2 };
export const BASE_CAP = 14, BASE_SLOTS = 14, OVER = 1.75; // 한도의 1.75배까지는 억지로 들 수 있다
export const BOARD_HP = 200;

const newPlayer = (s) => ({
  x: s.x, y: s.y, a: Math.PI / 4, vx: 0, vy: 0, kx: 0, ky: 0, speed: 0, phase: 0, gait: 3.3, mx: 0, my: 0, go: 0, av: 0, leanF: 0, leanS: 0, twist: 0, look: 0, turn: 0, turnK: 0, stance: 0, atkQ: 0, held: false, hp: 100, food: 78, water: 70, stam: 100, fatigue: 12, bleed: 0, bleedT: 0, infect: 0, wounds: [], wear: {}, virus: null, sick: 0, stink: 0, ...MD.fresh(),
  inv: [], bag: null, weapon: null, hot: [null, null, null, null, null], flash: false, batt: 70, crouchA: 0, sneak: false, swing: null, reload: 0, recoil: 0, gunCd: 0, shoveT: 0, shoveCd: 0, hurtT: 0, inv0: 0, grab: null, struggle: 0, act: null, aiming: false, winded: false, dead: false, fall: 0, hop: null, hopZ: 0, trip: 0, drag: null,
});

export class Game {
  constructor({ seed = (Math.random() * 1e9) | 0, save = null, traits = [], on = () => {} } = {}) {
    this.on = on; this.seed = save?.seed ?? seed; this.world = new World(this.seed); this.r = rng(this.seed ^ Date.now());
    this.t = START_HOUR; this.now = 0; this.zombies = []; this.corpses = []; this.drops = []; this.decals = []; this.decalVer = 0; this.parts = []; this.rings = [];
    this.stats = { kills: 0, loot: 0, dist: 0, shots: 0, crafted: 0, boards: 0 }; this.goal = 0; this.rain = 0; this.rainTo = 0; this.fogK = 0.5; this.inB = -1; this.hitstop = 0; this.fade = 0; this.sleep = null; this.over = null; this.visited = new Set([0]);
    this.flowT = 0; this.flow = null; this.hordeDay = 0; this.wave2 = 0; this.warned = 0; this.popDay = 1; this.lastSave = 0; this.known = new Set();
    Object.assign(this, LP.initial(), CH.initial(traits)); this.town = TW.initial(this.seed); this.sirens = []; this.heli = null; this.sites = {}; this.pyres = []; this.p = newPlayer(this.world.spawn);
    if (save) this.load(save); else this.populate();
  }
  emit(type, data, x) { this.on(type, data, x); }
  toast(m, bad) { this.emit('toast', { m, bad }); }
  /** 일지에 남기고 알린다 */
  note(m, bad) { this.log.push({ t: Math.round(this.t * 10) / 10, m }); if (this.log.length > 30) this.log.shift(); this.toast(m, bad); }
  sfx(name, x = this.p.x, y = this.p.y, v = 1) { this.emit('sfx', { name, x, y, v }); }
  get day() { return Math.floor(this.t / 24) + 1; }
  get hour() { return this.t % 24; }
  get night() { const h = this.hour; return h >= 20 || h < 5.5; }
  nightK() { const h = this.hour; return h > 12 ? smooth(17.8, 20.3, h) : 1 - smooth(4.6, 7, h); }

  // ── 좀비 배치 ──
  zombie(x, y, o = {}) {
    const r = this.r, day = this.day, z = { x, y, a: r() * 6.28, hp: 58 + r() * 26, st: 'idle', t: r() * 4, seed: r(), v: r.pick([0, 0, 1, 2, 3, 4, 4, 6]), spd: r.range(1.35, 2.05) + Math.min(0.5, day * 0.05), speed: 0, phase: r() * 6, gait: 6, mx: 0, my: 0, go: 0, vx: 0, vy: 0, stun: 0, down: 0, downT: 0, kx: 0, ky: 0, atkT: 0, atkW: 0, cd: 0, alert: 0, lost: 0, hit: 0, vis: 0, wake: null, tx: x, ty: y, stuck: 0, path: 0 };
    if (day > 2 && r() < 0.08 + day * 0.01) z.spd = r.range(2.7, 3.1);
    Object.assign(z, o); this.zombies.push(z); return z;
  }
  freeSpot(test, tries = 60) {
    for (let i = 0; i < tries; i++) { const x = Math.floor(this.r.range(3, W - 3)) + 0.5, y = Math.floor(this.r.range(3, H - 3)) + 0.5; if (!this.world.blocked[(y | 0) * W + (x | 0)] && !this.world.sealed.has((y | 0) * W + (x | 0)) && test(x, y) && !this.world.overlaps(x, y, ZR)) return [x, y]; }
    return null;
  }
  populate() {
    const w = this.world, s = w.spawn, far = (x, y) => Math.hypot(x - s.x, y - s.y);
    const f = w.firstZombie; this.zombie(f.x, f.y, { a: f.a, hp: 52, v: 0, spd: 1.35, st: 'idle', t: 9999, first: true });
    for (const it of w.startDrops) this.drops.push({ x: it.x, y: it.y, it: { ...it.it } });
    for (let i = 0; i < 52; i++) { const q = this.freeSpot((x, y) => far(x, y) > 24 && w.buildingAt(x, y) < 0); if (q) this.zombie(...q); }
    for (const b of w.buildings) {
      if (b.home) continue; const near = far(b.x + b.w / 2, b.y + b.h / 2) < 22, n = near ? (b.type === 'conv' ? 1 : 0) : b.type === 'police' ? 4 : this.r.int(0, 2);
      for (let i = 0; i < n; i++) { const q = this.freeSpot2(b); if (q) this.zombie(...q, b.type === 'police' ? { v: 5 } : {}); }
    }
  }
  freeSpot2(b) { for (let i = 0; i < 40; i++) { const x = b.x + this.r.int(0, b.w - 1) + 0.5, y = b.y + this.r.int(0, b.h - 1) + 0.5; if (!this.world.blocked[(y | 0) * W + (x | 0)] && !this.world.overlaps(x, y, ZR)) return [x, y]; } return null; }

  // ── 인벤토리 ──
  /** 몸으로 버티는 한도. 가방은 한도를 늘리지 않고, 가방에 든 만큼 가볍게 느끼게 한다 */
  cap() { return Math.round((BASE_CAP + LP.perk(this, 'pack') * 2 + CH.cap(this)) * 10) / 10; }
  slots() { return BASE_SLOTS + (this.p.bag ? ITEMS[this.p.bag].slots : 0); }
  /** 짐의 실제 무게 */
  raw() { return this.p.inv.reduce((s, i) => s + ITEMS[i.id].w * i.n, 0); }
  /** 몸에 느껴지는 무게: 가방 속 짐은 줄어들고(배낭 75%, 등산 가방 80%), 입은 옷은 30%만 친다 */
  weight() { const b = ITEMS[this.p.bag], w = this.raw(); return w - (b ? Math.min(w, b.cap) * b.ease - 0.3 : 0) + WD.wearWeight(this.p); }
  /** 느껴지는 무게가 한도의 k배가 될 때까지 더 들 수 있는 실제 무게 */
  room(k = 1) { const b = ITEMS[this.p.bag], f = this.cap() * k - WD.wearWeight(this.p) - (b ? 0.3 : 0), full = b ? b.cap * (1 - b.ease) : 0; return (b && f < full ? f / (1 - b.ease) : f + (b ? b.cap * b.ease : 0)) - this.raw(); }
  count(id) { return this.p.inv.reduce((s, i) => s + (i.id === id ? i.n : 0), 0); }
  /** 넣을 수 있는 만큼 넣고 넣은 수를 돌려준다. lim은 한도의 몇 배까지 들지 */
  give(it, quiet, lim = OVER) {
    const p = this.p, d = ITEMS[it.id], room = Math.floor(this.room(lim) / d.w + 1e-6), was = MD.level(this, 'heavy'); let n = Math.min(it.n, Math.max(0, room));
    if (d.kind === 'bag' && (!p.bag || ITEMS[p.bag].cap < d.cap)) { p.bag = it.id; this.toast(`${d.name} 착용 — ${d.cap}kg까지 ${Math.round(d.ease * 100)}% 가볍게 든다`); this.sfx('cloth'); return 1; }
    if (d.kind === 'wear' && !p.wear[d.slot]) { p.wear[d.slot] = { ...it, n: 1 }; this.toast(`${d.name} 착용`); this.sfx('cloth'); return 1; }
    const have = stackable(it.id) && p.inv.find((i) => i.id === it.id);
    if (!have && p.inv.length >= this.slots()) n = 0;
    if (n <= 0) { if (!quiet) this.toast(room > 0 ? '가방에 빈 칸이 없다' : '더는 들 수 없다', 1); return 0; }
    if (have) FD.join(have, it, n); else { p.inv.push({ ...it, n }); }
    if (['melee', 'gun', 'food', 'med'].includes(d.kind) && !p.hot.includes(it.id)) { const i = p.hot.indexOf(null); if (i >= 0) p.hot[i] = it.id; }
    if (!p.weapon && (d.kind === 'melee' || d.kind === 'gun')) { p.weapon = p.inv.at(-1); this.toast(`${d.name} 장착`); }
    { const v = MD.level(this, 'heavy'); if (v > was) this.toast(`${MD.MOOD.heavy.n[v - 1]} — 짐 때문에 ${v > 2 ? '달릴 수 없다' : '느려진다'}`, 1); }
    return n;
  }
  take(id, n = 1) {
    const p = this.p; if (this.count(id) < n) return false;
    for (let i = p.inv.length - 1; i >= 0 && n > 0; i--) if (p.inv[i].id === id) { const k = Math.min(n, p.inv[i].n); p.inv[i].n -= k; n -= k; if (!p.inv[i].n) { if (p.weapon === p.inv[i]) this.equip(null); p.inv.splice(i, 1); } }
    return true;
  }
  weaponDef() { return this.p.weapon ? ITEMS[this.p.weapon.id] : FIST; }
  equip(it) { const p = this.p; if (p.weapon === it && it) it = null; p.weapon = it; p.swing = null; p.reload = 0; this.sfx('equip'); }
  dropItem(it, n = it.n) { const p = this.p, i = p.inv.indexOf(it); if (i < 0) return; if (p.weapon === it) p.weapon = null; const out = { ...it, n }; it.n -= n; if (it.n <= 0) p.inv.splice(i, 1); this.drops.push({ x: p.x + Math.cos(p.a) * 0.4, y: p.y + Math.sin(p.a) * 0.4, it: out }); this.sfx('cloth'); }
  hot(i) { const id = this.p.hot[i]; if (!id) return; const it = this.p.inv.find((v) => v.id === id); if (!it) { this.toast(`${ITEMS[id].name} 없음`); return; } this.use(it); }
  use(it) {
    const p = this.p, d = ITEMS[it.id]; if (p.dead || this.sleep) return;
    if (d.kind === 'melee' || d.kind === 'gun') return this.equip(it);
    if (d.kind === 'wear') return WD.wear(this, it);
    if (d.kind === 'fun') { const one = d.once; return this.startAct({ type: 'use', T: d.time, label: d.doing, done: () => { if (!p.inv.includes(it)) return; if (one) this.take(it.id); MD.cheer(p, d); this.toast(d.done); this.emit('inv'); } }); }
    if (it.id === 'flashlight') return this.toggleFlash();
    if (it.id === 'radio') return TW.listen(this);
    if (it.id === 'battery') { if (p.batt > 95) return this.toast('손전등 배터리가 충분하다'); this.take('battery'); p.batt = Math.min(100, p.batt + d.charge); this.sfx('click'); return this.toast(`배터리 ${Math.round(p.batt)}%`); }
    if (d.kind === 'food' || d.kind === 'med') {
      if (d.kind === 'med') return this.treat(it.id);
      this.startAct({ type: 'use', T: 0.9, label: d.water > d.food || !d.food ? '마시는 중' : '먹는 중', done: () => this.consume(it.id), move: true });
      this.sfx(d.water > 0 && !(d.food > 10) ? 'drink' : 'eat');
      return;
    }
    this.toast(d.desc);
  }
  /** 약·붕대 쓰기. 상처를 고르지 않으면 급한 것부터 */
  treat(id, w = null) {
    const p = this.p; if (p.dead || this.sleep || !this.count(id)) return; if (!WD.useful(this, id)) return this.toast('지금은 필요 없다');
    const one = WD.BAND[id] || id === 'antiseptic'; if (one && !w) w = WD.target(p, id);
    this.startAct({ type: 'use', skill: 'aid', T: ITEMS[id].all ? 2.6 : 1.3, label: WD.BAND[id] ? (w.band ? '붕대 가는 중' : '붕대 감는 중') : id === 'antiseptic' ? '소독하는 중' : '치료 중', done: () => { if (!one || p.wounds.includes(w)) { this.consume(id, w); CH.gain(this, 'aid', 8); } }, move: true }); this.sfx('cloth');
  }
  consume(id, w, quiet) {
    const p = this.p, d = ITEMS[id], it = { ...p.inv.findLast((i) => i.id === id) }; if (!this.take(id)) return; const q = d.kind === 'food' ? FD.eat(this, it) * (RECIPES.some((r) => r.heat && r.out === id) ? 1 + 0.04 * CH.lv(this, 'cook') : 1) : 1;
    p.food = clamp(p.food + (d.food ?? 0) * q, 0, 100); p.water = clamp(p.water + (d.water ?? 0), 0, 100); p.stam = clamp(p.stam + (d.stamina ?? 0), 0, 100); p.fatigue = clamp(p.fatigue + (d.fatigue ?? 0), 0, 100); p.hp = clamp(p.hp + (d.heal ?? 0) * (1 + 0.1 * LP.perk(this, 'heal')), 0, 100); if (d.kind !== 'food') WD.apply(this, id, w); if (d.bad && this.r() < d.bad * CH.mul(this, 'gut')) { p.sick = Math.max(p.sick, 3); this.toast('맛이 이상하다. 속이 메스껍다', 1); }
    if (d.gives) this.give(makeItem(d.gives), true);
    MD.cheer(p, d); this.known.add('use'); if (!quiet) this.toast(`${d.name} 사용`); this.emit('inv');
  }
  toggleFlash() { const p = this.p; if (!this.count('flashlight')) return this.toast('손전등이 없다', 1); if (!p.flash && p.batt <= 0) return this.toast('배터리가 다 됐다', 1); p.flash = !p.flash; this.known.add('flash'); this.sfx('click'); }

  // ── 제작 ──
  canCraft(rc) { return (!rc.heat || FD.heat(this) && Object.keys(rc.need).every((k) => FD.usable(this, k))) && Object.entries(rc.need).every(([k, n]) => this.count(k) >= n) && !!(rc.out || this.p.weapon?.dur !== undefined); }
  craft(rc) { if (!this.canCraft(rc)) return this.toast(rc.heat && !FD.heat(this) ? '불이 있는 곳에서만 요리할 수 있다' : '재료가 부족하다', 1); this.startAct({ type: 'craft', T: rc.time, label: rc.heat ? '요리하는 중' : '만드는 중', done: () => { if (!this.canCraft(rc)) return; const w = this.p.weapon; for (const [k, n] of Object.entries(rc.need)) this.take(k, n); if (rc.out) { const it = makeItem(rc.out, rc.n, () => 1); if (!this.give(it, true)) this.drops.push({ x: this.p.x, y: this.p.y, it }); if (rc.back) this.give(makeItem(rc.back), true); this.toast(`${ITEMS[rc.out].name} 완성`); } else if (w) { w.dur = Math.min(ITEMS[w.id].dur, w.dur + Math.ceil(ITEMS[w.id].dur * 0.5)); this.toast('무기를 손봤다'); } this.stats.crafted++; CH.gain(this, rc.heat ? 'cook' : 'craft', rc.heat ? 14 : 10); this.known.add('craft'); this.sfx('craft'); this.emit('inv'); } }); this.sfx('search'); }

  startAct(a) { const p = this.p; if (p.dead || p.act?.type === a.type && p.act.label === a.label && p.act.target === a.target) return; p.act = { t: 0, ...a, T: a.T * (['use', 'pry'].includes(a.type) ? 1 : 1 - 0.08 * LP.perk(this, 'hand')) * MD.mods(this).act * CH.hands(this, a) }; p.swing = null; }
  cancelAct() { if (this.p.act) { this.p.act = null; this.emit('act'); } }

  // ── 상호작용 ──
  /** 지금 손이 닿는 가장 알맞은 대상 */
  target() {
    const p = this.p, w = this.world; if (p.hop || p.trip > 0) return null; if (p.drag) return { type: 'drag', o: p.drag, x: p.drag.x, y: p.drag.y, z: 0.3, label: '시체 내려놓기' }; let best = null, bs = 1e9;
    const test = (x0, y0, x1, y1, bias, make) => {
      const cx = clamp(p.x, x0, x1), cy = clamp(p.y, y0, y1), d = Math.hypot(cx - p.x, cy - p.y); if (d > 1.05) return;
      const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, off = d < 0.05 ? 0 : Math.abs(angDiff(Math.atan2(my - p.y, mx - p.x), p.a)), s = d + off * 0.35 + bias; if (s >= bs) return;
      const k = d > 0.02 ? (d - 0.02) / d : 0; if (!w.los(p.x, p.y, p.x + (cx - p.x) * k, p.y + (cy - p.y) * k, true) && bias !== 0.31) return; bs = s; best = make();
    };
    for (const d of this.drops) test(d.x, d.y, d.x, d.y, -0.6, () => ({ type: 'drop', o: d, x: d.x, y: d.y, z: 0.3, label: `${ITEMS[d.it.id].name}${d.it.n > 1 ? ' ×' + d.it.n : ''} 줍기` }));
    for (const f of w.furniture) {
      if (Math.abs(f.cx - p.x) > 4 || Math.abs(f.cy - p.y) > 4) continue; let mk = null, bias = 0;
      if (f.container !== undefined) { const c = w.containers[f.container]; if (c.searched && !c.items.length) { mk = () => ({ type: 'box', o: c, x: f.cx, y: f.cy, z: f.h, label: `${c.name} (비었음)`, empty: true }); bias = 0.9; } else mk = () => ({ type: 'box', o: c, x: f.cx, y: f.cy, z: f.h, label: c.searched ? `${c.name} 열기` : `${c.name} 수색` }); }
      else if (f.kind === 'sink') { mk = () => ({ type: 'sink', o: f, x: f.cx, y: f.cy, z: f.h, label: TW.water(this) ? '물 마시기 · 병 채우기' : '물이 끊겼다', empty: !TW.water(this) }); bias = 0.1; }
      else if (f.kind === 'bed' || f.kind === 'sofa') { mk = () => ({ type: 'bed', o: f, x: f.cx, y: f.cy, z: f.h, label: `${f.name}에서 자기` }); bias = 0.15; }
      if (mk) test(f.x, f.y, f.x + f.w, f.y + f.d, bias, mk);
    }
    for (const e of this.events) if (e.box && (!e.box.searched || e.box.items.length)) test(e.x - 0.45, e.y - 0.45, e.x + 0.45, e.y + 0.45, 0, () => ({ type: 'box', o: e.box, x: e.x, y: e.y, z: 0.9, label: `${e.box.name} ${e.box.searched ? '열기' : '수색'}` }));
    for (const c of this.corpses) if (c.searched && !c.items.length) test(c.x, c.y, c.x, c.y, 1.1, () => ({ type: 'corpse', o: c, x: c.x, y: c.y, z: 0.3, label: '시체 (비었음)', empty: true })); else test(c.x + Math.cos(c.a) * c.dir * 0.8, c.y + Math.sin(c.a) * c.dir * 0.8, c.x + Math.cos(c.a) * c.dir * 0.8, c.y + Math.sin(c.a) * c.dir * 0.8, 0.2, () => ({ type: 'box', o: c, x: c.x + Math.cos(c.a) * c.dir * 0.8, y: c.y + Math.sin(c.a) * c.dir * 0.8, z: 0.3, label: c.searched ? '시체 뒤지기 (남은 물건)' : '시체 뒤지기' }));
    for (const d of w.doors) if (!d.broken) { const [x0, y0, x1, y1] = d.d === 'h' ? [d.x + 0.1, d.y, d.x + 0.9, d.y] : [d.x, d.y + 0.1, d.x, d.y + 0.9]; test(x0, y0, x1, y1, 0.31, () => ({ type: 'door', o: d, x: d.cx, y: d.cy, z: 1.3, label: d.boards ? `판자 떼기 (${d.boards}장)` : d.open ? '문 닫기' : '문 열기' })); }
    for (const o of w.wins) if (Math.abs(o.cx - p.x) < 1.2 && Math.abs(o.cy - p.y) < 1.2 && MV.facing(p, o)) { const to = o.st && w.over(o.d, o.x, o.y, p.x, p.y); test(o.cx, o.cy, o.cx, o.cy, 0.31, () => ({ type: 'win', o, x: o.cx, y: o.cy, z: 1.3, label: o.boards ? `판자 떼기 (${o.boards}장)` : !o.st ? '창문 열기' : to ? '창문 넘기' : '창문 (건너편이 막힘)', empty: o.st && !to && !o.boards })); }
    for (const f of w.fires) test(f.x - 0.3, f.y - 0.3, f.x + 0.3, f.y + 0.3, 0.1, () => ({ type: 'fire', x: f.x, y: f.y, z: 1, label: '불에 요리하기' }));
    for (const s of Object.values(this.sites)) test(s.x - 0.33, s.y - 0.33, s.x + 0.33, s.y + 0.33, 0, () => ({ type: 'site', o: s, x: s.x, y: s.y, z: 1, label: HM.siteLabel(this, s), empty: HM.siteEmpty(this, s) }));
    if (!best || best.empty) { const f = MV.fenceAt(this); if (f) best = { type: 'fence', o: f, x: f.cx, y: f.cy, z: 1.1, label: '담 넘기' }; }
    return best;
  }
  interact() {
    const p = this.p; if (p.dead || this.sleep) return; if (p.act) return this.cancelAct();
    const t = this.target(); if (!t) return; const o = t.o;
    if (t.type === 'drop') { const n = this.give(o.it); if (n) { o.it.n -= n; if (o.it.n <= 0) this.drops.splice(this.drops.indexOf(o), 1); this.sfx('pickup'); this.known.add('pick'); if (o.it.q) this.known.add('part' + o.it.q); if (o.it.id === 'flashlight') this.toast('손전등을 챙겼다 — F / 손전등 버튼'); this.emit('inv'); } }
    if (t.type === 'box') {
      if (o.searched) { if (o.items.length || this.canStash(o)) this.emit('loot', o, true); else this.toast('더는 아무것도 없다'); return; }
      this.sfx('search'); this.ring(p.x, p.y, NOISE.search, 0.25);
      this.startAct({ type: 'search', target: o, T: (o.time ?? 1) * (o.time ? 1 : 1), label: `${o.name ?? '시체'} 뒤지는 중`, done: () => { o.searched = true; o.sd = this.day; this.stats.loot++; CH.gain(this, 'loot', 5); this.known.add('loot'); if (o.b >= 0) { const bt = this.world.buildings[o.b].type; this.known.add('loot:' + bt); } if (o.table === 'car') TW.carTrip(this, o.x, o.y); this.emit('loot', o); if (!o.items.length) this.toast('쓸 만한 것이 없다'); } });
    }
    if (t.type === 'drag') ZB.drop(this);
    if (t.type === 'fire') this.emit('cook');
    if (t.type === 'site') HM.useSite(this, o);
    if (t.type === 'door' || t.type === 'win' && o.boards) {
      if (o.boards) return this.startAct({ type: 'pry', target: o, T: 1.4, label: '판자 떼는 중', done: () => { o.boards--; o.bhp = Math.min(o.bhp, o.boards * BOARD_HP); if (!this.give(makeItem('plank'), true)) this.drops.push({ x: p.x, y: p.y, it: makeItem('plank') }); this.sfx('wood', o.cx, o.cy); this.noise(o.cx, o.cy, NOISE.melee); this.flow = null; } });
      if (o.open && [p, ...this.zombies].some((c) => Math.abs(c.x - o.cx) < 0.45 && Math.abs(c.y - o.cy) < 0.45)) return this.toast('문이 뭔가에 걸린다');
      o.open = !o.open; if (o.open) TW.trip(this, o.b); this.sfx(o.open ? 'door' : 'doorclose', o.cx, o.cy); this.flow = null; this.noise(o.cx, o.cy, 2.5, 0.3);
    }
    if (t.type === 'sink') { if (!TW.water(this)) return this.toast('수도가 끊겼다', 1); this.startAct({ type: 'use', T: 1, label: '물 받는 중', done: () => { const n = this.count('bottle'); if (n) { this.take('bottle', n); const k = this.give(makeItem('water', n), true); if (k < n) this.give(makeItem('bottle', n - k), true); this.toast(`물병 ${k}개를 채웠다`); } p.water = Math.min(100, p.water + 35); this.emit('inv'); } }); this.sfx('drink'); }
    if (t.type === 'win' && !o.boards) { if (o.st) MV.hop(this, o); else MV.openWin(this, o); }
    if (t.type === 'fence') MV.hop(this, o);
    if (t.type === 'bed') this.trySleep(o);
  }
  /** 물건을 보관할 수 있는 상자인가 (시체·사건 상자는 사라지므로 제외) */
  canStash(c) { return this.world.containers.includes(c); }
  stash(c, it) { const d = ITEMS[it.id], used = c.items.reduce((s, i) => s + ITEMS[i.id].w * i.n, 0), n = Math.min(it.n, Math.floor((LP.STASH_CAP - used) / d.w + 1e-6)); if (!this.canStash(c)) return; if (n < 1) return this.toast('이 상자에는 더 넣을 수 없다', 1); const p = this.p, have = stackable(it.id) && c.items.find((i) => i.id === it.id); if (have) FD.join(have, it, n); else c.items.push({ ...it, n }); it.n -= n; if (it.n <= 0) { if (p.weapon === it) p.weapon = null; p.inv.splice(p.inv.indexOf(it), 1); } this.sfx('cloth'); this.emit('inv'); }
  barricadeDoor() {
    const p = this.p; let best = null, bd = 1.35;
    for (const d of this.world.doors) if (!d.broken && !d.open) { const q = Math.hypot(d.cx - p.x, d.cy - p.y); if (q < bd) { bd = q; best = d; } }
    for (const d of this.world.wins) if (d.st !== 1) { const q = Math.hypot(d.cx - p.x, d.cy - p.y); if (q < bd) { bd = q; best = d; } }
    return best;
  }
  canBarricade() { const d = this.barricadeDoor(); return d && d.boards < 4 && this.count('plank') >= 1 && this.count('nail') >= 2 ? d : null; }
  barricade() {
    const d = this.barricadeDoor(); if (!d) return this.toast('닫힌 문이나 창문 앞에서만 칠 수 있다', 1); if (d.boards >= 4) return this.toast('더 칠 자리가 없다');
    if (this.count('plank') < 1 || this.count('nail') < 2) return this.toast('판자 1개와 못 2개가 필요하다', 1);
    const T = this.count('hammer') ? 1.1 : 2; let k = 0;
    this.startAct({ type: 'board', target: d, T, label: '판자 박는 중', tick: (a) => { const n = Math.floor(a.t / 0.45); if (n > k) { k = n; this.sfx('hammer', d.cx, d.cy); this.noise(d.cx, d.cy, NOISE.hammer, 0.5); } }, done: () => { if (d.open || d.broken || d.st === 1 || d.boards >= 4 || this.count('plank') < 1 || this.count('nail') < 2) return; this.take('plank'); this.take('nail', 2); d.boards++; d.ch = 1; d.bhp += BOARD_HP; this.stats.boards++; CH.gain(this, 'craft', 9); this.known.add('board'); this.flow = null; this.sfx('wood', d.cx, d.cy); this.toast(`바리케이드 ${d.boards}/4`); this.emit('inv'); } });
  }
  /** 가장 바깥 판자의 파손 단계 0~3 */
  boardStage(d) { if (!d.boards) return 0; const top = d.bhp - (d.boards - 1) * BOARD_HP; return clamp(Math.floor((1 - top / BOARD_HP) * 4), 0, 3); }
  hitDoor(d, dmg) {
    if (d.broken || d.open || d.win && d.st && !d.boards || (d.cd ?? 0) > this.now) return false; // 바리케이드 피격 쿨다운 0.4초
    d.cd = this.now + 0.4; d.shake = 1; this.sfx(d.boards ? 'bashwood' : 'bash', d.cx, d.cy); this.noise(d.cx, d.cy, NOISE.bash, 0.6, true);
    for (let i = 0; i < 5; i++) this.part(d.cx, d.cy, 1 + this.r(), { c: [0.35, 0.26, 0.16], v: 1.5, s: 0.05, T: 0.6 });
    if (d.boards) { const b0 = d.boards; d.bhp -= dmg; d.boards = Math.max(0, Math.ceil(d.bhp / BOARD_HP - 1e-6)); if (d.boards < b0) { this.sfx('crack', d.cx, d.cy); if (this.near(d, 14)) this.toast(d.boards ? `판자가 부서졌다 (${d.boards}장 남음)` : '바리케이드가 무너졌다!', 1); this.flow = null; d.ch = 1; } return true; }
    d.hp -= dmg; if (d.win) { if (d.hp <= 0) MV.breakWin(this, d, false, true); return true; }
    if (d.hp <= 0) { d.broken = true; d.open = true; this.flow = null; this.sfx('breakdoor', d.cx, d.cy); this.noise(d.cx, d.cy, NOISE.breakDoor, 1, true); if (this.near(d, 16)) this.toast('문이 부서졌다!', 1); for (let i = 0; i < 26; i++) this.part(d.cx, d.cy, this.r() * 2, { c: [0.3, 0.21, 0.13], v: 3, s: 0.09, T: 1 }); }
    return true;
  }
  near(o, d) { return Math.hypot((o.cx ?? o.x) - this.p.x, (o.cy ?? o.y) - this.p.y) < d; }

  // ── 소음 ──
  ring(x, y, r, o = 0.5, hot) { this.rings.push({ x, y, r, o, hot, t: 0 }); }
  /** 소음 발생. 링 반경 r이 곧 좀비가 듣는 반경이다 */
  noise(x, y, r, vis = 0.5, hot = false) {
    r *= this.night ? 1.25 : 1; r *= 1 - this.rain * 0.25; this.ring(x, y, r, vis, hot || r > 12); this.lastNoise = { x, y, r, t: this.now };
    for (const z of this.zombies) {
      if (z.st === 'chase' || z.st === 'bash' || z.patrol && r < 6 || z.st === 'knock' && r < 8) continue; const d = Math.hypot(z.x - x, z.y - y); if (d > r || !ZB.hears(this, z, x, y, d, r, hot)) continue;
      z.st = 'investigate'; z.wake = 'noise'; const e = Math.min(3, d * 0.12); z.tx = x + this.r.range(-e, e); z.ty = y + this.r.range(-e, e); z.lost = 14; if (z.first) z.t = 0;
    }
  }

  // ── 전투 ──
  canSee(x, y) { const p = this.p, d = Math.hypot(x - p.x, y - p.y); return d < 26 && this.world.los(p.x, p.y, x, y); }
  attack() {
    const p = this.p; if (p.dead || this.sleep || p.swing || p.shoveT > 0.15 || p.hop || p.trip > 0) return; if (p.drag) return ZB.drop(this); if (p.act) this.cancelAct(); let d = this.weaponDef();
    if (p.grab) return this.shove(); if (MV.stompAt(this, d)) d = MV.STOMP;
    if (d.kind === 'gun') return this.shoot(d);
    if (p.stam < 5) { if (!p.winded) this.toast('숨이 차서 휘두를 힘이 없다', 1); p.winded = true; return; }
    p.stam -= d.stam * (1 - 0.07 * LP.perk(this, 'lung')) * MD.mods(this).use; CH.ache(this, d.stam * 0.09); p.swing = { t: 0, T: d.time * MD.mods(this).swing, hit: false, d, gone: false }; p.act = null;
  }
  melee(d) {
    const p = this.p, list = [], foot = d === MV.STOMP;
    for (const z of this.zombies) { const dx = z.x - p.x, dy = z.y - p.y, q = Math.hypot(dx, dy); if (q > d.reach + ZR || (q > 0.42 && Math.abs(angDiff(Math.atan2(dy, dx), p.a)) > d.arc) || foot && !(z.down > 0) || !this.world.los(p.x, p.y, z.x, z.y, 2)) continue; list.push([q, z]); }
    list.sort((a, b) => a[0] - b[0]); const n = Math.min(list.length, d.hits ?? 1);
    if (!n) {
      // 문을 때려 부술 수도 있다
      for (const o of this.world.doors) if (!o.open && !o.broken && Math.hypot(o.cx - p.x, o.cy - p.y) < 1.1 && Math.abs(angDiff(Math.atan2(o.cy - p.y, o.cx - p.x), p.a)) < 0.6 && p.weapon && !o.boards) { this.hitDoor(o, d.dmg * 0.5); return; }
      { const o = !foot && MV.winAhead(this); if (o) { MV.breakWin(this, o); if (!p.weapon && this.r() > WD.guard(p, 'hand', 'scratch') && this.r() < 0.5 && !this.god) WD.injure(this, 'scratch', 'hand', false); return; } }
      // 헛치면 무게에 끌려 한 걸음 쏠리고 자세를 되찾는 데 더 걸린다
      p.swing && (p.swing.T += d.two ? 0.22 : 0.12); p.stam = Math.max(0, p.stam - 2); p.kx += Math.cos(p.a) * 1.3; p.ky += Math.sin(p.a) * 1.3; this.stats.miss = (this.stats.miss ?? 0) + 1; return;
    }
    this.noise(p.x, p.y, NOISE.melee, 0.35); const M = MD.mods(this);
    for (let i = 0; i < n; i++) {
      const [q, z] = list[i], sneak = z.st === 'idle' || z.st === 'wander', stab = d.style === 'stab';
      // 거리 감각: 무기 끝으로 때리면(사거리의 66~90%) 가장 아프고, 그보다 멀면 스친다. 긴 무기는 너무 붙으면 힘이 실리지 않는다. 지치면 자주 빗맞는다
      const graze = q > d.reach * 0.9 + ZR * 0.6 || this.r() < M.miss, close = d.two && q < 0.62, tip = !foot && d !== FIST && !graze && q > d.reach * 0.66, down = z.down > 0, crit = !graze && this.r() < 0.12, k = graze ? 0.4 : close ? 0.6 : tip ? 1.3 : 1; let dmg = k * (down ? 1.4 : 1) * d.dmg * (1 + 0.07 * LP.perk(this, 'arm')) * this.r.range(0.85, 1.15) * M.dmg * (sneak ? 2.1 : 1) * (crit ? 1.7 : 1) * (i ? 0.7 : 1);
      z.hs = stab ? (this.r() < 0.5 ? 1 : -1) : 1; this.hurtZombie(z, dmg, p.a + (stab || d.style === 'over' ? 0 : 0.35), d.kb * k * (crit ? 1.3 : 1), graze ? 0.35 : 0.5 + d.kb * 0.07); if (tip && !this.known.has('tip')) { this.known.add('tip'); this.toast('무기 끝에 제대로 걸렸다 — 이 거리가 가장 아프다'); } if (foot) z.down = Math.max(z.down, 0.6); this.sfx(graze ? 'punch' : d.dmg > 50 || foot ? 'hitheavy' : d === FIST ? 'punch' : 'hit', z.x, z.y);
      if (!graze && z.hp > 0 && this.r() < (crit ? 0.75 : d.two && !stab ? 0.24 : 0.07) * (close ? 0.5 : 1)) this.knock(z);
      CH.gain(this, 'melee', graze ? 1 : z.hp > 0 ? 3 : 6); if (crit || sneak) this.emit('crit', z);
    }
    const solid = list[0][0] <= d.reach * 0.9 + ZR * 0.6; this.hitstop = Math.max(this.hitstop, solid ? Math.min(0.14, 0.06 + d.dmg * 0.001) : 0.03); this.emit('shake', (solid ? 0.3 : 0.12) + d.dmg * 0.003);
    const w = foot ? null : p.weapon; if (w?.dur !== undefined && --w.dur <= 0) { this.toast(`${ITEMS[w.id].name}이(가) 부러졌다!`, 1); p.inv.splice(p.inv.indexOf(w), 1); p.weapon = null; this.sfx('crack'); this.emit('inv'); }
  }
  shoot(d) {
    const p = this.p, w = p.weapon; if (p.gunCd > 0 || p.reload > 0) return;
    if (!w.mag) { this.sfx('dry'); p.gunCd = 0.35; if (this.count(d.ammo)) this.reload(); else this.toast(`${ITEMS[d.ammo].name} 없음`, 1); return; }
    w.mag--; this.stats.shots++; p.gunCd = d.time; p.recoil = 1; p.kx -= Math.cos(p.a) * d.kb * 0.12; p.ky -= Math.sin(p.a) * d.kb * 0.12; this.sfx(w.id); this.emit('shake', d.pellets > 1 ? 1 : 0.6);
    const mx = p.x + Math.cos(p.a) * 0.7, my = p.y + Math.sin(p.a) * 0.7; this.muzzle = { x: mx, y: my, t: 0.07 };
    this.part(mx, my, 1.35, { c: [1, 0.8, 0.4], v: 0, s: 0.45, T: 0.06, g: 0 }); for (let i = 0; i < 4; i++) this.part(mx, my, 1.35, { c: [0.5, 0.5, 0.5], v: 0.7, s: 0.18, T: 0.9, g: -0.4, grow: 2, o: 0.3 }); this.part(p.x, p.y, 1.3, { c: [0.7, 0.55, 0.2], v: 1.8, s: 0.035, T: 0.9, g: 9 });
    const moving = (p.speed > 0.5 ? 1.7 : 1) * (1 + MD.mods(this).miss * 4) * (1 - 0.05 * CH.lv(this, 'gun')), hits = new Map();
    for (let i = 0; i < d.pellets; i++) {
      const a = p.a + (this.r() + this.r() - 1) * d.spread * moving, dx = Math.cos(a), dy = Math.sin(a), wall = this.world.ray(p.x, p.y, dx, dy, d.range); let best = null, bt = wall;
      for (const z of this.zombies) { const ox = z.x - p.x, oy = z.y - p.y, t = ox * dx + oy * dy; if (t > 0 && t < bt && Math.abs(ox * dy - oy * dx) < 0.34) { bt = t; best = z; } }
      if (best) hits.set(best, (hits.get(best) ?? 0) + d.dmg * this.r.range(0.85, 1.2) * (1 - 0.4 * bt / d.range) * (this.r() < 0.16 ? 1.8 : 1)); else if (wall < d.range) for (let k = 0; k < 3; k++) this.part(p.x + dx * (wall - 0.1), p.y + dy * (wall - 0.1), 1.3, { c: [0.5, 0.47, 0.42], v: 1.2, s: 0.06, T: 0.5 });
      this.tracer(p.x + dx * 0.7, p.y + dy * 0.7, dx, dy, bt); MV.shotWins(this, p.x, p.y, dx, dy, bt);
    }
    for (const [z, dmg] of hits) this.hurtZombie(z, dmg, Math.atan2(z.y - p.y, z.x - p.x), d.kb, 0.45);
    if (hits.size) { CH.gain(this, 'gun', 5 * hits.size); this.sfx('hit', p.x, p.y, 0.8); this.hitstop = Math.max(this.hitstop, 0.05); }
    this.noise(p.x, p.y, d.noise, 0.8, true);
  }
  tracer(x, y, dx, dy, l) { for (let i = 0; i < 6; i++) this.part(x + dx * l * (i / 6), y + dy * l * (i / 6), 1.33, { c: [1, 0.85, 0.55], v: 0, s: 0.03, T: 0.07, g: 0, o: 0.5 }); }
  reload() { const p = this.p, w = p.weapon, d = this.weaponDef(); if (d.kind !== 'gun' || p.reload > 0 || w.mag >= d.mag) return; if (!this.count(d.ammo)) return this.toast(`${ITEMS[d.ammo].name} 없음`, 1); p.reload = d.reload; this.sfx('reload'); }
  shove() {
    const p = this.p; if (p.dead || p.shoveCd > 0 || this.sleep || p.hop || p.trip > 0) return; if (p.act) this.cancelAct();
    if (p.grab) { p.struggle += 0.5; p.stam = Math.max(0, p.stam - 3); this.emit('shake', 0.25); if (p.struggle < 1) { this.sfx('swing'); p.shoveCd = 0.12; return; } } else { if (p.stam < 6) return this.toast('기력이 없다', 1); p.stam -= 9 * MD.mods(this).use; }
    p.shoveT = 0.4; p.shoveCd = 0.65; p.swing = null; const free = p.grab; p.grab = null; p.struggle = 0; let n = 0;
    // 가장 가까운 좀비 쪽으로 돌아서며 민다
    const near = free ?? this.zombies.filter((z) => !(z.down > 0) && Math.hypot(z.x - p.x, z.y - p.y) < 1.35 && this.world.los(p.x, p.y, z.x, z.y)).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0], to = near ? Math.atan2(near.y - p.y, near.x - p.x) : p.a; p.shoveA = near ? to : null;
    for (const z of this.zombies) { const dx = z.x - p.x, dy = z.y - p.y, d = Math.hypot(dx, dy); if (d < 1.35 && (z === free || d < 0.6 || Math.abs(angDiff(Math.atan2(dy, dx), to)) < 1.25) && this.world.los(p.x, p.y, z.x, z.y)) { const odds = this.shoveOdds(z, Math.atan2(dy, dx)) * (z === near ? 1 : 0.5); this.hurtZombie(z, 3, Math.atan2(dy, dx), 6.5, 0.9, true); if (this.r() < odds) this.knock(z); n++; } }
    if (n) { p.inv0 = 0.6; this.hitstop = Math.max(this.hitstop, 0.05); this.emit('shake', 0.4); this.known.add('shove'); CH.gain(this, 'str', 1.5); } this.sfx(n ? 'punch' : 'swing'); this.noise(p.x, p.y, NOISE.shove, 0.25);
  }
  /** 밀쳐서 넘어뜨릴 확률: 마주 보면 45%, 옆 60%, 등 뒤 80%. 비틀거리는 중이면 더 잘 넘어지고, 지쳐서 밀면 덜 넘어진다. 거구는 knock에서 한 번 더 버틴다 */
  shoveOdds(z, a) { const q = Math.abs(angDiff(a, z.a)); return Math.min(0.9, (q < 0.9 ? 0.8 : q < 2.2 ? 0.6 : 0.45) + (z.stun > 0 ? 0.2 : 0) + 0.015 * CH.lv(this, 'str')) * (this.p.stam < 25 ? 0.6 : 1); }
  /** 넘어뜨린다. 버둥거리다 일어난다 */
  knock(z) { if (z.down > 0 || z.hp <= 0 || z.k === 'brute' && this.r() > 0.25) return; z.down = z.downT = 2 + this.r() * 0.9; z.atkT = 0; z.fd = Math.abs(angDiff(Math.atan2(z.ky, z.kx), z.a)) < 1.57 ? 1 : -1; if (this.p.grab === z) this.p.grab = null; this.sfx('punch', z.x, z.y, 0.6); }
  /** 넘어진 정도 0~1: 빠르게 쓰러지고 천천히 일어난다 */
  fallen(z) { return z.down > 0 ? Math.min(1, (z.downT - z.down) / 0.38) * smooth(0, 0.85, z.down) : 0; }
  hurtZombie(z, dmg, a, kb, stun, soft) {
    if (z.k === 'brute') { kb *= 0.45; stun *= 0.55; } z.hp -= dmg; z.kx += Math.cos(a) * kb; z.ky += Math.sin(a) * kb; z.stun = Math.max(z.stun, stun); z.hit = 1; z.atkT = 0; z.cd = Math.max(z.cd, 0.35); if (this.p.grab === z) this.p.grab = null; if (z.st !== 'chase') { z.wake = 'sight'; this.aggro(z); }
    if (!soft) { const n = Math.min(22, 7 + dmg * 0.2); for (let i = 0; i < n; i++) this.part(z.x, z.y, this.r.range(1, 1.6), { c: [0.22, 0.012, 0.008], v: 2.4, dir: a, s: this.r.range(0.03, 0.085), T: 0.7, blood: i < 4 }); this.blood(z.x + Math.cos(a) * 0.5, z.y + Math.sin(a) * 0.5, 0.35 + dmg * 0.004); }
    if (z.hp <= 0) this.killZombie(z, a);
  }
  killZombie(z, a) {
    const i = this.zombies.indexOf(z); if (i < 0) return; this.zombies.splice(i, 1); this.stats.kills++; this.known.add('kill'); if (this.p.grab === z) this.p.grab = null; const front = z.down > 0 ? z.fd > 0 : Math.abs(angDiff(a, z.a)) < 1.57;
    this.corpses.push({ x: z.x, y: z.y, a: z.a, dir: front ? 1 : -1, v: z.v, k: z.k, seed: z.seed, t: this.now - this.fallen(z) * 0.55, items: z.k === 'brute' ? [...rollLoot('camp', this.r), makeItem('medkit')] : rollLoot(z.v === 5 ? 'zcop' : 'zombie', this.r), searched: false, time: 1.1, name: '시체', b: -1 }); if (this.corpses.length > 50) this.corpses.shift();
    this.blood(z.x, z.y, 1.05); this.sfx('zdie', z.x, z.y); this.hitstop = Math.max(this.hitstop, 0.12); this.emit('shake', 0.5);
  }
  blood(x, y, s) { this.decals.push({ x, y, z: this.world.buildingAt(x, y) >= 0 ? 0.062 : this.world.isRoad(x, y) ? 0.02 : 0.012, a: this.r() * 6.28, s, o: 0.95 }); if (this.decals.length > 160) this.decals.shift(); this.decalVer++; }
  /** 달릴 때 발밑 먼지. 보이는 효과라 게임 난수는 쓰지 않는다 */
  dust(p) { const q = lerp(0.42, 0.1, this.nightK()), R = Math.random; for (let i = 0; i < 4; i++) this.parts.push({ x: p.x + (R() - 0.5) * 0.25, y: p.y + (R() - 0.5) * 0.25, z: 0.08, vx: (R() - 0.5) * 0.5 - Math.cos(p.a) * 0.35, vy: (R() - 0.5) * 0.5 - Math.sin(p.a) * 0.35, vz: 0.25 + R() * 0.3, c: [q, q * 0.92, q * 0.78], s: 0.14, T: 0.5 + R() * 0.3, t: 0, g: 0.5, grow: 2.2, o: 0.24 }); }
  part(x, y, z, { c, v = 1, s = 0.06, T = 0.6, g = 7, dir, grow, o = 1, blood }) { const a = dir === undefined ? this.r() * 6.28 : dir + this.r.range(-0.6, 0.6), q = v * this.r.range(0.4, 1.2); this.parts.push({ x, y, z, vx: Math.cos(a) * q, vy: Math.sin(a) * q, vz: v ? this.r.range(-0.2, 1) * v : 0, c, s, T: T * this.r.range(0.7, 1.2), t: 0, g, grow, o, blood }); if (this.parts.length > 500) this.parts.shift(); }

  hurtPlayer(dmg, z) {
    const p = this.p; if (p.dead || p.inv0 > 0 || this.god) return false;
    const off = Math.abs(angDiff(Math.atan2(z.y - p.y, z.x - p.x), p.a)); if (WD.hit(this, z, WD.sideOf(off)) === 'block') dmg *= 0.5;
    // 한 번에 죽지 않게: 체력 25 초과에서 맞으면 최소 8은 남는다
    p.hp = p.hp > 25 ? Math.max(8, p.hp - dmg) : p.hp - dmg; p.hurtT = 1; p.inv0 = 0.7; const a = Math.atan2(p.y - z.y, p.x - z.x); p.kx += Math.cos(a) * 2; p.ky += Math.sin(a) * 2; this.cancelAct(); this.sfx('hurt'); this.emit('shake', 0.8); this.blood(p.x, p.y, 0.4);
    for (let i = 0; i < 8; i++) this.part(p.x, p.y, 1.3, { c: [0.3, 0.015, 0.01], v: 2, dir: a, s: 0.05 });
    const behind = off > 1.75; this.lastHit = { how: z.horde ? 'horde' : behind ? 'blind' : z.wake === 'noise' ? 'noise' : 'front', t: this.t };
    p.bleedT = BLEED_WINDOW;
    if (!p.grab && !p.hop && p.hp > 0 && this.r() < 0.4 && !z.weak) { p.grab = z; p.struggle = 0; this.emit('grab'); }
    if (p.hp <= 0) this.die(this.lastHit.how); return true;
  }
  die(cause) {
    const p = this.p; if (p.dead) return; p.dead = true; p.hp = 0; p.grab = null; p.act = null; this.sleep = null; this.sfx('die');
    const near = this.lastHit && this.t - this.lastHit.t < 6 ? this.lastHit.how : null;
    this.over = { cause, by: near, days: this.day, hours: Math.floor(this.t - START_HOUR), kills: this.stats.kills, loot: this.stats.loot, boards: this.stats.boards, shots: this.stats.shots, quests: this.stats.quests ?? 0, date: new Date().toISOString().slice(0, 10) }; this.emit('dead', this.over);
  }

  // ── 수면 ──
  threat(r) { return this.zombies.some((z) => (z.st === 'chase' || z.st === 'bash') && Math.hypot(z.x - this.p.x, z.y - this.p.y) < r); }
  trySleep(f) { const p = this.p; if (this.threat(14)) return this.toast('근처에 놈들이 있다. 잘 수 없다', 1); if (p.fatigue < 15) return this.toast('아직 졸리지 않다'); if (p.bleed) return this.toast('피가 멎지 않아 잘 수 없다', 1); this.sleep = { t0: this.t, f, rate: f.kind === 'bed' ? 12 : 9 }; p.flash = false; this.cancelAct(); this.known.add('sleep'); this.emit('sleep', true); }
  wake(msg, bad) { if (!this.sleep) return; const h = this.t - this.sleep.t0, s = this.sleep; this.sleep = null; this.emit('sleep', false); const q = CH.woke(this, s); this.toast(msg ?? `${h.toFixed(1)}시간 잤다${q}`, bad); this.emit('save'); }

  // ── 매 프레임 ──
  /** 실제 경과 시간만큼 진행. 히트스톱과 수면 가속을 여기서 처리한다 */
  tick(real, inp) {
    if (this.hitstop > 0) { this.hitstop -= real; this.now += real * 0.04; return; }
    if (this.sleep) { this.fade = Math.min(0.88, this.fade + real * 1.4); if (this.fade > 0.6) for (let i = 0; i < 10 && this.sleep; i++) this.step(0.05, IDLE); return; }
    this.fade = Math.max(0, this.fade - real * 1.2); this.step(Math.min(real, 0.05), inp);
  }
  step(dt, inp) {
    this.now += dt; const p = this.p, h = dt / HOUR; for (const a of ['rings', 'parts']) for (const q of this[a]) q.t += dt; this.rings = this.rings.filter((q) => q.t < 0.35);
    this.parts = this.parts.filter((q) => { if (q.t >= q.T) return false; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.vz -= q.g * dt; if (q.z < 0.03 && q.g > 0) { if (q.blood) this.blood(q.x, q.y, 0.14); return false; } return true; });
    if (this.muzzle && (this.muzzle.t -= dt) <= 0) this.muzzle = null; for (const f of this.world.fires) if (this.near(f, 18) && this.r() < dt * 9) { this.part(f.x + this.r.range(-0.12, 0.12), f.y + this.r.range(-0.12, 0.12), 0.85, { c: [1, 0.45, 0.1], v: 0.12, s: 0.22, T: 0.5, g: -2.6, o: 0.75 }); if (this.r() < 0.4) this.part(f.x, f.y, 1.4, { c: [0.09, 0.09, 0.09], v: 0.15, s: 0.35, T: 2.4, g: -0.5, grow: 2.2, o: 0.35 }); }
    if (p.dead) { p.fall = Math.min(1, p.fall + dt * 1.6); this.updateZombies(dt); return; }
    this.t += h; this.vitals(dt, h); if (p.dead) return; this.updatePlayer(dt, inp ?? IDLE); this.updateZombies(dt); this.dayFlow(h); LP.update(this, h); TW.update(this, dt, h); HM.update(this, dt, h); FD.update(this, h); FD.poison(this, h); FD.sip(this, dt); ZB.pyres(this, dt);
    if (this.sleep) { if (this.threat(9) || p.hurtT > 0.5) this.wake('무언가 다가온다! 잠에서 깼다', 1); else if (this.zombies.some((z) => z.st === 'bash' && this.near(z, 12))) this.wake('문 두드리는 소리에 깼다!', 1); else if (p.fatigue <= 0) this.wake(); else if (p.food <= 0 || p.water <= 0) this.wake('배고픔과 갈증에 깼다', 1); }
  }
  vitals(dt, h) {
    WD.tick(this, h); MD.tick(this, dt, h); const p = this.p, M = MD.mods(this), hot = WD.symptoms(this).fever, s = (this.sleep ? 0.55 : 1) * (hot ? 1.25 : 1); p.food = Math.max(0, p.food - 2.5 * h * s * CH.mul(this, 'food')); p.water = Math.max(0, p.water - 3.5 * h * s * CH.mul(this, 'water'));
    if (this.sleep) p.fatigue = Math.max(0, p.fatigue - CH.doze(this, h) * h); else p.fatigue = Math.min(100, p.fatigue + 5 * h * CH.mul(this, 'tired'));
    let d = 0, why = null; if (p.food <= 0) { d += 5 * h; why = 'starve'; } if (p.water <= 0) { d += 8 * h; why = 'thirst'; } if (p.bleed) { d += Math.min(p.bleed * 0.24, p.bleedT > 0 ? p.hp / p.bleedT : 9) * dt; why = 'bleed'; if (this.r() < dt * p.bleed * 0.8) this.blood(p.x, p.y, 0.16); }
    if (p.infect >= 100) { d += 14 * h; why = 'infect'; } { const c = MD.freeze(this); if (c) { d += c * h; why ??= 'cold'; } } if (p.hp > 25 && p.speed > 0.3 && MD.level(this, 'heavy') === 4) p.hp -= 10 * h; // 짐에 짓눌린 몸이 상한다
    if (this.god) d = 0; if (d) { p.hp -= d; if (p.hp <= 0) return this.die(why); } else if (p.food > 35 && p.water > 35 && p.infect < 50 && hot < 2) p.hp = Math.min(100, p.hp + (this.sleep ? 4 : 1.6) * (1 + 0.1 * LP.perk(this, 'heal')) * M.heal * h);
    if (p.virus && !this.god) { p.hp = Math.min(p.hp, WD.hpCap(this)); if (p.hp <= 0) return this.die('virus'); }
    if (p.flash) { p.batt = Math.max(0, p.batt - 9 * h); if (!p.batt) { p.flash = false; this.toast('손전등 배터리가 나갔다', 1); this.sfx('click'); } }
    p.bleedT = Math.max(0, p.bleedT - dt); p.hurtT = Math.max(0, p.hurtT - dt * 2.2); p.inv0 = Math.max(0, p.inv0 - dt); p.recoil = Math.max(0, p.recoil - dt * 7); p.gunCd = Math.max(0, p.gunCd - dt); p.shoveT = Math.max(0, p.shoveT - dt); p.shoveCd = Math.max(0, p.shoveCd - dt);
  }
  /** 지금 출혈로 쓰러지기까지 남은 초. 피가 나지 않으면 0 */
  bleedLeft() { const p = this.p; return p.bleed ? Math.max(p.bleedT, p.hp / (p.bleed * 0.24)) : 0; }
  /** 피로는 이동속도가 아니라 시야 폭과 기력 회복에만 영향을 준다 */
  tunnel() { return smooth(55, 100, this.p.fatigue) * 0.85; }
  updatePlayer(dt, inp) {
    const p = this.p, w = this.world; if (p.hop) { MV.hopping(this, dt); this.enter(); return; }
    if (p.trip > 0) { p.trip = Math.max(0, p.trip - dt); p.fall = p.trip > 0 ? smooth(0, 0.45, p.trip) * (1 - smooth(0.95, 1.1, p.trip)) : 0; inp = IDLE; } p.sneak = inp.sneak; p.crouchA += clamp((inp.sneak ? 1 : 0) - p.crouchA, -dt * 6, dt * 6);
    const m = Math.min(1, Math.hypot(inp.mx, inp.my)); if (p.stam <= 1) p.winded = true; if (p.stam > 28) p.winded = false; const mdir = Math.atan2(inp.my, inp.mx), stance = !!inp.aim, off = m > 0.15 ? Math.abs(angDiff(mdir, p.a)) : 0, run = inp.run && m > 0.5 && !p.winded && !inp.sneak && !p.act && !p.drag && !stance && !p.swing && MD.level(this, 'heavy') < 3;
    let sp = inp.sneak ? 1.2 : run ? 4.3 : 2.15; const M = MD.mods(this); sp *= M.sp; if (p.reload > 0) sp *= 0.6; if (p.drag) sp *= 0.45; if (p.swing) sp *= p.swing.t < p.swing.T * 0.6 ? 0.22 : 0.5;
    // 겨눈 채로는 천천히, 옆걸음과 뒷걸음은 더 느리다. 평소에는 몸이 돌아선 뒤에야 속도가 붙는다
    sp *= stance ? 0.74 * (1 - 0.3 * smooth(0.7, 2.4, off)) : 1 - 0.78 * smooth(0.6, 2.2, off); if (p.grab) sp = 0; if (p.act) sp *= p.act.move ? 0.55 : 1; if (p.food <= 0 || p.water <= 0) sp *= 0.9;
    if (p.act && !p.act.move && m > 0.3) { this.cancelAct(); }
    // 다리로 밀어서 속도를 내고 줄인다: 걷기 0.2초, 달리기 0.45초
    { const ax = inp.mx * sp - p.vx, ay = inp.my * sp - p.vy, q = Math.hypot(ax, ay), acc = (m > 0.1 ? (run ? 9.5 : 11) : 13) * dt, k = q > acc ? acc / q : 1, c = Math.cos(p.a), s = Math.sin(p.a), fx = ax * k / dt / 10, fy = ay * k / dt / 10, l = 1 - Math.exp(-dt * 7); p.vx += ax * k; p.vy += ay * k; p.leanF += (clamp(fx * c + fy * s, -1, 1) - p.leanF) * l; p.leanS += (clamp(fy * c - fx * s + p.av * p.speed * 0.045, -1, 1) - p.leanS) * l; } p.kx *= Math.exp(-dt * 8); p.ky *= Math.exp(-dt * 8);
    const ox = p.x, oy = p.y; p.x += (p.vx + p.kx) * dt; p.y += (p.vy + p.ky) * dt; w.collide(p, PR); const moved = Math.hypot(p.x - ox, p.y - oy); this.stats.dist += moved; p.speed = lerp(p.speed, moved / dt, 1 - Math.exp(-dt * 26)); p.go += (smooth(0.06, 0.4, p.speed) - p.go) * (1 - Math.exp(-dt * (p.speed > 0.4 ? 12 : 7))); stride(p, p.x - ox, p.y - oy, dt);
    // 바라보는 방향
    p.aiming = stance; let want = null; if (stance) want = Math.atan2(inp.aim.y - p.y, inp.aim.x - p.x); else if (m > 0.15) want = mdir; const push = p.shoveT > 0.1 && p.shoveA != null; if (push) want = p.shoveA; if (p.grab) want = Math.atan2(p.grab.y - p.y, p.grab.x - p.x); 
    // 몸은 정해진 빠르기로만 돈다. 겨눌 때는 고개와 어깨가 먼저 가고 발이 뒤따른다. 휘두르기 시작하면 방향을 바꿀 수 없다
    const dif = want === null ? 0 : angDiff(want, p.a), wind = p.swing ? (p.swing.t < p.swing.T * 0.28 ? 2.5 : 0) : push ? 14 : stance ? 6.5 : run ? 6 : 8.5; if (want !== null || p.av) { p.av += clamp(clamp(dif * 10, -wind, wind) - p.av, -dt * 60, dt * 60); if (p.swing && !wind) p.av = 0; const da = p.av * dt; p.a += dif && Math.abs(da) > Math.abs(dif) && da * dif > 0 ? dif : da; }
    { const l = 1 - Math.exp(-dt * 11), e = inp.look ? angDiff(Math.atan2(inp.look.y - p.y, inp.look.x - p.x), p.a) : 0; p.twist += ((stance && !p.swing ? clamp(dif, -0.8, 0.8) : 0) - p.twist) * l; p.look += ((stance || p.swing || Math.abs(e) > 2 || run ? 0 : clamp(e, -0.9, 0.9)) - p.look) * l * 0.5; p.stance += clamp((stance && this.weaponDef().kind !== 'gun' || p.swing ? 1 : 0) - p.stance, -dt * 4.5, dt * 6); const tn = p.speed < 0.5 && Math.abs(p.av) > 1; p.turnK += ((tn ? 1 : 0) - p.turnK) * l; p.turn += Math.abs(p.av) * dt * 2.2; }
    // 발소리: 보폭마다 소음
    const ph = p.phase; p.gait += ((run ? 2.35 : inp.sneak ? 4.2 : lerp(6.5, 3.9, clamp((sp - 0.4) / 1.6, 0, 1))) - p.gait) * Math.min(1, dt * 4); p.phase += p.speed * dt * p.gait; if (Math.floor(ph / Math.PI) !== Math.floor(p.phase / Math.PI) && p.speed > 0.4) { const kind = p.speed > 3 ? 'run' : inp.sneak || p.speed < 1.4 ? 'sneak' : 'walk'; if (kind === 'run' && this.inB < 0) this.dust(p); this.sfx(this.inB >= 0 ? 'stepin' : w.isRoad(p.x, p.y) ? 'stepout' : 'stepgrass', p.x, p.y, { run: 1, walk: 0.5, sneak: 0.18 }[kind]); this.noise(p.x, p.y, NOISE[kind] * (1 - 0.07 * LP.perk(this, 'foot')) * CH.steps(this), kind === 'run' ? 0.4 : 0.16); }
    const rest = M.rest; if (run && p.speed > 2.5) p.stam = Math.max(0, p.stam - dt * 9 * (1 - 0.07 * LP.perk(this, 'lung')) * M.use); else if (!p.swing) p.stam = Math.min(100, p.stam + dt * (m > 0.2 ? 7 : 14) * rest);
    if (p.swing) { p.swing.t += dt; if (!p.swing.gone && p.swing.t > p.swing.T * 0.33) { p.swing.gone = true; this.sfx('swing', p.x, p.y, p.swing.d.two ? 1 : 0.7); } if (!p.swing.hit && p.swing.t > p.swing.T * HIT) { p.swing.hit = true; this.melee(p.swing.d); } if (p.swing && p.swing.t >= p.swing.T) p.swing = null; }
    if (p.reload > 0 && (p.reload -= dt) <= 0) { const d = this.weaponDef(); p.reload = 0; if (d.kind === 'gun') { const n = Math.min(d.mag - p.weapon.mag, this.count(d.ammo)); this.take(d.ammo, n); p.weapon.mag += n; this.emit('inv'); } }
    if (p.act) { const a = p.act; a.t += dt; a.tick?.(a); if (a.t >= a.T) { p.act = null; a.done(); this.emit('act'); } }
    // 누르면 잠깐 기억해 두었다가, 몸이 그쪽을 향하고 앞 동작이 끝나면 휘두른다
    p.atkQ = inp.attack && !p.held ? 0.32 : inp.attack ? Math.max(p.atkQ, dt * 2) : p.atkQ - dt; p.held = !!inp.attack; if (p.atkQ > 0 && !p.swing && p.gunCd <= 0 && (p.grab || !stance || Math.abs(dif) < (this.weaponDef().kind === 'gun' ? 0.1 : 0.4))) { p.atkQ = 0; this.attack(); }
    this.enter(); ZB.haul(this, dt); CH.train(this, dt, run);
  }
  /** 지금 있는 건물 */
  enter() {
    const p = this.p, w = this.world, b = w.buildingAt(p.x, p.y); if (b !== this.inB) { this.inB = b; if (b >= 0) { this.known.add('enter'); TW.trip(this, b); if (!this.visited.has(b)) { this.visited.add(b); this.emit('place', w.buildings[b]); } } }
  }

  // ── 좀비 ──
  updateZombies(dt) {
    const p = this.p, w = this.world, night = this.night, list = this.zombies; this.flowT -= dt; const wantFlow = list.some((z) => z.st === 'chase' || z.st === 'bash' || z.st === 'investigate' || z.st === 'horde');
    if (wantFlow && !p.dead && (!this.flow || this.flowT <= 0)) { this.flow = w.flow(p.x, p.y); this.flowT = 0.45; }
    const sightR = p.dead ? 0 : (night ? (p.flash ? 15 : 7.5) : 11.5) * (p.sneak ? 0.55 : 1) * (this.foggy() ? 0.7 : 1) * (1 - this.rain * 0.15), rage = night ? 1.28 : 1;
    for (let i = 0; i < list.length; i++) {
      const z = list[i]; const dx = p.x - z.x, dy = p.y - z.y, d = Math.hypot(dx, dy), far = d > 45; z.hit = Math.max(0, z.hit - dt * 6); z.cd -= dt; z.kx *= Math.exp(-dt * 7); z.ky *= Math.exp(-dt * 7);
      // 맞으면 밀린 만큼 뒷걸음질로 비틀거린다. 넘어지면 일어날 때까지 아무것도 못 한다
      if (z.hop && (z.stun > 0 || z.down > 0)) ZB.unhop(this, z); if (z.hop) { ZB.hopping(this, z, dt); continue; }
      if (z.stun > 0 || z.down > 0) { const ox = z.x, oy = z.y; z.stun -= dt; if (z.down > 0) { z.down -= dt; z.stun = Math.min(z.stun, z.down); } z.vx = z.vy = 0; z.x += z.kx * dt; z.y += z.ky * dt; w.collide(z, ZR); const q = Math.hypot(z.x - ox, z.y - oy); z.speed = q / dt; z.phase += q * z.gait; stride(z, z.x - ox, z.y - oy, dt); z.go += (smooth(0.1, 0.5, z.speed) - z.go) * Math.min(1, dt * 14); continue; }
      // 시야: 정면 약 125도, 아주 가까우면 기척으로 안다
      let sees = false; if (!p.dead && d < sightR * ZB.eye(z) && (z.st === 'chase' || d < (p.sneak ? 0.9 : 1.5) || Math.abs(angDiff(Math.atan2(dy, dx), z.a)) < 1.1)) sees = w.los(z.x, z.y, p.x, p.y, p.sneak && d > 1.5); // 몸을 낮추면 담과 창턱이 가려 준다
      if (sees) { z.alert += dt * (2.6 - d * 0.12) * (night ? 1.4 : 1); z.lost = 6; z.lx = p.x; z.ly = p.y; if (z.alert > 0.45 && z.st !== 'chase') { z.wake = z.wake === 'noise' && z.st === 'investigate' ? 'noise' : z.horde ? 'horde' : 'sight'; this.aggro(z); } } else { z.alert = Math.max(0, z.alert - dt * 0.4); z.lost -= dt; }
      let gx = null, gy, sp = 0; const st = z.st;
      if (p.dead && (st === 'chase' || st === 'bash')) z.st = 'wander';
      if (st === 'idle') { z.t -= dt; if (z.t <= 0) { z.st = 'wander'; z.t = this.r.range(2, 6); ZB.roam(this, z); } } else if (st === 'wander') { gx = z.tx; gy = z.ty; sp = 0.55; z.t -= dt; if (z.t <= 0 || Math.hypot(gx - z.x, gy - z.y) < 0.4) { z.st = 'idle'; z.t = this.r.range(1.5, 7); } } else if (st === 'patrol') { const q = z.patrol[z.pi % z.patrol.length]; gx = q[0] + z.ox; gy = q[1] + z.oy; sp = 1.05; if (Math.hypot(gx - z.x, gy - z.y) < 1.2) { z.pi++; if (z.pi >= z.patrol.length) { z.st = 'wander'; z.patrol = null; z.t = 5; } } } else if (st === 'investigate') { gx = z.tx; gy = z.ty; sp = z.spd * 0.72 * rage; if (Math.hypot(gx - z.x, gy - z.y) < 0.8 || z.lost <= 0 || z.stuck > 0.4) { const o = ZB.wantsKnock(this, z); if (o) { z.st = 'knock'; z.door = o; z.t = this.r.range(6, 11); continue; } } if (Math.hypot(gx - z.x, gy - z.y) < 0.8 || z.lost <= 0) { z.st = 'idle'; z.t = this.r.range(2, 5); z.alert = 0; } } else if (st === 'horde') { gx = p.x; gy = p.y; sp = z.spd * 0.85 * rage; if (z.lost < -70) { z.st = 'wander'; z.t = 4; } } else if (st === 'chase' || st === 'bash') { if (z.lost <= 0 && !z.horde) { z.st = 'investigate'; z.tx = z.lx ?? z.x; z.ty = z.ly ?? z.y; z.lost = 7; z.wake = null; } gx = p.x; gy = p.y; sp = z.spd * rage; }
      if (z.st === 'knock') { z.atkT = Math.max(0, z.atkT - dt); ZB.knock(this, z, dt); continue; }
      // 공격: 팔을 드는 예고 동작(0.5초) 뒤에만 판정한다
      if (z.atkT > 0) { z.atkT -= dt; z.speed = z.vx = z.vy = 0; z.go += -z.go * Math.min(1, dt * 7); z.a = angLerp(z.a, Math.atan2(dy, dx), dt * 5); if (z.atkT <= z.atkW * 0.25 && !z.struck) { z.struck = true; if (d < 1.02 && w.los(z.x, z.y, p.x, p.y, 2)) this.hurtPlayer((z.k === 'brute' ? 13 : z.weak ? 5 : 8) + this.r() * 5 + (night ? 2 : 0), z); } continue; }
      if (st === 'chase' && d < 0.9 && z.cd <= 0 && !p.dead && w.los(z.x, z.y, p.x, p.y, 2)) { z.atkW = z.atkT = night ? 0.52 : 0.6; z.struck = false; z.cd = 1.25; this.sfx('zattack', z.x, z.y); continue; }
      let vx = 0, vy = 0;
      if (gx !== null && !(st === 'chase' && d < 0.62)) {
        let tx = gx, ty = gy; const toP = Math.hypot(gx - p.x, gy - p.y) < 6; z.path -= dt;
        if (z.path > 0 || !w.los(z.x, z.y, gx, gy, true)) {
          if (toP && this.flow && !far) { const n = w.next(this.flow, z.x, z.y); if (n) { const [X, Y, sx, sy] = n; tx = X + 0.5; ty = Y + 0.5; if (!(sx && sy)) { const door = w.door(sx ? 'v' : 'h', sx > 0 ? X : Math.floor(z.x), sy > 0 ? Y : Math.floor(z.y)); if (door && !door.open) { tx = door.cx; ty = door.cy; if (Math.hypot(tx - z.x, ty - z.y) < 0.75) { this.pound(z, door, dt, rage); continue; } } } } }
        }
        if (st !== 'wander' && st !== 'patrol') { const o = ZB.crossing(this, z, tx, ty, toP && st !== 'investigate'); if (o === true) continue; if (o) { this.pound(z, o, dt, rage); continue; } }
        if (z.st === 'bash') z.st = 'chase';
        const q = Math.hypot(tx - z.x, ty - z.y) || 1; vx = ((tx - z.x) / q) * sp; vy = ((ty - z.y) / q) * sp;
        // 몸을 먼저 돌리고, 보는 쪽으로 무게를 실어 나아간다. 갑자기 방향을 꺾지 못한다
        const to = Math.atan2(vy, vx), dif = angDiff(to, z.a), fast = z.spd > 2.6; z.a += clamp(dif * 6, -(fast ? 6 : st === 'chase' ? 4 : 2.6), fast ? 6 : st === 'chase' ? 4 : 2.6) * dt; const f = 0.3 + 0.7 * smooth(-0.2, 0.8, Math.cos(dif)); vx *= f; vy *= f;
      }
      const gvx = vx, gvy = vy; // 가려는 속도. 아래에서 더하는 밀어내기와 구분한다
      // 서로 겹치지 않게. 좁은 문에 여럿이 끼어 오래 못 나가면 비집고 지나간다
      const push = z.path > 5 ? 1.5 : 6; if (!far) for (let j = 0; j < list.length; j++) { if (j === i) continue; const o = list[j], ax = z.x - o.x, ay = z.y - o.y; if (Math.abs(ax) > 0.55 || Math.abs(ay) > 0.55) continue; const q = Math.hypot(ax, ay) || 0.01; if (q < 0.55) { vx += (ax / q) * (0.55 - q) * push; vy += (ay / q) * (0.55 - q) * push; } }
      if (!p.dead && d < 0.5) { vx -= (dx / (d || 1)) * 1.5; vy -= (dy / (d || 1)) * 1.5; }
      { const l = 1 - Math.exp(-dt * 7); z.vx += (gvx - z.vx) * l; z.vy += (gvy - z.vy) * l; }
      const lurch = z.spd > 2.6 ? 0.95 + 0.15 * Math.sin(z.phase * 2 + 0.5) : 0.8 + 0.36 * Math.sin(z.phase * 2 + 0.5), ox = z.x, oy = z.y; z.x += (z.vx * lurch + vx - gvx + z.kx) * dt; z.y += (z.vy * lurch + vy - gvy + z.ky) * dt; if (vx || vy || z.vx || z.kx) w.collide(z, ZR);
      const mv = Math.hypot(z.x - ox, z.y - oy) / dt; z.speed = lerp(z.speed, mv, 0.2); z.gait += (lerp(6.6, 5.2, clamp((sp - 0.5) / 1.2, 0, 1)) - z.gait) * Math.min(1, dt * 6); z.phase += Math.min(mv, sp * 1.4 + 0.3) * dt * z.gait; stride(z, z.x - ox, z.y - oy, dt); z.go += (smooth(0.04, 0.3, z.speed) - z.go) * Math.min(1, dt * 8); if (sp && this.idle(z, sp, dt, gx === null ? 0 : Math.hypot(gx - z.x, gy - z.y))) z.stuck = 9; if (sp && (z.stuck === 9 || mv < sp * 0.25)) { z.stuck += dt; if (z.stuck > 0.5) { z.tries = z.path < -4 ? 1 : (z.tries ?? 0) + 1; z.path = Math.min(8, 1.6 * z.tries); z.stuck = 0; if (st === 'wander') z.t = 0; if (st === 'investigate' || st === 'patrol') { const a = this.r() * 6.28; z.kx += Math.cos(a) * 3; z.ky += Math.sin(a) * 3; } } } else z.stuck = 0;
      if (d < 22 && this.r() < dt * (z.st === 'chase' ? 0.3 : 0.05)) this.sfx(z.st === 'chase' ? 'growl' : 'groan', z.x, z.y);
    }
    // 붙잡힘: 버둥거려 떨쳐내지 않아도 2.6초 뒤 풀린다
    const g = p.grab; if (g && !p.dead) { if (Math.hypot(g.x - p.x, g.y - p.y) > 1.3 || (p.grabT = (p.grabT ?? 0) + dt) > 2.6) { p.grab = null; p.grabT = 0; g.cd = 1; } else { p.hp -= dt * 2.2; if (p.hp <= 0) this.die(this.lastHit?.how ?? 'front'); } } else p.grabT = 0;
  }
  /** 막아선 문이나 창문을 두드려 부순다 */
  pound(z, o, dt, rage) {
    const st = z.st; if (st !== 'bash') z.st = st === 'horde' || st === 'chase' || z.lost > 0 ? 'bash' : st; z.a = angLerp(z.a, Math.atan2(o.cy - z.y, o.cx - z.x), dt * 8); z.speed = 0; if (z.cd > 0) return;
    z.cd = this.r.range(0.85, 1.3); z.atkW = 0.45; z.atkT = 0.45; z.struck = true; this.hitDoor(o, (z.k === 'brute' ? 13 : z.weak ? 3 : 5) * rage); if (!z.horde) z.lost = Math.max(z.lost, z.st === 'bash' ? z.lost : 3);
  }
  /** 모서리에서 떨기만 하고 나아가지 못하는가: 1초마다 실제로 옮겨 간 거리를 본다 */
  idle(z, sp, dt, left) { z.ckT = (z.ckT ?? 0) + dt; if (z.ckT < 1) return false; const still = left > 1 && z.ckX !== undefined && Math.hypot(z.x - z.ckX, z.y - z.ckY) < sp * 0.25; z.ckT = 0; z.ckX = z.x; z.ckY = z.y; return still; }
  aggro(z) { const was = z.st; z.st = 'chase'; z.lost = 6; z.lx = this.p.x; z.ly = this.p.y; if (z.t > 100) z.t = 1; if (was !== 'bash') { this.sfx('alert', z.x, z.y); ZB.stir(this, z); } if (!this.known.has('seen')) { this.known.add('seen'); this.toast('들켰다! 공격하거나, 밀치거나, 문을 닫아라', 1); } }

  // ── 하루 흐름 ──
  foggy() { return this.fogDay === this.day; }
  red() { return this.day % 7 === 0 && this.hour > 17 || this.day % 7 === 1 && this.day > 1 && this.hour < 5.5; }
  dayFlow() {
    const h = this.hour, d = this.day, p = this.p;
    if (h >= 18.5 && h < 19 && this.warned < d) { this.warned = d; this.toast(d === 1 ? '해가 진다. 집으로 돌아가 문을 닫아라' : '해가 진다. 오늘 밤 무리가 온다', 1); this.sfx('bell'); }
    if (h >= 21.5 && this.hordeDay < d) { this.hordeDay = d; this.spawnHorde(d); }
    if (h >= 2 && h < 3 && d >= 4 && this.wave2 < d) { this.wave2 = d; this.spawnHorde(d, 0.6); }
    if (h >= 6 && h < 7 && this.popDay < d) { this.popDay = d; this.zombies = this.zombies.filter((z) => !(z.horde && Math.hypot(z.x - p.x, z.y - p.y) > 26)); for (const z of this.zombies) z.horde = false; const aim = Math.min(110, 58 + d * 6); for (let i = this.zombies.length; i < aim; i++) { const q = this.freeSpot((x, y) => Math.hypot(x - p.x, y - p.y) > 32 && this.world.buildingAt(x, y) < 0); if (q) this.zombie(...q, LP.special(this)); } this.toast(`${d}일차 아침. 살아남았다`); this.emit('save'); }
    const cyc = Math.floor(this.t / 5); if (cyc !== this.cyc) { this.cyc = cyc; const r = rng(this.seed + cyc * 77); r(); this.rainTo = r() < 0.24 && this.t > 14 ? 0.5 + r() * 0.5 : 0; this.fogTo = 0.25 + r() * 0.75; } this.rain += clamp(this.rainTo - this.rain, -0.0006, 0.0006); this.fogK += clamp((this.fogTo ?? 0.5) - this.fogK, -0.0005, 0.0005);
  }
  spawnHorde(d, k = 1) {
    const p = this.p, w = this.world;
    if (d === 1) { // 첫날 밤은 집을 뚫지 않는 약한 정찰 무리: 도로만 따라 지나간다
      const route = [[4, 81], [39, 81], [58, 81.2], [80, 81], [81, 60], [81, 39], [60, 39], [39, 39], [39, 6]]; for (let i = 0; i < 4; i++) { const ox = (i % 2) * 1.1 - 0.5, oy = (i >> 1) * 1.2 - 0.6; this.zombie(route[0][0] + ox, route[0][1] + oy, { hp: 34, weak: true, spd: 1.25, st: 'patrol', patrol: route, pi: 1, ox, oy }); } this.toast('멀리 도로에서 무리의 신음이 지나간다. 조용히 있어라', 1); this.sfx('horde', p.x + 12, p.y); return;
    }
    const n = Math.round(Math.min(38, 3 + d * 3.5) * k * (d % 7 === 0 ? 1.35 : 1)); let c = null; for (let i = 0; i < 80 && !c; i++) { const a = this.r() * 6.28, R = this.r.range(32, 42), x = p.x + Math.cos(a) * R, y = p.y + Math.sin(a) * R; if (x > 4 && y > 4 && x < W - 4 && y < H - 4 && w.buildingAt(x, y) < 0) c = [x, y]; } c ??= [39, 39];
    for (let i = 0; i < n; i++) { const q = this.freeSpot((x, y) => Math.hypot(x - c[0], y - c[1]) < 9 && w.buildingAt(x, y) < 0 && Math.hypot(x - p.x, y - p.y) > 20, 700); if (q) this.zombie(...q, { ...LP.special(this, d >= 8 && i < Math.min(3, d >> 3)), st: 'horde', horde: true, lost: 0, wake: 'horde' }); }
    this.toast(`무리가 몰려온다! (${n})`, 1); this.sfx('horde', c[0], c[1]);
  }

  // ── 빛 ──
  light() {
    const h = this.hour, n = this.nightK(), day = 1 - n, a = ((h - 6) / 13) * Math.PI, el = clamp(Math.sin(a), 0, 1), low = 1 - smooth(0.05, 0.6, el), ov = 1 - this.rain * 0.7, moon = [-0.35, 0.5, 0.79];
    const sd = [Math.cos(a) * 0.75, 0.45, 0.35 + el * 0.75], l = Math.hypot(...sd), dir = n > 0.55 ? moon : sd.map((v) => v / l), k = n > 0.55 ? 0 : (1 - n / 0.55) * ov;
    const mk = n > 0.55 ? (n - 0.55) / 0.45 : 0, sun = [1.42 * k + 0.1 * mk, lerp(1.24, 0.72, low) * k + 0.145 * mk, lerp(1.0, 0.36, low) * k + 0.215 * mk]; if (this.red() && mk) { sun[0] += 0.22 * mk; sun[2] *= 0.6;
    } return { dir, sun, night: n, amb: [lerp(0.03, 0.134, day), lerp(0.042, 0.174, day), lerp(0.066, 0.24, day)], ambIn: [lerp(0.05, 0.3, day), lerp(0.056, 0.28, day), lerp(0.082, 0.25, day)], fog: ((this.foggy() ? 0.55 : 0.2) + this.fogK * 0.32 + n * 0.02 + this.rain * 0.12), fogCol: [lerp(0.006, 0.12, day), lerp(0.008, 0.135, day), lerp(0.02, 0.148, day)], viewR: (lerp(19, 13, n) - (this.foggy() ? 4 : 0)) * (1 - this.tunnel() * 0.45) * MD.mods(this).view };
  }
  lights() {
    const p = this.p, n = this.nightK(), out = []; if (this.muzzle) out.push({ x: this.muzzle.x, y: this.muzzle.y, z: 1.5, r: 9, c: [3.4, 2.4, 1.1], d: -2 });
    const k = this.inB >= 0 ? 1.7 : 1 + n * 0.35; out.push({ x: p.x, y: p.y, z: 2.3, r: this.inB >= 0 ? 8 : 6, c: [(0.13 + n * 0.2) * k, (0.13 + n * 0.22) * k, (0.14 + n * 0.26) * k], d: -1 }); // 실내에서는 눈이 어둠에 익은 만큼 더 보인다
    for (const e of this.events) if (e.type === 'supply' && !e.box.searched) { const d = Math.hypot(e.x - p.x, e.y - p.y); if (d < 26) out.push({ x: e.x, y: e.y, z: 1.6, r: 7, c: [1.7 + 0.3 * Math.sin(this.now * 9), 0.2, 0.14], d }); }
    for (const f of [...this.world.fires, ...this.pyres]) { const d = Math.hypot(f.x - p.x, f.y - p.y); if (d < 26) { const k = 0.85 + 0.15 * Math.sin(this.now * 11 + f.x) * Math.sin(this.now * 7.3); out.push({ x: f.x, y: f.y, z: 1.3, r: 8.5, c: [2.6 * k, 1.1 * k, 0.3 * k], d, halo: 1.3 }); } }
    { const l = n > 0.15 && TW.roomLight(this); if (l) out.push({ ...l, c: [1.5 * n * l.f, 1.2 * n * l.f, 0.78 * n * l.f], d: 0, halo: 0.5 }); }
    if (n > 0.25 && TW.power(this)) for (const l of this.world.lamps) if (l.on) { const d = Math.hypot(l.x - p.x, l.y - p.y); if (d < 26) { const f = Math.sin(this.now * 23 + l.x) * Math.sin(this.now * 3.1 + l.y) > 0.72 ? 0.15 : 1; out.push({ x: l.x + l.dx * 1.25, y: l.y + l.dy * 1.25, z: 4.4, r: 10, c: [2.3 * f * n, 1.45 * f * n, 0.6 * f * n], d, halo: 1.5 }); } }
    return out.sort((a, b) => a.d - b.d);
  }

  // ── 목표 안내 ──
  static GOALS = [
    ['침대 옆 손전등과 거실의 방망이를 챙기자', (g) => g.count('flashlight') && g.known.has('pick') && (g.p.weapon || g.count('bat')), 0],
    ['집 안 가구를 수색해 붕대와 식량을 찾자', (g) => g.stats.loot >= 3, 0],
    ['골목의 좀비를 처리하자 — 뒤에서 조용히 접근', (g) => g.stats.kills >= 1],
    ['행복편의점에서 식량을 구하자', (g) => g.known.has('loot:conv'), 'conv'],
    ['판자와 못으로 집 문을 막자 (철물점·창고)', (g) => g.stats.boards >= 1, 'hardware'],
    ['침대에서 자며 첫 밤을 넘기자', (g) => g.day >= 2, 'home'],
    ['약국에서 항생제를 확보하자', (g) => g.known.has('loot:pharm'), 'pharm'],
    ['파출소에서 총과 탄약을 찾자', (g) => g.known.has('loot:police'), 'police'],
    ['버틸 수 있는 만큼 버텨라', () => false],
  ];
  objective() { while (Game.GOALS[this.goal][1](this)) { this.goal++; if (this.goal > 1) this.emit('goal'); } if (this.goal === Game.GOALS.length - 1) return LP.objective(this); const [text, , type] = Game.GOALS[this.goal]; let to = null; if (type === 'home') to = this.world.buildings[0]; else if (this.goal === 2) { const z = this.zombies.find((v) => v.first); if (z) to = { x: z.x, y: z.y, w: 0, h: 0 }; } else if (type) { let bd = 1e9; for (const b of this.world.buildings) if (b.type === type) { const d = Math.hypot(b.x - this.p.x, b.y - this.p.y); if (d < bd) { bd = d; to = b; } } } return { text, to: to && this.inB !== to.i ? { x: to.x + to.w / 2, y: to.y + to.h / 2 } : null }; }

  // ── 저장 ──
  save() {
    const p = this.p, f = (v) => Math.round(v * 100) / 100, keep = ['x', 'y', 'a', 'hp', 'food', 'water', 'stam', 'fatigue', 'bleed', 'bleedT', 'infect', 'bag', 'hot', 'flash', 'batt'], q = {}; for (const k of keep) q[k] = typeof p[k] === 'number' ? f(p[k]) : p[k];
    return { v: 1, lp: LP.dump(this), ch: CH.dump(this), tw: TW.dump(this), seed: this.seed, t: f(this.t), p: { ...q, ...WD.dump(p), ...MD.dump(p), inv: p.inv, wi: p.inv.indexOf(p.weapon) }, stats: this.stats, goal: this.goal, known: [...this.known], visited: [...this.visited], hd: this.hordeDay, w2: this.wave2, wd: this.warned, pd: this.popDay,
      box: this.world.containers.map((c) => (c.searched ? [1, c.items, c.sd ?? this.day] : c.re ? [0, c.items] : 0)), doors: this.world.doors.map((d) => [d.open ? 1 : 0, f(d.hp), d.boards, f(d.bhp), d.broken ? 1 : 0]), drops: this.drops.map((d) => ({ x: f(d.x), y: f(d.y), it: d.it })),
      wn: MV.dumpWins(this.world), z: this.zombies.map((z) => [f(z.x), f(z.y), f(z.a), f(z.hp), f(z.spd), z.v, f(z.seed), z.horde ? 1 : 0, z.first ? 1 : 0, z.weak ? 1 : 0, z.k ?? 0]), corpses: this.corpses.map((c) => ({ x: f(c.x), y: f(c.y), a: f(c.a), dir: c.dir, v: c.v, k: c.k, seed: c.seed, items: c.items, searched: c.searched })), decals: this.decals.slice(-60).map((d) => [f(d.x), f(d.y), d.z, f(d.a), f(d.s)]) };
  }
  load(s) {
    const p = this.p; CH.restore(this, s); Object.assign(p, s.p); WD.restore(p, s.p); MD.restore(p, s.p); if (p.bleed && s.p.bleedT === undefined) p.bleedT = BLEED_WINDOW; p.weapon = s.p.wi >= 0 ? p.inv[s.p.wi] : null; this.t = s.t; this.stats = { ...this.stats, ...s.stats }; this.goal = s.goal; this.known = new Set(s.known); this.visited = new Set(s.visited); this.hordeDay = s.hd; this.wave2 = s.w2; this.warned = s.wd; this.popDay = s.pd;
    s.box.forEach((b, i) => { if (b) Object.assign(this.world.containers[i], b[0] ? { searched: true, items: b[1], sd: b[2] ?? s.pd } : { items: b[1], re: 1 }); }); s.doors.forEach((d, i) => { const o = this.world.doors[i]; o.open = !!d[0]; o.hp = d[1]; o.boards = d[2]; o.bhp = d[3]; o.broken = !!d[4]; o.swing = d[0]; });
    MV.loadWins(this.world, s.wn); this.drops = s.drops; for (const z of s.z) this.zombie(z[0], z[1], { a: z[2], hp: z[3], spd: z[4], v: z[5], seed: z[6], horde: !!z[7], st: z[7] ? 'horde' : 'idle', first: !!z[8], weak: !!z[9], k: z[10] || undefined, t: z[8] ? 9999 : this.r() * 4 }); this.corpses = s.corpses.map((c) => ({ ...c, t: -9, time: 1.1, name: '시체', b: -1 })); this.decals = s.decals.map(([x, y, z, a, sz]) => ({ x, y, z, a, s: sz, o: 0.95 })); this.decalVer = 1; this.world.collide(p, PR); this.inB = this.world.buildingAt(p.x, p.y); LP.restore(this, s); TW.restore(this, s); if (!s.tw && this.base.rain) this.town.rw = 4; HM.place(this); FD.catchUp(this); this.world.collide(p, PR);
  }
}
/** 실제로 움직인 방향. 발을 어느 쪽으로 디딜지 정한다 */
function stride(e, dx, dy, dt) { const q = Math.hypot(dx, dy); if (q < dt * 0.05) return; const k = Math.min(1, dt * 14); e.mx += (dx / q - e.mx) * k; e.my += (dy / q - e.my) * k; }
export const IDLE = Object.freeze({ mx: 0, my: 0, run: false, sneak: false, aim: null, attack: false });
