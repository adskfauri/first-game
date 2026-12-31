// 키보드·마우스·터치 입력을 한 상태로 모은다.
import { wheel } from './wet.js';
export class Input {
  constructor(root, canvas, act) {
    this.keys = new Set(); this.mouse = { x: 0, y: 0, down: false, right: false, on: false }; this.hold = 0; this.mark = null; this.touch = matchMedia('(pointer: coarse)').matches; this.joy = { id: null, x: 0, y: 0, m: 0 }; this.run = false; this.sneak = false; this.aimOn = false; this.atk = false; this.atkT = 0; this.act = act; this.enabled = false; this.fingers = new Map(); this.pinch = 0;
    this.setTouch(this.touch);
    addEventListener('keydown', (e) => {
      if (e.target.closest?.('input')) return; if (e.code === 'Tab' || (e.code === 'Space' && this.enabled)) e.preventDefault(); if (e.repeat) return; this.setTouch(false); this.keys.add(e.code); act('any');
      const m = { KeyE: 'interact', KeyF: 'flash', KeyI: 'bag', Tab: 'bag', KeyR: 'reload', KeyB: 'board', Space: 'shove', Escape: 'esc', KeyM: 'map', KeyH: 'body', KeyC: 'sneak', KeyQ: 'call', KeyG: 'alt0', KeyT: 'alt1', Equal: 'zoomin', NumpadAdd: 'zoomin', Minus: 'zoomout', NumpadSubtract: 'zoomout', Digit1: 'hot0', Digit2: 'hot1', Digit3: 'hot2', Digit4: 'hot3', Digit5: 'hot4' }[e.code]; if (m && !e.ctrlKey && !e.metaKey) act(m);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code)); addEventListener('blur', () => this.reset());
    canvas.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { this.mouse.x = e.clientX; this.mouse.y = e.clientY; this.mouse.on = true; } });
    canvas.addEventListener('pointerdown', (e) => { act('any'); if (e.pointerType !== 'mouse') return; this.setTouch(false); this.mouse.x = e.clientX; this.mouse.y = e.clientY; this.mouse.on = true; if (e.button === 0) { this.mouse.down = true; this.atkT = 0.1; } if (e.button === 2) this.mouse.right = true; });
    addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') return; if (!(e.buttons & 1)) this.mouse.down = false; if (!(e.buttons & 2)) this.mouse.right = false; }); addEventListener('mouseup', (e) => { if (e.button === 0) this.mouse.down = false; if (e.button === 2) this.mouse.right = false; }); canvas.addEventListener('contextmenu', (e) => e.preventDefault()); canvas.addEventListener('wheel', (e) => { e.preventDefault(); act('zoom', wheel(e.ctrlKey ? e.deltaY * 6 : e.deltaY, e.deltaMode)); }, { passive: false }); // ctrlKey: 트랙패드 핀치
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') this.setTouch(true); act('any'); }, { capture: true }); addEventListener('touchend', () => act('any'), { capture: true, passive: true });
    // 두 손가락 벌리기·오므리기. 버튼을 누른 손가락은 세지 않고, 조이스틱을 쥔 채로는 거의 동시에 댔을 때만 확대로 본다
    const F = this.fingers, gap = () => { const [a, b] = [...F.values()]; return Math.hypot(a.x - b.x, a.y - b.y); }, lift = (e) => { if (F.delete(e.pointerId) && F.size < 2) this.pinch = 0; };
    addEventListener('pointerdown', (e) => { const joy = !!e.target.closest?.('#joy'); if (e.pointerType !== 'touch' || !this.enabled || !(joy || e.target === canvas) || F.size > 1) return; F.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp, joy }); if (F.size < 2) return; const [a, b] = [...F.values()]; if (a.joy && b.t - a.t > 300) { F.delete(e.pointerId); return; } this.pinch = Math.max(20, gap()); this.joyEnd(); }, { capture: true });
    addEventListener('pointermove', (e) => { const f = F.get(e.pointerId); if (!f) return; f.x = e.clientX; f.y = e.clientY; if (!this.pinch) return; const d = Math.max(20, gap()); act('zoom', d / this.pinch); this.pinch = d; }, { capture: true }); for (const t of ['pointerup', 'pointercancel']) addEventListener(t, lift, { capture: true });
    // 조이스틱: 왼쪽 영역 어디든 누른 곳이 중심
    const zone = root.querySelector('#joy'), base = zone.querySelector('.base'), knob = zone.querySelector('.knob'); let R = 52, half = 62;
    const move = (e) => { let dx = e.clientX - this.joy.cx, dy = e.clientY - this.joy.cy; const l = Math.hypot(dx, dy); if (l > R) { dx *= R / l; dy *= R / l; } this.joy.x = dx / R; this.joy.y = dy / R; this.joy.m = Math.min(1, l / R); knob.style.transform = `translate(${dx}px,${dy}px)`; };
    zone.addEventListener('pointerdown', (e) => { if (this.joy.id !== null || this.pinch) return; e.preventDefault(); this.joy.id = e.pointerId; try { zone.setPointerCapture(e.pointerId); } catch { /* 합성 이벤트 */ } half = base.offsetWidth / 2 + 4; R = base.offsetWidth * 0.45; const b = zone.getBoundingClientRect(); this.joy.cx = Math.max(b.left + half, Math.min(b.right - half, e.clientX)); this.joy.cy = Math.max(b.top + half, Math.min(b.bottom - half, e.clientY)); base.style.left = this.joy.cx - b.left + 'px'; base.style.top = this.joy.cy - b.top + 'px'; zone.classList.add('on'); move(e); });
    zone.addEventListener('pointermove', (e) => { if (e.pointerId === this.joy.id) move(e); });
    const end = (e) => { if (e && e.pointerId !== this.joy.id) return; this.joy = { id: null, x: 0, y: 0, m: 0 }; knob.style.transform = ''; base.style.left = base.style.top = ''; zone.classList.remove('on'); }; this.joyEnd = end; for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, end);
    // 버튼: 누르는 즉시 반응 (원탭)
    for (const b of root.querySelectorAll('[data-act]')) {
      const a = b.dataset.act; b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.classList.add('down'); try { b.setPointerCapture(e.pointerId); } catch { /* 합성 이벤트 */ } if (a === 'attack') { this.atk = true; this.atkT = 0.12; } else if (a === 'run') { this.run = !this.run; b.classList.toggle('lit', this.run); if (this.run) { this.setSneak(false); this.setAim(false); } } else if (a === 'aim') this.setAim(!this.aimOn); else act(a === 'flash' && this.aimOn ? 'call' : a); });
      const up = () => { b.classList.remove('down'); if (a === 'attack') this.atk = false; }; for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, up);
    }
    // iOS 확대 제스처·더블탭 확대 차단
    for (const t of ['gesturestart', 'gesturechange']) document.addEventListener(t, (e) => e.preventDefault()); document.addEventListener('dblclick', (e) => e.preventDefault()); document.addEventListener('touchmove', (e) => { if (!e.target.closest?.('.scroll')) e.preventDefault(); }, { passive: false });
  }
  setTouch(v) { this.touch = v; document.body.classList.toggle('touch', v); }
  /** 터치용 겨누기: 켜 두면 가까운 놈을 보며 옆걸음·뒷걸음으로 움직인다. 그동안 손전등 버튼은 부르기가 된다 */
  setAim(v) { this.aimOn = v; document.querySelector('[data-act=aim]').classList.toggle('lit', v); document.body.classList.toggle('aiming', v); if (v) { this.run = false; document.querySelector('[data-act=run]').classList.remove('lit'); } }
  setSneak(v) { this.sneak = v; document.querySelector('[data-act=sneak]').classList.toggle('lit', v); if (v) { this.run = false; document.querySelector('[data-act=run]').classList.remove('lit'); } }
  reset() { this.keys.clear(); this.mouse.down = this.mouse.right = false; this.hold = 0; this.mark = null; this.atk = false; this.atkT = 0; this.fingers.clear(); this.pinch = 0; this.joyEnd?.(); for (const b of document.querySelectorAll('#btns .down')) b.classList.remove('down'); }
  /** 게임이 읽을 입력. 이동은 화면 기준을 월드 축(대각)으로 돌린다 */
  read(game, renderer, dt) {
    const k = this.keys; let sx = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0), sy = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0); const l = Math.hypot(sx, sy); if (l > 1) { sx /= l; sy /= l; }
    if (this.joy.id !== null && this.joy.m > 0.14) { sx = this.joy.x; sy = this.joy.y; }
    const mx = (-sx + sy) * 0.7071, my = (sx + sy) * 0.7071, p = game.p, attack = this.atk || this.atkT > 0 || this.mouse.down; this.atkT -= dt; this.hold = attack ? 0.6 : this.hold - dt; let aim = null, look = null;
    // 몸은 가는 쪽을 본다. 마우스는 고개만 끌고, 오른쪽 버튼을 누르거나 공격할 때만 그쪽으로 겨눈다
    if (!this.touch && this.mouse.on) { look = renderer.pick(this.mouse.x, this.mouse.y, 1.1); if (this.mouse.right || this.hold > 0) aim = look; }
    else if (this.touch && (this.hold > 0 || this.aimOn)) { const R = game.weaponDef().kind === 'gun' ? 14 : this.aimOn ? 7 : 3.2; let best = null, bs = 1e9; for (const z of game.zombies) { const d = Math.hypot(z.x - p.x, z.y - p.y) + (z.down > 0 ? 1.2 : 0); if (d < R && d < bs && game.canSee(z.x, z.y)) { bs = d; best = z; } } if (best) aim = { x: best.x, y: best.y }; else if (this.aimOn) { const go = Math.hypot(mx, my) > 0.2; aim = { x: p.x + (go ? mx : Math.cos(p.a)) * 4, y: p.y + (go ? my : Math.sin(p.a)) * 4 }; } }
    return { mx, my, run: this.touch ? this.run : k.has('ShiftLeft') || k.has('ShiftRight'), sneak: this.sneak, aim, look, attack };
  }
}
