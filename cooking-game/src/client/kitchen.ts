// 스테이지 무대: 바닥 그림, 조리대·기구, 벽과 테마 소품. 움직이지 않는 것은 한 덩어리로 굽는다.
import { CanvasTexture, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, SRGBColorSpace, type Material } from 'three';
import { COLS, ROWS, STAGES, stageMap, type TileDef } from '../shared/data.ts';
import { food3d } from './foods.ts';
import { Geo, model } from './geo.ts';

export const TOP = 0.5; // 조리대 윗면 높이(칸)
export interface Light { sky: string; ground: string; amb: number; sun: string; pow: number; dir: [number, number, number] }
interface Look { floor: 'check' | 'wood' | 'tile' | 'grass' | 'mat' | 'sand'; check?: string; awning?: true; wall: string; wall2: string; trim: string; body: string; light: Light; props: (g: Geo) => void; wallProps: (g: Geo) => void }
const DAY: Light = { sky: '#ffffff', ground: '#e8c9a6', amb: 1.75, sun: '#ffeccb', pow: 1.95, dir: [-5, 10, 5.5] };
const W = COLS * 100, H = ROWS * 100;

// ---- 소품 ----
const plant = (g: Geo, x: number, z: number, s = 1, pot = '#e2784f') => g.at(x, 0, z, [0, x, 0], s, () => {
  g.cyl(pot, 0, 17, 0, 20, 15, 34, { g: 0.3 }); g.cyl(pot, 0, 33, 0, 23, 23, 8, { g: 0.3 }); g.cyl('#6b4630', 0, 36, 0, 19, 19, 3);
  for (let i = 0; i < 7; i++) { const a = i * 0.9; g.ball(i % 2 ? '#4fae45' : '#73cb56', Math.cos(a) * 15, 56 + (i % 3) * 9, Math.sin(a) * 15, 8, 25, 13, { r: [Math.sin(a) * 0.55, 0, -Math.cos(a) * 0.55] }); } g.ball('#8fdc68', 0, 72, 0, 11, 26, 11);
});
const stool = (g: Geo, x: number, z: number, c: string) => g.at(x, 0, z, [0, 0, 0], 1, () => { g.cyl('#c9d3df', 0, 20, 0, 4, 4, 40, { g: 0.9 }); g.cyl('#c9d3df', 0, 2, 0, 15, 17, 4, { g: 0.9 }); g.cyl(c, 0, 43, 0, 22, 21, 9, { g: 0.6 }); g.ring('#e8eef5', 0, 41, 0, 21.5, 1.8, { g: 0.9 }); });
const table = (g: Geo, x: number, z: number, cloth: string) => g.at(x, 0, z, [0, 0, 0], 1, () => { g.cyl(cloth, 0, 26, 0, 38, 45, 48); g.cyl('#ffffff', 0, 51, 0, 39, 39, 3); });
const tree = (g: Geo, x: number, z: number, s = 1) => g.at(x, 0, z, [0, x * 0.7, 0], s, () => { g.cyl('#7d5330', 0, 14, 0, 7, 9, 30); for (const [y, r, h, c] of [[45, 42, 52, '#2f7a4c'], [72, 34, 46, '#3a8f58'], [98, 25, 40, '#4aa766']] as const) g.cone(c, 0, y, 0, r, h); });
const lamp = (g: Geo, x: number, y: number, z: number, c: string, s = 1) => { g.ball(c, x, y, z, 13 * s, 16 * s, 13 * s, { glow: 1.35, g: 0 }); g.cyl('#4a332c', x, y + 16 * s, z, 6 * s, 8 * s, 5 * s); g.cyl('#4a332c', x, y - 16 * s, z, 7 * s, 5 * s, 4 * s); };
const crate = (g: Geo, x: number, z: number, ry: number, s = 1, c = '#c68a4e') => g.at(x, 0, z, [0, ry, 0], s, () => { g.box('#8a5a2e', 0, 23, 0, 56, 44, 46, 2); for (const y of [8, 23, 38]) { g.box(c, 0, y, 24, 60, 11, 4, 1.4); g.box(c, 30, y, 0, 4, 11, 50, 1.4); g.box(c, -30, y, 0, 4, 11, 50, 1.4); } });
const bulbs = (g: Geo, y: number, z: number, cols: string[]) => { for (let i = 0; i <= 26; i++) { const x = i * 50, d = Math.abs((i % 6) - 3) * 5; g.ball(cols[i % cols.length]!, x, y - 14 + d, z, 5.5, 6.5, 5.5, { glow: 1.5, g: 0 }); g.ball('#4a3b35', x, y - 6 + d, z, 2.6, 3, 2.6); } };
const window3 = (g: Geo, x: number, frame: string, glass: string, w = 120, glow = 1.15) => { g.box(frame, x, 84, 1, w + 12, 66, 7, 3); g.box(glass, x, 84, 3.4, w, 54, 5, 1, { glow, g: 0.5 }); g.box(frame, x, 84, 5, 5, 56, 4, 1); g.box(frame, x, 84, 5, w, 5, 4, 1); g.box(frame, x, 50, 7, w + 20, 6, 14, 2.4); };
const shelf = (g: Geo, x: number, c: string, items: string[]) => { g.box(c, x, 78, 9, 130, 5, 22, 2); items.forEach((k, i) => bottle(g, x - 48 + i * (96 / Math.max(1, items.length - 1)), 81, 9, k)); };
const bottle = (g: Geo, x: number, y: number, z: number, c: string) => { g.lathe(c, x, y, z, [[0, 0], [9, 0], [10, 3], [10, 17], [4, 24], [4, 30], [0, 30]], { g: 0.8 }); g.cyl('#fff6e4', x, y + 10, z, 10.4, 10.4, 7); };
const lantern = (g: Geo, x: number) => lamp(g, x, 102, 14, '#ff5a3c', 1.05);

