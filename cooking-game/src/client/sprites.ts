// 음식·도구 그림. 100×100 좌표계(-50~50)에 벡터로 그리고 크기별로 캐시한다.
import { RECIPES } from '../shared/data.ts';

type C = CanvasRenderingContext2D;
let c!: C;

function paint(fill?: string, stroke?: string, lw = 3) {
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.lineJoin = c.lineCap = 'round'; c.stroke(); }
}
const el = (x: number, y: number, rx: number, ry: number, fill?: string, stroke?: string, rot = 0, lw = 3) => {
  c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); paint(fill, stroke, lw);
};
const rr = (x: number, y: number, w: number, h: number, r: number, fill?: string, stroke?: string, lw = 3) => {
  c.beginPath(); c.roundRect(x, y, w, h, r); paint(fill, stroke, lw);
};
const path = (d: string, fill?: string, stroke?: string, lw = 3) => {
  const p = new Path2D(d);
  if (fill) { c.fillStyle = fill; c.fill(p); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.lineJoin = c.lineCap = 'round'; c.stroke(p); }
};
const at = (x: number, y: number, s: number, rot: number, f: () => void) => {
  c.save(); c.translate(x, y); c.rotate(rot); c.scale(s, s); f(); c.restore();
};
const shine = (x: number, y: number, rx = 6, ry = 3, rot = -0.6) => el(x, y, rx, ry, 'rgba(255,255,255,.6)', undefined, rot);

