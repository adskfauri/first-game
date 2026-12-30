// 동네 지도 데이터: 벽(타일 경계), 문, 가구, 상자, 차, 나무. 그리기와 무관한 순수 데이터라 Node 테스트가 직접 검사한다.
import { rng, clamp, lerp } from './util.js';
import { rollLoot, makeItem } from './items.js';

export const W = 120, H = 120;
export const WALL = 1, WINDOW = 2, DOOR = 3, FENCE = 4;
const T2 = 0.08; // 벽 두께 절반
export const ROADS = [36, 78]; // 도로 시작 좌표 (폭 6)
export const ROAD_W = 6;

// 가구: [폭, 깊이, 높이, 이름, 루팅표, 수색 시간]. rot 0은 정면이 +y, 1은 +x, 2는 -y, 3은 -x
export const FURN = {
  fridge: [0.8, 0.8, 1.8, '냉장고', 'fridge', 1.4],
  counter: [1, 0.62, 0.9, '찬장', 'kitchen', 1.5],
  sink: [1, 0.62, 0.9, '싱크대'],
  stove: [1, 0.62, 0.9, '가스레인지 서랍', 'kitchen', 1.3],
  wardrobe: [1, 0.6, 2, '옷장', 'clothes', 1.8],
  drawer: [0.9, 0.5, 0.9, '서랍장', 'drawer', 1.5],
  bed: [1.4, 2, 0.55, '침대'],
  sofa: [2, 0.9, 0.8, '소파'],
  tv: [1.3, 0.45, 1.1, 'TV장', 'living', 1.2],
  table: [1.4, 0.9, 0.75, '식탁'],
  bookshelf: [1, 0.4, 1.9, '책장', 'living', 1.4],
  toilet: [0.45, 0.65, 0.8, '변기'],
  bath: [0.8, 1.6, 0.6, '욕조'],
  medcab: [0.8, 0.42, 1.5, '욕실 수납장', 'bath', 1.3],
  shelf: [2, 0.7, 1.45, '진열대', 'store', 1.8],
  shelf3: [3, 0.7, 1.45, '진열대', 'store', 2],
  cooler: [2, 0.8, 2, '음료 냉장고', 'cooler', 1.6],
  checkout: [2, 0.7, 1, '계산대', 'register', 1.4],
  medshelf: [2, 0.5, 1.9, '약장', 'pharmacy', 1.8],
  desk: [1.4, 0.7, 0.78, '책상', 'drawer', 1.4],
  policedesk: [1.4, 0.7, 0.78, '경찰 책상', 'police', 1.5],
  locker: [1, 0.5, 1.9, '사물함', 'police', 1.7],
  gunlocker: [1, 0.55, 1.9, '무기 보관함', 'armory', 3],
  toolshelf: [2, 0.6, 1.9, '공구 선반', 'hardware', 1.9],
  lumber: [2.3, 1, 0.7, '목재 더미', 'lumber', 1.8],
  rack: [3, 1, 2.5, '창고 선반', 'crate', 2.2],
  crate: [0.95, 0.95, 0.9, '나무 상자', 'crate', 1.8],
  bench: [1.8, 0.5, 0.8, '벤치'],
  dumpster: [1.8, 1, 1.2, '쓰레기 수거함', 'trash', 1.5],
  vending: [0.95, 0.8, 1.9, '자판기', 'cooler', 2],
  car: [1.85, 4.3, 1.45, '버려진 차', 'car', 2],
  tent: [2, 2.4, 1.3, '텐트', 'camp', 2],
  barrel: [0.6, 0.6, 0.9, '드럼통'],
};

