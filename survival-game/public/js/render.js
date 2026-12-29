// WebGL2 렌더러: 해/달 그림자, 손전등 그림자, 시야, 안개, 후처리.
import { clamp, lerp, smooth, perspective, ortho, lookAt, mul, invert, trs, xf, ident, rng } from './util.js';
import { buildHuman, pose, handMatrix, NB } from './human.js';
import { buildWorldMeshes, doorMesh, boardMesh, itemMesh, HELD, STRIDE } from './mesh.js';
import { VS_WORLD, VS_SKIN, VS_FLAT, VS_POST, FS_DEPTH, FS_MAIN, FS_FLAT, FS_POST } from './shaders.js';

const SIGNS = [['행복편의점', '#1d5a46', '#e8e2cf'], ['온누리약국', '#e3dfd2', '#1f6b3a'], ['할매국밥', '#6b1f17', '#eadfb8'], ['마지막동 파출소', '#1e3358', '#e6e6e0'], ['튼튼철물', '#c08a1e', '#1c1a18'], ['제2 물류창고', '#3a4247', '#d8d4c8'], ['24시마트', '#7a2320', '#f0e8d0'], ['', '#222', '#222']];
const VARIANTS = [
  { hair: 'short' }, { hair: 'short', hood: 1, bulk: 1.05 }, { hair: 'long', bulk: 0.88 }, { hair: 'bald', bulk: 1.25, short: 1 }, { hair: 'short', short: 1 }, { hair: 'cap', vest: 1 }, { hair: 'long', coat: 1, bulk: 0.92 },
];
export const NVAR = VARIANTS.length;
const QUALITY = { low: { sun: 1024, fl: 512, msaa: 0, dpr: 1 }, mid: { sun: 1536, fl: 1024, msaa: 2, dpr: 1.5 }, high: { sun: 2048, fl: 1024, msaa: 4, dpr: 2 } };

