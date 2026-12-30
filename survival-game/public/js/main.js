// 시작점: 화면 전환, 게임 루프, 저장
import { Game, IDLE } from './game.js';
import { Renderer } from './render.js';
import { Audio } from './audio.js';
import { Input } from './input.js';
import { UI } from './ui.js';
import { World } from './world.js';
import { clamp } from './util.js';
import * as MV from './moves.js';
import * as HM from './home.js';
import { ITEMS } from './items.js';
import * as CH from './self.js';
import { NOTCH, ZOOM, zoomBy } from './wet.js';
import { Pace, STEPS } from './pace.js';
import { KEY, Vault, pack, unpack, valid } from './store.js';

const $ = (s) => document.querySelector(s);
const vault = new Vault(() => localStorage);
const qs = new URLSearchParams(location.search), opt = { mute: false, quality: null, perf: false, ...vault.get(KEY.opt) };
const quality = qs.get('q') ?? opt.quality ?? (matchMedia('(pointer: coarse)').matches ? 'mid' : 'high');

const audio = new Audio(); audio.muted = opt.mute;
let dirty = true, game = null, renderer = null, state = 'load', last = 0, saveT = 0, saveWarn = false, uiT = 0;
const ui = new UI({ game: () => game, act: (a, v) => act(a, v) });
const input = new Input(document, $('#view'), (a, v) => act(a, v));
const show = (id) => { for (const s of ['title', 'make', 'pause', 'dead']) $('#' + s).hidden = s !== id; document.body.dataset.state = state; };

function on(type, d, force) {
  if (type === 'toast') ui.toast(d.m, d.bad); else if (type === 'sfx') audio.play(d); else if (type === 'shake') renderer.shake = Math.max(renderer.shake, d); else if (type === 'loot') { if (d.items.length || force) ui.openLoot(d); } else if (type === 'inv' || type === 'act') { ui.draw(); saveSoon(); } else if (type === 'place') ui.place(d); else if (type === 'cook') ui.open('craft'); else if (type === 'save' || type === 'goal') saveSoon(); else if (type === 'dead') died(d); else if (type === 'sleep') { ui.close(); $('#sleeping').hidden = !d; }
}
const saveSoon = () => { saveT = Math.min(saveT, 1); };
function save() { if (!game || game.p.dead || state === 'title') return; const t0 = performance.now(), s = game.save(); saveT = SAVE_EVERY; if (!valid(s)) return;
  const got = vault.write(s); vault.ms = performance.now() - t0; if (got === 'ok') savedAt = Date.now(); else if (got === 'lost') handover(); else if (!saveWarn) { saveWarn = true; ui.toast('저장 공간이 막혀 있어 저장할 수 없다', 1); } }