const house = (o) => ({ ext: 'brick', roof: 'gable', ...o });
const PLANS = {
  houseA: house({
    w: 9, h: 8,
    walls: [['h', 4, 0, 9, { 2: DOOR, 4: DOOR, 7: 0 }], ['v', 4, 0, 4], ['v', 6, 0, 4]],
    doors: ['s5', 'e5'], wins: ['n1', 'n7', 's1', 's2', 's7', 'e2', 'w2', 'w6'],
    floors: [[0, 0, 4, 4, 'wood'], [4, 0, 6, 4, 'tile'], [6, 0, 9, 4, 'tile'], [0, 4, 9, 8, 'wood']],
    furn: [['bed', 0.15, 0.15, 0], ['wardrobe', 1.9, 0.12, 0], ['drawer', 3, 0.12, 0], ['toilet', 4.2, 0.12, 0], ['bath', 5.1, 0.12, 0], ['medcab', 4.1, 1.35, 1],
      ['fridge', 6.12, 0.12, 0], ['counter', 6.96, 0.12, 0], ['sink', 7.96, 0.12, 0], ['stove', 8.3, 1.1, 3], ['sofa', 0.12, 5.1, 1], ['tv', 3.1, 7.45, 2], ['bookshelf', 1.4, 7.5, 2], ['table', 6.9, 6.1, 0]],
  }),
  houseB: house({
    w: 10, h: 7, ext: 'siding',
    walls: [['v', 4, 0, 7, { 2: DOOR, 5: DOOR }], ['h', 4, 0, 4]],
    doors: ['e3', 's7'], wins: ['n1', 'n6', 'n8', 's2', 's5', 'e1', 'e5', 'w1', 'w5'],
    floors: [[0, 0, 4, 4, 'wood'], [0, 4, 4, 7, 'tile'], [4, 0, 10, 7, 'wood']],
    furn: [['bed', 0.15, 0.15, 0], ['wardrobe', 2, 0.12, 0], ['drawer', 0.12, 3, 1], ['bath', 0.12, 4.12, 1], ['medcab', 2.1, 4.1, 0], ['toilet', 0.12, 6.1, 1],
      ['fridge', 4.15, 0.12, 0], ['counter', 5, 0.12, 0], ['stove', 6, 0.12, 0], ['sink', 7, 0.12, 0], ['table', 6.1, 2.5, 0], ['sofa', 4.2, 6, 2], ['tv', 8.05, 6.4, 2], ['bookshelf', 9.5, 5, 3]],
  }),
  houseC: house({
    w: 8, h: 9, ext: 'plaster',
    walls: [['h', 5, 0, 8, { 1: DOOR, 6: DOOR }], ['v', 4, 5, 9]],
    doors: ['e3', 'w4'], wins: ['n2', 'n5', 's1', 's6', 'e1', 'e7', 'w1', 'w7'],
    floors: [[0, 0, 8, 5, 'wood'], [0, 5, 4, 9, 'wood'], [4, 5, 8, 9, 'tile']],
    furn: [['fridge', 0.12, 0.12, 0], ['counter', 1, 0.12, 0], ['sink', 2, 0.12, 0], ['stove', 3, 0.12, 0], ['bookshelf', 6.3, 0.12, 0], ['sofa', 0.12, 2, 1], ['table', 4.1, 2.1, 0],
      ['bed', 0.15, 6.85, 0], ['drawer', 1.7, 8.4, 2], ['wardrobe', 3.3, 7.6, 3], ['medcab', 4.12, 6.2, 1], ['bath', 7.05, 7.2, 0], ['toilet', 6.2, 8.2, 2], ['crate', 4.15, 7.9, 0]],
  }),
  conv: {
    w: 10, h: 7, ext: 'tilewall', roof: 'flat',
    walls: [['v', 8, 0, 7, { 4: DOOR }]],
    doors: ['s2', 'e4'], wins: ['s1', 's3', 's4', 's5', 's6', 'w3', 'w4'],
    floors: [[0, 0, 8, 7, 'tile'], [8, 0, 10, 7, 'concrete']],
    furn: [['cooler', 0.12, 0.12, 0], ['cooler', 2.2, 0.12, 0], ['cooler', 4.3, 0.12, 0], ['shelf3', 3.6, 2.15, 0], ['shelf3', 3.6, 4.15, 0], ['checkout', 1.2, 2.5, 1], ['shelf', 5.2, 6.15, 2], ['crate', 8.15, 0.15, 0], ['crate', 8.15, 1.2, 0], ['crate', 8.95, 5.9, 0]],
  },
  pharm: {
    w: 8, h: 7, ext: 'tilewall', roof: 'flat',
    walls: [], doors: ['s3', 'w1'], wins: ['s1', 's2', 's5', 's6', 'e3', 'e4'],
    floors: [[0, 0, 8, 7, 'tile']],
    furn: [['medshelf', 1.1, 0.12, 0], ['medshelf', 3.2, 0.12, 0], ['medshelf', 5.3, 0.12, 0], ['checkout', 2.1, 2.2, 0], ['checkout', 4.1, 2.2, 0], ['bench', 0.12, 4.1, 1], ['medshelf', 5.1, 4.25, 0]],
  },
  police: {
    w: 11, h: 9, ext: 'plaster', roof: 'flat',
    walls: [['h', 5, 0, 11, { 2: DOOR, 8: DOOR }], ['v', 5, 0, 5]],
    doors: ['s5', 'w3'], wins: ['s2', 's8', 's9', 'n2', 'e7', 'w7'],
    floors: [[0, 0, 11, 5, 'concrete'], [0, 5, 11, 9, 'tile']],
    furn: [['policedesk', 0.9, 1.05, 0], ['policedesk', 3.05, 1.05, 0], ['locker', 2, 0.12, 0], ['bookshelf', 0.1, 3.95, 1], ['gunlocker', 5.3, 0.12, 0], ['gunlocker', 6.4, 0.12, 0], ['locker', 7.5, 0.12, 0], ['locker', 8.6, 0.12, 0], ['crate', 9.95, 2.1, 0], ['locker', 5.12, 3, 1],
      ['checkout', 3, 6.15, 0], ['policedesk', 0.6, 7.1, 0], ['bench', 10.4, 6.1, 3]],
  },
  hardware: {
    w: 10, h: 8, ext: 'brick', roof: 'flat',
    walls: [], doors: ['s4', 'e2'], wins: ['s1', 's2', 's6', 's7', 'e5'],
    floors: [[0, 0, 10, 8, 'concrete']],
    furn: [['toolshelf', 0.2, 0.12, 0], ['toolshelf', 2.4, 0.12, 0], ['toolshelf', 4.6, 0.12, 0], ['toolshelf', 6.8, 0.12, 0], ['toolshelf', 2.1, 2.2, 0], ['toolshelf', 2.1, 4.2, 0], ['lumber', 6.1, 2.05, 0], ['lumber', 6.1, 6.9, 0], ['checkout', 7.2, 4.2, 1]],
  },
  ware: {
    w: 14, h: 10, ext: 'metal', roof: 'flat',
    walls: [], doors: ['s3', 'e6', 'n12'], wins: ['w4', 's9', 's10'],
    floors: [[0, 0, 14, 10, 'concrete']],
    furn: [['rack', 1, 1, 0], ['rack', 4.2, 1, 0], ['rack', 7.4, 1, 0], ['rack', 1, 4, 0], ['rack', 4.2, 4, 0], ['rack', 7.4, 4, 0], ['crate', 6, 8, 0], ['crate', 7.02, 8, 0], ['lumber', 10.2, 8.9, 0], ['crate', 12.95, 8.9, 0], ['lumber', 0.12, 7, 1], ['crate', 12.95, 3, 0]],
  },
  rest: {
    w: 10, h: 8, ext: 'brick', roof: 'flat',
    walls: [['h', 3, 0, 10, { 8: DOOR }]],
    doors: ['s2', 'e2'], wins: ['s1', 's4', 's5', 's7', 's8', 'e5', 'w5'],
    floors: [[0, 0, 10, 3, 'tile'], [0, 3, 10, 8, 'wood']],
    furn: [['fridge', 0.12, 0.12, 0], ['fridge', 1, 0.12, 0], ['counter', 2, 0.12, 0], ['stove', 3, 0.12, 0], ['stove', 4, 0.12, 0], ['sink', 5, 0.12, 0], ['counter', 6, 0.12, 0], ['table', 1.1, 4.1, 0], ['table', 4.1, 4.1, 0], ['table', 4.1, 6.05, 0], ['table', 7.1, 6.05, 0], ['checkout', 0.12, 5.9, 1]],
  },
  wc: {
    w: 5, h: 4, ext: 'tilewall', roof: 'flat',
    walls: [], doors: ['e2'], wins: ['s1'],
    floors: [[0, 0, 5, 4, 'tile']],
    furn: [['toilet', 0.3, 0.12, 0], ['toilet', 1.3, 0.12, 0], ['toilet', 2.3, 0.12, 0], ['sink', 1.2, 3.3, 2], ['medcab', 3.3, 0.12, 0]],
  },
};
const SITES = [
  ['houseA', 50, 64, '우리 집', { home: true, ext: 'brick', tint: [0.42, 0.3, 0.25] }],
  ['conv', 64, 66, '행복편의점', { type: 'conv', sign: 0 }],
  ['houseB', 48, 48, '옆집', { tint: [0.46, 0.47, 0.43] }],
  ['houseC', 66, 47, '골목 끝 집', { tint: [0.5, 0.45, 0.36] }],
  ['pharm', 87, 66, '온누리약국', { type: 'pharm', sign: 1 }],
  ['rest', 102, 65, '할매국밥', { type: 'rest', sign: 2, tint: [0.4, 0.27, 0.22] }],
  ['houseB', 90, 48, '파란 지붕 집', { tint: [0.36, 0.42, 0.46] }],
  ['houseA', 104, 47, '언덕 집', { tint: [0.45, 0.36, 0.3] }],
  ['police', 88, 22, '마지막동 파출소', { type: 'police', sign: 3, tint: [0.5, 0.52, 0.52] }],
  ['houseC', 105, 8, '북쪽 외딴집', { tint: [0.42, 0.44, 0.4] }],
  ['houseB', 47, 23, '벽돌 이층집 터', { tint: [0.44, 0.4, 0.34] }],
  ['houseC', 64, 22, '담쟁이 집', { tint: [0.38, 0.42, 0.33] }],
  ['houseA', 52, 6, '폐가', { tint: [0.34, 0.3, 0.27] }],
  ['ware', 7, 7, '물류창고', { type: 'ware', sign: 5, tint: [0.34, 0.38, 0.4] }],
  ['houseB', 21, 25, '공장 사택', { tint: [0.42, 0.42, 0.4] }],
  ['wc', 7, 48, '공원 화장실', { type: 'park', tint: [0.46, 0.5, 0.48] }],
  ['hardware', 22, 88, '튼튼철물', { type: 'hardware', sign: 4, signSide: 'e', tint: [0.4, 0.32, 0.27] }],
  ['houseC', 7, 90, '과수원 집', { tint: [0.46, 0.41, 0.32] }],
  ['ware', 8, 106, '낡은 창고', { type: 'ware', tint: [0.42, 0.33, 0.27] }],
  ['houseA', 50, 90, '남쪽 붉은 집', { tint: [0.46, 0.28, 0.23] }],
  ['houseB', 64, 89, '흰 집', { tint: [0.52, 0.52, 0.48] }],
  ['houseC', 52, 107, '막다른 집', { tint: [0.4, 0.38, 0.35] }],
  ['conv', 90, 91, '24시마트', { type: 'conv', sign: 6 }],
];
// [x, y, rot, 색번호, 불탄 차]
const CARS = [
  [58.6, 78.7, 1, 0], [45, 81.7, 1, 1], [37, 60, 0, 2], [39.6, 46.5, 0, 3], [70, 79, 1, 4, 1], [79, 68, 0, 5], [81.6, 55, 0, 1], [95, 79, 1, 2], [104, 81.8, 1, 3],
  [79.2, 26, 0, 0, 1], [60, 37.2, 1, 5], [92, 39.6, 1, 4], [22, 37, 1, 1], [37.2, 14, 0, 4], [39.8, 94, 0, 0], [18, 79.2, 1, 3], [81.5, 96, 0, 2], [61, 61.4, 1, 3], [101, 27, 0, 5], [88, 59.5, 1, 0],
];

