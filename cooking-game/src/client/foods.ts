// 재료·접시·요리 3D 모델. 원점은 바닥 가운데, 한 칸 = 100, 지름은 대략 55.
import type { BufferGeometry } from 'three';
import { RECIPES } from '../shared/data.ts';
import { Geo, model, type V3 } from './geo.ts';

let g!: Geo;
const rot = (y: number): V3 => [0, y, 0];
const spots = (n: number, r: number, f: (x: number, z: number, i: number) => void, a0 = 0.5) => { for (let i = 0; i < n; i++) { const a = a0 + (i / n) * Math.PI * 2; f(Math.cos(a) * r, Math.sin(a) * r, i); } };

// ---- 조각 ----
const LEAF = ['#7ccf48', '#a5e066', '#c9f08f'];
/** 쭈글쭈글한 잎 */
const leaf = (x: number, y: number, z: number, s: number, ry: number, tilt = 0.35, c = LEAF[1]!) => g.at(x, y, z, [tilt, ry, 0], s, () => {
  g.ball(c, 0, 0, 0, 12, 2.6, 13); g.ball(c, -8, 1.5, 5, 6, 2.6, 6); g.ball(c, 8, 1.8, 4, 6, 2.6, 6); g.ball(c, 0, 2, 11, 6, 2.6, 5); g.ball('#eefad2', 0, 2.2, -1, 1.7, 1.6, 10);
});
const tomSlice = (x: number, y: number, z: number, r: number, t: V3 = [0, 0, 0]) => g.at(x, y, z, t, r / 14, () => {
  g.cyl('#ef4632', 0, 0, 0, 14, 14, 5, { g: 0.5 }); g.cyl('#ff8a6e', 0, 0.6, 0, 11, 11, 5, { g: 0.4 }); g.cyl('#ef4632', 0, 0.9, 0, 3, 3, 5);
  spots(5, 7, (a, b) => g.ball('#ffe28a', a, 3, b, 2.2, 0.9, 1.5));
});
const cucSlice = (x: number, y: number, z: number, r: number, t: V3 = [0, 0, 0]) => g.at(x, y, z, t, r / 12, () => {
  g.cyl('#3f9a3a', 0, 0, 0, 12, 12, 4.5, { g: 0.4 }); g.cyl('#dcf5b2', 0, 0.6, 0, 10, 10, 4.5); spots(6, 4.5, (a, b) => g.ball('#a5d873', a, 2.9, b, 1.5, 0.5, 1));
});
const bunTop = (y: number, r = 27) => {
  g.dome('#f0a040', 0, y, 0, r, r * 0.68, r, { g: 0.35 }); g.cyl('#f7c987', 0, y - 1, 0, r * 0.99, r * 0.94, 3);
  for (const [x, z] of [[0, 2], [-11, 5], [10, 7], [-6, -9], [9, -8], [1, 14], [-15, -5], [17, 0]] as const) g.ball('#fff4d0', x, y + r * 0.68 * Math.sqrt(1 - (x * x + z * z) / (r * r)), z, 2.5, 1.5, 1.7, { r: rot(x) });
};
const bunBot = (y: number, r = 26) => { g.cyl('#e8983a', 0, y + 4, 0, r, r * 0.9, 8, { g: 0.25 }); g.cyl('#f9d59b', 0, y + 8, 0, r * 0.95, r * 0.95, 1.5); };
const patty = (y: number, c = '#7b3f1f', r = 27) => { g.cyl(c, 0, y + 4, 0, r - 1, r, 7, { g: 0.3 }); g.ring(c, 0, y + 4, 0, r - 2, 3.6, { g: 0.3 }); };
const cheeseSheet = (y: number) => { g.box('#ffc824', 0, y, 0, 46, 2.5, 46, 1, { r: rot(0.78), g: 0.35 }); for (const [x, z] of [[24, 9], [-22, 12], [4, 27]] as const) g.ball('#ffc824', x, y - 4, z, 4, 6, 4, { g: 0.35 }); };
const lettuceRuffle = (y: number, r = 29) => spots(10, r - 6, (x, z, i) => g.ball(LEAF[i % 2]!, x, y + (i % 3), z, 8.5, 3, 8.5));
const stick = (x: number, y: number, z: number, ry: number, c = '#fff8ec', rz = 0) => g.cap(c, x, y, z, 5.2, 17, { r: [0, ry, rz], g: 0.45 });
const shrimp = (x: number, y: number, z: number, s: number, ry: number, done: boolean) => g.at(x, y, z, rot(ry), s, () => {
  const a = done ? '#ff8a4e' : '#b9c6d8', b = done ? '#ffd2ae' : '#e2eaf4', t = done ? '#ee4d22' : '#8296b2';
  for (let i = 0; i < 10; i++) { const k = -0.5 + i * 0.4, r = 10 - i * 0.55; g.ball(i % 2 ? b : a, Math.cos(k) * 13.5, 9.5 - i * 0.25, Math.sin(k) * 13.5, r, r * 0.95, r * 0.9, { g: 0.5 }); }
  g.at(-15.5, 7, -7, rot(0.4), 1, () => { g.ball(t, -5, 0, -6, 3.4, 2, 8, { r: rot(0.6) }); g.ball(t, 3, 0, -7, 3.4, 2, 8, { r: rot(-0.3) }); });
  g.ball('#1d1d22', 17, 15, -9, 2.4); g.ball('#1d1d22', 22, 13, -5, 2.4);
});
const sausage = (x: number, y: number, z: number, ry: number, done: boolean, s = 1) => g.at(x, y, z, rot(ry), s, () => {
  const c = done ? '#bf4a22' : '#f08a7c';
  g.cap(c, 0, 7, 0, 7.5, 32, { g: 0.6 }); g.ball(done ? '#8a2f14' : '#d8695c', -25, 8, 0, 2.5); g.ball(done ? '#8a2f14' : '#d8695c', 25, 8, 0, 2.5);
  if (done) for (const k of [-12, -2, 8]) g.box('#6a210d', k, 14.2, 0, 3, 1.6, 9, 0.6, { r: rot(0.5) });
});
const corn = (x: number, y: number, z: number, ry: number, done: boolean, s = 1) => g.at(x, y, z, rot(ry), s, () => {
  g.cap(done ? '#f4a51e' : '#ffcf2f', 0, 10, 0, 10, 28, { g: 0.4 });
  for (let i = 0; i < 7; i++) for (let j = 0; j < 5; j++) { const a = -0.2 + j * 0.88; g.ball(done && (i + j) % 4 === 0 ? '#a85f10' : i % 2 ? '#ffe063' : '#ffd23a', -17 + i * 5.4, 10 + Math.sin(a) * 9, Math.cos(a) * 9, 3, 2.7, 3.2, { g: 0.5 }); }
  if (!done) { g.ball('#78c04a', 20, 8, 5, 14, 6, 5, { r: [0, -0.35, 0.2] }); g.ball('#8fd35d', 20, 8, -5, 14, 6, 5, { r: [0, 0.35, 0.2] }); } else g.cyl('#e8cf98', 27, 10, 0, 2.6, 2.6, 12, { r: [0, 0, 1.57] });
});
const belly = (x: number, y: number, z: number, ry: number, done: boolean, s = 1) => g.at(x, y, z, rot(ry), s, () => {
  const c = done ? ['#b9612c', '#f0c58a', '#8c431a'] : ['#f2707a', '#ffe6e0', '#e2525f'];
  for (let i = 0; i < 5; i++) g.at(-20 + i * 10, 4 + Math.sin(i * 1.7) * 2.4, 0, [0, 0, Math.cos(i * 1.7) * 0.3], 1, () => { g.box(c[0]!, 0, 0, -7, 11.5, 5, 7, 1.5); g.box(c[1]!, 0, 0.3, 0, 11.5, 5, 7, 1.5, { g: 0.4 }); g.box(c[2]!, 0, 0, 7, 11.5, 5, 7, 1.5); });
});
const skewer = (z: number, y: number, ry: number, s = 1) => g.at(0, y, z, rot(ry), s, () => {
  g.cyl('#d9b071', 0, 7, 0, 1.4, 1.4, 74, { r: [0, 0, 1.57] });
  ['#8a4522', '#55b040', '#8a4522', '#ee4b35', '#8a4522'].forEach((c, i) => g.box(c, -21 + i * 10.5, 7, 0, 9, i % 2 ? 13 : 12, i % 2 ? 15 : 13, 3, { g: 0.4 }));
});
const drum = (x: number, y: number, z: number, ry: number, raw: boolean, s = 1) => g.at(x, y, z, rot(ry), s, () => {
  const c = raw ? '#ffc4b0' : '#df8420';
  g.ball(c, -7, 14, 0, 18, 14, 15, { r: [0, 0, 0.25], g: raw ? 0.3 : 0.45 }); g.ball(c, 7, 10, 0, 11, 8, 9, { r: [0, 0, -0.4], g: 0.3 });
  g.cap('#fff7e8', 20, 6.5, 0, 3.4, 13, { r: [0, 0, -0.25] }); g.ball('#fff7e8', 29, 6, 3, 4.6); g.ball('#fff7e8', 29, 6, -3, 4.6);
  if (!raw) for (const [a, b, d] of [[-14, 25, 5], [-4, 27, -4], [-18, 20, -6], [3, 21, 5], [-9, 22, 11], [6, 18, -5]] as const) g.ball('#f7b551', a, b - 0.5, d, 4, 2.4, 3.4, { r: rot(a) });
});
const KIM = ['#ffd22e', '#4fae3f', '#ff7f3f', '#e8604f'], KIM_EGG = ['#ffd22e', '#4fae3f', '#ff7f3f', '#ffe678'], SALMON_ROLL = ['#ff8a5c', '#5cb84a', '#ff8a5c', '#ff8a5c'];
const kimbap = (x: number, y: number, z: number, cols: string[], s = 1, t: V3 = [0.25, 0, 0]) => g.at(x, y, z, t, s, () => {
  g.cyl('#1f3829', 0, 5, 0, 12.5, 12.5, 10); g.cyl('#fffef6', 0, 5.7, 0, 11, 11, 10);
  ([[-3.6, -3.6], [3.6, -3.6], [-3.6, 3.6], [3.6, 3.6]] as const).forEach(([a, b], i) => g.box(cols[i]!, a, 10.6, b, 6, 2, 6, 1, { g: 0.3 }));
});
const bowl = (c: string, soup: string, r = 27) => {
  g.lathe(c, 0, 0, 0, [[0, 0], [r * 0.5, 0], [r * 0.55, 3], [r * 0.88, 11], [r, 20], [r - 2, 20.5], [r * 0.86, 15], [0, 14]], { g: 0.6 });
  g.cyl(soup, 0, 15.5, 0, r * 0.9, r * 0.8, 3, { g: 0.7 });
};
const noodles = (c: string, y: number, r: number) => {
  g.ball(c, 0, y, 0, r, r * 0.42, r, { g: 0.3 });
  for (let i = 0; i < 9; i++) { const a = i * 0.7, k = r * (0.2 + (i % 3) * 0.17); g.ring(i % 2 ? '#ffeaa6' : '#f7cd6c', Math.cos(a) * r * 0.32, y + r * 0.36 - (i % 3) * 1.6, Math.sin(a) * r * 0.32, Math.round(k), 2.1, { r: [Math.cos(a) * 0.35, a, Math.sin(a) * 0.35], g: 0.3 }); }
};
const mushSlice = (x: number, y: number, z: number, s: number, ry: number, c = '#fbe5c8') => g.at(x, y, z, [-0.35, ry, 0], s, () => {
  g.at(0, 3, -1, [0, 0, 0], [1, 1, 0.85], () => { g.half('#a8683a', 0, 0, 0, 18, 5.5); g.half(c, 0, 1, 1.5, 14.5, 5.5); }); g.box(c, 0, 3.6, 6, 10, 5.8, 15, 2.2);
});
const eggHalf = (x: number, y: number, z: number, s = 1) => g.at(x, y, z, [0.2, 0.4, 0], s, () => { g.ball('#fffdf6', 0, 0, 0, 11, 5, 8.5, { g: 0.4 }); g.ball('#ffab1c', 0, 3.2, 0, 5.4, 3, 5.2, { g: 0.5 }); });
const paRing = (x: number, y: number, z: number, s = 1) => { g.ring('#4fb344', x, y, z, 5 * s, 2 * s, {}); g.cyl('#e6fbcb', x, y, z, 3.4 * s, 3.4 * s, 2 * s); };
const waves = (c: string, y: number, r: number) => { for (let i = -2; i <= 2; i++) for (let k = -2; k <= 2; k++) if (Math.hypot(i, k) < 2.7) g.ring(c, k * r * 0.36, y, i * r * 0.36, Math.round(r * 0.2), 1.9, { r: [0, 0, 0.5 * ((i + k) % 2 ? 1 : -1)], g: 0.3 }); };
const ramenBowl = (tteok: boolean) => {
  bowl('#dc3a30', '#f0752a', 29); waves('#ffdc78', 17.5, 24);
  if (tteok) { stick(-9, 21, 3, 0.5); stick(9, 21, -3, -0.5); stick(2, 22, 12, 0.1); } else { eggHalf(8, 20, -3, 1.15); g.box('#253a2c', -14, 26, -13, 17, 22, 2, 0.8, { r: [-0.35, 0.4, 0] }); }
  paRing(-10, 20, 11, 0.8); paRing(15, 19.5, 12, 0.8); paRing(-3, 20, -12, 0.8);
};
const cubes = (c: string, c2: string, s: number) => { for (const [x, y, z, r] of [[-14, 0, 8, 0.3], [13, 0, 10, -0.4], [0, 0, -12, 0.6], [-1, 0, 6, 1], [17, 0, -8, 0.1], [-17, 0, -9, 0.9], [2, s, 0, 0.5]] as const) g.at(x, y, z, rot(r), 1, () => { g.box(c, 0, s / 2, 0, s, s, s, 2.6, { g: 0.35 }); g.box(c2, 0, s - 0.6, 0, s * 0.75, 2, s * 0.3, 0.8); }); };

