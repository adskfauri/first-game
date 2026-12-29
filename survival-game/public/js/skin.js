// 화면 조작부의 겉모습: 동네에서 주워 온 표지판과 철판. 무늬는 한 번만 그려 CSS 배경으로 쓴다
import { rng } from './util.js';

const cut = 'stroke="#12130f" stroke-width="1.5" fill="none"';
const bar = (w, d) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const wrap = (s) => `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${s}</svg>`;
/** 동작 버튼 그림. 손전등을 켠 채 흘끗 봐도 읽히도록 속을 채운 그림으로 통일한다 */
const ACT = {
  fist: `<path d="M5 10.2a1.9 1.9 0 013.5-1V7.3a1.9 1.9 0 013.7 0v-.5a1.9 1.9 0 013.7.2v.7a1.8 1.8 0 013.5.5V14c0 4-2.3 6.5-6.2 6.5-3.6 0-5.2-1.7-6.6-4.4L5 13z"/><path d="M8.5 9.2v3M12.2 7.5v4.6M15.9 8v4M6 13.5h6.5a1.8 1.8 0 010 3.5H10" ${cut}/>`,
  melee: `<path d="M21 2.8c1.2 1.2 1.1 2.9-.1 4.3L9.3 17.6 6.5 14.8 17 3.1c1.3-1.4 2.9-1.4 4-.3z"/>${bar(2, 'M7.5 16.6L4 20.1M2.9 18.9l2.3 2.3')}${bar(1.7, 'M4 11.5C4.3 7.6 6.3 4.9 9.7 3.3M7.7 11.3c.3-1.8 1.2-3.2 2.6-4.2')}`,
  gun: `<path d="M2 6.5h19.2l.8 1.6v3h-7.7l-.7 2.2c-.3.9-.9 1.3-1.9 1.3H9.3L8 20.5H3l2-8.4-3-1z"/><path d="M9.8 11.3l-.5 2.6h2.2c.6 0 .9-.3 1-.8l.4-1.8M4.5 8.6h14" ${cut}/>`,
  interact: `${bar(2.5, 'M8.3 12.5V6.6M11.5 11.5V4.4M14.7 11.5V5.2M17.8 13V7.8')}<path d="M7.1 11.5h11.9V15c0 3.9-2.3 6.2-5.8 6.2-3 0-4.7-1.3-6.2-3.8l-3.6-4.7c.9-1.2 2.2-1.2 3.7.3z"/>`,
  shove: `${bar(3.2, 'M3.8 12h9M9.3 7.2L14.1 12l-4.8 4.8')}${bar(2.8, 'M18.3 4.2v5.3l1.5 2.5-1.5 2.5v5.3')}`,
  run: `<circle cx="15.3" cy="4.2" r="2.3"/>${bar(2.7, 'M13 9l-2.3 5.3 3.8 2.6.7 4.3M10.5 15.5l-1.8 3.2-4.7.3M13 9l3.2 3.3 3.3-.6M12.7 8.7L8.7 9l-2.2 3')}`,
  sneak: `<circle cx="16.3" cy="6.8" r="2.3"/>${bar(2.7, 'M13.8 11.3l-6 2.5 5 2.7-.5 4M7.8 14.2L5.3 20.2H3.8M14 11.5l2.3 3.2 3.2.3')}`,
  flash: `<path d="M2.5 9.7c0-.5.3-.8.8-.8h7.4l3.6-2.7c.5-.3 1-.1 1 .5v10.6c0 .6-.5.8-1 .5l-3.6-2.7H3.3c-.5 0-.8-.3-.8-.8z"/><path d="M11 9.2v5.6M5.2 12h2.6" ${cut}/>${bar(2, 'M18.3 12h3.5M18 7.5l2.8-2M18 16.5l2.8 2')}`,
  bag: `${bar(1.8, 'M9 5V4.3C9 3.2 9.8 2.6 12 2.6s3 .6 3 1.7V5')}<path d="M5.8 10.5C5.8 6.7 8 4.7 12 4.7s6.2 2 6.2 5.8V20c0 .8-.5 1.3-1.3 1.3H7.1c-.8 0-1.3-.5-1.3-1.3zM2.7 13.2c0-.9.7-1.5 2-1.5V19c-1.3 0-2-.6-2-1.5zM21.3 13.2c0-.9-.7-1.5-2-1.5V19c1.3 0 2-.6 2-1.5z"/><path d="M8.3 14.2h7.4v4.6H8.3zM9 9.5h6M12 14.2v1.8" ${cut}/>`,
  reload: '<path d="M3.5 9.5C3.5 6.5 4.5 4.3 5.9 3c1.4 1.3 2.4 3.5 2.4 6.5zM9.6 9.5c0-3 1-5.2 2.4-6.5 1.4 1.3 2.4 3.5 2.4 6.5zM15.7 9.5c0-3 1-5.2 2.4-6.5 1.4 1.3 2.4 3.5 2.4 6.5zM3.5 10.9h4.8V19H3.5zM9.6 10.9h4.8V19H9.6zM15.7 10.9h4.8V19h-4.8zM3 20.2h5.8v1.5H3zM9.1 20.2h5.8v1.5H9.1zM15.2 20.2H21v1.5h-5.8z"/>',
  board: '<path d="M2.3 7.2L20.8 3.5l1 4.7L3.3 12zM2.7 13.7l18.6-.7.2 4.8-18.6.7z"/><circle cx="5.5" cy="9" r=".9" fill="#12130f"/><circle cx="18.5" cy="6.4" r=".9" fill="#12130f"/><circle cx="5.6" cy="16.1" r=".9" fill="#12130f"/><circle cx="18.5" cy="15.5" r=".9" fill="#12130f"/>',
  pause: '<path d="M6 4.5h4.3v15H6zM13.7 4.5H18v15h-4.3z"/>',
  hp: '<path d="M12 20.8C5.5 16 2.6 12.7 2.6 8.7 2.6 5.7 4.8 3.7 7.4 3.7c1.9 0 3.5 1 4.6 2.8 1.1-1.8 2.7-2.8 4.6-2.8 2.6 0 4.8 2 4.8 5 0 4-2.9 7.3-9.4 12.1z"/>',
  stam: '<path d="M14.5 1.8L4.5 13.7h6L8.7 22.2 19.5 9.7h-6.3z"/>',
  food: `<path d="M5.2 2.5v5.7c0 1.8.8 2.9 2.1 3.3V20.2a1.4 1.4 0 002.8 0V11.5c1.3-.4 2.1-1.5 2.1-3.3V2.5h-1.5v5h-1.2v-5H7.9v5H6.7v-5zM18.3 2.3c-2.6 1.2-4 4.2-4 8.2 0 2 .7 3 2 3.3v6.4a1.4 1.4 0 002.8 0V2.6c0-.4-.4-.5-.8-.3z"/>`,
  water: `<path d="M12 2c4.6 5.7 6.7 9 6.7 12.7a6.7 6.7 0 01-13.4 0C5.3 11 7.4 7.7 12 2z"/><path d="M8.3 14.8c.1 2 1.2 3.3 3 3.7" ${cut}/>`,
  night: '<path d="M14.5 2.5a9.8 9.8 0 107.3 13.2A8.5 8.5 0 0114.5 2.5z"/>',
  day: `<circle cx="12" cy="12" r="4.7"/>${bar(2.1, 'M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4')}`,
};
export const glyph = (k) => wrap(ACT[k]);

