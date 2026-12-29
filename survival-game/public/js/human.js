// 사람 형상: 부위별 거리장(SDF)을 매끄럽게 합쳐 표면을 뽑고(surface nets) 뼈 가중치를 붙인다.
// 상자를 이어 붙인 블록형 인형이 아니라 이어진 몸으로 보이게 하는 것이 목적이다.
import { mul, trs, lerp, clamp } from './util.js';

// 뼈: 골반, 허리, 가슴, 머리, 왼팔(위·아래), 오른팔, 왼다리(위·아래), 오른다리, 발(왼·오)
export const JOINTS = [[0, 0, 0.95], [0, 0, 1.08], [0, 0, 1.25], [0, 0, 1.5], [0, 0.18, 1.41], [0, 0.33, 1.17], [0, -0.18, 1.41], [0, -0.33, 1.17], [0, 0.095, 0.92], [0, 0.1, 0.5], [0, -0.095, 0.92], [0, -0.1, 0.5], [0, 0.105, 0.09], [0, -0.105, 0.09]];
const PARENT = [-1, 0, 1, 2, 2, 4, 2, 6, 0, 8, 0, 10, 9, 11];
export const NB = JOINTS.length;
// 영역: 0 피부, 1 상의, 2 하의, 3 신발, 4 머리카락, 5 조끼/모자

function parts(v) {
  const k = v.bulk ?? 1, coat = v.coat ? 1.12 : 1, P = [];
  const add = (a, b, r1, r2, bone, reg, sx = 1, sy = 1) => P.push({ a, b, r1, r2, bone, reg, sx, sy });
  add([0.012, 0, 1.655], [0.02, 0, 1.66], 0.098, 0.098, 3, 0, 1, 1.14);
  add([0.045, 0, 1.6], [0.06, 0, 1.585], 0.06, 0.05, 3, 0);
  add([0.108, 0, 1.635], [0.122, 0, 1.612], 0.011, 0.016, 3, 0);
  add([0, 0.083, 1.63], [0, 0.083, 1.65], 0.017, 0.02, 3, 0); add([0, -0.083, 1.63], [0, -0.083, 1.65], 0.017, 0.02, 3, 0);
  add([-0.012, 0, 1.46], [0.005, 0, 1.57], 0.056, 0.05, 3, 0);
  if (v.hair !== 'bald') add([-0.022, 0, 1.69], [-0.012, 0, 1.695], 0.1, 0.1, 3, 4, 1, 1.08);
  if (v.hair === 'long') { add([-0.055, 0, 1.66], [-0.075, 0, 1.4], 0.085, 0.05, 3, 4, 1, 0.8); }
  if (v.hair === 'cap') { add([0.02, 0, 1.72], [0, 0, 1.725], 0.098, 0.1, 3, 5); add([0.1, 0, 1.7], [0.16, 0, 1.69], 0.03, 0.02, 3, 5, 1, 0.45); }
  if (v.hood) add([-0.08, 0, 1.5], [-0.06, 0, 1.46], 0.075, 0.09, 2, 1, 1, 0.7);
  const t = v.vest ? 5 : 1;
  add([0, 0, 1.36], [0, 0, 1.2], 0.137 * k * coat, 0.126 * k * coat, 2, t, 1.3, 0.92);
  add([-0.005, -0.135, 1.42], [-0.005, 0.135, 1.42], 0.062, 0.062, 2, 1);
  add([0.01, 0, 1.2], [0.01, 0, 1.0], 0.126 * k * coat, 0.133 * k * coat, 1, t, 1.25 / Math.max(1, k * k * 0.95), 0.96);
  if (v.coat) add([0, 0, 1.0], [0, 0, 0.74], 0.145, 0.165, 0, 1, 1.15, 0.95);
  add([0, 0, 0.97], [0, 0, 0.9], 0.132 * k, 0.128 * k, 0, 2, 1.18, 0.95);
  for (const s of [1, -1]) {
    const [ua, fa, th, sh, ft] = s > 0 ? [4, 5, 8, 9, 12] : [6, 7, 10, 11, 13];
    const sl = v.short ? 0 : 1;
    add([0, s * 0.18, 1.41], [0, s * 0.255, 1.29], 0.06 * coat, 0.056 * coat, ua, 1);
    add([0, s * 0.255, 1.29], [0, s * 0.33, 1.17], 0.05 + sl * 0.004, 0.043 + sl * 0.004, ua, sl);
    add([0, s * 0.33, 1.17], [0, s * 0.445, 0.95], 0.041 + sl * 0.006, 0.03 + sl * 0.008, fa, sl);
    add([0.006, s * 0.462, 0.912], [0.012, s * 0.49, 0.855], 0.035, 0.03, fa, 0, 0.9, 1.15);
    add([0.014, s * 0.492, 0.85], [0.022, s * 0.508, 0.79], 0.02, 0.014, fa, 0);
    add([0.03, s * 0.455, 0.9], [0.055, s * 0.47, 0.85], 0.014, 0.012, fa, 0);
    add([0, s * 0.09, 0.9], [0.005, s * 0.1, 0.5], 0.083, 0.062, th, 2);
    add([0.005, s * 0.1, 0.5], [-0.01, s * 0.105, 0.12], 0.061, 0.05, sh, 2);
    add([-0.035, s * 0.105, 0.05], [0.14, s * 0.122, 0.035], 0.05, 0.04, ft, 3);
  }
  return P;
}
function dist(p, x, y, z) {
  const { a, b, sx, sy } = p;
  const ax = (x - a[0]) * sx, ay = (y - a[1]) * sy, az = z - a[2];
  const bx = (b[0] - a[0]) * sx, by = (b[1] - a[1]) * sy, bz = b[2] - a[2];
  const h = clamp((ax * bx + ay * by + az * bz) / (bx * bx + by * by + bz * bz), 0, 1);
  return (Math.hypot(ax - bx * h, ay - by * h, az - bz * h) - lerp(p.r1, p.r2, h)) / Math.max(1, sx * 0.9);
}

