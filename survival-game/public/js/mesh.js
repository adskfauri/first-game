// 정적 형상 만들기: 땅, 건물, 가구, 차, 나무, 소품을 정점 배열로 굽는다.
import { rng, trs, mul, ident, lerp, TAU } from './util.js';
import { W, H, WALL, WINDOW, DOOR, ROADS, ROAD_W, VISUAL_SEED } from './world.js';

// 재질 번호 (셰이더와 공유)
export const M = { plain: 0, asphalt: 1, grass: 2, concrete: 3, brick: 4, plaster: 5, wood: 6, tile: 7, shingle: 8, metal: 9, glass: 10, fabric: 11, emit: 12, leaf: 13, paint: 14, inner: 15, sign: 16, siding: 18, bark: 19, line: 20, goods: 21 };
export const STRIDE = 11; // 위치3 법선3 색3 재질1 실내1

export class Mesh {
  constructor() { this.v = []; this.m = ident(); this.indoor = 0; }
  at(x, y, z = 0, rz = 0, rx = 0, ry = 0) { this.m = trs(x, y, z, rx, ry, rz); return this; }
  p(x, y, z) { const m = this.m; return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]]; }
  n(x, y, z) { const m = this.m; return [m[0] * x + m[4] * y + m[8] * z, m[1] * x + m[5] * y + m[9] * z, m[2] * x + m[6] * y + m[10] * z]; }
  vert(p, n, c, mat) { this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2], mat, this.indoor); }
  /** 삼각형. 감는 방향은 법선에 맞춰 자동으로 고친다 */
  tri(a, b, c, na, nb, nc, col, mat) {
    a = this.p(...a); b = this.p(...b); c = this.p(...c); na = this.n(...na); nb = this.n(...nb); nc = this.n(...nc);
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const d = (uy * vz - uz * vy) * (na[0] + nb[0] + nc[0]) + (uz * vx - ux * vz) * (na[1] + nb[1] + nc[1]) + (ux * vy - uy * vx) * (na[2] + nb[2] + nc[2]);
    if (d < 0) { [b, c] = [c, b]; [nb, nc] = [nc, nb]; }
    this.vert(a, na, col, mat); this.vert(b, nb, col, mat); this.vert(c, nc, col, mat);
  }
  quad(a, b, c, d, n, col, mat) { const N = Array.isArray(n[0]) ? n : [n, n, n, n]; this.tri(a, b, c, N[0], N[1], N[2], col, mat); this.tri(a, c, d, N[0], N[2], N[3], col, mat); }
  /** 모서리를 깎은 상자. bev=0이면 그냥 상자 */
  box(x0, y0, z0, x1, y1, z1, col, mat = 0, bev = 0) {
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2, h = [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2];
    const b = Math.min(bev, h[0] * 0.9, h[1] * 0.9, h[2] * 0.9);
    const P = (ax, s) => [0, 1, 2].map((i) => [cx, cy, cz][i] + s[i] * (i === ax ? h[i] : h[i] - b));
    const Nn = (ax, s) => [0, 1, 2].map((i) => (i === ax ? s : 0));
    for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
      if (ax === 2 && s < 0 && z0 <= 0.12) continue; // 바닥에 닿은 면
      const u = (ax + 1) % 3, v = (ax + 2) % 3, q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, e]) => { const g = [0, 0, 0]; g[ax] = s; g[u] = a; g[v] = e; return P(ax, g); });
      this.quad(...q, Nn(ax, s), col, mat);
    }
    if (!b) return this;
    for (let ax = 0; ax < 3; ax++) { const u = (ax + 1) % 3, v = (ax + 2) % 3; for (const a of [-1, 1]) for (const e of [-1, 1]) {
      const g = (t) => { const r = [0, 0, 0]; r[ax] = t; r[u] = a; r[v] = e; return r; };
      this.quad(P(u, g(-1)), P(u, g(1)), P(v, g(1)), P(v, g(-1)), [Nn(u, a), Nn(u, a), Nn(v, e), Nn(v, e)], col, mat);
    } }
    for (const a of [-1, 1]) for (const e of [-1, 1]) for (const f of [-1, 1]) { const g = [a, e, f]; this.tri(P(0, g), P(1, g), P(2, g), Nn(0, a), Nn(1, e), Nn(2, f), col, mat); }
    return this;
  }
  cyl(a, b, r0, r1, col, mat = 0, seg = 8, cap = true) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, w = d.map((v) => v / l);
    const t = Math.abs(w[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    let u = [w[1] * t[2] - w[2] * t[1], w[2] * t[0] - w[0] * t[2], w[0] * t[1] - w[1] * t[0]]; const ul = Math.hypot(...u); u = u.map((v) => v / ul);
    const v = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]];
    for (let i = 0; i < seg; i++) {
      const N = (k) => { const g = (k / seg) * TAU, c = Math.cos(g), s = Math.sin(g); return [u[0] * c + v[0] * s, u[1] * c + v[1] * s, u[2] * c + v[2] * s]; };
      const n0 = N(i), n1 = N(i + 1), at = (o, n, r) => [o[0] + n[0] * r, o[1] + n[1] * r, o[2] + n[2] * r];
      this.quad(at(a, n0, r0), at(a, n1, r0), at(b, n1, r1), at(b, n0, r1), [n0, n1, n1, n0], col, mat);
      if (cap) { this.tri(b, at(b, n0, r1), at(b, n1, r1), w, w, w, col, mat); this.tri(a, at(a, n0, r0), at(a, n1, r0), w.map((q) => -q), w.map((q) => -q), w.map((q) => -q), col, mat); }
    }
    return this;
  }
  ball(x, y, z, rx, ry, rz, col, mat = 0, seg = 8) {
    const P = (i, j) => { const t = (i / (seg / 2)) * Math.PI, p = (j / seg) * TAU, n = [Math.sin(t) * Math.cos(p), Math.sin(t) * Math.sin(p), Math.cos(t)]; return [[x + n[0] * rx, y + n[1] * ry, z + n[2] * rz], n]; };
    for (let i = 0; i < seg / 2; i++) for (let j = 0; j < seg; j++) { const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1); this.quad(a[0], b[0], c[0], d[0], [a[1], b[1], c[1], d[1]], col, mat); }
    return this;
  }
  /** 단면을 이어 만든 껍데기 (차체). sections: [[x, 반폭, 아래z, 위z, 위쪽 반폭]] */
  loft(sections, col, mat, seg = 14) {
    const ring = ([x, hw, z0, z1, tw]) => Array.from({ length: seg }, (_, i) => { const t = (i / seg) * TAU, c = Math.cos(t), s = Math.sin(t), q = 0.42; const zz = (z0 + z1) / 2 + Math.sign(s) * Math.abs(s) ** q * (z1 - z0) / 2, k = (zz - z0) / (z1 - z0 || 1); return [x, Math.sign(c) * Math.abs(c) ** q * lerp(hw, tw, k * k), zz]; });
    const R = sections.map(ring), nrm = (i, j) => {
      const a = R[Math.max(0, i - 1)][j], b = R[Math.min(R.length - 1, i + 1)][j], c = R[i][(j + seg - 1) % seg], d = R[i][(j + 1) % seg];
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - c[0], d[1] - c[1], d[2] - c[2]]; let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const l = Math.hypot(...n) || 1; n = n.map((q) => q / l); const mz = (sections[i][2] + sections[i][3]) / 2; return n[1] * R[i][j][1] + n[2] * (R[i][j][2] - mz) < 0 ? n.map((q) => -q) : n;
    };
    for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < seg; j++) { const k = (j + 1) % seg; this.quad(R[i][j], R[i + 1][j], R[i + 1][k], R[i][k], [nrm(i, j), nrm(i + 1, j), nrm(i + 1, k), nrm(i, k)], col, mat); }
    for (const [i, s] of [[0, -1], [R.length - 1, 1]]) { const c = [sections[i][0], 0, (sections[i][2] + sections[i][3]) / 2]; for (let j = 0; j < seg; j++) this.tri(c, R[i][j], R[i][(j + 1) % seg], [s, 0, 0], [s, 0, 0], [s, 0, 0], col, mat); }
    return this;
  }
}

const c = (r, g, b) => [r, g, b];
const WOOD = c(0.33, 0.22, 0.13), DARKWOOD = c(0.2, 0.13, 0.08), STEEL = c(0.36, 0.38, 0.39), WHITE = c(0.62, 0.62, 0.58), BLACK = c(0.05, 0.05, 0.055);

