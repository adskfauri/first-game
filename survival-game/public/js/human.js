// 사람 형상: 부위별 거리장(SDF)을 매끄럽게 합쳐 표면을 뽑고(surface nets) 뼈 가중치를 붙인다.
// 상자를 이어 붙인 블록형 인형이 아니라 이어진 몸으로 보이게 하는 것이 목적이다.
import { mul, trs, lerp, clamp, xf, invert } from './util.js';

// 뼈: 골반, 허리, 가슴, 머리, 왼팔(위·아래), 오른팔, 왼다리(위·아래), 오른다리, 발(왼·오)
export const JOINTS = [[0, 0, 0.95], [0, 0, 1.08], [0, 0, 1.25], [0, 0, 1.5], [0, 0.18, 1.41], [0, 0.33, 1.17], [0, -0.18, 1.41], [0, -0.33, 1.17], [0, 0.095, 0.92], [0, 0.1, 0.5], [0, -0.095, 0.92], [0, -0.1, 0.5], [0, 0.105, 0.09], [0, -0.105, 0.09]];
const PARENT = [-1, 0, 1, 2, 2, 4, 2, 6, 0, 8, 0, 10, 9, 11];
export const NB = JOINTS.length;
// 영역: 0 피부, 1 겉옷, 2 하의, 3 신발, 4 머리카락, 5 배낭·조끼·모자, 6 안에 받친 옷(후드·깃)