// ---- 조각들 ----
const leaf = (x: number, y: number, s: number, rot: number, col = '#8ed05a', edge = '#4f9a35') => at(x, y, s, rot, () => {
  path('M0 -20 C10 -22 14 -14 20 -10 C24 -2 18 4 18 10 C10 20 -8 20 -16 12 C-22 4 -20 -4 -18 -10 C-12 -16 -8 -20 0 -20Z', col, edge);
  path('M0 -14 L0 12 M0 -4 L8 -8 M0 2 L-9 -3', undefined, '#d8f2b0', 2.5);
});
const tomSlice = (x: number, y: number, r: number) => {
  el(x, y, r, r, '#ef4f3f', '#b52f26'); el(x, y, r * 0.72, r * 0.72, '#ff8d72');
  for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.5; el(x + Math.cos(a) * r * 0.4, y + Math.sin(a) * r * 0.4, r * 0.2, r * 0.14, '#ffe08a', undefined, a); }
};
const cucSlice = (x: number, y: number, r: number) => {
  el(x, y, r, r, '#5cae4a', '#36792c'); el(x, y, r * 0.76, r * 0.76, '#d9f2b4');
  for (let i = 0; i < 5; i++) { const a = i * 1.256; el(x + Math.cos(a) * r * 0.38, y + Math.sin(a) * r * 0.38, r * 0.12, r * 0.08, '#9fce74', undefined, a); }
};
const bunTop = (y: number, w = 30) => {
  path(`M${-w} ${y} C${-w} ${y - 28} ${w} ${y - 28} ${w} ${y} C${w} ${y + 5} ${-w} ${y + 5} ${-w} ${y}Z`, '#f0a94e', '#b46f22');
  for (const [x, dy] of [[-14, -10], [0, -15], [13, -9], [-3, -7]] as const) el(x, y + dy, 3, 1.8, '#fff3cf', undefined, 0.5);
};
const bunBot = (y: number, w = 28) => rr(-w, y, w * 2, 11, 6, '#e99d43', '#b46f22');
const pattyAt = (y: number, col = '#7a4327', edge = '#4e2714') => rr(-29, y, 58, 11, 6, col, edge);
const swirl = (col: string, edge: string) => {
  el(0, 2, 27, 21, col, edge);
  for (const r of [20, 13, 6]) { c.beginPath(); c.ellipse(0, 1, r, r * 0.72, 0.4, 0, 5.2); paint(undefined, edge, 2); }
};
const shrimpAt = (x: number, y: number, s: number, rot: number, cooked: boolean) => at(x, y, s, rot, () => {
  const a = cooked ? '#ff9a6b' : '#c3cbd6', b = cooked ? '#d1562a' : '#7d8a9c';
  path('M-18 8 C-24 -12 -4 -26 14 -18 C22 -14 20 -4 12 -4 C2 -6 -4 0 -2 10 C-2 18 -16 18 -18 8Z', a, b);
  path('M-13 -4 L-3 1 M-6 -13 L1 -5 M4 -18 L6 -7', undefined, b, 2.5);
  path('M-12 14 L-20 24 L-10 21 L-4 26 L-6 14Z', cooked ? '#ff7a45' : '#a6b0be', b, 2.5);
  el(14, -13, 2, 2, '#222');
});
const rib = (x: number, y: number, s: number, rot: number, cooked: boolean) => at(x, y, s, rot, () => {
  const p = cooked ? ['#c77a45', '#f1d3a0', '#7c401c'] : ['#f27f86', '#ffe1dc', '#b8474f'];
  rr(-32, -14, 64, 28, 8, p[0], p[2]);
  path('M-31 -4 C-15 -9 10 2 31 -4 M-31 6 C-15 1 10 12 31 6', undefined, p[1], 5);
  if (cooked) path('M-18 -12 L-24 12 M0 -12 L-6 12 M18 -12 L12 12', undefined, 'rgba(70,30,8,.6)', 3);
});
const sausageAt = (x: number, y: number, s: number, rot: number, cooked: boolean) => at(x, y, s, rot, () => {
  path('M-30 -4 C-22 14 22 14 30 -4', undefined, cooked ? '#7f2c17' : '#a84a44', 23);
  path('M-30 -4 C-22 14 22 14 30 -4', undefined, cooked ? '#c4552c' : '#ee8a80', 17);
  if (cooked) path('M-14 2 L-9 11 M-1 5 L3 14 M12 2 L15 11', undefined, '#7f2c17', 3);
  shine(-16, 0, 7, 2.5, 0.4);
});
const cornAt = (x: number, y: number, s: number, rot: number, cooked: boolean) => at(x, y, s, rot, () => {
  if (!cooked) path('M10 -16 C34 -20 44 -6 46 0 C44 8 34 20 10 16Z', '#8dc957', '#4f8f30');
  rr(-36, -13, 60, 26, 13, cooked ? '#f5b52e' : '#ffd84d', '#b97e11');
  c.fillStyle = cooked ? '#c97f16' : '#f0b92a';
  for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { c.beginPath(); c.arc(-27 + i * 8.5, -7 + j * 7, 2.3, 0, 7); c.fill(); }
  if (cooked) path('M-22 -11 L-26 11 M-4 -11 L-8 11 M14 -11 L10 11', undefined, 'rgba(90,45,5,.55)', 3);
});
const skewerAt = (x: number, y: number, s: number, rot: number) => at(x, y, s, rot, () => {
  path('M-44 0 L44 0', undefined, '#c99a5b', 4);
  const cols: [string, string][] = [['#8a4a2a', '#5a2b14'], ['#62b04a', '#387328'], ['#8a4a2a', '#5a2b14'], ['#e9503f', '#a92e22'], ['#8a4a2a', '#5a2b14']];
  cols.forEach(([a, b], i) => rr(-33 + i * 13.5, i % 2 ? -10 : -12, 12.5, i % 2 ? 20 : 24, 4, a, b, 2.5));
});
const drum = (x: number, y: number, s: number, rot: number, raw = false) => at(x, y, s, rot, () => {
  const [a, b] = raw ? ['#ffc9b8', '#d08a76'] : ['#e08a2c', '#96510f'];
  path('M10 6 L30 24', undefined, b, 13); path('M10 6 L30 24', undefined, '#fff6e6', 8);
  el(31, 21, 5.5, 5.5, '#fff6e6', b); el(26, 27, 5.5, 5.5, '#fff6e6', b);
  el(-6, -7, 24, 20, a, b, 0.7);
  if (!raw) for (const [px, py] of [[-14, -12], [-2, -16], [-6, -2], [6, -4], [-18, -2]] as const) el(px, py, 3.4, 2.4, '#f6b65c', undefined, 0.5);
  shine(-13, -15);
});
const kimbapAt = (x: number, y: number, r: number, egg: boolean) => {
  el(x, y, r, r, '#253a2c', '#142019'); el(x, y, r * 0.82, r * 0.82, '#fffdf4');
  rr(x - r * 0.42, y - r * 0.4, r * 0.4, r * 0.4, 2, '#ffd33d'); rr(x + r * 0.04, y - r * 0.4, r * 0.4, r * 0.4, 2, egg ? '#ffe98a' : '#69b34c');
  rr(x - r * 0.42, y + r * 0.05, r * 0.4, r * 0.4, 2, '#ff8a4f'); rr(x + r * 0.04, y + r * 0.05, r * 0.4, r * 0.4, 2, egg ? '#69b34c' : '#e9675a');
};
const bowl = (soup: string, edge: string, body = '#fff', bodyEdge = '#c0b6a6') => {
  path('M-38 -6 C-36 34 36 34 38 -6Z', body, bodyEdge); el(0, -6, 38, 21, body, bodyEdge); el(0, -5, 32, 16, soup, edge);
};
const tteokStick = (x: number, y: number, rot: number, col: string, edge: string) => at(x, y, 1, rot, () => { rr(-13, -5, 26, 10, 5, col, edge, 2.5); shine(-5, -2, 4, 1.4, 0); });

