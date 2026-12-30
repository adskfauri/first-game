// 사람 형상: 부위별 거리장(SDF)을 매끄럽게 합쳐 표면을 뽑고(surface nets) 뼈 가중치를 붙인다.
// 상자를 이어 붙인 블록형 인형이 아니라 이어진 몸으로 보이게 하는 것이 목적이다.
import { mul, trs, lerp, clamp, invert, smooth } from './util.js';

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

/** 방향 d와 굽는 쪽 p로 만든 직교 축을 줄 세 개(9칸)에 적는다 */
function basis(dx, dy, dz, px, py, pz, o) {
  let l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1; dx /= l; dy /= l; dz /= l; let zx = dy * pz - dz * py, zy = dz * px - dx * pz, zz = dx * py - dy * px; l = Math.sqrt(zx * zx + zy * zy + zz * zz) || 1; zx /= l; zy /= l; zz /= l;
  o[0] = dx; o[1] = dy; o[2] = dz; o[3] = zy * dz - zz * dy; o[4] = zz * dx - zx * dz; o[5] = zx * dy - zy * dx; o[6] = zx; o[7] = zy; o[8] = zz; return o;
}
const tmpA = new Float32Array(16), tmpB = new Float32Array(16), tmpR = new Float32Array(16), BB = new Float64Array(9), END = new Float64Array(3);
/** 원래 축 A인 뼈를 관절 자리 o로 옮기며 새 축 BB로 돌린다 (j: 뼈가 도는 원래 관절) */
function bone(par, A, j, ox, oy, oz, out) {
  const M = tmpA, B = BB; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) M[c * 4 + r] = B[r] * A[c] + B[3 + r] * A[3 + c] + B[6 + r] * A[6 + c];
  M[3] = M[7] = M[11] = 0; M[15] = 1; M[12] = ox - (M[0] * j[0] + M[4] * j[1] + M[8] * j[2]); M[13] = oy - (M[1] * j[0] + M[5] * j[1] + M[9] * j[2]); M[14] = oz - (M[2] * j[0] + M[6] * j[1] + M[10] * j[2]); mul(par, M, out);
}
const limb = (s, e, w, p, k) => { const a = [0, 1, 2].map((i) => e[i] - s[i]), b = [0, 1, 2].map((i) => w[i] - e[i]); return { s, e, l1: Math.hypot(...a), l2: Math.hypot(...b), k, A1: basis(...a, ...p, new Float64Array(9)), A2: basis(...b, ...p, new Float64Array(9)) }; };
const ARM = [4, 6].map((i) => limb(JOINTS[i], JOINTS[i + 1], [0.012, i === 4 ? 0.474 : -0.474, 0.892], [-1, 0, 0], 0.995)), LEG = [8, 10].map((i) => limb(JOINTS[i], JOINTS[i + 1], JOINTS[i === 8 ? 12 : 13], [1, 0, 0], 0.998));
/** 두 뼈 팔다리의 끝을 목표(t)에 놓는다. p는 팔꿈치·무릎이 빠지는 쪽. 끝이 실제로 닿은 자리는 END */
function ik(par, R, ox, oy, oz, tx, ty, tz, px, py, pz, up, lo) {
  let dx = tx - ox, dy = ty - oy, dz = tz - oz; const l0 = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1, L = Math.min(l0, (R.l1 + R.l2) * R.k); dx /= l0; dy /= l0; dz /= l0;
  const a = (R.l1 * R.l1 - R.l2 * R.l2 + L * L) / (2 * L), b = Math.sqrt(Math.max(0, R.l1 * R.l1 - a * a)), pd = px * dx + py * dy + pz * dz; let qx = px - dx * pd, qy = py - dy * pd, qz = pz - dz * pd; const ql = Math.sqrt(qx * qx + qy * qy + qz * qz) || 1; qx /= ql; qy /= ql; qz /= ql;
  const ex = ox + dx * a + qx * b, ey = oy + dy * a + qy * b, ez = oz + dz * a + qz * b, wx = ox + dx * L, wy = oy + dy * L, wz = oz + dz * L;
  basis(ex - ox, ey - oy, ez - oz, qx, qy, qz, BB); bone(par, R.A1, R.s, ox, oy, oz, up); basis(wx - ex, wy - ey, wz - ez, qx, qy, qz, BB); bone(par, R.A2, R.e, ex, ey, ez, lo); END[0] = wx; END[1] = wy; END[2] = wz;
}
const TJ = JOINTS.map((j) => trs(j[0], j[1], j[2])), TI = JOINTS.map((j) => trs(-j[0], -j[1], -j[2]));
const STEP = 0.8; // 한 발이 땅에 붙어 있는 동안 몸이 나아가는 거리(m)의 한도
/**
 * 걸음: 디딘 발은 땅에 붙어 몸이 나아간 만큼 정확히 뒤로 가고, 뜬 발은 들려서 앞으로 간다.
 * 위상이 2π 도는 동안 몸은 2π/gait만큼 나아가므로, 디딘 비율을 정하면 보폭이 나온다. FT에 [앞뒤 자리, 높이, 발끝 각도]
 */