// 옷은 몸보다 헐렁한 겹으로 두고 K(이음 부드러움)를 작게 잡아, 밑단·소매·바짓단이 층지게 보이게 한다.
// 옷깃 선, 지퍼, 어깨끈, 머리 가장자리처럼 또렷해야 하는 경계는 셰이더가 픽셀마다 그린다.
function parts(v) {
  const k = v.bulk ?? 1, P = [], f = v.fem ? 1 : 0, jk = v.jacket ? 1 : 0, w = (v.coat || jk ? 1.07 : 1) * k;
  const add = (a, b, r1, r2, bone, reg, sx = 1, sy = 1, K = 0.02) => P.push({ a, b, r1, r2, bone, reg, sx, sy, K });
  // 머리: 앞뒤로 긴 두개골, 이마, 광대, 좁은 턱, 코, 귀
  add([-0.018, 0, 1.682], [0.012, 0, 1.69], 0.083, 0.08, 3, 0, 1, 1.13); add([0.036, 0, 1.655], [0.044, 0, 1.612], 0.058, 0.05, 3, 0, 1, 0.94); add([0.05, 0, 1.592], [0.066, 0, 1.578], 0.038, 0.027, 3, 0, 1, 0.82); add([-0.01, 0, 1.6], [0.05, 0, 1.585], 0.05, 0.032, 3, 0, 1, 0.86);
  add([0.093, 0, 1.663], [0.113, 0, 1.633], 0.008, 0.0135, 3, 0, 1, 1, 0.012); for (const s of [1, -1]) add([-0.008, s * 0.075, 1.632], [-0.014, s * 0.08, 1.658], 0.013, 0.017, 3, 0, 1, 1, 0.01);
  // 목은 앞으로 기울고, 승모근이 어깨로 흘러내린다
  add([-0.035, 0, 1.46], [-0.004, 0, 1.6], 0.055 - f * 0.008, 0.049 - f * 0.007, 3, 0); for (const s of [1, -1]) add([-0.03, s * 0.03, 1.515], [-0.018, s * 0.15, 1.44], 0.034, 0.045, 2, v.short || v.coat ? 1 : 6, 1, 1, 0.03);
  if (v.hair !== 'bald' && v.hair !== 'cap') { // 덩어리 여러 개를 어긋나게 겹쳐 헝클어진 머리로
    add([-0.04, 0, 1.7], [-0.012, 0, 1.722], 0.086, 0.082, 3, 4, 1, 1.08, 0.01); add([0.02, 0.034, 1.752], [0.068, 0.012, 1.742], 0.034, 0.02, 3, 4, 1, 0.8, 0.012); add([0.012, -0.03, 1.758], [0.052, -0.05, 1.735], 0.033, 0.02, 3, 4, 1, 0.8, 0.012); add([-0.05, 0.02, 1.768], [-0.085, 0.034, 1.745], 0.034, 0.022, 3, 4, 1, 1, 0.01); add([-0.07, -0.03, 1.74], [-0.108, -0.026, 1.7], 0.036, 0.022, 3, 4, 1, 1, 0.01); add([-0.075, 0, 1.66], [-0.062, 0, 1.585], 0.052, 0.034, 3, 4, 1, 0.8, 0.016); for (const s of [1, -1]) add([0.0, s * 0.068, 1.71], [0.012, s * 0.074, 1.652], 0.026, 0.012, 3, 4, 1, 1, 0.012);
  }
  if (v.hair === 'long') { add([-0.06, 0.01, 1.66], [-0.1, 0.022, 1.42], 0.07, 0.036, 3, 4, 1, 0.72, 0.016); add([-0.07, -0.03, 1.6], [-0.105, -0.06, 1.38], 0.045, 0.02, 3, 4, 1, 0.9, 0.012); add([0.012, 0.07, 1.7], [0.03, 0.092, 1.47], 0.026, 0.012, 3, 4, 1, 1, 0.014); add([-0.01, -0.074, 1.7], [-0.02, -0.1, 1.45], 0.03, 0.013, 3, 4, 1, 1, 0.014); }
  if (v.hair === 'cap') { add([-0.012, 0, 1.722], [-0.018, 0, 1.732], 0.092, 0.09, 3, 5, 1, 1.09, 0.004); add([0.075, 0, 1.722], [0.142, 0, 1.706], 0.03, 0.012, 3, 5, 1, 0.42, 0.006); add([-0.075, 0, 1.655], [-0.06, 0, 1.6], 0.04, 0.03, 3, 4, 1, 0.75, 0.012); }
  // 후드는 목 뒤에 접혀 얹힌 두툼한 고리, 깃은 목 양옆으로 선다
  if (v.hood) { add([-0.105, -0.05, 1.5], [-0.105, 0.05, 1.5], 0.052, 0.052, 2, 6, 1, 0.9, 0.012); add([-0.125, 0, 1.47], [-0.135, 0, 1.4], 0.058, 0.03, 2, 6, 1, 0.7, 0.012); for (const s of [1, -1]) add([-0.085, s * 0.07, 1.51], [0.062, s * 0.05, 1.455], 0.036, 0.02, 2, 6, 1, 1, 0.012); }
  if (v.collar || v.coat) for (const s of [1, -1]) { add([-0.07, s * 0.052, 1.5], [0.05, s * 0.07, 1.468], 0.03, 0.018, 2, 1, 1, 1, 0.006); add([0.066, s * 0.06, 1.455], [0.116, s * 0.055, 1.33], 0.022, 0.012, 2, 1, 1, 0.7, 0.005); }
  // 몸통: 넓은 어깨와 흉곽 → 허리 → 골반. 겉옷 밑단은 골반 위에서 벌어진다
  const t = v.vest ? 5 : 1, ch = f ? 0.92 : 1, hip = f ? 1.06 : 1;
  add([-0.006, 0, 1.37], [0.004, 0, 1.24], 0.134 * w * ch, 0.124 * w * ch, 2, t, 1.17, 0.8); for (const s of [1, -1]) { add([-0.012, s * 0.1, 1.415], [-0.006, s * 0.176 * ch, 1.4], 0.062 * w, 0.063 * w, 2, 1, 1, 1, 0.03); add([0.05, s * 0.065, 1.33], [0.052, s * 0.06, 1.28], 0.066 * w, 0.05 * w, 2, t, 1, 0.8, 0.03); }
  add([0.004, 0, 1.24], [0.004, 0, 1.08], 0.122 * w * ch, 0.113 * w, 1, t, 1.16 / Math.max(1, k * k * 0.98), 0.86);
  if (jk) { add([0.0, 0, 1.08], [-0.004, 0, 0.9], 0.122 * w, 0.143 * w, 0, 1, 1.12, 0.86); add([-0.004, 0, 0.9], [-0.004, 0, 0.862], 0.146 * w, 0.147 * w, 0, 1, 1.12, 0.86, 0.008); } else add([0.004, 0, 1.08], [0.002, 0, 0.945], 0.116 * w, 0.134 * w * hip, 0, 1, 1.12, 0.86);
  if (v.vest) { for (const s of [1, -1]) { add([0.112, s * 0.07, 1.17], [0.112, s * 0.07, 1.12], 0.03, 0.03, 1, 5, 1, 0.8, 0.006); add([0.0, s * 0.075, 1.45], [0.07, s * 0.075, 1.38], 0.026, 0.024, 2, 5, 1, 1, 0.006); } add([0, 0, 0.965], [0, 0, 0.95], 0.132, 0.132, 0, 5, 1.1, 0.84, 0.004); add([0.0, -0.165, 0.93], [0.0, -0.172, 0.86], 0.034, 0.03, 0, 5, 1, 1.2, 0.006); }
  if (v.coat) { add([0, 0, 1.02], [-0.012, 0, 0.66], 0.138, 0.176, 0, 1, 1.08, 0.86); add([-0.07, 0.05, 0.7], [-0.09, 0.07, 0.56], 0.09, 0.075, 0, 1, 1, 0.8, 0.02); }
  if (v.pack) { // 배낭: 몸통에서 떨어져 보이도록 두껍고, 윗덮개·앞주머니·말아 맨 담요
    add([-0.2, 0, 1.38], [-0.215, 0, 1.12], 0.1, 0.118, 2, 5, 1.12, 0.74, 0.004); add([-0.2, -0.06, 1.465], [-0.2, 0.06, 1.465], 0.056, 0.056, 2, 5, 1, 1, 0.006); add([-0.32, -0.035, 1.2], [-0.322, 0.035, 1.12], 0.045, 0.052, 2, 5, 1, 0.8, 0.004); add([-0.215, -0.19, 1.0], [-0.215, 0.19, 1.0], 0.062, 0.062, 2, 6, 1, 1, 0.003);
    for (const s of [1, -1]) { add([-0.09, s * 0.1, 1.485], [0.07, s * 0.105, 1.44], 0.018, 0.018, 2, 1, 1, 0.6, 0.008); add([0.07, s * 0.105, 1.44], [0.112, s * 0.118, 1.2], 0.018, 0.014, 2, 1, 1, 0.6, 0.008); }
  }
  add([0, 0, 0.985], [-0.012, 0, 0.9], 0.118 * k, 0.132 * k * hip, 0, 2, 1.1, 0.82, 0.006); for (const s of [1, -1]) add([-0.05, s * 0.06, 0.93], [-0.05, s * 0.062, 0.88], 0.082 * k, 0.078 * k, 0, 2, 1, 1, 0.02);
  const th0 = Math.min(k, 1.14);
  for (const s of [1, -1]) {
    const [ua, fa, th, sh, ft] = s > 0 ? [4, 5, 8, 9, 12] : [6, 7, 10, 11, 13], sl = (f ? 0.9 : 1) * (jk || v.coat ? 1.08 : 1) * (0.7 + 0.3 * k);
    if (v.short) { add([-0.006, s * 0.182, 1.4], [0, s * 0.275, 1.25], 0.066 * sl, 0.07 * sl, ua, 1); add([0, s * 0.24, 1.31], [0.004, s * 0.33, 1.17], 0.048 * sl, 0.039 * sl, ua, 0, 1, 1, 0.004); add([0, s * 0.335, 1.165], [0.006, s * 0.37, 1.1], 0.041 * sl, 0.041 * sl, fa, 0); add([0.006, s * 0.37, 1.1], [0, s * 0.445, 0.95], 0.041 * sl, 0.025, fa, 0); } else {
      add([-0.006, s * 0.182, 1.4], [-0.004, s * 0.262, 1.28], 0.067 * sl, 0.058 * sl, ua, 1); add([-0.004, s * 0.262, 1.28], [0, s * 0.33, 1.17], 0.058 * sl, 0.051 * sl, ua, 1); add([-0.006, s * 0.33, 1.17], [0.002, s * 0.38, 1.08], 0.053 * sl, 0.05 * sl, fa, 1); add([0.002, s * 0.38, 1.08], [0, s * 0.436, 0.968], 0.05 * sl, 0.038 * sl, fa, 1); add([0, s * 0.425, 0.99], [0, s * 0.436, 0.966], 0.043 * sl, 0.043 * sl, fa, jk ? 6 : 1, 1, 1, 0.005); }
    // 손: 손바닥, 구부린 손가락 묶음, 엄지
    add([0.004, s * 0.446, 0.95], [0.01, s * 0.482, 0.878], 0.027, 0.03, fa, 0, 0.85, 1.25, 0.008); add([0.014, s * 0.488, 0.868], [0.04, s * 0.5, 0.812], 0.025, 0.016, fa, 0, 0.8, 1.3, 0.012); add([0.028, s * 0.456, 0.905], [0.058, s * 0.466, 0.853], 0.014, 0.01, fa, 0, 1, 1, 0.01);
    // 바지: 굵은 허벅지, 무릎에서 잘록, 종아리에서 다시 부풀고 밑단이 신발 위에 접힌다
    add([-0.004, s * 0.086, 0.89], [0.006, s * 0.096, 0.68], 0.092 * th0 * hip, 0.077 * th0, th, 2, 1, 1.04, 0.014); add([0.006, s * 0.096, 0.68], [0.012, s * 0.099, 0.5], 0.077 * th0, 0.06, th, 2); add([0.01, s * 0.099, 0.5], [-0.018, s * 0.103, 0.36], 0.06, 0.063, sh, 2); add([-0.018, s * 0.103, 0.36], [-0.012, s * 0.105, 0.17], 0.063, 0.05, sh, 2);
    if (v.boots) { add([-0.012, s * 0.105, 0.2], [-0.012, s * 0.106, 0.1], 0.054, 0.05, sh, 3, 1, 1, 0.005); add([-0.012, s * 0.105, 0.235], [-0.012, s * 0.105, 0.22], 0.066, 0.064, sh, 2, 1, 1, 0.006); } else add([-0.012, s * 0.105, 0.16], [-0.004, s * 0.106, 0.1], 0.054, 0.064, sh, 2, 1, 1, 0.01);
    // 신발: 뒤꿈치·발등·앞코, 밑창이 옆으로 살짝 나온다
    add([-0.045, s * 0.106, 0.058], [0.045, s * 0.112, 0.062], 0.046, 0.046, ft, 3, 1, 1.02, 0.012); add([0.045, s * 0.112, 0.05], [0.15, s * 0.124, 0.04], 0.047, 0.037, ft, 3, 1, 0.9, 0.014); add([-0.05, s * 0.106, 0.02], [0.155, s * 0.124, 0.02], 0.05, 0.046, ft, 3, 1, 0.92, 0.004);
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
export function buildHuman(v, S = v.pack ? 0.0165 : 0.02) {
  const P = parts(v);
  const o = [v.pack ? -0.41 : -0.27, -0.62, -0.04], n = [Math.ceil((v.pack ? 0.64 : 0.5) / S), Math.ceil(1.24 / S), Math.ceil(1.9 / S)];
  const NX = n[0] + 1, NY = n[1] + 1, NZ = n[2] + 1, g = new Float32Array(NX * NY * NZ), id = (i, j, k) => i + NX * (j + NY * k);
  g.fill(9);
  // 부위마다 자기 주변 격자만 채워 모바일에서도 금방 끝난다
  for (const p of P) {
    const m = Math.max(p.r1, p.r2) + 0.06, lo = [0, 1, 2].map((q) => Math.max(0, Math.floor((Math.min(p.a[q], p.b[q]) - m - o[q]) / S))), hi = [0, 1, 2].map((q) => Math.min(n[q], Math.ceil((Math.max(p.a[q], p.b[q]) + m - o[q]) / S)));
    const K = p.K;
    for (let k = lo[2]; k <= hi[2]; k++) for (let j = lo[1]; j <= hi[1]; j++) for (let i = lo[0]; i <= hi[0]; i++) {
      const q = id(i, j, k), d = g[q], e = dist(p, o[0] + i * S, o[1] + j * S, o[2] + k * S), h = Math.max(K - Math.abs(d - e), 0) / K;
      g[q] = Math.min(d, e) - h * h * K * 0.25;
    }
  }
  // 옷 주름
  for (let k = 0; k < NZ; k++) { const z = o[2] + k * S; if (z < 1.44 && z > 0.12) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const y = o[1] + j * S, x = i * S, el = Math.exp(-((z - 0.5) ** 2) / 0.006) + Math.exp(-((z - 0.15) ** 2) / 0.003) + Math.exp(-((z - 1.02) ** 2) / 0.005) + (Math.abs(y) > 0.25 ? 0.45 : 0); g[id(i, j, k)] += (0.0018 + 0.0032 * el) * Math.sin(z * 58 + Math.sin(y * 23 + x * 17) * 1.9 + y * 14) * Math.sin(z * 19 - y * 37 + x * 11); } }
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

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], nrm = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
/** 방향 d와 굽는 쪽 p로 만든 직교 축 */
const basis = (d, p) => { const x = nrm(d), z = nrm(cross(x, p)); return [x, cross(z, x), z]; };
/** 뼈를 관절 o(원래 자리 j)에 두고 원래 축 A를 새 축 B로 돌리는 행렬 */
function aim(j, o, A, B, out) { for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) out[c * 4 + r] = B[0][r] * A[0][c] + B[1][r] * A[1][c] + B[2][r] * A[2][c]; out[3] = out[7] = out[11] = 0; out[15] = 1; for (let r = 0; r < 3; r++) out[12 + r] = o[r] - (out[r] * j[0] + out[4 + r] * j[1] + out[8 + r] * j[2]); return out; }
/** 손(side)을 몸통 뼈 좌표 h에 놓는다. pole은 팔꿈치가 빠지는 쪽 */
function reach(chest, side, h, pole, up, lo) {
  const i = side > 0 ? 4 : 6, S = JOINTS[i], E = JOINTS[i + 1], W = [0.012, side * 0.474, 0.892], l1 = Math.hypot(...sub(E, S)), l2 = Math.hypot(...sub(W, E)), v = sub(h, S), L = Math.min(Math.hypot(...v), (l1 + l2) * 0.995), d = nrm(v), a = (l1 * l1 - l2 * l2 + L * L) / (2 * L), b = Math.sqrt(Math.max(0, l1 * l1 - a * a)), q = nrm(sub(pole, d.map((x) => x * dot(pole, d)))), e = [0, 1, 2].map((c) => S[c] + d[c] * a + q[c] * b), t = [0, 1, 2].map((c) => S[c] + d[c] * L), P0 = [-1, 0, 0];
  mul(chest, aim(S, S, basis(sub(E, S), P0), basis(sub(e, S), q), new Float32Array(16)), up); mul(chest, aim(E, e, basis(sub(W, E), P0), basis(sub(t, e), q), new Float32Array(16)), lo);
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
  const leg = (side, p, kn, out3 = 0) => { const i = side > 0 ? 8 : 10; r[i] = [side * out3, -p, side * 0.1]; r[i + 1][1] = kn; r[side > 0 ? 12 : 13][1] = p * 0.55 - kn * 0.45; };
  let sway = 0, grip = null;
  if (c.zombie) {
    // 걸음새 셋: 한쪽 다리를 끄는 발, 앞으로 쏠리는 발, 비틀대는 발. 개체마다 고정이라 무리가 똑같이 걷지 않는다
    const ty = Math.floor((sd * 91.7) % 3), h1 = Math.sin(sd * 31), h2 = Math.sin(sd * 57 + 1), idle = Math.sin(t * 1.1 + sd * 20), id2 = Math.sin(t * 0.63 + sd * 41), side = h1 > 0 ? 1 : -1, drag = ty === 0 ? 0.3 : ty === 2 ? 0.75 : 0.9, still = 1 - k;
    // 무릎이 덜 펴지고 두 발이 어긋난 채 선다
    const st = (sg, q, qc) => { const lame = sg === side ? drag : 1; leg(sg, q * 0.46 * k * lame + 0.2 + sg * side * 0.16 * still - (ty === 0 && sg === side ? 0.14 * k : 0), Math.max(0, qc) * 0.85 * k * lame + 0.34 + (sg === side ? 0.1 : 0) * still, 0.04 + (ty === 2 ? 0.05 : 0)); r[sg > 0 ? 8 : 10][2] = sg * (0.16 + (sg === side ? 0.25 : 0)); }; st(1, s, co); st(-1, -s, -co);
    r[0] = [0.07 * co * k * (ty === 2 ? 1.8 : 1) + side * 0.09, 0.1, 0.12 * s * k]; sway = (ty === 2 ? 0.06 : 0.03) * co * k + 0.012 * id2 * still;
    // 척추를 20~30도 숙이고 한쪽 어깨를 떨어뜨린다. 목은 꺾여 앞으로 빠진다
    r[1] = [-side * 0.14 - r[0][0] * 0.6 + 0.03 * id2, 0.2 + 0.06 * h2 + (ty === 1 ? 0.14 : 0.05) * k + 0.02 * idle, -0.1 * s * k]; r[2] = [-side * 0.12, 0.24 + 0.05 * h1 + 0.025 * idle, -0.16 * s * k + side * 0.2];
    r[3] = [side * (0.3 + 0.12 * h2) + 0.06 * id2 + 0.07 * s * k, -0.1 + 0.12 * h1 + 0.04 * idle - (c.alert ? 0.2 : -0.1), 0.2 * h1 + 0.08 * id2];
    const up = c.alert ? 1.6 + 0.25 * Math.sin(sd * 11) : 0.55 + 0.15 * h2;
    const at = c.atk > 0 ? Math.sin(Math.min(1, c.atk) * Math.PI) : 0;
    // 한 팔은 앞으로 뻗고 다른 팔은 늘어져 끌린다
    const lead = c.alert ? 1 : 0.5, w1 = 0.09 * Math.sin(t * 2.3 + sd * 9) * lead, w2 = 0.09 * Math.sin(t * 1.9 + sd * 23) * lead, both = c.alert && ty === 1 ? 0.88 : c.alert ? 0.5 : 0.35; arm(side, up - side * s * 0.16 * k + w1 + at * 0.55, 0.1, 0.5 + 0.3 * Math.abs(h2) + w2 - at * 0.4, -0.15); arm(-side, up * both + side * s * 0.24 * k + w2 + at * 1.0, 0.02, 0.28 + 0.25 * Math.abs(h1) - w1 - at * 0.2, 0.1);
    r[2][1] += at * 0.45; r[3][1] -= at * 0.25;
    if (c.hurt > 0) { r[1][1] -= 0.55 * c.hurt; r[2][1] -= 0.3 * c.hurt; r[3][1] -= 0.4 * c.hurt; r[2][2] += 0.5 * c.hurt * Math.sin(sd * 40 + c.hurt); }
    dz = -0.065 - Math.abs(s) * 0.03 * k;
  } else {
    // 디딘 발은 펴고 넘기는 발은 접으며, 골반과 어깨가 반대로 돈다. 서 있을 때는 한쪽 다리에 체중을 싣는다
    const amp = lerp(0.46, 0.8, run) * k, still = 1 - k, wt = Math.sin(t * 0.4 + 0.6), br = Math.sin(t * 1.7) * 0.014, kn = (q, qc) => Math.max(0, qc) * lerp(0.95, 1.65, run) * k + Math.max(0, q) * 0.16 * k + 0.06 + run * 0.12;
    leg(1, s * amp + run * 0.18 + still * (0.05 - 0.05 * wt), kn(s, co) + still * Math.max(0, -wt) * 0.16, 0.035 * still); leg(-1, -s * amp + run * 0.18 + still * (0.05 + 0.05 * wt), kn(-s, -co) + still * Math.max(0, wt) * 0.16, 0.035 * still);
    r[0] = [0.045 * co * k + 0.03 * wt * still, 0.03 * k, 0.11 * s * k]; sway = 0.018 * co * k + 0.014 * wt * still;
    r[1] = [-0.035 * co * k - 0.035 * wt * still, 0.05 + run * 0.17 + br, -0.09 * s * k]; r[2] = [-0.01 * wt * still, 0.05 + run * 0.08 + br * 0.6, -0.15 * s * k]; r[3] = [0, -0.05 - run * 0.16 - br, 0.13 * s * k + 0.22 * still * Math.sin(t * 0.31) * Math.sin(t * 0.83)];
    { const q = still; r[0][0] += 0.075 * q; r[0][2] += 0.12 * q; r[1][0] -= 0.06 * q; r[2][0] -= 0.065 * q; r[1][1] += 0.05; r[2][1] += 0.05; r[3][1] -= 0.06; r[2][2] -= 0.1 * q; r[3][2] -= 0.05 * q; r[8][1] -= 0.17 * q; r[9][1] += 0.2 * q; r[8][0] -= 0.02 * q; r[8][2] += 0.26 * q; r[10][0] -= 0.03 * q; r[10][1] += 0.05 * q; r[10][2] -= 0.16 * q; r[12][1] -= 0.03 * q; sway -= 0.02 * q; dz -= 0.012 * q; }
    arm(1, -s * amp * 0.75 + run * 0.12, 0.1, 0.42 + run * 0.95 + Math.max(0, -s) * 0.25 * k, -0.08); arm(-1, s * amp * 0.75 + run * 0.12, 0.1, 0.46 + run * 0.95 + Math.max(0, s) * 0.25 * k, -0.08);
    if (c.flash) arm(1, 0.62, 0.05, 0.85, -0.12);
    if (c.weapon === 'melee') { arm(-1, 0.34 + s * 0.14 * k + run * 0.2, 0.14, 0.98 + run * 0.2, 0.12); if (c.two && !c.flash) { arm(-1, 0.5 + s * 0.08 * k, 0.0, 1.05, 0.35); r[2][2] += 0.16; r[3][2] -= 0.12; } }
    if (c.weapon === 'gun') {
      if (c.aim) { arm(-1, 1.5, -0.1, 0.05, 0.28); if (!c.flash || c.two) arm(1, 1.4, -0.25, 0.25, -0.62); r[3][1] += 0.05; if (c.two) { arm(-1, 1.05, 0.05, 0.75, 0.3); r[2][2] -= 0.3; r[3][2] += 0.3; } if (c.recoil) { r[6][1] -= c.recoil * 0.4; r[2][1] -= c.recoil * 0.12; } } else { arm(-1, 0.55, 0.02, 0.6, 0.3); if (c.two) arm(1, 0.7, -0.15, 0.7, -0.6); }
    }
    if (c.two && !c.flash && !c.reload && !(c.shove > 0) && !c.act && !(c.fall > 0)) grip = c.weapon === 'gun' ? 0.33 : -0.09;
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
    dz += -0.028 * Math.abs(s) * k * (1 - run) + run * (0.035 * Math.abs(co) - 0.045) * k - 0.006;
  }
  const f = c.fall ?? 0, e = f * f * (3 - 2 * f);
  if (e > 0) { const fd = c.fallDir ?? -1; arm(1, 0.3 * (1 - e) + 0.4 * Math.sin(sd * 9), 0.6 * e, 0.3); arm(-1, 0.7 * Math.sin(sd * 5), 0.8 * e, 0.6); r[8][1] = -0.25 * e; r[9][1] = 0.5 * e; r[10][0] = -0.2 * e; r[1][1] *= 1 - e; r[2][1] *= 1 - e; r[3] = [0.4 * e * Math.sin(sd * 3), 0.1, 0.5 * e * Math.sin(sd * 19)]; trs(c.x, c.y, dz * (1 - e) + (c.z ?? 0) + 0.13 * e, 0, 0, c.a, tmpA); trs(0, 0, 0, 0, fd * e * 1.5, 0, tmpB); mul(tmpA, tmpB, tmpR); } else trs(c.x - Math.sin(c.a) * sway, c.y + Math.cos(c.a) * sway, dz + (c.z ?? 0), 0, 0, c.a, tmpR);
  const root = tmpR.slice(); if (c.scale) for (let i = 0; i < 12; i++) root[i] *= c.scale;
  for (let i = 0; i < NB; i++) {
    const [rx, ry, rz] = r[i];
    mul(TJ[i], trs(0, 0, 0, rx, ry, rz, tmpA), tmpB); mul(tmpB, TI[i], tmpA);
    mul(PARENT[i] < 0 ? root : out[PARENT[i]], tmpA, out[i]);
  }
  if (grip !== null) { const m = handMatrix(out, c.weapon === 'gun', false), h = xf(invert(out[2]), ...xf(m, grip, 0, c.weapon === 'gun' ? -0.02 : 0)); reach(out[2], 1, h, [-0.35, 0.75, -0.6], out[4], out[5]); }
  return out;
}
/** 오른손에 쥔 물건의 기준 행렬. gun이면 총구가 팔 방향, 아니면 팔에 수직 */
const HAND_R = trs(0.02, -0.478, 0.88), HAND_L = trs(0.02, 0.478, 0.88);
const GUN = mul(trs(0, 0, 0, -0.46, 0, 0), trs(0, 0, 0, 0, Math.PI / 2, 0)), HOLD = trs(0, 0, 0, -0.46, -0.25, 0), HOLDL = mul(trs(0, 0, 0, 0.46, 0, 0), trs(0, 0, 0, 0, Math.PI / 2 - 0.75, 0));
export const handMatrix = (bones, gun, left) => (left ? mul(mul(bones[5], HAND_L), HOLDL) : mul(mul(bones[7], HAND_R), gun ? GUN : HOLD));