const berryAt = (x: number, y: number, s: number, cut: boolean) => at(x, y, s, 0, () => {
  path('M-18 -8 C-20 14 -6 24 0 26 C6 24 20 14 18 -8 C10 -16 -10 -16 -18 -8Z', '#f0304a', '#a81b30');
  if (cut) path('M-10 -4 C-10 8 -4 16 0 18 C4 16 10 8 10 -4Z', '#ffd0d2'); else for (const [a, b] of [[-8, 0], [6, -2], [-2, 10], [8, 9]] as const) el(a, b, 1.8, 2.4, '#ffe08a');
  path('M-14 -10 L0 -17 L14 -10 L4 -7 L0 -3 L-4 -7Z', '#58ae45', '#2f7425', 2);
});
const bananaDisc = (x: number, y: number, r: number) => { el(x, y, r, r * 0.9, '#fff0b0', '#d3a72c'); el(x, y, r * 0.3, r * 0.26, '#d8b45c'); };
const friesAt = (raw: boolean) => { for (const [x, y, r] of [[-20, 6, 0.2], [-8, 4, -0.2], [6, 8, 0.15], [19, 5, -0.25], [-2, -8, 1.2], [6, -12, 0.5]] as const) at(x, y, 1, r, () => rr(-5, -20, 10, 38, 3, raw ? '#fff0b8' : '#ffc93c', raw ? '#cdb468' : '#c08411', 2.5)); };
const pizzaAt = (top: string) => {
  el(0, 2, 38, 34, '#e2a050', '#9a5f1f'); el(0, 1, 31, 27, '#ffcf4a', '#d9452b');
  for (const [x, y] of [[-14, -8], [13, -10], [-15, 11], [14, 10], [0, 1]] as const) {
    if (top === 'tomato_c') tomSlice(x, y, 8); else if (top === 'sausage') el(x, y, 7, 6.4, '#d9503a', '#96291a', 0, 2);
    else if (top === 'corn') for (const [a, b] of [[-4, 0], [4, -2], [0, 5]] as const) el(x + a, y + b, 3.4, 3, '#ffe34a', '#c98e0d', 0, 1.5);
    else at(x, y, 0.36, x * 0.02, () => path('M-26 2 C-26 -26 26 -26 26 2 C20 8 12 6 9 6 L10 24 L-10 24 L-9 6 C-12 6 -20 8 -26 2Z', '#ffeeda', '#9b6c44', 5));
  }
};
const cakes = (y = 14) => { for (let i = 0; i < 3; i++) el(0, y - i * 9, 33, 15, i === 2 ? '#c9782e' : '#eba954', '#8f5218'); };
const steakAt = () => { path('M-32 2 C-34 -20 -8 -28 12 -22 C34 -18 38 4 26 16 C10 30 -28 28 -32 2Z', '#8a4526', '#4a200f'); path('M-20 -8 L-10 16 M-6 -14 L6 16 M10 -14 L20 8', undefined, '#4a200f', 4); };

