// 시작점: 화면 전환, 게임 루프, 저장
import { Game } from './game.js';
import { Renderer } from './render.js';
import { Audio } from './audio.js';
import { Input } from './input.js';
import { UI } from './ui.js';
import { World } from './world.js';
import { clamp } from './util.js';

const $ = (s) => document.querySelector(s);
const KEY = { save: 'last-neighborhood:save', bak: 'last-neighborhood:backup', rec: 'last-neighborhood:records', opt: 'last-neighborhood:options' };
// 사생활 보호 모드 등에서 저장소가 막혀도 게임은 돌아가야 한다
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } }, del(k) { try { localStorage.removeItem(k); } catch { /* 저장소 없음 */ } } };
const qs = new URLSearchParams(location.search), opt = { mute: false, quality: null, ...store.get(KEY.opt) };
const quality = qs.get('q') ?? opt.quality ?? (matchMedia('(pointer: coarse)').matches ? 'mid' : 'high');

const audio = new Audio(); audio.muted = opt.mute;
let bakAt = 0, dirty = true, game = null, renderer = null, state = 'load', last = 0, saveT = 0, saveWarn = false, uiT = 0;
const ui = new UI({ game: () => game, act: (a, v) => act(a, v) });
const input = new Input(document, $('#view'), (a, v) => act(a, v));
const show = (id) => { for (const s of ['title', 'pause', 'dead']) $('#' + s).hidden = s !== id; document.body.dataset.state = state; };

function on(type, d, force) {
  if (type === 'toast') ui.toast(d.m, d.bad); else if (type === 'sfx') audio.play(d); else if (type === 'shake') renderer.shake = Math.max(renderer.shake, d); else if (type === 'loot') { if (d.items.length || force) ui.openLoot(d); } else if (type === 'inv' || type === 'act') { ui.draw(); saveSoon(); } else if (type === 'place') ui.place(d); else if (type === 'save' || type === 'goal') saveSoon(); else if (type === 'dead') died(d); else if (type === 'sleep') { ui.close(); $('#sleeping').hidden = !d; }
}
const saveSoon = () => { saveT = Math.min(saveT, 1); };
function save() { if (!game || game.p.dead || state === 'title') return; saveT = SAVE_EVERY; const s = game.save(); if (!valid(s)) return;
  // 1분마다 직전 저장을 예비본으로 남긴다. 쓰는 도중 꺼지거나 깨져도 되돌아갈 곳이 있다
  if (Date.now() - bakAt > 60000) { const old = store.get(KEY.save); if (valid(old)) { store.set(KEY.bak, old); bakAt = Date.now(); } }
  if (store.set(KEY.save, s)) savedAt = Date.now(); else if (!saveWarn) { saveWarn = true; ui.toast('저장 공간이 막혀 있어 저장할 수 없다', 1); } }
