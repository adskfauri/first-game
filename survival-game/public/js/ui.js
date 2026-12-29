// HUD·가방·루팅·지도·사망 화면 (DOM)
import { ITEMS, RECIPES, iconSvg } from './items.js';
import { W, H, ROADS, ROAD_W } from './world.js';
import { clamp } from './util.js';

const $ = (s, r = document) => r.querySelector(s);
const el = (h) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; };
const IC = {
  blood: '<path d="M12 3c4 6 6 8 6 12a6 6 0 0 1-12 0c0-4 2-6 6-12z"/>', virus: '<circle cx="12" cy="12" r="5"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5M5 5l3.5 3.5M15.5 15.5L19 19M19 5l-3.5 3.5M8.5 15.5L5 19" stroke="currentColor" stroke-width="2"/>', food: '<path d="M7 2v8a2 2 0 0 0 1 2v10h2V12a2 2 0 0 0 1-2V2h-1v6H9V2H8v6H7zM15 2c-2 2-2 8 0 10v10h2V2z"/>', drop: '<path d="M12 3c4 6 6 8 6 12a6 6 0 0 1-12 0c0-4 2-6 6-12z" opacity=".8"/>', zzz: '<path d="M4 5h8v2l-5 6h5v2H4v-2l5-6H4zM14 11h6v2l-3 4h3v2h-6v-2l3-4h-3z"/>', lung: '<path d="M11 3h2v8c5-4 8 2 7 9-3 2-7 1-7-4h-2c0 5-4 6-7 4-1-7 2-13 7-9z"/>', bag: '<path d="M8 7a4 4 0 0 1 8 0h2l1 14H5L6 7zm2 0h4a2 2 0 0 0-4 0z"/>', dark: '<path d="M15 3a9 9 0 1 0 6 13A8 8 0 0 1 15 3z"/>', hand: '<path d="M7 12V6a1.5 1.5 0 0 1 3 0v4-6a1.5 1.5 0 0 1 3 0v6-5a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v7c0 5-3 7-6 7s-5-2-9-8c1-2 2-1 3-1z"/>',
};
const svg = (k) => `<svg viewBox="0 0 24 24" fill="currentColor">${IC[k]}</svg>`;
export const CAUSE = { bleed: '과다 출혈', infect: '상처 감염', starve: '굶주림', thirst: '탈수', front: '정면 전투에서 쓰러짐', blind: '시야 사각에서 습격당함', noise: '소음에 이끌린 좀비에게 당함', horde: '무리에 짓밟힘' };
const TIP = { bleed: '출혈은 멈추지 않는다. 붕대를 핫바에 두고 바로 감자.', infect: '감염은 항생제로만 완전히 낫는다. 약국을 먼저 털자.', starve: '통조림은 상하지 않는다. 편의점과 찬장을 우선 수색하자.', thirst: '4일차까지는 싱크대에서 병을 채울 수 있다.', front: '팔을 드는 예고 동작이 보이면 물러나거나 밀쳐내자.', blind: '화면 가장자리의 붉은 표시는 뒤쪽 위협이다.', noise: '바닥에 퍼지는 링 안의 좀비는 모두 그 소리를 듣는다.', horde: '해가 지기 전에 문마다 판자를 2장 이상 박아 두자.' };

export class UI {
  constructor(api) { this.api = api; this.panel = null; this.loot = null; this.tab = 'bag'; this.thr = []; this.hudT = 0; const h = $('#hot'); for (let i = 0; i < 5; i++) { const b = el(`<button type="button" class="slot"><i>${i + 1}</i><span></span><b></b></button>`); b.addEventListener('pointerdown', (e) => { e.preventDefault(); api.act('hot' + i); }); h.append(b); } this.slots = [...h.children];
    for (let i = 0; i < 8; i++) { const t = el('<div class="threat"></div>'); $('#threats').append(t); this.thr.push(t); }
    $('#close').onclick = () => this.close(); $('#panel').addEventListener('click', (e) => { if (e.target.id === 'panel') this.close(); }); for (const b of document.querySelectorAll('[data-tab]')) b.onclick = () => { this.tab = b.dataset.tab; this.loot = null; this.draw(); };
    $('#prompt').addEventListener('pointerdown', (e) => { e.preventDefault(); api.act('interact'); }); $('#list').addEventListener('click', (e) => this.click(e)); $('#lootlist').addEventListener('click', (e) => this.click(e)); $('#takeall').onclick = () => this.takeAll(); }
  toast(m, bad) { const t = el(`<div class="${bad ? 'bad' : ''}"></div>`); t.textContent = m; const box = $('#toasts'); if (box.lastChild?.textContent === m) box.lastChild.remove(); box.append(t); while (box.children.length > 3) box.firstChild.remove(); setTimeout(() => t.classList.add('out'), 2600); setTimeout(() => t.remove(), 3100); }
  place(b) { const p = $('#place'); p.textContent = b.name; p.classList.remove('show'); void p.offsetWidth; p.classList.add('show'); }