export class Renderer {
  constructor(canvas, quality) {
    this.cv = canvas;
    const gl = (this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' }));
    if (!gl) throw new Error('WebGL2');
    this.q = { ...QUALITY[quality] }; this.scale = 1;
    this.prog = { world: this.program(VS_WORLD, FS_MAIN), skin: this.program(VS_SKIN, FS_MAIN), dworld: this.program(VS_WORLD, FS_DEPTH), dskin: this.program(VS_SKIN, FS_DEPTH), flat: this.program(VS_FLAT, FS_FLAT), post: this.program(VS_POST, FS_POST) };
    this.noise = this.noiseTex(); this.sign = this.signTex();
    this.vis = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.vis); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, 256, 1, 0, gl.RED, gl.FLOAT, null); this.texp(gl.LINEAR, gl.LINEAR, gl.REPEAT, gl.CLAMP_TO_EDGE);
    this.visData = new Float32Array(256);
    this.sunMap = this.depthMap(this.q.sun); this.flashMap = this.depthMap(this.q.fl);
    this.zoom = 1; this.cam = { x: 0, y: 0 }; this.shake = 0; this.pool = []; this.reveal = new Map();
    this.dyn = this.dynBuf(8); this.decal = { ...this.staticVao(new Float32Array(0)), n: 0, ver: -1 };
    this.emptyVao = gl.createVertexArray();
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
  signTex() {
    const gl = this.gl, c = document.createElement('canvas'); c.width = 768; c.height = 1024; const x = c.getContext('2d');
    SIGNS.forEach(([t, bg, fg], i) => { x.fillStyle = bg; x.fillRect(0, i * 128, 768, 128); x.fillStyle = fg; x.font = '900 92px "Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, 384, i * 128 + 68, 700); x.strokeStyle = '#0004'; x.lineWidth = 8; x.strokeRect(4, i * 128 + 4, 760, 120); });
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); this.texp(gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, gl.CLAMP_TO_EDGE); return t;
  }
  depthMap(s) {
    const gl = this.gl, t = gl.createTexture(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, s, s); this.texp(gl.LINEAR, gl.LINEAR, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); return { t, f, s };
  }
  /** 정점을 44바이트에서 24바이트로 줄여 올린다 */
  staticVao(v) {
    const gl = this.gl, n = v.length / STRIDE, buf = new ArrayBuffer(n * 24), f = new Float32Array(buf), b = new Int8Array(buf), u = new Uint8Array(buf);
    for (let i = 0; i < n; i++) {
      const s = i * STRIDE, d = i * 24; f[i * 6] = v[s]; f[i * 6 + 1] = v[s + 1]; f[i * 6 + 2] = v[s + 2];
      const l = Math.hypot(v[s + 3], v[s + 4], v[s + 5]) || 1; for (let k = 0; k < 3; k++) { b[d + 12 + k] = (v[s + 3 + k] / l) * 127; u[d + 16 + k] = clamp(v[s + 6 + k], 0, 1) * 255 + 0.5; }
      u[d + 20] = v[s + 9]; u[d + 21] = v[s + 10] * 255;
    }
    const vao = gl.createVertexArray(), vb = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, buf, gl.STATIC_DRAW);
    for (let i = 0; i < 4; i++) gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.vertexAttribPointer(1, 3, gl.BYTE, true, 24, 12); gl.vertexAttribPointer(2, 3, gl.UNSIGNED_BYTE, true, 24, 16); gl.vertexAttribPointer(3, 2, gl.UNSIGNED_BYTE, false, 24, 20);
    gl.bindVertexArray(null); return { vao, vb, n };
  }
  dynBuf(floats) { const gl = this.gl, vao = gl.createVertexArray(), vb = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); for (const [i, n, o] of [[0, 3, 0], [1, 4, 12], [2, 1, 28]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, floats * 4, o); } gl.bindVertexArray(null); return { vao, vb }; }
  humanVao(v) {
    const gl = this.gl, { verts, idx } = buildHuman(v), vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    for (const [i, n, o] of [[0, 3, 0], [1, 3, 12], [2, 1, 24], [3, 4, 28], [4, 4, 44]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 60, o); }
    gl.bindVertexArray(null); return { vao, n: idx.length };
  }
  /** 무거운 준비를 나눠서 진행하며 진행률을 알린다 */
  async load(world, progress) {
    const wait = () => new Promise((r) => setTimeout(r)); this.humans = [];
    for (let i = 0; i < VARIANTS.length; i++) { this.humans.push(this.humanVao(VARIANTS[i])); progress((i + 1) / (VARIANTS.length + 3)); await wait(); }
    const m = buildWorldMeshes(world); progress(0.85); await wait();
    this.ground = this.staticVao(m.ground.v); this.chunks = m.chunks.map((c) => ({ x: c.x, y: c.y, ...this.staticVao(c.m.v), grass: this.staticVao(c.g.v) }));
    this.bmesh = m.buildings.map((b) => ({ walls: this.staticVao(b.walls.v), roof: this.staticVao(b.roof.v) }));
    this.door = this.staticVao(doorMesh().v); this.board = this.staticVao(boardMesh().v); this.items = { pack: this.staticVao(itemMesh('pack').v) }; for (const id of HELD) this.items[id] = this.staticVao(itemMesh(id).v);
    progress(1);
  }
  resize(w, h) {
    const dpr = Math.min(window.devicePixelRatio || 1, this.q.dpr) * this.scale, W = Math.max(2, Math.round(w * dpr)), H = Math.max(2, Math.round(h * dpr));
    this.cssW = w; this.cssH = h; if (this.w === W && this.h === H) return;
    const gl = this.gl; this.w = this.cv.width = W; this.h = this.cv.height = H;
    if (this.fb) { gl.deleteFramebuffer(this.fb); gl.deleteFramebuffer(this.fbTex); gl.deleteTexture(this.tex); gl.deleteRenderbuffer(this.rbC); gl.deleteRenderbuffer(this.rbD); }
    this.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(W, H))) + 1, gl.RGBA8, W, H); this.texp(gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, gl.CLAMP_TO_EDGE);
    this.fbTex = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbTex); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex, 0);
    this.fb = gl.createFramebuffer(); this.rbC = gl.createRenderbuffer(); this.rbD = gl.createRenderbuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb);
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.rbC); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.q.msaa, gl.RGBA8, W, H); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, this.rbC);
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.rbD); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.q.msaa, gl.DEPTH_COMPONENT24, W, H); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.rbD);
  }
  camera(x, y, dt) {
    const c = this.cam; const k = dt < 0 ? 1 : 1 - Math.exp(-dt * 9); c.x += (x - c.x) * k; c.y += (y - c.y) * k;
    this.shake = Math.max(0, this.shake - dt * 2.4); const s = this.shake * this.shake * 0.22, t = performance.now() / 1000;
    const tx = c.x + Math.sin(t * 61) * s, ty = c.y + Math.cos(t * 53) * s, asp = this.w / this.h, fov = 0.5;
    // 세로 화면에서도 가로 10m 정도는 보이게 거리를 맞춘다
    const need = Math.max(11.2, 9 / asp) / this.zoom, d = need / (2 * Math.tan(fov / 2)), el = 0.82;
    this.eye = [tx + Math.cos(el) * d * 0.7071, ty + Math.cos(el) * d * 0.7071, Math.sin(el) * d + 0.8];
    this.vp = mul(perspective(fov, asp, Math.max(1, d - 16), d + 60), lookAt(this.eye, [tx, ty, 0.8])); this.ivp = invert(this.vp); this.ext = ((need * asp) / 2 + need * 0.85) * 0.71 + 2.5;
  }
  project(x, y, z) { const p = xf(this.vp, x, y, z); return { x: (p[0] / p[3] * 0.5 + 0.5) * this.cssW, y: (0.5 - p[1] / p[3] * 0.5) * this.cssH, w: p[3] }; }
  /** 화면 좌표 → 높이 z 평면의 월드 좌표 */
  pick(sx, sy, z = 1) { const nx = (sx / this.cssW) * 2 - 1, ny = 1 - (sy / this.cssH) * 2, a = xf(this.ivp, nx, ny, -1), b = xf(this.ivp, nx, ny, 1); for (const v of [a, b]) for (let i = 0; i < 3; i++) v[i] /= v[3]; const t = (z - a[2]) / (b[2] - a[2]); return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t }; }

  // ── 그리기 ──
  /** 화면에 나올 인물과 소품을 모은다 */
  collect(g, dt) {
    const chars = [], models = [], p = g.p, near = (x, y, r) => Math.abs(x - this.cam.x) < r && Math.abs(y - this.cam.y) < r, R = 15 / this.zoom + 4;
    let pi = 0; const bones = () => (this.pool[pi++] ??= Array.from({ length: NB }, () => new Float32Array(16)));
    const inB = (x, y) => g.world.buildingAt(x, y);
    const add = (c, o) => { const b = pose(c, bones()); chars.push({ bones: b, flat: null, ...o, indoor: inB(c.x, c.y) >= 0 ? 1 : 0, x: c.x, y: c.y }); return b; };
    // 플레이어
    const w = g.weaponDef(), gun = w.kind === 'gun', fl = p.flash, sw = p.swing;
    this.pb = add({ x: p.x, y: p.y, z: this.floorZ(g, p.x, p.y), a: p.a, phase: p.phase, speed: p.speed, time: g.now, weapon: p.weapon ? w.kind : null, two: w.two, flash: fl, aim: p.aiming || p.recoil > 0, recoil: p.recoil, swing: sw ? sw.t / sw.T : -1, stab: p.weapon?.id === 'spear' || p.weapon?.id === 'knife', reload: p.reload > 0, shove: p.shoveT > 0 ? 1 - p.shoveT / 0.4 : 0, crouch: p.crouchA, act: !!p.act, hurt: p.hurtT, fall: p.fall, fallDir: -1, seed: 0.3 },
      { v: 0, colors: PLAYER_COL, blood: p.hp < 60 ? 0.02 + (60 - p.hp) / 400 : 0, hit: p.hurtT * 0.4, fade: 1, player: true });
    if (p.weapon && this.items[p.weapon.id]) models.push({ m: this.items[p.weapon.id], mat: handMatrix(this.pb, gun, false), own: true });
    if (fl) models.push({ m: this.items.flashlight, mat: handMatrix(this.pb, false, true), own: true });
    // 좀비
    for (const z of g.zombies) {
      const hidden = inB(z.x, z.y); const roofed = hidden >= 0 && hidden !== g.inB;
      const seen = Math.hypot(z.x - p.x, z.y - p.y) < 1.6 || (!roofed && g.canSee(z.x, z.y)) || g.reveal;
      z.vis = clamp((z.vis ?? 0) + (seen ? dt * 5 : -dt * 2.2), 0, 1); if (z.vis <= 0.01 || !near(z.x, z.y, R)) continue;
      add({ zombie: true, x: z.x, y: z.y, z: this.floorZ(g, z.x, z.y), a: z.a, phase: z.phase, speed: z.speed, time: g.now, alert: z.st === 'chase' || z.st === 'bash', atk: z.atkT > 0 ? 1 - z.atkT / z.atkW : 0, hurt: z.stun > 0 ? Math.min(1, z.stun * 3) : 0, seed: z.seed, scale: z.k === 'brute' ? 1.22 : 0 }, { v: z.v, colors: zcol(z), blood: 0.12 + (z.seed * 7 % 1) * 0.55, hit: z.hit, fade: z.vis });
    }
    for (const c of g.corpses) { if (!near(c.x, c.y, R) || (inB(c.x, c.y) >= 0 && inB(c.x, c.y) !== g.inB)) continue; add({ zombie: true, x: c.x, y: c.y, z: this.floorZ(g, c.x, c.y), a: c.a, phase: 0, speed: 0, time: 0, atk: 0, hurt: 0, seed: c.seed, fall: Math.min(1, (g.now - c.t) / 0.55), fallDir: c.dir, scale: c.k === 'brute' ? 1.22 : 0 }, { v: c.v, colors: zcol(c), blood: 0.75, hit: 0, fade: 1 }); }
    for (const d of g.drops) if (near(d.x, d.y, R)) { const held = this.items[d.it.id], z = this.floorZ(g, d.x, d.y); models.push({ m: held ?? this.items.pack, mat: held ? trs(d.x, d.y, z + 0.05, Math.PI / 2, 0, d.x * 7) : trs(d.x, d.y, z, 0, 0, d.x * 7), hit: 0.1 + 0.08 * Math.sin(g.now * 4) }); }
    for (const e of g.events) if (e.box && near(e.x, e.y, R)) models.push({ m: this.items.cache, mat: trs(e.x, e.y, 0, 0, 0, 0), hit: e.box.searched ? 0 : 0.06 + 0.05 * Math.sin(g.now * 3) });
    // 문과 바리케이드
    for (const d of g.world.doors) {
      if (!near(d.cx, d.cy, R + 2) || d.broken) continue;
      const tgt = d.open ? 1 : 0; d.swing += clamp(tgt - d.swing, -dt * 5, dt * 5); d.shake = Math.max(0, d.shake - dt * 4);
      const jit = d.shake ? Math.sin(g.now * 70) * d.shake * 0.05 : 0, base = d.d === 'h' ? 0 : Math.PI / 2, out = d.d === 'h' ? [0, jit] : [jit, 0], inn = inB(d.cx - 0.5, d.cy - 0.5) >= 0 && inB(d.cx, d.cy) >= 0;
      models.push({ m: this.door, mat: trs(d.x + out[0], d.y + out[1], 0, 0, 0, base + d.swing * 1.45), b: d.b, crack: Math.max(0, 1 - d.hp / (d.ext ? 110 : 60)), indoor: inn ? 1 : 0.4 });
      for (let i = 0; i < d.boards; i++) { const s = [0.55, 1.05, 1.5, 0.85][i], crack = i === d.boards - 1 ? g.boardStage(d) / 3 : 0; for (const o of [-0.075, 0.075]) models.push({ m: this.board, mat: trs(d.cx + (d.d === 'h' ? 0 : o) + out[0], d.cy + (d.d === 'h' ? o : 0) + out[1], s + 0.06, 0, [0.07, -0.1, 0.05, 0.16][i], base), b: d.b, crack, indoor: 0.5, hit: d.shake * 0.12 }); }
    }
    return { chars, models };
  }
  floorZ(g, x, y) { const w = g.world; if (w.buildingAt(x, y) >= 0) return 0.06; return w.isRoad(x, y) ? 0.012 : 0; }

  frame(g, dt) {
    const gl = this.gl, p = g.p, P = this.prog, L = g.light();
    const look = p.dead ? 0 : p.aiming ? 1.8 : 0.9; this.camera(p.x + Math.cos(p.a) * look, p.y + Math.sin(p.a) * look, dt);
    // 시야: 각도별 도달 거리
    for (let i = 0; i < 256; i++) { const a = ((i + 0.5) / 256 - 0.5) * Math.PI * 2; this.visData[i] = g.world.ray(p.x, p.y, Math.cos(a), Math.sin(a), 30); }
    gl.bindTexture(gl.TEXTURE_2D, this.vis); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, 1, gl.RED, gl.FLOAT, this.visData);
    const { chars, models } = this.collect(g, dt), R = 15 / this.zoom, E = this.ext + 3;
    const boxes = this.bmesh.map((m, i) => ({ m, b: g.world.buildings[i], i })).filter(({ b }) => b.x - E < this.cam.x && b.x + b.w + E > this.cam.x && b.y - E < this.cam.y && b.y + b.h + E > this.cam.y);
    for (const { i } of boxes) { const t = i === g.inB || i === g.peekB ? 1 : 0, v = this.reveal.get(i) ?? t; this.reveal.set(i, clamp(v + clamp(t - v, -dt * 4, dt * 4), 0, 1)); }
    const chunks = this.chunks.filter((c) => Math.abs(c.x - this.cam.x) < E + 10 && Math.abs(c.y - this.cam.y) < E + 10);

    // 그림자 지도
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    const depthPass = (map, vp, near, skipOwn) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, map.f); gl.viewport(0, 0, map.s, map.s); gl.clear(gl.DEPTH_BUFFER_BIT);
      let u = P.dworld.u; gl.useProgram(P.dworld.p); gl.uniformMatrix4fv(u.uVP, false, vp); gl.uniformMatrix4fv(u.uModel, false, I);
      for (const c of chunks) if (Math.hypot(c.x - p.x, c.y - p.y) < near + 14) this.draw(c);
      for (const { m, b } of boxes) if (Math.hypot(b.x + b.w / 2 - p.x, b.y + b.h / 2 - p.y) < near + 9) { this.draw(m.walls); this.draw(m.roof); }
      for (const m of models) if (!(skipOwn && m.own)) { gl.uniformMatrix4fv(u.uModel, false, m.mat); this.draw(m.m); }
      u = P.dskin.u; gl.useProgram(P.dskin.p); gl.uniformMatrix4fv(u.uVP, false, vp);
      for (const c of chars) { if (skipOwn && c.player) continue; c.flat ??= flatten(c.bones); gl.uniformMatrix4fv(u.uBones, false, c.flat); const h = this.humans[c.v]; gl.bindVertexArray(h.vao); gl.drawElements(gl.TRIANGLES, h.n, gl.UNSIGNED_SHORT, 0); }
    };
    const sr = Math.min(24, R + 5), texel = (2 * sr) / this.sunMap.s, sx = Math.round(this.cam.x / texel) * texel, sy = Math.round(this.cam.y / texel) * texel;
    const sunVP = mul(ortho(sr, sr, 1, 90), lookAt([sx + L.dir[0] * 45, sy + L.dir[1] * 45, L.dir[2] * 45], [sx, sy, 0]));
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2); depthPass(this.sunMap, sunVP, R + 6, false);
    const lit = p.flash && p.batt > 0, fa = p.a, fpos = [p.x + Math.cos(fa) * 0.42 - Math.sin(fa) * 0.16, p.y + Math.sin(fa) * 0.42 + Math.cos(fa) * 0.16, 1.32 - p.crouchA * 0.3], fdir = [Math.cos(fa) * 0.993, Math.sin(fa) * 0.993, -0.115];
    const flashVP = mul(perspective(1.25, 1, 0.12, 20), lookAt(fpos, [fpos[0] + fdir[0], fpos[1] + fdir[1], fpos[2] + fdir[2]]));
    if (lit) depthPass(this.flashMap, flashVP, 18, true);
    gl.disable(gl.POLYGON_OFFSET_FILL);

    // 본 장면
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.viewport(0, 0, this.w, this.h); const f = L.fogCol; gl.clearColor(f[0] ** 0.45, f[1] ** 0.45, f[2] ** 0.45, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    [[this.noise, 0], [this.sign, 1], [this.vis, 2], [this.sunMap.t, 3], [this.flashMap.t, 4]].forEach(([t, i]) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); }); gl.activeTexture(gl.TEXTURE0);
    const flick = p.batt < 12 ? (Math.sin(g.now * 31) * Math.sin(g.now * 17) > -0.2 ? 1 : 0.35) : 1, s = this.project(p.x, p.y, 0.95), depth = s.w, px = this.w / this.cssW;
    const pl = new Float32Array(24), pc = new Float32Array(18); g.lights().slice(0, 6).forEach((l, i) => { pl.set([l.x, l.y, l.z, l.r], i * 4); pc.set(l.c, i * 3); });
    const common = (pr) => {
      const u = pr.u; gl.useProgram(pr.p); gl.uniformMatrix4fv(u.uVP, false, this.vp); gl.uniformMatrix4fv(u.uSunVP, false, sunVP); gl.uniformMatrix4fv(u.uFlashVP, false, flashVP);
      gl.uniform1i(u.uNoise, 0); gl.uniform1i(u.uSign, 1); gl.uniform1i(u.uVis, 2); gl.uniform1i(u.uSunMap, 3); gl.uniform1i(u.uFlashMap, 4);
      gl.uniform3fv(u.uEye, this.eye); gl.uniform3fv(u.uSunDir, L.dir); gl.uniform3fv(u.uSunCol, L.sun); gl.uniform3fv(u.uAmb, L.amb); gl.uniform3fv(u.uAmbIn, L.ambIn); gl.uniform3fv(u.uFlashPos, fpos); gl.uniform3fv(u.uFlashDir, fdir); gl.uniform3f(u.uPlayer, p.x, p.y, 0); gl.uniform3fv(u.uFogCol, L.fogCol);
      gl.uniform1f(u.uFlashI, lit ? 2.5 * flick : 0); gl.uniform1f(u.uTime, g.now % 3600); gl.uniform1f(u.uFog, L.fog); gl.uniform1f(u.uWet, g.rain); gl.uniform1f(u.uViewR, L.viewR); gl.uniform4fv(u.uPL, pl); gl.uniform3fv(u.uPC, pc);
      gl.uniform4f(u.uXray, s.x * px, (this.cssH - s.y) * px, this.h * 0.095 * Math.max(1, (12.5 * this.w) / (this.h * 9.6) < 1 ? 0.8 : 1), depth);
      gl.uniform1f(u.uReveal, 0); gl.uniform1f(u.uFade, 1); gl.uniform1f(u.uBlood, 0); gl.uniform1f(u.uHit, 0); gl.uniform1f(u.uCrack, 0);
    };
    common(P.world); let u = P.world.u;
    gl.uniformMatrix4fv(u.uModel, false, I); gl.uniform1i(u.uKind, 0); this.draw(this.ground); for (const c of chunks) { this.draw(c); this.draw(c.grass); }
    gl.uniform1i(u.uKind, 1); for (const { m, i } of boxes) { gl.uniform1f(u.uReveal, this.reveal.get(i)); this.draw(m.walls); }
    gl.uniform1i(u.uKind, 2); for (const { m, i } of boxes) { const v = this.reveal.get(i); if (v >= 1) continue; gl.uniform1f(u.uReveal, v); this.draw(m.roof); }
    for (const m of models) { const wall = m.b !== undefined; gl.uniform1i(u.uKind, wall ? 1 : 4); gl.uniform1f(u.uReveal, wall ? this.reveal.get(m.b) ?? 0 : 0); gl.uniform1f(u.uHit, m.hit ?? 0); gl.uniform1f(u.uCrack, m.crack ?? 0); gl.uniformMatrix4fv(u.uModel, false, m.mat); this.draw(m.m); }
    gl.uniform1f(u.uHit, 0); gl.uniform1f(u.uCrack, 0);
    // 핏자국
    if (this.decal.ver !== g.decalVer) this.uploadDecals(g);
    if (this.decal.n) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.uniform1i(u.uKind, 5); gl.uniform1f(u.uReveal, 0); this.drawDecals(u); gl.depthMask(true); gl.disable(gl.BLEND); }
    common(P.skin); u = P.skin.u; gl.uniform1i(u.uKind, 3);
    for (const c of chars) { c.flat ??= flatten(c.bones); gl.uniformMatrix4fv(u.uBones, false, c.flat); gl.uniform3fv(u.uColors, c.colors); gl.uniform1f(u.uBlood, c.blood); gl.uniform1f(u.uHit, c.hit); gl.uniform1f(u.uFade, c.fade); gl.uniform1f(u.uIndoor, c.indoor); const h = this.humans[c.v]; gl.bindVertexArray(h.vao); gl.drawElements(gl.TRIANGLES, h.n, gl.UNSIGNED_SHORT, 0); }
    this.effects(g, L, lit ? fpos : null, fa, flick);

    // 후처리
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.fbTex); gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.w, this.h); gl.disable(gl.DEPTH_TEST); gl.useProgram(P.post.p); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.generateMipmap(gl.TEXTURE_2D);
    u = P.post.u; gl.uniform1i(u.uTex, 0); gl.uniform1f(u.uTime, g.now % 60); gl.uniform1f(u.uNight, L.night); gl.uniform1f(u.uHurt, clamp(p.hurtT * 0.9 + (p.hp < 30 ? (30 - p.hp) / 60 * (0.7 + 0.3 * Math.sin(g.now * 4)) : 0), 0, 1)); gl.uniform1f(u.uTired, g.tunnel()); gl.uniform1f(u.uLow, clamp((35 - p.hp) / 35, 0, 1)); gl.uniform1f(u.uFadeK, g.fade); gl.uniform1f(u.uAsp, this.w / this.h);
    gl.bindVertexArray(this.emptyVao); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null);
  }
  draw(m) { if (!m.n) return; this.gl.bindVertexArray(m.vao); this.gl.drawArrays(this.gl.TRIANGLES, 0, m.n); }
  uploadDecals(g) { this.decal.ver = g.decalVer; this.decal.list = g.decals; this.decal.n = g.decals.length; if (!this.dq) { const v = []; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) v.push(x, y, 0, 0, 0, 1, 0, 0, 0, 0, 0); this.dq = this.staticVao(new Float32Array(v)); } }
  drawDecals(u) {
    const gl = this.gl; gl.bindVertexArray(this.dq.vao); gl.disableVertexAttribArray(2); gl.disableVertexAttribArray(3); gl.vertexAttrib2f(3, 0, 0); const R = 15 / this.zoom + 2;
    for (const d of this.decal.list) { if (Math.abs(d.x - this.cam.x) > R || Math.abs(d.y - this.cam.y) > R) continue; const m = trs(d.x, d.y, d.z + 0.012, 0, 0, d.a); for (let i = 0; i < 2; i++) for (let k = 0; k < 3; k++) m[i * 4 + k] *= d.s; gl.vertexAttrib3f(2, d.a % 1, (d.a * 3.7) % 1, d.o); gl.uniformMatrix4fv(u.uModel, false, m); gl.drawArrays(gl.TRIANGLES, 0, 6); }
    gl.enableVertexAttribArray(2); gl.enableVertexAttribArray(3);
  }
  /** 입자, 손전등 빛줄기, 소음 링, 비 */
  effects(g, L, fpos, fa, flick) {
    const gl = this.gl, P = this.prog.flat, tri = [], pts = [], add = [], V = (a, x, y, z, r, gg, b, al, s = 0) => a.push(x, y, z, r, gg, b, al, s);
    // 소음 링: 반경은 좀비가 듣는 반경 그대로
    for (const r of g.rings) { const k = 1 - r.t / 0.35, R = r.r * (1 - 0.12 * k), n = Math.max(24, Math.round(R * 7)), w = 0.05 + R * 0.007, al = k * r.o; for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832, q = (an, rr, z = 0.09) => [r.x + Math.cos(an) * rr, r.y + Math.sin(an) * rr, z]; const c = r.hot ? [1, 0.45, 0.25] : [0.75, 0.82, 0.85]; for (const v of [q(a, R - w), q(b, R - w), q(b, R), q(a, R - w), q(b, R), q(a, R)]) V(tri, ...v, ...c, al); } }
    if (fpos) { const n = 20, rad = 10; for (let i = 0; i < n; i++) { const e = (t) => { const a = fa + (t / n - 0.5) * 0.74, d = Math.min(rad, g.world.ray(fpos[0], fpos[1], Math.cos(a), Math.sin(a), rad)), k = 1 - Math.abs(t / n - 0.5) * 2; return [fpos[0] + Math.cos(a) * d, fpos[1] + Math.sin(a) * d, fpos[2] - 0.12 * d * 0.9, (1 - d / rad) * 0.1 * k, k]; }; const a = e(i), b = e(i + 1), st = (0.05 + L.fog * 0.16) * L.night * flick; V(add, ...fpos, 1, 0.92, 0.75, st * (a[4] + b[4]) / 2); V(add, a[0], a[1], a[2], 1, 0.92, 0.75, a[3] * st); V(add, b[0], b[1], b[2], 1, 0.92, 0.75, b[3] * st); } }
    for (const q of g.parts) { const k = q.t / q.T; V(pts, q.x, q.y, q.z, q.c[0], q.c[1], q.c[2], q.o * (q.grow ? (1 - k) * Math.min(1, k * 5) : 1 - k * k), q.s * (1 + (q.grow ?? 0) * k)); }
    if (g.rain > 0.05 && g.inB < 0) for (let i = 0, n = 260 * g.rain; i < n; i++) { const x = this.cam.x + ((i * 7.31 + 3) % 22) - 11, y = this.cam.y + ((i * 4.77) % 22) - 11, z = 8 - ((g.now * 13 + i * 1.73) % 8), c = 0.35 * (0.4 + (1 - L.night) * 0.6), w = 0.008; V(tri, x - w, y + w, z, c, c, c * 1.1, 0.35); V(tri, x + w, y - w, z, c, c, c * 1.1, 0.35); V(tri, x + 0.03, y, z + 0.5, c, c, c * 1.1, 0); }
    gl.useProgram(P.p); gl.uniformMatrix4fv(P.u.uVP, false, this.vp); gl.uniform1f(P.u.uPx, this.h / (2 * Math.tan(0.25))); gl.enable(gl.BLEND); gl.depthMask(false); gl.bindVertexArray(this.dyn.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.dyn.vb);
    const run = (a, mode, pt, dst) => { if (!a.length) return; gl.blendFunc(gl.SRC_ALPHA, dst); gl.uniform1i(P.u.uPt, pt); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(a), gl.STREAM_DRAW); gl.drawArrays(mode, 0, a.length / 8); };
    run(tri, gl.TRIANGLES, 0, gl.ONE_MINUS_SRC_ALPHA); run(pts, gl.POINTS, 1, gl.ONE_MINUS_SRC_ALPHA); run(add, gl.TRIANGLES, 0, gl.ONE); gl.depthMask(true); gl.disable(gl.BLEND);
  }
}
const I = ident();
const flatten = (b) => { const f = new Float32Array(NB * 16); b.forEach((m, i) => f.set(m, i * 16)); return f; };
const PLAYER_COL = new Float32Array([0.5, 0.34, 0.25, 0.2, 0.23, 0.17, 0.1, 0.115, 0.15, 0.07, 0.05, 0.04, 0.035, 0.028, 0.022, 0.2, 0.2, 0.2]);
const TOPS = [[0.26, 0.24, 0.21], [0.13, 0.16, 0.21], [0.27, 0.11, 0.09], [0.16, 0.19, 0.13], [0.34, 0.32, 0.27], [0.1, 0.1, 0.11], [0.28, 0.22, 0.13]], BOTS = [[0.1, 0.12, 0.17], [0.13, 0.115, 0.09], [0.07, 0.07, 0.075], [0.17, 0.15, 0.11]], HAIRS = [[0.03, 0.025, 0.02], [0.09, 0.06, 0.035], [0.17, 0.16, 0.15]];
const zcols = new Map();
function zcol(z) { let c = zcols.get(z.seed); if (!c) { const r = rng((z.seed * 1e6) | 0), cop = z.v === 5, s = r.range(0.85, 1.1), t = cop ? [0.13, 0.17, 0.25] : r.pick(TOPS); c = new Float32Array([0.31 * s, 0.33 * s, 0.25 * s, ...t, ...(cop ? [0.06, 0.07, 0.1] : r.pick(BOTS)), 0.05, 0.045, 0.04, ...r.pick(HAIRS), 0.05, 0.06, 0.09]); if (zcols.size > 400) zcols.clear(); zcols.set(z.seed, c); } return c; }
