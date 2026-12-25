// 기본 도형을 모아 한 덩어리(드로우콜 1번)로 굽는 저폴리 모델 도구. 단위는 1/100칸, y가 위쪽.
import {
  BoxGeometry, BufferAttribute, BufferGeometry, CapsuleGeometry, Color, ConeGeometry, CylinderGeometry, Euler, LatheGeometry,
  Matrix3, Matrix4, MeshPhongMaterial, Quaternion, SphereGeometry, TorusGeometry, Vector2, Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export type V3 = [number, number, number];
export interface Opt { r?: V3; g?: number; glow?: number } // 회전, 광택(0~1), 빛나는 정도(1보다 크면 조명과 무관하게 밝다)

const prim = new Map<string, BufferGeometry>();
const cached = (k: string, f: () => BufferGeometry) => { let g = prim.get(k); if (!g) { g = f(); prim.set(k, g); } return g; };
const col = new Color(), v = new Vector3(), q = new Quaternion(), e = new Euler();

export class Geo {
  private pos: number[] = []; private nor: number[] = []; private rgb: number[] = []; private idx: number[] = [];
  private top = new Matrix4();
  private m = new Matrix4(); private n = new Matrix3();

  /** 묶어서 옮기기·돌리기·늘리기 */
  at(x: number, y: number, z: number, r: V3, s: number | V3, f: () => void) {
    const old = this.top.clone(), sc = typeof s === 'number' ? v.set(s, s, s) : v.set(...s);
    this.top.multiply(new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(...r)), sc.clone()));
    f(); this.top.copy(old);
  }
  private put(g: BufferGeometry, c: string, x: number, y: number, z: number, sx: number, sy: number, sz: number, o: Opt = {}) {
    const p = g.attributes.position!, nn = g.attributes.normal!, base = this.pos.length / 3;
    this.m.compose(new Vector3(x, y, z), q.setFromEuler(e.set(...(o.r ?? [0, 0, 0]))), new Vector3(sx, sy, sz)).premultiply(this.top);
    this.n.getNormalMatrix(this.m); col.set(c); const k = o.glow ?? 1;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(this.m); this.pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(nn, i).applyNormalMatrix(this.n); this.nor.push(v.x, v.y, v.z);
      this.rgb.push(col.r * k, col.g * k, col.b * k, o.g ?? 0.12);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.idx.push(base + g.index.getX(i));
    else for (let i = 0; i < p.count; i++) this.idx.push(base + i);
  }
  ball(c: string, x: number, y: number, z: number, rx: number, ry = rx, rz = rx, o?: Opt) {
    const s = Math.max(rx, ry, rz), w = s > 20 ? 16 : s > 7 ? 11 : 6;
    this.put(cached(`s${w}`, () => new SphereGeometry(1, w, Math.max(5, Math.round(w * 0.65)))), c, x, y, z, rx, ry, rz, o);
  }
  /** 위쪽 반구 */
  dome(c: string, x: number, y: number, z: number, rx: number, ry = rx, rz = rx, o?: Opt) {
    this.put(cached('dome', () => new SphereGeometry(1, 18, 7, 0, Math.PI * 2, 0, Math.PI / 2)), c, x, y, z, rx, ry, rz, o);
  }
  cyl(c: string, x: number, y: number, z: number, rt: number, rb: number, h: number, o?: Opt) {
    const w = Math.max(rt, rb) > 12 ? 20 : Math.max(rt, rb) > 5 ? 12 : 7, k = (rt / rb).toFixed(2);
    this.put(cached(`c${w}/${k}`, () => new CylinderGeometry(rt / rb, 1, 1, w)), c, x, y, z, rb, h, rb, o);
  }
  cone(c: string, x: number, y: number, z: number, r: number, h: number, o?: Opt) { this.put(cached('k', () => new ConeGeometry(1, 1, 9)), c, x, y, z, r, h, r, o); }
  box(c: string, x: number, y: number, z: number, w: number, h: number, d: number, b = 2, o?: Opt) {
    if (b <= 0) this.put(cached('b', () => new BoxGeometry(1, 1, 1)), c, x, y, z, w, h, d, o);
    else this.put(cached(`r${w},${h},${d},${b}`, () => new RoundedBoxGeometry(w, h, d, b >= 4 ? 2 : 1, Math.min(b, w / 2.01, h / 2.01, d / 2.01))), c, x, y, z, 1, 1, 1, o);
  }
  /** 꼭짓점이 (x,z)이고 +x로 벌어지는 부채꼴 기둥 */
  wedge(c: string, x: number, y: number, z: number, r: number, h: number, arc: number, o?: Opt) {
    this.put(cached(`w${arc}`, () => fan(arc)), c, x, y, z, r, h, r, o);
  }
  /** 뒤쪽(-z)이 둥근 반원판 */
  half(c: string, x: number, y: number, z: number, r: number, h: number, o: Opt = {}) { this.put(cached('half', () => fan(Math.PI)), c, x, y, z, r, h, r, { ...o, r: [0, Math.PI / 2, 0] }); }
  /** 길이 방향이 x축인 캡슐 */
  cap(c: string, x: number, y: number, z: number, r: number, len: number, o: Opt = {}) {
    const g = cached(`p${r},${len}`, () => new CapsuleGeometry(r, len, 4, r > 6 ? 12 : 8).rotateZ(Math.PI / 2));
    this.put(g, c, x, y, z, 1, 1, 1, o);
  }
  /** 바닥에 누운 고리 */
  ring(c: string, x: number, y: number, z: number, R: number, r: number, o: Opt & { arc?: number } = {}) {
    const a = o.arc ?? 7;
    this.put(cached(`t${R},${r},${a}`, () => new TorusGeometry(R, r, 5, R > 22 ? 22 : R > 12 ? 16 : 9, Math.min(a, Math.PI * 2)).rotateX(-Math.PI / 2)), c, x, y, z, 1, 1, 1, o);
  }
  /** 회전체. [반지름, 높이] 목록 */
  lathe(c: string, x: number, y: number, z: number, pts: [number, number][], o?: Opt, seg = 22) {
    this.put(cached(`l${pts.join()}${seg}`, () => new LatheGeometry(pts.map((p) => new Vector2(...p)), seg)), c, x, y, z, 1, 1, 1, o);
  }

  /** ao: 이 높이 아래로 갈수록 어둡게(그늘 흉내) */
  build(ao = 0, scale = 0.01): BufferGeometry {
    const g = new BufferGeometry(), n = this.pos.length / 3;
    if (ao) for (let i = 0; i < n; i++) { const k = 0.66 + 0.34 * Math.min(1, Math.max(0, this.pos[i * 3 + 1]! / ao)); for (let j = 0; j < 3; j++) this.rgb[i * 4 + j]! *= k; }
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos.map((p) => p * scale)), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.nor), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.rgb), 4));
    g.setIndex(new BufferAttribute(n > 65535 ? new Uint32Array(this.idx) : new Uint16Array(this.idx), 1));
    g.computeBoundingSphere();
    return g;
  }
}
/** 부채꼴 기둥(각진 옆면). 중심선이 +x */
function fan(arc: number): BufferGeometry {
  const p: number[] = [], n = 7, at = (i: number) => { const a = -arc / 2 + (arc * i) / n; return [Math.cos(a), Math.sin(a)] as const; };
  const quad = (ax: number, az: number, bx: number, bz: number) => p.push(ax, 0, az, ax, 1, az, bx, 1, bz, ax, 0, az, bx, 1, bz, bx, 0, bz);
  for (let i = 0; i < n; i++) { const [ax, az] = at(i), [bx, bz] = at(i + 1); p.push(0, 1, 0, bx, 1, bz, ax, 1, az); quad(bx, bz, ax, az); }
  const [sx, sz] = at(0), [ex, ez] = at(n); quad(sx, sz, 0, 0); quad(0, 0, ex, ez);
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.computeVertexNormals();
  return g;
}
export const model = (f: (g: Geo) => void, ao = 0) => { const g = new Geo(); f(g); return g.build(ao); };

/** 모든 모델이 함께 쓰는 재질. 정점 색의 알파를 광택 세기로 쓰고, 가장자리에 옅은 빛을 더한다 */
export function clay(tint = '#ffffff'): MeshPhongMaterial {
  const m = new MeshPhongMaterial({ vertexColors: true, shininess: 46, specular: '#ffffff', color: tint });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader
      .replace('#include <specularmap_fragment>', 'float specularStrength = diffuseColor.a;')
      .replace('#include <opaque_fragment>', `float rim = 1.0 - saturate(dot(normalize(vViewPosition), normal));
        outgoingLight += diffuseColor.rgb * rim * rim * rim * 0.35;
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'clay';
  return m;
}
