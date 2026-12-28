// Three.js 렌더러. 주방은 3D로, 이름·진행 막대·말풍선은 위에 겹친 2D 캔버스에 또렷하게 그린다.
import {
  BufferGeometry, CanvasTexture, Color, DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, Scene,
  Vector3, WebGLRenderer, type MeshPhongMaterial,
} from 'three';
import { CHOP, COLS, ROWS, STAGES, matchCook } from '../shared/data.ts';
import { CS, isTool, type GameEvent, type Item, type Station } from '../shared/game.ts';
import { Chef, LOOK } from './chef3d.ts';
import { food3d, knifeModel, panModel, potModel } from './foods.ts';
import { Particles } from './fx.ts';
import { clay, model } from './geo.ts';
import { badge as toolBadge, icon } from './icons.ts';
import { FLASH, Juice, isMine, reactTo, squash } from './juice.ts';
import { TOP, boxFill, buildKitchen, type Kitchen } from './kitchen.ts';
import { Quality, TIERS, firstTier } from './quality.ts';
import type { GameView, ViewPlayer } from './view.ts';

export const modelKey = (it: Item) => (it.k === 'i' ? it.id : it.k === 'd' ? `dirty:${Math.min(5, it.n)}` : `plate:${it.c.join(',')}`);

/** 스테이션 하나의 움직이는 부분. 내용이 바뀔 때만 모델을 갈아 끼우고 메시는 계속 재사용한다 */
interface Slot { main: Mesh; sub: Mesh | null; tool: Mesh | null; knife: Mesh | null; item: Item | null | undefined; c: string[] | null; cs: number; n: number; pop: number; amp: number; flash: number; base: number }
interface Floater { x: number; y: number; h: number; t: number; text: string; col: string; size: number }
interface PingMark { x: number; y: number; t: number; k: number; p: number }

const TILT = 0.95; // 카메라 내려다보는 각(라디안, 약 54도)
const CUT = new Set(Object.values(CHOP));

