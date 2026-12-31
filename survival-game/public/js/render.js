// WebGL2 렌더러: 해/달 그림자, 손전등 그림자, 시야, 안개, 후처리.
import { HELI } from './town.js';
import { clamp, lerp, smooth, perspective, ortho, lookAt, mul, invert, trs, xf, ident, rng } from './util.js';
import { buildHuman, pose, handMatrix, NB } from './human.js';
import { buildWorldMeshes, doorMesh, boardMesh, paneMesh, heliMesh, rotorMesh, curtainMesh, rainMesh, genMesh, itemMesh, HELD, STRIDE } from './mesh.js';
import * as WT from './wet.js';
import { ROADS, ROAD_W } from './world.js';
import { FS_MIRROR, VS_WORLD, VS_SKIN, VS_FLAT, VS_POST, FS_DEPTH, FS_MAIN, FS_FLAT, FS_POST, FS_BRIGHT, FS_AO, VS_LIGHT, FS_LIGHT } from './shaders.js';
import { FS_BAKE, FS_NORMAL, LAYERS, groundMap } from './materials.js';

const SIGNS = [['행복편의점', '#1d5a46', '#e8e2cf'], ['온누리약국', '#e3dfd2', '#1f6b3a'], ['할매국밥', '#6b1f17', '#eadfb8'], ['마지막동 파출소', '#1e3358', '#e6e6e0'], ['튼튼철물', '#c08a1e', '#1c1a18'], ['제2 물류창고', '#3a4247', '#d8d4c8'], ['24시마트', '#7a2320', '#f0e8d0'], ['', '#222', '#222']];
const VARIANTS = [
  { hair: 'short', jacket: 1, collar: 1 }, { hair: 'short', hood: 1, jacket: 1, bulk: 1.04 }, { hair: 'long', fem: 1, bulk: 0.92 }, { hair: 'bald', bulk: 1.25, short: 1 }, { hair: 'short', short: 1 }, { hair: 'cap', vest: 1, boots: 1 }, { hair: 'long', fem: 1, coat: 1, bulk: 0.94 },
  { hair: 'short', pack: 1, hood: 1, collar: 1, jacket: 1, boots: 1 }, // 플레이어 전용
];
const PLAYER_V = VARIANTS.length - 1;
const QUALITY = { low: { n: 0, max: 1.1e6, lm: 128, sun: 1024, fl: 512, msaa: 0, dpr: 1, tex: 256 }, mid: { n: 1, max: 1.9e6, lm: 192, sun: 1536, fl: 1024, msaa: 2, dpr: 1.5, tex: 512 }, high: { n: 2, max: 3.2e6, lm: 256, sun: 2048, fl: 1024, msaa: 4, dpr: 2, tex: 512 } };

// 색 보정 [lift, gamma, gain, 채도]: 낮 바깥 / 실내 / 밤
const GRADE = { day: [[-0.01, 0.002, 0.022], [1.02, 1, 0.98], [1.05, 1.01, 0.93], 0.94], indoor: [[-0.008, 0.002, 0.016], [1.02, 1, 0.98], [1.07, 1, 0.9], 0.88], night: [[-0.006, 0.002, 0.012], [1, 1.02, 1.04], [1.08, 1.01, 0.94], 0.86] };
const MAX_LIGHTS = 14, BODY = 0.024; // BODY: 좀비 몸의 촘촘함(m). 화면에서 100픽셀 남짓이라 플레이어보다 성기게 뽑는다
/** 프레임마다 새로 만들지 않고 다시 쓰는 정점 묶음 */
class Buf { constructor() { this.a = new Float32Array(4096); this.n = 0; } add(x, y, z, r, g, b, al, s = 0) { if (this.n + 8 > this.a.length) { const o = this.a; this.a = new Float32Array(o.length * 2); this.a.set(o); } const a = this.a, n = this.n; a[n] = x; a[n + 1] = y; a[n + 2] = z; a[n + 3] = r; a[n + 4] = g; a[n + 5] = b; a[n + 6] = al; a[n + 7] = s; this.n = n + 8; } }