/** 정점 배열(위치3 법선3 영역1 뼈4 가중치4 = 15 float)과 인덱스 */
export function buildHuman(v, S = 0.023) {
  const P = parts(v);
  const o = [-0.27, -0.62, -0.02], n = [Math.ceil(0.52 / S), Math.ceil(1.24 / S), Math.ceil(1.86 / S)];
  const NX = n[0] + 1, NY = n[1] + 1, NZ = n[2] + 1, g = new Float32Array(NX * NY * NZ), id = (i, j, k) => i + NX * (j + NY * k);
  g.fill(9);
  // 부위마다 자기 주변 격자만 채워 모바일에서도 금방 끝난다
  for (const p of P) {
    const m = Math.max(p.r1, p.r2) + 0.06, lo = [0, 1, 2].map((q) => Math.max(0, Math.floor((Math.min(p.a[q], p.b[q]) - m - o[q]) / S))), hi = [0, 1, 2].map((q) => Math.min(n[q], Math.ceil((Math.max(p.a[q], p.b[q]) + m - o[q]) / S)));
    const K = p.reg === 4 || p.reg === 3 ? 0.008 : 0.022;
    for (let k = lo[2]; k <= hi[2]; k++) for (let j = lo[1]; j <= hi[1]; j++) for (let i = lo[0]; i <= hi[0]; i++) {
      const q = id(i, j, k), d = g[q], e = dist(p, o[0] + i * S, o[1] + j * S, o[2] + k * S), h = Math.max(K - Math.abs(d - e), 0) / K;
      g[q] = Math.min(d, e) - h * h * K * 0.25;
    }
  }
  // 옷 주름
  for (let k = 0; k < NZ; k++) { const z = o[2] + k * S; if (z < 1.44 && z > 0.12) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) g[id(i, j, k)] += 0.0028 * Math.sin(z * 31 + (o[1] + j * S) * 34 + i * S * 22) * Math.sin(z * 17 - (o[1] + j * S) * 41 + i * S * 9); }
  const vi = new Int32Array(NX * NY * NZ).fill(-1), V = [], idx = [];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  let count = 0;
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) {
    const c = []; let m = 0;
    for (let q = 0; q < 8; q++) { c[q] = g[id(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]; if (c[q] < 0) m |= 1 << q; }
    if (!m || m === 255) continue;
    let x = 0, y = 0, z = 0, t = 0;
    for (const [a, b] of E) if ((c[a] < 0) !== (c[b] < 0)) {
      const f = c[a] / (c[a] - c[b]);
      x += lerp(a & 1, b & 1, f); y += lerp((a >> 1) & 1, (b >> 1) & 1, f); z += lerp(a >> 2, b >> 2, f); t++;
    }
    x = o[0] + (i + x / t) * S; y = o[1] + (j + y / t) * S; z = o[2] + (k + z / t) * S;
    vi[id(i, j, k)] = count++;
    const G = (a, b, c2) => g[id(clamp(a, 0, n[0]), clamp(b, 0, n[1]), clamp(c2, 0, n[2]))];
    let nx = 0, ny = 0, nz = 0;
    for (let q = 0; q < 8; q++) { const a = i + (q & 1), b = j + ((q >> 1) & 1), d = k + (q >> 2); nx += G(a + 1, b, d) - G(a - 1, b, d); ny += G(a, b + 1, d) - G(a, b - 1, d); nz += G(a, b, d + 1) - G(a, b, d - 1); }
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    let reg = 0, best = 9; const w = new Float32Array(NB);
    for (const p of P) { const d = dist(p, x, y, z); if (d < best) { best = d; reg = p.reg; } w[p.bone] = Math.max(w[p.bone], Math.exp(-Math.max(d, 0) / 0.016)); }
    // 관절 부근은 위아래 뼈를 부드럽게 섞는다
    for (let b = 1; b < NB; b++) { const q = PARENT[b], J = JOINTS[b], d = Math.hypot(x - J[0], y - J[1], z - J[2]); if (d < 0.09 && b < 12) { const s = (1 - d / 0.09) * 0.8; w[q] = Math.max(w[q], w[b] * s); w[b] = Math.max(w[b], w[q] * s * 0.6); } }
    const top = [...w.keys()].sort((a, b) => w[b] - w[a]).slice(0, 4), sum = top.reduce((s, b) => s + w[b], 0) || 1;
    V.push(x, y, z, nx, ny, nz, reg, ...top, ...top.map((b) => w[b] / sum));
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < n[2]; k++) for (let j = 1; j < n[1]; j++) for (let i = 1; i < n[0]; i++) {
    const s = g[id(i, j, k)] < 0;
    if (s !== g[id(i + 1, j, k)] < 0) quad(vi[id(i, j - 1, k - 1)], vi[id(i, j, k - 1)], vi[id(i, j, k)], vi[id(i, j - 1, k)], !s);
    if (s !== g[id(i, j + 1, k)] < 0) quad(vi[id(i - 1, j, k - 1)], vi[id(i, j, k - 1)], vi[id(i, j, k)], vi[id(i - 1, j, k)], s);
    if (s !== g[id(i, j, k + 1)] < 0) quad(vi[id(i - 1, j - 1, k)], vi[id(i, j - 1, k)], vi[id(i, j, k)], vi[id(i - 1, j, k)], !s);
  }
  return { verts: new Float32Array(V), idx: new Uint16Array(idx) };
}