  // ── HUD ──
  hud(g, r, dt) {
    const p = g.p; this.hudT -= dt; this.threats(g, r); const t = !g.sleep && !p.act && !this.panel && !p.dead ? g.target() : null; this.tgt = t; const pr = $('#prompt'); pr.hidden = !t; if (t) { const low = t.z < 0.5, s = r.project(t.x, t.y, low ? 0 : t.z + 0.35), me = r.project(g.p.x, g.p.y, 0); if (low) s.y = Math.max(s.y, me.y) + 52; else if (Math.abs(s.x - me.x) < 90 && s.y > me.y - 95 && s.y < me.y + 36) s.y = me.y + 60; pr.style.transform = `translate(${clamp(s.x, 80, r.cssW - 80)}px,${clamp(s.y, 90, r.cssH - 60)}px) translate(-50%,-100%)`; const tx = t.label; if (pr.dataset.t !== tx) { pr.dataset.t = tx; pr.lastElementChild.textContent = tx; } pr.classList.toggle('dim', !!t.empty); }
    const a = p.act, ga = $('#gauge'); ga.hidden = !a && !p.grab; if (a) { ga.className = ''; ga.firstElementChild.textContent = a.label; ga.lastElementChild.firstElementChild.style.width = Math.min(100, (a.t / a.T) * 100) + '%'; } else if (p.grab) { ga.className = 'grab'; ga.firstElementChild.textContent = document.body.classList.contains('touch') ? '붙잡혔다! 밀치기 연타' : '붙잡혔다! Space 연타'; ga.lastElementChild.firstElementChild.style.width = Math.min(100, p.struggle * 100) + '%'; }
    if (this.hudT > 0) return; this.hudT = 0.12;
    for (const [k, v] of [['hp', p.hp], ['stam', p.stam], ['food', p.food], ['water', p.water]]) { const b = $(`#b-${k}`); b.style.width = clamp(v, 0, 100) + '%'; b.parentElement.parentElement.classList.toggle('low', v < 25); }
    const h = Math.floor(g.hour), m = Math.floor((g.hour % 1) * 6) * 10; this.text('#clock', `${g.day}일차 ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`); this.text('#kills', `처치 ${g.stats.kills}`); $('#clockbox').classList.toggle('night', g.night);
    const w = p.weapon, d = g.weaponDef(); this.text('#wname', d.name); this.text('#wammo', d.kind === 'gun' ? `${w.mag} / ${g.count(d.ammo)}${p.reload > 0 ? ' 장전 중' : ''}` : w ? `내구도 ${Math.ceil((w.dur / d.dur) * 100)}%` : ''); $('#batt').hidden = !g.count('flashlight'); $('#batt i').style.width = p.batt + '%'; $('#batt').classList.toggle('low', p.batt < 20);
    this.moodles(g); this.slots.forEach((s, i) => { const id = p.hot[i], n = id ? g.count(id) : 0, key = `${id}|${n}|${p.weapon?.id === id}`; if (s.dataset.k === key) return; s.dataset.k = key; s.children[1].innerHTML = id ? iconSvg(id) : ''; s.children[2].textContent = n > 1 ? n : ''; s.classList.toggle('none', !n); s.classList.toggle('eq', !!id && p.weapon?.id === id); s.setAttribute('aria-label', id ? ITEMS[id].name : '빈 칸'); });
    const o = g.objective(); this.text('#goal span', o.text); const ar = $('#goal i'); ar.hidden = !o.to; if (o.to) { const s1 = [-(o.to.x - p.x) + (o.to.y - p.y), (o.to.x - p.x) + (o.to.y - p.y)]; ar.style.transform = `rotate(${Math.atan2(s1[1] * 0.75, s1[0])}rad)`; this.text('#goal b', `${Math.round(Math.hypot(o.to.x - p.x, o.to.y - p.y))}m`); } else this.text('#goal b', '');
    $('[data-act=board]').classList.toggle('gone', !g.canBarricade()); $('[data-act=reload]').classList.toggle('gone', d.kind !== 'gun'); $('[data-act=flash]').classList.toggle('lit', p.flash); $('[data-act=interact]').classList.toggle('lit', !!t && !t.empty); $('[data-act=shove]').classList.toggle('alarm', !!p.grab); $('#boardhint').hidden = !g.canBarricade() || !!a;
  }
  text(s, v) { const e = $(s); if (e.textContent !== v) e.textContent = v; }
  moodles(g) {
    const p = g.p, L = [], lv = (v, a, b, c) => (v >= c ? 3 : v >= b ? 2 : v >= a ? 1 : 0), add = (k, n, names) => { if (n) L.push([k, n, names[n - 1]]); };
    add('blood', p.bleed, ['출혈', '심한 출혈', '대량 출혈']); add('virus', lv(p.infect, 0.1, 40, 75), ['감염', '감염 악화', '패혈증']); add('food', lv(100 - p.food, 60, 80, 95), ['출출함', '배고픔', '굶주림']); add('drop', lv(100 - p.water, 60, 80, 95), ['목마름', '갈증', '탈수']); add('zzz', lv(p.fatigue, 55, 75, 90), ['피곤함', '몹시 피곤', '탈진']); add('lung', lv(100 - p.stam, 70, 88, 97), ['숨참', '헐떡임', '기진맥진']); add('bag', lv(g.weight() / g.cap(), 0.85, 0.95, 1), ['무거움', '과적', '한계']); if (p.sneak) L.push(['hand', 0, '은신']);
    const k = L.map((v) => v.join()).join('|'); if (k === this.mk) return; this.mk = k; $('#moodles').innerHTML = L.map(([i, n, t]) => `<div class="m${n}">${svg(i)}<span>${t}</span></div>`).join('');
  }
  /** 화면 밖·뒤쪽에서 쫓아오는 좀비 방향 */
  threats(g, r) {
    const p = g.p, L = []; for (const z of g.zombies) { if (z.st !== 'chase' && z.st !== 'bash') continue; const d = Math.hypot(z.x - p.x, z.y - p.y); if (d > 24) continue; const s = r.project(z.x, z.y, 1), off = s.x < 24 || s.y < 40 || s.x > r.cssW - 24 || s.y > r.cssH - 40, behind = d < 7 && Math.cos(Math.atan2(z.y - p.y, z.x - p.x) - p.a) < -0.1; if (off || z.vis < 0.4 || behind) { const dx = -(z.x - p.x) + (z.y - p.y), dy = ((z.x - p.x) + (z.y - p.y)) * 0.73; L.push([d, Math.atan2(dy, dx)]); } }
    L.sort((a, b) => a[0] - b[0]); const out = []; for (const q of L) if (!out.some((o) => Math.abs(Math.atan2(Math.sin(o[1] - q[1]), Math.cos(o[1] - q[1]))) < 0.35)) out.push(q);
    this.threatN = Math.min(8, out.length); this.thr.forEach((t, i) => { const q = p.dead ? null : out[i]; t.style.opacity = q ? clamp(1.25 - q[0] / 22, 0.35, 1) : 0; if (!q) return; const cx = r.cssW / 2, cy = r.cssH / 2, c = Math.cos(q[1]), s = Math.sin(q[1]), k = Math.min((cx - 26) / Math.abs(c || 1e-6), (cy - 26) / Math.abs(s || 1e-6)); t.style.transform = `translate(${cx + c * k}px,${cy + s * k}px) translate(-50%,-50%) rotate(${q[1]}rad) scale(${clamp(1.35 - q[0] / 24, 0.7, 1.3)})`; });
  }

