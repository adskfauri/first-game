// Web Audio 합성 효과음 + 잔잔한 배경음. 파일을 내려받지 않는다.
import { store } from './storage.ts';

let ac: AudioContext | null = null;
let master: GainNode, music: GainNode, noise: AudioBuffer;

/** 첫 터치에서 호출해 오디오를 연다(iOS/안드로이드 자동재생 정책) */
export function unlock() {
  if (!ac) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ac = new AC();
    master = ac.createGain();
    const limit = ac.createDynamicsCompressor(); // 소리가 여럿 겹쳐도 갑자기 커지지 않게
    limit.threshold.value = -20; limit.ratio.value = 8; limit.attack.value = 0.004; limit.release.value = 0.2;
    master.connect(limit); limit.connect(ac.destination);
    music = ac.createGain(); music.gain.value = 0.16; music.connect(master);
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    applyMute();
  }
  // iOS는 전화·앱 전환 뒤 'interrupted' 상태가 되므로 running이 아니면 항상 다시 연다
  if (ac.state !== 'running') try { ac.resume()?.catch(() => {}); } catch { /* 다음 터치에서 재시도 */ }
}
export function applyMute() { if (ac) master.gain.setTargetAtTime(store.mute ? 0 : 0.55, ac.currentTime, 0.02); }

function tone(f: number, t: number, dur: number, vol = 0.3, type: OscillatorType = 'triangle', to?: number, out: AudioNode = master) {
  const o = ac!.createOscillator(), g = ac!.createGain(), s = ac!.currentTime + t;
  o.type = type; o.frequency.setValueAtTime(f, s);
  if (to) o.frequency.exponentialRampToValueAtTime(to, s + dur);
  g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(vol, s + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, s + dur);
  o.connect(g).connect(out); o.start(s); o.stop(s + dur + 0.02);
}
function hiss(t: number, dur: number, vol: number, freq: number, q = 1, type: BiquadFilterType = 'bandpass', to?: number) {
  const n = ac!.createBufferSource(), f = ac!.createBiquadFilter(), g = ac!.createGain(), s = ac!.currentTime + t;
  n.buffer = noise; n.loop = true; f.type = type; f.frequency.setValueAtTime(freq, s); f.Q.value = q;
  if (to) f.frequency.exponentialRampToValueAtTime(to, s + dur);
  g.gain.setValueAtTime(vol, s); g.gain.exponentialRampToValueAtTime(0.0001, s + dur);
  n.connect(f).connect(g).connect(master); n.start(s, Math.random() * 0.5); n.stop(s + dur + 0.02);
}
/** 묵직한 저음 한 겹. 다른 소리 밑에 깔아 무게를 준다 */
function thud(f: number, vol: number, t = 0) { tone(f, t, 0.13, vol, 'sine', f * 0.4); hiss(t, 0.05, vol * 0.5, 420, 0.7, 'lowpass'); }