const LOOKS: Look[] = [
  { // 샐러드 가게
    floor: 'tile', wall: '#fff3d6', wall2: '#8ed39a', trim: '#4fa768', body: '#7ccb8e', light: DAY,
    wallProps: (g) => { window3(g, 235, '#ffffff', '#bfeaff'); window3(g, 1065, '#ffffff', '#bfeaff'); shelf(g, 440, '#b9824c', ['#ffd34d', '#8fd455', '#ff8b5a', '#6bbf4a']); shelf(g, 860, '#b9824c', ['#6bbf4a', '#ff8b5a', '#ffd34d', '#8fd455']); for (const x of [235, 1065]) for (let i = -2; i <= 2; i++) g.ball(i % 2 ? '#ff8fae' : '#ffd94f', x + i * 22, 59, 12, 8, 8, 8); },
    props: (g) => { plant(g, -60, 40); plant(g, 1365, 60, 1.05, '#f0a53d'); plant(g, -75, 560, 0.9, '#5aa9d8'); plant(g, 1372, 540); crate(g, -90, 330, 0.3); g.at(-90, 40, 330, [0, 0, 0], 1, () => { for (const [x, z] of [[-14, -8], [13, -6], [0, 12]] as const) g.ball('#ff8a3a', x, 8, z, 14, 13, 14, { g: 0.4 }); }); crate(g, 1385, 300, -0.2); g.at(1385, 40, 300, [0, 0, 0], 1, () => { for (const [x, z] of [[-14, -8], [13, -6], [0, 12]] as const) g.ball('#a5e066', x, 8, z, 15, 13, 15); }); for (let i = 0; i < 9; i++) flower(g, 90 + i * 140, 690 + (i % 2) * 30, i); },
  },
  { // 버거집
    floor: 'check', check: '#f28a6f', wall: '#fff1df', wall2: '#e4553d', trim: '#ffc23d', body: '#ea6a50', light: { ...DAY, sun: '#ffe2b4', pow: 1.95 },
    wallProps: (g) => { g.box('#ffc23d', 650, 50, 6, W, 6, 5, 1.5, { g: 0.6 }); window3(g, 200, '#e4553d', '#ffe9b8', 150); window3(g, 1100, '#e4553d', '#ffe9b8', 150); shelf(g, 420, '#8a4a2e', ['#e8402e', '#ffc92e', '#fff3dc', '#e8402e', '#ffc92e']); shelf(g, 880, '#8a4a2e', ['#ffc92e', '#e8402e', '#fff3dc', '#ffc92e', '#e8402e']); },
    props: (g) => { for (let i = 0; i < 9; i++) stool(g, 90 + i * 140, 668, i % 2 ? '#ffc23d' : '#e4553d'); bigBottle(g, -70, 90, '#e8402e'); bigBottle(g, -70, 190, '#ffc92e'); bigBottle(g, 1370, 110, '#ffc92e'); bigBottle(g, 1370, 210, '#e8402e'); stool(g, -70, 380, '#e4553d'); stool(g, -70, 500, '#ffc23d'); plant(g, 1375, 520, 1, '#e4553d'); stool(g, 1370, 370, '#ffc23d'); },
  },
  { // 분식집
    floor: 'check', awning: true, wall: '#ffe9dc', wall2: '#e2574a', trim: '#8a4a2e', body: '#f4ab48', light: { ...DAY, sun: '#ffe3c4', ground: '#f0b8a4' },
    wallProps: (g) => { for (let i = 0; i < 26; i++) g.box(i % 2 ? '#ffffff' : '#ec4a3c', 25 + i * 50, 117, 20, 50, 6, 46, 1.5, { r: [0.42, 0, 0], g: 0.25 }); for (let i = 0; i < 26; i++) g.ball(i % 2 ? '#ffffff' : '#ec4a3c', 25 + i * 50, 106, 40, 25, 9, 3); for (const x of [120, 330, 970, 1180]) lantern(g, x); for (let i = 0; i < 5; i++) { g.box('#fffaf0', 420 + i * 34 + (i > 2 ? 330 : 0), 78, 4, 26, 40, 3, 1); g.box(['#e8443a', '#3f8fd8', '#f0a52a'][i % 3]!, 420 + i * 34 + (i > 2 ? 330 : 0), 92, 5.5, 20, 6, 2, 0.6); } },
    props: (g) => { for (const [x, z] of [[-75, 120], [1372, 130], [-75, 470]] as const) { g.cyl('#e2453a', x, 30, z, 26, 24, 40, { g: 0.6 }); g.cyl('#c8d2de', x, 52, z, 30, 30, 5, { g: 0.9 }); } for (let i = 0; i < 9; i++) g.at(100 + i * 138, 0, 672, [0, 0, 0], 1, () => { g.cyl(i % 2 ? '#3f8fd8' : '#e8443a', 0, 18, 0, 15, 20, 34, { g: 0.55 }); g.cyl(i % 2 ? '#3f8fd8' : '#e8443a', 0, 36, 0, 22, 22, 6, { g: 0.55 }); }); crate(g, -85, 290, 0.2, 1, '#4f9fe0'); crate(g, 1380, 320, -0.3, 1, '#4f9fe0'); plant(g, 1375, 540); },
  },
  { // 기념일 파스타
    floor: 'wood', wall: '#f3ecff', wall2: '#8a74c9', trim: '#e9c46a', body: '#8b78cb', light: { ...DAY, sun: '#ffe7da', sky: '#fff6ff', ground: '#cdb6e0', pow: 1.8 },
    wallProps: (g) => { window3(g, 230, '#e9c46a', '#ffd9e6', 110); window3(g, 1070, '#e9c46a', '#ffd9e6', 110); for (const x of [230, 1070]) for (const s of [-1, 1]) g.ball('#d9457a', x + s * 66, 84, 9, 13, 38, 7); for (let i = 0; i < 27; i++) heart(g, i * 50, 108 - Math.abs(Math.sin(i * 0.52)) * 16, 8, i % 2 ? '#ff6f96' : '#ffd34d', 0.75); shelf(g, 420, '#8a5a3a', ['#7a2f4a', '#4f8f5a', '#7a2f4a', '#4f8f5a', '#7a2f4a']); shelf(g, 880, '#8a5a3a', ['#4f8f5a', '#7a2f4a', '#4f8f5a', '#7a2f4a', '#4f8f5a']); },
    props: (g) => { table(g, -85, 130, '#ff8fae'); candle(g, -85, 53, 130); balloons(g, -80, 330); balloons(g, 1378, 150); table(g, 1385, 380, '#ff8fae'); candle(g, 1385, 53, 380); barrel(g, 1378, 545); barrel(g, -80, 540); for (let i = 0; i < 5; i++) { table(g, 170 + i * 240, 690, i % 2 ? '#ffd9e6' : '#ff8fae'); candle(g, 170 + i * 240, 53, 690); } },
  },
  { // 캠핑
    floor: 'grass', wall: '#a9743f', wall2: '#8a5a2e', trim: '#6f4a25', body: '#a97443', light: { sky: '#fff6dc', ground: '#8fb878', amb: 1.7, sun: '#ffd99a', pow: 2.2, dir: [-6, 9, 4.5] },
    wallProps: (g) => { bulbs(g, 122, 6, ['#ffe28a', '#ffb066', '#ffe28a', '#ff9a9a']); },
    props: (g) => { for (const [x, z, s] of [[-70, 20, 1], [-120, 180, 1.1], [1370, 30, 1.1], [1420, 220, 1], [-90, 420, 0.9], [-80, 600, 1.1], [1385, 600, 1], [60, -90, 1.1], [240, -120, 1], [1080, -100, 1.1], [1240, -90, 1], [430, -140, 1.2], [880, -140, 1.2]] as const) tree(g, x, z, s); tent(g, 1395, 400); fire(g, -75, 300); for (let i = 0; i < 12; i++) { rock(g, 40 + i * 118, 660 + (i % 3) * 34, 0.6 + (i % 4) * 0.2); flower(g, 90 + i * 112, 640 + ((i * 37) % 90), i); } for (let i = 0; i < 4; i++) g.cyl('#8a5a2e', 260 + i * 260, 14, 730, 15, 15, 120, { r: [0, 0, 1.57] }); },
  },
  { // 심야 야식
    floor: 'tile', wall: '#4b5290', wall2: '#363c70', trim: '#ff6fb0', body: '#565fa5', light: { sky: '#c9d2ff', ground: '#6d6aa8', amb: 1.85, sun: '#ffd9a8', pow: 1.7, dir: [-4, 9, 6] },
    wallProps: (g) => { g.box('#ff6fb0', 650, 121, 9, W, 3.5, 3.5, 1.4, { glow: 1.7, g: 0 }); g.box('#5fe0ff', 650, 48, 7, W, 3, 3, 1.2, { glow: 1.6, g: 0 }); window3(g, 210, '#2b3060', '#1d2350', 150, 1); window3(g, 1090, '#2b3060', '#1d2350', 150, 1); for (const [x, y, k] of [[165, 98, 1], [240, 72, 0.7], [255, 102, 0.8], [1050, 74, 0.8], [1135, 100, 1], [1060, 100, 0.7]] as const) g.ball('#fff3b0', x, y, 6.5, 3.4 * k, 3.4 * k, 1.5, { glow: 1.6 }); g.ball('#ffe9a3', 195, 92, 6, 12, 12, 2, { glow: 1.4 }); lantern(g, 370); lantern(g, 450); lantern(g, 850); lantern(g, 930); },
    props: (g) => { for (let i = 0; i < 16; i++) building(g, -40 + i * 95, -170 - (i % 3) * 40, i); for (const [x, z] of [[-85, 130], [1385, 200]] as const) vending(g, x, z); lamp(g, -80, 60, 380, '#ffcf6b', 1.2); g.cyl('#4a332c', -80, 22, 380, 5, 9, 44); lamp(g, 1378, 60, 440, '#ffcf6b', 1.2); g.cyl('#4a332c', 1378, 22, 440, 5, 9, 44); crate(g, -85, 540, 0.2, 1, '#e2574a'); crate(g, 1385, 570, -0.2, 1, '#4f9fe0'); for (let i = 0; i < 9; i++) stool(g, 90 + i * 140, 672, i % 2 ? '#ff6fb0' : '#5fc8ff'); },
  },
  { // 벚꽃 초밥집
    floor: 'mat', wall: '#fff6ea', wall2: '#8c5a3c', trim: '#6b4029', body: '#c98a5a', light: { ...DAY, sun: '#ffe9dc', ground: '#e8bfc4', amb: 1.7 },
    wallProps: (g) => { for (const x of [215, 1085]) { g.box('#6b4029', x, 84, 1, 172, 70, 7, 2); g.box('#fffdf4', x, 84, 4, 160, 58, 4, 1, { glow: 1.1 }); for (let i = -1; i <= 1; i++) g.box('#6b4029', x + i * 40, 84, 6, 3.5, 58, 3, 0.8); g.box('#6b4029', x, 84, 6, 160, 3.5, 3, 0.8); } for (const x of [350, 950]) lantern(g, x); for (const k of [-1, 1]) for (let i = 0; i < 3; i++) g.box('#3a5fa8', 650 + k * (185 + i * 33), 92, 10, 30, 52, 3, 1); for (const k of [-1, 1]) for (let i = 0; i < 3; i++) g.ball('#ffffff', 650 + k * (185 + i * 33), 92, 12, 8, 8, 1.4); },
    props: (g) => { for (const [x, z, s] of [[-90, 60, 1.15], [-110, 400, 1], [1400, 90, 1.1], [1395, 430, 1.05], [120, -130, 1.1], [420, -170, 1.2], [880, -170, 1.2], [1190, -130, 1.1]] as const) blossom(g, x, z, s); for (const [x, z] of [[-75, 230], [1380, 270]] as const) stoneLamp(g, x, z); for (let i = 0; i < 9; i++) g.at(90 + i * 140, 0, 672, [0, 0, 0], 1, () => { g.cyl('#8c5a3c', 0, 14, 0, 17, 19, 28); g.ball(i % 2 ? '#ff9db5' : '#c9566b', 0, 31, 0, 23, 8, 23, { g: 0.2 }); }); for (let i = 0; i < 26; i++) g.ball('#ffc4d4', -160 + ((i * 263) % 1640), 1.5, 650 + ((i * 71) % 110), 6, 1.2, 4, { r: [0, i, 0] }); },
  },
  { // 화덕 피자집
    floor: 'check', check: '#e9b98a', awning: true, wall: '#ffeccb', wall2: '#c2603c', trim: '#7a4326', body: '#5cb072', light: { ...DAY, sun: '#ffdca0', ground: '#e8bf90' },
    wallProps: (g) => { awning(g, ['#3f9a5c', '#ffffff', '#e2453a', '#ffffff']); shelf(g, 200, '#8a4a2e', ['#7a2f4a', '#3f7a4a', '#e8c25a', '#7a2f4a', '#3f7a4a']); shelf(g, 1100, '#8a4a2e', ['#3f7a4a', '#7a2f4a', '#e8c25a', '#3f7a4a', '#7a2f4a']); for (const x of [330, 390, 450, 850, 910, 970]) { g.cyl('#c9a86a', x, 96, 12, 1, 1, 18); for (let i = 0; i < 4; i++) g.ball(i % 2 ? '#fff6e4' : '#f3e2c4', x + (i % 2 ? 4 : -4), 88 - i * 7, 14, 6, 6, 6); } },
    props: (g) => { oven(g, -95, 210); barrel(g, -75, 460); barrel(g, -80, 560); barrel(g, 1378, 545); for (const z of [90, 300]) { table(g, 1385, z, '#e2453a'); g.cyl('#e8c98a', 1385, 57, z, 24, 23, 5); g.cyl('#ffcf4a', 1385, 60, z, 20, 20, 3); for (let i = 0; i < 5; i++) g.cyl('#c23a22', 1385 + Math.cos(i * 1.26) * 12, 62, z + Math.sin(i * 1.26) * 12, 5, 5, 3); } plant(g, 1385, 420, 1, '#c2603c'); for (let i = 0; i < 5; i++) { table(g, 170 + i * 240, 690, i % 2 ? '#3f9a5c' : '#e2453a'); candle(g, 170 + i * 240, 53, 690); } },
  },
  { // 파도 해변 타코
    floor: 'sand', awning: true, wall: '#e9c98e', wall2: '#2fb3b8', trim: '#d9a24a', body: '#f2d3a0', light: { ...DAY, sun: '#fff0c0', sky: '#f2fcff', ground: '#f0d8a0', pow: 2.05 },
    wallProps: (g) => { for (let i = 0; i < 44; i++) g.box(i % 2 ? '#e3b65c' : '#d29f42', i * 30.2, 116 + (i % 3) * 2, 16, 32, 6, 44, 1.4, { r: [0.5, 0, 0] }); for (let i = 0; i < 26; i++) g.cyl(i % 2 ? '#dcb878' : '#cfa765', 25 + i * 50, 70, 5, 4, 4, 60); for (const [x, c] of [[190, '#ff6f61'], [260, '#ffd23f'], [1040, '#4fb0e8'], [1110, '#ff8fb8']] as const) { g.ball(c, x, 76, 12, 15, 36, 4, { g: 0.6 }); g.box('#ffffff', x, 76, 15.4, 3, 60, 1.6, 0.6); } },
    props: (g) => { for (const [x, z, s] of [[-95, 60, 1.1], [1400, 70, 1.15], [-110, 520, 1], [1405, 560, 1], [200, -150, 1.15], [1090, -150, 1.15]] as const) palm(g, x, z, s); parasol(g, -90, 290, '#ff6f61'); parasol(g, 1395, 320, '#ffd23f'); for (const [x, z, c] of [[-60, 400, '#ff8fb8'], [1370, 430, '#4fb0e8'], [320, 700, '#ff6f61'], [980, 700, '#ffd23f']] as const) { g.ball(c, x, 17, z, 17, 17, 17, { g: 0.7 }); g.ball('#ffffff', x, 18.4, z + 1, 16.4, 16.6, 6, { g: 0.7 }); } for (let i = 0; i < 10; i++) { const x = 60 + i * 130, z = 650 + ((i * 47) % 90); if (i % 2) rock(g, x, z, 0.5); else for (let k = 0; k < 5; k++) g.ball('#ff9a5c', x + Math.cos(k * 1.257) * 9, 3, z + Math.sin(k * 1.257) * 9, 8, 3, 3.6, { r: [0, -k * 1.257, 0] }); } },
  },
  { // 달콤 디저트 카페
    floor: 'check', check: '#ffc3d6', awning: true, wall: '#fff3f7', wall2: '#a5e0cc', trim: '#ff9dbb', body: '#ffb9cf', light: { ...DAY, sun: '#fff0e8', sky: '#fff8fc', ground: '#f4cfe0', amb: 1.7, pow: 1.8 },
    wallProps: (g) => { awning(g, ['#ff9dbb', '#ffffff']); for (const x of [210, 1090]) window3(g, x, '#ffffff', '#fff0c9', 150); for (const [x, c] of [[350, '#ff9dbb'], [420, '#a5e0cc'], [490, '#ffe08a'], [810, '#c9b4f4'], [880, '#ff9dbb'], [950, '#a5e0cc']] as const) { g.ring(c, x, 76, 10, 14, 7, { r: [1.57, 0, 0], g: 0.5 }); for (let i = 0; i < 6; i++) g.ball(['#ffffff', '#ff5f8a', '#ffd23f'][i % 3]!, x + Math.cos(i) * 14, 76 + Math.sin(i) * 14, 17, 2, 2, 1.4); } },
    props: (g) => { for (const [x, z, a, b] of [[-85, 110, '#ffd0de', '#ff7fa5'], [1390, 130, '#fff0c9', '#8a4a2a'], [-85, 470, '#d9f5e8', '#6fc9a8'], [1390, 480, '#ffd0de', '#ff7fa5']] as const) cake(g, x, z, a, b); for (const [x, z, c] of [[-80, 290, '#ff8fb4'], [1385, 300, '#a893ee']] as const) cone3(g, x, z, c); for (let i = 0; i < 9; i++) { const c = ['#ff9dbb', '#a5e0cc', '#ffe08a', '#c9b4f4'][i % 4]!; g.at(90 + i * 140, 0, 676, [0, 0, 0], 1, () => { g.cyl(c, 0, 10, 0, 27, 25, 14, { g: 0.3 }); g.cyl('#ffffff', 0, 19, 0, 24, 24, 7); g.cyl(c, 0, 29, 0, 25, 27, 14, { g: 0.3 }); }); } },
  },
  { // 눈 내리는 산장
    floor: 'wood', wall: '#b9774a', wall2: '#8a5230', trim: '#ffffff', body: '#c07a4e', light: { ...DAY, sun: '#ffe6c4', sky: '#f4f9ff', ground: '#c9d6e6', pow: 1.85 },
    wallProps: (g) => { for (const y of [62, 78, 94, 110]) g.cyl(y % 32 ? '#a9683d' : '#c28252', W / 2, y, 3, 8, 8, W, { r: [0, 0, 1.57] }); for (const x of [230, 1070]) { window3(g, x, '#ffffff', '#cfe8ff', 130); g.ball('#ffffff', x, 54, 12, 66, 7, 9); } for (let i = 0; i < 27; i++) g.ball('#ffffff', i * 50, 128, 4, 30, 9 + (i % 3) * 2, 16); bulbs(g, 112, 16, ['#ff6b5a', '#ffd23f', '#6fc06a', '#5fb8f0']); for (const x of [400, 900]) { g.ring('#3f8a4c', x, 80, 14, 17, 6, { r: [1.57, 0, 0] }); g.ball('#e8443a', x, 62, 20, 6, 5, 4); } },
    props: (g) => { for (const [x, z, s] of [[-95, 40, 1.1], [-120, 230, 1], [1395, 50, 1.1], [1430, 260, 1], [-95, 590, 1], [1400, 600, 1.1], [90, -110, 1.1], [330, -150, 1.2], [970, -150, 1.2], [1210, -110, 1.1]] as const) snowTree(g, x, z, s); snowman(g, -85, 410); snowman(g, 1385, 430); for (let i = 0; i < 13; i++) g.ball('#ffffff', 20 + i * 108, 0, 668 + ((i * 53) % 70), 34 + (i % 3) * 10, 12 + (i % 2) * 7, 24); },
  },
  { // 우주 정거장
    floor: 'tile', wall: '#7f8cb8', wall2: '#55619a', trim: '#dfe7f7', body: '#8492c4', light: { sky: '#dce4ff', ground: '#7a78b8', amb: 1.85, sun: '#fff0d8', pow: 1.75, dir: [-4, 9, 6] },
    wallProps: (g) => { g.box('#5fe0ff', 650, 48, 7, W, 3.5, 3.5, 1.2, { glow: 1.7, g: 0 }); for (const x of [150, 270, 390, 910, 1030, 1150]) { g.cyl('#dfe7f7', x, 85, 3, 33, 33, 8, { r: [1.57, 0, 0], g: 0.8 }); g.cyl('#141736', x, 85, 6, 26, 26, 6, { r: [1.57, 0, 0], g: 0.6 }); for (let i = 0; i < 4; i++) g.ball('#fff6c8', x - 13 + ((i * 17 + x) % 27), 74 + ((i * 11) % 22), 9.4, 2, 2, 1, { glow: 1.7 }); } g.ball('#ff9a6b', 270, 88, 9, 11, 11, 2, { glow: 1.2 }); g.ball('#8fd0ff', 1030, 82, 9, 13, 13, 2, { glow: 1.2 }); for (let i = 0; i < 8; i++) g.ball(['#ff6b5a', '#ffd23f', '#6be08a'][i % 3]!, 470 + (i > 3 ? 220 : 0) + i * 20, 108, 8, 4.4, 4.4, 3, { glow: 1.6 }); },
    props: (g) => { planet(g, -110, 90, 52, '#ff9a6b', '#ffc79a', true); planet(g, 1420, 420, 58, '#7fc4ff', '#c4e6ff', false); planet(g, 250, -190, 60, '#b79aff', '#e0d0ff', true); planet(g, 1020, -210, 46, '#ffd86b', '#fff0b4', false); rocket(g, -90, 400); rocket(g, 1400, 190); for (let i = 0; i < 44; i++) g.ball('#fff6c8', -260 + ((i * 397) % 1820), 6, i % 3 ? 650 + ((i * 61) % 150) : -240 + ((i * 47) % 150), 3 + (i % 3), 3 + (i % 3), 3 + (i % 3), { glow: 1.7, g: 0 }); for (let i = 0; i < 6; i++) rock(g, 120 + i * 210, 690, 0.8 + (i % 3) * 0.25); },
  },
];
const awning = (g: Geo, cols: string[]) => { for (let i = 0; i < 26; i++) { const c = cols[i % cols.length]!; g.box(c, 25 + i * 50, 117, 20, 50, 6, 46, 1.5, { r: [0.42, 0, 0], g: 0.25 }); g.ball(c, 25 + i * 50, 106, 40, 25, 9, 3); } };
function blossom(g: Geo, x: number, z: number, s: number) { g.at(x, 0, z, [0, x, 0], s, () => { g.cyl('#7a5040', 0, 28, 0, 7, 11, 58, { r: [0, 0, 0.08] }); for (const [a, y, b, r, c] of [[0, 84, 0, 34, '#ffb7cc'], [-27, 70, 8, 25, '#ffc9d9'], [27, 72, 4, 26, '#ffa9c2'], [4, 72, 24, 24, '#ffd6e2'], [-6, 74, -24, 25, '#ffb0c7'], [6, 106, 2, 20, '#ffd6e2']] as const) g.ball(c, a, y, b, r, r * 0.8, r); }); }
function stoneLamp(g: Geo, x: number, z: number) { g.cyl('#a9adb2', x, 5, z, 24, 26, 10); g.cyl('#b9bdc2', x, 28, z, 9, 11, 38); g.box('#a9adb2', x, 50, z, 44, 7, 44, 2); g.box('#ffe3a0', x, 64, z, 26, 22, 26, 2, { glow: 1.3, g: 0 }); g.cone('#8f949a', x, 87, z, 38, 24); g.ball('#8f949a', x, 100, z, 6); }
function oven(g: Geo, x: number, z: number) { g.at(x, 0, z, [0, 0.5, 0], 1, () => { g.cyl('#a5543a', 0, 20, 0, 58, 62, 40); g.dome('#d98a5a', 0, 40, 0, 58, 54, 58); for (let i = 0; i < 9; i++) g.box('#c2704a', Math.sin(i * 0.4 - 1.6) * 30, 44 + Math.cos(i * 0.4 - 1.6) * 34, 50, 11, 9, 14, 2, { r: [0, 0, -(i * 0.4 - 1.6)] }); g.ball('#2b1710', 0, 48, 45, 25, 25, 15); g.ball('#ff8a2a', 0, 40, 53, 14, 12, 8, { glow: 1.5, g: 0 }); g.ball('#ffd84a', 0, 37, 58, 8, 7, 5, { glow: 1.6, g: 0 }); g.cyl('#a5543a', 0, 104, -14, 13, 15, 44); }); }
function palm(g: Geo, x: number, z: number, s: number) { g.at(x, 0, z, [0, x, 0], s, () => { for (let i = 0; i < 6; i++) g.cyl(i % 2 ? '#b98552' : '#a87445', i * i * 0.8, 10 + i * 18, 0, 7.5, 9.5, 19, { r: [0, 0, -0.04 * i] }); g.at(22, 116, 0, [0, 0, 0], 1, () => { for (let i = 0; i < 7; i++) { const a = i * 0.9; g.at(0, 0, 0, [0, a, 0], 1, () => { g.ball(i % 2 ? '#3fae5a' : '#5cc66a', 24, 2, 0, 27, 4, 9, { r: [0, 0, -0.12] }); g.ball(i % 2 ? '#3fae5a' : '#5cc66a', 50, -10, 0, 17, 3.4, 7, { r: [0, 0, -0.75] }); }); } for (const a of [0, 2, 4]) g.ball('#7a4a28', Math.cos(a) * 9, -7, Math.sin(a) * 9, 8); }); }); }
function parasol(g: Geo, x: number, z: number, c: string) { g.cyl('#f4ecdc', x, 48, z, 3, 3, 96); for (let i = 0; i < 8; i++) g.at(x, 84, z, [0, i * 0.785, 0], 1, () => g.ball(i % 2 ? '#ffffff' : c, 25, 6, 0, 29, 7, 20, { r: [0, 0, -0.42], g: 0.2 })); g.ball(c, x, 101, z, 6); g.box(c, x + 6, 4, z + 52, 48, 4, 74, 1.6, { r: [0, 0.2, 0] }); g.box('#ffffff', x + 6, 6.4, z + 52, 12, 1.4, 72, 0.5, { r: [0, 0.2, 0] }); }
function cake(g: Geo, x: number, z: number, a: string, b: string) { g.cyl('#ffffff', x, 14, z, 7, 26, 28, { g: 0.7 }); g.cyl('#ffffff', x, 30, z, 46, 44, 5, { g: 0.7 }); g.cyl(a, x, 47, z, 38, 38, 30); g.cyl(b, x, 62, z, 39, 39, 6, { g: 0.5 }); for (let i = 0; i < 10; i++) { const k = i * 0.628; g.ball(b, x + Math.cos(k) * 37, 56, z + Math.sin(k) * 37, 6, 9 + (i % 3) * 3, 6, { g: 0.5 }); g.ball('#ffffff', x + Math.cos(k) * 28, 68, z + Math.sin(k) * 28, 7, 6, 7); } g.ball('#e8304a', x, 74, z, 11, 12, 11, { g: 0.7 }); }
function cone3(g: Geo, x: number, z: number, c: string) { g.cone('#e3a659', x, 36, z, 27, 74, { r: [Math.PI, 0, 0] }); g.ring('#f0bd74', x, 72, z, 24, 5); g.ball(c, x, 90, z, 29, 26, 29, { g: 0.3 }); g.ball('#fff4e0', x, 116, z, 22, 20, 22, { g: 0.3 }); g.ball('#e8304a', x, 139, z, 8, 8, 8, { g: 0.8 }); g.cyl('#ffffff', x, 3, z, 22, 26, 6); }
function snowTree(g: Geo, x: number, z: number, s: number) { g.at(x, 0, z, [0, x * 0.7, 0], s, () => { g.cyl('#7d5330', 0, 14, 0, 7, 9, 30); for (const [y, r, h] of [[45, 42, 52], [72, 34, 46], [98, 25, 40]] as const) { g.cone('#3f8a68', 0, y, 0, r, h); g.cone('#ffffff', 0, y + h * 0.17, 0, r * 0.68, h * 0.68); } }); }
function snowman(g: Geo, x: number, z: number) { g.at(x, 0, z, [0, 0, 0], 1, () => { g.ball('#ffffff', 0, 26, 0, 33, 30, 33); g.ball('#ffffff', 0, 70, 0, 24, 23, 24); for (const k of [-8, 8]) g.ball('#2b2b30', k, 76, 21.5, 3); g.cone('#ff8a25', 0, 69, 30, 4.4, 18, { r: [1.57, 0, 0] }); g.ring('#e8443a', 0, 52, 0, 19, 6); g.box('#e8443a', 13, 38, 25, 10, 26, 5, 2, { r: [-0.2, 0, 0.1] }); g.cyl('#3a4a6b', 0, 92, 0, 25, 25, 4); g.cyl('#3a4a6b', 0, 105, 0, 16, 17, 24); g.cyl('#e8443a', 0, 97, 0, 17.6, 17.8, 6); for (const y of [20, 34]) g.ball('#2b2b30', 0, y, 32, 3); }); }
function planet(g: Geo, x: number, z: number, r: number, c: string, c2: string, ring: boolean) { g.ball(c, x, r * 0.9, z, r, r, r, { g: 0.4 }); g.ball(c2, x - r * 0.3, r * 1.45, z + r * 0.5, r * 0.4, r * 0.16, r * 0.3, { r: [0.8, 0, 0.3] }); g.ball(c2, x + r * 0.42, r * 0.95, z + r * 0.8, r * 0.22, r * 0.18, r * 0.12); if (ring) g.ring('#fff0c9', x, r * 0.95, z, Math.round(r * 1.45), 4, { r: [0.35, 0, 0.25], g: 0.4 }); }
function rocket(g: Geo, x: number, z: number) { g.lathe('#f6f8ff', x, 14, z, [[0, 0], [17, 0], [25, 26], [24, 60], [14, 88], [0, 100]], { g: 0.7 }); g.lathe('#ff5a5f', x, 14, z, [[19, 76], [14.6, 88.5], [0, 101]], { g: 0.6 }); for (let i = 0; i < 3; i++) g.at(x, 0, z, [0, i * 2.094 + 0.5, 0], 1, () => g.box('#ff5a5f', 28, 22, 0, 20, 34, 6, 2.6, { r: [0, 0, 0.3], g: 0.5 })); g.cyl('#4a5f9e', x, 66, z + 22, 11, 11, 6, { r: [1.57, 0, 0], g: 0.6 }); g.cyl('#9fe4ff', x, 66, z + 24, 8, 8, 5, { r: [1.57, 0, 0], glow: 1.2, g: 0.9 }); g.cone('#ffb03a', x, 6, z, 12, 24, { r: [Math.PI, 0, 0], glow: 1.5, g: 0 }); }
function heart(g: Geo, x: number, y: number, z: number, c: string, s: number) { g.ball(c, x - 4.4 * s, y + 3 * s, z, 7 * s, 7 * s, 4 * s, { g: 0.4 }); g.ball(c, x + 4.4 * s, y + 3 * s, z, 7 * s, 7 * s, 4 * s, { g: 0.4 }); g.box(c, x, y - 2 * s, z, 12 * s, 12 * s, 6 * s, 1.6, { r: [0, 0, 0.785], g: 0.4 }); }
function flower(g: Geo, x: number, z: number, i: number) { const c = ['#ff8fae', '#ffffff', '#ffd94f', '#b69cff'][i % 4]!; g.cyl('#4fa045', x, 8, z, 1.6, 1.6, 16); for (let k = 0; k < 5; k++) { const a = k * 1.257; g.ball(c, x + Math.cos(a) * 6, 17, z + Math.sin(a) * 6, 5, 2.4, 5); } g.ball('#ffb52e', x, 18.5, z, 3.6); }
function bigBottle(g: Geo, x: number, z: number, c: string) { g.lathe(c, x, 0, z, [[0, 0], [26, 0], [29, 5], [29, 62], [22, 74], [0, 76]], { g: 0.6 }); g.cone(c, x, 90, z, 11, 32); g.cyl('#fff6e4', x, 34, z, 29.6, 29.6, 24); }
function candle(g: Geo, x: number, y: number, z: number) { g.cyl('#fffaf0', x, y + 9, z, 4, 4, 18); g.ball('#ffcf4a', x, y + 23, z, 3.4, 6, 3.4, { glow: 1.6, g: 0 }); g.cyl('#e9c46a', x, y + 1, z, 9, 10, 3, { g: 0.9 }); }
function balloons(g: Geo, x: number, z: number) { for (const [dx, y, dz, c] of [[-15, 108, 0, '#ff6f96'], [15, 116, 6, '#ffd34d'], [0, 134, -8, '#8fb8ff'], [4, 98, 16, '#b69cff']] as const) { g.ball(c, x + dx, y, z + dz, 17, 20, 17, { g: 0.9 }); g.cyl('#ffffff', x + dx * 0.5, (y - 20) / 2 + 8, z + dz * 0.5, 0.8, 0.8, y - 30, { r: [0, 0, -dx * 0.009] }); } g.box('#e9c46a', x, 7, z, 24, 14, 24, 3); }
function barrel(g: Geo, x: number, z: number) { g.lathe('#a5683a', x, 0, z, [[0, 0], [24, 0], [31, 20], [31, 40], [24, 62], [0, 62]], { g: 0.2 }); for (const y of [12, 48]) g.ring('#6d7486', x, y, z, 28, 2.4, { g: 0.8 }); g.cyl('#8a532b', x, 62, z, 21, 21, 2); }
function rock(g: Geo, x: number, z: number, s: number) { g.ball('#a9adb2', x, 6 * s, z, 20 * s, 14 * s, 15 * s, { r: [0, x, 0] }); g.ball('#c0c4c8', x + 12 * s, 4 * s, z + 5 * s, 11 * s, 8 * s, 9 * s); }
function fire(g: Geo, x: number, z: number) { for (let i = 0; i < 7; i++) { const a = i * 0.9; g.ball('#9a9fa6', x + Math.cos(a) * 34, 6, z + Math.sin(a) * 34, 11, 9, 10); } for (const a of [0.4, 1.5, 2.6]) g.cyl('#7d5330', x, 10, z, 6, 6, 54, { r: [0, a, 1.45] }); g.cone('#ff7a1c', x, 36, z, 18, 50, { glow: 1.5, g: 0 }); g.cone('#ffc93d', x + 4, 30, z + 8, 11, 34, { glow: 1.6, g: 0 }); }
function tent(g: Geo, x: number, z: number) { g.at(x, 0, z, [0, -0.5, 0], 1, () => { for (const s of [-1, 1]) g.box(s > 0 ? '#ffb347' : '#ff9238', s * 30, 44, 0, 7, 108, 120, 2, { r: [0, 0, s * 0.6] }); g.cone('#5a3a2a', 0, 34, 58, 26, 70); g.cyl('#7d5330', 0, 92, 0, 3, 3, 130, { r: [1.57, 0, 0] }); }); }
function vending(g: Geo, x: number, z: number) { g.box('#e8443a', x, 62, z, 66, 124, 48, 5, { g: 0.5 }); g.box('#cfefff', x, 74, z + 23, 48, 70, 5, 2, { glow: 1.35, g: 0 }); for (let i = 0; i < 6; i++) g.cyl(['#ff7a3c', '#4fb04a', '#3f8fd8'][i % 3]!, x - 15 + (i % 3) * 15, 62 + Math.floor(i / 3) * 26, z + 27, 5, 5, 16, { g: 0.8 }); g.box('#2b2f58', x, 24, z + 24, 42, 14, 4, 2); }
function building(g: Geo, x: number, z: number, i: number) { const h = 110 + ((i * 53) % 110); g.box(['#30366e', '#3a4080', '#292e60'][i % 3]!, x, h / 2 - 30, z, 84, h, 60, 0); for (let y = 30; y < h - 40; y += 24) for (const dx of [-24, 0, 24]) if ((i * 7 + y + dx) % 5) g.box('#ffdf8a', x + dx, y, z + 31, 11, 12, 2, 0, { glow: 1.25, g: 0 }); }

