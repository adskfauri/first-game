// 둥글둥글한 요리사. 몸·머리·손·발을 따로 움직여 걷기·대시·썰기·환호를 만든다. 정면은 +z.
import { Group, Mesh, MeshBasicMaterial, RingGeometry, type Material } from 'three';
import { food3d, knifeModel } from './foods.ts';
import { model, type Geo } from './geo.ts';
import { Reaction, squash } from './juice.ts';
import type { ViewPlayer } from './view.ts';

export const LOOK = [
  { main: '#2f94ea', dark: '#1a64ab', light: '#cfeaff', hair: '#3a2b28' },
  { main: '#ff6f96', dark: '#c93b62', light: '#ffdfe8', hair: '#7c4428' },
  { main: '#3fb765', dark: '#237a40', light: '#d6f5de', hair: '#5a3a22' },
  { main: '#f79a1e', dark: '#a85f08', light: '#ffecc9', hair: '#2f2a3c' },
];
const SKIN = '#ffd9b5';

function body(g: Geo, i: number) {
  const c = LOOK[i]!;
  g.lathe(c.main, 0, 8, 0, [[0, 0], [15, 0], [22, 5], [24.5, 14], [22, 26], [15, 35], [8, 38], [0, 38]], { g: 0.25 });
  // 앞치마
  g.at(0, 0, 1.6, [0, 0, 0], [0.86, 1, 1], () => g.lathe('#ffffff', 0, 9, 0, [[0, 0], [15.5, 0], [22.6, 5], [24.6, 14], [22, 25], [17, 30], [0, 30]], { g: 0.2 }));
  g.box(c.light, 0, 19, 24.5, 17, 9, 3.4, 1.6); g.box(c.main, 0, 23, 25, 17.4, 2, 3.4, 0.8);
  // 뒤 리본, 스카프
  g.ball('#ffffff', -6.5, 27, -22.5, 7, 4.4, 3, { r: [0, 0, 0.4] }); g.ball('#ffffff', 6.5, 27, -22.5, 7, 4.4, 3, { r: [0, 0, -0.4] }); g.ball('#eef2f7', 0, 27, -23.5, 3);
  g.ring(c.dark, 0, 44, 0, 11.5, 4.6, { g: 0.2 }); g.ball(c.dark, 0, 41.5, 13.5, 4); g.ball(c.dark, -4.5, 37, 15.5, 4, 6, 2.4, { r: [0, 0, -0.5] }); g.ball(c.dark, 4.5, 37, 15.5, 4, 6, 2.4, { r: [0, 0, 0.5] });
}
function head(g: Geo, i: number) {
  const c = LOOK[i]!;
  g.ball(SKIN, 0, 24, 0, 28.5, 25.5, 26.5, { g: 0.2 });
  g.ball(SKIN, -28, 21, 0, 5, 6, 4); g.ball(SKIN, 28, 21, 0, 5, 6, 4);
  // 머리카락: 뒤통수를 감싸고 앞머리를 내린다
  g.ball(c.hair, 0, 27, -4.5, 29.6, 26, 26, { g: 0.35 });
  if (i % 2) {
    for (const s of [-1, 1]) { g.ball(c.hair, s * 32, 20, -7, 10, 12, 10, { g: 0.35 }); g.ball(c.hair, s * 34.5, 7, -7, 7, 9, 7, { g: 0.35 }); g.ring(c.main, s * 32.5, 13, -7, 5.6, 2.6, { g: 0.4 }); }
    g.ball(c.hair, -13, 41, 17, 14, 7, 8, { r: [0.6, 0, 0.35], g: 0.35 }); g.ball(c.hair, 11, 42, 17, 15, 6.5, 8, { r: [0.6, 0, -0.4], g: 0.35 });
  } else {
    g.ball(c.hair, 0, 43, 16, 19, 6, 8, { r: [0.6, 0, 0], g: 0.35 }); g.ball(c.hair, 13, 40.5, 17, 9, 5, 6, { r: [0.5, 0, -0.5], g: 0.35 }); for (const s of [-1, 1]) g.ball(c.hair, s * 26, 28, 5, 4, 9, 6);
  }
  // 볼터치·코·입
  for (const s of [-1, 1]) g.ball('#ff9f92', s * 16.5, 15.5, 20.6, 5, 3.2, 2.2, { r: [0, s * 0.6, 0], g: 0 });
  g.ball('#f7bd93', 0, 19.5, 27, 2.8, 2.2, 2);
  g.ball('#8c2f2b', 0, 11.6, 23.4, 4.6, 3, 2, { r: [0.4, 0, 0], g: 0 }); g.ball('#ff8b87', 0, 10.4, 24, 2.8, 1.6, 1.6, { g: 0 }); g.box(SKIN, 0, 14.6, 23.8, 11, 3.2, 3, 1.4);
}
function hat(g: Geo, i: number) {
  const c = LOOK[i]!;
  g.cyl(c.main, 0, 4, 0, 20.5, 21, 8, { g: 0.3 }); g.cyl('#fff', 0, 11, 0, 21, 19.5, 8);
  for (let k = 0; k < 6; k++) { const a = k * 1.047; g.ball('#ffffff', Math.cos(a) * 14.5, 20, Math.sin(a) * 14.5, 13, 10.5, 13); }
  g.ball('#ffffff', 0, 25, 0, 17, 10.5, 17);
  if (i % 2) { g.ball('#fff', -2.6, 5, 21, 3.4, 3.2, 1.5); g.ball('#fff', 2.6, 5, 21, 3.4, 3.2, 1.5); g.ball('#fff', 0, 2.6, 21, 3.2, 3, 1.5); }
  else { g.box('#fff', 0, 4, 20.8, 5.6, 5.6, 1.6, 0.5, { r: [0, 0, 0.785] }); g.box('#fff', 0, 4, 20.8, 5.6, 5.6, 1.6, 0.5); }
}
function eyes(g: Geo) { for (const s of [-1, 1]) { g.ball('#2b1a17', s * 9.6, 0, 0, 4, 5.8, 2.6, { r: [0, s * 0.35, 0], g: 0.8 }); g.ball('#fff', s * 9.6 + 1.4, 2.2, 2, 1.5, 1.7, 1, { glow: 1.3 }); } }