const TJ = JOINTS.map((j) => trs(j[0], j[1], j[2])), TI = JOINTS.map((j) => trs(-j[0], -j[1], -j[2]));
const tmpA = new Float32Array(16), tmpB = new Float32Array(16), tmpR = new Float32Array(16);

/**
 * 자세 계산. c: {x,y,a, phase, speed, zombie, sway, lean, crouch, swing(0~1|-1), two, gun, flash, atk(0~1), fall(0~1), fallDir, hurt, act, seed}
 * 반환: 뼈 행렬 14개 (Float32Array[16] 배열)
 */
export function pose(c, out) {
  const r = Array.from({ length: NB }, () => [0, 0, 0]);
  const s = Math.sin(c.phase), co = Math.cos(c.phase), k = Math.min(1, c.speed / 2.2), run = clamp((c.speed - 2.6) / 1.4, 0, 1);
  const t = c.time, sd = c.seed ?? 0;
  let dz = 0;
  const arm = (side, pitch, out2, elbow, twist = 0) => { const i = side > 0 ? 4 : 6; r[i] = [-side * (0.52 - out2), -pitch, side * twist]; r[i + 1] = [0, -elbow, 0]; };
  const leg = (side, p, kn) => { const i = side > 0 ? 8 : 10; r[i][1] = -p; r[i + 1][1] = kn; r[side > 0 ? 12 : 13][1] = p * 0.4 - kn * 0.35; };
  if (c.zombie) {
    const limp = 0.35 + 0.3 * Math.sin(sd * 9);
    leg(1, s * 0.5 * k + 0.06, Math.max(0, co) * 0.7 * k + 0.12); leg(-1, -s * 0.5 * k * (1 - limp), Math.max(0, -co) * 0.35 * k + 0.2);
    const idle = Math.sin(t * 1.3 + sd * 20);
    r[1] = [0.1 * Math.sin(sd * 7) + s * 0.07 * k, 0.16 + 0.1 * k, idle * 0.05]; r[2] = [0.06 * Math.sin(sd * 13), 0.2 + 0.03 * idle, s * 0.12 * k];
    r[3] = [0.28 * Math.sin(sd * 31) + 0.05 * idle, -0.12 + 0.12 * Math.sin(sd * 17), 0.2 * Math.sin(sd * 23)];
    const up = c.alert ? 0.95 + 0.25 * Math.sin(sd * 11) : 0.12;
    const at = c.atk > 0 ? Math.sin(Math.min(1, c.atk) * Math.PI) : 0;
    arm(1, up + s * 0.12 + at * 0.5, 0.08, 0.35 + 0.25 * Math.sin(sd * 5) - at * 0.3); arm(-1, up * (0.5 + 0.5 * Math.abs(Math.sin(sd * 3))) - s * 0.12 + at * 0.7, 0.05, 0.55 - at * 0.4);
    r[2][1] += at * 0.45; r[3][1] -= at * 0.25;
    if (c.hurt > 0) { r[1][1] -= 0.55 * c.hurt; r[2][1] -= 0.3 * c.hurt; r[3][1] -= 0.4 * c.hurt; r[2][2] += 0.5 * c.hurt * Math.sin(sd * 40 + c.hurt); }
    dz = -0.03 + Math.abs(s) * 0.02 * k;
  } else {
    const amp = lerp(0.48, 0.85, run) * k;
    leg(1, s * amp + run * 0.1, Math.max(0, co) * lerp(0.7, 1.5, run) * k + 0.05); leg(-1, -s * amp + run * 0.1, Math.max(0, -co) * lerp(0.7, 1.5, run) * k + 0.05);
    const br = Math.sin(t * 2) * 0.015;
    r[1] = [0, 0.04 + run * 0.16 + br, s * 0.06 * k]; r[2] = [0, 0.03 + run * 0.08, -s * 0.14 * k]; r[3] = [0, -0.03 - run * 0.14, s * 0.08 * k];
    arm(1, -s * amp * 0.8 + run * 0.15, 0.06, 0.25 + run * 1.0); arm(-1, s * amp * 0.8 + run * 0.15, 0.06, 0.3 + run * 1.0);
    if (c.flash) arm(1, 0.62, 0.05, 0.85, -0.12);
    if (c.weapon === 'melee' && !run) arm(-1, 0.3 + s * 0.1 * k, 0.08, 0.95);
    if (c.weapon === 'melee' && c.two) { arm(-1, 0.45, 0.02, 0.9, 0.1); if (!c.flash) arm(1, 0.6, -0.1, 0.95, -0.75); r[2][2] += -0.25; }
    if (c.weapon === 'gun') {
      if (c.aim) { arm(-1, 1.5, -0.1, 0.05, 0.28); if (!c.flash || c.two) arm(1, 1.4, -0.25, 0.25, -0.62); r[3][1] += 0.05; if (c.two) { arm(-1, 1.05, 0.05, 0.75, 0.3); r[2][2] -= 0.3; r[3][2] += 0.3; } if (c.recoil) { r[6][1] -= c.recoil * 0.4; r[2][1] -= c.recoil * 0.12; } } else { arm(-1, 0.55, 0.02, 0.6, 0.3); if (c.two) arm(1, 0.7, -0.15, 0.7, -0.6); }
    }
    if (c.reload) arm(1, 1.0, -0.1, 0.9 + Math.sin(t * 9) * 0.2, -0.5);
    if (c.swing >= 0) {
      // 뒤로 당겼다가(0~0.3) 크게 휘두르고(0.3~0.55) 되돌아온다
      const q = c.swing, w = q < 0.3 ? -(q / 0.3) : q < 0.52 ? lerp(-1, 1, (q - 0.3) / 0.22) : lerp(1, 0, (q - 0.52) / 0.48);
      if (c.stab) { arm(-1, 0.8 + w * 0.75, 0.05, 1.1 - Math.max(0, w) * 1.1, 0.1); if (c.two) arm(1, 0.8 + w * 0.5, -0.1, 0.9 - Math.max(0, w) * 0.6, -0.5); r[2][2] += w * 0.35; r[1][1] += Math.max(0, w) * 0.25; } else {
        arm(-1, 1.25 + (w < 0 ? -w * 0.5 : -w * 0.3), 0.1 + (w < 0 ? -w * 0.3 : 0), 0.7 - w * 0.55, -0.2 + w * 0.9); if (c.two) arm(1, 1.2 + (w < 0 ? -w * 0.4 : -w * 0.3), -0.1, 0.8 - w * 0.4, -0.8 + w * 0.6);
        r[1][2] += w * 0.45; r[2][2] += w * 0.65; r[3][2] -= w * 0.7; r[1][1] += Math.max(0, w) * 0.2;
      }
    }
    if (c.shove > 0) { const q = Math.sin(c.shove * Math.PI); arm(1, 1.45, -0.1, 1.2 - q * 1.2, -0.15); arm(-1, 1.45, -0.1, 1.2 - q * 1.2, -0.15); r[1][1] += q * 0.3; }
    if (c.crouch) { const q = c.crouch; dz = -0.27 * q; for (const side of [1, -1]) { const i = side > 0 ? 8 : 10; r[i][1] -= 0.95 * q; r[i + 1][1] += 1.45 * q; r[side > 0 ? 12 : 13][1] -= 0.5 * q; } r[1][1] += 0.4 * q; r[2][1] += 0.12 * q; r[3][1] -= 0.4 * q; }
    if (c.act) { r[1][1] += 0.45; r[2][1] += 0.2; arm(1, 0.9 + Math.sin(t * 7) * 0.2, 0, 0.7, -0.2); arm(-1, 0.9 + Math.cos(t * 6) * 0.2, 0, 0.7, -0.2); }
    if (c.hurt > 0) { r[1][1] -= 0.25 * c.hurt; r[3][1] -= 0.2 * c.hurt; }
    dz += Math.abs(s) * 0.025 * k - run * 0.02;
  }
  const f = c.fall ?? 0, e = f * f * (3 - 2 * f);
  if (e > 0) { const fd = c.fallDir ?? -1; arm(1, 0.3 * (1 - e) + 0.4 * Math.sin(sd * 9), 0.6 * e, 0.3); arm(-1, 0.7 * Math.sin(sd * 5), 0.8 * e, 0.6); r[8][1] = -0.25 * e; r[9][1] = 0.5 * e; r[10][0] = -0.2 * e; r[1][1] *= 1 - e; r[2][1] *= 1 - e; r[3] = [0.4 * e * Math.sin(sd * 3), 0.1, 0.5 * e * Math.sin(sd * 19)]; trs(c.x, c.y, dz * (1 - e) + (c.z ?? 0) + 0.13 * e, 0, 0, c.a, tmpA); trs(0, 0, 0, 0, fd * e * 1.5, 0, tmpB); mul(tmpA, tmpB, tmpR); } else trs(c.x, c.y, dz + (c.z ?? 0), 0, 0, c.a, tmpR);
  const root = tmpR.slice(); if (c.scale) for (let i = 0; i < 12; i++) root[i] *= c.scale;
  for (let i = 0; i < NB; i++) {
    const [rx, ry, rz] = r[i];
    mul(TJ[i], trs(0, 0, 0, rx, ry, rz, tmpA), tmpB); mul(tmpB, TI[i], tmpA);
    mul(PARENT[i] < 0 ? root : out[PARENT[i]], tmpA, out[i]);
  }
  return out;
}
/** 오른손에 쥔 물건의 기준 행렬. gun이면 총구가 팔 방향, 아니면 팔에 수직 */
const HAND_R = trs(0.02, -0.478, 0.88), HAND_L = trs(0.02, 0.478, 0.88);
const GUN = mul(trs(0, 0, 0, -0.46, 0, 0), trs(0, 0, 0, 0, Math.PI / 2, 0)), HOLD = trs(0, 0, 0, -0.46, -0.25, 0), HOLDL = mul(trs(0, 0, 0, 0.46, 0, 0), trs(0, 0, 0, 0, Math.PI / 2 - 0.75, 0));
export const handMatrix = (bones, gun, left) => (left ? mul(mul(bones[5], HAND_L), HOLDL) : mul(mul(bones[7], HAND_R), gun ? GUN : HOLD));