export class Renderer3D {
  names: string[] = [];
  private gl: WebGLRenderer; private ui: HTMLCanvasElement; private g: CanvasRenderingContext2D;
  private scene = new Scene(); private cam = new PerspectiveCamera(16, 1, 4, 120);
  private hemi = new HemisphereLight(); private sun = new DirectionalLight();
  private mat: MeshPhongMaterial = clay(); private burnt: MeshPhongMaterial = clay('#453a3a'); private blobMat: MeshBasicMaterial;
  private white = new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.92 }); // 번쩍이는 순간에만 갈아 끼운다
  private kitchen: Kitchen | null = null; private slots: Slot[] = []; private dyn = new Group();
  private chefs: Chef[]; private fx = new Particles();
  private target: Mesh; private glow: Mesh;
  private serveArrows: Mesh[] = [];
  private stage = -1; private built = false;
  private W = 0; private H = 0; private T = 50; private rect = { x: 0, y: 0, w: 0, h: 0 }; private fitH = 0;
  private dpr = 1; private uiDpr = 1;
  private t = 0; private acc = 0; private intro = 0;
  private juice = new Juice(); private view: GameView | null = null; private work = -1;
  private floats: Floater[] = []; private pings: PingMark[] = [];
  private p3 = new Vector3(); private last = 0;
  quality: Quality;

  /** WebGL2를 쓸 수 없으면 예외를 던진다 */
  constructor(cv: HTMLCanvasElement, ui: HTMLCanvasElement, tier = firstTier(navigator as { deviceMemory?: number })) {
    this.gl = new WebGLRenderer({ canvas: cv, antialias: tier < 3, alpha: false, stencil: false });
    this.ui = ui; this.g = ui.getContext('2d')!;
    this.quality = new Quality(tier);
    this.gl.shadowMap.enabled = true;
    this.sun.shadow.camera.left = -8.6; this.sun.shadow.camera.right = 8.6; this.sun.shadow.camera.top = 6; this.sun.shadow.camera.bottom = -6; this.sun.shadow.camera.near = 1; this.sun.shadow.camera.far = 32;
    this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.03; this.sun.shadow.radius = 3; this.sun.shadow.intensity = 0.62;
    this.sun.target.position.set(COLS / 2, 0, ROWS / 2);
    const blob = document.createElement('canvas'); blob.width = blob.height = 64;
    const b = blob.getContext('2d')!, q = b.createRadialGradient(32, 32, 4, 32, 32, 31); q.addColorStop(0, 'rgba(50,25,20,.6)'); q.addColorStop(0.6, 'rgba(50,25,20,.34)'); q.addColorStop(1, 'rgba(50,25,20,0)'); b.fillStyle = q; b.fillRect(0, 0, 64, 64);
    this.blobMat = new MeshBasicMaterial({ map: new CanvasTexture(blob), transparent: true, depthWrite: false });
    const blobGeo = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.chefs = LOOK.map((_, i) => { const c = new Chef(i, this.mat, this.blobMat, this.white); c.setBlob(blobGeo); c.root.visible = false; return c; });
    // 지금 누르면 반응할 칸 표시
    this.target = new Mesh(model((g) => { for (const s of [-1, 1]) { g.box('#ffb300', s * 47, 0, 0, 7, 5, 101, 2.4, { glow: 1.5, g: 0 }); g.box('#ffb300', 0, 0, s * 47, 101, 5, 7, 2.4, { glow: 1.5, g: 0 }); } }), this.mat);
    this.glow = new Mesh(new PlaneGeometry(0.92, 0.92).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: '#ffe680', transparent: true, opacity: 0.35, depthWrite: false }));
    this.scene.add(this.hemi, this.sun, this.sun.target, this.dyn, ...this.chefs.map((c) => c.root), this.target, this.glow, this.fx.mesh);
    this.applyTier();
  }
  get lost() { return this.gl.getContext().isContextLost(); }
  get info() { return { calls: this.gl.info.render.calls, triangles: this.gl.info.render.triangles, geometries: this.gl.info.memory.geometries, textures: this.gl.info.memory.textures, tier: this.quality.tier }; }
  dispose() { this.kitchen?.dispose(); this.gl.dispose(); this.g.clearRect(0, 0, this.ui.width, this.ui.height); }

  private applyTier() {
    const q = TIERS[this.quality.tier]!;
    this.fx.scale = q.fx; this.sun.castShadow = q.shadow > 0;
    if (q.shadow && this.sun.shadow.mapSize.x !== q.shadow) { this.sun.shadow.mapSize.set(q.shadow, q.shadow); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
    if (this.W) this.size();
  }
  private size() {
    this.dpr = Math.min(TIERS[this.quality.tier]!.dpr, window.devicePixelRatio || 1);
    this.gl.setPixelRatio(this.dpr); this.gl.setSize(this.W, this.H, false);
  }

  /** fitH: 주방 크기를 맞출 높이. 라운드 중 주소창이 사라져 화면이 조금 커져도 주방이 튀지 않게 따로 받는다 */
  resize(w: number, h: number, fitH: number, hud: number, safe: { l: number; r: number; b: number }) {
    this.W = w; this.H = h; this.fitH = fitH; this.size();
    this.uiDpr = Math.min(2, window.devicePixelRatio || 1);
    this.ui.width = Math.round(w * this.uiDpr); this.ui.height = Math.round(h * this.uiDpr);
    const side = Math.min(84, w * 0.13); // 오른쪽 버튼이 주방을 가리지 않을 여백
    this.rect = { x: safe.l + 4, y: hud, w: w - safe.l - safe.r - 6 - side, h: fitH - hud - safe.b - 4 };
    this.fit();
  }
  /** 주방 전체가 rect 안에 꽉 차도록 카메라 거리와 화면 이동량을 맞춘다 */
  private fit() {
    const { cam, rect: r, W, H, fitH } = this;
    if (!W) return;
    cam.aspect = W / fitH; cam.zoom = 1; cam.clearViewOffset();
    const pts: Vector3[] = [];
    for (const x of [-0.06, COLS + 0.06]) pts.push(new Vector3(x, TOP + 0.12, 0), new Vector3(x, TOP, ROWS + 0.04), new Vector3(x, 0, ROWS + 0.04));
    pts.push(new Vector3(COLS / 2, 1.15, 0.6));
    const at = (d: number) => {
      cam.position.set(COLS / 2, Math.sin(TILT) * d, ROWS / 2 + Math.cos(TILT) * d); cam.lookAt(COLS / 2, 0, ROWS / 2); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      let x0 = 9e9, x1 = -9e9, y0 = 9e9, y1 = -9e9;
      for (const p of pts) { const q = this.p3.copy(p).project(cam), x = (q.x * 0.5 + 0.5) * W, y = (0.5 - q.y * 0.5) * fitH; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      return { x0, x1, y0, y1 };
    };
    let lo = 10, hi = 110;
    for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2, b = at(m); if (b.x1 - b.x0 > r.w || b.y1 - b.y0 > r.h) lo = m; else hi = m; }
    const b = at(hi), wide = b.x1 - b.x0;
    // 왼쪽 여백이 남으면 화면 가운데로, 아니면 버튼을 피해 왼쪽에 붙인다
    const x = Math.max(r.x, Math.min((W - wide) / 2, r.x + r.w - wide)), y = r.y + (r.h - (b.y1 - b.y0)) / 2;
    cam.setViewOffset(W, fitH, b.x0 - x, b.y0 - y, W, H);
    this.T = wide / (COLS + 0.12);
  }

  setStage(stage: number) {
    this.stage = stage; this.built = false; this.view = null; this.work = -1; this.floats = []; this.pings = []; this.fx.clear(); this.intro = 1;
    if (this.kitchen) { this.scene.remove(this.kitchen.group); this.kitchen.dispose(); }
    const k = this.kitchen = buildKitchen(stage, this.mat), l = k.light;
    this.scene.add(k.group); this.scene.background = new Color(STAGES[stage]!.theme.bg);
    this.hemi.color.set(l.sky); this.hemi.groundColor.set(l.ground); this.hemi.intensity = l.amb;
    this.sun.color.set(l.sun); this.sun.intensity = l.pow; this.sun.position.set(COLS / 2 + l.dir[0], l.dir[1], ROWS / 2 + l.dir[2]);
  }
  private build(v: GameView) {
    this.built = true; this.dyn.clear(); this.serveArrows = [];
    const mk = (g?: BufferGeometry) => { const m = new Mesh(g, this.mat); m.castShadow = true; m.receiveShadow = true; this.dyn.add(m); return m; };
    this.slots = v.stations.map((s) => {
      const x = s.x + 0.5, z = s.y + 0.5, base = s.t === 'board' ? 0.555 : s.t === 'pot' ? 0.55 : s.t === 'pan' ? 0.595 : s.t === 'grill' ? 0.655 : s.t === 'sink' ? 0.42 : s.t === 'rack' || s.t === 'return' ? 0.53 : TOP;
      const main = mk(); main.position.set(x, base, z); main.visible = false;
      let sub: Mesh | null = null, tool: Mesh | null = null, knife: Mesh | null = null;
      if (s.t === 'board') { sub = mk(); sub.position.set(x, base, z); sub.visible = false; knife = mk(part('knife')); knife.position.set(x, base, z); }
      if (s.t === 'pot' || s.t === 'pan') { tool = mk(part(s.t)); tool.position.set(x, 0.55, z); }
      if (s.t === 'box') { const f = mk(boxFill(s.box)); f.position.set(x, 0.5, z); }
      if (s.t === 'serve') for (let i = 0; i < 2; i++) { const a = mk(part('arrow')); a.castShadow = false; a.position.set(x, 0.535, z); this.serveArrows.push(a); }
      return { main, sub, tool, knife, item: undefined, c: null, cs: -1, n: -1, pop: 0, amp: 0, flash: 0, base };
    });
  }

  // ---- 이벤트 → 연출 ----
  event(e: GameEvent) {
    const x = e.x ?? 0, z = e.y ?? 0, h = TOP + 0.18, fx = this.fx;
    const say = (text: string, col: string, size: number, up = 0.75) => this.floats.push({ x, y: z, h: up, t: 0, text, col, size });
    const v = this.view, calm = this.juice.calm, slot = this.slots.find((o) => Math.abs(o.main.position.x - x) < 0.5 && Math.abs(o.main.position.z - z) < 0.5);
    const press = (amp: number) => { if (slot) { slot.pop = 1; slot.amp = amp; } }, flash = () => { if (slot && !calm) slot.flash = FLASH; };
    if (v) { this.juice.hit(e.k, isMine(v, e, this.work)); if (!calm) reactTo(v, e, (i, nx, ny, amp, sway) => this.chefs[i]?.react.kick(nx, ny, amp, sway)); }
    switch (e.k) {
      case 'put': fx.burst(5, x, h - 0.12, z, 'puff', ['#ffffff'], 1, 0.3, 0, 0.09, 0.7); break;
      case 'plate': fx.burst(6, x, h, z, 'spark', ['#fff3a8', '#ffffff'], 1.4, 0.5, 0, 0.14); break;
      case 'plated': // 메뉴 하나가 완성된 접시
        fx.burst(12, x, h + 0.1, z, 'spark', ['#ffe066', '#ffffff'], 2.1, 0.6, 0, 0.18); fx.burst(5, x, h, z, 'star', ['#ffd43b', '#ff8fab'], 2.2, 0.7, 6, 0.09);
        if (e.p !== undefined && v?.players[e.p]?.hold?.k === 'p') { if (!calm) this.chefs[e.p]!.flash = FLASH; } else flash();
        break;
      case 'bump': fx.burst(5, x, 0.5, z, 'spark', ['#ffe066', '#ffffff', '#ffb84d'], 2.2, 0.35, 0, 0.13); fx.burst(4, x, 0.35, z, 'puff', ['#ffffff'], 1.3, 0.35, 0, 0.1, 0.6); press(0.14); break;
      case 'chop': press(0.14); fx.burst(5, x, h, z, 'chip', ['#9fdc6a', '#ffd9a0', '#ff9a86'], 1.9, 0.5, 9, 0.045); break;
      case 'chopped': case 'rescued': flash(); if (e.k === 'chopped') fx.burst(7, x, h, z, 'chip', ['#9fdc6a', '#ffd9a0', '#ff9a86'], 2.4, 0.55, 9, 0.05); fx.burst(11, x, h, z, 'spark', ['#ffe066', '#ffffff'], 2, 0.6, 0, 0.17); break;
      case 'sizzle': fx.burst(8, x, h + 0.1, z, 'puff', ['#ffffff'], 0.8, 0.7, -1, 0.15, 0.65); break;
      case 'done': flash(); fx.burst(16, x, h + 0.15, z, 'spark', ['#ffe066', '#ffb84d', '#ffffff'], 2.1, 0.8, 0, 0.2); say('완성!', '#ff9d1c', 0.36, 1.1); break;
      case 'warn': say('타기 직전!', '#ff5a36', 0.34, 1.1); break;
      case 'burnt': fx.burst(14, x, h + 0.1, z, 'puff', ['#3c373c'], 1.1, 1, -1.4, 0.2, 0.7); say('꾹 눌러 살려요', '#5a4b52', 0.3, 1.1); break;
      case 'splash': case 'scrub': fx.burst(6, x, h, z, 'bubble', ['#d9f3ff', '#ffffff'], 1.2, 0.8, -0.6, 0.09); break;
      case 'washed': flash(); fx.burst(10, x, h + 0.1, z, 'spark', ['#bdefff', '#ffffff'], 1.8, 0.7, 0, 0.19); break;
      case 'trash': fx.burst(6, x, h + 0.1, z, 'puff', ['#8a8a8a'], 1.1, 0.4, 0, 0.12, 0.6); break;
      case 'serve':
        if (!calm) fx.add({ x, y: h + 0.15, z, life: 0.16, r: 0.6, kind: 'spark', col: '#ffffff' });
        fx.burst(24, x, h + 0.2, z, 'star', ['#ffd43b', '#ff8fab', '#74d3ff', '#a6e36e'], 3.2, 1.1, 6, 0.12); fx.burst(6, x, h + 0.2, z, 'heart', ['#ff6b8b'], 1.4, 1.2, -0.8, 0.15);
        say(`+${e.v}`, '#ff8a00', 0.6, 1.1); if (e.p !== undefined) this.chefs[e.p]!.cheer = 0.7; break;
      case 'combo': say(`콤보 x${e.v}!`, '#e8447a', 0.42, 1.75); break;
      case 'noorder': fx.burst(4, x, h, z, 'puff', ['#ffffff'], 1, 0.3, 0, 0.1, 0.6); say('아직 낼 수 없어요', '#7a5a4a', 0.3, 1); break;
      case 'ping': this.pings = this.pings.filter((p) => p.p !== e.p); this.pings.push({ x, y: z, t: 0, k: e.v ?? 0, p: e.p ?? 0 }); break;
      case 'dash': fx.burst(7, x, 0.1, z - 0.4, 'puff', ['#ffffff'], 1.1, 0.4, 0, 0.13, 0.7); break;
    }
  }

  // ---- 매 프레임 ----
  /** real: 실제로 흐른 시간. 위치·방향은 real로, 연출은 멈춤·느린 화면이 반영된 dt로 움직인다 */
  draw(v: GameView, real: number) {
    if (v.stage !== this.stage) this.setStage(v.stage);
    if (!this.W || this.lost) return;
    if (!this.built) this.build(v);
    const now = performance.now();
    if (v.phase === 'playing' && !document.hidden && this.quality.feed(now - this.last)) this.applyTier();
    this.last = now;
    this.view = v; this.work = v.players[v.me]?.work ?? -1;
    const { juice } = this, dt = juice.step(real);
    this.t += dt;

    v.stations.forEach((s, i) => {
      const o = this.slots[i]!;
      this.station(v, s, o, dt);
      o.flash = Math.max(0, o.flash - real); o.main.material = o.flash > 0 ? this.white : s.cs === CS.BURNT ? this.burnt : this.mat;
    });
    this.arrows(v);
    this.chefs.forEach((c, i) => {
      const p = v.players[i]; c.root.visible = !!p; if (!p) return;
      const w = p.work >= 0 ? v.stations[p.work] : null;
      c.update(p, i === v.me && v.players.length > 0, p.hold ? modelKey(p.hold) : '', w?.t === 'board', this.t, real, dt);
    });
    this.emit(v, dt); this.fx.update(dt);
    const tg = v.phase === 'playing' && v.target?.act ? v.stations[v.target.i]! : null;
    this.target.visible = this.glow.visible = !!tg;
    if (tg) { const k = 0.5 + Math.sin(this.t * 7) * 0.5, y = tg.t === 'box' ? 0.63 : 0.52; this.target.position.set(tg.x + 0.5, y, tg.y + 0.5); this.target.scale.setScalar(0.97 + k * 0.05); this.glow.position.set(tg.x + 0.5, y - 0.005, tg.y + 0.5); (this.glow.material as MeshBasicMaterial).opacity = 0.18 + k * 0.2; }

    // 시작할 때 살짝 다가가고, 세게 부딪히거나 서빙하면 톡 흔든다
    if (this.intro > 0 || this.cam.zoom !== 1) { this.intro = Math.max(0, this.intro - real * 1.1); const k = this.intro; this.cam.zoom = 1 - k * k * k * 0.16; this.cam.updateProjectionMatrix(); }
    this.scene.position.set(juice.shakeX, juice.shakeY, 0);
    this.gl.render(this.scene, this.cam);
    this.overlay(v, dt, real);
  }

  private station(v: GameView, s: Station, o: Slot, dt: number) {
    o.pop = Math.max(0, o.pop - dt * 3.4);
    // 놓이는 순간 납작해졌다가 튀어 오르며 제 모양으로 돌아온다
    const m = o.main, pop = () => { o.pop = 1; o.amp = 0.28; };
    const shape = (k = 1, w = 1, h = 1) => { const q = squash(o.pop, o.amp); m.scale.set(k * w * (1 + q * 0.6), k * h * (1 - q), k * w * (1 + q * 0.6)); };
    if (isTool(s.t)) {
      if (s.c !== o.c || s.cs !== o.cs) {
        const key = s.c.join(), old = o.c?.join();
        if (key !== old || s.cs !== o.cs) {
          m.visible = s.c.length > 0;
          if (m.visible) {
            const out = s.cs >= CS.COOK ? matchCook(v.stage, s.t, s.c)?.out : undefined;
            m.geometry = food3d(s.t === 'pot' ? `pot:${key}` : s.cs >= CS.DONE && out ? `on:${out}` : `on:${key}`);
            pop();
          }
        }
        o.c = s.c; o.cs = s.cs;
      }
      const cook = s.cs === CS.COOK || s.cs === CS.WARN, w = cook ? Math.sin(this.t * (s.cs === CS.WARN ? 34 : 22) + s.x) : 0;
      if (m.visible) { shape(); m.position.y = o.base + (cook ? Math.abs(w) * 0.014 : 0); }
      if (o.tool) { o.tool.rotation.z = w * 0.018; o.tool.position.y = 0.55 + (cook ? Math.abs(w) * 0.008 : 0); }
      return;
    }
    if (s.t === 'rack' || s.t === 'return' || s.t === 'sink') {
      if (s.n !== o.n) { if (o.n >= 0) pop(); o.n = s.n; m.visible = s.n > 0; if (s.n) m.geometry = food3d(`${s.t === 'rack' ? 'rack' : 'dirty'}:${Math.min(5, s.n)}`); }
      if (m.visible) { const k = s.t === 'sink' ? 0.88 : 1; shape(k); if (s.t === 'sink') { m.position.y = o.base + Math.sin(this.t * 3 + s.x) * 0.012; m.rotation.y = s.prog * 9; } }
      return;
    }
    if (s.item !== o.item) {
      const key = s.item ? modelKey(s.item) : '', old = o.item ? modelKey(o.item) : '';
      if (key !== old) {
        m.visible = !!key; if (key) { m.geometry = food3d(key); pop(); }
        if (o.sub) { const cut = s.item?.k === 'i' ? `${s.item.id}_c` : ''; if (CUT.has(cut)) o.sub.geometry = food3d(cut); }
      }
      o.item = s.item;
    }
    if (s.t === 'board') {
      const busy = v.players.some((p) => p.work >= 0 && v.stations[p.work] === s), k = s.prog;
      o.knife!.visible = !busy;
      // 썰수록 원재료가 납작해지고 썬 조각이 커진다
      o.sub!.visible = k > 0.12 && !!s.item;
      if (m.visible) { const hit = busy ? Math.max(0, Math.sin(this.t * 24)) * 0.1 : 0; shape(1, 1 - k * 0.35 + hit * 0.6, (1 - k * 0.8) * (1 - hit)); }
      if (o.sub!.visible) o.sub!.scale.setScalar(0.45 + k * 0.55);
    } else if (m.visible) shape();
  }
  private arrows(v: GameView) {
    let k = 0;
    for (const s of v.stations) if (s.t === 'serve') for (let i = 0; i < 2; i++) {
      const a = this.serveArrows[k++]!, d = s.x === 0 ? Math.PI : s.x === COLS - 1 ? 0 : s.y === 0 ? Math.PI / 2 : -Math.PI / 2, q = ((this.t * 0.8 + i * 0.5) % 1) - 0.5;
      a.rotation.y = d; a.position.x = s.x + 0.5 + Math.cos(d) * q * 0.7; a.position.z = s.y + 0.5 - Math.sin(d) * q * 0.7; a.scale.setScalar(Math.max(0.01, 1 - Math.abs(q) * 1.9)); a.visible = !s.item;
    }
  }

  private emit(v: GameView, dt: number) {
    this.acc += dt;
    if (this.acc < 0.09) return;
    this.acc = 0;
    if (v.phase !== 'playing') return;
    const r = Math.random, fx = this.fx;
    for (const s of v.stations) {
      if (!isTool(s.t) || s.cs === CS.IDLE) continue;
      const x = s.x + 0.5, z = s.y + 0.5, dark = s.cs === CS.BURNT, warn = s.cs === CS.WARN;
      if (r() < (dark ? 0.9 : warn ? 0.9 : s.cs === CS.COOK ? 0.6 : 0.25)) fx.add({ x: x + (r() - 0.5) * 0.3, y: s.t === 'pot' ? 0.86 : 0.76, z: z + (r() - 0.5) * 0.25, vx: (r() - 0.5) * 0.15, vy: 0.75, g: -0.25, life: 1.3, r: 0.15, kind: 'puff', col: dark ? '#2f2a30' : warn ? '#8d8486' : '#ffffff', a: dark ? 0.55 : warn ? 0.5 : 0.42 });
      if (s.cs === CS.COOK || warn) {
        if (s.t === 'pot') fx.add({ x: x + (r() - 0.5) * 0.34, y: 0.79, z: z + (r() - 0.5) * 0.34, vy: 0.12, life: 0.45, r: 0.05, kind: 'bubble', col: '#ffffff', a: 0.9 });
        const a = r() * 6.28; fx.add({ x: x + Math.cos(a) * 0.3, y: 0.55, z: z + Math.sin(a) * 0.3, vy: 0.4, life: 0.3, r: 0.07, kind: 'flame', col: s.t === 'grill' ? '#ffae3a' : warn ? '#ff7a2a' : '#6fc6ff', a: 0.9 });
      }
      if (s.cs === CS.DONE && r() < 0.35) fx.add({ x: x + (r() - 0.5) * 0.6, y: 0.8 + r() * 0.3, z: z + (r() - 0.5) * 0.4, vy: 0.2, life: 0.6, r: 0.11, kind: 'spark', col: '#fff0a0' });
    }
    v.players.forEach((p) => {
      if (p.dash) fx.add({ x: p.x, y: 0.12, z: p.y, vx: -p.fx, vz: -p.fy, life: 0.35, r: 0.16, kind: 'puff', col: '#ffffff', a: 0.7 });
      else if (p.moving && r() < 0.4) fx.add({ x: p.x - p.fx * 0.15, y: 0.06, z: p.y - p.fy * 0.15, vy: 0.2, life: 0.35, r: 0.07, kind: 'puff', col: '#ffffff', a: 0.45 });
      const s = p.work >= 0 ? v.stations[p.work] : null;
      if (s?.t === 'sink') fx.add({ x: s.x + 0.25 + r() * 0.5, y: 0.6, z: s.y + 0.25 + r() * 0.5, vy: 0.5, g: -0.2, life: 0.9, r: 0.08, kind: 'bubble', col: '#e6f8ff' });
    });
  }

  // ---- 위에 겹치는 2D ----
  /** 3D 좌표(칸) → 화면 px. 결과는 재사용하는 벡터에 담긴다 */
  private at(x: number, h: number, y: number): Vector3 {
    const q = this.p3.set(x, h, y).project(this.cam); q.x = (q.x * 0.5 + 0.5) * this.W; q.y = (0.5 - q.y * 0.5) * this.H; return q;
  }
  private overlay(v: GameView, dt: number, real: number) {
    const { g } = this;
    g.setTransform(this.uiDpr, 0, 0, this.uiDpr, 0, 0); g.clearRect(0, 0, this.W, this.H);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = g.lineCap = 'round';
    for (const s of v.stations) this.status(v, s);
    v.players.forEach((p, i) => { if (p.hold?.k === 'd' && p.hold.n > 1) { const q = this.at(p.x + 0.3, 0.8, p.y); this.count(q.x, q.y, p.hold.n); } if (this.names.length > 1) this.label(p, i); });
    this.drawPings(real); this.drawFloats(dt);
  }
  private count(x: number, y: number, n: number) {
    const { g, T } = this;
    g.beginPath(); g.arc(x, y, T * 0.15, 0, 7); g.fillStyle = n ? '#4a3b35' : '#e0483a'; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke();
    g.fillStyle = '#fff'; g.font = `${T * 0.21}px Jua, sans-serif`; g.fillText(String(n), x, y + 1);
  }
  /** 진행 막대·상태 풍선·접시 수 */
  private status(v: GameView, s: Station) {
    const { g, T } = this, tool = isTool(s.t);
    if (s.t === 'rack' || ((s.t === 'return' || s.t === 'sink') && s.n > 0)) { const q = this.at(s.x + 0.82, 0.55, s.y + 0.8); this.count(q.x, q.y, s.n); }
    if (s.item?.k === 'd' && s.item.n > 1) { const q = this.at(s.x + 0.82, 0.55, s.y + 0.8); this.count(q.x, q.y, s.item.n); }
    if (!(tool && s.c.length) && !(s.prog > 0)) return;
    const q = this.at(s.x + 0.5, tool ? 0.95 : 0.85, s.y + 0.22), cx = q.x, top = q.y;
    const bar = (k: number, col: string) => {
      const w = 0.78 * T, h = Math.max(6, 0.14 * T), x = cx - w / 2, y = top - h;
      g.fillStyle = '#4a3b35'; g.beginPath(); g.roundRect(x - 2, y - 2, w + 4, h + 4, h); g.fill();
      g.fillStyle = '#fff6e3'; g.beginPath(); g.roundRect(x, y, w, h, h / 2); g.fill();
      if (k > 0.02) { g.fillStyle = col; g.beginPath(); g.roundRect(x, y, w * Math.min(1, k), h, h / 2); g.fill(); }
    };
    const badge = (bg: string, draw: () => void, pop = 0) => {
      g.save(); g.translate(cx + 0.3 * T, top - pop * T); g.beginPath(); g.arc(0, 0, T * 0.21, 0, 7); g.fillStyle = bg; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.stroke(); draw(); g.restore();
    };
    if (s.t === 'board' && s.prog > 0) bar(s.prog, '#6cc24a');
    if (s.t === 'sink' && s.n && s.prog > 0) bar(s.prog, '#4db8ee');
    if (!tool) return;
    if (s.cs === CS.IDLE) { // 재료를 더 기다리는 중
      const n = s.c.length, w = (n * 0.3 + 0.32) * T, h = 0.4 * T, x = cx - w / 2, y = top - h;
      g.fillStyle = 'rgba(255,255,255,.95)'; g.strokeStyle = '#6b5a50'; g.lineWidth = 1.5; g.beginPath(); g.roundRect(x, y, w, h, h / 2); g.fill(); g.stroke();
      s.c.forEach((id, i) => g.drawImage(icon(id), x + (0.05 + i * 0.3) * T, y + 0.04 * T, 0.32 * T, 0.32 * T));
      g.fillStyle = '#ff7a3c'; g.font = `${T * 0.3}px Jua, sans-serif`; g.fillText('+', x + w - 0.16 * T, y + h / 2 + 1);
    } else if (s.cs === CS.COOK) bar(s.ct / matchCook(v.stage, s.t as 'pot', s.c)!.time, '#ffa62b');
    else if (s.cs === CS.DONE) badge('#4cb848', () => { g.strokeStyle = '#fff'; g.lineWidth = T * 0.06; g.beginPath(); g.moveTo(-0.09 * T, 0); g.lineTo(-0.02 * T, 0.07 * T); g.lineTo(0.1 * T, -0.07 * T); g.stroke(); }, Math.abs(Math.sin(this.t * 4)) * 0.07);
    else if (s.cs === CS.WARN) { bar(1 - s.ct / 9, '#ff4b2b'); if (this.t % 0.4 < 0.28) badge('#ff4b2b', () => { g.fillStyle = '#fff'; g.font = `${T * 0.3}px Jua, sans-serif`; g.fillText('!', 0, 1); }, 0.24); }
    else if (s.prog > 0) bar(s.prog, '#8ad05c');
    else badge('#4a3b45', () => g.drawImage(toolBadge('icon:pan'), -0.15 * T, -0.15 * T, 0.3 * T, 0.3 * T));
  }
  private label(p: ViewPlayer, i: number) {
    const n = this.names[i]; if (!n) return;
    const { g, T } = this, q = this.at(p.x, 0, p.y + 0.42);
    g.font = `${Math.max(10, T * 0.21)}px Jua, sans-serif`; g.strokeStyle = LOOK[i]!.dark; g.lineWidth = 4; g.strokeText(n, q.x, q.y); g.fillStyle = '#fff'; g.fillText(n, q.x, q.y);
  }
  private drawFloats(dt: number) {
    const { g, T } = this;
    this.floats = this.floats.filter((f) => (f.t += dt) < 1.3);
    for (const f of this.floats) {
      const q = this.at(f.x, f.h + f.t * 0.6, f.y), pop = Math.min(1, f.t * 7);
      g.save(); g.globalAlpha = Math.min(1, (1.3 - f.t) * 3);
      g.font = `${f.size * T}px Jua, sans-serif`; const half = g.measureText(f.text).width / 2 + 4;
      g.translate(Math.max(half, Math.min(this.W - half, q.x)), Math.max(this.rect.y - 0.05 * T, q.y)); g.scale(pop, pop);
      g.strokeStyle = '#fff'; g.lineWidth = f.size * T * 0.24; g.strokeText(f.text, 0, 0); g.fillStyle = f.col; g.fillText(f.text, 0, 0); g.restore();
    }
  }
  private drawPings(dt: number) {
    const { g, T } = this;
    this.pings = this.pings.filter((p) => (p.t += dt) < 3.2);
    for (const p of this.pings) {
      const col = p.k ? '#ff5a36' : LOOK[p.p]!.main, q = this.at(p.x, TOP, p.y), x = q.x, y = q.y;
      g.save();
      for (let i = 0; i < 2; i++) { const k = (p.t * 1.1 + i * 0.5) % 1; g.globalAlpha = (1 - k) * 0.9; g.strokeStyle = col; g.lineWidth = 4; g.beginPath(); g.ellipse(x, y, T * (0.3 + k * 0.6), T * (0.3 + k * 0.6) * 0.8, 0, 0, 7); g.stroke(); }
      g.globalAlpha = Math.min(1, (3.2 - p.t) * 3);
      const text = p.k ? '이거 먼저!' : '여기 봐!', by = Math.max(this.rect.y + T * 0.1, y - T * 0.95 - Math.abs(Math.sin(p.t * 5)) * T * 0.12);
      g.font = `${T * 0.34}px Jua, sans-serif`; const w = g.measureText(text).width + T * 0.36, bx = Math.max(w / 2 + 3, Math.min(this.W - w / 2 - 3, x));
      g.fillStyle = col; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.roundRect(bx - w / 2, by - T * 0.26, w, T * 0.52, T * 0.26); g.fill(); g.stroke();
      g.fillStyle = '#fff'; g.fillText(text, bx, by + 1); g.restore();
    }
  }
}
const parts = new Map<string, BufferGeometry>();
/** 여러 스테이션이 함께 쓰는 부품. 한 번만 굽는다 */
function part(k: string): BufferGeometry {
  let hit = parts.get(k);
  if (!hit) {
    hit = model((g) => {
      if (k === 'pot') potModel(g); else if (k === 'pan') panModel(g);
      else if (k === 'knife') g.at(33, 2, 6, [0, 1.75, 0], 0.95, () => knifeModel(g));
      else for (const s of [-1, 1]) g.box('#ffffff', 0, 0, s * 8, 24, 3, 7, 1.4, { r: [0, s * 0.8, 0], glow: 1.1 });
    }, k === 'pot' || k === 'pan' ? 16 : 0);
    parts.set(k, hit);
  }
  return hit;
}
