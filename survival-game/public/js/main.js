// 시작점: 화면 전환, 게임 루프, 저장
import { Game } from './game.js';
import { Renderer } from './render.js';
import { Audio } from './audio.js';
import { Input } from './input.js';
import { UI } from './ui.js';
import { World } from './world.js';
import { clamp } from './util.js';

const $ = (s) => document.querySelector(s);
const KEY = { save: 'last-neighborhood:save', rec: 'last-neighborhood:records', opt: 'last-neighborhood:options' };
// 사생활 보호 모드 등에서 저장소가 막혀도 게임은 돌아가야 한다
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } }, del(k) { try { localStorage.removeItem(k); } catch { /* 저장소 없음 */ } } };
const qs = new URLSearchParams(location.search), opt = { mute: false, quality: null, ...store.get(KEY.opt) };
const quality = qs.get('q') ?? opt.quality ?? (matchMedia('(pointer: coarse)').matches ? 'mid' : 'high');

const audio = new Audio(); audio.muted = opt.mute;
let game = null, renderer = null, state = 'load', last = 0, saveT = 0, saveWarn = false, uiT = 0;
const ui = new UI({ game: () => game, act: (a, v) => act(a, v) });
const input = new Input(document, $('#view'), (a, v) => act(a, v));
const show = (id) => { for (const s of ['title', 'pause', 'dead']) $('#' + s).hidden = s !== id; document.body.dataset.state = state; };

function on(type, d) {
  if (type === 'toast') ui.toast(d.m, d.bad); else if (type === 'sfx') audio.play(d); else if (type === 'shake') renderer.shake = Math.max(renderer.shake, d); else if (type === 'loot') { if (d.items.length) ui.openLoot(d); } else if (type === 'inv' || type === 'act') ui.draw(); else if (type === 'place') ui.place(d); else if (type === 'save' || type === 'goal') saveSoon(); else if (type === 'dead') died(d); else if (type === 'sleep') { ui.close(); $('#sleeping').hidden = !d; }
}
const saveSoon = () => { saveT = 0; };
function save() { if (!game || game.p.dead || state === 'title') return; saveT = 15; if (!store.set(KEY.save, game.save()) && !saveWarn) { saveWarn = true; ui.toast('이 브라우저에서는 저장할 수 없다', 1); } }
function died(o) { store.del(KEY.save); const rec = [...(store.get(KEY.rec) ?? []), o].sort((a, b) => b.hours - a.hours || b.kills - a.kills).slice(0, 10); store.set(KEY.rec, rec); setTimeout(() => { if (game?.over !== o) return; state = 'dead'; show('dead'); ui.dead(o); }, qs.has('test') ? 300 : 2600); }
function start(cont) {
  audio.unlock(); let s = cont ? store.get(KEY.save) : null; ui.close(); $('#sleeping').hidden = true;
  try { game = new Game({ save: s, on }); } catch (e) { console.warn('저장 데이터를 읽지 못해 새로 시작', e); store.del(KEY.save); s = null; game = new Game({ on }); }
  renderer.cam = { x: game.p.x, y: game.p.y }; renderer.reveal.clear(); renderer.decal.ver = -1; input.setSneak(false); state = 'play'; input.enabled = true; show(null); save(); if (!s) ui.toast('눈을 떴다. 동네가 너무 조용하다…');
  if (window.__t) window.__t.game = game;
}
function title() { save(); state = 'title'; input.enabled = false; game = null; bg(); const s = store.get(KEY.save); $('#continue').hidden = !s; if (s) $('#continue small').textContent = `${Math.floor(s.t / 24) + 1}일차 · 처치 ${s.stats.kills}`; $('#newgame').classList.toggle('main', !s); ui.records(store.get(KEY.rec) ?? []); show('title'); }
/** 첫 화면 배경: 해 질 녘 집 앞 골목 */
let back = null; function bg() { back = new Game({ seed: 3 }); back.t = 19.1; back.p.x = 61.5; back.p.y = 80; back.p.a = -2.2; back.p.flash = true; back.rain = 0; for (const z of back.zombies.slice(1, 6)) Object.assign(z, { x: 57 + Math.random() * 8, y: 73 + Math.random() * 5, a: 1.2, st: 'x' }); renderer.cam = { x: 60, y: 77 }; renderer.decal.ver = -1; }
function pause(v) { if (v && state === 'play') { state = 'pause'; save(); show('pause'); } else if (!v && state === 'pause') { state = 'play'; last = performance.now(); show(null); } }

function act(a, v) {
  if (a === 'any') return audio.unlock(); if (a === 'zoom') { renderer.zoom = clamp(renderer.zoom * (v > 0 ? 0.92 : 1.08), 0.75, 1.5); return; }
  if (a === 'pause') { if (ui.panel) ui.close(); else pause(state === 'play'); return; } if (state !== 'play' || !game || game.p.dead) return;
  if (game.sleep) { if (['interact', 'shove', 'attack'].includes(a)) game.wake(); return; }
  if (a === 'bag') ui.toggle('bag'); else if (a === 'map') ui.toggle('map'); else if (a === 'interact') { if (ui.panel) ui.loot ? ui.takeAll() : ui.close(); else game.interact(); } else if (a === 'flash') game.toggleFlash(); else if (a === 'reload') game.reload(); else if (a === 'board') game.barricade(); else if (a === 'shove') game.shove(); else if (a === 'sneak') input.setSneak(!input.sneak); else if (a.startsWith('hot')) { game.hot(+a[3]); ui.draw(); }
}