const SFX: Record<string, (v: number) => void> = {
  tap: () => tone(520, 0, 0.06, 0.12, 'sine', 700),
  pick: () => tone(420, 0, 0.09, 0.25, 'sine', 760),
  put: () => { tone(300, 0, 0.09, 0.28, 'sine', 170); hiss(0, 0.04, 0.12, 900); thud(130, 0.16); },
  plate: () => { tone(1180, 0, 0.12, 0.16, 'sine'); tone(1760, 0.04, 0.16, 0.12, 'sine'); },
  plated: () => { thud(150, 0.3); hiss(0, 0.05, 0.14, 5000); [1047, 1319, 1568].forEach((f, i) => tone(f, 0.02 + i * 0.05, 0.2, 0.15, 'sine')); },
  chop: () => { hiss(0, 0.045, 0.5, 2600, 0.8); tone(190, 0, 0.06, 0.3, 'triangle', 110); thud(120, 0.22); },
  chopped: () => { thud(160, 0.42); hiss(0, 0.05, 0.35, 3200, 0.8); tone(660, 0, 0.08, 0.2); tone(990, 0.07, 0.12, 0.2); },
  sizzle: () => hiss(0, 0.7, 0.25, 5200, 0.6, 'highpass'),
  done: () => { tone(880, 0, 0.12, 0.17, 'sine'); tone(1175, 0.11, 0.2, 0.15, 'sine'); },
  warn: () => { for (const t of [0, 0.16, 0.32]) tone(880, t, 0.1, 0.16, 'square'); },
  burnt: () => { hiss(0, 0.6, 0.3, 900, 0.7, 'lowpass'); tone(240, 0, 0.45, 0.25, 'sawtooth', 90); },
  scrape: () => hiss(0, 0.1, 0.3, 1800, 2),
  rescued: () => [523, 659, 784].forEach((f, i) => tone(f, i * 0.07, 0.16, 0.24)),
  splash: () => hiss(0, 0.3, 0.3, 1300, 0.8, 'bandpass', 500),
  scrub: () => hiss(0, 0.13, 0.22, 2400, 1.5, 'bandpass', 1500),
  washed: () => { tone(1568, 0, 0.12, 0.2, 'sine'); tone(2093, 0.07, 0.2, 0.18, 'sine'); },
  trash: () => { hiss(0, 0.16, 0.3, 500, 0.8); tone(160, 0.02, 0.12, 0.25, 'triangle', 80); },
  dirty: () => { tone(700, 0, 0.05, 0.1, 'sine'); tone(620, 0.06, 0.06, 0.1, 'sine'); },
  serve: () => { thud(150, 0.45); hiss(0, 0.05, 0.2, 5000); [784, 988, 1175, 1568].forEach((f, i) => tone(f, i * 0.065, 0.24, 0.24)); },
  combo: (v) => [0, 1, 2].forEach((i) => tone(1046 * 2 ** ((v * 2 + i * 4) / 12), 0.28 + i * 0.05, 0.14, 0.16, 'square')),
  order: () => { tone(988, 0, 0.1, 0.16, 'sine'); tone(784, 0.1, 0.2, 0.16, 'sine'); },
  hurry: () => { tone(740, 0, 0.09, 0.12, 'square'); tone(740, 0.14, 0.09, 0.12, 'square'); },
  late: () => tone(392, 0, 0.3, 0.16, 'triangle', 294),
  leave: () => tone(330, 0, 0.35, 0.14, 'triangle', 220),
  nope: () => tone(210, 0, 0.09, 0.12, 'square', 170),
  noorder: () => { thud(130, 0.28); tone(330, 0, 0.12, 0.2, 'square'); tone(262, 0.12, 0.18, 0.2, 'square'); },
  ping: (v) => { const a = v ? [1175, 1175] : [880, 1318]; a.forEach((f, i) => tone(f, i * 0.12, 0.18, 0.3, 'sine')); },
  dash: () => hiss(0, 0.16, 0.2, 700, 0.8, 'bandpass', 2200),
  bump: () => { thud(170, 0.45); hiss(0, 0.06, 0.25, 1100, 0.8); tone(260, 0, 0.07, 0.14, 'triangle', 120); },
  count: () => tone(659, 0, 0.16, 0.3, 'square'),
  go: () => { tone(784, 0, 0.28, 0.2); tone(1046, 0, 0.28, 0.12, 'sine'); },
  clock: (v) => (v > 5 ? [0, 0.15].forEach((t) => tone(784, t, 0.1, 0.18)) : tone(659, 0, 0.11, 0.2)),
  finish: () => [523, 659, 784].forEach((f, i) => tone(f, i * 0.14, i === 2 ? 0.34 : 0.14, 0.18)),
  star: (v) => { const f = [659, 784, 1046][v] ?? 1046; tone(f, 0, 0.24, 0.18); tone(f * 1.5, 0.04, 0.24, 0.07, 'sine'); },
  join: () => { tone(587, 0, 0.12, 0.22); tone(880, 0.1, 0.22, 0.22); },
};
export function sfx(name: string, v = 0) {
  if (!ac || ac.state !== 'running' || store.mute) return;
  try { SFX[name]?.(v); } catch { /* 소리는 게임을 멈추게 하지 않는다 */ }
}

// ---- 배경음: 4마디 코드 위에 통통 튀는 멜로디 ----
const CH = [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]];
const MEL = [
  [7, -1, 12, -1, 9, 7, -1, 4], [9, -1, 12, -1, 16, -1, 12, -1], [14, 12, -1, 9, -1, 5, 9, -1], [11, -1, 7, -1, 14, 11, 7, -1],
  [16, -1, 12, 7, -1, 12, -1, 4], [12, -1, 9, -1, 12, 16, -1, 9], [17, -1, 14, 12, -1, 9, 5, -1], [14, -1, 11, -1, 7, -1, 2, -1],
];
let timer = 0, step = 0, next = 0, bpm = 112, root = 262;
export function startMusic(stage: number) {
  stopMusic();
  root = 262 * 2 ** ([0, 2, -2, 3, -3, -5, 5, 1, 4, 7, -4, -1][stage]! / 12); bpm = [108, 114, 116, 104, 110, 118, 106, 112, 120, 110, 102, 122][stage]!;
  step = 0; next = 0;
  timer = window.setInterval(() => {
    if (!ac || ac.state !== 'running' || store.mute || document.hidden) { next = 0; return; }
    if (!next || next < ac.currentTime) next = ac.currentTime + 0.05;
    while (next < ac.currentTime + 0.25) {
      const t = next - ac.currentTime, bar = Math.floor(step / 8) % 8, s = step % 8, ch = CH[bar % 4]!;
      const hz = (n: number) => root * 2 ** (n / 12);
      const m = MEL[bar]![s]!;
      if (m >= 0) tone(hz(m + 12), t, 0.2, 0.5, 'triangle', undefined, music);
      if (s % 4 === 0) tone(hz(ch[0]! - 12), t, 0.3, 0.7, 'sine', undefined, music);
      if (s % 4 === 2) for (const n of ch) tone(hz(n), t, 0.12, 0.22, 'triangle', undefined, music);
      next += 30 / bpm; step++;
    }
  }, 60);
}
export function hurryMusic() { bpm = 146; }
export function stopMusic() { clearInterval(timer); timer = 0; }

export function buzz(p: number | number[]) { if (store.vib) try { navigator.vibrate?.(p); } catch { /* 미지원 */ } }