// ---- 조리대와 기구 ----
function station(g: Geo, t: TileDef, th: { top: string; front: string }, look: Look, open: (dx: number, dy: number) => boolean) {
  const camp = look.floor === 'grass', T = 50;
  g.at((t.x + 0.5) * 100, 0, (t.y + 0.5) * 100, [0, 0, 0], 1, () => {
    if (t.t === 'trash') {
      g.box('#5f7f93', 0, 24, 0, 78, 46, 72, 7, { g: 0.4 }); g.box('#7fa3b8', 0, 47, 0, 90, 8, 84, 4, { g: 0.5 }); g.box('#1c2229', 0, 51, 4, 66, 2, 52, 1, { g: 0 });
      g.at(0, 53, -36, [-1.15, 0, 0], 1, () => { g.box('#8fb4c9', 0, 2, 34, 86, 7, 70, 3.4, { g: 0.5 }); g.box('#4b6677', 0, 7, 56, 34, 6, 6, 2.4); }); // 젖혀 둔 뚜껑
      g.ball('#ffd23d', 14, 52, 12, 13, 4, 6, { r: [0, 0.5, 0.2] }); g.ball('#f4f0e6', -14, 52, 8, 9, 6, 8); g.ball('#8cbf5a', -2, 52, 20, 8, 3.4, 6);
      g.box('#ffffff', 0, 24, 36.4, 26, 26, 2, 1); g.box('#5f7f93', 0, 21, 37.6, 13, 14, 2, 1); g.box('#5f7f93', 0, 30.5, 37.6, 18, 3, 2, 0.8);
      return;
    }
    // 몸통
    g.box(look.body, 0, 22, 0, 98, 40, 98, 2); g.box('#4a3b35', 0, 3, 0, 92, 6, 92, 0);
    if (open(0, 1)) {
      if (camp) for (const y of [13, 25, 37]) g.box('#8f5f34', 0, y, 49, 96, 9, 4, 2);
      else { g.box(th.front, 0, 23, 49, 84, 30, 4, 2.4, { g: 0.3 }); g.box(look.body, 0, 23, 50.6, 66, 17, 3, 2, { g: 0.3 }); g.cap('#ffe3a3', 0, 33, 53, 2.2, 14, { g: 0.9 }); }
    }
    for (const s of [-1, 1]) if (open(s, 0)) g.box(camp ? '#8f5f34' : th.front, s * 49, 23, 0, 4, 28, 80, 2.4, { g: 0.3 });
    const top = (c: string, gl = 0.3) => g.box(c, 0, T - 5, 0, 99, 10, 99, 4, { g: gl });
    switch (t.t) {
      case 'pot': case 'pan': case 'grill':
        top('#464e62', 0.7);
        if (open(0, 1)) for (const x of [-26, 0, 26]) g.cyl(t.t === 'grill' ? '#ff9a3c' : '#eef2f8', x, T - 13, 52, 6, 6, 5, { r: [1.57, 0, 0], g: 0.7 });
        if (t.t === 'grill') {
          g.box('#23272f', 0, T + 3, 0, 86, 10, 76, 3); g.box('#ff5a1c', 0, T + 6, 0, 76, 5, 66, 1, { glow: 1.2, g: 0 });
          for (let i = 0; i < 14; i++) g.ball(i % 3 ? '#4a2018' : '#ffb03a', -32 + ((i * 29) % 66), T + 8, -26 + ((i * 17) % 54), 6.5, 4, 6, { glow: i % 3 ? 1 : 1.5, g: 0 });
          for (let i = 0; i < 9; i++) g.cyl('#aab4c4', -34 + i * 8.5, T + 14, 0, 1.7, 1.7, 72, { r: [1.57, 0, 0], g: 0.9 }); for (const z of [-36, 36]) g.box('#8b95a7', 0, T + 13, z, 82, 5, 5, 1.6, { g: 0.8 });
        } else { g.ring('#22262f', 0, T + 2, 0, 30, 4); g.cyl('#2d323e', 0, T, 0, 26, 26, 3); for (let i = 0; i < 4; i++) g.box('#22262f', Math.cos(i * 1.57 + 0.78) * 26, T + 4, Math.sin(i * 1.57 + 0.78) * 26, 22, 4, 5, 1, { r: [0, -i * 1.57 - 0.78, 0] }); }
        break;
      case 'sink':
        for (const s of [-1, 1]) { g.box('#dfe8f0', s * 43, T - 5, 0, 13, 10, 99, 3, { g: 0.9 }); g.box('#dfe8f0', 0, T - 5, s * 41, 99, 10, 17, 3, { g: 0.9 }); }
        g.box('#8b99a8', 0, T - 22, 0, 76, 4, 68, 0, { g: 0.6 }); g.box('#5fc1f0', 0, T - 11, 0, 78, 3, 70, 0.6, { g: 1, glow: 1.08 });
        for (const [x, z, r] of [[-24, 18, 7], [-14, 24, 5], [26, 20, 6], [20, -20, 5], [-28, 6, 4]] as const) g.ball('#ffffff', x, T - 9, z, r, r * 0.6, r, { g: 0.8 });
        g.cyl('#c3cedb', 0, T + 12, -41, 4, 5, 26, { g: 1 }); g.box('#c3cedb', 0, T + 24, -30, 8, 6, 28, 2.8, { g: 1 }); g.cyl('#c3cedb', 0, T + 19, -18, 3.4, 3.4, 7, { g: 1 }); g.ball('#ff6b5a', -15, T + 4, -41, 5); g.ball('#4aa3ef', 15, T + 4, -41, 5);
        break;
      case 'rack':
        top('#bfe8d6'); g.box('#8fcdb4', 0, T + 1, 0, 80, 3, 76, 1.4); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) g.cyl('#ffffff', s * 38, T + 8, -30 + i * 12, 1.8, 1.8, 16, { g: 0.8 }); for (const s of [-1, 1]) g.cyl('#ffffff', s * 38, T + 16, 0, 2, 2, 64, { r: [1.57, 0, 0], g: 0.8 });
        break;
      case 'return':
        top('#f0c27a'); g.box('#d9a050', 0, T + 1, 0, 82, 3, 78, 2); g.box('#fff3dc', 0, T + 2.4, 0, 74, 2, 70, 1);
        g.ring('#d9803a', -2, T + 4, 0, 17, 3.4, { arc: 4.6 }); g.cone('#d9803a', -2, T + 4, 17, 8, 15, { r: [0, 0, -1.57] });
        break;
      case 'serve': {
        top('#2fa564', 0.4); g.box('#1f7f4a', 0, T + 0.6, 0, 88, 2.4, 88, 2); for (const s of [-1, 1]) g.box('#ffd34d', 0, T + 2, s * 43, 92, 4, 5, 1.8, { g: 0.7 });
        // 바깥쪽 차양(카메라 쪽 줄은 시야를 가리므로 낮은 종만)
        const side = t.x === 0 ? -1 : t.x === COLS - 1 ? 1 : 0;
        if (side) { for (let i = 0; i < 5; i++) g.box(i % 2 ? '#ffffff' : '#ff6a4d', side * 62, 100 - 0, -40 + i * 20, 46, 5, 20, 1.6, { r: [0, 0, side * -0.22], g: 0.3 }); for (const z of [-46, 46]) g.cyl('#ffffff', side * 48, 55, z, 2.6, 2.6, 90, { g: 0.6 }); }
        break;
      }
      case 'box':
        g.box('#5d3b1f', 0, T - 2, 0, 84, 8, 84, 0); for (const s of [-1, 1]) { g.box('#c98d50', 0, T + 3, s * 44, 98, 17, 8, 2.4); g.box('#c98d50', s * 44, T + 3, 0, 8, 17, 90, 2.4); for (const q of [-1, 1]) g.ball('#7a4c25', s * 42, T + 3, q * 47.6, 2.4); }
        g.box('#e3ad6c', 0, T + 3, 48.6, 70, 7, 2, 0.8);
        break;
      case 'board':
        top(th.top); g.box('#b97b3f', 0, T + 1.6, 0, 82, 4, 66, 1.6); g.box('#efc083', 0, T + 3.6, 0, 80, 4, 64, 1.8, { g: 0.2 }); for (const z of [-18, 0, 18]) g.box('#dba764', -4, T + 5.6, z, 62, 0.8, 1.6, 0); g.cyl('#8a5a2e', 33, T + 5.4, -24, 4, 4, 1);
        break;
      default: top(th.top);
    }
  });
}