/** 다른 창이 이어 하기 시작했다. 이 창이 덮어쓰지 않게 물러난다 */
function handover() { ui.close(); $('#sleeping').hidden = true; audio.suspend(); game = null; title(); note('다른 창에서 이어 하고 있어 이 창은 멈췄습니다.'); }
addEventListener('storage', (e) => { if (e.key === KEY.own && game && !game.p.dead && !vault.mine()) handover(); });
const SAVE_EVERY = 5; let savedAt = 0; vault.ms = 0;
const note = (m) => { $('#note').textContent = m ?? ''; $('#note').hidden = !m; };
function died(o) { if (vault.mine()) vault.wipe(); const rec = [...(vault.get(KEY.rec) ?? []), o].sort((a, b) => b.hours - a.hours || b.kills - a.kills).slice(0, 10); vault.set(KEY.rec, rec); setTimeout(() => { if (game?.over !== o) return; state = 'dead'; show('dead'); ui.dead(o); }, qs.has('test') ? 300 : 2600); }
function start(cont) {
  audio.unlock(); note(); let s = null; ui.close(); $('#sleeping').hidden = true; game = null;
  // 저장이 있는데 못 읽으면 지우지 않고 첫 화면에 남는다
  if (cont) { for (const v of vault.list()) { try { game = new Game({ save: v.s, on }); s = v.s; if (v.k === KEY.bak) vault.keepBak(); break; } catch (e) { console.warn('저장을 읽지 못함', v.k, e); } } if (!game) { title(); return note('저장을 읽지 못했습니다. 저장 탭에서 파일로 내보내 둘 수 있습니다.'); } } else game = new Game({ on, traits: picks });
  zoom(zoomBy(+opt.zoom || 1, 1), true); renderer.pan = [0, 0]; renderer.cam = { x: game.p.x, y: game.p.y }; renderer.reveal.clear(); renderer.decal.ver = -1; input.setSneak(false); input.setAim(false); state = 'play'; input.enabled = true; show(null); vault.claim(); save(); if (!s) ui.toast('눈을 떴다. 동네가 너무 조용하다…');
  if (window.__t) window.__t.game = game;
}
function title() { save(); state = 'title'; input.enabled = false; game = null; zoom(1, true); bg(); saves(); ui.records(vault.get(KEY.rec) ?? []); show('title'); renew(); }
/** 첫 화면의 이어하기와 저장 탭 */
const dayOf = (s) => `${Math.floor(s.t / 24) + 1}일차 · 처치 ${s.stats?.kills ?? 0}`; let incoming = null;
function saves() {
  const k = vault.state(), s = k === 'ok' ? vault.list()[0].s : null; $('#continue').hidden = !s; if (s) $('#continue small').textContent = dayOf(s); $('#newgame').classList.toggle('main', !s); incoming = null; $('#import').textContent = '가져오기'; $('#export').disabled = k === 'none';
  $('#savestate').textContent = { none: '이 기기에 저장이 없습니다.', ok: s && `이 기기의 저장: ${dayOf(s)}`, newer: '더 새로운 게임에서 만든 저장이라 열 수 없습니다. 게임을 새로 고쳐 주세요.', broken: '저장이 깨져 열 수 없습니다. 내보내기로 원본을 꺼내 둘 수 있습니다.' }[k]; note(k === 'newer' || k === 'broken' ? $('#savestate').textContent : '');
}
async function exportSave() {
  const text = pack(vault); if (!text) return; const s = vault.list()[0]?.s, name = `last-neighborhood-${s ? `day${Math.floor(s.t / 24) + 1}` : 'broken'}.json`, file = new File([text], name, { type: 'application/json' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) try { return await navigator.share({ files: [file] }); } catch (e) { if (e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
async function importSave(file) {
  // 실제로 불러와 잠깐 돌려 본 저장만 받는다
  let s; try { if (file.size > 4e6) throw new Error('파일이 너무 크다'); s = unpack(await file.text(), ITEMS); try { const g = new Game({ save: structuredClone(s) }); for (let i = 0; i < 5; i++) g.step(0.05, IDLE); g.objective(); if (!valid(JSON.parse(JSON.stringify(g.save())))) throw 0; } catch { throw new Error('저장 파일이 깨졌다'); } } catch (e) { return void ($('#savestate').textContent = `가져오지 못했습니다: ${e.message}`); }
  if (state !== 'title') return; if (vault.state() === 'none') return putSave(s); incoming = s; $('#savestate').textContent = `가져올 저장: ${dayOf(s)}. 바꾸면 이 기기의 지금 저장은 지워집니다.`; $('#import').textContent = '이 저장으로 바꾸기';
}
function putSave(s) { const old = [KEY.save, KEY.bak].map((k) => [k, vault.raw(k)]); vault.claim(); vault.wipe(); const ok = vault.write(s) === 'ok'; if (!ok) for (const [k, v] of old) if (v !== null) vault.put(k, v); saves(); $('#savestate').textContent = ok ? `가져왔습니다: ${dayOf(s)}` : '저장 공간이 막혀 있어 가져오지 못했습니다.'; }
/** 새 판본을 다 받아 두었으면 첫 화면에서만 바꾼다. 하던 판은 끊지 않는다 */
let reg = null; const renew = () => { if (state === 'title') reg?.waiting?.postMessage('use'); };
async function offline() {
  const sw = navigator.serviceWorker, say = (m) => { $('#offline').textContent = m; }; if (!sw) return say('이 브라우저에서는 인터넷이 있어야 열립니다.'); const had = !!sw.controller; let done = false; sw.addEventListener('controllerchange', () => { if (had && !done && state === 'title') { done = true; location.reload(); } });
  try { reg = await sw.register('sw.js', { updateViaCache: 'none' }); } catch { return say('오프라인 준비를 하지 못했습니다.'); } const watch = () => { const w = reg.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed' && sw.controller) renew(); }); }; watch(); reg.addEventListener('updatefound', watch); renew(); await sw.ready; say('인터넷 없이도 열 수 있습니다.');
}
/** 첫 화면 배경: 해 질 녘 집 앞 골목 */
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches; let back = null; function bg() {
  // 가로등 아래 혼자 선 사람과 어둠에서 다가오는 놈들
  back = new Game({ seed: 3 }); const p = back.p, L = back.world.lamps.filter((l) => l.on).sort((a, b) => Math.hypot(a.x - 61, a.y - 80) - Math.hypot(b.x - 61, b.y - 80))[0]; back.t = 19.7; back.rain = 0.35; p.x = L.x + L.dx * 1.9 + L.dy * 0.6; p.y = L.y + L.dy * 1.9 + L.dx * 0.6; p.a = -2.5; p.flash = true; p.inv.push(p.weapon = { id: 'bat', n: 1, dur: 60 });
  [[-5.2, -1.6], [-4.4, -3.6], [-6.4, -3.4], [-2.6, -5], [-7.4, -0.4], [-4.6, -6], [-8, -5]].forEach(([x, y], i) => { const z = back.zombies[i + 1]; Object.assign(z, { x: p.x + x, y: p.y + y, st: 'x', k: undefined }); z.a = Math.atan2(p.y - z.y, p.x - z.x); back.world.collide(z, 0.5); }); back.zombies = back.zombies.slice(1, 8); renderer.cam = { x: p.x, y: p.y }; renderer.decal.ver = -1;
}
/** 첫 화면에서 글자와 메뉴를 피해 인물이 서는 자리(화면 오른쪽 u, 아래쪽 v) */
function stage() { const a = renderer.w / renderer.h, [u, v] = a < 1 ? [0, renderer.cssW < 480 ? -1.4 : 0.6] : renderer.cssH < 480 ? [5, -1.6] : [5.2, -0.6], r = calm ? 0 : 1; renderer.pan = [u * 0.707 - v * 0.95 + r * Math.sin(back.now * 0.07) * 0.8, -u * 0.707 - v * 0.95 + r * Math.sin(back.now * 0.045 + 1) * 0.6]; }
function pause(v) {
  if (v && state === 'play' && game && !game.p.dead) { state = 'pause'; input.reset(); ui.close(); save(); if (!game) return; audio.suspend(); dirty = true; $('#savedat').textContent = savedAt ? `${game.day}일차 ${Math.floor(game.hour)}시 · ${new Date(savedAt).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}에 저장됨` : '저장할 수 없는 브라우저입니다'; show('pause'); } else if (!v && state === 'pause') { state = 'play'; last = performance.now(); input.reset(); show(null); audio.unlock(); }
}

function act(a, v) {
  if (a === 'any') return audio.unlock(state === 'pause' || document.hidden); if (a === 'zoomin' || a === 'zoomout') { v = a === 'zoomin' ? NOTCH : 1 / NOTCH; a = 'zoom'; } if (a === 'zoom') { if (state === 'play' && game && !ui.panel) zoom(zoomBy(renderer.zoomTo, v)); return; }
  if (a === 'esc') { if (ui.panel) ui.close(); else pause(state === 'play'); return; } if (a === 'pause') return pause(true); if (state !== 'play' || !game || game.p.dead) return;
  if (game.sleep) { if (['interact', 'shove', 'attack'].includes(a)) game.wake(); return; }
  if (a === 'bag') ui.toggle('bag'); else if (a === 'map') ui.toggle('map'); else if (a === 'body') ui.toggle('body'); else if (a === 'interact') { if (ui.panel) ui.loot ? ui.takeAll() : ui.close(); else game.interact(); } else if (a === 'flash') game.toggleFlash(); else if (a === 'reload') game.reload(); else if (a === 'board') game.barricade(); else if (a === 'shove') game.shove(); else if (a === 'call') MV.call(game); else if (a === 'alt0' || a === 'alt1') HM.alt(game, +a[3]); else if (a === 'sneak') input.setSneak(!input.sneak); else if (a.startsWith('hot')) { game.hot(+a[3]); ui.draw(); }
}

/** 배율을 바꾸고 다음에도 그대로 쓰게 적어 둔다 */
let zoomT = 0; function zoom(z, now) { renderer.zoomTo = z; if (now) renderer.zoom = z; $('#zoom [data-zoom=in]').disabled = z >= ZOOM[1] - 0.001; $('#zoom [data-zoom=out]').disabled = z <= ZOOM[0] + 0.001; clearTimeout(zoomT); if (!now) zoomT = setTimeout(() => { opt.zoom = Math.round(z * 100) / 100; vault.set(KEY.opt, opt); }, 400); }
for (const b of document.querySelectorAll('[data-zoom]')) b.addEventListener('pointerdown', (e) => { e.preventDefault(); act('zoom' + b.dataset.zoom); });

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
const pace = new Pace(opt.lv?.q === quality ? clamp(opt.lv.n | 0, 0, STEPS.length - 1) : 0);
/** 화질 단계를 그리기에 반영하고 다음에 열 때도 그 단계로 시작한다 */
function grade(keep) { const [k, fx, ms] = STEPS[pace.lv]; renderer.auto = k; renderer.ms = ms; renderer.fx = !!fx && renderer.q.n > 0; resize(); if (keep) { opt.lv = { q: quality, n: pace.lv }; vault.set(KEY.opt, opt); } }
function loop(now) {
  requestAnimationFrame(loop); if (state === 'play' && pace.skip()) return; const raw = (now - last) / 1000, t0 = performance.now(), step = state === 'play' ? pace.dt(raw) : raw; last = now; const dt = clamp(step, 0.001, 0.05); if (state === 'title' && back) { back.now += dt; back.p.phase = 0; stage(); for (const z of back.zombies) z.vis = 1; back.reveal = true; try { renderer.frame(back, dt); } catch (e) { crash(e); } return; }
  if (!game) return; if (state === 'play' || (state === 'dead' && game.p.dead)) {
    const inp = input.read(game, renderer, dt); if (ui.panel) { inp.attack = false; } for (let left = clamp(step, 0.001, 0.25); left > 0.0005 && game; left -= 0.05) game.tick(Math.min(left, 0.05), inp); audio.update(game); ui.hud(game, renderer, dt); if (ui.panel && (uiT -= dt) < 0) { uiT = 0.5; const l = ui.loot; if (l && Math.hypot(l.x - game.p.x, l.y - game.p.y) > 3.2) ui.close(); }
    if ((saveT -= dt) < 0) { save(); if (!game) return; }
  }
  // 멈춘 동안에는 바뀔 때만 다시 그려 배터리를 아낀다
  if (state === 'pause') { if (!dirty) return; dirty = false; }
  try { renderer.frame(game, state === 'pause' ? 0.0001 : dt); } catch (e) { crash(e); }
  if (state === 'play' && pace.add(raw, (performance.now() - t0) / 1000)) grade(true);
  if (opt.perf && state === 'play' && raw < 5) ui.perf(raw * 1000, performance.now() - t0, renderer, game, vault, pace);
}
let crashed = false; function crash(e) { if (crashed) return; crashed = true; console.error(e); fatal('그래픽 오류가 났습니다. 새로고침해 주세요.'); }
function fatal(m) { $('#loading').hidden = false; $('#loading p').textContent = m; $('#bar').hidden = true; }

function sound() { $('#sound').textContent = audio.muted ? '소리 꺼짐' : '소리 켜짐'; $('#sound2').textContent = $('#sound').textContent; }
for (const id of ['#sound', '#sound2']) $(id).onclick = () => { audio.unlock(state === 'pause'); audio.mute(!audio.muted); opt.mute = audio.muted; vault.set(KEY.opt, opt); sound(); };
$('#gfx').value = quality; $('#gfx').onchange = (e) => { opt.quality = e.target.value; vault.set(KEY.opt, opt); save(); location.reload(); };
const perf = () => { $('#perf').hidden = !opt.perf; $('#perfbtn').textContent = opt.perf ? '성능 표시 켜짐' : '성능 표시 꺼짐'; }; $('#perfbtn').onclick = () => { opt.perf = !opt.perf; vault.set(KEY.opt, opt); perf(); };
$('#export').onclick = exportSave; $('#import').onclick = () => { if (incoming) putSave(incoming); else $('#importfile').click(); }; $('#importfile').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) importSave(f); };
$('#continue').onclick = () => start(true);
$('#newgame').onclick = () => { if (vault.state() !== 'none' && !$('#newgame').dataset.sure) { $('#newgame').dataset.sure = 1; $('#newgame').firstChild.textContent = '정말 새로? 기존 저장이 지워집니다'; setTimeout(() => { delete $('#newgame').dataset.sure; $('#newgame').firstChild.textContent = '새 캐릭터'; }, 3500); return; } delete $('#newgame').dataset.sure; $('#newgame').firstChild.textContent = '새 캐릭터'; make(); };
/** 새 사람 만들기. 시작을 누르기 전에는 기존 저장을 건드리지 않는다 */
let picks = CH.legal(opt.traits);
function cards() { const n = CH.points(picks), [a, b] = CH.traitCards(picks), box = $('#make'), y = box.scrollTop; $('#mk-good').innerHTML = a; $('#mk-bad').innerHTML = b; box.scrollTop = y; $('#mk-pt').textContent = n < 0 ? `점수가 ${-n}점 모자란다` : `남은 점수 ${n}`; $('#mk-pt').classList.toggle('lack', n < 0); $('#go').disabled = n < 0; }
function make() { state = 'title'; game = null; zoom(1, true); ui.close(); bg(); cards(); show('make'); $('#make').scrollTop = 0; }
$('#make').addEventListener('click', (e) => { const k = e.target.closest('[data-trait]')?.dataset.trait; if (k) { picks = CH.toggle(picks, k); cards(); $(`[data-trait=${k}]`).focus({ preventScroll: true }); } });
$('#mk-none').onclick = () => { picks = []; cards(); }; $('#mk-back').onclick = title; $('#go').onclick = () => { opt.traits = picks; vault.set(KEY.opt, opt); vault.wipe(); start(false); };
$('#resume').onclick = () => pause(false); $('#totitle').onclick = title; $('#again').onclick = make; $('#d-title').onclick = title; $('#wakeup').onclick = () => game?.wake();

(async () => {
  sound(); perf(); navigator.storage?.persist?.().catch(() => {}); try { renderer = new Renderer($('#view'), quality in { low: 1, mid: 1, high: 1 } ? quality : 'mid'); } catch (e) { console.error(e); return fatal(e.message === 'WebGL2' ? '이 브라우저는 WebGL2를 지원하지 않습니다. 최신 Chrome이나 Safari(iOS 15 이상)로 열어 주세요.' : '그래픽을 준비하지 못했습니다.'); }
  $('#view').addEventListener('webglcontextlost', (e) => { e.preventDefault(); save(); fatal('화면을 다시 준비하는 중…'); crashed = true; const retry = () => setTimeout(() => { if (!document.hidden) location.reload(); }, 3000); retry(); document.addEventListener('visibilitychange', retry); }); $('#view').addEventListener('webglcontextrestored', () => location.reload());
  resize(); await renderer.load(new World(1), (k) => { $('#bar i').style.width = k * 100 + '%'; }); if (qs.has('test')) window.__t = { game: null, pace, renderer, ui, input, audio, act, save, title, get state() { return state; } };
  title(); renderer.warm(back); grade(); last = performance.now(); $('#loading').hidden = true; requestAnimationFrame(loop); offline();
})();