export class Chef {
  root = new Group();
  private tilt = new Group(); private torso: Mesh; private head = new Group(); private eyes: Mesh; private hat: Mesh;
  private hands: Mesh[]; private feet: Mesh[]; private hold: Mesh; private knife: Mesh; private ring: Mesh; private blob: Mesh;
  private yaw = 0; private pop = 0; private key = ''; private lift = 0; private lean = 0; cheer = 0;
  react = new Reaction(); flash = 0; // 밀려남·휘청임, 들고 있는 것이 번쩍이는 남은 시간
  private i: number; private mat: Material; private white: Material;

  constructor(i: number, mat: Material, blobMat: Material, white: Material) {
    this.i = i; this.mat = mat; this.white = white;
    const mk = (f: (g: Geo) => void, ao = 0) => { const m = new Mesh(model(f, ao), mat); m.castShadow = true; return m; };
    this.torso = mk((g) => body(g, i), 34);
    this.eyes = mk(eyes); this.eyes.castShadow = false; this.eyes.position.set(0, 0.225, 0.252);
    this.hat = mk((g) => hat(g, i)); this.hat.position.set(0, 0.42, -0.03); this.hat.rotation.x = -0.12;
    this.head.add(mk((g) => head(g, i)), this.eyes, this.hat); this.head.position.y = 0.45;
    const hand = model((g) => { g.ball(SKIN, 0, 0, 0, 7.6, 7, 7.6); g.cyl('#fff', 0, 0, -6, 6.6, 7.2, 5, { r: [1.57, 0, 0] }); });
    const foot = model((g) => { g.ball('#5a3a30', 0, 5, 3, 8.6, 6, 11.5, { g: 0.4 }); });
    this.hands = [0, 1].map(() => { const m = new Mesh(hand, mat); m.castShadow = true; return m; });
    this.feet = [0, 1].map(() => new Mesh(foot, mat));
    this.hold = new Mesh(undefined, mat); this.hold.castShadow = true; this.hold.visible = false;
    this.knife = mk((g) => g.at(0, 0, 0, [0, 1.57, 0], 1, () => knifeModel(g))); this.knife.visible = false;
    this.tilt.add(this.torso, this.head, ...this.hands, this.hold, this.knife);
    this.ring = new Mesh(new RingGeometry(0.37, 0.44, 36).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: LOOK[i]!.main, transparent: true, opacity: 0.9, depthWrite: false }));
    this.ring.position.y = 0.012; this.ring.renderOrder = 1;
    this.blob = new Mesh(undefined, blobMat); this.blob.position.y = 0.008; this.blob.scale.setScalar(0.92);
    this.root.add(this.tilt, ...this.feet, this.ring, this.blob); this.root.scale.setScalar(1.08);
  }
  setBlob(g: Mesh['geometry']) { this.blob.geometry = g; }

  /** key: 들고 있는 것의 모델 이름(없으면 ''). fxDt: 멈춤·느린 화면이 반영된 연출용 시간 */
  update(p: ViewPlayer, me: boolean, key: string, chopping: boolean, t: number, dt: number, fxDt: number) {
    const { root, tilt, react } = this, k = (r: number) => 1 - Math.exp(-r * dt);
    react.step(fxDt);
    root.position.set(p.x + react.nx * react.push, 0, p.y + react.ny * react.push);
    let d = Math.atan2(p.fx, p.fy) - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    this.yaw += d * k(18); root.rotation.y = this.yaw;
    this.ring.visible = me; if (me) this.ring.scale.setScalar(1 + Math.sin(t * 5) * 0.04);
    const work = p.work >= 0, step = Math.sin(p.walk), run = p.moving || p.dash;
    this.cheer = Math.max(0, this.cheer - fxDt);
    const joy = this.cheer > 0 ? Math.abs(Math.sin(this.cheer * 9)) : 0;
    const bob = run ? Math.abs(step) * 0.075 : Math.sin(t * 2.8 + this.i) * 0.008;
    // 통통 튀며 걷기: 착지할 때 살짝 눌린다
    const sq = run ? 1 - (1 - Math.abs(step)) * 0.07 : 1 + Math.sin(t * 2.8 + this.i) * 0.012;
    tilt.position.y = bob + joy * 0.22; tilt.scale.set(2 - sq, sq, 2 - sq);
    this.lean += ((p.dash ? 0.42 : run ? 0.13 : work ? 0.12 : 0) - this.lean) * k(14);
    // 맞은 방향으로 몸이 넘어갔다 돌아온다(방향을 몸 기준 앞뒤·좌우로 나눈다)
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw), reel = react.reel;
    tilt.rotation.x = this.lean + (react.nx * sin + react.ny * cos) * reel;
    tilt.rotation.z = (run ? step * 0.07 : 0) - (react.nx * cos - react.ny * sin) * reel;
    this.head.rotation.set(-0.3 + (work ? 0.22 : 0), work ? 0 : Math.sin(t * 0.9 + this.i * 2) * (run ? 0 : 0.09), run ? -step * 0.05 : 0);
    this.hat.rotation.z = -tilt.rotation.z * 0.8;
    this.eyes.scale.y = (t + this.i * 1.7) % 3.4 < 0.12 || joy > 0 || react.dizzy ? 0.15 : work ? 0.55 : 1;
    for (const s of [0, 1]) {
      const a = s ? -step : step, f = this.feet[s]!;
      f.position.set(s ? 0.11 : -0.11, run ? Math.max(0, a) * 0.09 : 0, run ? Math.cos(p.walk + (s ? Math.PI : 0)) * 0.13 : 0.02);
    }
    // 들고 있는 것: 화면 뒤쪽을 볼 때는 머리에 가리지 않게 번쩍 든다
    if (key !== this.key) { this.key = key; this.pop = 1; if (key) this.hold.geometry = food3d(key); this.hold.visible = !!key; }
    this.pop = Math.max(0, this.pop - fxDt * 4);
    this.lift += ((key ? Math.max(0, -Math.cos(this.yaw) - 0.15) : 0) - this.lift) * k(12);
    const hy = 0.4 + this.lift * 0.76, hz = 0.44 - this.lift * 0.3;
    if (key) { this.hold.position.set(0, hy + (run ? -step * step * 0.03 : 0), hz); const s = squash(this.pop, 0.24); this.hold.scale.set(1 + s * 0.6, 1 - s, 1 + s * 0.6); this.hold.rotation.y = -this.yaw * (1 - Math.min(1, this.lift)); }
    this.flash = Math.max(0, this.flash - dt); this.hold.material = this.flash > 0 ? this.white : this.mat;
    const beat = work ? Math.sin(t * 24) : 0;
    for (const s of [0, 1]) {
      const h = this.hands[s]!, sx = s ? 1 : -1;
      if (joy > 0 && !key) h.position.set(sx * 0.33, 0.78 + joy * 0.12, 0.08);
      else if (key) h.position.set(sx * 0.25, hy + 0.05, hz + 0.02);
      else if (work) h.position.set(sx * 0.15, 0.47 + (chopping ? (s ? Math.max(0, beat) * 0.2 : 0) : Math.sin(t * 13 + s * 3.1) * 0.05), 0.4 + (chopping ? 0 : Math.cos(t * 13 + s * 3.1) * 0.07));
      else h.position.set(sx * 0.29, 0.25, run ? (s ? 1 : -1) * step * 0.17 : 0.05);
    }
    this.knife.visible = work && chopping;
    if (this.knife.visible) { const h = this.hands[1]!.position; this.knife.position.set(h.x - 0.02, h.y + 0.01, h.z + 0.2); this.knife.rotation.x = -Math.max(0, beat) * 0.5; }
  }
}