const S = 224, C = S / 2;
const sheet = (f, w = S, h = S) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), rng(w * 7 + h)); return `url(${c.toDataURL()})`; };
/** 모서리를 쳐 낸 판. r은 반폭, k는 잘라 낸 비율. 손으로 두드린 듯 조금씩 어긋난다 */
function outline(x, r, k, R = null) {
  const c = r * k, P = [[-r + c, -r], [r - c, -r], [r, -r + c], [r, r - c], [r - c, r], [-r + c, r], [-r, r - c], [-r, -r + c]].map(([a, b]) => (R ? [C + a + (R() - 0.5) * 3, C + b + (R() - 0.5) * 3] : [C + a, C + b]));
  x.beginPath(); const n = P.length, q = r * 0.1; for (let i = 0; i < n; i++) { const [a, b] = P[i], [u, v] = P[(i + 1) % n], [s, t] = P[(i + n - 1) % n], d = Math.hypot(a - s, b - t), e = Math.hypot(u - a, v - b); const A = [a - ((a - s) / d) * q, b - ((b - t) / d) * q], B = [a + ((u - a) / e) * q, b + ((v - b) / e) * q]; if (i) x.lineTo(...A); else x.moveTo(...A); x.quadraticCurveTo(a, b, ...B); } x.closePath();
}
/** 칠이 벗겨진 철판 한 장 */
function plate({ hi, mid, lo, k, rim, edge = '#a59d86', wear = 1, bolts = 0 }) {
  return sheet((x, R) => {
    const r = C - 16;
    x.save(); x.shadowColor = 'rgba(0,0,0,.75)'; x.shadowBlur = 11; x.shadowOffsetY = 6; outline(x, r, k, rng(9)); x.fillStyle = '#0c0d0b'; x.fill(); x.restore();
    x.save(); outline(x, r, k, rng(9)); x.clip(); const g = x.createLinearGradient(C - r * 0.5, C - r, C + r * 0.4, C + r); g.addColorStop(0, hi); g.addColorStop(0.45, mid); g.addColorStop(1, lo); x.fillStyle = g; x.fillRect(0, 0, S, S);
    for (let i = 0; i < 1500; i++) { x.fillStyle = R() < 0.5 ? `rgba(0,0,0,${R() * 0.13})` : `rgba(255,240,205,${R() * 0.06})`; x.fillRect(R() * S, R() * S, 1 + R() * 2.5, 1 + R() * 1.5); } // 칠의 거친 결
    for (let i = 0; i < 7; i++) { const a = R() * S, b = R() * S, q = 14 + R() * 34, s = x.createRadialGradient(a, b, 0, a, b, q); s.addColorStop(0, `rgba(66,34,14,${0.12 + R() * 0.2})`); s.addColorStop(1, 'rgba(66,34,14,0)'); x.fillStyle = s; x.fillRect(0, 0, S, S); } // 녹
    x.lineCap = 'round'; for (let i = 0; i < 26 * wear; i++) { const a = R() * S, b = R() * S, t = -0.6 + (R() - 0.5) * 1.1, l = 6 + R() * R() * 70; x.strokeStyle = R() < 0.55 ? `rgba(214,204,176,${0.05 + R() * 0.17})` : `rgba(0,0,0,${0.15 + R() * 0.25})`; x.lineWidth = 0.6 + R() * 1.1; x.beginPath(); x.moveTo(a, b); x.lineTo(a + Math.cos(t) * l, b + Math.sin(t) * l); x.stroke(); }
    if (rim) { outline(x, r * 0.86, k, rng(4)); x.lineWidth = 4.5; x.strokeStyle = rim; x.stroke(); } // 표지판 테두리 칠
    x.globalCompositeOperation = 'source-atop'; const n = 300 * wear; for (let i = 0; i < n; i++) { const t = R() * 6.283, d = r * (0.93 + R() * 0.13) * Math.min(1.09, 1 / Math.max(Math.abs(Math.cos(t)), Math.abs(Math.sin(t)))); x.fillStyle = R() < 0.6 ? edge : '#3a2415'; x.globalAlpha = 0.15 + R() * 0.55; x.beginPath(); x.ellipse(C + Math.cos(t) * d, C + Math.sin(t) * d, 1 + R() * 4.5, 0.7 + R() * 1.8, t + 1.57, 0, 7); x.fill(); } x.globalAlpha = 1; // 모서리부터 벗겨진 칠
    outline(x, r - 1.5, k, rng(9)); const b = x.createLinearGradient(0, C - r, 0, C + r); b.addColorStop(0, 'rgba(255,244,214,.62)'); b.addColorStop(0.3, 'rgba(255,244,214,.12)'); b.addColorStop(0.7, 'rgba(0,0,0,.2)'); b.addColorStop(1, 'rgba(0,0,0,.8)'); x.lineWidth = 5; x.strokeStyle = b; x.stroke(); x.restore();
    for (let i = 0; i < bolts; i++) { const a = C + (i % 2 ? 1 : -1) * r * 0.66, y = C - r * 0.66 * (i < 2 ? 1 : -1); const s = x.createRadialGradient(a - 2, y - 3, 1, a, y, 9); s.addColorStop(0, '#b3ab93'); s.addColorStop(0.55, '#5b574a'); s.addColorStop(1, '#1b1b17'); x.fillStyle = 'rgba(0,0,0,.6)'; x.beginPath(); x.arc(a, y + 2, 10, 0, 7); x.fill(); x.fillStyle = s; x.beginPath(); x.arc(a, y, 8, 0, 7); x.fill(); x.strokeStyle = 'rgba(0,0,0,.7)'; x.lineWidth = 2; x.beginPath(); x.moveTo(a - 4, y - 3); x.lineTo(a + 4, y + 3); x.stroke(); }
  });
}
/** 이동 스틱: 홈이 파인 고무 손잡이와 방향 표시가 있는 받침 */
const knob = () => sheet((x) => { x.save(); x.shadowColor = 'rgba(0,0,0,.8)'; x.shadowBlur = 12; x.shadowOffsetY = 7; x.fillStyle = '#171815'; x.beginPath(); x.arc(C, C, 92, 0, 7); x.fill(); x.restore(); const g = x.createLinearGradient(60, 20, 160, 210); g.addColorStop(0, '#6d695a'); g.addColorStop(0.5, '#3b3a32'); g.addColorStop(1, '#1b1b17'); x.fillStyle = g; x.beginPath(); x.arc(C, C, 90, 0, 7); x.fill(); for (let i = 0; i < 30; i++) { const a = (i / 30) * 6.283; x.strokeStyle = 'rgba(0,0,0,.55)'; x.lineWidth = 5; x.beginPath(); x.moveTo(C + Math.cos(a) * 76, C + Math.sin(a) * 76); x.lineTo(C + Math.cos(a) * 89, C + Math.sin(a) * 89); x.stroke(); } for (const [r, a, b] of [[70, '#0f100e', '#8d8874'], [48, '#8d8874', '#0f100e'], [26, '#0f100e', '#8d8874']]) { const s = x.createLinearGradient(0, C - r, 0, C + r); s.addColorStop(0, a); s.addColorStop(1, b); x.strokeStyle = s; x.globalAlpha = 0.6; x.lineWidth = 4; x.beginPath(); x.arc(C, C, r, 0, 7); x.stroke(); x.globalAlpha = 1; } });
const pad = () => sheet((x) => { const g = x.createRadialGradient(C, C, 30, C, C, 108); g.addColorStop(0, 'rgba(8,9,8,.14)'); g.addColorStop(0.75, 'rgba(8,9,8,.4)'); g.addColorStop(1, 'rgba(8,9,8,.66)'); x.fillStyle = g; x.beginPath(); x.arc(C, C, 108, 0, 7); x.fill(); x.lineWidth = 3; x.strokeStyle = 'rgba(205,194,162,.4)'; for (let i = 0; i < 4; i++) { x.beginPath(); x.arc(C, C, 105, i * 1.5708 + 0.3, i * 1.5708 + 1.27); x.stroke(); } x.fillStyle = 'rgba(222,211,178,.62)'; for (let i = 0; i < 4; i++) { x.save(); x.translate(C, C); x.rotate(i * 1.5708); x.beginPath(); x.moveTo(0, -103); x.lineTo(11, -89); x.lineTo(0, -93); x.lineTo(-11, -89); x.fill(); x.restore(); } });
/** 목표 쪽지: 찢어 낸 골판지와 종이테이프 */
const note = () => sheet((x, R) => {
  const w = 640, h = 96, edge = (y0, s) => { const L = []; for (let i = 0; i <= 80; i++) L.push([8 + (i / 80) * (w - 16), y0 + s * (R() * R() * 7)]); return L; }, top = edge(12, -1), bot = edge(h - 14, 1).reverse();
  x.beginPath(); [...top, [w - 5, h * 0.3], [w - 11, h * 0.52], [w - 6, h * 0.7], ...bot, [6, h * 0.68], [11, h * 0.45], [5, h * 0.28]].forEach((p, i) => (i ? x.lineTo(...p) : x.moveTo(...p))); x.closePath(); x.save(); x.shadowColor = 'rgba(0,0,0,.7)'; x.shadowBlur = 8; x.shadowOffsetY = 4; const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#c3b48c'); g.addColorStop(0.5, '#b7a67c'); g.addColorStop(1, '#a3916a'); x.fillStyle = g; x.fill(); x.restore(); x.save(); x.clip();
  for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(74,52,26,${R() * 0.09})`; x.fillRect(0, (i / 90) * h, w, 1); } for (let i = 0; i < 1100; i++) { x.fillStyle = R() < 0.6 ? `rgba(60,40,18,${R() * 0.22})` : `rgba(255,246,214,${R() * 0.22})`; x.fillRect(R() * w, R() * h, 1 + R() * 5, 1); } for (const [a, b, r] of [[90, 80, 60], [520, 14, 74], [350, 90, 46]]) { const s = x.createRadialGradient(a, b, r * 0.4, a, b, r); s.addColorStop(0, 'rgba(70,44,18,.09)'); s.addColorStop(0.85, 'rgba(70,44,18,.24)'); s.addColorStop(1, 'rgba(70,44,18,0)'); x.fillStyle = s; x.fillRect(0, 0, w, h); } x.restore();
}, 640, 96);

/** 무늬를 만들어 CSS 변수로 넘긴다. 시작할 때 한 번만 부른다 */
export function skin() {
  const root = document.documentElement.style, put = (k, v) => root.setProperty('--' + k, v);
  put('p-steel', plate({ hi: '#5b5a4d', mid: '#37382f', lo: '#1c1d18', k: 0.5 }));
  put('p-red', plate({ hi: '#b8402a', mid: '#8c2517', lo: '#4d100a', k: 0.585, rim: 'rgba(226,212,182,.72)', wear: 1.5 }));
  put('p-amber', plate({ hi: '#e0aa45', mid: '#c08a2c', lo: '#83581a', k: 0.5, rim: 'rgba(24,20,12,.7)', edge: '#4a3a20', wear: 1.2 }));
  put('p-tag', plate({ hi: '#4a4a3f', mid: '#2d2e27', lo: '#171813', k: 0.2, wear: 0.7 }));
  put('knob', knob()); put('pad', pad()); put('note', note());
}