const salmonSlice = (x: number, y: number, z: number, ry: number, s = 1) => g.at(x, y, z, [0, ry, 0], s, () => {
  g.box('#ff8352', 0, 3, 0, 32, 5.5, 15, 2.6, { g: 0.6 }); for (const k of [-9, -1, 7]) g.box('#ffd9c2', k, 5.6, 0, 2, 1, 13, 0.4, { r: rot(0.45) });
});
const berry = (x: number, y: number, z: number, s = 1, t: V3 = [0, 0, 0]) => g.at(x, y, z, t, s, () => {
  g.lathe('#f0304a', 0, 0, 0, [[0, 0], [6, 3], [13, 14], [14, 21], [9, 27], [0, 28]], { g: 0.7 }); spots(5, 11.8, (a, b) => g.ball('#ffe08a', a, 14, b, 1.1, 1.7, 1.1)); spots(5, 13, (a, b) => g.ball('#ffe08a', a, 21, b, 1.1, 1.6, 1.1), 1.1);
  spots(5, 6, (a, b, i) => g.ball('#4bad3e', a, 28, b, 7, 1.6, 3.2, { r: [0, -0.5 - i * 1.2566, 0] }));
});
const berryHalf = (x: number, y: number, z: number, ry: number, s = 1, t = 0.25) => g.at(x, y, z, [t, ry, 0], s, () => { g.ball('#ee3049', 0, 0, 0, 9, 4, 11.5, { g: 0.6 }); g.ball('#ff8d95', 0, 1.8, 0.4, 6.6, 3, 9); g.ball('#fff0ee', 0, 3.4, 0, 2.6, 1.7, 5.4); });
const bananaSlice = (x: number, y: number, z: number, r = 10, t: V3 = [0, 0, 0]) => g.at(x, y, z, t, 1, () => { g.cyl('#ffe27a', 0, 0, 0, r, r, 5); g.cyl('#fff4c4', 0, 0.6, 0, r * 0.82, r * 0.82, 5); spots(3, r * 0.26, (a, b) => g.ball('#c9a24e', a, 3.1, b, 1.1, 0.5, 1.1)); });
const banana = (x: number, z: number, ry: number) => g.at(x, 0, z, rot(ry), 1, () => {
  for (let i = 0; i < 7; i++) { const a = -0.95 + i * 0.317; g.ball('#ffd52f', Math.sin(a) * 29, 9, Math.cos(a) * 24 - 18, 8, 8.4 - Math.abs(i - 3) * 0.6, 8 - Math.abs(i - 3) * 0.6, { g: 0.45 }); }
  g.ball('#6b4a22', -28, 9.5, -5, 3.4); g.ball('#7f8f35', 28, 9.5, -5, 3.6);
});
const fry = (x: number, y: number, z: number, r: V3, c = '#ffc93c') => g.box(c, x, y, z, 6, 6, 27, 1.4, { r, g: 0.35 });
const fries = (c = '#ffc93c', c2 = '#ffdb6e') => { for (const [x, y, z, a, b] of [[-14, 3, 3, 0.2, 0], [-5, 3, -4, -0.3, 0], [5, 3, 5, 0.4, 0], [14, 3, -3, -0.1, 0], [-9, 9, 2, 1.2, 0.1], [8, 9, -4, 1.8, -0.1], [0, 14, 2, 0.6, 0.15], [-2, 9, 12, 1.5, 0]] as const) fry(x, y, z, [b, a, 0], (x + y) % 2 ? c : c2); };
const carrotSlice = (x: number, y: number, z: number, r = 10, t: V3 = [0, 0, 0]) => g.at(x, y, z, t, 1, () => { g.cyl('#ff8a25', 0, 0, 0, r, r, 5, { g: 0.45 }); g.cyl('#ffab55', 0, 0.6, 0, r * 0.55, r * 0.55, 5); });
const scoop = (x: number, y: number, z: number, r: number, c: string) => { g.ball(c, x, y + r * 0.7, z, r, r * 0.95, r, { g: 0.3 }); for (let i = 0; i < 7; i++) { const a = i * 0.9; g.ball(c, x + Math.cos(a) * r * 0.82, y + r * 0.18, z + Math.sin(a) * r * 0.82, r * 0.34, r * 0.26, r * 0.34, { g: 0.3 }); } };
const flap = (y: number, r: number) => { g.cyl('#e39b46', 0, y + 4, 0, r, r * 0.94, 7.5, { g: 0.25 }); g.cyl('#b96a24', 0, y + 7.2, 0, r * 0.9, r * 0.95, 2, { g: 0.3 }); };
const steak = (raw: boolean) => { const c = raw ? '#d93a34' : '#8a4526'; g.at(0, 0, 0, rot(0.3), 1, () => { g.ball(raw ? '#fbe9dc' : '#e7b98a', 0, 7, 0, 29, 8, 21); g.ball(c, 0, 8.5, 1, 26.5, 8, 18.5, { g: 0.45 }); for (const k of [-13, -3, 7, 16]) g.box('#45200f', k, 15.4 - Math.abs(k) * 0.07, 1, 3.2, 1.8, 25 - Math.abs(k) * 0.7, 0.7, { r: rot(0.5) }); g.box('#fff0a8', -3, 18.5, 1, 11, 5, 10, 1.6, { r: rot(0.2), g: 0.6 }); }); };
/** 피자. done이면 치즈가 녹아 노릇하다 */
const pizza = (t: string[], done: boolean) => {
  const has = (id: string) => t.includes(id);
  g.cyl(done ? '#e2a050' : '#f8e6c2', 0, 3, 0, 26, 25, 5); g.ring(done ? '#d98d3a' : '#f3dcb0', 0, 5, 0, 26, 4.4, { g: 0.2 }); g.cyl('#e2452b', 0, 5.2, 0, 23, 23, 2.4);
  if (has('cheese')) { if (done) { g.cyl('#ffcf4a', 0, 6.4, 0, 21.5, 22, 2.4, { g: 0.5 }); spots(6, 14, (x, z) => g.ball('#fff0b0', x, 7.2, z, 5, 1.2, 4, { g: 0.5 })); } else spots(9, 13, (x, z, i) => g.box(i % 2 ? '#ffd84f' : '#ffe68a', x * (i % 3 ? 1 : 0.4), 8, z * (i % 3 ? 1 : 0.4), 9, 3, 4, 1, { r: rot(i) })); }
  if (has('tomato_c')) { spots(4, 13, (x, z) => tomSlice(x, 9.5, z, 7.4)); leaf(0, 11, 0, 0.55, 0.4, 0.05, '#4aa53c'); }
  if (has('mushroom_c')) { spots(5, 13.5, (x, z, i) => mushSlice(x, 8, z, 0.52, i * 1.3)); g.ball('#4aa53c', 0, 9, 0, 3, 1, 2); }
  if (has('sausage')) { spots(6, 14, (x, z) => { g.cyl('#c23a22', x, 9, z, 5.6, 5.6, 3, { g: 0.5 }); g.cyl('#e8644a', x, 9.6, z, 4, 4, 3, { g: 0.5 }); }); g.cyl('#c23a22', 0, 9, 0, 5.6, 5.6, 3, { g: 0.5 }); }
  if (has('corn')) for (let i = 0; i < 19; i++) { const a = i * 2.4, r = 4.3 * Math.sqrt(i); g.ball(i % 3 ? '#ffd92e' : '#ffb81e', Math.cos(a) * r, 9.4, Math.sin(a) * r, 2.9, 2.3, 2.5, { g: 0.6 }); }
};
const tortillaDisc = (y: number, a = 0) => { g.cyl('#f7dfa6', 0, y, 0, 26, 26, 3); for (const [x, z] of [[-11, 6], [9, -9], [13, 10], [-7, -14], [1, 1]] as const) { const c = Math.cos(a), s = Math.sin(a); g.ball('#dba65a', x * c - z * s, y + 1.4, x * s + z * c, 4.2, 0.7, 3); } };
/** 반으로 접은 타코. 속 재료가 위로 보인다 */
const taco = (x: number, z: number, ry: number, has: (id: string) => boolean, s = 1) => g.at(x, 0, z, rot(ry), s, () => {
  for (const [z, t] of [[-3, 1.25], [5, 2.05]] as const) g.at(0, 0, z, [t, 0, 0], [1, 1, 0.8], () => { g.half('#f0bf5e', 0, 0, 0, 25, 3, { g: 0.2 }); for (const [a, b] of [[-12, -9], [6, -14], [13, -6]] as const) g.ball('#cf9238', a, 3, b, 3.4, 0.7, 2.4); });
  const y = 14;
  if (has('lettuce_c')) for (let i = 0; i < 5; i++) g.ball(LEAF[i % 2]!, -16 + i * 8, y + 4 - Math.abs(i - 2) * 2.5, -3, 6, 7, 5);
  if (has('beef_k')) for (let i = 0; i < 4; i++) g.box('#8a4a28', -12 + i * 8, y + 4 - Math.abs(i - 1.5) * 2, 3, 8, 8, 8, 2, { r: [0.3, i, 0], g: 0.4 });
  if (has('shrimp_k')) for (const k of [-8, 8]) shrimp(k, y - 1, 3, 0.44, k > 0 ? 0.3 : 2.6, true);
  if (has('tomato_c')) for (const k of [-12, 0, 12]) g.ball('#f0432e', k, y + 9 - Math.abs(k) * 0.3, 1, 4.2, 3.6, 4.2, { g: 0.6 });
});
const nigiri = (x: number, z: number, top: 'salmon' | 'egg' | 'shrimp', s = 1) => g.at(x, 0, z, rot(-0.35), s, () => {
  g.cap('#fffdf6', 0, 7, 0, 7.4, 14); for (const [a, b] of [[-8, 5], [0, 6], [8, 5]] as const) g.ball('#ffffff', a, 8, b, 3, 2.4, 2.4);
  if (top === 'salmon') salmonSlice(0, 11, 0, 0, 0.95); else if (top === 'egg') { g.box('#ffd84c', 0, 16, 0, 30, 7, 14, 2.4, { g: 0.35 }); g.box('#24402e', 0, 14, 0, 5, 12.4, 16, 1); }
  else { g.cap('#ff9a5f', -1, 15, 0, 5.4, 18, { g: 0.5 }); for (const k of [-8, -1, 6]) g.box('#ffe3cf', k, 19.4, 0, 2.6, 2, 9, 0.8); for (const k of [-1, 1]) g.ball('#ee4d22', 17, 15, k * 3.4, 6, 1.6, 3, { r: rot(-k * 0.4) }); }
});
const chunks = (y: number) => { for (const [x, z, c] of [[-10, 6, '#ff8a25'], [9, 8, '#ffe39a'], [-4, -10, '#ffe39a'], [12, -6, '#ff8a25'], [1, 1, '#ffe39a'], [-14, -5, '#ff8a25']] as const) g.box(c, x, y, z, 7.5, 6, 7.5, 1.8, { r: rot(x), g: 0.4 }); };