/** 바닥 그림: 타일 무늬 + 조리대 아래로 번지는 부드러운 그늘(가짜 그림자) */
function floorTexture(stage: number, look: Look): CanvasTexture {
  const P = 76, c = document.createElement('canvas'); c.width = COLS * P; c.height = ROWS * P;
  const g = c.getContext('2d')!, th = STAGES[stage]!.theme, map = STAGES[stage]!.map;
  const rnd = (n: number) => { const v = Math.sin(n * 127.1) * 43758.5; return v - Math.floor(v); };
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const X = x * P, Y = y * P;
    g.fillStyle = (x + y) % 2 ? th.floorB : th.floorA; g.fillRect(X, Y, P, P);
    if (look.floor === 'check') { for (let i = 0; i < 4; i++) { g.fillStyle = (i % 2) !== (i > 1 ? 1 : 0) ? (look.check ?? '#ff9f94') : '#fff6ea'; g.fillRect(X + (i % 2) * P / 2, Y + Math.floor(i / 2) * P / 2, P / 2, P / 2); } }
    else if (look.floor === 'wood') for (let i = 0; i < 3; i++) { const k = rnd(y * 31 + i * 7 + Math.floor((x + i) / 2)); g.fillStyle = `hsl(${24 + k * 6} ${42 + k * 10}% ${66 + k * 9}%)`; g.fillRect(X, Y + i * P / 3, P, P / 3); g.fillStyle = 'rgba(90,50,30,.28)'; g.fillRect(X, Y + i * P / 3, P, 1.6); if ((x + i) % 2 === 0) g.fillRect(X, Y + i * P / 3, 1.6, P / 3); }
    else if (look.floor === 'grass') { for (let i = 0; i < 9; i++) { const a = rnd(x * 17 + y * 91 + i), b = rnd(x * 7 + y * 13 + i * 3); g.strokeStyle = i % 2 ? '#7fb65f' : '#b3dc8c'; g.lineWidth = 2.4; g.lineCap = 'round'; g.beginPath(); g.moveTo(X + a * P, Y + b * P); g.lineTo(X + a * P + (a - 0.5) * 8, Y + b * P - 8); g.stroke(); } }
    else if (look.floor === 'mat') { g.fillStyle = (x + y) % 2 ? '#e3d79a' : '#d9cb88'; g.fillRect(X, Y, P, P); g.strokeStyle = 'rgba(120,105,40,.16)'; g.lineWidth = 2; for (let i = 1; i < 9; i++) { g.beginPath(); if ((x + y) % 2) { g.moveTo(X, Y + i * P / 9); g.lineTo(X + P, Y + i * P / 9); } else { g.moveTo(X + i * P / 9, Y); g.lineTo(X + i * P / 9, Y + P); } g.stroke(); } g.fillStyle = '#5f7a4a'; if ((x + y) % 2) { g.fillRect(X, Y, P, 5); g.fillRect(X, Y + P - 5, P, 5); } else { g.fillRect(X, Y, 5, P); g.fillRect(X + P - 5, Y, 5, P); } }
    else if (look.floor === 'sand') { for (let i = 0; i < 16; i++) { const a = rnd(x * 17 + y * 91 + i), b = rnd(x * 7 + y * 13 + i * 3); g.fillStyle = i % 2 ? 'rgba(176,130,60,.28)' : 'rgba(255,250,225,.7)'; g.beginPath(); g.arc(X + a * P, Y + b * P, 1.4 + b * 1.6, 0, 7); g.fill(); } g.strokeStyle = 'rgba(190,145,75,.22)'; g.lineWidth = 3; g.beginPath(); g.moveTo(X, Y + P * 0.5); g.quadraticCurveTo(X + P * 0.25, Y + P * 0.36, X + P * 0.5, Y + P * 0.5); g.quadraticCurveTo(X + P * 0.75, Y + P * 0.64, X + P, Y + P * 0.5); g.stroke(); }
    if (look.floor === 'tile') { g.strokeStyle = th.kind === 'night' ? 'rgba(160,175,255,.25)' : 'rgba(255,255,255,.85)'; g.lineWidth = 3; g.strokeRect(X + 1, Y + 1, P - 2, P - 2); g.fillStyle = 'rgba(255,255,255,.12)'; g.beginPath(); g.moveTo(X + 6, Y + 6); g.lineTo(X + P * 0.55, Y + 6); g.lineTo(X + 6, Y + P * 0.55); g.fill(); }
  }
  g.shadowColor = 'rgba(50,25,20,.75)'; g.shadowBlur = P * 0.34; g.shadowOffsetX = 0; g.shadowOffsetY = P * 0.06; g.fillStyle = '#5a4538';
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (!'.12'.includes(map[y]![x]!)) g.fillRect(x * P + 3, y * P + 3, P - 6, P - 6);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; return t;
}
function signTexture(stage: number): CanvasTexture {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96; const g = c.getContext('2d')!, s = STAGES[stage]!;
  g.fillStyle = '#5a3a2a'; g.beginPath(); g.roundRect(2, 2, 508, 92, 30); g.fill(); g.fillStyle = '#fff6df'; g.beginPath(); g.roundRect(10, 10, 492, 76, 24); g.fill();
  g.fillStyle = '#5a3a2a'; g.font = '46px Jua, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(`${s.emoji} ${s.name}`, 256, 51, 460);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; return t;
}