const ITEMS: Record<string, () => void> = {
  salmon: () => { path('M-36 8 C-30 -20 20 -28 36 -10 C36 8 10 24 -30 22Z', '#ff8352', '#b84a22'); path('M-18 -8 L-12 18 M0 -14 L6 14 M17 -14 L22 4', undefined, '#ffd9c2', 4); },
  salmon_c: () => { for (const y of [-14, 0, 14]) at(0, y, 1, -0.1, () => { rr(-28, -8, 56, 16, 7, '#ff8352', '#b84a22'); path('M-12 -6 L-8 6 M4 -6 L8 6', undefined, '#ffd9c2', 3); }); },
  dough: () => { el(0, 4, 33, 26, '#fbeccb', '#c9a86a'); el(-8, -6, 12, 6, '#fffaf0'); },
  dough_c: () => { el(0, 2, 38, 30, '#f3dcb0', '#c9a86a'); el(0, 1, 30, 23, '#fbeccb'); },
  pizza_t: () => pizzaAt('tomato_c'), pizza_m: () => pizzaAt('mushroom_c'), pizza_s: () => pizzaAt('sausage'), pizza_c: () => pizzaAt('corn'),
  tortilla: () => { for (const y of [10, 4, -2]) el(0, y, 36, 24, '#f7dfa6', '#c39a4c'); for (const [x, y] of [[-14, -6], [10, -10], [14, 4], [-4, 6]] as const) el(x, y, 5, 3, '#dba65a'); },
  beef_k: () => { for (const [x, y] of [[-15, 8], [14, 10], [0, -9], [20, -11], [-21, -12]] as const) rr(x - 10, y - 9, 20, 18, 4, '#8a4a28', '#4a2210'); },
  batter: () => { path('M20 -10 L36 -36', undefined, '#a8703a', 6); bowl('#fff0c2', '#dcc07a', '#7fc4d8', '#3f8398'); },
  pancake: () => cakes(),
  strawberry: () => berryAt(0, 0, 1.4, false),
  strawberry_c: () => { berryAt(-15, 8, 0.75, true); berryAt(15, 8, 0.75, true); berryAt(0, -12, 0.75, true); },
  banana: () => { path('M-30 -18 C-24 14 10 28 34 8 C38 4 34 0 30 2 C10 10 -12 0 -20 -22Z', '#ffd52f', '#b98d0e'); path('M-30 -18 L-32 -28', undefined, '#6b4a22', 7); },
  banana_c: () => { bananaDisc(-15, 9, 15); bananaDisc(15, 10, 15); bananaDisc(0, -10, 16); },
  choco: () => { rr(-19, -10, 38, 42, 8, '#6a3719', '#3b1c0a'); path('M-9 -10 L0 -34 L9 -10Z', '#ffd23f', '#b98d0e'); rr(-19, 2, 38, 15, 0, '#fff3dc'); },
  icecream: () => { el(-12, -8, 16, 15, '#fff4d8', '#cbb98c'); el(12, -8, 16, 15, '#ffc4d6', '#c97f97'); path('M-30 0 L30 0 L24 30 L-24 30Z', '#ff9dbb', '#b8527a'); },
  potato: () => { el(0, 2, 33, 25, '#d2a059', '#8a6128', 0.3); for (const [x, y] of [[-10, -6], [10, 2], [-2, 12]] as const) el(x, y, 2.6, 2, '#8a6128'); },
  potato_c: () => friesAt(true), fries: () => friesAt(false),
  carrot: () => at(0, 0, 1, 0.7, () => { path('M0 -22 C-6 -34 -16 -36 -18 -40 M0 -22 L0 -44 M0 -22 C6 -34 16 -36 18 -40', undefined, '#4bad3e', 7); path('M-14 -18 C-14 8 -4 30 0 40 C4 30 14 8 14 -18 C8 -26 -8 -26 -14 -18Z', '#ff8622', '#b55409'); path('M-10 -4 L0 -4 M2 8 L8 8', undefined, '#b55409', 3); }),
  carrot_c: () => { for (const [x, y] of [[-15, 9], [15, 10], [0, -10]] as const) { el(x, y, 15, 13, '#ff8a25', '#b55409'); el(x, y, 7, 6, '#ffb566'); } },
  curry_p: () => { rr(-25, -32, 50, 64, 5, '#ffbf2b', '#b37c08'); rr(-25, -32, 50, 15, 5, '#c9452c'); el(0, 8, 17, 12, '#fffaf0'); el(4, 8, 10, 7, '#a3591c'); },
  curry: () => { bowl('#b9691d', '#7a400b'); for (const [x, y, k] of [[-14, -8, '#ff8a25'], [4, -12, '#ffe39a'], [14, -3, '#ff8a25'], [-4, 0, '#ffe39a']] as const) rr(x - 5, y - 4, 10, 8, 2, k); },
  stew: () => { bowl('#fff1d2', '#d8c190', '#d9704a', '#8f3f20'); for (const [x, y, k] of [[-14, -8, '#ff8a25'], [4, -12, '#ffe39a'], [14, -3, '#ff8a25'], [-4, 0, '#ffe39a']] as const) rr(x - 5, y - 4, 10, 8, 2, k, '#c9a86a', 1); },
  steak_k: () => steakAt(),
  lettuce: () => {
    el(0, 4, 33, 30, '#7cc34e', '#4a8f2f'); leaf(-15, 0, 1.15, -0.5, '#93d45f'); leaf(15, 2, 1.15, 0.5, '#93d45f');
    leaf(0, -8, 1.1, 0, '#b4e37c'); leaf(0, 12, 0.95, 3.1, '#c9ee95');
  },
  lettuce_c: () => { for (const [x, y, r] of [[-18, 6, -0.7], [16, 8, 0.8], [-6, -10, 0.3], [16, -10, 1.7], [0, 12, 2.6]] as const) leaf(x, y, 0.72, r, r > 1 ? '#b4e37c' : '#8ed05a'); },
  tomato: () => { el(0, 5, 32, 28, '#ef4f3f', '#b52f26'); path('M0 -20 L-5 -12 L-18 -15 L-8 -7 L-12 2 L0 -5 L12 2 L8 -7 L18 -15 L5 -12Z', '#5fae45', '#36772a'); shine(-15, 2, 7, 4); },
  tomato_c: () => { tomSlice(-15, 8, 17); tomSlice(15, 9, 17); tomSlice(0, -9, 18); },
  cucumber: () => at(0, 0, 1, -0.6, () => { rr(-40, -13, 80, 26, 13, '#5cae4a', '#36792c'); path('M-28 -5 L-8 -5 M2 -5 L24 -5 M-20 5 L4 5 M12 5 L28 5', undefined, '#8fd277', 3); }),
  cucumber_c: () => { cucSlice(-17, 8, 16); cucSlice(15, 10, 16); cucSlice(0, -10, 17); },
  bun: () => { bunBot(10); bunTop(6, 32); },
  patty: () => { el(0, 4, 32, 22, '#d9534f', '#982f30'); el(0, -1, 32, 21, '#f07f78', '#982f30'); for (const [x, y] of [[-12, -4], [6, -8], [12, 4], [-4, 6]] as const) el(x, y, 4, 2.4, '#ffc1ba'); },
  patty_k: () => { el(0, 5, 32, 22, '#54290f', '#3b1b08'); el(0, -1, 32, 21, '#8a4b29', '#3b1b08'); path('M-20 -8 L12 -16 M-24 2 L22 -9 M-14 11 L24 1', undefined, '#54290f', 4); shine(-12, -10); },
  cheese: () => { path('M-32 10 L26 -18 L34 6 L34 22 L-32 22Z', '#ffc933', '#c98e0d'); path('M-32 10 L26 -18 L34 6Z', '#ffe27a', '#c98e0d'); el(4, 15, 5, 4, '#e5a91d'); el(-14, 16, 3.4, 2.6, '#e5a91d'); el(22, 13, 4, 3, '#e5a91d'); },
  tteok: () => { tteokStick(-8, 14, 0.3, '#fffaf0', '#c9bda6'); tteokStick(12, 10, -0.5, '#fffaf0', '#c9bda6'); tteokStick(-12, -2, -0.2, '#fffaf0', '#c9bda6'); tteokStick(10, -8, 0.4, '#fffaf0', '#c9bda6'); tteokStick(-4, -16, 0, '#fffaf0', '#c9bda6'); },
  eomuk: () => { rr(-32, -22, 64, 44, 7, '#e9b777', '#a87434'); for (const [x, y] of [[-18, -10], [8, -12], [20, 6], [-8, 8], [-22, 12]] as const) el(x, y, 5, 3, '#cf9550', undefined, 0.4); },
  eomuk_c: () => { for (const [x, y, r] of [[-16, 10, 0.2], [16, 11, -0.3], [-2, -6, 0.5], [18, -13, 0], [-20, -13, -0.4]] as const) at(x, y, 1, r, () => path('M-13 9 L0 -11 L13 9Z', '#e9b777', '#a87434')); },
  gochujang: () => { rr(-25, -20, 50, 46, 9, '#c92a22', '#7f1712'); rr(-28, -29, 56, 13, 5, '#2f9e55', '#1c6535'); rr(-17, -9, 34, 23, 5, '#fff3dc'); path('M-8 8 C-10 -2 4 -8 9 -3 C8 6 0 9 -8 8Z', '#e33d2e', '#9c1f17', 2); },
  tteokbokki: () => { bowl('#e0402a', '#9c2413', '#fff6ea', '#cbb79a'); tteokStick(-13, -8, 0.4, '#ff7a52', '#a92b13'); tteokStick(11, -10, -0.4, '#ff7a52', '#a92b13'); tteokStick(0, 1, 0.1, '#ff7a52', '#a92b13'); at(17, 0, 0.8, 0.3, () => path('M-11 7 L0 -9 L11 7Z', '#f0b264', '#9a5c22')); el(-6, -14, 3, 2, '#5fae45'); el(5, -4, 3, 2, '#5fae45'); },
  gim: () => { at(0, 0, 1, -0.12, () => { rr(-28, -26, 56, 52, 4, '#2c4735', '#15241b'); path('M-20 -14 L18 -18 M-18 -2 L20 -6 M-20 10 L16 8', undefined, '#456b52', 2.5); }); },
  rice: () => { path('M-24 -16 C-34 10 -32 28 0 28 C32 28 34 10 24 -16Z', '#e9dcc3', '#a8946d'); path('M-20 -18 C-10 -26 10 -26 20 -18 C12 -12 -12 -12 -20 -18Z', '#fffef8', '#a8946d'); c.fillStyle = '#7d6a45'; c.font = '700 22px sans-serif'; c.textAlign = 'center'; c.fillText('쌀', 0, 16); },
  rice_k: () => { bowl('#fffef8', '#d8ceb8', '#6fa8d8', '#3b6d99'); path('M-28 -8 C-24 -34 24 -34 28 -8 C18 4 -18 4 -28 -8Z', '#fffef8', '#d0c6ae'); for (const [x, y] of [[-12, -14], [2, -20], [12, -12], [-2, -8]] as const) el(x, y, 4, 2, '#eee6d3', undefined, 0.6); },
  danmuji: () => at(0, 0, 1, -0.5, () => { rr(-36, -13, 72, 26, 12, '#ffd83b', '#c79a0c'); shine(-14, -5, 14, 2.6, 0); }),
  danmuji_c: () => { for (const [x, y] of [[-15, 9], [15, 10], [0, -9]] as const) { el(x, y, 17, 15, '#ffd83b', '#c79a0c'); el(x, y, 10, 8, '#ffe97e'); } },
  egg: () => { path('M0 -30 C18 -30 28 0 26 12 C22 32 -22 32 -26 12 C-28 0 -18 -30 0 -30Z', '#ffe3c4', '#c69a6c'); shine(-9, -8, 8, 5); },
  egg_k: () => { path('M-30 4 C-34 -14 -14 -26 2 -22 C22 -28 36 -8 30 8 C28 24 6 22 -6 24 C-20 26 -30 18 -30 4Z', '#fffdf5', '#d6cbb1'); el(1, 0, 13, 12, '#ffc02e', '#e29a10'); shine(-3, -5, 4, 2.6); },
  noodle: () => { for (let i = -4; i <= 4; i++) path(`M${i * 5} -34 L${i * 3.4} 34`, undefined, i % 2 ? '#f3cf74' : '#e3b64f', 5); rr(-15, -6, 30, 11, 4, '#e8604c', '#a33728'); },
  noodle_k: () => swirl('#ffe39a', '#d2a240'),
  tomato_s: () => { bowl('#e4472f', '#a92a18', '#f4efe8', '#b9ad9b'); el(-10, -8, 5, 3, '#ff8b6b'); el(9, -3, 6, 3.4, '#ff8b6b'); leaf(2, -10, 0.3, 0.6); },
  cream: () => { path('M-19 -10 L-19 28 L19 28 L19 -10 L10 -26 L-10 -26Z', '#fdfbff', '#8b93b5'); rr(-10, -33, 20, 9, 3, '#5b8def', '#3458a5'); rr(-19, 0, 38, 15, 0, '#7fb0ff'); path('M-9 7 C-5 1 5 1 9 7', undefined, '#fff', 3.5); },
  mushroom: () => { path('M-10 4 L-12 26 C-6 32 6 32 12 26 L10 4Z', '#fff4e2', '#b99f7d'); path('M-32 6 C-32 -32 32 -32 32 6 C20 12 -20 12 -32 6Z', '#c98a5e', '#83502b'); el(-10, -10, 5, 4, '#e6b48d'); el(9, -14, 4, 3, '#e6b48d'); },
  mushroom_c: () => { for (const [x, y, r] of [[-15, 8, -0.3], [16, 9, 0.4], [1, -12, 0]] as const) at(x, y, 0.62, r, () => path('M-26 2 C-26 -26 26 -26 26 2 C20 8 12 6 9 6 L10 24 L-10 24 L-9 6 C-12 6 -20 8 -26 2Z', '#ffeeda', '#9b6c44', 4)); },
  cream_s: () => { bowl('#fff3d6', '#dcc494', '#f4efe8', '#b9ad9b'); for (const [x, y, r] of [[-10, -8, 0.3], [11, -4, -0.4]] as const) at(x, y, 0.38, r, () => path('M-26 2 C-26 -26 26 -26 26 2 C20 8 12 6 9 6 L10 24 L-10 24 L-9 6 C-12 6 -20 8 -26 2Z', '#d9a87c', '#8a5a34', 5)); },
  shrimp: () => shrimpAt(0, 2, 1.45, 0, false),
  shrimp_k: () => shrimpAt(0, 2, 1.45, 0, true),
  pork: () => { rib(0, 9, 0.98, -0.1, false); rib(0, -9, 0.98, -0.1, false); },
  pork_k: () => { rib(0, 9, 0.98, -0.1, true); rib(0, -9, 0.98, -0.1, true); },
  sausage: () => { sausageAt(0, -10, 0.95, -0.15, false); sausageAt(0, 12, 0.95, -0.15, false); },
  sausage_k: () => { sausageAt(0, -10, 0.95, -0.15, true); sausageAt(0, 12, 0.95, -0.15, true); },
  corn: () => cornAt(0, 0, 1, -0.55, false),
  corn_k: () => cornAt(4, 0, 1.1, -0.55, true),
  beef: () => { path('M-32 2 C-34 -20 -8 -28 12 -22 C34 -18 38 4 26 16 C10 30 -28 28 -32 2Z', '#d8433f', '#8f2323'); path('M-20 2 C-10 -10 8 -8 20 -12 M-14 14 C0 6 10 10 22 4', undefined, '#ffd0c8', 4); el(-18, -8, 5, 4, '#fff1e2', '#8f2323', 0, 2); },
  beef_c: () => { for (const [x, y] of [[-15, 8], [14, 10], [0, -9], [20, -11], [-21, -12]] as const) { rr(x - 10, y - 9, 20, 18, 4, '#d8433f', '#8f2323'); path(`M${x - 6} ${y} L${x + 6} ${y - 3}`, undefined, '#ffd0c8', 3); } },
  pepper: () => { path('M0 -14 C12 -24 32 -16 30 4 C28 22 16 32 8 26 C4 30 -4 30 -8 26 C-16 32 -28 22 -30 4 C-32 -16 -12 -24 0 -14Z', '#58ae45', '#2f7425'); path('M0 -13 C-1 -22 4 -28 9 -30', undefined, '#2f7425', 7); path('M-9 -8 C-13 4 -11 14 -8 22 M9 -8 C13 4 11 14 8 22', undefined, '#3f8d31', 3); shine(-20, -2, 7, 3.4, -1.3); },
  pepper_c: () => { for (const [x, y] of [[-14, 9], [15, 9], [0, -10]] as const) { el(x, y, 14, 12, undefined, '#2f7425', 0, 9); el(x, y, 14, 12, undefined, '#6cc256', 0, 5); } },
  skewer_k: () => { skewerAt(0, -11, 0.95, -0.12); skewerAt(0, 13, 0.95, -0.12); },
  ramen: () => { rr(-30, -26, 60, 52, 9, '#f6cf6e', '#b98a22'); for (let i = 0; i < 4; i++) path(`M-24 ${-17 + i * 12} q6 -7 12 0 t12 0 t12 0 t12 0`, undefined, '#cf9c2c', 3); },
  pa: () => at(0, 0, 1, 0.7, () => { rr(-6, -4, 12, 42, 6, '#fdfff4', '#9db58a'); path('M-5 0 C-8 -20 -20 -30 -22 -40 M0 0 C0 -18 0 -30 0 -44 M5 0 C8 -20 18 -28 22 -38', undefined, '#35803a', 10); path('M-5 0 C-8 -20 -20 -30 -22 -40 M0 0 C0 -18 0 -30 0 -44 M5 0 C8 -20 18 -28 22 -38', undefined, '#5db554', 5); }),
  pa_c: () => { for (const [x, y] of [[-17, 9], [2, 14], [19, 6], [-8, -8], [11, -11], [-22, -11]] as const) { el(x, y, 9, 7.5, '#6fc35d', '#357c31'); el(x, y, 4, 3, '#e4f7cf'); } },
  ramen_egg: () => ramenBowl(false),
  ramen_tteok: () => ramenBowl(true),
  chicken: () => drum(-2, -3, 1.2, 0, true),
  chicken_k: () => { drum(-10, -6, 0.95, 0); drum(12, 6, 0.85, -0.7); },
  radish: () => { path('M-24 -14 C-28 14 -12 30 0 36 C12 30 28 14 24 -14 C12 -22 -12 -22 -24 -14Z', '#fbfdff', '#a8b4bd'); path('M0 -18 C-6 -30 -16 -34 -20 -36 M0 -18 L0 -40 M0 -18 C6 -30 16 -34 20 -36', undefined, '#58ae45', 7); },
  radish_c: () => { for (const [x, y] of [[-15, 8], [13, 10], [-2, -8], [19, -9], [-21, -11]] as const) { rr(x - 9, y - 8, 18, 16, 3, '#f4fbff', '#9fb1bf'); rr(x - 9, y - 8, 18, 5, 2, '#fff'); } },
  // 도구 아이콘
  'icon:knife': () => { path('M-36 14 L16 -30 C30 -22 28 -4 14 4 L-26 24Z', '#e8eef5', '#66727f', 5); path('M-36 14 L-46 32 L-32 38 L-24 24Z', '#7a4a28', '#4a2a13', 5); },
  'icon:pot': () => { rr(-46, -8, 92, 12, 6, '#555f73'); rr(-32, -16, 64, 46, 12, '#8794ad', '#414a5c', 5); rr(-36, -24, 72, 13, 6, '#a9b5cb', '#414a5c', 5); el(0, -29, 7, 5, '#414a5c'); },
  'icon:pan': () => { path('M16 12 L44 36', undefined, '#7a4a28', 13); el(-8, -6, 34, 32, '#5a6172', '#2d323d', 0, 5); el(-8, -6, 24, 22, '#3f4553'); },
  'icon:grill': () => { path('M0 -40 C10 -22 32 -14 26 12 C22 34 -22 34 -26 12 C-30 -4 -14 -8 -14 -20 C-6 -16 -2 -26 0 -40Z', '#ff8a2a', '#c94d10', 5); path('M0 -8 C6 2 14 6 10 16 C6 26 -8 26 -11 15 C-12 6 -2 4 0 -8Z', '#ffe06a'); },
};
function ramenBowl(tteok: boolean) {
  bowl('#ef7b34', '#b34a12', '#d43c32', '#8c1f18');
  for (let i = 0; i < 3; i++) path(`M-26 ${-12 + i * 6} q6 -5 12 0 t12 0 t12 0 t12 0`, undefined, '#ffdf87', 4);
  if (tteok) { tteokStick(-10, -10, 0.4, '#fffaf0', '#cbb58f'); tteokStick(10, -3, -0.4, '#fffaf0', '#cbb58f'); }
  else { el(8, -6, 12, 8, '#fffdf5', '#d9c9a4', 0, 2); el(8, -6, 6, 4.4, '#ffb92e'); }
  for (const [x, y] of [[-18, -2], [-4, -15], [20, -13]] as const) el(x, y, 3.2, 2.2, '#4fa544');
}