const ITEMS: Record<string, () => void> = {
  salmon: () => g.at(0, 0, 0, rot(0.25), 1, () => { g.box('#c9d3dd', 0, 3, 0, 50, 5, 27, 2.4, { g: 0.7 }); g.box('#ff7f4d', 0, 11, 0, 50, 13, 26, 5, { g: 0.55 }); for (let i = 0; i < 5; i++) g.box('#ffd6bd', -18 + i * 9, 17.4, 0, 2.4, 1.2, 23, 0.5, { r: rot(0.4) }); }),
  salmon_c: () => { salmonSlice(-4, 0, 13, 0.1); salmonSlice(4, 3, 0, 0.05); salmonSlice(-2, 7, -12, 0.12); },
  dough: () => { g.ball('#fbeccb', 0, 15, 0, 25, 17, 25, { g: 0.2 }); g.ball('#fffaf0', -7, 28, -3, 9, 3.4, 7); g.ball('#f1dcb0', 9, 5, 14, 12, 5, 9); },
  dough_c: () => { g.cyl('#fbeccb', 0, 3, 0, 27, 26, 5); g.ring('#f3dcb0', 0, 5, 0, 26, 3.8); for (const [x, z] of [[-9, 5], [8, -8], [10, 10], [-6, -12]] as const) g.ball('#fffaf2', x, 5.6, z, 5, 0.8, 4); },
  pizza_t: () => pizza(['cheese', 'tomato_c'], true),
  pizza_m: () => pizza(['cheese', 'mushroom_c'], true),
  pizza_s: () => pizza(['cheese', 'sausage'], true),
  pizza_c: () => pizza(['cheese', 'corn'], true),
  tortilla: () => { for (let i = 0; i < 4; i++) tortillaDisc(2 + i * 3.6, i); },
  beef_k: () => cubes('#8a4a28', '#c98a55', 14),
  batter: () => { bowl('#7fc4d8', '#fff0c2', 26); g.ring('#ffe39c', 2, 17.4, 1, 10, 1.6); g.at(12, 20, -8, [0.5, 0.3, -0.5], 1, () => { g.cap('#c98a4e', 0, 16, 0, 2.6, 20, { r: [0, 0, 1.57] }); g.ball('#d9e2ec', 0, 1, 0, 6, 8, 6, { g: 0.9 }); }); },
  pancake: () => { flap(0, 25); flap(8, 24.5); flap(16, 24); },
  strawberry: () => berry(0, 1, 0, 1.45),
  strawberry_c: () => { berryHalf(-13, 5, 8, 0.5, 1.15); berryHalf(13, 5, 9, -0.6, 1.15); berryHalf(1, 7, -10, 0.1, 1.2); },
  banana: () => { banana(0, 12, 0.25); banana(0, -4, 0.1); },
  banana_c: () => { bananaSlice(-13, 3, 7, 13); bananaSlice(13, 3, 9, 13); bananaSlice(1, 7, -9, 13.5, [0.35, 0, 0]); },
  choco: () => { g.lathe('#6a3719', 0, 0, 0, [[0, 0], [15, 0], [17, 3], [17, 27], [11, 34], [0, 35]], { g: 0.7 }); g.cone('#ffd23f', 0, 43, 0, 7, 18); g.cyl('#fff3dc', 0, 15, 0, 17.6, 17.6, 13); g.ball('#6a3719', 0, 15, 17, 5.5, 4.6, 1.4); },
  icecream: () => { g.lathe('#ff9dbb', 0, 0, 0, [[0, 0], [18, 0], [23, 17], [24.5, 18], [24.5, 21], [0, 21]], { g: 0.5 }); g.cyl('#ffffff', 0, 9, 0, 21.4, 19.6, 7); scoop(-7, 19, 4, 13, '#fff4d8'); scoop(9, 19, 5, 11, '#ffc4d6'); scoop(1, 21, -8, 12, '#fff4d8'); },
  potato: () => { g.ball('#d2a059', 0, 15, 0, 25, 16, 19, { r: rot(0.4), g: 0.25 }); for (const [x, y, z] of [[-9, 27, 6], [8, 28, -5], [14, 20, 10], [-3, 20, 17]] as const) g.ball('#a87838', x, y, z, 2, 1.2, 1.6); },
  potato_c: () => fries('#fbe9a6', '#fff3c4'),
  fries: () => fries(),
  carrot: () => g.at(-3, 11, 0, rot(0.55), 1, () => { g.lathe('#ff8622', 0, 0, 0, [[0, -31], [4, -27], [9, -5], [12, 14], [9, 21], [0, 22]], { g: 0.4, r: [0, 0, -1.57] }); for (const k of [-14, -3, 8]) g.box('#dd6a10', k, 9 + k * 0.12, 0, 1.6, 1.6, 8, 0.6); for (const a of [-0.5, 0, 0.5]) g.ball('#4bad3e', 31, 1, a * 16, 12, 3.6, 3.8, { r: [0, -a, 0.15] }); }),
  carrot_c: () => { carrotSlice(-13, 3, 8, 12); carrotSlice(13, 3, 9, 13); carrotSlice(1, 7, -9, 13, [0.35, 0, 0]); carrotSlice(18, 3, -11, 9); },
  curry_p: () => { g.box('#ffbf2b', 0, 20, 0, 36, 40, 17, 2.5, { g: 0.4 }); g.box('#c9452c', 0, 33, 0, 36.6, 8, 17.6, 1.5, { g: 0.4 }); g.ball('#fffaf0', 0, 16, 8.6, 13, 9, 1.4); g.ball('#a3591c', 3, 16, 9.6, 8, 5.4, 1.2); g.ball('#ffffff', -6, 17, 9.8, 4.4, 4, 1.2); },
  curry: () => { bowl('#f4efe8', '#b9691d', 27); chunks(17.5); },
  stew: () => { bowl('#d9704a', '#fff1d2', 28); chunks(17.5); g.ball('#57ad42', -1, 20, 14, 2.4, 1, 1.8); g.ball('#57ad42', 5, 20, -13, 2.4, 1, 1.8); },
  steak_k: () => steak(false),
  lettuce: () => {
    g.ball('#8fd653', 0, 21, 0, 21, 20, 21); spots(6, 15, (x, z, i) => g.ball(LEAF[i % 2]!, x, 17, z, 13, 15, 13)); spots(5, 11, (x, z, i) => g.ball(LEAF[1 + (i % 2)]!, x, 30, z, 10, 9, 10), 0.9); g.ball('#dcf8a8', 0, 37, 0, 9, 5, 9);
  },
  lettuce_c: () => { leaf(-14, 4, 6, 1, -0.8); leaf(13, 4, 7, 1, 0.9, 0.35, LEAF[2]); leaf(-4, 5, -12, 1, 2.9, 0.3, LEAF[0]); leaf(14, 5, -11, 0.85, 2.2); leaf(0, 11, 1, 0.95, 0.2, 0.25, LEAF[2]); },
  tomato: () => { g.ball('#f0432e', 0, 21, 0, 25, 21.5, 25, { g: 0.85 }); spots(5, 8, (x, z, i) => g.ball('#4ba53a', x, 41, z, 8.5, 1.8, 3.4, { r: [0, -0.5 - i * 1.2566, 0.12] })); g.cyl('#3a8a2f', 0, 45, 0, 1.6, 2.2, 8, { r: [0.2, 0, 0.2] }); },
  tomato_c: () => { tomSlice(-13, 3, 7, 15); tomSlice(13, 3, 9, 15); tomSlice(1, 7, -9, 16, [0.35, 0, 0]); },
  cucumber: () => g.at(0, 11, 0, rot(0.6), 1, () => { g.cap('#4caa41', 0, 0, 0, 11, 40, { g: 0.55 }); for (const [x, z] of [[-18, 4], [-6, -4], [8, 5], [19, -2], [0, 7], [-12, -7]] as const) g.ball('#8fd672', x, 10, z, 3.4, 1.4, 1.4); g.cyl('#d9c25a', 32, 0, 0, 2, 3, 6, { r: [0, 0, -1.57] }); }),
  cucumber_c: () => { cucSlice(-13, 3, 8, 13); cucSlice(13, 3, 10, 13); cucSlice(16, 4, -11, 12, [0, 0, 0.2]); cucSlice(-3, 7, -7, 14, [0.35, 0, 0]); },
  bun: () => { bunBot(0); bunTop(10); },
  patty: () => { patty(0, '#ee6d68', 26); for (const [x, z] of [[-10, 4], [8, -9], [12, 9], [-4, -13], [0, 13], [-17, -4]] as const) g.ball('#ffc4bc', x, 8, z, 3.8, 1, 2.6, { r: rot(x) }); },
  patty_k: () => { patty(0, '#7b3f1f', 26); for (const z of [-11, 0, 11]) g.box('#48200c', 0, 8, z, 42 - Math.abs(z), 1.6, 3.4, 0.7, { r: rot(0.35) }); },
  cheese: () => g.at(3, 0, 1, rot(0.3), 1, () => {
    g.wedge('#ffc41f', -22, 0, 0, 46, 20, 1.25, { g: 0.35 }); g.at(0, 19.5, 0, rot(0), [0.94, 1, 0.94], () => g.wedge('#ffe070', -22, 0, 0, 46, 1.6, 1.25, { g: 0.35 }));
    for (const [x, z, r] of [[2, -5, 4.4], [12, 7, 3.6], [-8, 3, 3]] as const) g.cyl('#eba914', x, 21, z, r, r, 1); for (const [x, y, z, r] of [[23, 11, 4, 4.4], [22, 7, -9, 3.2], [2, 10, 14.5, 3.4]] as const) g.ball('#e39d0b', x, y, z, r);
  }),
  tteok: () => { stick(-10, 5, 10, 0.2); stick(12, 5, 11, -0.3); stick(-13, 5, -6, -0.1); stick(13, 5, -7, 0.3); stick(0, 13, 3, 0.7); stick(0, 5, -17, 0); },
  eomuk: () => { for (let i = 0; i < 3; i++) g.box('#e8b06a', i * 1.5 - 2, 4 + i * 6.5, i - 1, 48, 6, 36, 2.6, { r: rot(i * 0.13 - 0.12), g: 0.25 }); for (const [x, z] of [[-14, -7], [6, -9], [15, 5], [-5, 6], [-17, 9]] as const) g.ball('#c98440', x, 20.2, z, 4.4, 0.8, 2.6, { r: rot(x) }); },
  eomuk_c: () => { for (const [x, y, z, r] of [[-14, 3, 9, 0.2], [14, 3, 10, 1.2], [0, 4, -9, 2.2], [18, 4, -11, 0.4], [-18, 4, -11, 2.8], [0, 9, 3, 0.9]] as const) g.at(x, y - 2.5, z, [0.08, r, 0.08], 1, () => { g.wedge('#d79a50', -10, 0, 0, 23, 5, 1.05); g.wedge('#f0bd7c', -9, 4.6, 0, 21, 1, 1.05); }); },
  gochujang: () => { g.lathe('#d02a1e', 0, 0, 0, [[0, 0], [18, 0], [23, 5], [24, 24], [20, 30], [0, 30]], { g: 0.6 }); g.cyl('#2fa35a', 0, 33, 0, 21, 21, 7, { g: 0.5 }); g.cyl('#fff3d8', 0, 15, 0, 24.6, 24.2, 13); g.ball('#e23a28', 0, 15, 24.4, 6.5, 4.2, 1.5, { r: [0, 0, 0.5] }); g.ball('#3da14a', 6, 19, 24.4, 3, 1.4, 1.2, { r: [0, 0, 0.7] }); },
  tteokbokki: () => { bowl('#fff4e2', '#d9331c', 28); stick(-9, 19, 6, 0.5, '#ff6a3c'); stick(9, 19, 8, -0.4, '#ff6a3c'); stick(-7, 19, -9, -0.3, '#ff6a3c'); stick(3, 25, 0, 0.9, '#ff7c4c'); g.cyl('#f0ae5c', 14, 21, -8, 10, 10, 4, { r: [0.4, 0.4, 0] }); paRing(-15, 21, 0, 0.7); paRing(4, 30, 5, 0.7); g.ball('#fff3cf', 7, 27, -4, 1.4); },
  gim: () => { for (let i = 0; i < 4; i++) g.box(i % 2 ? '#2f5a3f' : '#21412d', 0, 2 + i * 3, 0, 46, 2.4, 42, 0.9, { r: rot(i * 0.12 - 0.15), g: 0.55 }); for (const z of [-10, 1, 11]) g.box('#4d8560', 0, 12.6, z, 34, 0.8, 2, 0.3, { r: rot(0.2) }); },
  rice: () => { g.ball('#e4cfa4', 0, 18, 0, 24, 21, 19); g.ball('#e4cfa4', 0, 8, 0, 25, 9, 20); g.cyl('#c9ad78', 0, 34, 0, 16, 14, 6); g.dome('#fffef8', 0, 36, 0, 16, 8, 14); for (const [x, z] of [[-6, 4], [5, 6], [0, -4], [9, -1]] as const) g.ball('#fff', x, 42.5, z, 3, 1.6, 1.8, { r: rot(x) }); g.box('#fffaf0', 0, 18, 18.4, 22, 14, 3, 1.4); g.ball('#6fae49', 0, 18, 20.2, 2.4, 5.4, 1); g.ball('#e9b83c', -5, 17, 20.2, 2, 4.6, 1, { r: [0, 0, 0.5] }); g.ball('#e9b83c', 5, 17, 20.2, 2, 4.6, 1, { r: [0, 0, -0.5] }); },
  rice_k: () => { bowl('#5b9edb', '#fffef6', 26); g.dome('#fffef6', 0, 17, 0, 23, 17, 23); for (const [x, y, z] of [[-9, 32, 5], [6, 33, 4], [0, 33, -8], [13, 28, -5], [-4, 28, 14], [-15, 27, -4], [12, 26, 12]] as const) g.ball('#fff', x, y, z, 4.4, 2.6, 2.8, { r: rot(x) }); },
  danmuji: () => g.at(0, 11, 0, rot(0.5), 1, () => { g.cap('#ffd21f', 0, 0, 0, 11.5, 34, { g: 0.65 }); g.cyl('#ffe877', 27.5, 0, 0, 7, 9, 4, { r: [0, 0, -1.57] }); }),
  danmuji_c: () => { for (const [x, y, z, t] of [[-13, 3, 7, 0], [13, 3, 9, 0], [1, 7, -8, 0.35]] as const) g.at(x, y, z, [t, 0, 0], 1, () => { g.cyl('#ffcc12', 0, 0, 0, 14.5, 14.5, 5, { g: 0.55 }); g.cyl('#ffe86b', 0, 0.6, 0, 11, 11, 5, { g: 0.5 }); }); },
  egg: () => { g.lathe('#ffdcb2', 0, 0, 0, [[0, 0], [10, 1], [18, 8], [20.5, 17], [18, 29], [11, 40], [5, 44], [0, 45]], { g: 0.45 }); g.ball('#f2bb84', 12, 24, 13, 1.6); g.ball('#f2bb84', -8, 14, 17, 1.4); },
  egg_k: () => { g.ball('#fffef8', 0, 3, 0, 26, 4, 22, { g: 0.35 }); g.ball('#fffef8', -14, 3, 11, 13, 3.6, 11, { g: 0.35 }); g.ball('#fffef8', 16, 3, -9, 13, 3.6, 12, { g: 0.35 }); g.dome('#ffb01e', 1, 5, 0, 11.5, 9.5, 11.5, { g: 0.8 }); },
  noodle: () => g.at(0, 9, 0, rot(0.5), 1, () => { for (let i = 0; i < 19; i++) { const a = i * 2.4, r = 2.4 * Math.sqrt(i); g.cyl(i % 2 ? '#f9d777' : '#eebb48', (i % 5) - 2, Math.sin(a) * r * 0.8, Math.cos(a) * r, 1.9, 1.9, 60, { r: [0, 0, 1.57] }); } g.cyl('#ec5440', 0, 0, 0, 11.5, 11.5, 9, { r: [0, 0, 1.57] }); }),
  noodle_k: () => noodles('#fbd97d', 9, 24),
  tomato_s: () => { bowl('#f2ece2', '#e0391f', 26); g.ball('#ff7a55', -8, 17.5, -3, 6, 1.6, 4); g.ball('#ff7a55', 8, 17.5, 6, 5, 1.6, 4); leaf(3, 19, -4, 0.45, 0.6, 0.1, '#4ca33c'); leaf(-3, 19.5, 0, 0.4, 2.8, 0.1, '#62bb4b'); },
  cream: () => { g.box('#fdfcff', 0, 17, 0, 32, 34, 26, 2.5, { g: 0.3 }); g.at(0, 34, 0, rot(0), 1, () => { g.box('#fdfcff', 0, 4, 5.5, 31, 3, 15, 1, { r: [0.7, 0, 0] }); g.box('#eef0fb', 0, 4, -5.5, 31, 3, 15, 1, { r: [-0.7, 0, 0] }); }); g.box('#4e86ee', 0, 43, 0, 30, 6, 4, 1.2, { g: 0.3 }); g.box('#6ea6ff', 0, 14, 0, 33, 12, 27, 1.5, { g: 0.3 }); g.ball('#fff', 0, 14, 13.6, 6.5, 3.8, 1); },
  mushroom: () => { g.lathe('#fff1da', 0, 0, 0, [[0, 0], [10, 0], [12, 4], [8.5, 14], [9, 22], [0, 22]], { g: 0.15 }); g.dome('#c17a48', 0, 19, 0, 25, 22, 25, { g: 0.45 }); g.cyl('#f0d3ae', 0, 18.5, 0, 24.4, 19, 3); for (const [x, y, z, r] of [[-9, 36, 10, 4.4], [9, 37, 7, 3.6], [0, 40, -6, 4], [15, 30, -8, 3.4], [-17, 29, -4, 3.4], [2, 31, 20, 3.4]] as const) g.ball('#f3cfa6', x, y - 0.6, z, r, r * 0.6, r); },
  mushroom_c: () => { mushSlice(-14, 3, 8, 0.95, 0.3); mushSlice(14, 3, 9, 0.95, -0.4); mushSlice(0, 6, -10, 1, 0); },
  cream_s: () => { bowl('#f2ece2', '#fff0cc', 26); mushSlice(-8, 16, 3, 0.55, 0.3, '#f3cf9f'); mushSlice(9, 16, -2, 0.55, -0.5, '#f3cf9f'); g.ball('#58ab42', 1, 18, 11, 2.4, 1, 1.6); g.ball('#58ab42', -2, 18, -11, 2.4, 1, 1.6); },
  shrimp: () => shrimp(-3, 0, 3, 1.35, 0.2, false),
  shrimp_k: () => shrimp(-3, 0, 3, 1.35, 0.2, true),
  pork: () => { belly(0, 0, 9, 0.1, false, 1.02); belly(0, 6, -9, 0.05, false, 1.02); },
  pork_k: () => { belly(0, 0, 9, 0.1, true, 1.02); belly(0, 6, -9, 0.05, true, 1.02); },
  sausage: () => { sausage(0, 0, 9, 0.15, false); sausage(0, 0, -10, 0.15, false); sausage(0, 12, 0, 0.05, false); },
  sausage_k: () => { sausage(0, 0, 9, 0.15, true); sausage(0, 0, -10, 0.15, true); sausage(0, 12, 0, 0.05, true); },
  corn: () => corn(-4, 1, 0, 0.5, false, 1.15),
  corn_k: () => corn(-3, 1, 0, 0.5, true, 1.2),
  beef: () => { g.at(0, 0, 0, rot(0.3), 1, () => { g.ball('#fbe9dc', 0, 7, 0, 29, 8, 21); g.ball('#d93a34', 0, 8.5, 1, 26.5, 8, 18.5, { g: 0.35 }); g.ball('#ffd9cf', -7, 15.4, 2, 11, 1.3, 2, { r: rot(0.4) }); g.ball('#ffd9cf', 9, 15, -3, 9, 1.3, 1.8, { r: rot(-0.5) }); g.ball('#ffd9cf', 6, 14.6, 8, 8, 1.3, 1.6, { r: rot(0.2) }); g.ball('#fff5e8', -19, 13.4, -5, 4.6, 2.6, 4); }); },
  beef_c: () => cubes('#d8403a', '#ffd3c8', 15),
  pepper: () => { spots(4, 9.5, (x, z) => g.ball('#4bb03a', x, 21, z, 15, 20, 15, { g: 0.7 })); g.cyl('#2f7a27', 0, 41, 0, 2.6, 4, 9, { r: [0.15, 0, 0.25] }); g.ball('#3d9331', 0, 37, 0, 8, 2.4, 8); },
  pepper_c: () => { for (const [x, y, z, t] of [[-14, 4, 8, 0], [14, 4, 9, 0.1], [0, 8, -8, 0.35]] as const) { g.ring('#46ab37', x, y, z, 11, 4, { r: [t, 0, 0], g: 0.5 }); g.ring('#b8ea8e', x, y + 0.6, z, 8, 2.4, { r: [t, 0, 0] }); } },
  skewer_k: () => { skewer(9, 0, 0.15, 0.95); skewer(-9, 0, 0.1, 0.95); skewer(0, 10, 0.25, 0.95); },
  ramen: () => { g.box('#f8cb5e', 0, 9, 0, 48, 16, 42, 5); waves('#e2a62f', 17, 26); g.ring('#ffe292', 0, 17, 0, 14, 2.2); },
  pa: () => g.at(0, 6, 0, rot(0.7), 1, () => { for (const [z, y] of [[-5, 0], [5, 0], [0, 6]] as const) { g.cap('#fbfff0', -17, y, z, 5, 18, { g: 0.35 }); g.cap('#8fd069', 0, y, z, 4.6, 14); g.cap('#3f9f41', 17, y + 1, z * 1.5, 4, 26, { r: [0, -z * 0.03, 0.06] }); } g.ring('#e8604c', -4, 2, 0, 9, 1.6, { r: [0, 0, 1.57] }); }),
  pa_c: () => { for (const [x, y, z] of [[-14, 3, 8], [2, 3, 13], [16, 3, 6], [-7, 3, -7], [9, 3, -10], [-19, 3, -8], [1, 8, 2], [-6, 8, 6]] as const) { g.cyl('#55b748', x, y, z, 7.4, 7.4, 5.5); g.cyl('#e4fbc9', x, y + 0.6, z, 5, 5, 5.5); g.cyl('#7ccb62', x, y + 1, z, 2.4, 2.4, 5.5); } },
  ramen_egg: () => ramenBowl(false),
  ramen_tteok: () => ramenBowl(true),
  chicken: () => drum(-2, 0, 0, 0.35, true, 1.25),
  chicken_k: () => { drum(-6, 0, -8, 0.3, false); drum(4, 0, 12, -0.5, false, 0.9); },
  radish: () => { g.lathe('#fbfeff', 0, 0, 0, [[0, 0], [8, 1], [19, 8], [22, 19], [18, 30], [8, 35], [0, 36]], { g: 0.4 }); g.dome('#c9ecae', 0, 25, 0, 20.6, 11.5, 20.6); for (const [x, z, a] of [[0, 0, 0], [6, 2, -0.6], [-6, 2, 0.6], [0, -5, 0.2]] as const) g.ball('#4bad3e', x * 1.6, 45, z, 3.8, 12, 3, { r: [z * -0.05, 0, a] }); },
  radish_c: () => cubes('#f3fbff', '#ffffff', 13),
  // 주문 카드에 쓰는 도구 아이콘
  'icon:knife': () => g.at(0, 5, 0, rot(-0.7), 1.25, () => knifeModel(g)),
  'icon:pot': () => { potModel(g); g.lathe('#c3cee2', 0, 26, 0, [[26, 0], [26, 2], [14, 7], [0, 8]], { g: 0.8 }); g.ball('#3a4253', 0, 37, 0, 5, 4.5, 5); },
  'icon:pan': () => panModel(g),
  'icon:grill': () => { g.lathe('#ff7a1c', 0, 0, 0, [[0, 0], [16, 3], [21, 14], [15, 29], [6, 42], [0, 52]], { glow: 1.25 }); g.at(13, 0, 3, [0, 0, -0.35], 0.62, () => g.lathe('#ff7a1c', 0, 0, 0, [[0, 0], [16, 3], [21, 14], [15, 29], [6, 42], [0, 52]], { glow: 1.25 })); g.lathe('#ffd84a', 0, 0, 13, [[0, 0], [9, 2], [12, 9], [7, 20], [0, 30]], { glow: 1.3 }); },
};