export interface Kitchen { group: Group; light: Light; dispose: () => void }
export function buildKitchen(stage: number, mat: Material): Kitchen {
  const th = STAGES[stage]!.theme, look = LOOKS[stage]!, map = STAGES[stage]!.map, group = new Group();
  const open = (x: number, y: number) => { const r = map[y]; return !r || x < 0 || x >= COLS || '.12'.includes(r[x]!); };
  const camp = look.floor === 'grass';
  const furniture = new Mesh(model((g) => { for (const t of stageMap(stage).tiles) station(g, t, th, look, (dx, dy) => open(t.x + dx, t.y + dy)); }, 30), mat);
  const scenery = new Mesh(model((g) => {
    g.box(th.edge, W / 2, -16, H / 2, W + 34, 30, H + 34, 6); // 받침
    g.at(W / 2, 0, -9, [0, 0, 0], 1, () => {
      if (camp) { for (let i = 0; i < 27; i++) g.at(-W / 2 + i * 50, 0, 0, [0, 0, 0], 1, () => { g.cyl(i % 2 ? '#9a6a3a' : '#a97845', 0, 32, 0, 11, 12, 78 + (i % 3) * 8); }); for (const y of [30, 56]) g.cyl('#7d5330', 0, y, 8, 5, 5, W, { r: [0, 0, 1.57] }); }
      else { g.box(look.wall, 0, 62, -3, W + 34, 124, 12, 3); g.box(look.wall2, 0, 24, 3, W + 34, 48, 8, 2); g.box(look.trim, 0, 126, -1, W + 44, 9, 20, 3.4, { g: 0.4 }); for (const s of [-1, 1]) g.box(look.trim, s * (W / 2 + 14), 62, 0, 14, 128, 18, 4, { g: 0.4 }); }
    });
    g.at(0, 0, -9, [0, 0, 0], 1, () => look.wallProps(g)); g.at(0, -30, 0, [0, 0, 0], 1, () => look.props(g));
  }), mat);
  furniture.castShadow = furniture.receiveShadow = scenery.receiveShadow = scenery.castShadow = true;
  const ft = floorTexture(stage, look), floorM = new MeshLambertMaterial({ map: ft }), floor = new Mesh(new PlaneGeometry(COLS, ROWS).rotateX(-Math.PI / 2), floorM);
  floor.position.set(COLS / 2, 0.001, ROWS / 2); floor.receiveShadow = true;
  const gm = new MeshLambertMaterial({ color: th.bg }), ground = new Mesh(new PlaneGeometry(90, 70).rotateX(-Math.PI / 2), gm);
  ground.position.set(COLS / 2, -0.3, ROWS / 2); ground.receiveShadow = true;
  // 바깥 바닥의 물방울 무늬
  const dots = new Mesh(model((g) => { for (let z = -6; z < 14; z++) for (let x = -7; x < 21; x++) if ((x + z) % 2 === 0 && !(x > -1 && x < 13 && z > -1 && z < 6)) g.wedge(th.bg2, x * 100 + 50, -29.6, z * 100 + 50, 18, 0.4, 6.283, { g: 0 }); }), mat);
  const st = signTexture(stage), sm = new MeshBasicMaterial({ map: st, transparent: true, side: DoubleSide }), sign = new Mesh(new PlaneGeometry(3.3, 0.62), sm);
  sign.position.set(COLS / 2, camp ? 1.0 : look.awning ? 1.46 : 1.24, look.awning ? 0.46 : 0.12); sign.rotation.x = -0.35;
  group.add(ground, dots, scenery, floor, furniture, sign);
  return {
    group, light: look.light,
    dispose() { for (const m of [furniture, scenery, floor, ground, dots, sign]) m.geometry.dispose(); for (const x of [ft, st, floorM, gm, sm]) x.dispose(); },
  };
}
/** 상자 안 재료를 미리 굽는다 */
export const boxFill = (id: string) => food3d(`box:${id}`);