// ── 화면 크기: 모바일 주소창이 접히고 펴져도 보이는 영역에 맞춘다 ──
function resize() { const vv = window.visualViewport, w = Math.round(document.documentElement.clientWidth || innerWidth), h = Math.round(vv && Math.abs(vv.scale - 1) < 0.02 ? vv.height : innerHeight); document.documentElement.style.setProperty('--vh', h + 'px'); if (renderer) renderer.resize(w, h); if (scrollY || scrollX) scrollTo(0, 0); }
addEventListener('resize', resize); addEventListener('orientationchange', () => { resize(); setTimeout(resize, 350); }); window.visualViewport?.addEventListener('resize', resize);
document.addEventListener('visibilitychange', () => { if (document.hidden) { save(); pause(true); audio.suspend(); } }); addEventListener('pagehide', save);

// ── 루프 ──
let slow = 0, fast = 0;
function loop(now) {
  requestAnimationFrame(loop); const raw = (now - last) / 1000; last = now; const dt = clamp(raw, 0.001, 0.05); if (state === 'title' && back) { back.now += dt; back.p.phase = 0; for (const z of back.zombies.slice(1, 6)) z.vis = 1; back.reveal = true; try { renderer.frame(back, dt); } catch (e) { crash(e); } return; }
  if (!game) return; if (state === 'play' || (state === 'dead' && game.p.dead)) {
    const inp = input.read(game, renderer, dt); if (ui.panel) { inp.attack = false; } for (let left = clamp(raw, 0.001, 0.25); left > 0.0005 && game; left -= 0.05) game.tick(Math.min(left, 0.05), inp); audio.update(game); ui.hud(game, renderer, dt); if (ui.panel && (uiT -= dt) < 0) { uiT = 0.5; const l = ui.loot; if (l && Math.hypot(l.x - game.p.x, l.y - game.p.y) > 3.2) ui.close(); }
    if ((saveT -= dt) < 0) save();
    // 느린 기기에서는 해상도를 스스로 낮춘다
    if (raw > 0.03 && raw < 0.5) slow++; else fast++; if (slow + fast > 90) { if (slow > 60 && renderer.scale > 0.55) { renderer.scale *= 0.82; resize(); } slow = fast = 0; }
  }
  try { renderer.frame(game, state === 'pause' ? 0.0001 : dt); } catch (e) { crash(e); }
}
let crashed = false; function crash(e) { if (crashed) return; crashed = true; console.error(e); fatal('그래픽 오류가 났습니다. 새로고침해 주세요.'); }
function fatal(m) { $('#loading').hidden = false; $('#loading p').textContent = m; $('#bar').hidden = true; }

function sound() { $('#sound').textContent = audio.muted ? '소리 꺼짐' : '소리 켜짐'; $('#sound2').textContent = $('#sound').textContent; }
for (const id of ['#sound', '#sound2']) $(id).onclick = () => { audio.unlock(); audio.mute(!audio.muted); opt.mute = audio.muted; store.set(KEY.opt, opt); sound(); };
$('#gfx').value = quality; $('#gfx').onchange = (e) => { opt.quality = e.target.value; store.set(KEY.opt, opt); save(); location.reload(); };
$('#continue').onclick = () => start(true); $('#newgame').onclick = () => { if (store.get(KEY.save) && !$('#newgame').dataset.sure) { $('#newgame').dataset.sure = 1; $('#newgame').firstChild.textContent = '정말 새로? 기존 저장이 지워집니다'; setTimeout(() => { delete $('#newgame').dataset.sure; $('#newgame').firstChild.textContent = '새 캐릭터'; }, 3500); return; } delete $('#newgame').dataset.sure; $('#newgame').firstChild.textContent = '새 캐릭터'; store.del(KEY.save); start(false); };
$('#resume').onclick = () => pause(false); $('#totitle').onclick = title; $('#again').onclick = () => start(false); $('#d-title').onclick = title; $('#wakeup').onclick = () => game?.wake();

(async () => {
  sound(); try { renderer = new Renderer($('#view'), quality in { low: 1, mid: 1, high: 1 } ? quality : 'mid'); } catch (e) { console.error(e); return fatal(e.message === 'WebGL2' ? '이 브라우저는 WebGL2를 지원하지 않습니다. 최신 Chrome이나 Safari(iOS 15 이상)로 열어 주세요.' : '그래픽을 준비하지 못했습니다.'); }
  $('#view').addEventListener('webglcontextlost', (e) => { e.preventDefault(); save(); fatal('화면을 다시 준비하는 중…'); crashed = true; }); $('#view').addEventListener('webglcontextrestored', () => location.reload());
  resize(); await renderer.load(new World(1), (k) => { $('#bar i').style.width = k * 100 + '%'; }); $('#loading').hidden = true; if (qs.has('test')) window.__t = { game: null, renderer, ui, input, audio, act, save, title, get state() { return state; } };
  title(); last = performance.now(); requestAnimationFrame(loop);
})();