export const VISUAL_SEED = 77123;

export class World {
  constructor(seed) {
    this.seed = seed;
    this.wallN = new Uint8Array((W + 1) * (H + 1));
    this.wallW = new Uint8Array((W + 1) * (H + 1));
    this.blocked = new Uint8Array(W * H);
    this.bid = new Int16Array(W * H).fill(-1);
    this.buildings = []; this.doors = []; this.furniture = []; this.containers = [];
    this.trees = []; this.lamps = []; this.fences = []; this.fires = [];
    this.doorAt = new Map();
    this.buckets = Array.from({ length: W * H }, () => []);
    this.build();
    this.findWins(); this.findHops(); this.fillLoot(seed); this.seal();
  }
  e(x, y) { return y * (W + 1) + x; }
  inside(x, y) { return x >= 0 && y >= 0 && x < W && y < H; }
  buildingAt(x, y) { x |= 0; y |= 0; return this.inside(x, y) ? this.bid[y * W + x] : -1; }
  isRoad(x, y) { return ROADS.some((r) => (x >= r && x < r + ROAD_W) || (y >= r && y < r + ROAD_W)); }

  build() {
    for (const [plan, x, y, name, opt] of SITES) this.addBuilding(PLANS[plan], x, y, name, opt);
    CARS.forEach(([x, y, r, c, burnt]) => { this.addFurn('car', x, y, r, -1, { color: c, burnt: !!burnt }); });
    // 공원·골목 소품
    for (const [x, y, r] of [[14, 60, 0], [22, 60, 0], [18, 54, 2], [18, 66, 0], [47, 60, 1], [98, 70, 1]]) this.addFurn('bench', x, y, r, -1);
    for (const [x, y] of [[61.5, 65], [75.5, 70], [99.2, 66], [100.4, 90.3], [33, 90], [21.8, 10]]) this.addFurn('dumpster', x, y, 1, -1);
    for (const [x, y, r] of [[13, 48.2, 0], [75, 66.5, 1], [86, 33, 1]]) this.addFurn('vending', x, y, r, -1);
    for (const [x, y, r] of [[26, 70, 0], [100, 106, 0], [106, 101, 1], [94, 110, 0]]) this.addFurn('tent', x, y, r, -1);
    for (const [x, y] of [[29.5, 70], [103, 105], [73, 82.5], [83, 40]]) { const f = this.addFurn('barrel', x, y, 0, -1, { fire: true }); this.fires.push({ x: f.cx, y: f.cy }); }
    for (const [x, y] of [[22, 14], [22, 15.2], [104, 109], [85.5, 34.5]]) this.addFurn('crate', x, y, 0, -1);
    // 낮은 담장: 뒷마당 경계 (집을 가두지 않도록 한 면만)
    for (const [d, a, b0, b1] of [['v', 46, 62, 74], ['h', 45, 47, 60], ['v', 86, 46, 57], ['h', 20, 46, 60], ['h', 104, 48, 62], ['v', 5, 88, 100]]) {
      for (let i = b0; i < b1; i++) { if (d === 'h') this.wallN[this.e(i, a)] = FENCE; else this.wallW[this.e(a, i)] = FENCE; }
      this.fences.push([d, a, b0, b1]);
    }
    // 가로등
    for (const r of ROADS) for (let i = 8; i < W; i += 14) {
      if (!this.isRoad(i, 0)) this.lamps.push({ x: i, y: r - 0.6, dx: 0, dy: 1 });
      if (!this.isRoad(0, i)) this.lamps.push({ x: r - 0.6, y: i, dx: 1, dy: 0 });
    }
    this.lamps.forEach((l, i) => { l.on = i % 4 === 1; this.solid(l.x - 0.08, l.y - 0.08, l.x + 0.08, l.y + 0.08); });
    // 나무: 배치는 항상 같다
    const r = rng(VISUAL_SEED);
    const tree = (x, y, big) => {
      if (this.isRoad(x - 1.6, y) || this.isRoad(x + 1.6, y) || this.isRoad(x, y - 1.6) || this.isRoad(x, y + 1.6)) return;
      for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const X = (x | 0) + i, Y = (y | 0) + j; if (this.inside(X, Y) && (this.bid[Y * W + X] >= 0 || (this.blocked[Y * W + X] && Math.abs(i) < 2 && Math.abs(j) < 2))) return; }
      for (const d of this.doors) if (d.ext && Math.hypot(d.cx - x, d.cy - y) < 4) return;
      x = (x | 0) + 0.5; y = (y | 0) + 0.5;
      this.trees.push({ x, y, s: big ? r.range(0.95, 1.4) : r.range(0.6, 0.95), kind: r() < 0.35 ? 'pine' : 'bare', a: r() * 6.28 });
      this.solid(x - 0.2, y - 0.2, x + 0.2, y + 0.2); this.blocked[(y | 0) * W + (x | 0)] = 1;
    };
    for (let i = 0; i < 34; i++) tree(r.range(4, 33), r.range(45, 75), true);
    for (let i = 0; i < 46; i++) tree(r.range(86, 117), r.range(100, 117), true);
    for (let i = 0; i < 120; i++) tree(r.range(3, 117), r.range(3, 117), r() < 0.4);
    for (let i = 1; i < W; i += 2) { tree(i, 1, true); tree(i, H - 1.5, true); tree(1, i, true); tree(W - 1.5, i, true); }
    const h = this.buildings[0];
    // 첫 좀비: 집 현관과 편의점 사이 골목 입구, 등을 돌리고 서 있다
    this.firstZombie = { x: 62, y: 75.4, a: 0.2 };
    this.spawn = { x: h.x + 2.6, y: h.y + 2.4 };
  }

  solid(x0, y0, x1, y1, tall = false) {
    const s = { x0, y0, x1, y1, tall };
    for (let j = Math.floor(y0 - 0.5); j <= y1 + 0.5; j++) for (let i = Math.floor(x0 - 0.5); i <= x1 + 0.5; i++) if (this.inside(i, j)) this.buckets[j * W + i].push(s);
    return s;
  }
  unsolid(s) { for (const b of this.buckets) { const i = b.indexOf(s); if (i >= 0) b.splice(i, 1); } }
  addFurn(kind, x, y, rot, b, extra = {}) {
    const [fw, fd, fh, name, table, time] = FURN[kind];
    const w = rot % 2 ? fd : fw, d = rot % 2 ? fw : fd;
    const f = { kind, x, y, w, d, h: fh, rot, b, cx: x + w / 2, cy: y + d / 2, name, ...extra };
    this.furniture.push(f);
    this.solid(x, y, x + w, y + d, fh > 1.3);
    for (let j = Math.floor(y); j < y + d; j++) for (let i = Math.floor(x); i < x + w; i++) {
      const ox = Math.min(x + w, i + 1) - Math.max(x, i), oy = Math.min(y + d, j + 1) - Math.max(y, j);
      if (ox > 0.2 && oy > 0.2 && this.inside(i, j)) this.blocked[j * W + i] = 1;
    }
    if (table) {
      const front = [[0, 1], [1, 0], [0, -1], [-1, 0]][rot];
      f.container = this.containers.length;
      this.containers.push({ i: this.containers.length, x: f.cx, y: f.cy, f, front, name, table, time, b, items: [], searched: false });
    }
    return f;
  }
  addBuilding(p, x, y, name, opt) {
    const b = { i: this.buildings.length, x, y, w: p.w, h: p.h, name, type: 'house', ext: p.ext, roof: p.roof, floors: p.floors, tint: [0.5, 0.5, 0.47], ...opt };
    this.buildings.push(b);
    for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) this.bid[(y + j) * W + x + i] = b.i;
    for (let i = 0; i < p.w; i++) { this.wallN[this.e(x + i, y)] = WALL; this.wallN[this.e(x + i, y + p.h)] = WALL; }
    for (let j = 0; j < p.h; j++) { this.wallW[this.e(x, y + j)] = WALL; this.wallW[this.e(x + p.w, y + j)] = WALL; }
    const side = (s, v, ext) => {
      const n = +s.slice(1);
      const [d, X, Y] = { n: ['h', x + n, y], s: ['h', x + n, y + p.h], w: ['v', x, y + n], e: ['v', x + p.w, y + n] }[s[0]];
      this.edge(d, X, Y, v, b.i, ext, s[0]);
    };
    p.wins.forEach((s) => side(s, WINDOW));
    p.doors.forEach((s) => side(s, DOOR, true));
    for (const [d, a, from, to, holes = {}] of p.walls) for (let i = from; i < to; i++) {
      const v = holes[i] ?? WALL;
      if (d === 'h') this.edge('h', x + i, y + a, v, b.i, false); else this.edge('v', x + a, y + i, v, b.i, false);
    }
    p.furn.forEach(([k, fx, fy, r]) => this.addFurn(k, x + fx, y + fy, r, b.i));
  }
  edge(d, x, y, v, b, ext, side) {
    const arr = d === 'h' ? this.wallN : this.wallW, k = this.e(x, y);
    arr[k] = v;
    if (v !== DOOR) return;
    const door = { i: this.doors.length, d, x, y, b, ext: !!ext, side, cx: d === 'h' ? x + 0.5 : x, cy: d === 'h' ? y : y + 0.5, open: false, hp: ext ? 110 : 60, boards: 0, bhp: 0, swing: 0, shake: 0 };
    this.doors.push(door);
    this.doorAt.set((d === 'h' ? 'h' : 'v') + k, door);
  }
  door(d, x, y) { return this.doorAt.get((d === 'h' ? 'h' : 'v') + this.e(x, y)); }

  fillLoot(seed) {
    const r = rng(seed ^ 0x51ab);
    for (const c of this.containers) {
      let t = c.table;
      const bt = this.buildings[c.b]?.type;
      if (bt === 'conv' && t === 'crate') t = 'store';
      if (bt === 'police' && t === 'crate') t = 'armory';
      c.items = rollLoot(t, r);
    }
    // 시작 집은 첫날을 버틸 최소한을 보장한다
    const home = this.containers.filter((c) => c.b === 0);
    const put = (table, ...ids) => { const c = home.find((v) => v.table === table); if (c) for (const [id, n] of ids) if (!c.items.some((i) => i.id === id)) c.items.push(makeItem(id, n, r)); };
    put('kitchen', ['tuna', 1]); put('fridge', ['water', 2], ['apple', 1]); put('clothes', ['cloth', 3]); put('bath', ['bandage', 1]); put('drawer', ['nail', 4]); put('living', ['plank', 2], ['radio', 1]);
    // 바닥에 놓아 바로 보이게 하는 확정 아이템: 침대 옆 손전등, 거실 방망이
    const h = this.buildings[0];
    this.startDrops = [{ x: h.x + 2.9, y: h.y + 3.1, it: { id: 'flashlight', n: 1 } }, { x: h.x + 4.4, y: h.y + 5.6, it: { id: 'bat', n: 1, dur: 60 } }];
    // 파출소에는 권총 한 자루, 약국에는 항생제가 반드시 있다
    const need = (type, table, id, n) => { const cs = this.containers.filter((c) => this.buildings[c.b]?.type === type && c.table === table); if (cs.length && !cs.some((c) => c.items.some((i) => i.id === id))) r.pick(cs).items.push(makeItem(id, n, r)); };
    need('police', 'armory', 'pistol', 1); need('police', 'armory', 'ammo9', 12); need('pharm', 'pharmacy', 'antibiotic', 1); need('hardware', 'hardware', 'hammer', 1); need('hardware', 'hardware', 'nail', 12); need('hardware', 'hardware', 'genset', 1); need('hardware', 'hardware', 'fuel', 1);
  }

  // ── 통과 판정 ──
  /** 경계가 이동을 막는가 */
  solidEdge(d, x, y) {
    const v = d === 'h' ? this.wallN[this.e(x, y)] : this.wallW[this.e(x, y)];
    if (!v) return false;
    if (v === DOOR) return !this.door(d, x, y).open;
    return true;
  }
  /** 창문. 세워 둔 순서대로 번호가 붙고, 저장에는 처음과 달라진 것만 적는다. st 0 닫힘, 1 열림, 2 깨짐 */
  findWins() {
    const r = rng(this.seed ^ 0x77e1), rc = rng(this.seed ^ 0x2c19); this.wins = []; this.winAt = new Map();
    for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) for (const d of ['h', 'v']) { const k = this.e(x, y); if ((d === 'h' ? this.wallN : this.wallW)[k] !== WINDOW) continue; const q = r(), cx = d === 'h' ? x + 0.5 : x, cy = d === 'h' ? y : y + 0.5, a = this.buildingAt(cx - (d === 'v' ? 0.5 : 0), cy - (d === 'h' ? 0.5 : 0)), b = a >= 0 ? a : this.buildingAt(cx, cy), type = this.buildings[b].type, w = { i: this.wins.length, win: 1, d, x, y, b, cx, cy, sill: type !== 'house' && type !== 'ware' ? 0.55 : 0.95, st: b && q < 0.22 ? 2 : 0, hp: 25, boards: 0, bhp: 0, shake: 0, cur: !b || type === 'house' && rc() < 0.5 ? 1 : 0 }; this.wins.push(w); this.winAt.set(d + k, w); }
  }
  /** 양쪽에 설 자리가 있어 넘을 수 있는 담·창문인가. 가구나 나무에 막힌 곳은 처음부터 뺀다 */
  hoppable(d, x, y) { return this.hops.has(d + this.e(x, y)); }
  findHops() {
    this.hops = new Set(); const free = (X, Y) => this.inside(X, Y) && !this.blocked[(Y | 0) * W + (X | 0)] && !this.overlaps(X, Y, 0.27);
    for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) for (const d of ['h', 'v']) { const v = (d === 'h' ? this.wallN : this.wallW)[this.e(x, y)]; if (v !== FENCE && v !== WINDOW) continue; if ([-0.42, 0.42].every((s) => (d === 'h' ? free(x + 0.5, y + s) : free(x + s, y + 0.5)))) this.hops.add(d + this.e(x, y)); }
  }
  win(d, x, y) { return this.winAt.get(d + this.e(x, y)); }
  /** 손과 무기가 막히는가: 울타리 너머와 열린 창으로는 닿는다 */
  reachEdge(d, x, y) {
    const v = d === 'h' ? this.wallN[this.e(x, y)] : this.wallW[this.e(x, y)]; if (v === WINDOW) { const w = this.win(d, x, y); return !w.st || w.boards > 0; }
    return v !== FENCE && this.solidEdge(d, x, y);
  }
  /** 넘어갈 수 있는 경계(울타리, 열리거나 깨진 창)면 건너편에 설 자리. 막혔으면 null */
  over(d, x, y, px, py) {
    const v = d === 'h' ? this.wallN[this.e(x, y)] : this.wallW[this.e(x, y)]; if (v === WINDOW) { const w = this.win(d, x, y); if (!w.st || w.boards) return null; } else if (v !== FENCE) return null;
    const X = d === 'h' ? clamp(px, x + 0.3, x + 0.7) : x + (px < x ? 0.42 : -0.42), Y = d === 'h' ? y + (py < y ? 0.42 : -0.42) : clamp(py, y + 0.3, y + 0.7); return this.inside(X, Y) && !this.blocked[(Y | 0) * W + (X | 0)] && !this.overlaps(X, Y, 0.27) ? [X, Y] : null;
  }
  sightEdge(d, x, y) {
    const v = d === 'h' ? this.wallN[this.e(x, y)] : this.wallW[this.e(x, y)];
    if (v === WINDOW) { const w = this.win(d, x, y); return w.cur === 2 || w.boards >= 2; }
    return v === WALL || (v === DOOR && !this.door(d, x, y).open);
  }
  block(d, x, y, m) { return m === 2 ? this.reachEdge(d, x, y) : m ? this.solidEdge(d, x, y) : this.sightEdge(d, x, y); }
  /** (x,y)에서 (dx,dy) 방향으로 막히는 곳까지의 거리. move=true면 창문·담장도 막힘으로, 2면 손이 닿는지로 본다 */
  ray(x, y, dx, dy, max, move = false) {
    let ix = Math.floor(x), iy = Math.floor(y);
    const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1;
    const ddx = dx ? Math.abs(1 / dx) : 1e9, ddy = dy ? Math.abs(1 / dy) : 1e9;
    let tx = dx ? (dx > 0 ? ix + 1 - x : x - ix) * ddx : 1e9, ty = dy ? (dy > 0 ? iy + 1 - y : y - iy) * ddy : 1e9;
    for (;;) {
      const t = Math.min(tx, ty);
      if (t >= max) return max;
      if (tx < ty) {
        const ex = sx > 0 ? ix + 1 : ix;
        if (ex <= 0 || ex >= W || this.block('v', ex, iy, move)) return t;
        ix += sx; tx += ddx;
      } else {
        const ey = sy > 0 ? iy + 1 : iy;
        if (ey <= 0 || ey >= H || this.block('h', ix, ey, move)) return t;
        iy += sy; ty += ddy;
      }
    }
  }
  los(x0, y0, x1, y1, move = false) {
    const d = Math.hypot(x1 - x0, y1 - y0);
    return d < 0.05 || this.ray(x0, y0, (x1 - x0) / d, (y1 - y0) / d, d, move) >= d - 1e-6;
  }
  /** 원을 벽·가구 밖으로 밀어낸다 */
  collide(p, r) {
    for (let pass = 0; pass < 3; pass++) {
      let hit = false;
      const ix = Math.floor(p.x), iy = Math.floor(p.y);
      for (let j = iy - 1; j <= iy + 1; j++) for (let i = ix - 1; i <= ix + 1; i++) {
        if (i < 0 || j < 0 || i > W - 1 || j > H - 1) continue;
        if (this.solidEdge('h', i, j)) hit = push(p, r, i - T2, j - T2, i + 1 + T2, j + T2) || hit;
        if (this.solidEdge('v', i, j)) hit = push(p, r, i - T2, j - T2, i + T2, j + 1 + T2) || hit;
      }
      for (let i = ix - 1; i <= ix + 1; i++) if (iy + 2 <= H && i >= 0 && i < W && this.solidEdge('h', i, iy + 2)) hit = push(p, r, i - T2, iy + 2 - T2, i + 1 + T2, iy + 2 + T2) || hit;
      if (this.inside(ix, iy)) for (const s of this.buckets[iy * W + ix]) hit = push(p, r, s.x0, s.y0, s.x1, s.y1) || hit;
      if (!hit) break;
    }
    p.x = clamp(p.x, 0.6, W - 0.6); p.y = clamp(p.y, 0.6, H - 0.6);
  }
  /** 몸이 걸리지 않고 곧장 갈 수 있는가 (짧은 거리용) */
  clear(x0, y0, x1, y1) { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.2); for (let i = 1; i <= n; i++) if (this.overlaps(lerp(x0, x1, i / n), lerp(y0, y1, i / n), 0.22)) return false; return true; }
  overlaps(x, y, r) { const p = { x, y }; this.collide(p, r); return Math.hypot(p.x - x, p.y - y) > 0.01; }

  // ── 길찾기 ──
  /** 옆 칸으로 가는 비용. 막혔으면 0 */
  stepCost(x, y, dx, dy, walk = false) {
    const nx = x + dx, ny = y + dy;
    if (!this.inside(nx, ny) || this.blocked[ny * W + nx]) return 0;
    const d = dx ? 'v' : 'h', ex = dx > 0 ? nx : x, ey = dy > 0 ? ny : y;
    const v = d === 'h' ? this.wallN[this.e(ex, ey)] : this.wallW[this.e(ex, ey)];
    if (!v) return 1;
    if (v === FENCE || v === WINDOW) { if (walk || !this.hoppable(d, ex, ey)) return 0; const w = v === WINDOW && this.win(d, ex, ey); return !w ? 5 : w.boards ? 11 + w.boards * 6 : w.st ? 6 : 11; }
    if (v !== DOOR) return 0;
    const door = this.door(d, ex, ey);
    return door.open ? 1.2 : 7 + door.boards * 6;
  }
  /** 목표에서 모든 칸까지의 비용 지도 (좀비 추격용) */
  /** 차·울타리 사이에 갇혀 길이 닿지 않는 자리. 아무도 나타나지 않게 한다 */
  seal() {
    const seen = new Uint8Array(W * H), h = this.buildings[0], q = [(h.y + 2) * W + h.x + 2]; this.sealed = new Set(); seen[q[0]] = 1;
    for (const k of q) for (const [dx, dy] of N4) { const x = k % W, y = (k / W) | 0, n = k + dy * W + dx; if (this.inside(x + dx, y + dy) && !seen[n] && this.stepCost(x, y, dx, dy, true)) { seen[n] = 1; q.push(n); } }
    for (let k = 0; k < W * H; k++) if (!seen[k] && !this.blocked[k]) this.sealed.add(k);
  }
  flow(tx, ty, limit = 90) {
    const dist = (this._flow ??= new Float32Array(W * H)).fill(1e9);
    const buckets = (this._fb ??= []); while (buckets.length < limit + 40) buckets.push([]); for (const b of buckets) b.length = 0;
    tx = clamp(Math.floor(tx), 0, W - 1); ty = clamp(Math.floor(ty), 0, H - 1);
    dist[ty * W + tx] = 0; buckets[0].push(ty * W + tx);
    for (let c = 0; c < limit; c++) for (let q = 0; q < buckets[c].length; q++) {
      const k = buckets[c][q], x = k % W, y = (k / W) | 0, d0 = dist[k];
      if (Math.floor(d0) !== c) continue;
      for (const [dx, dy] of N4) {
        const X = x + dx, Y = y + dy;
        if (!this.inside(X, Y)) continue;
        // 시작 칸이 가구 위일 수 있으므로 나가는 방향은 도착 칸만 본다
        const cost = this.stepCost(x, y, dx, dy);
        if (!cost) continue;
        const nk = Y * W + X, nd = d0 + cost;
        if (nd < dist[nk] - 1e-4) { dist[nk] = nd; if (nd < limit) buckets[Math.floor(nd)].push(nk); }
      }
    }
    return dist;
  }
  /** 비용 지도에서 다음 칸 */
  next(dist, x, y) {
    const px = x, py = y; x = Math.floor(x); y = Math.floor(y);
    let best = dist[y * W + x], out = null;
    // 가구나 차가 걸친 칸에서는 칸 비용만 보면 물건을 뚫고 가려 한다. 실제로 곧장 닿는 옆 칸으로 먼저 빠져나온다
    if (this.blocked[y * W + x]) {
      best = 1e8; for (const [dx, dy] of N8) { const X = x + dx, Y = y + dy; if (!this.inside(X, Y) || this.blocked[Y * W + X] || dist[Y * W + X] >= best || !this.clear(px, py, X + 0.5, Y + 0.5)) continue; best = dist[Y * W + X]; out = [X, Y, dx, dy]; }
      if (out) return out; best = dist[y * W + x];
    }
    for (const [dx, dy] of N8) {
      const X = x + dx, Y = y + dy;
      if (!this.inside(X, Y)) continue;
      if (dx && dy) { if (this.stepCost(x, y, dx, 0) !== 1 || this.stepCost(x, y, 0, dy) !== 1 || this.stepCost(x + dx, y, 0, dy) !== 1 || this.stepCost(x, y + dy, dx, 0) !== 1) continue; } else if (!this.stepCost(x, y, dx, dy) && dist[Y * W + X] !== 0) continue;
      const d = dist[Y * W + X] + (dx && dy ? 0.2 : 0);
      if (d < best - 1e-4) { best = d; out = [X, Y, dx, dy]; }
    }
    return out;
  }
}
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const N8 = [...N4, [1, 1], [1, -1], [-1, 1], [-1, -1]];

function push(p, r, x0, y0, x1, y1) {
  const cx = clamp(p.x, x0, x1), cy = clamp(p.y, y0, y1);
  let dx = p.x - cx, dy = p.y - cy;
  const d2 = dx * dx + dy * dy;
  if (d2 >= r * r) return false;
  if (d2 > 1e-9) { const d = Math.sqrt(d2), k = (r - d) / d; p.x += dx * k; p.y += dy * k; return r - d > 1e-4; }
  const l = p.x - x0, R = x1 - p.x, t = p.y - y0, b = y1 - p.y, m = Math.min(l, R, t, b);
  if (m === l) p.x = x0 - r; else if (m === R) p.x = x1 + r; else if (m === t) p.y = y0 - r; else p.y = y1 + r;
  return true;
}