/** 가구 한 점. 로컬 좌표: 폭 x, 깊이 y(정면 +y) */
function furniture(m, f, r) {
  const rot = f.rot, w = rot % 2 ? f.d : f.w, d = rot % 2 ? f.w : f.d, h = f.h;
  // 정면 +y인 로컬 형상을 rot에 맞춰 돌린다
  const base = f.b >= 0 ? 0.06 : 0.02;
  m.at(f.cx, f.cy, base, [0, -Math.PI / 2, Math.PI, Math.PI / 2][rot]);
  const x0 = -w / 2, x1 = w / 2, y0 = -d / 2, y1 = d / 2;
  const goods = (z, n, tall, dep = 0.75) => { for (let i = 0; i < n; i++) if (r() < 0.58) { const gx = lerp(x0 + 0.08, x1 - 0.18, i / (n - 1 || 1)), t = r(); const col = r.pick([c(0.26, 0.09, 0.065), c(0.3, 0.23, 0.1), c(0.1, 0.15, 0.2), c(0.12, 0.18, 0.11), c(0.36, 0.33, 0.27), c(0.33, 0.25, 0.16), c(0.3, 0.23, 0.15)]); if (t < 0.4) m.cyl([gx, y1 * dep - 0.1, z], [gx, y1 * dep - 0.1, z + tall * 0.7], 0.05, 0.05, col, M.goods, 7); else m.box(gx - 0.07, y1 * dep - 0.2, z, gx + 0.07, y1 * dep - 0.04, z + tall * r.range(0.6, 1), col, M.goods, 0.012); } };
  switch (f.kind) {
    case 'fridge': m.box(x0, y0, 0, x1, y1 - 0.06, h, WHITE, M.metal, 0.04).box(x0, y1 - 0.06, 0.05, x1, y1, 1.1, c(0.55, 0.55, 0.52), M.metal, 0.02).box(x0, y1 - 0.06, 1.13, x1, y1, h, c(0.55, 0.55, 0.52), M.metal, 0.02).box(x1 - 0.14, y1, 0.7, x1 - 0.1, y1 + 0.03, 1.05, STEEL, M.metal).box(x1 - 0.14, y1, 1.2, x1 - 0.1, y1 + 0.03, 1.5, STEEL, M.metal); break;
    case 'counter': case 'sink': case 'stove': {
      m.box(x0, y0, 0, x1, y1 - 0.04, 0.84, c(0.36, 0.33, 0.27), M.wood, 0.01).box(x0 - 0.01, y0, 0.84, x1 + 0.01, y1, 0.9, c(0.42, 0.41, 0.38), M.concrete, 0.015);
      m.box(x0 + 0.03, y1 - 0.04, 0.1, -0.015, y1 - 0.01, 0.8, c(0.4, 0.36, 0.29), M.wood, 0.01).box(0.015, y1 - 0.04, 0.1, x1 - 0.03, y1 - 0.01, 0.8, c(0.4, 0.36, 0.29), M.wood, 0.01);
      if (f.kind === 'sink') m.box(x0 + 0.2, y0 + 0.12, 0.895, x1 - 0.2, y1 - 0.1, 0.906, c(0.16, 0.17, 0.18), M.metal).cyl([0, y0 + 0.07, 0.9], [0, y0 + 0.07, 1.14], 0.018, 0.018, STEEL, M.metal, 6).cyl([0, y0 + 0.07, 1.14], [0, y0 + 0.24, 1.1], 0.016, 0.014, STEEL, M.metal, 6);
      if (f.kind === 'stove') { m.box(x0 + 0.05, y0 + 0.05, 0.9, x1 - 0.05, y1 - 0.05, 0.93, BLACK, M.metal, 0.01); for (const s of [-0.24, 0.24]) m.cyl([s, 0, 0.93], [s, 0, 0.955], 0.12, 0.11, c(0.1, 0.1, 0.1), M.metal, 10); if (r() < 0.7) m.cyl([0.24, 0, 0.955], [0.24, 0, 1.09], 0.13, 0.14, STEEL, M.metal, 12); }
      if (f.kind === 'counter' && r() < 0.8) { m.cyl([-0.2, 0, 0.9], [-0.2, 0, 1.05], 0.05, 0.05, c(0.4, 0.2, 0.12), M.goods, 8); m.box(0.05, -0.12, 0.9, 0.35, 0.1, 0.93, WOOD, M.wood); }
      break; }
    case 'wardrobe': case 'locker': case 'gunlocker': case 'medcab': {
      const metal = f.kind !== 'wardrobe' && f.kind !== 'medcab', col = f.kind === 'gunlocker' ? c(0.16, 0.19, 0.17) : f.kind === 'locker' ? c(0.3, 0.36, 0.38) : f.kind === 'medcab' ? WHITE : DARKWOOD, mt = metal ? M.metal : M.wood;
      m.box(x0, y0, 0.04, x1, y1 - 0.03, h, col, mt, 0.02);
      for (const [a, b] of [[x0 + 0.02, -0.01], [0.01, x1 - 0.02]]) { m.box(a, y1 - 0.03, 0.1, b, y1, h - 0.06, col.map((v) => v * 1.18), mt, 0.012); if (metal) for (let i = 0; i < 4; i++) m.box(a + 0.1, y1, h - 0.3 - i * 0.06, b - 0.1, y1 + 0.004, h - 0.28 - i * 0.06, BLACK); }
      m.box(-0.06, y1, h * 0.48, -0.035, y1 + 0.03, h * 0.56, STEEL, M.metal).box(0.035, y1, h * 0.48, 0.06, y1 + 0.03, h * 0.56, STEEL, M.metal);
      if (f.kind === 'gunlocker') m.box(x0 + 0.1, y1 + 0.002, h - 0.4, x1 - 0.1, y1 + 0.006, h - 0.32, c(0.5, 0.4, 0.05), M.emit * 0 + M.plain);
      break; }
    case 'drawer': case 'tv': {
      const H0 = f.kind === 'tv' ? 0.45 : h; m.box(x0, y0, 0.06, x1, y1 - 0.02, H0, WOOD, M.wood, 0.02);
      const n = f.kind === 'tv' ? 1 : 3; for (let i = 0; i < n; i++) { const z = lerp(0.1, H0 - 0.04, i / n), z2 = lerp(0.1, H0 - 0.04, (i + 1) / n) - 0.02, o = r() < 0.25 ? 0.12 : 0; m.box(x0 + 0.04, y1 - 0.02, z, x1 - 0.04, y1 + o, z2, WOOD.map((v) => v * 1.2), M.wood, 0.01).box(-0.08, y1 + o, (z + z2) / 2 - 0.01, 0.08, y1 + o + 0.02, (z + z2) / 2 + 0.01, STEEL, M.metal); }
      if (f.kind === 'tv') m.box(-0.5, -0.03, 0.52, 0.5, 0.04, 1.08, BLACK, M.plain, 0.02).box(-0.47, 0.041, 0.55, 0.47, 0.045, 1.05, c(0.05, 0.06, 0.07), M.glass).box(-0.12, -0.1, 0.45, 0.12, 0.1, 0.52, BLACK);
      break; }
    case 'bed': {
      m.box(x0, y0, 0, x1, y0 + 0.08, 0.95, DARKWOOD, M.wood, 0.03).box(x0, y0, 0.12, x1, y1, 0.3, DARKWOOD, M.wood, 0.03).box(x0 + 0.03, y0 + 0.1, 0.3, x1 - 0.03, y1 - 0.03, 0.5, c(0.5, 0.48, 0.42), M.fabric, 0.07);
      m.box(x0 + 0.01, y0 + 0.75, 0.32, x1 - 0.01, y1 - 0.01, 0.56, r.pick([c(0.17, 0.22, 0.27), c(0.3, 0.17, 0.14), c(0.2, 0.24, 0.17)]), M.fabric, 0.08); m.box(x0 + 0.18, y0 + 0.16, 0.5, x1 - 0.18, y0 + 0.58, 0.63, c(0.55, 0.53, 0.47), M.fabric, 0.06); break; }
    case 'sofa': { const s = r.pick([c(0.24, 0.17, 0.12), c(0.17, 0.2, 0.2), c(0.25, 0.23, 0.17)]); m.box(x0, y0, 0.08, x1, y1, 0.34, s, M.fabric, 0.05).box(x0, y0, 0.3, x1, y0 + 0.26, 0.82, s, M.fabric, 0.09).box(x0, y0, 0.2, x0 + 0.22, y1, 0.58, s, M.fabric, 0.08).box(x1 - 0.22, y0, 0.2, x1, y1, 0.58, s, M.fabric, 0.08).box(x0 + 0.23, y0 + 0.24, 0.32, -0.01, y1 - 0.01, 0.48, s.map((v) => v * 1.15), M.fabric, 0.06).box(0.01, y0 + 0.24, 0.32, x1 - 0.23, y1 - 0.01, 0.48, s.map((v) => v * 1.15), M.fabric, 0.06); break; }
    case 'table': case 'desk': case 'policedesk': {
      m.box(x0, y0, h - 0.05, x1, y1, h, WOOD, M.wood, 0.015);
      if (f.kind === 'table') { for (const a of [x0 + 0.06, x1 - 0.06]) for (const b of [y0 + 0.06, y1 - 0.06]) m.cyl([a, b, 0], [a, b, h - 0.05], 0.025, 0.035, DARKWOOD, M.wood, 6); m.cyl([0.2, 0, h], [0.2, 0, h + 0.02], 0.13, 0.13, WHITE, M.plain, 12).cyl([-0.3, 0.1, h], [-0.3, 0.1, h + 0.1], 0.035, 0.04, c(0.3, 0.35, 0.36), M.glass, 8); } else { m.box(x0, y0, 0, x0 + 0.42, y1 - 0.03, h - 0.05, WOOD, M.wood, 0.01).box(x1 - 0.04, y0, 0, x1, y1 - 0.03, h - 0.05, WOOD, M.wood).box(-0.1, y0 + 0.12, h, 0.34, y0 + 0.16, h + 0.36, BLACK, M.plain, 0.01).box(0.08, y0 + 0.1, h, 0.16, y0 + 0.2, h + 0.06, BLACK); m.box(-0.5, -0.1, h, -0.25, 0.2, h + 0.015, c(0.55, 0.53, 0.46)); }
      // 의자는 막지 않는 소품
      const sx = r.range(-0.3, 0.3), mm = m.m; m.m = mul(mm, trs(sx, y1 + 0.28, 0, 0, 0, r.range(-0.6, 0.6)));
      m.box(-0.2, -0.2, 0.42, 0.2, 0.2, 0.46, WOOD, M.wood, 0.01).box(-0.2, 0.17, 0.46, 0.2, 0.2, 0.9, WOOD, M.wood, 0.01); for (const a of [-0.17, 0.17]) for (const b of [-0.17, 0.17]) m.cyl([a, b, 0], [a, b, 0.42], 0.018, 0.02, DARKWOOD, M.wood, 5); m.m = mm; break; }
    case 'bookshelf': m.box(x0, y0, 0, x1, y0 + 0.04, h, DARKWOOD, M.wood).box(x0, y0, 0, x0 + 0.04, y1, h, DARKWOOD, M.wood).box(x1 - 0.04, y0, 0, x1, y1, h, DARKWOOD, M.wood); for (let i = 0; i <= 5; i++) { const z = (i / 5) * (h - 0.04); m.box(x0, y0, z, x1, y1, z + 0.035, DARKWOOD, M.wood); if (i < 5) for (let q = x0 + 0.06; q < x1 - 0.1;) { const bw = r.range(0.03, 0.07); if (r() < 0.78) m.box(q, y0 + 0.05, z + 0.035, q + bw - 0.004, y1 - r.range(0.03, 0.1), z + r.range(0.2, 0.31), r.pick([c(0.28, 0.1, 0.08), c(0.1, 0.16, 0.24), c(0.35, 0.3, 0.2), c(0.12, 0.2, 0.13), c(0.2, 0.18, 0.17)]), M.fabric); q += bw; } } break;
    case 'toilet': m.box(-0.2, y0, 0, 0.2, y0 + 0.2, 0.78, WHITE, M.plain, 0.03).cyl([0, 0.08, 0], [0, 0.08, 0.4], 0.13, 0.2, WHITE, M.plain, 12).cyl([0, 0.08, 0.4], [0, 0.08, 0.43], 0.21, 0.2, c(0.45, 0.45, 0.42), M.plain, 12); break;
    case 'bath': m.box(x0, y0, 0, x1, y1, 0.55, WHITE, M.plain, 0.05).box(x0 + 0.08, y0 + 0.08, 0.551, x1 - 0.08, y1 - 0.08, 0.556, c(0.25, 0.22, 0.17), M.plain); break;
    case 'shelf': case 'shelf3': case 'medshelf': case 'toolshelf': case 'cooler': {
      const cool = f.kind === 'cooler', col = cool ? c(0.18, 0.2, 0.22) : f.kind === 'medshelf' ? WHITE : c(0.32, 0.33, 0.33);
      m.box(x0, y0, 0, x1, y0 + 0.05, h, col, M.metal).box(x0, y0, 0, x0 + 0.04, y1, h, col, M.metal).box(x1 - 0.04, y0, 0, x1, y1, h, col, M.metal); if (cool) m.box(x0, y0, h - 0.25, x1, y1, h, c(0.13, 0.25, 0.33), M.metal, 0.02);
      const n = 4; for (let i = 0; i < n; i++) { const z = 0.1 + (i / n) * (h - (cool ? 0.35 : 0.1)); m.box(x0, y0, z - 0.03, x1, y1 - 0.02, z, col, M.metal); goods(z, Math.round(w / 0.17), Math.min(0.3, h / n - 0.12), 0.85); if (!cool && f.kind.startsWith('shelf')) { const mm = m.m; m.m = mul(mm, trs(0, 0, 0, 0, 0, Math.PI)); goods(z, Math.round(w / 0.2), 0.24, 0.8); m.m = mm; } }
      if (cool) for (let i = 0; i <= 2; i++) m.box(lerp(x0, x1, i / 2) - 0.025, y1 - 0.02, 0.05, lerp(x0, x1, i / 2) + 0.025, y1, h - 0.25, STEEL, M.metal);
      break; }
    case 'checkout': m.box(x0, y0, 0, x1, y1, 0.92, c(0.33, 0.3, 0.26), M.wood, 0.02).box(x0 - 0.02, y0 - 0.02, 0.92, x1 + 0.02, y1 + 0.02, 0.98, c(0.45, 0.44, 0.4), M.concrete, 0.015).box(-0.75, -0.18, 0.98, -0.4, 0.15, 1.12, BLACK, M.plain, 0.02).box(-0.72, -0.02, 1.12, -0.43, 0.02, 1.38, BLACK, M.plain, 0.01); goods(0.98, 5, 0.2, 0.7); break;
    case 'lumber': for (let j = 0; j < 4; j++) for (let i = 0; i < 5; i++) { const yy = lerp(y0, y1 - 0.18, i / 4), o = r.range(-0.08, 0.08); m.box(x0 + 0.08 + o, yy, 0.06 + j * 0.15, x1 - 0.08 + o, yy + 0.17, 0.06 + j * 0.15 + 0.12, WOOD.map((v) => v * r.range(1, 1.5)), M.wood, 0.01); } break;
    case 'rack': for (const a of [x0, x1 - 0.07]) for (const b of [y0, y1 - 0.07]) m.box(a, b, 0, a + 0.07, b + 0.07, h, c(0.34, 0.17, 0.07), M.metal); for (let i = 0; i < 3; i++) { const z = 0.15 + i * 0.95; m.box(x0, y0, z - 0.06, x1, y1, z, c(0.36, 0.19, 0.08), M.metal); for (let q = 0; q < 3; q++) if (r() < 0.75) { const gx = x0 + 0.12 + q * 0.95, s = r.range(0.45, 0.8); m.box(gx, y0 + 0.1, z, gx + s, y1 - 0.12, z + r.range(0.3, 0.6), r.pick([c(0.36, 0.26, 0.15), c(0.33, 0.24, 0.15), c(0.24, 0.26, 0.25)]), M.wood, 0.01); } } break;
    case 'crate': m.box(x0 + 0.03, y0 + 0.03, 0, x1 - 0.03, y1 - 0.03, h - 0.03, WOOD.map((v) => v * 1.1), M.wood, 0.01); for (const z of [0, h - 0.12]) { m.box(x0, y0, z, x1, y0 + 0.05, z + 0.12, WOOD, M.wood).box(x0, y1 - 0.05, z, x1, y1, z + 0.12, WOOD, M.wood).box(x0, y0, z, x0 + 0.05, y1, z + 0.12, WOOD, M.wood).box(x1 - 0.05, y0, z, x1, y1, z + 0.12, WOOD, M.wood); } break;
    case 'bench': for (let i = 0; i < 4; i++) m.box(x0, y0 + 0.03 + i * 0.12, 0.42, x1, y0 + 0.13 + i * 0.12, 0.46, WOOD, M.wood, 0.01); for (let i = 0; i < 3; i++) m.box(x0, y0, 0.52 + i * 0.11, x1, y0 + 0.04, 0.61 + i * 0.11, WOOD, M.wood, 0.01); for (const a of [x0 + 0.15, x1 - 0.2]) m.box(a, y0, 0, a + 0.05, y1, 0.42, BLACK, M.metal).box(a, y0, 0.4, a + 0.05, y0 + 0.03, 0.84, BLACK, M.metal); break;
    case 'dumpster': m.box(x0, y0, 0.12, x1, y1, 1.0, c(0.12, 0.24, 0.16), M.metal, 0.03).box(x0 - 0.04, y0 - 0.02, 1.0, x1 + 0.04, y1 + 0.05, 1.08, BLACK, M.plain, 0.02); m.ball(x1 - 0.3, y1 + 0.3, 0.16, 0.26, 0.24, 0.2, BLACK, M.plain, 8).ball(x1 + 0.1, y1 + 0.25, 0.13, 0.2, 0.22, 0.17, BLACK, M.plain, 8); break;
    case 'vending': m.box(x0, y0, 0.05, x1, y1, h, c(0.34, 0.08, 0.07), M.metal, 0.03).box(x0 + 0.08, y1, 0.8, x1 - 0.3, y1 + 0.01, h - 0.15, c(0.08, 0.1, 0.12), M.glass).box(x0 + 0.1, y1, 0.3, x1 - 0.1, y1 + 0.02, 0.5, BLACK); break;
    case 'tent': { const col = c(0.2, 0.25, 0.17), L = [x0, y0, 0], R = [x1, y0, 0], a = [0, y0, h], L2 = [x0, y1, 0], R2 = [x1, y1, 0], b = [0, y1, h]; m.quad(L, L2, b, a, [-0.8, 0, 0.6], col, M.fabric); m.quad(R, R2, b, a, [0.8, 0, 0.6], col, M.fabric); m.tri(L, R, a, [0, -1, 0], [0, -1, 0], [0, -1, 0], col, M.fabric); m.tri([x0 * 0.9, y1 - 0.05, 0], [x1 * 0.9, y1 - 0.05, 0], [0, y1 - 0.05, h * 0.95], [0, 1, 0], [0, 1, 0], [0, 1, 0], BLACK, 0); break; }
    case 'barrel': m.cyl([0, 0, 0], [0, 0, h], 0.29, 0.29, c(0.24, 0.13, 0.08), M.metal, 14, false); for (const z of [0.05, 0.42, h - 0.04]) m.cyl([0, 0, z - 0.02], [0, 0, z + 0.02], 0.305, 0.305, c(0.18, 0.1, 0.07), M.metal, 14, false); m.cyl([0, 0, h - 0.14], [0, 0, h - 0.12], 0.28, 0.28, c(1, 0.32, 0.05), M.emit, 12); break;
    case 'car': car(m, f, r); break;
  }
}
const CARCOL = [c(0.33, 0.34, 0.35), c(0.3, 0.08, 0.06), c(0.1, 0.16, 0.24), c(0.47, 0.46, 0.42), c(0.13, 0.14, 0.14), c(0.19, 0.25, 0.2)];
function car(m, f, r) {
  // 로컬 y가 길이 방향이므로 90도 돌려 x를 길이로 쓴다
  m.m = mul(m.m, trs(0, 0, 0, 0, 0, Math.PI / 2 + (r() < 0.5 ? Math.PI : 0)));
  const col = f.burnt ? c(0.075, 0.06, 0.05) : CARCOL[f.color], mt = f.burnt ? M.metal : M.paint, van = f.color === 3;
  m.loft([[-2.12, 0.68, 0.36, 0.7, 0.62], [-2.05, 0.82, 0.26, 0.86, 0.72], [-1.5, 0.89, 0.22, 0.93, 0.8], [-0.5, 0.91, 0.2, 0.92, 0.84], [0.7, 0.91, 0.2, 0.9, 0.83], [1.5, 0.88, 0.22, 0.83, 0.76], [2.0, 0.8, 0.26, 0.7, 0.66], [2.12, 0.66, 0.34, 0.58, 0.6]], col, mt, 18);
  const roof = van ? 1.75 : 1.42, g = f.burnt ? c(0.02, 0.02, 0.02) : c(0.05, 0.07, 0.08);
  m.loft([[van ? -2.0 : -1.75, 0.74, 0.8, 0.9, 0.7], [van ? -1.9 : -1.15, 0.78, 0.8, roof - 0.06, 0.6], [-0.3, 0.8, 0.8, roof - 0.01, 0.62], [0.35, 0.79, 0.8, roof - 0.04, 0.61], [1.15, 0.74, 0.78, 0.88, 0.7]], g, f.burnt ? M.metal : M.glass, 16);
  m.loft([[van ? -1.93 : -1.22, 0.52, roof - 0.1, roof - 0.03, 0.5], [van ? -1.8 : -1.0, 0.62, roof - 0.09, roof + 0.01, 0.56], [-0.3, 0.64, roof - 0.08, roof + 0.035, 0.58], [0.3, 0.62, roof - 0.1, roof + 0.005, 0.56], [0.45, 0.5, roof - 0.12, roof - 0.05, 0.48]], col, mt, 14);
  for (const s of [-1, 1]) { m.cyl([-0.42, s * 0.8, 0.85], [-0.42, s * 0.62, roof - 0.03], 0.035, 0.03, col, mt, 6); m.cyl([1.12, s * 0.7, 0.84], [0.4, s * 0.58, roof - 0.05], 0.035, 0.03, col, mt, 6); m.cyl([van ? -1.95 : -1.7, s * 0.7, 0.86], [van ? -1.88 : -1.12, s * 0.57, roof - 0.05], 0.04, 0.035, col, mt, 6); }
  for (const x of [-1.32, 1.34]) for (const s of [-1, 1]) { const flat = r() < 0.4 ? 0.05 : 0; m.cyl([x, s * 0.72, 0.31 - flat], [x, s * 0.93, 0.31 - flat], 0.31, 0.3, c(0.035, 0.035, 0.035), M.plain, 16); if (!f.burnt) m.cyl([x, s * 0.925, 0.31 - flat], [x, s * 0.94, 0.31 - flat], 0.17, 0.16, STEEL, M.metal, 10); }
  if (!f.burnt) for (const s of [-1, 1]) { m.ball(2.06, s * 0.55, 0.6, 0.05, 0.14, 0.07, c(0.5, 0.5, 0.45), M.glass, 8); m.ball(-2.1, s * 0.58, 0.68, 0.04, 0.12, 0.07, c(0.32, 0.03, 0.02), M.glass, 8); m.box(-0.15, s * 0.905 - 0.01, 0.72, 0.02, s * 0.905 + 0.015, 0.75, BLACK); m.ball(0.75, s * 0.98, 0.93, 0.07, 0.09, 0.06, col, mt, 6); }
  // 문틈, 몰딩, 범퍼, 그릴, 배기관
  for (const s of [-1, 1]) { const y = s * 0.905; for (const x of [-0.98, -0.2, 0.62]) m.box(x - 0.008, y - 0.02, 0.32, x + 0.008, y + 0.012, 0.84, BLACK); m.box(-1.0, y - 0.02, 0.5, 0.64, y + 0.02, 0.54, c(0.07, 0.07, 0.07), M.plain, 0.008); m.box(-0.95, y - 0.03, 0.2, 0.9, y - 0.005, 0.27, BLACK); for (const x of [-1.32, 1.34]) m.cyl([x, s * 0.84, 0.33], [x, s * 0.9 + 0.004 * s, 0.33], 0.385, 0.385, c(0.03, 0.03, 0.03), M.plain, 18); }
  for (const s of [-1, 1]) m.box(s * 2.1 - 0.06, -0.74, 0.3, s * 2.1 + 0.06, 0.74, 0.42, c(0.085, 0.085, 0.085), M.plain, 0.03); m.box(2.07, -0.42, 0.5, 2.115, 0.42, 0.62, BLACK, M.plain, 0.01); m.cyl([-2.2, -0.5, 0.25], [-1.9, -0.5, 0.25], 0.03, 0.03, STEEL, M.metal, 8);
  m.box(2.13, -0.22, 0.31, 2.17, 0.22, 0.41, c(0.38, 0.38, 0.35)).box(-2.17, -0.22, 0.31, -2.13, 0.22, 0.41, c(0.38, 0.38, 0.35));
}