/** 칼. 날이 -x 방향, 손잡이가 +x */
export function knifeModel(k: Geo) {
  k.box('#eaf1f8', -11, 0, 0, 34, 2.4, 13, 1.1, { g: 1 }); k.ball('#eaf1f8', -27, 0, -1.6, 7, 1.2, 4.9, { g: 1 }); k.box('#b8c5d4', -11, 0, 5.6, 32, 2.6, 2, 0.7, { g: 1 }); k.box('#5b4038', 15, 0, -2, 19, 5.5, 7, 2.6); k.box('#ffc93d', 6, 0, -2, 3, 6, 7.6, 1.2, { g: 0.6 });
}
export function potModel(k: Geo) {
  k.lathe('#8fa0bd', 0, 0, 0, [[0, 0], [24, 0], [27, 4], [27, 25], [29, 26], [29, 28], [25, 28], [24, 24], [24, 8], [0, 8]], { g: 0.9 });
  k.ring('#dfe8f6', 0, 27, 0, 27, 1.7, { g: 1 });
  for (const s of [-1, 1]) { k.box('#3a4253', s * 33, 21, 0, 9, 5, 16, 2.4); }
}
export function panModel(k: Geo) {
  k.lathe('#3b4254', 0, 0, 0, [[0, 0], [24, 0], [30, 9], [31.5, 10], [30, 11], [23, 3.4], [0, 3]], { g: 0.7 });
  k.cyl('#525b70', 0, 3.2, 0, 22, 22, 1, { g: 0.5 });
  k.at(24, 9, 18, [0, -0.64, 0.12], 1, () => { k.box('#7a4a2b', 17, 0, 0, 30, 6, 8, 2.8); k.box('#aab4c6', 2, 0, 0, 8, 4, 6, 1.5, { g: 0.7 }); });
}

