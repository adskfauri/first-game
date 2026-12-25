// 파티클: 화면을 향하는 사각형 하나를 인스턴싱해 드로우콜 1번으로 모두 그린다. 배열은 처음에 한 번만 만든다.
import { CanvasTexture, Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, BufferAttribute, Mesh, ShaderMaterial, SRGBColorSpace } from 'three';

export type Kind = 'puff' | 'star' | 'heart' | 'chip' | 'bubble' | 'spark' | 'flame';
const KINDS: Kind[] = ['puff', 'star', 'heart', 'chip', 'bubble', 'spark', 'flame'];
const MAX = 320, S = 64;

function atlas(): CanvasTexture {
  const c = document.createElement('canvas'); c.width = 512; c.height = S; const g = c.getContext('2d')!;
  const cell = (i: number, f: () => void) => { g.save(); g.translate(i * S + S / 2, S / 2); g.fillStyle = '#fff'; f(); g.restore(); };
  const soft = (r: number, stops: [number, number][]) => { const q = g.createRadialGradient(0, 0, 0, 0, 0, r); for (const [o, a] of stops) q.addColorStop(o, `rgba(255,255,255,${a})`); g.fillStyle = q; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); };
  cell(0, () => soft(30, [[0, 0.95], [0.55, 0.8], [1, 0]]));
  cell(1, () => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2, r = i % 2 ? 13 : 27; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.lineJoin = 'round'; g.lineWidth = 6; g.strokeStyle = '#fff'; g.stroke(); g.fill(); });
  cell(2, () => { g.beginPath(); g.moveTo(0, 24); g.bezierCurveTo(-40, -4, -20, -34, 0, -12); g.bezierCurveTo(20, -34, 40, -4, 0, 24); g.fill(); });
  cell(3, () => { g.beginPath(); g.rect(-20, -13, 40, 26); g.fill(); });
  cell(4, () => { soft(27, [[0, 0.1], [0.75, 0.25], [0.9, 0.95], [1, 0]]); g.fillStyle = '#fff'; g.beginPath(); g.arc(-9, -10, 5, 0, 7); g.fill(); });
  cell(5, () => { g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, r = i % 2 ? 5 : 30; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill(); soft(15, [[0, 1], [1, 0]]); });
  cell(6, () => { soft(28, [[0, 1], [0.4, 0.9], [1, 0]]); });
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t;
}

interface P { x: number; y: number; z: number; vx: number; vy: number; vz: number; g: number; life: number; max: number; r: number; rot: number; spin: number; kind: number; cr: number; cg: number; cb: number; a: number }
export interface Spawn { x: number; y: number; z: number; vx?: number; vy?: number; vz?: number; g?: number; life: number; r: number; kind: Kind; col: string; a?: number }
const tint = new Color();

export class Particles {
  mesh: Mesh; scale = 1; // 저사양이면 개수를 줄인다
  private pool: P[] = Array.from({ length: MAX }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 0, life: 0, max: 1, r: 0, rot: 0, spin: 0, kind: 0, cr: 1, cg: 1, cb: 1, a: 1 }));
  private n = 0;
  private geo = new InstancedBufferGeometry();
  private pos = new InstancedBufferAttribute(new Float32Array(MAX * 3), 3); private shape = new InstancedBufferAttribute(new Float32Array(MAX * 3), 3); private col = new InstancedBufferAttribute(new Float32Array(MAX * 4), 4);

  constructor() {
    const g = this.geo;
    g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    for (const [k, a] of [['iPos', this.pos], ['iShape', this.shape], ['iCol', this.col]] as const) { a.setUsage(DynamicDrawUsage); g.setAttribute(k, a); }
    this.mesh = new Mesh(g, new ShaderMaterial({
      uniforms: { map: { value: atlas() } }, transparent: true, depthWrite: false,
      vertexShader: `attribute vec3 iPos, iShape; attribute vec4 iCol; varying vec2 vUv2; varying vec4 vCol;
        void main() { float c = cos(iShape.y), s = sin(iShape.y); vec4 p = modelViewMatrix * vec4(iPos, 1.0); p.xy += mat2(c, s, -s, c) * position.xy * iShape.x;
          vUv2 = vec2((position.x * 0.48 + 0.5 + iShape.z) / 8.0, position.y * 0.5 + 0.5); vCol = iCol; gl_Position = projectionMatrix * p; }`,
      fragmentShader: `uniform sampler2D map; varying vec2 vUv2; varying vec4 vCol;
        void main() { vec4 t = texture2D(map, vUv2); if (t.a < 0.02) discard; gl_FragColor = vec4(vCol.rgb, t.a * vCol.a);
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; g.instanceCount = 0;
  }
  clear() { this.n = 0; this.geo.instanceCount = 0; }
  add(s: Spawn) {
    if (this.n >= MAX || (this.scale < 1 && Math.random() > this.scale)) return;
    const p = this.pool[this.n++]!; tint.set(s.col);
    p.x = s.x; p.y = s.y; p.z = s.z; p.vx = s.vx ?? 0; p.vy = s.vy ?? 0; p.vz = s.vz ?? 0; p.g = s.g ?? 0; p.life = p.max = s.life; p.r = s.r;
    p.kind = KINDS.indexOf(s.kind); p.rot = s.kind === 'flame' || s.kind === 'heart' ? 0 : Math.random() * 6.28; p.spin = s.kind === 'chip' ? 9 : s.kind === 'star' ? 3 : s.kind === 'spark' ? 1.5 : 0;
    p.cr = tint.r; p.cg = tint.g; p.cb = tint.b; p.a = s.a ?? 1;
  }
  burst(n: number, x: number, y: number, z: number, kind: Kind, cols: string[], sp: number, life: number, g: number, r: number, a = 1) {
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 6.28, v = sp * (0.4 + Math.random() * 0.8);
      this.add({ x, y, z, vx: Math.cos(w) * v, vz: Math.sin(w) * v * 0.8, vy: sp * (0.35 + Math.random() * 0.8), g, life: life * (0.7 + Math.random() * 0.6), r: r * (0.7 + Math.random() * 0.7), kind, col: cols[i % cols.length]!, a });
    }
  }
  update(dt: number) {
    const { pos, shape, col, pool } = this;
    for (let i = 0; i < this.n; i++) {
      const p = pool[i]!;
      if ((p.life -= dt) <= 0) { this.n--; pool[i] = pool[this.n]!; pool[this.n] = p; i--; continue; }
      p.vy -= p.g * dt; const d = 1 - Math.min(0.9, dt * 1.6); p.vx *= d; p.vz *= d;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.spin * dt;
      if (p.y < 0.03 && p.g > 0) { p.y = 0.03; p.vy *= -0.4; }
      const k = p.life / p.max, grow = p.kind === 0 ? 1.7 - k * 0.8 : p.kind === 6 ? k : p.kind === 3 || p.kind === 4 ? 1 : 0.35 + Math.sin(Math.min(1, (1 - k) * 4) * 1.57) * 0.65 * Math.min(1, k * 2);
      pos.setXYZ(i, p.x, p.y, p.z); shape.setXYZ(i, p.r * grow, p.rot, p.kind); col.setXYZW(i, p.cr, p.cg, p.cb, p.a * Math.min(1, k * 1.8));
    }
    this.geo.instanceCount = this.n;
    if (this.n) { pos.needsUpdate = shape.needsUpdate = col.needsUpdate = true; }
  }
}