export function drawPlateBase(ctx: C, dirty = false) {
  c = ctx;
  el(0, 6, 43, 34, 'rgba(0,0,0,.12)');
  el(0, 2, 42, 34, '#fff', dirty ? '#b8a78a' : '#b9c3cf'); el(0, 2, 30, 23, dirty ? '#efe5d0' : '#f1f5f9', dirty ? '#d6c6a4' : '#dbe3ea', 0, 2);
  if (dirty) { el(-9, -2, 9, 5, '#c98b4a', undefined, 0.4); el(9, 7, 7, 4, '#b5502f'); el(6, -8, 4, 3, '#8fb54e'); }
}

const SALAD = new Set(['lettuce_c', 'tomato_c', 'cucumber_c']);
/** 접시 위 음식. 완성 메뉴면 그 메뉴답게, 아니면 재료를 가지런히 놓는다 */
export function drawFood(ctx: C, comps: string[]) {
  c = ctx;
  const has = (id: string) => comps.includes(id);
  if (has('fries') && comps.length > 1) { at(-8, -4, 0.78, 0, () => drawFood(ctx, comps.filter((v) => v !== 'fries'))); at(19, 12, 0.42, 0.3, () => friesAt(false)); return; }
  if (has('tortilla') && comps.length > 1) {
    if (has('lettuce_c')) for (const x of [-18, -6, 6, 18]) leaf(x, -10, 0.6, x * 0.02);
    if (has('beef_k')) for (const x of [-12, 0, 12]) rr(x - 6, -16, 12, 12, 3, '#8a4a28', '#4a2210', 2);
    if (has('shrimp_k')) for (const x of [-9, 10]) shrimpAt(x, -10, 0.6, 0, true);
    if (has('tomato_c')) for (const x of [-14, 2, 16]) el(x, -14, 5, 5, '#ef4f3f', '#b52f26', 0, 2);
    path('M-32 14 C-30 -16 30 -16 32 14Z', '#f3c86e', '#b98a2f'); return;
  }
  if (has('pancake')) {
    at(0, 0, 0.8, 0, () => cakes(16)); if (has('choco')) el(0, -5, 20, 7, '#5a2c12'); if (has('icecream')) el(0, -14, 12, 11, '#fff4d8', '#cbb98c', 0, 2);
    if (has('strawberry_c')) { berryAt(-14, -4, 0.45, true); berryAt(14, -4, 0.45, true); } if (has('banana_c')) { bananaDisc(-11, -7, 8); bananaDisc(10, -7, 8); } return;
  }
  if (has('icecream') && comps.length > 1) { el(-9, -10, 12, 11, '#fff4d8', '#cbb98c', 0, 2); el(9, -10, 12, 11, '#ffc4d6', '#c97f97', 0, 2); if (has('strawberry_c')) berryAt(-6, -20, 0.5, true); if (has('banana_c')) bananaDisc(12, -18, 8); path('M-24 -6 L24 -6 L12 18 L-12 18Z', 'rgba(200,236,250,.9)', '#7fb6cc'); return; }
  if (has('curry') && has('rice_k')) { el(9, 2, 22, 17, '#b9691d', '#7a400b', 0, 2); for (const [x, y, k] of [[14, -4, '#ff8a25'], [6, 8, '#ffe39a'], [20, 6, '#ff8a25']] as const) rr(x - 4, y - 4, 8, 8, 2, k); el(-13, 0, 15, 15, '#fffef8', '#d0c6ae', 0, 2); return; }
  if (has('rice_k') && comps.length === 2 && (has('salmon_c') || has('egg_k') || has('shrimp_k'))) {
    for (const y of [-9, 10]) { rr(-20, y - 5, 40, 14, 7, '#fffef8', '#d0c6ae', 2); rr(-23, y - 11, 46, 11, 5, has('salmon_c') ? '#ff8352' : has('egg_k') ? '#ffd84c' : '#ffa06a', '#a8562c', 2); if (has('egg_k')) rr(-4, y - 12, 8, 20, 1, '#253a2c'); else path(`M-10 ${y - 9} L-7 ${y - 2} M6 ${y - 9} L9 ${y - 2}`, undefined, '#ffe3d2', 3); }
    return;
  }
  if (comps.every((v) => SALAD.has(v))) {
    if (has('lettuce_c')) for (const [x, y, r] of [[-15, 2, -0.7], [14, 4, 0.8], [0, -9, 0.2], [2, 11, 2.7]] as const) leaf(x, y, 0.72, r, r > 1 ? '#b4e37c' : '#8ed05a');
    if (has('tomato_c')) { tomSlice(-11, 6, 10); tomSlice(8, -6, 10); }
    if (has('cucumber_c')) { cucSlice(13, 9, 9); cucSlice(-9, -9, 9); }
    return;
  }
  if (has('bun')) {
    let y = 12; bunBot(y);
    if (has('patty_k')) { y -= 9; pattyAt(y); }
    if (has('cheese')) { y -= 3; path(`M-30 ${y} L30 ${y} L22 ${y + 4} L14 ${y + 10} L6 ${y + 4} L-20 ${y + 4}Z`, '#ffd23d', '#cf9a12', 2); }
    if (has('tomato_c')) { y -= 6; rr(-26, y, 52, 7, 4, '#ef4f3f', '#b52f26', 2); }
    if (has('lettuce_c')) { y -= 6; path(`M-32 ${y + 4} q5 -8 11 0 t11 0 t11 0 t11 0 t11 0 t9 0 L28 ${y} L-28 ${y}Z`, '#93d45f', '#4f9a35', 2.5); }
    bunTop(y - (comps.length > 1 ? 1 : 4));
    return;
  }
  if (has('patty_k') && comps.length > 1) { pattyAt(6); if (has('cheese')) path('M-26 5 L26 5 L16 12 L-14 11Z', '#ffd23d', '#cf9a12', 2); if (has('lettuce_c')) leaf(-8, -4, 0.8, 0.3); if (has('tomato_c')) tomSlice(12, -5, 10); return; }
  if (has('gim') && has('rice_k') && (has('danmuji_c') || has('salmon_c'))) {
    const e = has('egg_k');
    for (const [x, y] of [[-18, -5], [0, -9], [18, -5], [-9, 9], [10, 9]] as const) kimbapAt(x, y, 12, e);
    return;
  }
  if (has('noodle_k')) {
    swirl('#ffe39a', '#d2a240');
    if (has('tomato_s')) { path('M-17 0 C-18 -14 14 -16 18 -2 C20 10 -14 14 -17 0Z', '#e4472f', '#a92a18'); leaf(0, -4, 0.34, 0.4); }
    if (has('cream_s')) { path('M-18 0 C-18 -15 16 -16 19 -2 C20 11 -14 14 -18 0Z', '#fff6df', '#dcc494'); at(-6, -3, 0.4, 0.2, () => { ITEMS.mushroom_c!(); }); el(9, 2, 2.5, 1.6, '#4fa544'); }
    if (has('shrimp_k')) { shrimpAt(-12, 5, 0.6, 0, true); shrimpAt(12, -6, 0.6, 0.6, true); }
    return;
  }
  if (comps.length === 1) { at(0, -3, 0.78, 0, () => ITEMS[comps[0]!]?.()); return; }
  const pos = comps.length === 2 ? [[-13, -2], [14, 4]] : comps.length === 3 ? [[-15, -6], [15, -5], [0, 11]] : [[-15, -9], [14, -9], [-14, 9], [15, 9]];
  comps.forEach((id, i) => { const [x, y] = pos[i % pos.length]!; at(x!, y!, comps.length === 2 ? 0.58 : 0.48, 0, () => ITEMS[id]?.()); });
}