function tree(m, t, r) {
  m.at(t.x, t.y, 0, t.a);
  const s = t.s, col = c(0.13, 0.1, 0.08);
  if (t.kind === 'pine') {
    m.cyl([0, 0, 0], [0, 0, 5.4 * s], 0.15 * s, 0.03, col, M.bark, 7, false);
    // 가지가 층층이 처진 침엽수
    for (let l = 0; l < 10; l++) { const z = (1.2 + l * 0.44) * s, R = (1.75 - l * 0.155) * s, n = 9; for (let i = 0; i < n; i++) { const a = (i / n) * TAU + l * 0.7 + r() * 0.4, q = R * r.range(0.75, 1.1), w = 0.24 * s, e = [Math.cos(a) * q, Math.sin(a) * q, z - q * 0.36], sx = -Math.sin(a) * w, sy = Math.cos(a) * w, g = r.range(0.7, 1.2); const gc = c(0.055 * g, 0.085 * g, 0.05 * g); m.tri([0, 0, z + 0.15], [e[0] * 0.65 + sx * 1.3, e[1] * 0.65 + sy * 1.3, e[2] * 0.5 + z * 0.5 - 0.1], e, [0, 0, 1], [-Math.sin(a) * 0.4, Math.cos(a) * 0.4, 0.9], [Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0.8], gc, M.leaf); m.tri([0, 0, z + 0.15], [e[0] * 0.65 - sx * 1.3, e[1] * 0.65 - sy * 1.3, e[2] * 0.5 + z * 0.5 - 0.1], e, [0, 0, 1], [Math.sin(a) * 0.4, -Math.cos(a) * 0.4, 0.9], [Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0.8], gc, M.leaf); } }
    return;
  }
  const grow = (p, d, len, rad, lv) => {
    const e = [p[0] + d[0] * len, p[1] + d[1] * len, p[2] + d[2] * len];
    m.cyl(p, e, rad, rad * 0.62, col, M.bark, [7, 5, 4, 3][lv], false);
    if (lv >= 3) { if (r() < 0.3) for (let i = 0; i < 2; i++) { const o = [e[0] + r.range(-0.15, 0.15), e[1] + r.range(-0.15, 0.15), e[2] + r.range(-0.1, 0.1)]; m.tri(o, [o[0] + 0.14, o[1] + 0.03, o[2] - 0.03], [o[0] + 0.05, o[1] + 0.13, o[2] + 0.04], [0, 0, 1], [0, 0, 1], [0, 0, 1], c(0.24, 0.13, 0.05), M.leaf); } return; }
    const n = lv === 0 ? 4 : 3;
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU + r() * 1.4, sp = r.range(0.45, 0.85); let q = [d[0] + Math.cos(a) * sp, d[1] + Math.sin(a) * sp, d[2] * 0.85 + 0.12]; const l = Math.hypot(...q); q = q.map((v) => v / l); grow(e, q, len * r.range(0.58, 0.78), rad * 0.6, lv + 1); }
  };
  grow([0, 0, 0], [r.range(-0.07, 0.07), r.range(-0.07, 0.07), 1], 1.7 * s, 0.17 * s, 0);
}

