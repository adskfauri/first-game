// 플로팅 조이스틱 + 버튼(멀티터치) + 키보드
export interface InputState { x: number; y: number; act: boolean }
const R = 52;

export class Input {
  private stickId = -1;
  private ox = 0; private oy = 0;
  private sx = 0; private sy = 0;
  private actIds = new Set<number>();
  private keys = new Set<string>();
  private keyAct = false;
  enabled = false;
  onAct: (down: boolean) => void = () => {};
  onDash: () => void = () => {};
  onPing: (k: number) => void = () => {};
  /** 화면을 CSS로 돌려 쓰는 경우의 좌표 변환 */
  toLocal: (x: number, y: number) => [number, number] = (x, y) => [x, y];
  private base: HTMLElement; private knob: HTMLElement;

  constructor(zone: HTMLElement, base: HTMLElement, knob: HTMLElement, act: HTMLElement, dash: HTMLElement, pings: HTMLElement[]) {
    this.base = base; this.knob = knob;
    zone.addEventListener('pointerdown', (e) => {
      if (this.stickId >= 0) return;
      e.preventDefault();
      this.stickId = e.pointerId;
      zone.setPointerCapture(e.pointerId);
      [this.ox, this.oy] = this.toLocal(e.clientX, e.clientY);
      this.sx = this.sy = 0;
      this.show();
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.stickId) return;
      const [x, y] = this.toLocal(e.clientX, e.clientY);
      let dx = x - this.ox, dy = y - this.oy;
      const d = Math.hypot(dx, dy);
      if (d > R) { // 손가락을 따라 중심이 끌려온다
        this.ox += dx * (1 - R / d); this.oy += dy * (1 - R / d);
        dx *= R / d; dy *= R / d;
      }
      this.sx = dx / R; this.sy = dy / R;
      this.show();
    });
    const up = (e: PointerEvent) => {
      if (e.pointerId !== this.stickId) return;
      this.stickId = -1; this.sx = this.sy = 0; this.show();
    };
    zone.addEventListener('pointerup', up); zone.addEventListener('pointercancel', up); zone.addEventListener('lostpointercapture', up);

    act.addEventListener('pointerdown', (e) => {
      e.preventDefault(); act.setPointerCapture(e.pointerId);
      const first = !this.act; this.actIds.add(e.pointerId); act.classList.add('down');
      if (first) this.onAct(true);
    });
    const aup = (e: PointerEvent) => {
      if (!this.actIds.delete(e.pointerId) || this.act) return;
      act.classList.remove('down'); this.onAct(false);
    };
    act.addEventListener('pointerup', aup); act.addEventListener('pointercancel', aup); act.addEventListener('lostpointercapture', aup);
    const tap = (el: HTMLElement, f: () => void) => el.addEventListener('pointerdown', (e) => {
      e.preventDefault(); el.classList.add('down'); setTimeout(() => el.classList.remove('down'), 120); f();
    });
    tap(dash, () => this.onDash());
    pings.forEach((el, k) => tap(el, () => this.onPing(k)));

    addEventListener('keydown', (e) => {
      if (!this.enabled || e.target instanceof HTMLInputElement) return;
      const k = e.code;
      if (/^(Arrow|Space)/.test(k)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(k);
      if (k === 'Space' || k === 'KeyE') { const f = !this.act; this.keyAct = true; act.classList.add('down'); if (f) this.onAct(true); }
      if (k.startsWith('Shift')) this.onDash();
      if (k === 'Digit1') this.onPing(0);
      if (k === 'Digit2') this.onPing(1);
    });
    addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if ((e.code === 'Space' || e.code === 'KeyE') && this.keyAct) { this.keyAct = false; if (!this.act) { act.classList.remove('down'); this.onAct(false); } }
    });
    addEventListener('blur', () => this.reset());
    // iOS 가장자리 뒤로가기·더블탭 확대·돋보기를 막는다(포인터 이벤트는 그대로 온다)
    for (const el of [zone, act, dash, ...pings]) el.addEventListener('touchstart', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
    this.show();
  }
  get act() { return this.actIds.size > 0 || this.keyAct; }
  reset() {
    const was = this.act;
    this.keys.clear(); this.keyAct = false; this.actIds.clear(); this.stickId = -1; this.sx = this.sy = 0; this.show();
    if (was) this.onAct(false);
  }
  private show() {
    const on = this.stickId >= 0;
    this.base.classList.toggle('on', on);
    if (on) this.base.style.transform = `translate(${this.ox}px,${this.oy}px)`;
    else this.base.style.transform = '';
    this.knob.style.transform = `translate(${this.sx * R}px,${this.sy * R}px)`;
  }
  /** 서버와 같은 값을 쓰도록 방향·세기를 양자화한 입력 */
  read(): InputState {
    let x = this.sx, y = this.sy;
    const has = (...k: string[]) => k.some((v) => this.keys.has(v));
    const kx = +has('ArrowRight', 'KeyD') - +has('ArrowLeft', 'KeyA'), ky = +has('ArrowDown', 'KeyS') - +has('ArrowUp', 'KeyW');
    if (kx || ky) { const m = Math.hypot(kx, ky); x = kx / m; y = ky / m; }
    const m = Math.hypot(x, y);
    if (!this.enabled || m < 0.2) return { x: 0, y: 0, act: this.enabled && this.act };
    const a = Math.round(Math.atan2(y, x) / (Math.PI / 24)) * (Math.PI / 24), s = m > 0.75 ? 1 : m > 0.45 ? 0.7 : 0.45;
    return { x: Math.round(Math.cos(a) * s * 1000) / 1000, y: Math.round(Math.sin(a) * s * 1000) / 1000, act: this.act };
  }
}