const SAVE_EVERY = 5; let savedAt = 0;
const valid = (s) => !!s && s.v === 1 && [s.t, s.seed, s.p?.x, s.p?.y, s.p?.hp].every(Number.isFinite) && s.p.hp > 0 && [s.box, s.doors, s.z, s.p.inv].every(Array.isArray);
/** 읽을 수 있는 가장 최근 저장 */
const loadable = () => [KEY.save, KEY.bak].map(store.get).find(valid) ?? null;
const wipe = () => { store.del(KEY.save); store.del(KEY.bak); bakAt = 0; };
function died(o) { wipe(); const rec = [...(store.get(KEY.rec) ?? []), o].sort((a, b) => b.hours - a.hours || b.kills - a.kills).slice(0, 10); store.set(KEY.rec, rec); setTimeout(() => { if (game?.over !== o) return; state = 'dead'; show('dead'); ui.dead(o); }, qs.has('test') ? 300 : 2600); }
function start(cont) {
  audio.unlock(); let s = null; ui.close(); $('#sleeping').hidden = true; game = null;
  // 저장이 있는데 못 읽으면 지우지 않고 첫 화면에 남는다
  if (cont) { for (const k of [KEY.save, KEY.bak]) { const v = store.get(k); if (!valid(v)) continue; try { game = new Game({ save: v, on }); s = v; break; } catch (e) { console.warn('저장을 읽지 못함', k, e); } } if (!game) { ui.toast('저장을 읽지 못했다', 1); return title(); } } else game = new Game({ on });
  renderer.pan = [0, 0]; renderer.cam = { x: game.p.x, y: game.p.y }; renderer.reveal.clear(); renderer.decal.ver = -1; input.setSneak(false); state = 'play'; input.enabled = true; show(null); save(); if (!s) ui.toast('눈을 떴다. 동네가 너무 조용하다…');
  if (window.__t) window.__t.game = game;
}
function title() { save(); state = 'title'; input.enabled = false; game = null; bg(); const s = loadable(); $('#continue').hidden = !s; if (s) $('#continue small').textContent = `${Math.floor(s.t / 24) + 1}일차 · 처치 ${s.stats.kills}`; $('#newgame').classList.toggle('main', !s); ui.records(store.get(KEY.rec) ?? []); show('title'); }
/** 첫 화면 배경: 해 질 녘 집 앞 골목 */
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches; let back = null; function bg() {
  // 가로등 아래 혼자 선 사람과 어둠에서 다가오는 놈들
  back = new Game({ seed: 3 }); const p = back.p, L = back.world.lamps.filter((l) => l.on).sort((a, b) => Math.hypot(a.x - 61, a.y - 80) - Math.hypot(b.x - 61, b.y - 80))[0]; back.t = 19.7; back.rain = 0.35; p.x = L.x + L.dx * 1.9 + L.dy * 0.6; p.y = L.y + L.dy * 1.9 + L.dx * 0.6; p.a = -2.5; p.flash = true; p.inv.push(p.weapon = { id: 'bat', n: 1, dur: 60 });
  [[-5.2, -1.6], [-4.4, -3.6], [-6.4, -3.4], [-2.6, -5], [-7.4, -0.4], [-4.6, -6], [-8, -5]].forEach(([x, y], i) => { const z = back.zombies[i + 1]; Object.assign(z, { x: p.x + x, y: p.y + y, st: 'x', k: undefined }); z.a = Math.atan2(p.y - z.y, p.x - z.x); back.world.collide(z, 0.5); }); back.zombies = back.zombies.slice(1, 8); renderer.cam = { x: p.x, y: p.y }; renderer.decal.ver = -1;
}
/** 첫 화면에서 글자와 메뉴를 피해 인물이 서는 자리(화면 오른쪽 u, 아래쪽 v) */
function stage() { const a = renderer.w / renderer.h, [u, v] = a < 1 ? [0, renderer.cssW < 480 ? -1.4 : 0.6] : renderer.cssH < 480 ? [5, -1.6] : [5.2, -0.6], r = calm ? 0 : 1; renderer.pan = [u * 0.707 - v * 0.95 + r * Math.sin(back.now * 0.07) * 0.8, -u * 0.707 - v * 0.95 + r * Math.sin(back.now * 0.045 + 1) * 0.6]; }
function pause(v) {
  if (v && state === 'play' && game && !game.p.dead) { state = 'pause'; input.reset(); ui.close(); save(); audio.suspend(); dirty = true; $('#savedat').textContent = savedAt ? `${game.day}일차 ${Math.floor(game.hour)}시 · ${new Date(savedAt).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}에 저장됨` : '저장할 수 없는 브라우저입니다'; show('pause'); } else if (!v && state === 'pause') { state = 'play'; last = performance.now(); input.reset(); show(null); audio.unlock(); }
}

function act(a, v) {
  if (a === 'any') return audio.unlock(state === 'pause' || document.hidden); if (a === 'zoom') { renderer.zoom = clamp(renderer.zoom * (v > 0 ? 0.92 : 1.08), 0.75, 1.5); return; }
  if (a === 'esc') { if (ui.panel) ui.close(); else pause(state === 'play'); return; } if (a === 'pause') return pause(true); if (state !== 'play' || !game || game.p.dead) return;
  if (game.sleep) { if (['interact', 'shove', 'attack'].includes(a)) game.wake(); return; }
  if (a === 'bag') ui.toggle('bag'); else if (a === 'map') ui.toggle('map'); else if (a === 'interact') { if (ui.panel) ui.loot ? ui.takeAll() : ui.close(); else game.interact(); } else if (a === 'flash') game.toggleFlash(); else if (a === 'reload') game.reload(); else if (a === 'board') game.barricade(); else if (a === 'shove') game.shove(); else if (a === 'sneak') input.setSneak(!input.sneak); else if (a.startsWith('hot')) { game.hot(+a[3]); ui.draw(); }
}

// ── 화면 크기: 모바일 주소창이 접히고 펴져도 보이는 영역에 맞춘다 ──
function resize() { const vv = window.visualViewport, w = Math.round(document.documentElement.clientWidth || innerWidth), h = Math.round(vv && Math.abs(vv.scale - 1) < 0.02 ? vv.height : innerHeight); document.documentElement.style.setProperty('--vh', h + 'px'); if (renderer) renderer.resize(w, h); dirty = true; if (scrollY || scrollX) scrollTo(0, 0); }
addEventListener('resize', resize); new ResizeObserver(resize).observe(document.documentElement); addEventListener('orientationchange', () => { save(); input.reset(); resize(); setTimeout(resize, 900); setTimeout(resize, 350); }); window.visualViewport?.addEventListener('resize', resize);
// 누르는 순간 창이 열리면 손을 뗄 때의 클릭이 새 창에 떨어져 바로 닫히거나 엉뚱한 버튼이 눌린다. 같은 창에서 시작한 누름만 받는다
const rootOf = (e) => e.target.closest?.('#panel, #title, #pause, #dead, #sleeping') ?? null; let downRoot = null;
addEventListener('pointerdown', (e) => { downRoot = rootOf(e); }, true); addEventListener('click', (e) => { const r = rootOf(e); if (e.isTrusted && e.detail && r && r !== downRoot) { e.stopPropagation(); e.preventDefault(); } }, true);
// 앱 전환·화면 잠금·알림 센터·탭 닫기 어느 쪽이든 저장하고 멈춘다
const away = () => { save(); pause(true); audio.suspend(); };
document.addEventListener('visibilitychange', () => { if (document.hidden) away(); else resize(); }); addEventListener('pagehide', away); addEventListener('blur', away); document.addEventListener('freeze', away); addEventListener('pageshow', resize);