  // ── 가방/루팅 패널 ──
  open(tab = this.tab) { this.tab = tab; this.loot = null; this.panel = true; $('#panel').hidden = false; this.draw(); }
  openLoot(c) { this.loot = c; this.tab = 'bag'; this.panel = true; $('#panel').hidden = false; this.draw(); }
  close() { this.panel = null; this.loot = null; $('#panel').hidden = true; }
  toggle(tab) { if (this.panel && this.tab === tab && !this.loot) this.close(); else this.open(tab); }
  row(it, i, kind) {
    const d = ITEMS[it.id], g = this.api.game(), w = (d.w * it.n).toFixed(1), eq = g.p.weapon === it, sub = it.dur !== undefined ? `내구도 ${Math.ceil((it.dur / d.dur) * 100)}%` : it.mag !== undefined ? `장전 ${it.mag}/${d.mag}` : d.desc;
    if (kind === 'loot') return `<li><button type="button" class="take" data-take="${i}"><span class="ic">${iconSvg(it.id)}</span><span class="tx"><b>${d.name}${it.n > 1 ? ` ×${it.n}` : ''}</b><small>${sub}</small></span><em>${w}kg</em></button></li>`;
    const act = { food: d.food > 5 || !d.water ? '먹기' : '마시기', med: '치료', melee: eq ? '해제' : '장착', gun: eq ? '해제' : '장착', tool: it.id === 'flashlight' ? (g.p.flash ? '끄기' : '켜기') : '충전' }[d.kind], pin = d.kind !== 'mat' && d.kind !== 'ammo', on = g.p.hot.includes(it.id);
    return `<li class="${eq ? 'eq' : ''}"><span class="ic">${iconSvg(it.id)}</span><span class="tx"><b>${d.name}${it.n > 1 ? ` ×${it.n}` : ''}</b><small>${sub} · ${w}kg</small></span>${act ? `<button type="button" data-use="${i}">${act}</button>` : ''}${pin ? `<button type="button" class="sm ${on ? 'on' : ''}" data-pin="${i}" aria-label="핫바">핫바</button>` : ''}<button type="button" class="sm" data-drop="${i}">버리기</button></li>`;
  }
  draw() {
    const g = this.api.game(); if (!this.panel || !g) return; const p = g.p; for (const b of document.querySelectorAll('[data-tab]')) b.classList.toggle('on', b.dataset.tab === this.tab && !this.loot); const w = g.weight(), cap = g.cap(); $('#wt').textContent = `${w.toFixed(1)} / ${cap}kg · ${p.inv.length}/${g.slots()}칸${p.bag ? ' · ' + ITEMS[p.bag].name : ''}`; $('#wt').classList.toggle('bad', w > cap * 0.85);
    $('#lootbox').hidden = !this.loot; $('#panel').classList.toggle('two', !!this.loot); if (this.loot) { $('#lootname').textContent = this.loot.name; $('#lootlist').innerHTML = this.loot.items.map((it, i) => this.row(it, i, 'loot')).join('') || '<li class="none">비었다</li>'; $('#takeall').disabled = !this.loot.items.length; }
    const list = $('#list'), map = $('#map'); map.hidden = this.tab !== 'map'; list.hidden = this.tab === 'map'; if (this.tab === 'bag') list.innerHTML = p.inv.map((it, i) => this.row(it, i)).join('') || '<li class="none">가방이 비었다. 가구를 수색하자.</li>';
    if (this.tab === 'craft') list.innerHTML = RECIPES.map((r, i) => `<li class="${g.canCraft(r) ? '' : 'no'}"><span class="ic">${iconSvg(r.out ?? 'tape')}</span><span class="tx"><b>${r.name ?? ITEMS[r.out].name}${r.n > 1 ? ` ×${r.n}` : ''}</b><small>${Object.entries(r.need).map(([k, n]) => `<u class="${g.count(k) >= n ? '' : 'lack'}">${ITEMS[k].name} ${g.count(k)}/${n}</u>`).join(' ')} ${r.desc ?? ''}</small></span><button type="button" data-craft="${i}" ${g.canCraft(r) ? '' : 'disabled'}>만들기</button></li>`).join('') + `<li class="tip"><span class="tx"><b>문 바리케이드</b><small>닫힌 문 앞에서 B 또는 [막기] 버튼. 판자 1 + 못 2, 문마다 4장까지. 망치가 있으면 빠르다. 현재 판자 ${g.count('plank')}, 못 ${g.count('nail')}</small></span></li>`;
    if (this.tab === 'map') this.map(g);
  }
  click(e) {
    const b = e.target.closest('button'); if (!b) return; const g = this.api.game(), d = b.dataset, p = g.p;
    if (d.take !== undefined) this.take(+d.take); if (d.use !== undefined) g.use(p.inv[+d.use]); if (d.drop !== undefined) g.dropItem(p.inv[+d.drop]); if (d.craft !== undefined) { g.craft(RECIPES[+d.craft]); }
    if (d.pin !== undefined) { const id = p.inv[+d.pin].id, i = p.hot.indexOf(id); if (i >= 0) p.hot[i] = null; else { let k = p.hot.findIndex((v) => !v || !g.count(v)); if (k < 0) k = 4; p.hot[k] = id; } } this.draw();
  }
  take(i) { const g = this.api.game(), it = this.loot.items[i]; if (!it) return; const n = g.give(it); if (!n) return; it.n -= n; if (it.n <= 0) this.loot.items.splice(i, 1); g.sfx('pickup'); if (!this.loot.items.length) this.close(); else this.draw(); }
  takeAll() { const g = this.api.game(), L = this.loot.items; for (let i = L.length - 1; i >= 0; i--) { const n = g.give(L[i], true); L[i].n -= n; if (L[i].n <= 0) L.splice(i, 1); } g.sfx('pickup'); if (L.length) { g.toast('가방이 가득 차 일부를 남겼다', 1); this.draw(); } else this.close(); }
  map(g) {
    const c = $('#map'), S = 640, x = c.getContext('2d'); c.width = c.height = S; x.fillStyle = '#23241f'; x.fillRect(0, 0, S, S); x.save(); x.translate(S / 2, S / 2); const k = (S / (W * 1.4142)) * 0.98; x.transform(-0.7071 * k, 0.7071 * k, 0.7071 * k, 0.7071 * k, 0, 0); x.translate(-W / 2, -H / 2); x.fillStyle = '#34362d'; x.fillRect(0, 0, W, H); x.fillStyle = '#4b4b47'; for (const a of ROADS) { x.fillRect(a, 0, ROAD_W, H); x.fillRect(0, a, W, ROAD_W); } x.fillStyle = '#3b4632'; x.fillRect(4, 45, 30, 30);
    for (const b of g.world.buildings) { x.fillStyle = b.home ? '#a07a3c' : g.visited.has(b.i) ? '#77766a' : '#55544c'; x.fillRect(b.x, b.y, b.w, b.h); } x.fillStyle = '#e8d9a8'; x.beginPath(); x.arc(g.p.x, g.p.y, 1.7, 0, 7); x.fill(); x.strokeStyle = '#e8d9a8'; x.lineWidth = 0.8; x.beginPath(); x.moveTo(g.p.x, g.p.y); x.lineTo(g.p.x + Math.cos(g.p.a) * 4, g.p.y + Math.sin(g.p.a) * 4); x.stroke(); x.restore();
    x.font = '600 17px sans-serif'; x.textAlign = 'center'; const P = (a, b) => [S / 2 + (-(a - W / 2) + (b - H / 2)) * 0.7071 * k, S / 2 + ((a - W / 2) + (b - H / 2)) * 0.7071 * k]; const pub = ['conv', 'pharm', 'police', 'hardware', 'rest', 'ware']; for (const b of g.world.buildings) if (b.home || g.visited.has(b.i) || pub.includes(b.type)) { const [u, v] = P(b.x + b.w / 2, b.y + b.h / 2); x.lineWidth = 4; x.strokeStyle = '#1a1b17'; x.strokeText(b.name, u, v - 14); x.fillStyle = b.home ? '#f0c878' : '#d9d5c5'; x.fillText(b.name, u, v - 14); } const [u, v] = P(18, 60); x.fillStyle = '#a9b890'; x.fillText('공원', u, v);
  }

  // ── 사망 ──
  dead(o) { this.close(); const s = $('#dead'); s.hidden = false; $('#d-cause').textContent = CAUSE[o.cause]; $('#d-by').textContent = o.by && o.by !== o.cause ? `결정적 계기: ${CAUSE[o.by]}` : ''; $('#d-stats').innerHTML = [['생존', `${o.days}일차 (${o.hours}시간)`], ['처치', o.kills], ['파밍', o.loot + '곳'], ['바리케이드', o.boards + '장'], ['발사', o.shots + '발']].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join(''); $('#d-tip').textContent = TIP[o.cause]; }
  records(list) { $('#records').innerHTML = list.length ? list.map((o, i) => `<li><b>${i + 1}</b><span>${o.days}일차 · ${o.hours}시간</span><span>처치 ${o.kills} · 파밍 ${o.loot}</span><small>${CAUSE[o.cause] ?? ''} ${o.date}</small></li>`).join('') : '<li class="none">아직 기록이 없다</li>'; }
}