const FT = new Float64Array(3), UP = 0.6, DN = 0.22;
// 떼기 직전에는 앞볼을, 딛는 순간에는 뒤꿈치를 축으로 발이 구른다 (발목은 앞볼에서 뒤로 13cm, 위로 9cm)
const rollX = (up, dn) => 0.13 * (1 - Math.cos(up)) + 0.09 * Math.sin(up) - 0.05 * (1 - Math.cos(dn)) - 0.09 * Math.sin(dn), rollZ = (up, dn) => 0.13 * Math.sin(up) - 0.09 * (1 - Math.cos(up)) + 0.05 * Math.sin(dn) - 0.09 * (1 - Math.cos(dn));
function foot(u, g, h, kick) {
  const duty = Math.min(0.56, (STEP * g) / 6.2832), L = (6.2832 * duty) / g; u -= Math.floor(u);
  if (u < duty) { const q = u / duty, up = smooth(0.62, 1, q) * UP, dn = (1 - smooth(0, 0.16, q)) * DN; FT[0] = L * (0.5 - q) + rollX(up, dn); FT[1] = rollZ(up, dn); FT[2] = up - dn; return; }
  const q = (u - duty) / (1 - duty), e = q * q * (3 - 2 * q), l = Math.sin(Math.PI * q); FT[0] = L * (e - 0.5) + lerp(rollX(UP, 0), rollX(0, DN), e); FT[1] = lerp(rollZ(UP, 0), rollZ(0, DN), e) + h * l * (1 + kick * (1 - q)); FT[2] = lerp(UP + kick * 0.5 * l, -DN, e);
}
/** 휘두르기 진행: 천천히 당겨(−1) 잠깐 멈췄다가, 0.34부터 몰아쳐 0.42에 맞고, 끝까지 돌아간 뒤 무겁게 되돌아온다 */
export const HIT = 0.42;
const swingAt = (q) => (q <= 0 ? 0 : q < 0.27 ? -Math.sin((q / 0.27) * 1.5708) : q < 0.34 ? -1 - 0.06 * Math.sin(((q - 0.27) / 0.07) * 1.5708) : q < 0.49 ? lerp(-1.06, 1.12, smooth(0, 1, ((q - 0.34) / 0.15) ** 0.9)) : q < 0.62 ? 1.12 : 1.12 * (1 - smooth(0.62, 1, q)));
// 무기 끝이 향하는 쪽(몸 기준 앞·왼쪽·위). [진행, x, y, z]: 뒤로 젖혔다가 손보다 늦게 따라와 맞는 순간 앞으로 뻗는다
const TIP = {
  side: [[0, -0.15, -0.2, 0.95], [0.27, -0.7, -0.35, 0.6], [0.34, -0.75, -0.6, 0.2], [0.385, 0.15, -0.95, 0.05], [HIT, 0.93, -0.3, 0], [0.49, 0.3, 0.95, 0.05], [0.62, 0, 1, 0.15], [1, -0.15, -0.2, 0.95]],
  over: [[0, 0.1, -0.1, 0.98], [0.27, -0.85, 0, 0.35], [0.34, -0.9, 0, 0.3], [0.385, 0.05, 0, 1], [HIT, 0.88, 0, 0.42], [0.49, 0.72, 0.05, -0.68], [0.62, 0.7, 0.05, -0.7], [1, 0.1, -0.1, 0.98]],
  stab: [[0, 0.85, 0.1, 0.45], [0.27, 0.96, 0.2, 0.12], [HIT, 1, 0.08, 0], [0.62, 1, 0.08, -0.05], [1, 0.85, 0.1, 0.45]],
}, TOOL = new Float32Array(3);
function tip(T, q) { let i = 1; while (i < T.length - 1 && T[i][0] < q) i++; const a = T[i - 1], b = T[i], k = smooth(0, 1, (q - a[0]) / (b[0] - a[0])); for (let j = 0; j < 3; j++) TOOL[j] = lerp(a[j + 1], b[j + 1], k); }
const RT = Array.from({ length: NB }, () => new Float64Array(3)), LG = [new Float64Array(4), new Float64Array(4)];
const set = (i, x, y, z) => { const v = RT[i]; v[0] = x; v[1] = y; v[2] = z; };
const arm = (side, pitch, out2, elbow, twist = 0, k = 1) => { const i = side > 0 ? 4 : 6, a = RT[i], b = RT[i + 1]; a[0] += (-side * (0.52 - out2) - a[0]) * k; a[1] += (-pitch - a[1]) * k; a[2] += (side * twist - a[2]) * k; b[1] += (-elbow - b[1]) * k; };