const EXT = { brick: M.brick, siding: M.siding, plaster: M.plaster, tilewall: M.tile, metal: M.metal };
export const WALL_H = 2.7;
function building(world, b, r) {
  const m = new Mesh(), roof = new Mesh(), inside = new Mesh(), t = 0.08, zf = 0.06, H2 = WALL_H;
  const ext = EXT[b.ext], ec = b.tint, ic = b.type === 'house' ? r.pick([c(0.44, 0.4, 0.32), c(0.38, 0.41, 0.36), c(0.43, 0.38, 0.35)]) : c(0.46, 0.47, 0.44);
  for (const [x0, y0, x1, y1, k] of b.floors) { m.indoor = 1; const col = { wood: c(0.27, 0.18, 0.11), tile: c(0.4, 0.4, 0.37), concrete: c(0.3, 0.3, 0.29) }[k]; m.quad([b.x + x0, b.y + y0, zf], [b.x + x1, b.y + y0, zf], [b.x + x1, b.y + y1, zf], [b.x + x0, b.y + y1, zf], [0, 0, 1], col, M[k]); }
  m.indoor = 0; m.box(b.x - 0.14, b.y - 0.14, 0, b.x + b.w + 0.14, b.y + b.h + 0.14, 0.05, c(0.26, 0.26, 0.25), M.concrete);
  // 벽 한 칸: 앞뒤 면의 재질이 안팎에 따라 다르다
  const seg = (d, x, y, u0, u1, z0, z1) => {
    const inA = world.buildingAt(d === 'h' ? x : x - 1, d === 'h' ? y - 1 : y) === b.i, inB = world.buildingAt(x, y) === b.i;
    const P = d === 'h' ? (u, v, z) => [x + u, y + v, z] : (u, v, z) => [x + v, y + u, z];
    const N = (s) => (d === 'h' ? [0, s, 0] : [s, 0, 0]);
    for (const [v, s, inn] of [[-t, -1, inA], [t, 1, inB]]) { m.indoor = inn ? 1 : 0; m.quad(P(u0, v, z0), P(u1, v, z0), P(u1, v, z1), P(u0, v, z1), N(s), inn ? ic : ec, inn ? M.inner : ext); }
    m.indoor = 0.5; const cc = ic.map((q) => q * 0.8);
    m.quad(P(u0, -t, z1), P(u1, -t, z1), P(u1, t, z1), P(u0, t, z1), [0, 0, 1], cc, M.plaster);
    if (z0 > 0.1) m.quad(P(u0, -t, z0), P(u1, -t, z0), P(u1, t, z0), P(u0, t, z0), [0, 0, -1], cc, M.plaster);
    const e = t - 0.006; for (const [u, s] of [[u0 + 0.006, -1], [u1 - 0.006, 1]]) m.quad(P(u, -e, z0), P(u, e, z0), P(u, e, z1), P(u, -e, z1), d === 'h' ? [s, 0, 0] : [0, s, 0], cc, M.plaster);
  };
  const edge = (d, x, y, v) => {
    if (v === WALL) seg(d, x, y, -t, 1 + t, 0, H2);
    if (v === DOOR) { seg(d, x, y, -t, 1 + t, 2.08, H2); seg(d, x, y, -t, 0.07, 0, 2.08); seg(d, x, y, 0.93, 1 + t, 0, 2.08); }
    if (v === WINDOW) {
      const shop = b.type !== 'house' && b.type !== 'ware', z0 = shop ? 0.55 : 0.95, z1 = shop ? 2.2 : 1.95, wf = c(0.3, 0.28, 0.24);
      seg(d, x, y, -t, 1 + t, 0, z0); seg(d, x, y, -t, 1 + t, z1, H2); seg(d, x, y, -t, 0.08, z0, z1); seg(d, x, y, 0.92, 1 + t, z0, z1);
      const B = (u0, v0, a, u1, v1, e, col, mt) => (d === 'h' ? m.box(x + u0, y + v0, a, x + u1, y + v1, e, col, mt) : m.box(x + v0, y + u0, a, x + v1, y + u1, e, col, mt));
      m.indoor = 0; B(0.06, -0.1, z0 - 0.04, 0.94, 0.1, z0, wf, M.wood); B(0.08, -0.03, z1 - 0.05, 0.92, 0.03, z1, wf, M.wood); B(0.48, -0.025, z0, 0.52, 0.025, z1, wf, M.wood); B(0.08, -0.025, (z0 + z1) / 2 - 0.02, 0.92, 0.025, (z0 + z1) / 2 + 0.02, wf, M.wood);
      if (r() < 0.75) r(); if (r() < 0.75) r(); // 유리는 여닫고 깨지므로 paneMesh로 따로 그린다. 난수 순서는 그대로 둔다
    }
  };
  for (let j = 0; j <= b.h; j++) for (let i = 0; i < b.w; i++) { const v = world.wallN[world.e(b.x + i, b.y + j)]; if (v && v <= 3) edge('h', b.x + i, b.y + j, v); }
  for (let i = 0; i <= b.w; i++) for (let j = 0; j < b.h; j++) { const v = world.wallW[world.e(b.x + i, b.y + j)]; if (v && v <= 3) edge('v', b.x + i, b.y + j, v); }
  // 천장(안쪽 면)과 지붕
  roof.indoor = 0;
  const rx0 = b.x - 0.45, ry0 = b.y - 0.45, rx1 = b.x + b.w + 0.45, ry1 = b.y + b.h + 0.45;
  if (b.roof === 'gable') {
    const alongX = b.w >= b.h, rh = (alongX ? b.h : b.w) * 0.26, rc = r.pick([c(0.2, 0.12, 0.09), c(0.13, 0.16, 0.19), c(0.17, 0.17, 0.16), c(0.12, 0.17, 0.14)]), z = H2 - 0.06;
    if (alongX) { const my = (ry0 + ry1) / 2, k = rh / (my - ry0); for (const [y, s] of [[ry0, -1], [ry1, 1]]) { roof.quad([rx0, y, z], [rx1, y, z], [rx1, my, z + rh], [rx0, my, z + rh], [0, s * k, 1], rc, M.shingle); roof.box(rx0, y - 0.04, z - 0.1, rx1, y + 0.04, z + 0.03, rc.map((q) => q * 0.7), M.wood); } for (const [x, s] of [[b.x - t, -1], [b.x + b.w + t, 1]]) roof.tri([x, b.y, H2], [x, b.y + b.h, H2], [x, my, z + rh - 0.12], [s, 0, 0], [s, 0, 0], [s, 0, 0], ec, ext); roof.box(rx0, my - 0.1, z + rh - 0.05, rx1, my + 0.1, z + rh + 0.05, rc.map((q) => q * 0.8), M.shingle, 0.04); } else { const mx = (rx0 + rx1) / 2, k = rh / (mx - rx0); for (const [x, s] of [[rx0, -1], [rx1, 1]]) { roof.quad([x, ry0, z], [x, ry1, z], [mx, ry1, z + rh], [mx, ry0, z + rh], [s * k, 0, 1], rc, M.shingle); roof.box(x - 0.04, ry0, z - 0.1, x + 0.04, ry1, z + 0.03, rc.map((q) => q * 0.7), M.wood); } for (const [y, s] of [[b.y - t, -1], [b.y + b.h + t, 1]]) roof.tri([b.x, y, H2], [b.x + b.w, y, H2], [mx, y, z + rh - 0.12], [0, s, 0], [0, s, 0], [0, s, 0], ec, ext); roof.box(mx - 0.1, ry0, z + rh - 0.05, mx + 0.1, ry1, z + rh + 0.05, rc.map((q) => q * 0.8), M.shingle, 0.04); }
    roof.box(b.x + b.w * 0.7, b.y + b.h * 0.25, z + 0.4, b.x + b.w * 0.7 + 0.5, b.y + b.h * 0.25 + 0.5, z + rh + 0.75, c(0.3, 0.17, 0.13), M.brick, 0.02);
  } else {
    const a = 0.12, z = H2, rc = b.type === 'ware' ? c(0.24, 0.26, 0.27) : c(0.2, 0.2, 0.19);
    roof.quad([b.x, b.y, z], [b.x + b.w, b.y, z], [b.x + b.w, b.y + b.h, z], [b.x, b.y + b.h, z], [0, 0, 1], rc, b.type === 'ware' ? M.metal : M.concrete);
    for (const q of [[-a, -a, b.w + a, a], [-a, b.h - a, b.w + a, b.h + a], [-a, a, a, b.h - a], [b.w - a, a, b.w + a, b.h - a]]) roof.box(b.x + q[0], b.y + q[1], z - 0.02, b.x + q[2], b.y + q[3], z + 0.42, ec.map((v) => v * 0.85), M.plaster, 0.03);
    // 옥상 실외기·환풍구
    for (let i = 0; i < 3; i++) { const x = b.x + r.range(1, b.w - 2), y = b.y + r.range(1, b.h - 2); roof.box(x, y, z, x + 0.9, y + 0.5, z + 0.6, c(0.4, 0.4, 0.38), M.metal, 0.03); roof.at(0, 0, 0).cyl([x + 0.3, y + 0.5, z + 0.3], [x + 0.3, y + 0.53, z + 0.3], 0.2, 0.2, BLACK, 0, 12); }
    roof.cyl([b.x + b.w - 1, b.y + 1, z], [b.x + b.w - 1, b.y + 1, z + 1.9], 0.02, 0.012, STEEL, M.metal, 5);
  }
  // 간판
  if (b.sign !== undefined) {
    const z0 = 2.25, z1 = 2.98, L = 4.2, e = b.signSide === 'e', cx = e ? b.y + b.h / 2 : b.x + b.w / 2, f = e ? b.x + b.w + 0.24 : b.y + b.h + 0.24;
    if (e) m.box(f - 0.16, cx - L / 2 - 0.05, z0 - 0.05, f - 0.01, cx + L / 2 + 0.05, z1 + 0.05, BLACK, M.metal); else m.box(cx - L / 2 - 0.05, f - 0.16, z0 - 0.05, cx + L / 2 + 0.05, f - 0.01, z1 + 0.05, BLACK, M.metal);
    const V = (u, v) => { const s = L * (u - 0.5); const p = e ? [f, cx + (0 - s) * -1, z0 + (z1 - z0) * v] : [cx - s, f, z0 + (z1 - z0) * v]; return p; };
    const nn = e ? [1, 0, 0] : [0, 1, 0], uv = (u, v) => [u, (b.sign + 1 - v) / 8, 0], tri = (...q) => { for (const [u, v] of q) m.vert(V(u, v), nn, uv(u, v), M.sign); };
    m.indoor = 0; m.m = ident(); tri([0, 0], [1, 0], [1, 1]); tri([0, 0], [1, 1], [0, 1]);
  }
  return { m, roof, inside };
}