function plate(y: number, dirty = false) {
  const c = dirty ? '#eadcbf' : '#ffffff';
  g.lathe(c, 0, y, 0, [[0, 0], [15, 0], [18, 2], [29, 6], [31, 7.4], [29.5, 8.4], [18, 4.4], [0, 3.6]], { g: dirty ? 0.15 : 0.7 });
  g.ring(dirty ? '#c9b48a' : '#6fb2ea', 0, y + 7.6, 0, 28.6, 1.3, { g: 0.6 });
}
function smears(y: number) { g.ball('#b56f2e', -7, y, 2, 10, 1.2, 6, { r: rot(0.5) }); g.ball('#c4472a', 9, y, 6, 7, 1.2, 5); g.ball('#7fa53e', 5, y, -9, 5, 1.2, 4); g.ball('#8a4f1f', 17, y + 1.4, -5, 4, 1.4, 3); }

const SALAD = new Set(['lettuce_c', 'tomato_c', 'cucumber_c']);
/** 접시 위 음식. 완성 메뉴면 그 메뉴답게, 아니면 재료를 가지런히 놓는다 */
function food(c: string[]) {
  const has = (id: string) => c.includes(id);
  if (has('fries') && c.length > 1) { g.at(-7, 0, -4, rot(0), 0.82, () => food(c.filter((v) => v !== 'fries'))); g.at(16, 1, 13, rot(0.5), 0.52, () => fries()); return; }
  if (has('tortilla')) { if (c.length === 1) { tortillaDisc(3); return; } taco(-3, -9, 0.12, has, 0.94); taco(3, 10, 0.12, has, 0.94); return; }
  if (has('curry') && has('rice_k')) { g.ball('#b9691d', 9, 4, 3, 16, 4.4, 19, { g: 0.6 }); g.at(10, -12, 3, rot(0), [0.8, 1, 1], () => chunks(20)); g.dome('#fffef6', -11, 2, -2, 14, 15, 17); for (const [x, y, z] of [[-14, 16, 3], [-8, 16, -7], [-9, 14, 7]] as const) g.ball('#fff', x, y, z, 3.4, 2.2, 2.4); return; }
  if (has('pancake')) {
    flap(0, 22); flap(7, 21.5); flap(14, 21); let y = 22;
    if (has('choco')) { g.ball('#5a2c12', 0, y, 0, 16, 2.2, 15, { g: 0.9 }); for (const [x, z] of [[19, 5], [-17, 10], [6, 19]] as const) g.ball('#5a2c12', x, y - 6, z, 4, 8, 4, { g: 0.9 }); y += 1; } else if (c.length === 1) g.box('#fff0a0', 0, y + 2, 0, 10, 5, 10, 1.6, { r: rot(0.4), g: 0.6 });
    if (has('icecream')) scoop(0, y, -3, 11, '#fff4d8');
    if (has('strawberry_c')) for (const [x, z, a] of has('icecream') ? [[-12, 9, 0.5], [12, 9, -0.5], [0, 15, 0]] as const : [[-9, 5, 0.5], [9, 6, -0.5], [0, -8, 0.1]] as const) berryHalf(x, y + 3, z, a, 0.85);
    if (has('banana_c')) for (const [x, z] of [[-9, 5], [9, 6], [0, -8]] as const) bananaSlice(x, y + 2.5, z, 8, [0.2, 0, 0]);
    return;
  }
  if (has('icecream') && c.length > 1) {
    g.lathe('#cfeefa', 0, 0, 0, [[0, 0], [14, 0], [14, 2], [4, 5], [4, 9], [17, 15], [22, 28], [20.5, 28], [0, 27]], { g: 1 }); scoop(-6, 26, -2, 11, '#fff4d8'); scoop(8, 26, -4, 9.5, '#ffc4d6');
    if (has('strawberry_c')) { berryHalf(-9, 31, 11, 0.4, 0.8, 0.7); berryHalf(1, 41, -4, 0, 0.7, 0.4); } if (has('banana_c')) { bananaSlice(5, 32, 11, 7, [0.8, 0, 0]); bananaSlice(15, 32, 6, 7, [0.7, 0.5, 0]); }
    return;
  }
  if (has('rice_k') && c.length === 2 && (has('salmon_c') || has('egg_k') || has('shrimp_k'))) { const t = has('salmon_c') ? 'salmon' : has('egg_k') ? 'egg' : 'shrimp'; nigiri(-5, -9, t, 0.98); nigiri(5, 9, t, 0.98); return; }
  if (c.every((v) => SALAD.has(v))) {
    if (has('lettuce_c')) { leaf(-10, 5, 7, 0.95, -0.7); leaf(11, 5, 7, 0.95, 0.8, 0.35, LEAF[2]); leaf(0, 6, -10, 1, 3.1, 0.3, LEAF[0]); leaf(0, 12, 0, 0.9, 0.3, 0.2, LEAF[1]); }
    if (has('tomato_c')) { const y = has('lettuce_c') ? 12 : 6; tomSlice(-12, y, 6, 10.5, [0.4, 0, 0.3]); tomSlice(9, y + 3, -9, 10.5, [0.3, 0, -0.2]); }
    if (has('cucumber_c')) { const y = has('lettuce_c') ? 13 : 6; cucSlice(12, y, 9, 9.5, [0.5, 0, -0.2]); cucSlice(-9, y + 2, -10, 9.5, [0.2, 0, 0.3]); cucSlice(1, y + 3, 14, 8.5, [0.6, 0, 0]); }
    return;
  }
  if (has('bun')) {
    let y = 0; bunBot(y, 23); y = 9;
    if (has('patty_k')) { patty(y, '#7b3f1f', 24); y += 8; }
    if (has('cheese')) { cheeseSheet(y + 1.5); y += 3; }
    if (has('tomato_c')) { tomSlice(-7, y + 2, 4, 15); tomSlice(8, y + 2.4, -4, 15); y += 5; }
    if (has('lettuce_c')) { lettuceRuffle(y + 2); y += 4; }
    bunTop(y + 1, 24.5);
    return;
  }
  if (has('patty_k') && c.length > 1) { patty(0, '#7b3f1f', 23); if (has('cheese')) cheeseSheet(9); if (has('lettuce_c')) leaf(-7, 13, 4, 0.9, 0.3); if (has('tomato_c')) tomSlice(9, 14, -3, 11, [0.2, 0, 0]); return; }
  if (has('gim') && has('rice_k') && (has('danmuji_c') || has('salmon_c'))) {
    const eg = has('salmon_c') ? SALMON_ROLL : has('egg_k') ? KIM_EGG : KIM;
    for (const [x, z] of [[-14, 8], [0, 12], [14, 8]] as const) kimbap(x, 1, z, eg, 0.78);
    for (const [x, z] of [[-9, -9], [9, -9]] as const) kimbap(x, 5, z, eg, 0.88);
    return;
  }
  if (has('noodle_k')) {
    noodles('#fbd97d', 6, 21);
    if (has('tomato_s')) { g.ball('#dd3820', 0, 14, 0, 14.5, 5, 13.5, { g: 0.6 }); g.ball('#dd3820', 9, 12, 8, 6, 3.4, 6, { g: 0.6 }); leaf(-2, 19.5, -1, 0.5, 0.5, 0.05, '#45a038'); leaf(4, 19.5, 2, 0.42, 2.6, 0.05, '#62bb4b'); }
    if (has('cream_s')) { g.ball('#fff4d8', 0, 14, 0, 15.5, 4.6, 14.5, { g: 0.5 }); mushSlice(-7, 16, 1, 0.55, 0.3, '#f3cf9f'); mushSlice(7, 16, -3, 0.5, -0.5, '#f3cf9f'); g.ball('#46a338', 3, 18.6, 8, 2.6, 1, 1.8); g.ball('#46a338', -4, 18.8, -8, 2.6, 1, 1.8); }
    if (has('shrimp_k')) { shrimp(-12, 10, 8, 0.72, 0.4, true); shrimp(13, 10, -4, 0.72, 2.4, true); }
    return;
  }
  if (c.length === 1) { g.at(0, 0, 0, rot(0), 0.86, () => ITEMS[c[0]!]?.()); return; }
  const pos = c.length === 2 ? [[-11, -3], [12, 5]] : c.length === 3 ? [[-12, -8], [13, -6], [0, 11]] : [[-12, -10], [12, -10], [-12, 10], [12, 10]];
  c.forEach((id, i) => { const [x, z] = pos[i % pos.length]!; g.at(x!, 0, z!, rot(0), c.length === 2 ? 0.66 : 0.56, () => ITEMS[id]?.()); });
}
/** 냄비 속: 국물 + 재료 */
function potSoup(ids: string[]) {
  const red = ids.includes('gochujang') || ids.includes('ramen');
  g.cyl(red ? '#ec5a24' : ids.includes('curry_p') ? '#b9691d' : ids.includes('cream') && ids.length > 1 ? '#fff1d2' : '#d6ecf7', 0, 20, 0, 24.5, 24.5, 1.5, { g: 0.8 });
  ids.forEach((id, i) => { const a = 2.5 + (i / ids.length) * 6.28, r = ids.length > 1 ? 10 : 0; g.at(Math.cos(a) * r, 17, Math.sin(a) * r, rot(a), ids.length > 1 ? 0.42 : 0.62, () => ITEMS[id]?.()); });
}

