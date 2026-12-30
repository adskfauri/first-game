// WebAudio 합성 효과음. 파일을 받지 않으며 첫 입력 뒤에만 켠다.
import { clamp } from './util.js';

export class Audio {
  constructor() { this.ctx = null; this.muted = false; this.pos = { x: 0, y: 0 }; this.last = {}; }
  /** 사용자 입력 안에서 호출한다 (iOS는 전화·잠금 뒤 interrupted가 되므로 매번 확인) */
  unlock(paused) {
    if (paused) return; // 일시정지 중에는 화면을 눌러도 소리를 되살리지 않는다
    if (!this.ctx) {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
      const c = (this.ctx = new C()); this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.8;
      const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; this.master.connect(comp); comp.connect(c.destination);
      const n = c.sampleRate * 2, b = (this.buf = c.createBuffer(1, n, c.sampleRate)), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      this.ambient();
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }
  mute(m) { this.muted = m; if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.03); }
  suspend() { this.ctx?.state === 'running' && this.ctx.suspend().catch(() => {}); }
  ambient() {
    const c = this.ctx, mk = (type, f, q, g) => { const s = c.createBufferSource(); s.buffer = this.buf; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const a = c.createGain(); a.gain.value = g; s.connect(fl).connect(a).connect(this.master); s.start(0, Math.random()); return { fl, a }; };
    this.wind = mk('bandpass', 320, 0.8, 0.05); this.rainN = mk('highpass', 2600, 0.3, 0); const o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.value = 41; o2.type = 'sawtooth'; o2.frequency.value = 43.6; g.gain.value = 0; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 170; o.connect(lp); o2.connect(lp); lp.connect(g).connect(this.master); o.start(); o2.start(); this.drone = g;
  }
  /** 상황에 맞춰 바람·비·긴장음 */
  update(g) {
    this.pos = g.p; if (!this.ctx) return; const t = this.ctx.currentTime; if (t - (this.ut ?? 0) < 0.2) return; this.ut = t; const inn = g.inB >= 0 ? 0.45 : 1, th = g.zombies.filter((z) => z.st === 'chase' && Math.hypot(z.x - g.p.x, z.y - g.p.y) < 16).length;
    this.wind.a.gain.setTargetAtTime((0.05 + 0.03 * Math.sin(t * 0.3)) * inn, t, 0.6); this.wind.fl.frequency.setTargetAtTime(260 + 140 * Math.sin(t * 0.21) + 60 * Math.sin(t * 0.77), t, 0.8); this.rainN.a.gain.setTargetAtTime(g.rain * 0.07 * inn, t, 0.8); this.drone.gain.setTargetAtTime(g.p.dead ? 0 : Math.min(0.13, th * 0.04 + g.nightK() * 0.022), t, 0.9);
    if (g.nightK() > 0.7 && !g.rain && Math.random() < 0.13) { for (let i = 0; i < 3; i++) this.tone(4300 + Math.random() * 200, 0.03, 0.006 * inn, 'sine', i * 0.06); }
    if (!g.p.dead && g.p.hp < 35 && t - (this.hb ?? 0) > 0.95) { this.hb = t; this.tone(58, 0.12, 0.35, 'sine', 0, 38); this.tone(52, 0.14, 0.25, 'sine', 0.2, 34); }
  }
  out(x, y, v) { const dx = x - this.pos.x, dy = y - this.pos.y, d = Math.hypot(dx, dy), g = v / (1 + d * d * 0.02); if (g < 0.012) return null; const c = this.ctx, a = c.createGain(); a.gain.value = g; if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = clamp((dy - dx) / 16, -0.8, 0.8); a.connect(p).connect(this.master); } else a.connect(this.master); return a; }
  noise(T, g, type, f, q = 1, at = 0, f2, dst) { const c = this.ctx, t = c.currentTime + at, s = c.createBufferSource(); s.buffer = this.buf; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + T); fl.Q.value = q; const a = c.createGain(); a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(g, t + Math.min(0.008, T * 0.2)); a.gain.exponentialRampToValueAtTime(0.0001, t + T); s.connect(fl).connect(a).connect(dst ?? this.dst ?? this.master); s.start(t, Math.random() * 1.5, T + 0.05); }
  tone(f, T, g, type = 'sine', at = 0, f2, dst) { const c = this.ctx, t = c.currentTime + at, o = c.createOscillator(), a = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + T); a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(g, t + Math.min(0.01, T * 0.2)); a.gain.exponentialRampToValueAtTime(0.0001, t + T); o.connect(a).connect(dst ?? this.dst ?? this.master); o.start(t); o.stop(t + T + 0.02); }
  /** 목에서 나는 소리: 톱니파를 모음 대역 필터로 거른다 */
  voice(f, T, g, dst, f2, rough = 14) { const c = this.ctx, t = c.currentTime, o = c.createOscillator(), l = c.createOscillator(), lg = c.createGain(), a = c.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f2 ?? f * 0.75, t + T); l.frequency.value = rough + Math.random() * 9; lg.gain.value = f * 0.22; l.connect(lg).connect(o.frequency); a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(g, t + T * 0.25); a.gain.exponentialRampToValueAtTime(0.0001, t + T); for (const [q, k] of [[430 + Math.random() * 160, 1], [950 + Math.random() * 250, 0.5], [2300, 0.12]]) { const b = c.createBiquadFilter(), bg = c.createGain(); b.type = 'bandpass'; b.frequency.value = q; b.Q.value = 6; bg.gain.value = k * 3; o.connect(b).connect(bg).connect(a); } a.connect(dst); o.start(t); l.start(t); o.stop(t + T); l.stop(t + T); this.noise(T, g * 0.25, 'bandpass', 700, 1.5, 0, 400, dst); }
  play({ name, x, y, v = 1 }) {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return; const now = this.ctx.currentTime, gap = { groan: 0.5, growl: 0.35, alert: 0.4, hit: 0.03, bash: 0.12, bashwood: 0.12 }[name] ?? 0.02; if (now - (this.last[name] ?? -9) < gap) return; this.last[name] = now;
    const d = this.out(x, y, v); if (!d) return; this.dst = d; const R = (a, b) => a + Math.random() * (b - a), N = this.noise.bind(this), T = this.tone.bind(this);
    switch (name) {
      case 'stepin': T(R(75, 95), 0.08, 0.22, 'sine', 0, 50); N(0.06, 0.12, 'lowpass', 900); break;
      case 'stepout': N(0.07, 0.2, 'bandpass', R(1100, 1500), 0.8); T(80, 0.06, 0.12, 'sine', 0, 50); break;
      case 'stepgrass': N(0.13, 0.15, 'bandpass', R(2200, 3200), 0.6); N(0.05, 0.12, 'lowpass', 400); break;
      case 'swing': N(0.2, 0.22, 'bandpass', 500, 1.2, 0, 1700); break;
      case 'punch': T(130, 0.12, 0.6, 'sine', 0, 55); N(0.07, 0.35, 'lowpass', 900); break;
      case 'hit': N(0.09, 0.6, 'lowpass', 1500); T(110, 0.14, 0.7, 'triangle', 0, 45); N(0.16, 0.25, 'bandpass', 700, 2, 0.02, 300); break;
      case 'hitheavy': N(0.05, 0.7, 'highpass', 1800); T(95, 0.22, 0.95, 'triangle', 0, 36); N(0.24, 0.5, 'lowpass', 900, 1, 0.01, 200); N(0.03, 0.4, 'bandpass', 2600, 4, 0.03); break;
      case 'pistol': N(0.05, 1.3, 'highpass', 900); N(0.35, 0.9, 'lowpass', 2600, 0.7, 0, 180); T(170, 0.16, 0.9, 'square', 0, 45); N(1.2, 0.14, 'bandpass', 500, 0.5, 0.06); break;
      case 'shotgun': N(0.08, 1.5, 'highpass', 500); N(0.55, 1.3, 'lowpass', 1900, 0.7, 0, 110); T(120, 0.3, 1.2, 'square', 0, 32); N(1.6, 0.2, 'bandpass', 380, 0.5, 0.08); N(0.05, 0.3, 'bandpass', 2300, 3, 0.45); N(0.05, 0.3, 'bandpass', 1700, 3, 0.58); break;
      case 'dry': N(0.03, 0.3, 'bandpass', 3200, 4); break;
      case 'reload': N(0.04, 0.35, 'bandpass', 2200, 4); N(0.05, 0.4, 'bandpass', 1500, 4, 0.55); N(0.04, 0.45, 'bandpass', 2800, 4, 1.15); break;
      case 'click': case 'equip': N(0.025, 0.25, 'bandpass', 2600, 3); N(0.03, 0.12, 'bandpass', 1400, 3, 0.05); break;
      case 'door': for (let i = 0; i < 5; i++) T(R(240, 420), 0.09, 0.035, 'sawtooth', i * 0.07, R(200, 380)); N(0.05, 0.25, 'lowpass', 900); break;
      case 'doorclose': T(85, 0.16, 0.6, 'sine', 0.05, 45); N(0.07, 0.45, 'lowpass', 1100, 1, 0.05); break;
      case 'bash': T(70, 0.25, 1, 'sine', 0, 36); N(0.13, 0.6, 'lowpass', 700); break;
      case 'bashwood': T(100, 0.2, 0.9, 'triangle', 0, 45); N(0.1, 0.6, 'bandpass', 900, 1); N(0.06, 0.2, 'bandpass', 2400, 3, 0.04); break;
      case 'crack': case 'wood': N(0.05, 0.8, 'highpass', 1500); N(0.2, 0.6, 'bandpass', 800, 1.4, 0.02, 300); T(180, 0.09, 0.4, 'square', 0, 60); break;
      case 'breakdoor': N(0.5, 1.1, 'lowpass', 1600, 0.8, 0, 200); T(80, 0.4, 1.1, 'triangle', 0, 30); for (let i = 0; i < 6; i++) N(0.05, 0.4, 'bandpass', R(900, 2600), 3, R(0.05, 0.6)); break;
      case 'glass': N(0.06, 0.9, 'highpass', 3200); for (let i = 0; i < 9; i++) T(R(2200, 5200), R(0.05, 0.16), R(0.03, 0.08), 'triangle', R(0, 0.35), R(1800, 4200)); N(0.4, 0.3, 'highpass', 4200, 1, 0.05); break;
      case 'shout': this.voice(R(210, 235), 0.42, 0.9, d, 300, 5); this.voice(R(205, 230), 0.4, 0.4, d, 190, 6); break;
      case 'hey': N(0.16, 0.16, 'bandpass', 1900, 2, 0, 2600); break;
      case 'bellalarm': for (let i = 0; i < 18; i++) T(i % 2 ? 1870 : 2210, 0.1, 0.13, 'square', i * 0.13); break;
      case 'farshot': for (const t of [0, 0.35, 0.6, 1.5]) { N(0.35, 0.5, 'lowpass', 420, 1, t, 90); T(70, 0.3, 0.3, 'sine', t, 35); } break;
      case 'heli': for (let i = 0; i < 26; i++) N(0.07, 0.42, 'lowpass', 260, 1, i * 0.093, 90); break;
      case 'radio': N(0.9, 0.12, 'bandpass', 2300, 2); T(880, 0.18, 0.1, 'sine', 0.15); T(880, 0.18, 0.1, 'sine', 0.45); T(660, 0.3, 0.1, 'sine', 0.75); break;
      case 'powerdown': T(120, 1.6, 0.35, 'sawtooth', 0, 32); break;
      case 'gen': for (let i = 0; i < 30; i++) N(0.04, 0.2, 'lowpass', 340, 1, i * 0.051, 120); T(58, 1.5, 0.12, 'sawtooth', 0, 58); break;
      case 'genstart': for (const t of [0, 0.35]) N(0.2, 0.3, 'bandpass', 700, 1, t, 260); T(30, 0.9, 0.3, 'sawtooth', 0.6, 60); break;
      case 'knock': for (const t of [0, 0.22, 0.44]) { T(R(95, 120), 0.09, 0.4, 'sine', t, 60); N(0.04, 0.2, 'lowpass', 700, 1, t); } break;
      case 'ignite': N(1.1, 0.5, 'lowpass', 500, 1, 0, 1600); break;
      case 'hammer': T(R(620, 720), 0.06, 0.25, 'square', 0, 300); N(0.05, 0.6, 'bandpass', 2300, 2); T(110, 0.08, 0.5, 'sine', 0, 60); break;
      case 'search': for (let i = 0; i < 7; i++) N(R(0.05, 0.12), R(0.05, 0.16), 'bandpass', R(900, 3400), 1.2, i * 0.13 + R(0, 0.06)); break;
      case 'cloth': N(0.18, 0.14, 'bandpass', 1900, 0.7); N(0.14, 0.12, 'bandpass', 2500, 0.8, 0.16); break;
      case 'pickup': N(0.07, 0.2, 'bandpass', 1700, 1); T(330, 0.06, 0.05, 'triangle', 0.02, 420); break;
      case 'eat': for (let i = 0; i < 4; i++) N(0.07, 0.2, 'bandpass', R(1100, 1900), 1.6, i * 0.2); break;
      case 'drink': for (let i = 0; i < 4; i++) T(R(260, 330), 0.09, 0.12, 'sine', i * 0.2, 170); break;
      case 'craft': N(0.05, 0.3, 'bandpass', 1800, 2); T(420, 0.12, 0.1, 'triangle', 0.08, 560); break;
      case 'groan': this.voice(R(62, 95), R(0.8, 1.5), 0.32, d); break;
      case 'growl': this.voice(R(95, 135), R(0.5, 0.9), 0.5, d, R(70, 150), 24); break;
      case 'alert': this.voice(R(120, 165), 0.75, 0.75, d, R(180, 230), 30); break;
      case 'zattack': this.voice(R(140, 190), 0.45, 0.65, d, 95, 36); break;
      case 'zdie': this.voice(R(110, 130), 0.7, 0.5, d, 45, 18); T(70, 0.2, 0.7, 'sine', 0.35, 38); N(0.12, 0.3, 'lowpass', 600, 1, 0.35); break;
      case 'alarm': for (let i = 0; i < 12; i++) T(i % 2 ? 760 : 1020, 0.24, 0.22, 'square', i * 0.26); break;
      case 'hurt': this.voice(R(150, 175), 0.32, 0.6, d, 110, 8); T(90, 0.15, 0.7, 'sine', 0, 45); break;
      case 'die': this.voice(150, 1.4, 0.7, d, 60, 9); T(48, 2.6, 0.6, 'sine', 0.3, 26); break;
      case 'horde': for (let i = 0; i < 5; i++) setTimeout(() => this.ctx.state === 'running' && !this.muted && this.voice(R(60, 130), R(1.2, 2.2), 0.55, this.master, R(50, 120), 18), i * 260); break;
      case 'bell': T(196, 2.4, 0.16, 'sine'); T(294.5, 1.8, 0.07, 'sine'); T(97, 2.8, 0.2, 'sine'); break;
    }
    this.dst = null;
  }
}