/** 모든 정적 형상. 반환: { ground, chunks:[{x,y,mesh}], buildings:[{walls,roof}] } */
export function buildWorldMeshes(world) {
  const r = rng(VISUAL_SEED + 5), ground = new Mesh(), CH = 20, chunks = new Map();
  const chunk = (x, y) => { const k = `${Math.floor(x / CH)},${Math.floor(y / CH)}`; if (!chunks.has(k)) chunks.set(k, { x: (Math.floor(x / CH) + 0.5) * CH, y: (Math.floor(y / CH) + 0.5) * CH, m: new Mesh(), g: new Mesh() }); return chunks.get(k).m; }, grass = (x, y) => { chunk(x, y); return chunks.get(`${Math.floor(x / CH)},${Math.floor(y / CH)}`).g; };
  const flat = (x0, y0, x1, y1, z, col, mat) => ground.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], [0, 0, 1], col, mat);
  flat(-40, -40, W + 40, H + 40, 0, c(0.16, 0.17, 0.09), M.grass);
  for (const a of ROADS) { flat(a, -40, a + ROAD_W, H + 40, 0.012, c(0.125, 0.125, 0.13), M.asphalt); flat(-40, a, W + 40, a + ROAD_W, 0.012, c(0.125, 0.125, 0.13), M.asphalt); }
  // 보도와 차선
  const spans = [[-40, 36], [42, 78], [84, W + 40]];
  for (const a of ROADS) for (const [s, e] of spans) for (const o of [-1.5, ROAD_W]) { ground.box(s, a + o, 0, e, a + o + 1.5, 0.07, c(0.31, 0.31, 0.3), M.concrete, 0.02); ground.box(a + o, s, 0, a + o + 1.5, e, 0.07, c(0.31, 0.31, 0.3), M.concrete, 0.02); }
  for (const a of ROADS) for (let i = -38; i < W + 38; i += 3) { if (world.isRoad(i, 0) || world.isRoad(i + 1.4, 0)) continue; flat(i, a + 2.94, i + 1.5, a + 3.06, 0.02, c(0.5, 0.43, 0.2), M.line); flat(a + 2.94, i, a + 3.06, i + 1.5, 0.02, c(0.5, 0.43, 0.2), M.line); }
  for (const a of ROADS) for (const b of ROADS) for (let i = 0; i < 6; i++) { flat(a + 0.4 + i, b - 1.4, a + 0.85 + i, b - 0.1, 0.021, c(0.5, 0.5, 0.47), M.line); flat(b - 1.4, a + 0.4 + i, b - 0.1, a + 0.85 + i, 0.021, c(0.5, 0.5, 0.47), M.line); }
  // 문 앞 디딤길
  for (const d of world.doors) if (d.ext) { const [dx, dy] = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] }[d.side]; for (let i = 0; i < 6; i++) { const x = d.cx + dx * (0.75 + i * 1.02), y = d.cy + dy * (0.75 + i * 1.02); if (world.buildingAt(x, y) >= 0 || world.isRoad(x, y)) break; ground.at(x, y, 0, r.range(-0.06, 0.06)).box(-0.55, -0.48, 0, 0.55, 0.48, 0.035, c(0.27, 0.27, 0.25), M.concrete, 0.015); ground.m = ident(); } }
  // 편의점 앞 골목 포장
  flat(59.4, 63.5, 63.8, 76.4, 0.008, c(0.17, 0.165, 0.155), M.asphalt); flat(63.8, 73.1, 74.4, 76.4, 0.008, c(0.17, 0.165, 0.155), M.asphalt);

  const buildings = world.buildings.map((b) => building(world, b, r));
  for (const f of world.furniture) { const m = f.b >= 0 ? buildings[f.b].inside : chunk(f.cx, f.cy); m.indoor = f.b >= 0 ? 1 : 0; furniture(m, f, r); m.m = ident(); m.indoor = 0; }
  for (const t of world.trees) tree(chunk(t.x, t.y), t, r);
  for (const l of world.lamps) { const m = chunk(l.x, l.y).at(l.x, l.y, 0), pc = c(0.17, 0.18, 0.18); m.cyl([0, 0, 0], [0, 0, 0.5], 0.09, 0.07, pc, M.metal, 8).cyl([0, 0, 0.5], [0, 0, 4.7], 0.055, 0.04, pc, M.metal, 7).cyl([0, 0, 4.65], [l.dx * 1.2, l.dy * 1.2, 4.95], 0.035, 0.03, pc, M.metal, 6).box(l.dx * 1.25 - 0.18, l.dy * 1.25 - 0.18, 4.86, l.dx * 1.25 + 0.18, l.dy * 1.25 + 0.18, 4.97, pc, M.metal, 0.03); }
  // 전봇대와 처진 전선
  for (const a of ROADS) { let prev = null; for (let i = 4; i < W; i += 19) { if (world.isRoad(0, i) || world.isRoad(0, i + 1)) { continue; } const x = a + ROAD_W + 1.1, y = i, m = chunk(x, y).at(0, 0, 0); m.cyl([x, y, 0], [x, y, 7.2], 0.13, 0.09, c(0.2, 0.19, 0.17), M.concrete, 8).box(x - 0.7, y - 0.05, 6.5, x + 0.7, y + 0.05, 6.6, DARKWOOD, M.wood); if (prev !== null) for (const o of [-0.6, 0, 0.6]) for (let s = 0; s < 8; s++) { const z = (q) => 6.65 - Math.sin((q / 8) * Math.PI) * 0.8; m.cyl([x + o, lerp(prev, y, s / 8), z(s)], [x + o, lerp(prev, y, (s + 1) / 8), z(s + 1)], 0.012, 0.012, BLACK, 0, 3, false); } prev = y; } }
  // 담장: 콘크리트 담 + 기둥
  for (const [d, a, b0, b1] of world.fences) for (let i = b0; i < b1; i++) { const m = d === 'h' ? chunk(i, a) : chunk(a, i); m.at(0, 0, 0); if (d === 'h') m.box(i, a - 0.07, 0, i + 1, a + 0.07, 0.95, c(0.34, 0.31, 0.27), M.brick).box(i - 0.02, a - 0.1, 0.95, i + 1.02, a + 0.1, 1.02, c(0.36, 0.36, 0.34), M.concrete, 0.02); else m.box(a - 0.07, i, 0, a + 0.07, i + 1, 0.95, c(0.34, 0.31, 0.27), M.brick).box(a - 0.1, i - 0.02, 0.95, a + 0.1, i + 1.02, 1.02, c(0.36, 0.36, 0.34), M.concrete, 0.02); }
  // 풀, 낙엽, 종이, 잔해
  for (let i = 0; i < 8500; i++) {
    const x = r.range(0.5, W - 0.5), y = r.range(0.5, H - 0.5); if (world.buildingAt(x, y) >= 0 || world.isRoad(x, y) || [-1.6, 1.6].some((o) => world.isRoad(x + o, y) || world.isRoad(x, y + o))) continue;
    if (x > 59 && x < 75 && y > 63 && y < 77) continue; // 골목 포장
    const m = grass(x, y).at(x, y, 0, r() * 6), g = r.range(0.7, 1.15), col = r() < 0.6 ? c(0.17 * g, 0.18 * g, 0.075 * g) : c(0.25 * g, 0.21 * g, 0.11 * g), s = r.range(0.09, 0.26);
    for (let q = 0; q < 5; q++) { const a = q * 1.3 + r(), lx = Math.cos(a) * 0.07, ly = Math.sin(a) * 0.07, px = -Math.sin(a) * 0.011, py = Math.cos(a) * 0.011; m.tri([lx - px, ly - py, 0], [lx + px, ly + py, 0], [lx * 2.3, ly * 2.3, s * r.range(0.6, 1.1)], [0, 0, 1], [0, 0, 1], [0, 0, 1], col, M.leaf); }
  }
  for (let i = 0; i < 2600; i++) {
    const x = r.range(1, W - 1), y = r.range(1, H - 1); if (world.buildingAt(x, y) >= 0) continue; const m = grass(x, y).at(x, y, 0.075, r() * 6), k = r();
    if (k < 0.62) { const g = r.range(0.6, 1.3); m.quad([-0.06, -0.03, 0.01], [0.05, -0.05, 0.02], [0.07, 0.04, 0.005], [-0.03, 0.05, 0.025], [0, 0, 1], c(0.26 * g, 0.14 * g, 0.05 * g), M.leaf); } else if (k < 0.78) m.quad([-0.12, -0.16, 0.01], [0.1, -0.15, 0.03], [0.12, 0.16, 0.005], [-0.1, 0.14, 0.02], [0, 0, 1], c(0.5, 0.48, 0.42), M.plain); else if (k < 0.93) m.ball(0, 0, 0, r.range(0.04, 0.12), r.range(0.04, 0.1), 0.05, c(0.24, 0.23, 0.21), M.concrete, 6); else m.cyl([-0.08, 0, -0.03], [0.08, 0, -0.03], 0.035, 0.035, c(0.3, 0.12, 0.1), M.metal, 6);
  }
  // 잡동사니: 깨진 유리, 돌무더기, 쓰레기봉투, 상자, 폐타이어, 벽 밑 잡초. 밟고 지나갈 만큼 낮아 충돌은 없다
  const q = rng(90210), free = (x, y) => x > 1 && y > 1 && x < W - 1 && y < H - 1 && world.buildingAt(x, y) < 0 && !world.doors.some((d) => Math.hypot(d.cx - x, d.cy - y) < 1.6);
  const rubble = (m, x, y, n, sp, z = 0.02) => { for (let i = 0; i < n; i++) { const a = q() * TAU, d = q() * q() * sp, s = q.range(0.03, 0.11); m.at(x + Math.cos(a) * d, y + Math.sin(a) * d, z, q() * 6, q.range(-0.4, 0.4), q.range(-0.4, 0.4)).box(-s, -s * 0.7, -s * 0.3, s, s * 0.7, s * 0.6, q.pick([c(0.27, 0.26, 0.24), c(0.25, 0.14, 0.1), c(0.2, 0.19, 0.18)]), M.concrete, s * 0.25); } };
  const glass = (m, x, y, n, sp, z = 0.03) => { for (let i = 0; i < n; i++) { const a = q() * TAU, d = q() * sp, s = q.range(0.02, 0.07); m.at(x + Math.cos(a) * d, y + Math.sin(a) * d, z, q() * 6).tri([0, 0, 0], [s, 0.2 * s, 0.004], [0.3 * s, s, 0], [0, 0, 1], [0.1, 0, 1], [0, 0.1, 1], c(0.32, 0.38, 0.38), M.glass); } };
  const weed = (x, y, s) => { const m = grass(x, y).at(x, y, 0, q() * 6), g = q.range(0.6, 1.1), col = q() < 0.55 ? c(0.1 * g, 0.115 * g, 0.045 * g) : c(0.19 * g, 0.15 * g, 0.075 * g); for (let i = 0; i < 7; i++) { const a = i * 0.93 + q(), px = -Math.sin(a) * 0.012, py = Math.cos(a) * 0.012, l = s * q.range(0.6, 1.2), lx = Math.cos(a) * l * 0.55, ly = Math.sin(a) * l * 0.55; m.tri([-px, -py, 0], [px, py, 0], [lx, ly, l], [0, 0, 1], [0, 0, 1], [0, 0, 1], col, M.leaf); } };
  for (const b of world.buildings) { for (let i = 0; i < (b.w + b.h) * 5; i++) { const t = q(), s = Math.floor(q() * 4), o = q.range(0.18, 0.5), x = s < 2 ? b.x + t * b.w : s === 2 ? b.x - o : b.x + b.w + o, y = s >= 2 ? b.y + t * b.h : s === 0 ? b.y - o : b.y + b.h + o; if (free(x, y) && !world.isRoad(x, y)) weed(x, y, q.range(0.12, 0.42)); } }
  for (const [d, a, b0, b1] of world.fences) for (let i = b0; i < b1; i += 0.22) { const o = q.pick([-1, 1]) * q.range(0.12, 0.4); if (d === 'h') weed(i, a + o, q.range(0.15, 0.5)); else weed(a + o, i, q.range(0.15, 0.5)); }
  for (const a of ROADS) for (let i = 1; i < W - 1; i += 0.34) { if (world.isRoad(i, 0)) continue; for (const o of [-1.62, ROAD_W + 1.62]) if (q() < 0.62) { if (free(i, a + o)) weed(i, a + o + q.range(-0.12, 0.12), q.range(0.08, 0.3)); if (free(a + o, i)) weed(a + o + q.range(-0.12, 0.12), i, q.range(0.08, 0.3)); } }
  for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) for (const [arr, h] of [[world.wallN, 1], [world.wallW, 0]]) if (arr[world.e(x, y)] === WINDOW) { const gx = h ? x + 0.5 : x, gy = h ? y : y + 0.5; for (const s of [-0.5, 0.5]) { const px = h ? gx : gx + s, py = h ? gy + s : gy, b = world.buildingAt(px, py), m = b >= 0 ? buildings[b].inside : grass(px, py); m.indoor = b >= 0 ? 1 : 0; glass(m, px, py, 9, 0.42, b >= 0 ? 0.068 : 0.03); m.m = ident(); m.indoor = 0; } }
  for (let i = 0; i < 230; i++) { const x = q.range(2, W - 2), y = q.range(2, H - 2); if (!free(x, y) || world.blocked[(y | 0) * W + (x | 0)]) continue; const m = chunk(x, y), k = q(), road = world.isRoad(x, y); if (road && k > 0.6) continue;
    if (k < 0.45) rubble(m, x, y, 9, 0.8); else if (k < 0.62) glass(m, x, y, 14, 0.6); else if (k < 0.76) { m.at(x, y, 0, q() * 6); for (let j = 0; j < 2 + (i % 2); j++) m.ball(j * 0.34, q.range(-0.1, 0.1), 0.13, 0.22, 0.2, 0.17, c(0.045, 0.047, 0.05), M.plain, 9); } else if (k < 0.9) { m.at(x, y, 0, q() * 6).box(-0.24, -0.18, 0, 0.24, 0.18, 0.26, c(0.31, 0.23, 0.14), M.plain, 0.012).box(-0.24, -0.4, 0.24, 0.24, -0.18, 0.255, c(0.29, 0.21, 0.13), M.plain); } else { m.at(x, y, 0.09, q() * 6); for (let j = 0; j < 14; j++) { const a = (j / 14) * TAU, b = ((j + 1) / 14) * TAU; m.cyl([Math.cos(a) * 0.24, Math.sin(a) * 0.24, 0], [Math.cos(b) * 0.24, Math.sin(b) * 0.24, 0], 0.085, 0.085, c(0.035, 0.035, 0.036), M.plain, 7, false); } }
    m.m = ident(); }
  // 실내: 깔개와 흩어진 종이·부스러기
  for (const f of world.furniture) if (f.b >= 0 && (f.kind === 'sofa' || f.kind === 'bed') && q() < 0.8) { const fr = [[0, 1], [1, 0], [0, -1], [-1, 0]][f.rot], b = world.buildings[f.b], m = buildings[f.b].inside, cx = f.cx + fr[0] * (f.kind === 'bed' ? 0.3 : 1.2) + (f.kind === 'bed' ? fr[1] * 1.1 : 0), cy = f.cy + fr[1] * (f.kind === 'bed' ? 0.3 : 1.2) + (f.kind === 'bed' ? fr[0] * 1.1 : 0), hw = 0.62, x0 = Math.max(b.x + 0.12, cx - hw * (fr[0] ? 0.8 : 1.4)), x1 = Math.min(b.x + b.w - 0.12, cx + hw * (fr[0] ? 0.8 : 1.4)), y0 = Math.max(b.y + 0.12, cy - hw * (fr[1] ? 0.8 : 1.4)), y1 = Math.min(b.y + b.h - 0.12, cy + hw * (fr[1] ? 0.8 : 1.4)); let clear = x1 - x0 > 0.6 && y1 - y0 > 0.6; for (let y = Math.floor(y0); y <= y1; y++) for (let x = Math.floor(x0); x <= x1; x++) { if (x > x0 && world.wallW[world.e(x, y)]) clear = false; if (y > y0 && world.wallN[world.e(x, y)]) clear = false; } if (!clear) continue;
    const rc = q.pick([c(0.24, 0.09, 0.075), c(0.11, 0.13, 0.16), c(0.2, 0.17, 0.11)]); m.indoor = 1; const fl = (i, z, col) => m.quad([x0 + i, y0 + i, z], [x1 - i, y0 + i, z], [x1 - i, y1 - i, z], [x0 + i, y1 - i, z], [0, 0, 1], col, M.fabric); fl(0, 0.066, rc); fl(0.09, 0.0675, rc.map((v) => v * 1.7)); fl(0.13, 0.069, rc.map((v) => v * 0.9)); m.indoor = 0; }
  for (const b of world.buildings) { const m = buildings[b.i].inside; m.indoor = 1; for (let i = 0; i < b.w * b.h * 0.5; i++) { const x = b.x + q.range(0.25, b.w - 0.25), y = b.y + q.range(0.25, b.h - 0.25); if (world.blocked[(y | 0) * W + (x | 0)]) continue; const k = q(); if (k < 0.45) { const g = q.range(0.5, 1); m.at(x, y, 0.066, q() * 6).quad([-0.1, -0.14, 0], [0.1, -0.14, 0.012], [0.1, 0.14, 0], [-0.1, 0.14, 0.01], [0, 0, 1], c(0.4 * g, 0.38 * g, 0.32 * g), M.plain); } else if (k < 0.8) rubble(m, x, y, 5, 0.35, 0.07); else m.at(x, y, 0.1, q() * 6).cyl([-0.06, 0, 0], [0.06, 0, 0], 0.035, 0.035, c(0.2, 0.17, 0.13), M.metal, 8); } m.m = ident(); m.indoor = 0; }
  // 놀이터: 미끄럼틀과 그네
  { const m = chunk(18, 62).at(24, 63, 0); const s = c(0.33, 0.13, 0.08), b = c(0.16, 0.24, 0.3); for (const x of [0, 1]) for (const y of [0, 1]) m.cyl([x, y, 0], [x, y, 2.2], 0.04, 0.04, b, M.metal, 6); m.box(0, 0, 1.25, 1, 1, 1.32, STEEL, M.metal); m.quad([1, 0.15, 1.3], [1, 0.85, 1.3], [3.1, 0.85, 0.15], [3.1, 0.15, 0.15], [0.5, 0, 0.86], s, M.metal); world.solid(24, 63, 25, 64); world.blocked[63 * W + 24] = 1; m.at(18, 68, 0); for (const x of [0, 3]) { m.cyl([x, -0.6, 0], [x, 0, 2.2], 0.04, 0.04, b, M.metal, 6).cyl([x, 0.6, 0], [x, 0, 2.2], 0.04, 0.04, b, M.metal, 6); } m.cyl([0, 0, 2.2], [3, 0, 2.2], 0.04, 0.04, b, M.metal, 6); for (const x of [0.9, 2.1]) { for (const o of [-0.2, 0.2]) m.cyl([x + o, 0, 2.2], [x + o, 0.1, 0.5], 0.01, 0.01, STEEL, M.metal, 4); m.box(x - 0.25, 0, 0.46, x + 0.25, 0.2, 0.5, BLACK); } }
  return { ground, chunks: [...chunks.values()], buildings: buildings.map((b) => ({ walls: b.m, roof: b.roof, inside: b.inside })) };
}