const cache = new Map<string, BufferGeometry>();
/** key: 재료 id | plate:a,b | dish:레시피 | dirty:n | rack:n | pot:a,b | on:a,b(팬·그릴 위) | box:재료(상자 안) */
export function food3d(key: string): BufferGeometry {
  let hit = cache.get(key);
  if (hit) return hit;
  const [kind, arg = ''] = key.split(':'), ids = arg.split(',').filter(Boolean);
  hit = model((geo) => {
    g = geo;
    switch (kind) {
      case 'plate': case 'dish': { const c = kind === 'dish' ? RECIPES[arg]!.comps : ids; plate(0); if (c.length) g.at(0, 4, 0, rot(0), 1, () => food(c)); break; }
      case 'dirty': case 'rack': { const n = Math.max(1, +arg || 1); for (let i = 0; i < n; i++) plate(i * 5.5, kind === 'dirty'); if (kind === 'dirty') smears((n - 1) * 5.5 + 4.4); break; }
      case 'pot': potSoup(ids); break;
      case 'on': { if (ids.length > 1 && ids.includes('dough_c')) { pizza(ids, false); break; } const s = ids.length > 1 ? 0.6 : 0.82; ids.forEach((id, i) => g.at((i - (ids.length - 1) / 2) * 24, 0, 0, rot(0), s, () => ITEMS[id]?.())); break; }
      case 'box': { const big = new Set(['rice', 'gochujang', 'cream', 'lettuce', 'ramen', 'gim', 'eomuk', 'radish', 'bun', 'cheese', 'chicken', 'noodle', 'beef', 'pa', 'patty', 'shrimp', 'pork', 'cucumber', 'danmuji', 'corn', 'sausage', 'tteok', 'salmon', 'dough', 'tortilla', 'batter', 'banana', 'choco', 'icecream', 'curry_p', 'carrot']).has(arg); if (big) g.at(0, 0, 0, [0.32, 0, 0], 1.12, () => ITEMS[arg]?.()); else for (const [x, y, z] of [[-14, 0, -10], [15, 0, -9], [0, 4, 11]] as const) g.at(x, y, z, [0.25, x * 0.05, 0], 0.72, () => ITEMS[arg]?.()); break; }
      default: ITEMS[key]?.();
    }
  }, 14);
  cache.set(key, hit);
  return hit;
}
export const hasFood = (id: string) => id in ITEMS;