/**
 * 자세 계산. c: {x,y,z,a, phase,gait,speed,mx,my(실제 이동 방향), go(걸음 세기),leanF,leanS(가속에 따른 기울기),twist(조준 쪽으로 먼저 도는 상체),look(고개),
 *   turn,turnK(제자리 돌기), stance(전투 자세 0~1), crouch, swing(0~1|-1),style,weapon,two,flash,aim,recoil,reload,shove,act, zombie,alert,atk(0~1),hurt,hs(맞은 쪽), fall,fallDir, seed,scale,time}
 * 위상 0에서 왼발이 앞에 닿고 π에서 오른발이 닿는다. 반환: 뼈 행렬 14개
 */
export function pose(c, out) {
  const r = RT; for (let i = 0; i < NB; i++) r[i].fill(0);
  const s = Math.cos(c.phase), sn = Math.sin(c.phase), z = !!c.zombie, sp = c.speed, go = c.go ?? (z ? smooth(0.04, 0.25, sp) : smooth(0.12, 0.6, sp)), t = c.time ?? 0, sd = c.seed ?? 0, gait = c.gait ?? 3.3, cr = c.crouch ?? 0, st = c.stance ?? 0, lf = c.leanF ?? 0, ls = c.leanS ?? 0;
  const ca = Math.cos(c.a), sa = Math.sin(c.a), mv = !!(c.mx || c.my), mx = mv ? c.mx * ca + c.my * sa : 1, my = mv ? c.my * ca - c.mx * sa : 0; // 몸에서 본 이동 방향
  const run = z ? 0 : clamp((sp - 2.5) / 1.4, 0, 1), k = go * Math.min(1, sp / 1.6), still = 1 - go, dir = clamp(mx * 1.4, -1, 1);
  // sway 몸이 디딘 발 쪽으로 옮겨 가는 거리, lx 앞으로 쏠리는 몸, lead 앞으로 딛는 왼발, wide 벌려 선 발
  let dz = 0, sway = 0, lx = 0, lead = 0, lift = 0, grip = 0, wide = 0, hold = 0, kick = 0, kickX = 0;
  if (z) {
    // 걸음새 셋: 한쪽 다리를 끄는 발, 앞으로 쏠리는 발, 비틀대는 발. 개체마다 고정이라 무리가 똑같이 걷지 않는다
    const ty = Math.floor((sd * 91.7) % 3), h1 = Math.sin(sd * 31), h2 = Math.sin(sd * 57 + 1), idle = Math.sin(t * 1.1 + sd * 20), id2 = Math.sin(t * 0.63 + sd * 41), side = h1 > 0 ? 1 : -1, heavy = ty === 2 ? 1.6 : 1;
    // 디딘 다리 위로 몸을 던지듯 싣는다. 상체와 머리는 한 박자 늦게 따라온다
    const late = Math.sin(c.phase - 0.7), lateS = Math.cos(c.phase - 0.6); sway = (0.05 * heavy * sn) * k + 0.014 * id2 * still;
    set(0, 0.06 * sn * k * heavy + side * 0.07, 0.1, -0.13 * s * k); set(1, -side * 0.12 - 0.09 * late * k * heavy + 0.03 * id2, 0.2 + 0.06 * h2 + (ty === 1 ? 0.14 : 0.06) * k + 0.02 * idle + 0.05 * Math.cos(2 * c.phase) * k, 0.1 * lateS * k);
    set(2, -side * 0.12 - 0.05 * late * k * heavy, 0.24 + 0.05 * h1 + 0.025 * idle, 0.13 * lateS * k + side * 0.18); set(3, side * (0.28 + 0.12 * h2) + 0.06 * id2 + 0.1 * Math.sin(c.phase - 1.2) * k, -0.1 + 0.12 * h1 + 0.04 * idle - (c.alert ? 0.2 : -0.1) + 0.06 * Math.cos(2 * c.phase - 0.8) * k, 0.2 * h1 + 0.08 * id2);
    // 팔을 쳐들며 몸을 젖혔다가(예고) 판정 순간(0.75)에 덮친다
    const up = c.alert ? 1.35 + 0.3 * Math.sin(sd * 11) : 0.32 + 0.15 * h2, q = Math.min(1, c.atk ?? 0), at = q > 0 ? (q < 0.5 ? -0.55 * smooth(0, 0.45, q) : q < 0.75 ? lerp(-0.55, 1, smooth(0.5, 0.75, q)) : 1 - smooth(0.78, 1, q)) : 0, rs = smooth(0, 0.4, q) * (1 - smooth(0.55, 0.76, q)); lx = 0.13 * at;
    // 한 팔은 앞으로 뻗고 다른 팔은 늘어져 끌리며 걸음에 맞춰 늦게 흔들린다
    const ld = c.alert ? 1 : 0.5, w1 = 0.09 * Math.sin(t * 2.3 + sd * 9) * ld, w2 = 0.09 * Math.sin(t * 1.9 + sd * 23) * ld, both = c.alert && ty === 1 ? 0.88 : c.alert ? 0.42 : 0.5, dr = 0.2 * lateS * k; arm(side, up - side * dr * 0.6 + w1, 0.1, 0.45 + 0.3 * Math.abs(h2) + w2 - at * 0.4, -0.15); arm(-side, up * both + side * dr * 1.4 + w2, 0.02, 0.24 + 0.25 * Math.abs(h1) - w1 - at * 0.2, 0.1);
    if (rs > 0) { arm(side, 2.75, 0.1, 0.75, -0.15, rs); arm(-side, 2.45, 0.02, 0.75, 0.1, rs); }
    r[1][1] += Math.min(0, at) * 0.35; r[2][1] += at * 0.45; r[3][1] -= at * 0.25;
    // 맞으면 맞은 쪽으로 상체가 돌아가고 고개가 젖혀진다
    if (c.hurt > 0) { const h = c.hurt, q2 = c.hs ?? 1; r[1][1] -= 0.4 * h; r[2][1] -= 0.38 * h; r[2][2] += 0.7 * q2 * h; r[1][2] += 0.3 * q2 * h; r[1][0] -= 0.16 * q2 * h; r[3][1] -= 0.4 * h; r[3][2] += 0.45 * q2 * h; arm(1, 0.6, 0.6, 0.5, 0, h * 0.7); arm(-1, 0.6, 0.6, 0.5, 0, h * 0.7); }
    dz = -0.05 - 0.02 * k - 0.02 * Math.cos(2 * c.phase) * k;
  } else {
    const wt = Math.sin(t * 0.4 + 0.6) * still * (1 - st), br = Math.sin(t * 1.7) * 0.014, back = Math.max(0, -mx) * go;
    // 골반은 나가는 다리 쪽으로 돌고 어깨는 반대로 돈다. 몸은 디딘 발 위로 실리고 빈 쪽 골반이 조금 처진다
    sway = lerp(0.03, 0.016, run) * sn * k + 0.02 * wt; const hip = lerp(0.14, 0.2, run) * s * k * dir;
    set(0, 0.05 * sn * k * (1 - run * 0.5) - 0.03 * wt - ls * 0.13, 0.03 * k + run * 0.06, -hip); set(1, -0.045 * sn * k * (1 - run * 0.5) + 0.035 * wt - ls * 0.05, 0.05 + run * 0.15 + br + lf * 0.13 - back * 0.05, hip * 0.9); set(2, 0.01 * wt - ls * 0.04, 0.06 + run * 0.08 + br * 0.6 + lf * 0.08, hip * 1.1); set(3, ls * 0.12, -0.07 - run * 0.2 - br - lf * 0.12, -hip * 0.95 + 0.2 * wt * Math.sin(t * 0.31));
    // 팔은 반대쪽 다리와 함께 나가고, 앞으로 나올 때 팔꿈치가 더 굽는다
    const amp = lerp(0.42, 0.95, run) * k * Math.max(0.35, Math.abs(dir)) * (dir < 0 ? -0.6 : 1), el = lerp(0.24, 1.35, run); arm(1, -s * amp + run * 0.18 + 0.03, 0.1, el + Math.max(0, -s) * lerp(0.35, 0.3, run) * k, -0.06 - run * 0.1); arm(-1, s * amp + run * 0.18 + 0.03, 0.1, el + Math.max(0, s) * lerp(0.35, 0.3, run) * k, -0.06 - run * 0.1);
    if (c.flash) arm(1, 0.62 - s * 0.05 * k, 0.05, 0.85, -0.12);
    // 평소에는 무기를 한 손에 늘어뜨려 들고 걷는다. 전투 자세에서만 두 손으로 받쳐 든다
    if (c.weapon === 'melee') { arm(-1, 0.02 + s * amp * 0.45 + run * 0.1, 0.12, 0.3 + run * 0.7, 0.05); hold = 1; }
    if (st > 0) { // 전투 자세: 왼발을 앞에 두고 무릎을 낮추고 무기를 오른 어깨 앞에 세운다
      wide = st; dz -= 0.055 * st; r[1][1] += 0.09 * st; r[3][1] -= 0.08 * st; r[0][2] -= 0.26 * st * (1 - go * 0.5); r[2][2] -= 0.1 * st; r[3][2] += 0.34 * st;
      if (c.weapon === 'melee') { arm(-1, 0.8 + s * 0.05 * k, 0.02, 1.4, -0.28, st); if (!c.flash) arm(1, 0.75, 0, 1.25, -0.35, st); if (c.two) grip = st; } else if (!c.weapon) { arm(-1, 0.85, 0.02, 1.95, 0.25, st); if (!c.flash) arm(1, 1.1, 0.02, 1.7, 0.25, st); }
    }
    if (c.weapon === 'gun') {
      if (c.aim) { arm(-1, 1.5, -0.1, 0.05, 0.28); if (!c.flash || c.two) arm(1, 1.4, -0.25, 0.25, -0.62); r[3][1] += 0.05; if (c.two) { arm(-1, 1.05, 0.05, 0.75, 0.3); r[2][2] -= 0.3; r[3][2] += 0.3; } if (c.recoil) { r[6][1] -= c.recoil * 0.4; r[2][1] -= c.recoil * 0.12; } } else { arm(-1, 0.55, 0.02, 0.6, 0.3); if (c.two) arm(1, 0.7, -0.15, 0.7, -0.6); } if (c.two) grip = 1;
    }
    // 조준하는 쪽으로 고개, 가슴, 허리 순으로 먼저 돌고 발이 뒤따른다
    { const tw = c.twist ?? 0; r[1][2] += tw * 0.25; r[2][2] += tw * 0.35; r[3][2] += tw * 0.25 + (c.look ?? 0) * 0.6; r[2][2] += (c.look ?? 0) * 0.12; }
    if (c.reload) { arm(1, 1.0, -0.1, 0.9 + Math.sin(t * 9) * 0.2, -0.5); grip = 0; }
    if (c.swing >= 0 && c.style === 'stomp') { // 오른발을 높이 들었다가 체중을 실어 내리찍는다
      const q = c.swing, on = smooth(0, 0.12, q) * (1 - smooth(0.78, 1, q)); kick = (smooth(0.02, 0.27, q) - smooth(0.33, HIT, q)) * 0.52; kickX = 0.34 * smooth(0.12, 0.36, q) * (1 - smooth(0.68, 0.95, q)); const dn = smooth(0.34, HIT, q) * (1 - smooth(0.55, 0.85, q)); wide = Math.max(wide, on * 0.5); dz -= 0.07 * dn; lx = 0.1 * dn - 0.05 * Math.min(1, kick * 2); r[1][1] += 0.14 * on + 0.22 * dn; r[2][1] += 0.12 * dn; r[3][1] += 0.18 * on; r[0][2] -= 0.12 * on; arm(1, 0.35 + kick, 0.35 + kick * 0.6, 0.7, 0, on); if (c.weapon !== 'gun') arm(-1, 0.15, 0.3 + kick * 0.5, 0.6, 0, on * 0.7); grip = 0;
    } else if (c.swing >= 0) {
      const q = c.swing, h = swingAt(q + 0.035), w = swingAt(q), a = swingAt(q - 0.02), on = smooth(0, 0.1, q) * (1 - smooth(0.8, 1, q)), wu = Math.max(0, -a), fw = Math.max(0, a), S = c.style ?? 'side'; // 골반 → 가슴 → 팔 순서로 힘이 넘어간다
      // 뒷발에 실었다가 왼발을 내딛으며 앞발로 체중을 넘긴다. 디딘 발은 움직이지 않는다
      { const f = still * (1 - cr); wide = Math.max(wide, on); lead = 0.2 * smooth(0.2, 0.36, q) * (1 - smooth(0.72, 0.96, q)) * f; lift = 0.07 * f * (Math.sin(Math.PI * clamp((q - 0.2) / 0.16, 0, 1)) + 0.7 * Math.sin(Math.PI * clamp((q - 0.72) / 0.24, 0, 1))); lx = (h < 0 ? 0.075 : 0.15) * h * f; dz -= (0.03 + 0.05 * Math.max(0, h)) * on; }
      if (S === 'over') { // 머리 위로 들었다가 내려찍는다
        arm(-1, 1.5 + wu * 1.25 - fw * 0.95, 0.02, 0.9 + wu * 0.55 - fw * 0.7, -0.22, on); if (!c.flash) arm(1, 1.5 + wu * 1.2 - fw * 0.9, -0.05, 0.9 + wu * 0.5 - fw * 0.6, -0.3, on); r[0][2] += h * 0.15; r[1][1] += w < 0 ? w * 0.2 : w * 0.38; r[2][1] += w < 0 ? w * 0.24 : w * 0.34; r[2][2] += w * 0.22; r[3][1] -= w * 0.32;
      } else if (S === 'stab') { arm(-1, 0.85 + a * 0.55, 0.05, 1.35 - fw * 1.3 + wu * 0.35, 0.1, on); if (c.two && !c.flash) arm(1, 0.95 + a * 0.45, -0.1, 0.9 - fw * 0.7, -0.4, on); else if (!c.flash) arm(1, 0.6, 0.02, 1.75, 0.15, on); r[0][2] += h * 0.3; r[2][2] += w * 0.42; r[1][2] += w * 0.2; r[3][2] -= w * 0.6; r[1][1] += Math.max(0, w) * 0.28; } else if (S === 'fist') { arm(-1, 1.2 + a * 0.35, 0.05, 1.9 - fw * 1.85, 0.1, on); arm(1, 1.1, 0.05, 1.8, 0.2, on); r[0][2] += h * 0.3; r[1][2] += w * 0.25; r[2][2] += w * 0.45; r[3][2] -= w * 0.7; r[1][1] += Math.max(0, w) * 0.2; } else { // 오른 어깨 뒤에서 왼 허리까지 옆으로 크게
        arm(-1, 1.28 + wu * 0.55 - fw * 0.06, 0.1 + wu * 0.42 - fw * 0.1, 0.62 + wu * 0.75 - fw * 0.25, -0.15 + a * 0.85, on); if (c.two && !c.flash) arm(1, 1.22 + wu * 0.45 - fw * 0.3, -0.1, 0.75 + wu * 0.35, -0.75 + a * 0.55, on); else if (!c.flash) arm(1, 0.7, 0.05, 1.6, 0.1, on); r[0][2] += h * 0.42; r[1][2] += w * 0.4; r[2][2] += w * 0.62; r[3][2] -= w * 1.05; r[1][1] += Math.max(0, w) * 0.24; r[2][0] += w * 0.1;
      }
      if (c.two) grip = Math.max(grip, on);
    }
    if (c.shove > 0) { const q = Math.sin(c.shove * Math.PI), p = c.shove < 0.3 ? -c.shove / 0.3 * 0.3 : q; arm(1, 1.45, -0.1, 1.3 - q * 1.25, -0.15); arm(-1, 1.45, -0.1, 1.3 - q * 1.25, -0.15); r[1][1] += p * 0.34; lx += p * 0.12 * still; lead = Math.max(lead, 0.18 * q * still); lift = Math.max(lift, 0.05 * Math.sin(Math.PI * clamp(c.shove * 2.5, 0, 1)) * still); wide = Math.max(wide, q); grip = 0; }
    if (cr) { dz -= 0.25 * cr; r[1][1] += 0.4 * cr; r[2][1] += 0.12 * cr; r[3][1] -= 0.4 * cr; }
    if (c.act) { r[1][1] += 0.45; r[2][1] += 0.2; arm(1, 0.9 + Math.sin(t * 7) * 0.2, 0, 0.7, -0.2); arm(-1, 0.9 + Math.cos(t * 6) * 0.2, 0, 0.7, -0.2); grip = 0; }
    if (c.hurt > 0) { r[1][1] -= 0.25 * c.hurt; r[2][2] += 0.25 * c.hurt; r[3][1] -= 0.2 * c.hurt; }
    // 걸을 때는 두 발이 벌어질 때 낮고 지나칠 때 높다. 달릴 때는 디딘 순간 눌렸다가 떠오른다
    dz -= lerp((0.034 + 0.026 * Math.cos(2 * c.phase)) * k, (0.05 + 0.034 * Math.cos(2 * (c.phase - 0.94))) * go, run) + 0.012 + Math.abs(lf) * 0.02 * go; if (c.flash && c.two && c.weapon !== 'gun') grip = 0;
  }
  const f = c.fall ?? 0, e = f * f * (3 - 2 * f);
  if (e > 0) { const fd = c.fallDir ?? -1; arm(1, 0.3 * (1 - e) + 0.4 * Math.sin(sd * 9), 0.6 * e, 0.3); arm(-1, 0.7 * Math.sin(sd * 5), 0.8 * e, 0.6); for (const [i, v] of [[8, -0.25], [9, 0.5]]) r[i][1] = v * e; r[10][0] = -0.2 * e; r[10][1] = -0.1 * (1 - e); r[1][1] *= 1 - e; r[2][1] *= 1 - e; set(3, 0.4 * e * Math.sin(sd * 3), 0.1, 0.5 * e * Math.sin(sd * 19)); grip = 0; trs(c.x, c.y, dz * (1 - e) + (c.z ?? 0) + 0.13 * e, 0, 0, c.a, tmpA); trs(0, 0, 0, 0, fd * e * 1.5, 0, tmpB); mul(tmpA, tmpB, tmpR); } else {
    // 발 자리(몸 좌표). 서 있는 자리와 걷는 자리를 섞고, 디딘 발은 보는 쪽과 걷는 쪽이 달라도 밀리지 않는다
    const lame0 = Math.sin(sd * 31) > 0 ? 1 : -1, tk = (c.turnK ?? 0) * still; let low = 0;
    for (let i = 0; i < 2; i++) {
      const sg = i ? -1 : 1, lame = z && lame0 === sg ? 0.35 : 1, l = LG[i]; foot(c.phase / 6.2832 + (i ? 0.5 : 0), gait, z ? 0.075 * lame : lerp(0.075, 0.13, run) * (1 - 0.3 * cr), z ? 0 : run * 1.3); const o = FT[0], h = FT[1], pt = FT[2] * clamp(mx * 1.5, -0.5, 1);
      const bx = z ? (sg === lame0 ? -0.09 : 0.06) : lerp(sg > 0 ? 0.035 : -0.035, sg > 0 ? 0.17 : -0.15, wide * (1 - cr * 0.4)) + (sg > 0 ? lead : kickX) + cr * (sg > 0 ? 0.12 : -0.14), by = sg * lerp(z ? 0.14 : 0.115, 0.15, wide), bz = 0.09 + (sg > 0 ? lift : kick) + tk * 0.06 * Math.max(0, Math.sin((c.turn ?? 0) + (i ? Math.PI : 0)));
      const close = 0.035 * Math.sin(Math.PI * go) * (z ? 0.4 : 1) * (sn * sg > 0 ? 0 : 1); // 멈출 때는 뜬 발이 짧게 들려 제자리로 온다
      l[0] = lerp(bx, mx * o + Math.abs(my) * h * sg * 0.9, go); l[1] = lerp(by, sg * (z ? 0.125 : lerp(0.1, 0.075, run) + st * 0.02) + my * o, go); l[2] = lerp(bz, 0.09 + h, go) + close; l[3] = pt * go;
      low = Math.min(low, l[2] + Math.sqrt(Math.max(0.2, 0.818 ** 2 - (l[0] - lx) ** 2 - (l[1] - sg * 0.095 - sway) ** 2)) - 0.92 - dz);
    }
    dz += low; trs(c.x - sa * sway + ca * lx, c.y + ca * sway + sa * lx, dz + (c.z ?? 0), 0, 0, c.a, tmpR);
  }
  if (c.scale) for (let i = 0; i < 12; i++) tmpR[i] *= c.scale;
  for (let i = 0; i < NB; i++) {
    if (!(e > 0) && i > 7) break; mul(TJ[i], trs(0, 0, 0, r[i][0], r[i][1], r[i][2], tmpA), tmpB); mul(tmpB, TI[i], tmpA); if (!i) PEL.set(tmpA); mul(PARENT[i] < 0 ? tmpR : out[PARENT[i]], tmpA, out[i]);
  }
  if (!(e > 0)) for (let i = 0; i < 2; i++) { const l = LG[i], b = 8 + i * 2, H = JOINTS[b], sg = i ? -1 : 1, P = PEL, k2 = c.scale ? 1 / c.scale : 1; ik(tmpR, LEG[i], P[0] * H[0] + P[4] * H[1] + P[8] * H[2] + P[12], P[1] * H[0] + P[5] * H[1] + P[9] * H[2] + P[13], P[2] * H[0] + P[6] * H[1] + P[10] * H[2] + P[14], l[0] - lx, l[1] - sway, l[2] - dz * k2, 1, sg * 0.12, 0, out[b], out[b + 1]); trs(END[0], END[1], END[2], 0, l[3], sg * lerp(0.12, 0.3, wide * still), tmpA); mul(tmpA, TI[12 + i], tmpB); mul(tmpR, tmpB, out[12 + i]); }
  out.tool = null; if (hold && !(e > 0)) { // 늘어뜨려 들 때는 끝이 앞쪽 아래로, 전투 자세에서는 위로
    const T = TIP[c.style] ?? TIP.side, on = c.swing >= 0 && c.style !== 'stomp'; if (on) tip(T, c.swing); const cx = 0.62, cy = -0.12, cz = -0.62 + run * 0.5, R = T[0], x = on ? TOOL[0] : lerp(cx, R[1], st), y = on ? TOOL[1] : lerp(cy, R[2], st), zz = on ? TOOL[2] : lerp(cz, R[3], st), l = Math.hypot(x, y, zz) || 1; const t = (out.dir ??= new Float32Array(3)); t[0] = (x * ca - y * sa) / l; t[1] = (x * sa + y * ca) / l; t[2] = zz / l; out.tool = t;
  }
  if (grip > 0) { // 왼손을 자루로 데려간다. 자세가 바뀌는 동안은 두 자리를 섞는다
    const gun = c.weapon === 'gun', m = handMatrix(out, gun, false), a = gun ? 0.33 : -0.09, b = gun ? -0.02 : 0, inv = invert(out[2]), hx = m[0] * a + m[8] * b + m[12], hy = m[1] * a + m[9] * b + m[13], hz = m[2] * a + m[10] * b + m[14], L = out[5], W = [0.012, 0.474, 0.892], g = grip, nx = lerp(L[0] * W[0] + L[4] * W[1] + L[8] * W[2] + L[12], hx, g), ny = lerp(L[1] * W[0] + L[5] * W[1] + L[9] * W[2] + L[13], hy, g), nz = lerp(L[2] * W[0] + L[6] * W[1] + L[10] * W[2] + L[14], hz, g), S = ARM[0].s;
    ik(out[2], ARM[0], S[0], S[1], S[2], inv[0] * nx + inv[4] * ny + inv[8] * nz + inv[12], inv[1] * nx + inv[5] * ny + inv[9] * nz + inv[13], inv[2] * nx + inv[6] * ny + inv[10] * nz + inv[14], -0.35, 0.75, -0.6, out[4], out[5]);
  }
  return out;
}
const PEL = new Float32Array(16);
/** 오른손에 쥔 물건의 기준 행렬. gun이면 총구가 팔 방향, 아니면 팔에 수직 */
const HAND_R = trs(0.02, -0.478, 0.88), HAND_L = trs(0.02, 0.478, 0.88);
const GUN = mul(trs(0, 0, 0, -0.46, 0, 0), trs(0, 0, 0, 0, Math.PI / 2, 0)), HOLD = trs(0, 0, 0, -0.46, -0.25, 0), HOLDL = mul(trs(0, 0, 0, 0.46, 0, 0), trs(0, 0, 0, 0, Math.PI / 2 - 0.75, 0));
export function handMatrix(bones, gun, left) {
  if (left) return mul(mul(bones[5], HAND_L), HOLDL); const m = mul(mul(bones[7], HAND_R), gun ? GUN : HOLD), t = bones.tool; if (gun || !t) return m;
  // 손목을 꺾어 날 끝이 t 쪽을 보게 한다 (자루 축을 가장 짧은 길로 돌린다)
  const ax = m[0], ay = m[1], az = m[2], c = Math.max(-0.98, ax * t[0] + ay * t[1] + az * t[2]), vx = ay * t[2] - az * t[1], vy = az * t[0] - ax * t[2], vz = ax * t[1] - ay * t[0], k = 1 / (1 + c);
  for (let i = 0; i < 12; i += 4) { const x = m[i], y = m[i + 1], z = m[i + 2], d = (vx * x + vy * y + vz * z) * k; m[i] = c * x + vy * z - vz * y + vx * d; m[i + 1] = c * y + vz * x - vx * z + vy * d; m[i + 2] = c * z + vx * y - vy * x + vz * d; } return m;
}