// ── 루프 ──
let slow = 0, fast = 0;
function loop(now) {
  requestAnimationFrame(loop); const raw = (now - last) / 1000; last = now; const dt = clamp(raw, 0.001, 0.05); if (state === 'title' && back) { back.now += dt; back.p.phase = 0; stage(); for (const z of back.zombies) z.vis = 1; back.reveal = true; try { renderer.frame(back, dt); } catch (e) { crash(e); } return; }
  if (!game) return; if (state === 'play' || (state === 'dead' && game.p.dead)) {
    const inp = input.read(game, renderer, dt); if (ui.panel) { inp.attack = false; } for (let left = clamp(raw, 0.001, 0.25); left > 0.0005 && game; left -= 0.05) game.tick(Math.min(left, 0.05), inp); audio.update(game); ui.hud(game, renderer, dt); if (ui.panel && (uiT -= dt) < 0) { uiT = 0.5; const l = ui.loot; if (l && Math.hypot(l.x - game.p.x, l.y - game.p.y) > 3.2) ui.close(); }
    if ((saveT -= dt) < 0) save();
    // 느린 기기에서는 해상도를 스스로 낮춘다
    if (raw > 0.03 && raw < 0.5) slow++; else fast++; if (slow + fast > 90) { if (slow > 60) { if (renderer.fx) renderer.fx = false; else if (renderer.scale > 0.55) { renderer.scale *= 0.82; resize(); } } slow = fast = 0; }
  }
  // 멈춘 동안에는 바뀔 때만 다시 그려 배터리를 아낀다
  if (state === 'pause') { if (!dirty) return; dirty = false; }
  try { renderer.frame(game, state === 'pause' ? 0.0001 : dt); } catch (e) { crash(e); }
}
let crashed = false; function crash(e) { if (crashed) return; crashed = true; console.error(e); fatal('그래픽 오류가 났습니다. 새로고침해 주세요.'); }
function fatal(m) { $('#loading').hidden = false; $('#loading p').textContent = m; $('#bar').hidden = true; }

function sound() { $('#sound').textContent = audio.muted ? '소리 꺼짐' : '소리 켜짐'; $('#sound2').textContent = $('#sound').textContent; }
for (const id of ['#sound', '#sound2']) $(id).onclick = () => { audio.unlock(state === 'pause'); audio.mute(!audio.muted); opt.mute = audio.muted; store.set(KEY.opt, opt); sound(); };
$('#gfx').value = quality; $('#gfx').onchange = (e) => { opt.quality = e.target.value; store.set(KEY.opt, opt); save(); location.reload(); };
$('#continue').onclick = () => start(true);
$('#newgame').onclick = () => { if (loadable() && !$('#newgame').dataset.sure) { $('#newgame').dataset.sure = 1; $('#newgame').firstChild.textContent = '정말 새로? 기존 저장이 지워집니다'; setTimeout(() => { delete $('#newgame').dataset.sure; $('#newgame').firstChild.textContent = '새 캐릭터'; }, 3500); return; } delete $('#newgame').dataset.sure; $('#newgame').firstChild.textContent = '새 캐릭터'; wipe(); start(false); };
$('#resume').onclick = () => pause(false); $('#totitle').onclick = title; $('#again').onclick = () => { wipe(); start(false); }; $('#d-title').onclick = title; $('#wakeup').onclick = () => game?.wake();

(async () => {
  sound(); navigator.storage?.persist?.().catch(() => {}); try { renderer = new Renderer($('#view'), quality in { low: 1, mid: 1, high: 1 } ? quality : 'mid'); } catch (e) { console.error(e); return fatal(e.message === 'WebGL2' ? '이 브라우저는 WebGL2를 지원하지 않습니다. 최신 Chrome이나 Safari(iOS 15 이상)로 열어 주세요.' : '그래픽을 준비하지 못했습니다.'); }
  $('#view').addEventListener('webglcontextlost', (e) => { e.preventDefault(); save(); fatal('화면을 다시 준비하는 중…'); crashed = true; const retry = () => setTimeout(() => { if (!document.hidden) location.reload(); }, 3000); retry(); document.addEventListener('visibilitychange', retry); }); $('#view').addEventListener('webglcontextrestored', () => location.reload());
  resize(); await renderer.load(new World(1), (k) => { $('#bar i').style.width = k * 100 + '%'; }); $('#loading').hidden = true; if (qs.has('test')) window.__t = { game: null, renderer, ui, input, audio, act, save, title, get state() { return state; } };
  title(); last = performance.now(); requestAnimationFrame(loop); navigator.serviceWorker?.register('sw.js').catch(() => {});
})();