export class Renderer {
  constructor(canvas, quality) {
    this.cv = canvas;
    const gl = (this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' }));
    if (!gl) throw new Error('WebGL2');
    this.q = { ...QUALITY[quality] }; this.scale = 1; this.auto = 1; this.ms = 4; this.fx = this.q.n > 0; const n = this.q.n; // fx: 번짐·선명도·차폐. 프레임이 떨어지면 해상도보다 먼저 끈다
    this.prog = { world: this.program(VS_WORLD, FS_MAIN(n)), skin: this.program(VS_SKIN, FS_MAIN(n)), dworld: this.program(VS_WORLD, FS_DEPTH), dskin: this.program(VS_SKIN, FS_DEPTH), flat: this.program(VS_FLAT, FS_FLAT), light: this.program(VS_LIGHT, FS_LIGHT), post: this.program(VS_POST, FS_POST(n)), ...(n > 0 && { bright: this.program(VS_POST, FS_BRIGHT), mworld: this.program(VS_WORLD, FS_MIRROR), mskin: this.program(VS_SKIN, FS_MIRROR) }), ...(n > 1 && { ao: this.program(VS_POST, FS_AO) }) };
    this.noise = this.noiseTex(); this.sign = this.signTex();
    this.vis = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.vis); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, 256, 1, 0, gl.RED, gl.FLOAT, null); this.texp(gl.LINEAR, gl.LINEAR, gl.REPEAT, gl.CLAMP_TO_EDGE);
    this.visData = new Float32Array(256);
    this.sunMap = this.depthMap(this.q.sun); this.flashMap = this.depthMap(this.q.fl); this.lightTex(); this.inK = 0; this.pan = [0, 0]; this.lean = [0, 0]; this.open = new Map(); this.trail = [];
    this.zoom = this.zoomTo = 1; this.cam = { x: 0, y: 0 }; this.shake = 0; this.pool = []; this.reveal = new Map();
    this.dyn = this.dynBuf(8); this.bufs = [new Buf(), new Buf(), new Buf(), new Buf()]; this.spot = this.spotBuf(); this.decal = { ...this.staticVao(new Float32Array(0)), n: 0, ver: -1 };
    this.emptyVao = gl.createVertexArray(); this.bake();
  }
  // ── 준비 ──
  program(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error('셰이더: ' + gl.getShaderInfoLog(h)); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error('링크: ' + gl.getProgramInfoLog(p));
    const u = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) { const n = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[n] = gl.getUniformLocation(p, n); }
    return { p, u };
  }
  texp(min, mag, s, t) { const gl = this.gl; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, mag); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, s); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, t ?? s); }
  noiseTex() {
    const gl = this.gl, N = 256, r = rng(9), out = new Uint8Array(N * N * 4), acc = new Float32Array(N * N * 4);
    for (let o = 0; o < 6; o++) { const f = 4 << o, amp = 0.56 ** o, g = Float32Array.from({ length: f * f * 4 }, r); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = (x / N) * f, v = (y / N) * f, i = u | 0, j = v | 0, a = smooth(0, 1, u - i), b = smooth(0, 1, v - j), I = (i + 1) % f, J = (j + 1) % f; for (let c = 0; c < 4; c++) acc[(y * N + x) * 4 + c] += amp * lerp(lerp(g[(j * f + i) * 4 + c], g[(j * f + I) * 4 + c], a), lerp(g[(J * f + i) * 4 + c], g[(J * f + I) * 4 + c], a), b); } }
    for (let c = 0; c < 4; c++) { let lo = 9, hi = -9; for (let i = c; i < acc.length; i += 4) { lo = Math.min(lo, acc[i]); hi = Math.max(hi, acc[i]); } for (let i = c; i < acc.length; i += 4) out[i] = ((acc[i] - lo) / (hi - lo)) * 255; }
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, out); gl.generateMipmap(gl.TEXTURE_2D); this.texp(gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, gl.REPEAT); return t;
  }
  /** 재질 텍스처 두 장(색·높이 / 법선·거칠기)을 층마다 한 번씩 그려 굽는다 */
  bake() {
    const gl = this.gl, S = this.q.tex, A = this.program(VS_POST, FS_BAKE), B = this.program(VS_POST, FS_NORMAL), an = gl.getExtension('EXT_texture_filter_anisotropic'), arr = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.log2(S) + 1, gl.RGBA8, S, S, LAYERS); return t; };
    const set = () => { for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, v); if (an && this.q.n) gl.texParameterf(gl.TEXTURE_2D_ARRAY, an.TEXTURE_MAX_ANISOTROPY_EXT, this.q.n > 1 ? 8 : 2); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); };
    gl.activeTexture(gl.TEXTURE0); this.alb = arr(); this.nrm = arr(); const f = gl.createFramebuffer(), g = gl.createFramebuffer(), mixes = [];
    gl.bindVertexArray(this.emptyVao); gl.viewport(0, 0, S, S); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.useProgram(A.p); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    for (let l = 0; l < LAYERS; l++) { const t = (mixes[l] = gl.createTexture()); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, S, S); this.texp(gl.NEAREST, gl.NEAREST, gl.CLAMP_TO_EDGE); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.alb, 0, l); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, t, 0); gl.uniform1i(A.u.uLayer, l); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.alb); set(); gl.useProgram(B.p); gl.uniform1i(B.u.uMix, 0); gl.uniform1i(B.u.uAlb, 1); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.alb); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, null); gl.bindFramebuffer(gl.FRAMEBUFFER, g);
    for (let l = 0; l < LAYERS; l++) { gl.bindTexture(gl.TEXTURE_2D, mixes[l]); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.nrm, 0, l); gl.uniform1i(B.u.uLayer, l); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.nrm); set(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, null); mixes.forEach((t) => gl.deleteTexture(t)); gl.deleteFramebuffer(f); gl.deleteFramebuffer(g); gl.deleteProgram(A.p); gl.deleteProgram(B.p); gl.bindVertexArray(null);
  }
  groundTex(world) { const gl = this.gl, { data, size } = groundMap(world), t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, data); gl.generateMipmap(gl.TEXTURE_2D); this.texp(gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, gl.CLAMP_TO_EDGE); return t; }
  signTex() {
    const gl = this.gl, c = document.createElement('canvas'); c.width = 768; c.height = 1024; const x = c.getContext('2d');
    SIGNS.forEach(([t, bg, fg], i) => { x.fillStyle = bg; x.fillRect(0, i * 128, 768, 128); x.fillStyle = fg; x.font = '900 92px "Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, 384, i * 128 + 68, 700); x.strokeStyle = '#0004'; x.lineWidth = 8; x.strokeRect(4, i * 128 + 4, 760, 120); });
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); this.texp(gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, gl.CLAMP_TO_EDGE); return t;
  }
  depthMap(s) {
    const gl = this.gl, t = gl.createTexture(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, s, s); this.texp(gl.LINEAR, gl.LINEAR, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); return { t, f, s };
  }
  /** 라이트 마스크를 담을 작은 텍스처 두 장. 16비트 실수를 못 그리는 기기는 8비트로 줄여 담는다 */
  lightTex() {
    const gl = this.gl, f = gl.createFramebuffer(), s = this.q.lm, ok = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'), make = (fmt) => { gl.bindFramebuffer(gl.FRAMEBUFFER, f); const L = [0, 1].map((i) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, s, s); this.texp(gl.LINEAR, gl.LINEAR, gl.CLAMP_TO_EDGE); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0); return t; }); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); return gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE && L; };
    let t = ok && make(gl.RGBA16F), k = 1; if (!t) { t = make(gl.RGBA8); k = 5; } this.lm = { f, t, s, k }; this.fans = new Map(); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  /** 점광원을 벽에 막히는 부채꼴로 그려 라이트 마스크에 더한다. 고정된 등은 모양을 잠시 재사용한다 */
  lightPass(g) {
    const gl = this.gl, P = this.prog.light, H = this.ext + 5, px = (2 * H) / this.lm.s, cx = Math.round(this.cam.x / px) * px, cy = Math.round(this.cam.y / px) * px, N = 56, now = performance.now(); this.lmv = [cx, cy, 1 / H, this.lm.k];
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.lm.f); gl.viewport(0, 0, this.lm.s, this.lm.s); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(P.p); gl.uniform4fv(P.u.uLM, this.lmv); gl.bindVertexArray(this.dyn.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.dyn.vb);
    this.lit = g.lights().filter((l) => Math.abs(l.x - cx) < H + l.r && Math.abs(l.y - cy) < H + l.r).slice(0, MAX_LIGHTS); if (this.fans.size > 120) this.fans.clear(); const base = this.lit.length, more = WT.spill(g, cx, cy, H, (b) => this.reveal.get(b) > 0).slice(0, [4, 10, 16][this.q.n]);
    for (const l of [...this.lit, ...more]) {
      const key = l.halo || l.fix ? l.x + ',' + l.y : null; let c = key && this.fans.get(key);
      if (!c || now - c.t > (l.fix ? 1500 : 350)) { const v = new Float32Array((N + 2) * 8); v[0] = l.x; v[1] = l.y; for (let i = 0; i <= N; i++) { const a = (i / N) * 6.28319, d = Math.min(l.r, g.world.ray(l.x, l.y, Math.cos(a), Math.sin(a), l.r) + 0.3), o = (i + 1) * 8; v[o] = l.x + Math.cos(a) * d; v[o + 1] = l.y + Math.sin(a) * d; } c = { v, t: now }; if (key) this.fans.set(key, c); }
      gl.uniform4f(P.u.uL, l.x, l.y, l.z, l.r); gl.uniform3fv(P.u.uC, l.c); gl.bufferData(gl.ARRAY_BUFFER, c.v, gl.STREAM_DRAW); gl.drawArrays(gl.TRIANGLE_FAN, 0, N + 2);
    }
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST);
  }
  /** 정점을 44바이트에서 24바이트로 줄여 올린다 */
  // 법선·색은 4바이트로 맞춘다. 3바이트짜리는 PC(D3D)에서 변환이 필요해 처음 그릴 때 멈칫할 수 있다
  staticVao(v) {
    const gl = this.gl, n = v.length / STRIDE, buf = new ArrayBuffer(n * 24), f = new Float32Array(buf), b = new Int8Array(buf), u = new Uint8Array(buf);
    for (let i = 0; i < n; i++) {
      const s = i * STRIDE, d = i * 24; f[i * 6] = v[s]; f[i * 6 + 1] = v[s + 1]; f[i * 6 + 2] = v[s + 2];
      const l = Math.hypot(v[s + 3], v[s + 4], v[s + 5]) || 1; for (let k = 0; k < 3; k++) { b[d + 12 + k] = (v[s + 3 + k] / l) * 127; u[d + 16 + k] = clamp(v[s + 6 + k], 0, 1) * 255 + 0.5; }
      u[d + 19] = 255; u[d + 20] = v[s + 9]; u[d + 21] = v[s + 10] * 255;
    }
    const vao = gl.createVertexArray(), vb = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, buf, gl.STATIC_DRAW);
    for (let i = 0; i < 4; i++) gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.vertexAttribPointer(1, 4, gl.BYTE, true, 24, 12); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 24, 16); gl.vertexAttribPointer(3, 2, gl.UNSIGNED_BYTE, false, 24, 20);
    gl.bindVertexArray(null); return { vao, vb, n };
  }
  dynBuf(floats) { const gl = this.gl, vao = gl.createVertexArray(), vb = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); for (const [i, n, o] of [[0, 3, 0], [1, 4, 12], [2, 1, 28]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, floats * 4, o); } gl.bindVertexArray(null); return { vao, vb }; }
  /** 핏자국·발밑 그늘: 네모 하나를 여러 번 찍는다. 칸마다 자리(x,y,z), 두 축, 색 */
  spotBuf() {
    const gl = this.gl, vao = gl.createVertexArray(), q = gl.createBuffer(), vb = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, q); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, vb); for (const [i, n, o] of [[2, 3, 28], [4, 3, 0], [5, 4, 12]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 40, o); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null); return { vao, vb, a: new Float32Array(10 * 700), n: 0 };
  }
  humanVao(v, S) {
    const gl = this.gl, { verts, idx } = buildHuman(v, S), vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    for (const [i, n, o] of [[0, 3, 0], [1, 3, 12], [2, 1, 24], [3, 4, 28], [4, 4, 44]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 60, o); }
    gl.bindVertexArray(null); return { vao, n: idx.length };
  }
  /** 무거운 준비를 나눠서 진행하며 진행률을 알린다 */
  async load(world, progress) {
    const wait = () => new Promise((r) => setTimeout(r)); this.humans = [];
    for (let i = 0; i < VARIANTS.length; i++) { this.humans.push({ ...this.humanVao(VARIANTS[i], i === PLAYER_V ? undefined : BODY), low: this.humanVao(VARIANTS[i], 0.036) }); // low: 그림자용 거친 몸
      progress((i + 1) / (VARIANTS.length + 3)); await wait(); }
    this.gmap = this.groundTex(world); await wait(); const m = buildWorldMeshes(world); progress(0.85); await wait();
    this.ground = this.staticVao(m.ground.v); this.chunks = m.chunks.map((c) => ({ x: c.x, y: c.y, ...this.staticVao(c.m.v), grass: this.staticVao(c.g.v) }));
    this.bmesh = m.buildings.map((b) => ({ walls: this.staticVao(b.walls.v), inside: this.staticVao(b.inside.v), roof: this.staticVao(b.roof.v) }));
    this.door = this.staticVao(doorMesh().v); this.board = this.staticVao(boardMesh().v); this.heli = this.staticVao(heliMesh().v); this.rotor = this.staticVao(rotorMesh().v); this.site = { rain: this.staticVao(rainMesh().v), gen: this.staticVao(genMesh().v) }; this.curt = [0, 1].map((k) => [0, 1].map((s) => this.staticVao(curtainMesh(k, s).v))); this.panes = [0, 1].map((k) => [0, 1, 2].map((st) => this.staticVao(paneMesh(k, st).v))); this.items = { pack: this.staticVao(itemMesh('pack').v) }; for (const id of HELD) this.items[id] = this.staticVao(itemMesh(id).v);
    progress(1);
  }
  /** 불러오는 동안 모든 물건을 한 번씩 그려 둔다. 처음 보는 건물·무기·불빛에서 드라이버가 준비하느라 멈칫하지 않게 한다 */
  warm(g) {
    const z = g.zombies, p = g.p, k = { flash: p.flash, batt: p.batt }, rain = g.rain; this.all = true; g.zombies = VARIANTS.map((_, i) => ({ ...z[i % z.length], v: i, x: p.x + i * 0.3, y: p.y + 1, vis: 1 })); g.reveal = true; Object.assign(p, { flash: true, batt: 50 }); g.rain = 1; g.rings.push({ x: p.x, y: p.y, r: 3, o: 0.5, t: 0 }); g.part(p.x, p.y, 1, { c: [1, 1, 1] }); g.blood(p.x, p.y, 1);
    for (const fx of [true, false]) { this.fx = fx && this.q.n > 0; this.frame(g, 0.0001); } g.zombies = z; g.rain = rain; Object.assign(p, k); g.rings.length = g.parts.length = 0; g.decals.pop(); g.decalVer++; this.all = false; this.fx = this.q.n > 0;
  }
  resize(w, h) {
    const base = Math.min(window.devicePixelRatio || 1, this.q.dpr), dpr = base * Math.min(1, Math.sqrt(this.q.max / (w * h * base * base))) * this.scale * this.auto, W = Math.max(2, Math.round(w * dpr)), H = Math.max(2, Math.round(h * dpr));
    this.cssW = w; this.cssH = h; if (this.w === W && this.h === H) return;
    const gl = this.gl; this.w = this.cv.width = W; this.h = this.cv.height = H;
    if (this.fb) { gl.deleteFramebuffer(this.fb); gl.deleteFramebuffer(this.fbTex); gl.deleteTexture(this.tex); gl.deleteRenderbuffer(this.rbC); gl.deleteRenderbuffer(this.rbD); for (const k of ['bloom', 'aoT', 'dep', 'mir']) if (this[k]) gl.deleteTexture(this[k]); for (const k of ['bloomF', 'aoF', 'mirF']) if (this[k]) gl.deleteFramebuffer(this[k]); if (this.mirD) gl.deleteRenderbuffer(this.mirD); }
    this.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, W, H); this.texp(gl.LINEAR, gl.LINEAR, gl.CLAMP_TO_EDGE);
    this.fbTex = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbTex); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex, 0);
    if (this.q.n > 1) { this.dep = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.dep); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, W, H); this.texp(gl.NEAREST, gl.NEAREST, gl.CLAMP_TO_EDGE); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.dep, 0); }
    const small = (w2, h2, lv, fmt) => { const t = gl.createTexture(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, lv, fmt, w2, h2); this.texp(lv > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR, gl.LINEAR, gl.CLAMP_TO_EDGE); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return [t, f]; };
    if (this.q.n) { const bw = (this.bw = Math.max(1, W >> 2)), bh = (this.bh = Math.max(1, H >> 2)); [this.bloom, this.bloomF] = small(bw, bh, Math.min(5, Math.floor(Math.log2(Math.max(bw, bh))) + 1), gl.RGBA8); }
    if (this.q.n) { const k = this.q.n > 1 ? 2 : 3, mw = (this.mw = Math.max(1, Math.round(W / k))), mh = (this.mh = Math.max(1, Math.round(H / k))); [this.mir, this.mirF] = small(mw, mh, Math.min(5, Math.floor(Math.log2(Math.max(mw, mh))) + 1), gl.RGBA8); this.mirD = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, this.mirD); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, mw, mh); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.mirD); }
    if (this.q.n > 1) { this.aw = Math.max(1, W >> 1); this.ah = Math.max(1, H >> 1); [this.aoT, this.aoF] = small(this.aw, this.ah, 1, gl.R8); }
    this.fb = gl.createFramebuffer(); this.rbC = gl.createRenderbuffer(); this.rbD = gl.createRenderbuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb);
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.rbC); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, Math.min(this.q.msaa, this.ms), gl.RGBA8, W, H); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, this.rbC);
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.rbD); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, Math.min(this.q.msaa, this.ms), gl.DEPTH_COMPONENT24, W, H); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.rbD);
  }
  camera(x, y, dt) {
    const c = this.cam; const k = dt < 0 ? 1 : 1 - Math.exp(-dt * 9); c.x += (x - c.x) * k; c.y += (y - c.y) * k;
    this.shake = Math.max(0, this.shake - dt * 2.4); const s = this.shake * this.shake * 0.22, t = performance.now() / 1000;
    const tx = c.x + Math.sin(t * 61) * s, ty = c.y + Math.cos(t * 53) * s, asp = this.w / this.h, fov = 0.5;
    // 세로 화면에서도 가로 10m 정도는 보이게 거리를 맞춘다
    const need = Math.max(11.2, 9 / asp) / this.zoom, d = need / (2 * Math.tan(fov / 2)), el = 0.82;
    this.eye = [tx + Math.cos(el) * d * 0.7071, ty + Math.cos(el) * d * 0.7071, Math.sin(el) * d + 0.8];
    this.near = Math.max(1, d - 16); this.far = d + 60; this.vp = mul(perspective(fov, asp, this.near, this.far), lookAt(this.eye, [tx, ty, 0.8])); this.ivp = invert(this.vp); this.ext = ((need * asp) / 2 + need * 0.85) * 0.71 + 2.5;
  }
  project(x, y, z) { const p = xf(this.vp, x, y, z); return { x: (p[0] / p[3] * 0.5 + 0.5) * this.cssW, y: (0.5 - p[1] / p[3] * 0.5) * this.cssH, w: p[3] }; }
  /** 화면 좌표 → 높이 z 평면의 월드 좌표 */
  pick(sx, sy, z = 1) { const nx = (sx / this.cssW) * 2 - 1, ny = 1 - (sy / this.cssH) * 2, a = xf(this.ivp, nx, ny, -1), b = xf(this.ivp, nx, ny, 1); for (const v of [a, b]) for (let i = 0; i < 3; i++) v[i] /= v[3]; const t = (z - a[2]) / (b[2] - a[2]); return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t }; }

  // ── 그리기 ──
  /** 화면에 나올 인물과 소품을 모은다 */
  collect(g, dt) {
    const chars = [], models = [], p = g.p, all = this.all, near = (x, y, r) => all || Math.abs(x - this.cam.x) < r && Math.abs(y - this.cam.y) < r, R = 15 / this.zoom + 4, V = this.vp, t2 = 3.2 / Math.tan(0.25), t1 = t2 / (this.w / this.h);
    // 화면에서 3m 넘게 벗어난 인물은 그림자도 보이지 않으므로 자세부터 계산하지 않는다
    const seenBox = (x, y) => { const w = V[3] * x + V[7] * y + V[11] + V[15]; return all || Math.abs(V[0] * x + V[4] * y + V[8] + V[12]) < w + t1 && Math.abs(V[1] * x + V[5] * y + V[9] + V[13]) < w + t2; };
    let pi = 0; const bones = () => (this.pool[pi++] ??= ((flat) => Object.assign(Array.from({ length: NB }, (_, i) => flat.subarray(i * 16, i * 16 + 16)), { flat }))(new Float32Array(NB * 16)));
    const inB = (x, y) => g.world.buildingAt(x, y);
    const add = (c, o) => { const b = pose(c, bones()); chars.push({ bones: b, flat: b.flat, ...o, indoor: inB(c.x, c.y) >= 0 ? 1 : 0, x: c.x, y: c.y }); return b; };
    // 플레이어
    const w = g.weaponDef(), gun = w.kind === 'gun', fl = p.flash, sw = p.swing;
    this.pb = add({ x: p.x, y: p.y, z: this.floorZ(g, p.x, p.y) + (p.hopZ ?? 0), a: p.a, phase: p.phase, speed: p.speed, gait: p.gait, mx: p.mx, my: p.my, go: p.go, leanF: p.leanF, leanS: p.leanS, twist: p.twist, look: p.look, turn: p.turn, turnK: p.turnK, stance: p.stance, style: sw?.d.style === 'stomp' ? 'stomp' : w.style, time: g.now, weapon: p.weapon ? w.kind : null, two: w.two, flash: fl, aim: p.aiming || p.recoil > 0, recoil: p.recoil, swing: sw ? sw.t / sw.T : -1, reload: p.reload > 0, shove: p.shoveT > 0 ? 1 - p.shoveT / 0.4 : 0, crouch: p.crouchA, act: !!p.act, hurt: p.hurtT, fall: p.fall, fallDir: p.dead ? -1 : 1, seed: 0.3 },
      { v: PLAYER_V, style: 8, colors: PLAYER_COL, blood: p.hp < 60 ? 0.02 + (60 - p.hp) / 400 : 0, hit: p.hurtT * 0.4, fade: 1, player: true });
    if (p.weapon && this.items[p.weapon.id]) models.push({ m: this.items[p.weapon.id], mat: handMatrix(this.pb, gun, false), own: true });
    if (fl) models.push({ m: this.items.flashlight, mat: handMatrix(this.pb, false, true), own: true });
    // 좀비
    for (const z of g.zombies) {
      const hidden = inB(z.x, z.y); const roofed = hidden >= 0 && hidden !== g.inB && dist2(z, p) > 196; // 다른 건물 안이라도 열린 문·창으로 보이면 보여 준다
      const seen = Math.hypot(z.x - p.x, z.y - p.y) < 1.6 || (!roofed && g.canSee(z.x, z.y)) || g.reveal;
      z.vis = clamp((z.vis ?? 0) + (seen ? dt * 5 : -dt * 2.2), 0, 1); if (z.vis <= 0.01 || !seenBox(z.x, z.y)) continue;
      add({ zombie: true, x: z.x, y: z.y, z: this.floorZ(g, z.x, z.y) + (z.hopZ ?? 0), a: z.a, phase: z.phase, speed: z.speed, gait: z.gait, mx: z.mx, my: z.my, go: z.go, hs: z.hs, fall: g.fallen(z), fallDir: z.fd, time: g.now, alert: z.st === 'chase' || z.st === 'bash', atk: z.atkT > 0 ? 1 - z.atkT / z.atkW : 0, hurt: z.stun > 0 ? Math.min(1, z.stun * 3) : 0, seed: z.seed, scale: z.k === 'brute' ? 1.22 : 0 }, { v: z.v, style: zstyle(z), colors: zcol(z), blood: 0.12 + (z.seed * 7 % 1) * 0.55, hit: z.hit, fade: z.vis });
    }
    for (const c of g.corpses) { if (!seenBox(c.x, c.y) || (inB(c.x, c.y) >= 0 && inB(c.x, c.y) !== g.inB && (dist2(c, p) > 196 || !g.canSee(c.x, c.y)))) continue; add({ zombie: true, x: c.x, y: c.y, z: this.floorZ(g, c.x, c.y), a: c.a, phase: 0, speed: 0, time: 0, atk: 0, hurt: 0, seed: c.seed, fall: Math.min(1, (g.now - c.t) / 0.55), fallDir: c.dir, scale: c.k === 'brute' ? 1.22 : 0 }, { v: c.v, style: zstyle(c), colors: zcol(c), blood: 0.75, hit: 0, fade: 1, corpse: true }); }
    for (const d of g.drops) if (near(d.x, d.y, R)) { const held = this.items[d.it.id], z = this.floorZ(g, d.x, d.y); models.push({ m: held ?? this.items.pack, mat: held ? trs(d.x, d.y, z + 0.05, Math.PI / 2, 0, d.x * 7) : trs(d.x, d.y, z, 0, 0, d.x * 7), hit: 0.1 + 0.08 * Math.sin(g.now * 4) }); }
    for (const e of g.events) if (e.box && near(e.x, e.y, R)) models.push({ m: this.items.cache, mat: trs(e.x, e.y, 0, 0, 0, 0), hit: e.box.searched ? 0 : 0.06 + 0.05 * Math.sin(g.now * 3) });
    if (all) for (const k in this.items) models.push({ m: this.items[k], mat: trs(p.x, p.y, 1), hit: 0 });
    // 문과 바리케이드
    for (const d of g.world.doors) {
      if (!near(d.cx, d.cy, R + 2) || d.broken) continue;
      const tgt = d.open ? 1 : 0; d.swing += clamp(tgt - d.swing, -dt * 5, dt * 5); d.shake = Math.max(0, d.shake - dt * 4);
      const jit = d.shake ? Math.sin(g.now * 70) * d.shake * 0.05 : 0, base = d.d === 'h' ? 0 : Math.PI / 2, out = d.d === 'h' ? [0, jit] : [jit, 0], inn = inB(d.cx - 0.5, d.cy - 0.5) >= 0 && inB(d.cx, d.cy) >= 0;
      models.push({ m: this.door, mat: trs(d.x + out[0], d.y + out[1], 0, 0, 0, base + d.swing * 1.45), b: d.b, crack: Math.max(0, 1 - d.hp / (d.ext ? 110 : 60)), indoor: inn ? 1 : 0.4 });
      for (let i = 0; i < d.boards; i++) { const s = [0.55, 1.05, 1.5, 0.85][i], crack = i === d.boards - 1 ? g.boardStage(d) / 3 : 0; for (const o of [-0.075, 0.075]) models.push({ m: this.board, mat: trs(d.cx + (d.d === 'h' ? 0 : o) + out[0], d.cy + (d.d === 'h' ? o : 0) + out[1], s + 0.06, 0, [0.07, -0.1, 0.05, 0.16][i], base), b: d.b, crack, indoor: 0.5, hit: d.shake * 0.12 }); }
    }
    for (const w of g.world.wins) {
      if (!near(w.cx, w.cy, R + 1)) continue; w.shake = Math.max(0, w.shake - dt * 4); const v = w.d === 'v', j = w.shake ? Math.sin(g.now * 70) * w.shake * 0.04 : 0, base = v ? Math.PI / 2 : 0;
      models.push({ m: this.panes[w.sill < 0.9 ? 1 : 0][w.st], mat: trs(w.x + (v ? j : 0), w.y + (v ? 0 : j), 0, 0, 0, base), b: w.b, indoor: 0.4, glow: WT.winGlow(g, w), look: WT.winLook(w) + (w.sill < 0.9 ? 10 : 0) });
      if (w.cur) { const f = v ? inB(w.x - 0.5, w.cy) === w.b : inB(w.cx, w.y + 0.5) === w.b; models.push({ m: this.curt[w.sill < 0.9 ? 1 : 0][w.cur - 1], mat: trs(w.x + (v || f ? 0 : 1), w.y + (v && !f ? 1 : 0), 0, 0, 0, base + (f ? 0 : Math.PI)), b: w.b, indoor: 0.6 }); }
      for (let i = 0; i < w.boards; i++) { const s = (w.sill < 0.9 ? [0.9, 1.5, 1.95, 1.2] : [1.15, 1.6, 1.85, 1.38])[i], crack = i === w.boards - 1 ? g.boardStage(w) / 3 : 0; for (const o of [-0.075, 0.075]) models.push({ m: this.board, mat: trs(w.cx + (v ? o + j : 0), w.cy + (v ? 0 : o + j), s, 0, [0.07, -0.1, 0.05, 0.16][i], base), b: w.b, crack, indoor: 0.5, hit: w.shake * 0.12 }); }
    }
    for (const s of Object.values(g.sites)) if (near(s.x, s.y, R)) { const j = s.k === 'gen' && g.town.go ? Math.sin(g.now * 60) * 0.006 : 0; models.push({ m: this.site[s.k], mat: trs(s.x + j, s.y, j, 0, 0, s.a), hit: 0 }); }
    if (g.heli && (all || near(g.heli.x, g.heli.y, R + 8))) { const q = g.heli, z = HELI.height; models.push({ m: this.heli, mat: trs(q.x, q.y, z, 0, 0.12, q.a), hit: 0 }, { m: this.rotor, mat: trs(q.x, q.y, z, 0, 0, g.now * 23), hit: 0 }); }
    return { chars, models };
  }
  /** 지붕을 걷고 벽을 낮출 건물: 들어가 있는 곳, 나와 카메라 사이를 가로막은 곳, 바로 앞에서 들여다보는 곳 */
  opened(g, dt) {
    const p = g.p, at = (x, y) => g.world.buildingAt(x, y), K = 0.7071, on = new Map(); if (g.inB >= 0) on.set(g.inB, 0);
    for (let o = -2; o <= 2; o++) for (let s = 0.4; s < (o ? 2.4 : 3.4); s += 0.4) { const i = at(p.x + (s - o) * K, p.y + (s + o) * K); if (i >= 0 && !on.has(i)) on.set(i, 0); }
    // 열린 문 앞이나, 창가에 멈춰 섰을 때는 앞벽까지 낮춘다
    if (g.inB < 0) for (const [X, Y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const i = at(p.x + X * 1.7, p.y + Y * 1.7); if (i < 0 || on.has(i)) continue; const door = g.world.doors.some((d) => d.b === i && d.ext && (d.open || d.broken) && Math.hypot(d.cx - p.x, d.cy - p.y) < 2.2); if (door || (p.speed < 0.3 && g.world.ray(p.x, p.y, X, Y, 2.4) >= 2.4)) on.set(i, 2.6); }
    // 스쳐 지나갈 때 지붕이 깜빡이지 않도록 조금 늦게 덮는다
    for (const [i, c] of on) { const v = this.open.get(i); if (v) { v.t = 0.7; v.to = c; } else this.open.set(i, { t: 0.7, cut: c, to: c }); }
    for (const [i, v] of this.open) { v.cut += (v.to - v.cut) * Math.min(1, dt * 6); if (!on.has(i) && (v.t -= dt) <= 0) this.open.delete(i); }
    return this.open;
  }
  /** 벽·지붕·나무·차 뒤에 가린 인물의 윤곽. 지형과 소품을 다 그리기 전이라 큰 물체에 가린 곳에만 남는다 */
  outlines(common, chars, L) {
    const gl = this.gl, S = this.prog.skin, u = S.u, k = lerp(1, 0.62, L.night); common(S); gl.uniform1i(u.uKind, 8); gl.depthFunc(gl.GREATER); gl.depthMask(false); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(0, -30000);
    for (const c of chars) { if (c.corpse) continue; gl.uniform3fv(u.uSil, (c.player ? [0.95, 0.86, 0.62] : [0.74, 0.2, 0.15]).map((v) => v * k)); gl.uniform1f(u.uFade, c.fade); gl.uniformMatrix4fv(u.uBones, false, c.flat); const h = this.humans[c.v].low; gl.bindVertexArray(h.vao); gl.drawElements(gl.TRIANGLES, h.n, gl.UNSIGNED_SHORT, 0); }
    gl.disable(gl.POLYGON_OFFSET_FILL); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
  }
  floorZ(g, x, y) { const w = g.world; if (w.buildingAt(x, y) >= 0) return 0.06; if (w.isRoad(x, y)) return 0.012; return w.isRoad(x - 1.5, y) || w.isRoad(x + 1.5, y) || w.isRoad(x, y - 1.5) || w.isRoad(x, y + 1.5) ? 0.07 : 0; } // 보도는 7cm 높다

  /** 길에 고인 물에 비칠 장면을 뒤집어 그린다. 길이 보일 때만, 그림자 없이 작게 */
  mirror(g, L, boxes, chunks, chars, models) {
    const gl = this.gl, P = this.prog, E = this.ext, c = this.cam, near = this.all || ROADS.some((a) => a < c.x + E && a + ROAD_W > c.x - E || a < c.y + E && a + ROAD_W > c.y - E); this.mirK = 0; if (!this.fx || !this.q.n || !near) return; this.mirK = 1;
    const M = ident(); M[10] = -1; M[14] = 0.024; const vp = mul(this.vp, M), sky = L.amb.map((v) => Math.sqrt(clamp(v * 0.55, 0, 1)));
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.mirF); gl.viewport(0, 0, this.mw, this.mh); gl.clearColor(...sky, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); [this.sign, this.lm.t[0]].forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); }); gl.activeTexture(gl.TEXTURE0);
    const set = (pr) => { const u = pr.u; gl.useProgram(pr.p); gl.uniformMatrix4fv(u.uVP, false, vp); gl.uniform1i(u.uSign, 0); gl.uniform1i(u.uLA, 1); gl.uniform4fv(u.uLM, this.lmv); gl.uniform3fv(u.uSunDir, L.dir); gl.uniform3fv(u.uSunCol, L.sun); gl.uniform3fv(u.uAmb, L.amb); gl.uniform1f(u.uGlow, 0); gl.uniform1f(u.uStyle, 0); return u; };
    let u = set(P.mworld); gl.uniformMatrix4fv(u.uModel, false, I); for (const { m, b } of boxes) { gl.uniform1f(u.uGlow, b.sign !== undefined ? WT.signGlow(g, b) : 0); this.draw(m.walls); this.draw(m.roof); } gl.uniform1f(u.uGlow, 0); for (const k of chunks) this.draw(k);
    for (const m of models) { gl.uniform1f(u.uGlow, m.glow ?? 0); gl.uniform1f(u.uStyle, m.look ?? 0); gl.uniformMatrix4fv(u.uModel, false, m.mat); this.draw(m.m); }
    u = set(P.mskin); for (const k of chars) { if (k.fade < 0.4 || k.indoor) continue; gl.uniformMatrix4fv(u.uBones, false, k.flat); gl.uniform3fv(u.uColors, k.colors); const h = this.humans[k.v].low; gl.bindVertexArray(h.vao); gl.drawElements(gl.TRIANGLES, h.n, gl.UNSIGNED_SHORT, 0); }
    // 가로등과 불꽃
    const B = this.bufs[3]; B.n = 0; for (const l of this.lit) if (l.halo) { const k = l.c.map((v) => v * 0.5); B.add(l.x, l.y, l.z, ...k, 0.5, 1.5); B.add(l.x, l.y, l.z + 0.25, ...k, 1, 0.6); } if (B.n) { gl.useProgram(P.flat.p); gl.uniformMatrix4fv(P.flat.u.uVP, false, vp); gl.uniform1f(P.flat.u.uPx, this.mh / (2 * Math.tan(0.25))); gl.uniform1i(P.flat.u.uPt, 1); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE); gl.depthMask(false); gl.bindVertexArray(this.dyn.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.dyn.vb); gl.bufferData(gl.ARRAY_BUFFER, B.a, gl.STREAM_DRAW, 0, B.n); gl.drawArrays(gl.POINTS, 0, B.n / 8); gl.depthMask(true); gl.disable(gl.BLEND); }
    gl.bindTexture(gl.TEXTURE_2D, this.mir); gl.generateMipmap(gl.TEXTURE_2D);
  }
  frame(g, dt) {
    const gl = this.gl, p = g.p, P = this.prog, L = g.light(); this.zoom += (this.zoomTo - this.zoom) * (1 - Math.exp(-dt * 11)); if (Math.abs(this.zoomTo - this.zoom) < 0.002) this.zoom = this.zoomTo;
    // 화면은 몸의 회전이 아니라 가는 쪽·겨눈 쪽으로 천천히 치우친다. 고개를 돌릴 때마다 화면이 쏠리지 않는다
    const V = this.lean, lk = p.aiming ? 1.5 : Math.min(1.1, p.speed * 0.35), kl = g.reveal ? 1 : 1 - Math.exp(-dt * 2.6), dx = g.reveal ? Math.cos(p.a) * 0.9 : p.aiming ? Math.cos(p.a) * lk : p.mx * lk, dy = g.reveal ? Math.sin(p.a) * 0.9 : p.aiming ? Math.sin(p.a) * lk : p.my * lk; V[0] += ((p.dead ? 0 : dx) - V[0]) * kl; V[1] += ((p.dead ? 0 : dy) - V[1]) * kl; this.camera(p.x + V[0] + this.pan[0], p.y + V[1] + this.pan[1], dt); this.inK += ((g.inB >= 0 ? 1 : 0) - this.inK) * (1 - Math.exp(-dt * 3));
    // 시야: 각도별 도달 거리
    for (let i = 0; i < 256; i++) { const a = ((i + 0.5) / 256 - 0.5) * Math.PI * 2; this.visData[i] = g.world.ray(p.x, p.y, Math.cos(a), Math.sin(a), 30); }
    gl.bindTexture(gl.TEXTURE_2D, this.vis); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, 1, gl.RED, gl.FLOAT, this.visData);
    const { chars, models } = this.collect(g, dt), R = 15 / this.zoom, all = this.all, E = all ? 999 : this.ext + 3;
    const boxes = this.bmesh.map((m, i) => ({ m, b: g.world.buildings[i], i })).filter(({ b }) => b.x - E < this.cam.x && b.x + b.w + E > this.cam.x && b.y - E < this.cam.y && b.y + b.h + E > this.cam.y);
    const open = this.opened(g, dt); for (const { i } of boxes) { const t = open.has(i) ? 1 : 0, v = this.reveal.get(i) ?? t; this.reveal.set(i, clamp(v + clamp(t - v, -dt * 4, dt * 4), 0, 1)); }
    const chunks = this.chunks.filter((c) => Math.abs(c.x - this.cam.x) < E + 10 && Math.abs(c.y - this.cam.y) < E + 10);

    // 그림자 지도
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    const depthPass = (map, vp, near, skipOwn) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, map.f); gl.viewport(0, 0, map.s, map.s); gl.clear(gl.DEPTH_BUFFER_BIT);
      let u = P.dworld.u; gl.useProgram(P.dworld.p); gl.uniformMatrix4fv(u.uVP, false, vp); gl.uniformMatrix4fv(u.uModel, false, I);
      for (const c of chunks) if (all || Math.hypot(c.x - p.x, c.y - p.y) < near + 14) this.draw(c);
      for (const { m, b } of boxes) if (all || Math.hypot(b.x + b.w / 2 - p.x, b.y + b.h / 2 - p.y) < near + 9) { this.draw(m.walls); this.draw(m.inside); this.draw(m.roof); }
      for (const m of models) if (!(skipOwn && m.own)) { gl.uniformMatrix4fv(u.uModel, false, m.mat); this.draw(m.m); }
      u = P.dskin.u; gl.useProgram(P.dskin.p); gl.uniformMatrix4fv(u.uVP, false, vp);
      for (const c of chars) { if (skipOwn && (c.player || !all && (c.x - p.x) * fdir[0] + (c.y - p.y) * fdir[1] < Math.hypot(c.x - p.x, c.y - p.y) * 0.72 - 0.9)) continue; // 손전등이 비추지 않는 쪽
        gl.uniformMatrix4fv(u.uBones, false, c.flat); const h = this.humans[c.v].low; gl.bindVertexArray(h.vao); gl.drawElements(gl.TRIANGLES, h.n, gl.UNSIGNED_SHORT, 0); }
    };
    const sr = Math.min(24, R + 5), texel = (2 * sr) / this.sunMap.s, sx = Math.round(this.cam.x / texel) * texel, sy = Math.round(this.cam.y / texel) * texel;
    const sunVP = mul(ortho(sr, sr, 1, 90), lookAt([sx + L.dir[0] * 45, sy + L.dir[1] * 45, L.dir[2] * 45], [sx, sy, 0]));
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2); depthPass(this.sunMap, sunVP, R + 6, false);
    const lit = p.flash && p.batt > 0, fa = p.a, fpos = [p.x + Math.cos(fa) * 0.42 - Math.sin(fa) * 0.16, p.y + Math.sin(fa) * 0.42 + Math.cos(fa) * 0.16, 1.32 - p.crouchA * 0.3], fdir = [Math.cos(fa) * 0.993, Math.sin(fa) * 0.993, -0.115];
    const flashVP = mul(perspective(1.25, 1, 0.12, 20), lookAt(fpos, [fpos[0] + fdir[0], fpos[1] + fdir[1], fpos[2] + fdir[2]]));
    if (lit) depthPass(this.flashMap, flashVP, 18, true);
    gl.disable(gl.POLYGON_OFFSET_FILL); this.lightPass(g); this.mirror(g, L, boxes, chunks, chars, models);

    // 본 장면
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.viewport(0, 0, this.w, this.h); const f = L.fogCol; gl.clearColor(f[0] ** 0.45, f[1] ** 0.45, f[2] ** 0.45, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    [[this.noise, 0], [this.sign, 1], [this.vis, 2], [this.sunMap.t, 3], [this.flashMap.t, 4], [this.gmap, 5], [this.lm.t[0], 8], [this.lm.t[1], 9], ...(this.q.n ? [[this.mir, 10]] : [])].forEach(([t, i]) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); }); [this.alb, this.nrm].forEach((t, i) => { gl.activeTexture(gl.TEXTURE6 + i); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); }); gl.activeTexture(gl.TEXTURE0);
    const flick = p.batt < 12 ? (Math.sin(g.now * 31) * Math.sin(g.now * 17) > -0.2 ? 1 : 0.35) : 1, s = this.project(p.x, p.y, 0.95), depth = s.w, px = this.w / this.cssW;
    const common = (pr) => {
      const u = pr.u; gl.useProgram(pr.p); gl.uniformMatrix4fv(u.uVP, false, this.vp); gl.uniformMatrix4fv(u.uSunVP, false, sunVP); gl.uniformMatrix4fv(u.uFlashVP, false, flashVP);
      gl.uniform1i(u.uNoise, 0); gl.uniform1i(u.uSign, 1); gl.uniform1i(u.uVis, 2); gl.uniform1i(u.uSunMap, 3); gl.uniform1i(u.uFlashMap, 4); gl.uniform1i(u.uGround, 5); gl.uniform1i(u.uAlb, 6); gl.uniform1i(u.uNrm, 7); gl.uniform1i(u.uLA, 8); gl.uniform1i(u.uLB, 9); gl.uniform4fv(u.uLM, this.lmv); gl.uniform1i(u.uMir, 10); gl.uniform3f(u.uMirK, 1 / this.w, 1 / this.h, this.mirK); gl.uniform1f(u.uGlow, 0);
      gl.uniform3fv(u.uEye, this.eye); gl.uniform3fv(u.uSunDir, L.dir); gl.uniform3fv(u.uSunCol, L.sun); gl.uniform3fv(u.uAmb, L.amb); gl.uniform3fv(u.uAmbIn, L.ambIn); gl.uniform3fv(u.uFlashPos, fpos); gl.uniform3fv(u.uFlashDir, fdir); gl.uniform3f(u.uPlayer, p.x, p.y, g.inB >= 0 ? 1 : 0); gl.uniform3fv(u.uFogCol, L.fogCol);
      gl.uniform1f(u.uFlashI, lit ? 6 * flick : 0); gl.uniform1f(u.uTime, g.now % 3600); gl.uniform1f(u.uFog, L.fog); gl.uniform1f(u.uWet, g.rain); gl.uniform1f(u.uViewR, L.viewR);
      gl.uniform4f(u.uXray, s.x * px, (this.cssH - s.y) * px, this.h * 0.095 * this.zoom * Math.max(1, (12.5 * this.w) / (this.h * 9.6) < 1 ? 0.8 : 1), depth);
      gl.uniform1f(u.uReveal, 0); gl.uniform1f(u.uFade, 1); gl.uniform1f(u.uBlood, 0); gl.uniform1f(u.uHit, 0); gl.uniform1f(u.uCrack, 0);
    };
    common(P.world); let u = P.world.u;
    gl.uniformMatrix4fv(u.uModel, false, I); 
    gl.uniform1i(u.uKind, 1); for (const { m, i, b } of boxes) { gl.uniform1f(u.uGlow, b.sign !== undefined ? WT.signGlow(g, b) : 0); gl.uniform1f(u.uReveal, this.reveal.get(i)); gl.uniform1f(u.uCut, open.get(i)?.cut ?? 0); this.draw(m.walls); } gl.uniform1f(u.uCut, 0); gl.uniform1f(u.uGlow, 0);
    gl.uniform1f(u.uReveal, 0); gl.uniform1i(u.uKind, 6); for (const { m } of boxes) this.draw(m.inside);
    gl.uniform1i(u.uKind, 2); for (const { m, i } of boxes) { const v = this.reveal.get(i); if (v >= 1) continue; gl.uniform1f(u.uReveal, v); this.draw(m.roof); }
    const doors = models.filter((m) => m.b !== undefined), things = models.filter((m) => m.b === undefined), put = (L) => { for (const m of L) { const wall = m.b !== undefined; gl.uniform1f(u.uCut, wall ? open.get(m.b)?.cut ?? 0 : 0); gl.uniform1i(u.uKind, wall ? 1 : 4); gl.uniform1f(u.uReveal, wall ? this.reveal.get(m.b) ?? 0 : 0); gl.uniform1f(u.uHit, m.hit ?? 0); gl.uniform1f(u.uCrack, m.crack ?? 0); gl.uniform1f(u.uGlow, m.glow ?? 0); gl.uniform1f(u.uStyle, m.look ?? 0); gl.uniformMatrix4fv(u.uModel, false, m.mat); this.draw(m.m); } }, plain = () => { gl.uniform1f(u.uCut, 0); gl.uniform1f(u.uHit, 0); gl.uniform1f(u.uCrack, 0); gl.uniform1f(u.uGlow, 0); gl.uniform1f(u.uReveal, 0); gl.uniform1i(u.uKind, 0); gl.uniformMatrix4fv(u.uModel, false, I); };
    put(doors); plain(); for (const c of chunks) this.draw(c);
    this.outlines(common, chars, L); u = P.world.u; gl.useProgram(P.world.p); put(things); plain(); for (const c of chunks) this.draw(c.grass); this.draw(this.ground); // 넓은 땅은 마지막에 그려 가려진 곳의 계산을 아낀다
    // 핏자국과 발밑 그늘
    if (this.decal.ver !== g.decalVer) this.uploadDecals(g);
    { gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.depthMask(false); gl.uniform1i(u.uKind, 5); gl.uniform1f(u.uReveal, 0); this.drawDecals(u, chars, g); gl.depthMask(true); gl.disable(gl.BLEND); }
    common(P.skin); u = P.skin.u; gl.uniform1i(u.uKind, 3);
    for (const c of chars) { gl.uniformMatrix4fv(u.uBones, false, c.flat); gl.uniform3fv(u.uColors, c.colors); gl.uniform1f(u.uStyle, c.style); gl.uniform1f(u.uBlood, c.blood); gl.uniform1f(u.uHit, c.hit); gl.uniform1f(u.uFade, c.fade); gl.uniform1f(u.uIndoor, c.indoor); const h = this.humans[c.v]; gl.bindVertexArray(h.vao); gl.drawElements(gl.TRIANGLES, h.n, gl.UNSIGNED_SHORT, 0); }
    this.effects(g, L, lit ? fpos : null, fa, flick);

    // 후처리
    const fx = this.fx && this.q.n > 0, ao = fx && this.q.n > 1, pass = (pr, fb, w, h, texs) => { gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, w, h); gl.useProgram(pr.p); texs.forEach(([k, t], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(pr.u[k], i); }); gl.activeTexture(gl.TEXTURE0); };
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.fbTex); gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT | (ao ? gl.DEPTH_BUFFER_BIT : 0), gl.NEAREST); gl.invalidateFramebuffer?.(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
    gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(this.emptyVao);
    if (fx) { pass(P.bright, this.bloomF, this.bw, this.bh, [['uTex', this.tex]]); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindTexture(gl.TEXTURE_2D, this.bloom); gl.generateMipmap(gl.TEXTURE_2D); }
    if (ao) { pass(P.ao, this.aoF, this.aw, this.ah, [['uDepth', this.dep]]); gl.uniform4f(P.ao.u.uProj, this.near, this.far, Math.tan(0.25), this.w / this.h); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    pass(P.post, null, this.w, this.h, [['uTex', this.tex], ...(this.q.n ? [['uBloom', this.bloom]] : []), ...(this.q.n > 1 ? [['uAo', this.aoT]] : [])]); u = P.post.u; gl.uniform1f(u.uFx, fx ? 1 : 0); gl.uniform2f(u.uRes, this.w, this.h); gl.uniform1f(u.uTime, g.now % 60); { const A = GRADE.day, B = GRADE.indoor, C = GRADE.night, m = (i) => [0, 1, 2].map((j) => lerp(lerp(A[i][j], B[i][j], this.inK), C[i][j], L.night)); gl.uniform3fv(u.uLift, m(0)); gl.uniform3fv(u.uGam, m(1)); gl.uniform3fv(u.uGain, m(2)); gl.uniform1f(u.uSat, lerp(lerp(A[3], B[3], this.inK), C[3], L.night)); } gl.uniform1f(u.uNight, L.night); gl.uniform1f(u.uHurt, clamp(p.hurtT * 0.9 + (p.hp < 30 ? (30 - p.hp) / 60 * (0.7 + 0.3 * Math.sin(g.now * 4)) : 0), 0, 1)); gl.uniform1f(u.uTired, g.tunnel()); gl.uniform1f(u.uLow, clamp((35 - p.hp) / 35, 0, 1)); gl.uniform1f(u.uFadeK, g.fade); gl.uniform1f(u.uAsp, this.w / this.h);
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null);
  }
  draw(m) { if (!m.n) return; this.gl.bindVertexArray(m.vao); this.gl.drawArrays(this.gl.TRIANGLES, 0, m.n); }
  uploadDecals(g) { this.decal.ver = g.decalVer; this.decal.list = g.decals; this.decal.n = g.decals.length; }
  drawDecals(u, chars, g) {
    const gl = this.gl, S = this.spot, R = 15 / this.zoom + 2, put = (x, y, z, ax, ay, bx, by, r, gg, b) => { if (S.n * 10 + 10 > S.a.length) return; const o = S.n++ * 10, A = S.a; A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = ax; A[o + 4] = ay; A[o + 5] = bx; A[o + 6] = by; A[o + 7] = r; A[o + 8] = gg; A[o + 9] = b; };
    gl.bindVertexArray(S.vao); gl.bindBuffer(gl.ARRAY_BUFFER, S.vb); gl.vertexAttrib3f(1, 0, 0, 1); gl.vertexAttrib2f(3, 0, 0); gl.uniform1i(u.uSpot, 1); const flush = () => { if (S.n) { gl.bufferData(gl.ARRAY_BUFFER, S.a, gl.STREAM_DRAW, 0, S.n * 10); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, S.n); } S.n = 0; };
    for (const d of this.decal.list) { if (Math.abs(d.x - this.cam.x) > R || Math.abs(d.y - this.cam.y) > R) continue; const c = Math.cos(d.a) * d.s, s = Math.sin(d.a) * d.s; put(d.x, d.y, Math.max(d.z, this.floorZ(g, d.x, d.y)) + 0.012, c, s, -s, c, d.a % 1, (d.a * 3.7) % 1, d.o); }
    flush(); gl.uniform1i(u.uKind, 7); // 접지 그늘: 몸통 밑은 넓고 옅게, 디딘 발밑은 좁고 짙게. 발이 들리면 옅어진다
    const blob = (x, y, z, r, al, r2 = r, a = 0) => { const c = Math.cos(a), s = Math.sin(a); put(x, y, z, c * r, s * r, -s * r2, c * r2, 0, 0, al); };
    for (const c of chars) { const z = this.floorZ(g, c.x, c.y), b = xf(c.bones[0], 0, 0, 1), low = b[2] - z < 0.5; blob(b[0], b[1], z + 0.014, low ? 0.62 : 0.5, (low ? 0.75 : 0.5) * c.fade); if (low) { const h = xf(c.bones[3], 0, 0, 1.62); blob(h[0], h[1], z + 0.017, 0.26, 0.7 * c.fade); } else { const F = [0.112, -0.112].map((s) => { const o = c.bones[s > 0 ? 12 : 13], f = xf(o, 0.04, s, 0.03), k = clamp(1 - (f[2] - z) * 5, 0, 1), a = Math.atan2(o[1], o[0]); blob(f[0], f[1], z + 0.017, 0.24, 0.8 * k * c.fade, 0.15, a); blob(f[0], f[1], z + 0.019, 0.15, 0.85 * k * c.fade, 0.075, a); return f; }), dx = F[0][0] - F[1][0], dy = F[0][1] - F[1][1]; blob((F[0][0] + F[1][0]) / 2, (F[0][1] + F[1][1]) / 2, z + 0.015, Math.hypot(dx, dy) * 0.5 + 0.2, 0.6 * c.fade, 0.2, Math.atan2(dy, dx)); } }
    flush(); gl.uniform1i(u.uSpot, 0);
  }
  /** 휘두른 자리에 남는 옅은 궤적. 무기 끝과 중간이 지나간 길을 띠로 잇는다 */
  arc(g, tri) {
    const T = this.trail, sw = g.p.swing?.d.style === 'stomp' ? null : g.p.swing, q = sw ? sw.t / sw.T : 1, L = { knife: 0.3, hammer: 0.36, baton: 0.55, bat: 0.78, nailbat: 0.78, crowbar: 0.62, axe: 0.5, spear: 1.15 }[g.p.weapon?.id];
    if (L && sw && q > 0.3 && q < 0.62) { const m = handMatrix(this.pb, false, false), at = (d) => [m[0] * d + m[12], m[1] * d + m[13], m[2] * d + m[14]]; if (T.at(-1)?.q !== q) T.push({ a: at(L * 0.45), b: at(L), t: g.now, q }); } else if (!sw) T.length = 0;
    while (T.length && g.now - T[0].t > 0.16) T.shift(); const c = lerp(0.75, 0.32, g.nightK());
    for (let i = 1; i < T.length; i++) { const p = T[i - 1], n = T[i], k = (v) => 0.3 * Math.max(0, 1 - (g.now - v.t) / 0.16), o = k(p), w = k(n); for (const [v, al] of [[p.a, 0], [p.b, o], [n.b, w], [p.a, 0], [n.b, w], [n.a, 0]]) tri.add(v[0], v[1], v[2], c, c, c * 0.95, al); }
  }
  /** 가까이 있는 떨어진 물건과 안 뒤진 가구를 알리는 점. 벽이나 가구에 가려도 보인다 */
  marks(g, pts) {
    const p = g.p, q = 0.75 + 0.25 * Math.sin(g.now * 3.5), dot = (x, y, z, d, R, c, s) => { const a = clamp((R - d) / 1.2, 0, 1) * q; pts.add(x, y, z, 0.02, 0.02, 0.02, a * 0.7, s * 2); pts.add(x, y, z, ...c, a, s); }; pts.n = 0; if (p.dead || g.reveal) return;
    for (const d of g.drops) { const r = Math.hypot(d.x - p.x, d.y - p.y); if (r < 8 && g.canSee(d.x, d.y)) dot(d.x, d.y, 0.55, r, 8, [1, 0.78, 0.35], 0.15); }
    for (const c of g.world.containers) { if (c.searched || Math.abs(c.x - p.x) > 4 || Math.abs(c.y - p.y) > 4 || g.world.buildingAt(c.x, c.y) !== g.inB) continue; const r = Math.hypot(c.x - p.x, c.y - p.y); if (r < 4 && g.canSee(c.x, c.y)) dot(c.x, c.y, 1.1, r, 4, [0.92, 0.9, 0.8], 0.1); }
  }
  /** 비: 땅에 붙은 자리로 떨어지는 빗줄기, 튀는 물, 처마 끝의 낙숫물. 등 가까이에서는 그 빛을 받는다 */
  rainfall(g, L, tri, pts) {
    const S = Math.min(44, this.ext * 2), n = Math.round([260, 850, 1400][this.q.n] * g.rain * Math.min(1.6, (S / 24) ** 1.4)), T = g.now % 3600, base = 0.3 + (1 - L.night) * 0.22, lamps = this.lit.filter((l) => l.halo), c = [0, 0, 0], q = this.drip ??= {}, roof = (i) => this.reveal.get(i) > 0.4;
    const shade = (x, y, z) => { c[0] = base; c[1] = base; c[2] = base * 1.12; for (const l of lamps) { const d = Math.hypot(x - l.x, y - l.y, (z - l.z) * 0.8); if (d < 5) { const k = (1 - d / 5) ** 2 * 0.42; c[0] += l.c[0] * k; c[1] += l.c[1] * k; c[2] += l.c[2] * k; } } };
    const line = (x, y, z, len, w, al) => { shade(x, y, z); const X = x + WT.WIND * len; tri.add(x - w, y + w, z, ...c, al); tri.add(x + w, y - w, z, ...c, al); tri.add(X + w * 0.5, y, z + len, ...c, 0); };
    const splash = (x, y, z, k, s) => { shade(x, y, 0.3); const r = 0.03 + k * 0.1; for (let j = 0; j < 3; j++) { const a = j * 2.1 + x * 9; pts.add(x + Math.cos(a) * r, y + Math.sin(a) * r, z + 0.03 + Math.sin(k * 3.14) * 0.11 * s, c[0] * 1.3, c[1] * 1.3, c[2] * 1.3, 0.55 * (1 - k), 0.032 * s); } };
    for (let i = 0; i < n; i++) { WT.drop(i, T, this.cam.x, this.cam.y, S, q); const b = g.world.buildingAt(q.x, q.y); if (b >= 0 && (roof(b) || q.z < 3.1)) continue; if (q.hit >= 0) splash(q.x, q.y, this.floorZ(g, q.x, q.y), q.hit, 1); else line(q.x + WT.WIND * q.z, q.y, q.z, 0.72, 0.008 + (i % 3) * 0.004, 0.42); }
    for (const b of g.world.buildings) { if (Math.abs(b.x + b.w / 2 - this.cam.x) > S / 2 + b.w / 2 || Math.abs(b.y + b.h / 2 - this.cam.y) > S / 2 + b.h / 2 || roof(b.i)) continue; const m = Math.floor((b.w + b.h) * 1.6); for (let i = 0; i < m; i++) { const k = (T * (1.1 + (i * 0.37 % 0.5)) + i * 0.618) % 1; if ((i * 7 + b.i) % 5 > g.rain * 6) continue; const u = ((i * 0.6180339) % 1) * (b.w + b.h), x = u < b.w ? b.x + u : b.x + b.w + 0.45, y = u < b.w ? b.y + b.h + 0.45 : b.y + u - b.w, z = 2.74 * (1 - (k / 0.8) ** 2); if (k < 0.8) line(x, y, z, 0.16, 0.011, 0.5); else splash(x, y, 0.03, (k - 0.8) / 0.2, 1.25); } }
  }
  /** 입자, 손전등 빛줄기, 소음 링, 비 */
  effects(g, L, fpos, fa, flick) {
    const gl = this.gl, P = this.prog.flat, [tri, pts, add, halo] = this.bufs, V = (a, ...v) => a.add(...v); tri.n = pts.n = add.n = halo.n = 0;
    // 소음 링: 반경은 좀비가 듣는 반경 그대로
    for (const r of g.rings) { const k = 1 - r.t / 0.35, R = r.r * (1 - 0.12 * k), n = Math.max(24, Math.round(R * 7)), w = 0.05 + R * 0.007, al = k * r.o; for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832, q = (an, rr, z = 0.09) => [r.x + Math.cos(an) * rr, r.y + Math.sin(an) * rr, z]; const c = r.hot ? [1, 0.45, 0.25] : [0.75, 0.82, 0.85]; for (const v of [q(a, R - w), q(b, R - w), q(b, R), q(a, R - w), q(b, R), q(a, R)]) V(tri, ...v, ...c, al); } }
    if (fpos) { const n = 20, rad = 10, hz = [1, 0.8, 0.5]; for (let i = 0; i < n; i++) { const e = (t) => { const a = fa + (t / n - 0.5) * 0.74, d = Math.min(rad, g.world.ray(fpos[0], fpos[1], Math.cos(a), Math.sin(a), rad)), k = 1 - Math.abs(t / n - 0.5) * 2; return [fpos[0] + Math.cos(a) * d, fpos[1] + Math.sin(a) * d, fpos[2] - 0.12 * d * 0.9, 0, k * k]; }; const a = e(i), b = e(i + 1), st = (0.1 + L.fog * 0.22) * L.night * flick; V(add, ...fpos, ...hz, st * (a[4] + b[4]) / 2); V(add, a[0], a[1], a[2], ...hz, 0); V(add, b[0], b[1], b[2], ...hz, 0); }
      // 빛줄기 속을 떠다니는 먼지
      for (let i = 0; i < 16; i++) { const d = 0.8 + ((i * 1.37 + g.now * 0.11) % 5), a = fa + Math.sin(i * 7.3 + g.now * 0.23) * 0.24, z = fpos[2] - 0.12 * d + Math.sin(i * 3.1 + g.now * 0.5) * 0.14 * d; if (d < g.world.ray(fpos[0], fpos[1], Math.cos(a), Math.sin(a), 7)) V(halo, fpos[0] + Math.cos(a) * d, fpos[1] + Math.sin(a) * d, z, ...hz, 0.4 * L.night * flick * Math.min(1, d - 0.8) * (1 - d / 6), 0.022); } }
    if (L.night > 0.2) for (const l of this.lit) if (l.halo) { const c = l.c.map((v) => v * 0.4); V(halo, l.x, l.y, l.z, ...c, (0.14 + L.fog * 0.3) * L.night, l.halo * 2.2); if (l.z > 3) V(halo, l.x, l.y, l.z + 0.3, ...c, 0.95 * L.night, 0.55); }
    this.arc(g, tri);
    for (const q of g.parts) { const k = q.t / q.T; pts.add(q.x, q.y, q.z, q.c[0], q.c[1], q.c[2], q.o * (q.grow ? (1 - k) * Math.min(1, k * 5) : 1 - k * k), q.s * (1 + (q.grow ?? 0) * k)); }
    if (g.rain > 0.05) this.rainfall(g, L, tri, pts);
    gl.useProgram(P.p); gl.uniformMatrix4fv(P.u.uVP, false, this.vp); gl.uniform1f(P.u.uPx, this.h / (2 * Math.tan(0.25))); gl.enable(gl.BLEND); gl.depthMask(false); gl.bindVertexArray(this.dyn.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.dyn.vb);
    const run = (a, mode, pt, dst) => { if (!a.n) return; gl.blendFuncSeparate(gl.SRC_ALPHA, dst, dst === gl.ONE && a === halo ? gl.ONE : gl.ZERO, gl.ONE); gl.uniform1i(P.u.uPt, pt); gl.bufferData(gl.ARRAY_BUFFER, a.a, gl.STREAM_DRAW, 0, a.n); gl.drawArrays(mode, 0, a.n / 8); };
    run(tri, gl.TRIANGLES, 0, gl.ONE_MINUS_SRC_ALPHA); run(pts, gl.POINTS, 1, gl.ONE_MINUS_SRC_ALPHA); run(add, gl.TRIANGLES, 0, gl.ONE); run(halo, gl.POINTS, 1, gl.ONE); this.marks(g, pts); gl.disable(gl.DEPTH_TEST); run(pts, gl.POINTS, 1, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND);
  }
}
const I = ident(), dist2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
const PLAYER_COL = new Float32Array([0.42, 0.29, 0.215, 0.2, 0.135, 0.075, 0.05, 0.062, 0.09, 0.07, 0.046, 0.03, 0.04, 0.027, 0.019, 0.1, 0.108, 0.07, 0.17, 0.165, 0.155]);
const INNERS = [[0.2, 0.19, 0.17], [0.13, 0.13, 0.14], [0.24, 0.12, 0.1], [0.13, 0.16, 0.19]], TOPS = [[0.21, 0.19, 0.165], [0.1, 0.125, 0.165], [0.22, 0.085, 0.07], [0.13, 0.15, 0.105], [0.3, 0.285, 0.25], [0.075, 0.075, 0.08], [0.24, 0.185, 0.11], [0.15, 0.1, 0.11]], BOTS = [[0.08, 0.095, 0.135], [0.115, 0.1, 0.075], [0.055, 0.055, 0.06], [0.15, 0.13, 0.095], [0.06, 0.07, 0.09]], HAIRS = [[0.022, 0.019, 0.017], [0.05, 0.033, 0.021], [0.075, 0.064, 0.052]];
/** 옷 무늬: 0 재킷, 1 체크, 2 줄무늬, 3 점퍼, 4 무늬 티 */
const zstyle = (z) => (z.v === 5 ? 0 : z.v === 6 ? 3 : Math.floor(((z.seed * 37.7) % 1) * 5));
const zcols = new Map();
function zcol(z) { let c = zcols.get(z.seed); if (!c) { const r = rng((z.seed * 1e6) | 0), cop = z.v === 5, s = r.range(0.72, 1), w = r.range(-0.015, 0.03), t = cop ? [0.1, 0.13, 0.2] : r.pick(TOPS); c = new Float32Array([(0.25 + w) * s, 0.285 * s, (0.2 - w) * s, ...t, ...(cop ? [0.05, 0.06, 0.085] : r.pick(BOTS)), 0.05, 0.043, 0.036, ...r.pick(HAIRS), 0.045, 0.052, 0.075, ...r.pick(INNERS)]); if (zcols.size > 400) zcols.clear(); zcols.set(z.seed, c); } return c; }