// ── 움직이는 물건 ──
export function doorMesh() { const m = new Mesh(); m.box(0.07, -0.03, 0.06, 0.93, 0.03, 2.06, c(0.3, 0.2, 0.13), M.wood, 0.01); for (const s of [-1, 1]) { m.box(0.18, s * 0.03 - 0.008, 0.25, 0.82, s * 0.03 + 0.008, 0.95, c(0.26, 0.17, 0.11), M.wood).box(0.18, s * 0.03 - 0.008, 1.1, 0.82, s * 0.03 + 0.008, 1.9, c(0.26, 0.17, 0.11), M.wood).ball(0.84, s * 0.075, 1.02, 0.035, 0.035, 0.035, c(0.45, 0.4, 0.25), M.metal, 8); } return m; }
/** 창유리. st 0 닫힘, 1 아래짝을 올려 연 것, 2 깨져 남은 조각 */
export function paneMesh(shop, st) {
  const m = new Mesh(), z0 = shop ? 0.55 : 0.95, z1 = shop ? 2.2 : 1.95, mid = (z0 + z1) / 2, g = c(0.1, 0.13, 0.15), wf = c(0.36, 0.33, 0.28);
  if (st === 2) { for (const [x0, x1, h, s] of [[0.1, 0.2, 0.42, 1], [0.2, 0.33, 0.16, -1], [0.36, 0.47, 0.3, -1], [0.53, 0.64, 0.24, 1], [0.7, 0.8, 0.1, 1], [0.8, 0.9, 0.5, -1]]) { const a = s > 0 ? x0 : x1; for (const y of [-0.006, 0.006]) m.tri([x0, y, z0], [x1, y, z0], [a, y, z0 + h * (z1 - z0)], [0, Math.sign(y), 0], [0, Math.sign(y), 0], [0, Math.sign(y), 0], g, M.glass); } return m; }
  for (const [x0, x1] of [[0.1, 0.48], [0.52, 0.9]]) { m.box(x0, -0.006, mid, x1, 0.006, z1 - 0.04, g, M.glass); if (st) m.box(x0, 0.03, mid + 0.06, x1, 0.042, z1 - 0.02, g, M.glass); else m.box(x0, -0.006, z0, x1, 0.006, mid, g, M.glass); }
  if (st) m.box(0.08, 0.02, mid + 0.01, 0.92, 0.055, mid + 0.07, wf, M.wood); else m.box(0.08, -0.02, z0, 0.92, 0.02, z0 + 0.04, wf, M.wood); return m;
}
/** 헬리콥터 몸통(+x가 앞)과 날개 */
export function heliMesh() {
  const m = new Mesh(), g = c(0.09, 0.11, 0.07), k = c(0.03, 0.03, 0.03);
  m.box(-1.6, -0.85, -0.8, 1.9, 0.85, 0.9, g, M.metal, 0.35).box(1.5, -0.7, -0.6, 2.7, 0.7, 0.45, c(0.05, 0.07, 0.08), M.glass, 0.3).box(-6.2, -0.18, 0.1, -1.5, 0.18, 0.55, g, M.metal, 0.1).box(-6.5, -0.07, 0.1, -5.8, 0.07, 1.6, g, M.metal).box(-0.35, -0.35, 0.9, 0.35, 0.35, 1.25, k, M.metal);
  for (const s of [-1, 1]) m.box(-1.6, s * 1 - 0.06, -1.35, 2, s * 1 + 0.06, -1.23, k, M.metal).box(-0.9, s * 0.85 - 0.05, -1.3, -0.8, s * 0.85 + 0.05, -0.7, k, M.metal).box(1, s * 0.85 - 0.05, -1.3, 1.1, s * 0.85 + 0.05, -0.7, k, M.metal); return m;
}
/** 커튼. 안쪽(+y)에 걸린다. 걷으면 양옆으로 몰린다 */
export function curtainMesh(shop, shut) {
  const m = new Mesh(), z0 = shop ? 0.45 : 0.78, z1 = shop ? 2.24 : 2.04, a = c(0.33, 0.27, 0.2), b = c(0.27, 0.22, 0.165); m.cyl([-0.04, 0.12, z1], [1.04, 0.12, z1], 0.014, 0.014, c(0.2, 0.18, 0.15), M.metal, 6);
  const n = shut ? 12 : 3; for (const s of [0, 1]) for (let i = 0; i < (shut ? 6 : n); i++) { const w = shut ? 0.088 : 0.05, x = s ? 1.02 - (i + 1) * w : -0.02 + i * w, d = i % 2 ? 0.02 : 0; m.box(x, 0.1 + d, z0, x + w, 0.125 + d, z1, i % 2 ? a : b, M.fabric); } return m;
}
/** 마당의 빗물 통 */
export function rainMesh() { const m = new Mesh(), b = c(0.13, 0.2, 0.27); m.cyl([0, 0, 0], [0, 0, 0.92], 0.3, 0.3, b, M.plain, 16, false); for (const z of [0.06, 0.32, 0.6, 0.9]) m.cyl([0, 0, z - 0.02], [0, 0, z + 0.02], 0.315, 0.315, c(0.1, 0.15, 0.2), M.plain, 16, false); m.cyl([0, 0, 0.78], [0, 0, 0.8], 0.29, 0.29, c(0.09, 0.13, 0.15), M.glass, 16); for (const s of [-1, 1]) m.box(-0.34, s * 0.36 - 0.03, 0, -0.28, s * 0.36 + 0.03, 1.55, DARKWOOD, M.wood).box(0.28, s * 0.36 - 0.03, 0, 0.34, s * 0.36 + 0.03, 1.25, DARKWOOD, M.wood); m.tri([-0.45, -0.5, 1.6], [0.45, -0.5, 1.2], [0.45, 0.5, 1.2], [0.4, 0, 0.9], [0.4, 0, 0.9], [0.4, 0, 0.9], c(0.24, 0.3, 0.33), M.fabric); m.tri([-0.45, -0.5, 1.6], [0.45, 0.5, 1.2], [-0.45, 0.5, 1.6], [0.4, 0, 0.9], [0.4, 0, 0.9], [0.4, 0, 0.9], c(0.24, 0.3, 0.33), M.fabric); return m; }
/** 휴대 발전기 */
export function genMesh() { const m = new Mesh(), k = c(0.07, 0.07, 0.07), r = c(0.42, 0.14, 0.06); for (const x of [-0.38, 0.38]) for (const y of [-0.26, 0.26]) m.box(x - 0.02, y - 0.02, 0, x + 0.02, y + 0.02, 0.62, k, M.metal); for (const y of [-0.26, 0.26]) m.box(-0.4, y - 0.02, 0.6, 0.4, y + 0.02, 0.64, k, M.metal).box(-0.4, y - 0.02, 0.06, 0.4, y + 0.02, 0.1, k, M.metal); m.box(-0.33, -0.22, 0.4, 0.33, 0.22, 0.6, r, M.metal, 0.04).cyl([-0.3, 0, 0.25], [0.02, 0, 0.25], 0.15, 0.15, c(0.3, 0.3, 0.3), M.metal, 12).box(0.06, -0.17, 0.1, 0.32, 0.17, 0.38, c(0.2, 0.2, 0.2), M.metal, 0.02).cyl([0.1, 0, 0.6], [0.1, 0, 0.64], 0.04, 0.04, k, M.metal, 8).box(-0.2, 0.2, 0.28, 0.1, 0.23, 0.4, c(0.5, 0.45, 0.2), M.plain); return m; }
export function rotorMesh() { const m = new Mesh(), k = c(0.03, 0.03, 0.03); m.box(-5.2, -0.16, 1.27, 5.2, 0.16, 1.31, k, M.metal).box(-0.16, -5.2, 1.27, 0.16, 5.2, 1.31, k, M.metal); return m; }
export function boardMesh() { const m = new Mesh(); m.box(-0.62, -0.02, -0.09, 0.62, 0.02, 0.09, c(0.4, 0.28, 0.17), M.wood, 0.008); for (const s of [-0.52, 0.52]) m.cyl([s, -0.03, 0], [s, 0.03, 0], 0.014, 0.014, STEEL, M.metal, 6); return m; }
/** 무기·아이템: 손잡이가 원점, +x로 뻗는다 (총은 총구가 +x, 위가 +z) */
export function itemMesh(id) {
  const m = new Mesh(), S = c(0.42, 0.44, 0.45), g = c(0.09, 0.1, 0.11), wd = c(0.38, 0.26, 0.15);
  switch (id) {
    case 'knife': m.cyl([-0.06, 0, 0], [0.06, 0, 0], 0.016, 0.018, DARKWOOD, M.wood, 6).box(0.06, -0.004, -0.02, 0.24, 0.004, 0.025, S, M.metal).tri([0.24, 0, -0.02], [0.24, 0, 0.025], [0.3, 0, -0.018], [0, 1, 0], [0, 1, 0], [0, 1, 0], S, M.metal); break;
    case 'hammer': m.cyl([-0.08, 0, 0], [0.3, 0, 0], 0.016, 0.014, wd, M.wood, 6).cyl([0.29, 0, -0.07], [0.29, 0, 0.07], 0.026, 0.024, S, M.metal, 8); break;
    case 'baton': m.cyl([-0.1, 0, 0], [0.48, 0, 0], 0.018, 0.017, g, M.plain, 8); break;
    case 'bat': case 'nailbat': m.cyl([-0.12, 0, 0], [0.25, 0, 0], 0.017, 0.022, id === 'bat' ? wd : wd.map((v) => v * 0.7), M.wood, 8).cyl([0.25, 0, 0], [0.7, 0, 0], 0.022, 0.036, id === 'bat' ? wd : wd.map((v) => v * 0.7), M.wood, 8).ball(0.7, 0, 0, 0.02, 0.036, 0.036, wd, M.wood, 8); if (id === 'nailbat') for (let i = 0; i < 9; i++) { const a = i * 2.4, x = 0.42 + i * 0.03; m.cyl([x, 0, 0], [x, Math.cos(a) * 0.09, Math.sin(a) * 0.09], 0.005, 0.003, S, M.metal, 4); } break;
    case 'crowbar': m.cyl([-0.12, 0, 0], [0.55, 0, 0], 0.014, 0.014, c(0.3, 0.07, 0.05), M.metal, 6).cyl([0.55, 0, 0], [0.62, 0, -0.06], 0.014, 0.012, c(0.3, 0.07, 0.05), M.metal, 6).cyl([0.62, 0, -0.06], [0.6, 0, -0.12], 0.012, 0.007, S, M.metal, 6); break;
    case 'axe': m.cyl([-0.12, 0, 0], [0.5, 0, 0], 0.018, 0.015, wd, M.wood, 6).box(0.4, -0.014, -0.16, 0.5, 0.014, 0.03, S, M.metal, 0.012).box(0.37, -0.004, -0.2, 0.53, 0.004, -0.15, c(0.6, 0.6, 0.6), M.metal); break;
    case 'spear': m.cyl([-0.55, 0, 0], [0.95, 0, 0], 0.016, 0.015, wd, M.wood, 6).box(0.92, -0.004, -0.02, 1.16, 0.004, 0.02, S, M.metal).cyl([0.86, 0, 0], [0.98, 0, 0], 0.024, 0.024, g, M.fabric, 6); break;
    case 'pistol': m.box(-0.05, -0.014, 0.02, 0.17, 0.014, 0.062, g, M.metal, 0.005).box(-0.05, -0.013, -0.1, 0.0, 0.013, 0.03, BLACK, M.plain, 0.005).box(0.0, -0.006, -0.02, 0.05, 0.006, -0.01, g, M.metal); break;
    case 'shotgun': m.cyl([0.05, 0, 0.045], [0.72, 0, 0.045], 0.013, 0.013, g, M.metal, 7).cyl([0.1, 0, 0.018], [0.6, 0, 0.018], 0.013, 0.013, g, M.metal, 7).box(-0.12, -0.02, -0.01, 0.12, 0.02, 0.065, g, M.metal, 0.008).box(-0.42, -0.018, -0.09, -0.1, 0.018, 0.03, wd, M.wood, 0.012).box(0.25, -0.024, -0.005, 0.45, 0.024, 0.035, wd, M.wood, 0.01); break;
    case 'flashlight': m.cyl([-0.09, 0, 0], [0.07, 0, 0], 0.018, 0.018, g, M.metal, 8).cyl([0.07, 0, 0], [0.12, 0, 0], 0.02, 0.03, g, M.metal, 8).cyl([0.12, 0, 0], [0.123, 0, 0], 0.027, 0.027, c(1, 0.95, 0.75), M.emit, 8); break;
    case 'cache': m.box(-0.45, -0.45, 0, 0.45, 0.45, 0.72, c(0.17, 0.19, 0.12), M.metal, 0.03); for (const s of [-0.3, 0.3]) m.box(s - 0.04, -0.47, 0, s + 0.04, 0.47, 0.75, c(0.09, 0.09, 0.08), M.fabric, 0.01); m.box(-0.2, 0.45, 0.25, 0.2, 0.46, 0.45, c(0.5, 0.47, 0.4), M.plain).cyl([0.3, 0.3, 0.72], [0.3, 0.3, 0.95], 0.03, 0.03, c(0.45, 0.06, 0.04), M.plain, 8); break;
    default: m.box(-0.14, -0.1, 0, 0.14, 0.1, 0.16, c(0.3, 0.26, 0.18), M.fabric, 0.05); // 꾸러미
  }
  return m;
}
export const HELD = ['knife', 'hammer', 'baton', 'bat', 'nailbat', 'crowbar', 'axe', 'spear', 'pistol', 'shotgun', 'flashlight', 'cache'];