const cache = new Map<string, HTMLCanvasElement>();
/** key: burnt:재료 id | 재료 id | plate:a,b | dirty | dish:recipe */
export function sprite(key: string, px: number): HTMLCanvasElement {
  const size = Math.max(8, Math.round(px));
  const k = `${key}@${size}`;
  let cv = cache.get(k);
  if (cv) return cv;
  if (cache.size > 900) cache.clear();
  cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const g = cv.getContext('2d')!;
  g.scale(size / 100, size / 100); g.translate(50, 50);
  c = g;
  if (key === 'dirty') drawPlateBase(g, true);
  else if (key.startsWith('plate:') || key.startsWith('dish:')) {
    const comps = key.startsWith('dish:') ? RECIPES[key.slice(5)]!.comps : key.slice(6).split(',').filter(Boolean);
    drawPlateBase(g);
    if (comps.length) drawFood(g, comps);
  } else if (key.startsWith('burnt:')) { // Safari는 ctx.filter를 지원하지 않아 합성으로 어둡게 한다
    ITEMS[key.slice(6)]?.();
    g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(28,22,24,.8)'; g.fillRect(-50, -50, 100, 100);
  } else ITEMS[key]?.();
  cache.set(k, cv);
  return cv;
}
const urls = new Map<string, string>();
export function spriteUrl(key: string): string {
  let u = urls.get(key);
  if (!u) { u = sprite(key, 120).toDataURL(); urls.set(key, u); }
  return u;
}
export const hasSprite = (id: string) => id in ITEMS;
