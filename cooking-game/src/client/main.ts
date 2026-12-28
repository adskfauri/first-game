import './compat.ts';
import { RECIPES, STAGES, guide, type Recipe } from '../shared/data.ts';
import { CREW, HOLD_ACTS, orderProgress, targets, type Act, type GameEvent, type Result } from '../shared/game.ts';
import { NICK_MAX, NICK_MIN, cleanNick, type LoginResult, type Profile } from '../shared/profile.ts';
import type { ClientMsg, RoomInfo, ServerMsg } from '../shared/protocol.ts';
import { applyMute, buzz, hurryMusic, sfx, startMusic, stopMusic, unlock } from './audio.ts';
import { Input } from './input.ts';
import { LocalTransport, WsTransport, type LinkState, type Transport } from './net.ts';
import { LOOK } from './chef3d.ts';
import { disable3dIcons, icon, iconUrl } from './icons.ts';
import { isPlated } from './juice.ts';
import { Renderer } from './render.ts';
import { Renderer3D } from './render3d.ts';
import { loadSession, recordSolo, save, saveSession, soloOf, store, type Session } from './storage.ts';
import { GameView } from './view.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
function h(tag: string, cls = '', text = '', ...kids: (HTMLElement | null)[]): HTMLElement {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  for (const k of kids) if (k) e.append(k);
  return e;
}
const img = (key: string, cls = '') => { const i = document.createElement('img'); i.src = iconUrl(key); i.alt = ''; i.draggable = false; if (cls) i.className = cls; return i; };

const app = $('app');
// 기본은 3D. WebGL2를 못 쓰는 기기에서만 예전 2D 화면으로 돌린다
let renderer = makeRenderer();
function makeRenderer(tier?: number): Renderer | Renderer3D {
  if (document.createElement('canvas').getContext('webgl2')) try { return new Renderer3D($<HTMLCanvasElement>('cv'), $<HTMLCanvasElement>('ui'), tier); } catch { freshCanvas(); }
  disable3dIcons();
  return new Renderer($<HTMLCanvasElement>('cv'));
}
/** 한 번 쓴 캔버스는 다른 방식으로 다시 쓸 수 없어 새것으로 바꾼다 */
function freshCanvas() { const o = $<HTMLCanvasElement>('cv'), c = document.createElement('canvas'); c.id = 'cv'; o.replaceWith(c); }
/** 앱 전환 등으로 WebGL이 끊긴 뒤 스스로 돌아오지 못하면 새로 만든다 */
let lostFor = 0;
function reviveRenderer(dt: number) {
  if (!(renderer instanceof Renderer3D) || !renderer.lost) { lostFor = 0; return; }
  if ((lostFor += dt) < 2) return;
  lostFor = 0;
  const names = renderer.names, tier = Math.min(2, renderer.quality.tier + 1);
  renderer.dispose(); freshCanvas();
  renderer = makeRenderer(tier); renderer.names = names; laid = ''; layout();
}
const input = new Input($('stickZone'), $('stick'), $('knob'), $('act'), $('dash'), [$('ping0'), $('ping1')]);

let link: Transport | null = null;
let solo = false, code = '', me = 0;
let room: RoomInfo | null = null;
let view: GameView | null = null;
let result: Result | null = null;
let lost = false, rotated = false, landscape = true;
let screen = 'loading';
let auth: Session | null = loadSession();
let profile: Profile | null = null;

// ---- 공통 UI ----
function show(id: string) {
  screen = id;
  for (const s of ['loading', 'title', 'lobby', 'game']) $(s).classList.toggle('on', s === id);
  if (id !== 'game') stopMusic();
  if (id === 'game') layout();
}
const over = (id: string, on: boolean) => $(id).classList.toggle('on', on);
let toastT = 0;
function toast(msg: string) {
  $('toast').textContent = msg; $('toast').classList.add('on');
  clearTimeout(toastT); toastT = window.setTimeout(() => $('toast').classList.remove('on'), 2200);
}
function loading(text: string, cancel = true) { $('loadingText').textContent = text; $('loadingCancel').hidden = !cancel; show('loading'); }

function syncToggles() {
  document.querySelectorAll<HTMLElement>('[data-toggle]').forEach((b) => {
    const k = b.dataset.toggle as 'mute' | 'vib', on = k === 'mute' ? !store.mute : store.vib;
    b.textContent = k === 'mute' ? (on ? '🔊' : '🔇') : (on ? '📳' : '📴');
    b.setAttribute('aria-label', k === 'mute' ? (on ? '소리 켜짐' : '소리 꺼짐') : (on ? '진동 켜짐' : '진동 꺼짐'));
    b.classList.toggle('off', !on);
  });
}
document.querySelectorAll<HTMLElement>('[data-toggle]').forEach((b) => b.addEventListener('click', () => {
  if (b.dataset.toggle === 'mute') { store.mute = !store.mute; applyMute(); toast(store.mute ? '소리를 껐어요' : '소리를 켰어요'); }
  else { store.vib = !store.vib; buzz(40); toast(store.vib ? ('vibrate' in navigator ? '진동을 켰어요' : '이 브라우저는 진동을 지원하지 않아요') : '진동을 껐어요'); }
  save(); syncToggles();
}));
addEventListener('pointerdown', unlock, { capture: true });
addEventListener('pointerup', unlock, { capture: true });
addEventListener('keydown', unlock, { capture: true });
document.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('.btn,.icon-btn,.stage')) { sfx('tap'); buzz(8); } });
$('loginCard').addEventListener('submit', (e) => e.preventDefault());
// 확대·스크롤·길게 누르기 메뉴 차단
for (const ev of ['gesturestart', 'dblclick', 'contextmenu']) document.addEventListener(ev, (e) => e.preventDefault());
document.addEventListener('touchmove', (e) => { if (screen === 'game' && !(e.target as HTMLElement).closest('.dialog')) e.preventDefault(); }, { passive: false });

// ---- 화면 크기 ----
let needLayout = false, laid = '', fitH = 0, fitW = 0;
function layout() {
  needLayout = false;
  if (!CSS.supports('height', '100dvh')) app.style.setProperty('--app-h', `${innerHeight}px`);
  const portrait = innerHeight > innerWidth;
  if (!portrait) rotated = false;
  const useRot = rotated && screen === 'game';
  app.classList.toggle('rot', useRot);
  const w = app.clientWidth, h = app.clientHeight;
  landscape = w >= h;
  app.classList.toggle('port', !landscape);
  app.classList.toggle('short', h < 480);
  app.classList.toggle('tiny', landscape && h < 345); // 주소창이 남아 있는 가로 화면
  app.classList.toggle('narrow', landscape && w < 740);
  input.toLocal = useRot ? (x, y) => [y, innerWidth - x] : (x, y) => [x, y];
  over('rotate', screen === 'game' && !landscape);
  if (screen !== 'game') { laid = ''; return; }
  const cs = getComputedStyle($('lobby')); // 안전 영역 값을 패딩에서 읽는다
  const px = (v: string, base: number) => Math.max(0, parseFloat(v) - base);
  const top = px(cs.paddingTop, 10);
  const safe = { l: px(cs.paddingLeft, 14), r: px(cs.paddingRight, 14), b: px(cs.paddingBottom, 10) };
  // 라운드 중 주소창이 접혀 조금 커진 높이는 다음 라운드에 반영한다
  const grew = w === fitW && h > fitH && h - fitH < 110;
  if (!(grew && room?.phase === 'playing')) { fitH = h; fitW = w; }
  const key = [w, h, fitH, top, safe.l, safe.r, safe.b, devicePixelRatio].join();
  if (key === laid) return;
  laid = key;
  renderer.resize(w, h, fitH, 70 + top, safe);
  ordersKey = '';
}
// resize가 연달아 와도 프레임당 한 번만, 그리기 직전에 처리해 깜빡임을 막는다
const askLayout = () => { needLayout = true; };
addEventListener('resize', askLayout);
window.visualViewport?.addEventListener('resize', askLayout);
addEventListener('pageshow', askLayout);
addEventListener('orientationchange', () => { askLayout(); setTimeout(askLayout, 250); setTimeout(askLayout, 700); }); // iOS는 회전 뒤 크기가 늦게 확정된다
// 가로 화면에서 방에 들어갈 때부터 주소창을 숨겨 로비도 넓게 쓴다. 세로일 때는 준비 버튼에서 전환한다
for (const id of ['create', 'join', 'solo', 'rejoin']) $(id).addEventListener('click', () => { if (landscape) goFullscreen(); });
$('forceRotate').onclick = () => { rotated = true; layout(); };
// 아이폰 Safari는 웹페이지 전체 화면을 지원하지 않는다. 홈 화면에 추가해서 열어야 주소창이 사라진다.
const isIos = /iPhone|iPod|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isApp = (navigator as { standalone?: boolean }).standalone === true || matchMedia('(display-mode:standalone),(display-mode:fullscreen)').matches;
$('installBtn').hidden = !isIos || isApp || !!document.documentElement.requestFullscreen;
$('installSafari').hidden = !/KAKAOTALK|NAVER|Instagram|FBAN|FBAV|Line\//i.test(navigator.userAgent);
$('installBtn').onclick = () => over('install', true);
$('installOk').onclick = () => over('install', false);
function goFullscreen() {
  const d = document.documentElement;
  if (!matchMedia('(pointer:coarse)').matches || document.fullscreenElement || !d.requestFullscreen) return;
  d.requestFullscreen({ navigationUI: 'hide' }).then(() => (screen_orientation()?.lock?.('landscape'))).catch(() => {});
}
const screen_orientation = () => window.screen.orientation as unknown as { lock?: (o: string) => Promise<void> } | undefined;

// ---- 연결 ----
const joinMsg = (): ClientMsg => ({ t: 'join', name: auth?.name ?? '', session: auth?.session ?? '' });
const handlers = {
  onMsg,
  onLink(s: LinkState) {
    lost = s === 'lost';
    over('lost', lost && !!room);
    if (lost) input.reset();
  },
};
function connect(c: string) {
  link?.close(); link = null; room = null; view = null; result = null;
  solo = false; code = c;
  loading('방에 들어가는 중…');
  link = new WsTransport(c, joinMsg, handlers);
}
function startSolo() {
  link?.close(); room = null; view = null; result = null;
  solo = true; code = ''; me = 0;
  link = new LocalTransport({ id: 'local', name: auth!.name, prog: Math.max(soloOf(auth!.name).unlocked, profile?.unlocked ?? 0) }, handlers);
}
function quit(msg = '') {
  const l = link; link = null;
  l?.close();
  room = null; view = null; result = null; lost = false; code = ''; rotated = false;
  history.replaceState(null, '', location.pathname);
  for (const o of ['pause', 'result', 'lost', 'rotate']) over(o, false);
  showTitle(msg);
}
const send = (m: ClientMsg) => link?.send(m);

function onMsg(m: ServerMsg) {
  switch (m.t) {
    case 'welcome':
      me = m.you;
      if (!solo) {
        code = m.code;
        store.room = { code: m.code, name: auth!.name, at: Date.now() }; save();
        history.replaceState(null, '', `?room=${m.code}`);
      }
      view = null;
      break;
    case 'profile': profile = m.profile; if (screen === 'lobby' && room) renderLobby(); break;
    case 'room': onRoom(m); break;
    case 'snap': {
      if (!view || view.stage !== room!.stage) { view = new GameView(room!.stage, me); renderer.setStage(room!.stage); }
      const was = view.phase;
      view.apply(m);
      if (m.ph === 'playing' && was !== 'playing') pushInput(true);
      m.ev?.forEach(onEvent);
      break;
    }
    case 'result': result = m; showResult(m); break;
    case 'err':
      if (m.fatal) {
        if (m.code === 'auth') logout();
        if ((m.code === 'no_room' || m.code === 'full') && store.room?.code === code) { store.room = null; save(); }
        quit(m.msg);
      } else toast(m.msg);
  }
}

function onRoom(r: RoomInfo) {
  const prev = room;
  room = r;
  renderer.names = solo ? [] : r.players.map((p) => p?.name ?? '');
  if (prev && !solo) {
    // 시작할 때 자리 번호가 당겨질 수 있어 이름으로 비교한다
    const on = (v: RoomInfo) => v.players.flatMap((p) => (p?.online && p.name !== auth?.name ? [p.name] : []));
    const was = on(prev), now = on(r), come = now.find((n) => !was.includes(n)), gone = was.find((n) => !now.includes(n));
    if (come) { sfx('join'); buzz(30); toast(`${come} 님이 들어왔어요!`); }
    else if (gone && r.phase !== 'paused') toast(`${gone} 님이 자리를 비웠어요`);
  }
  const newRound = prev?.round !== r.round;
  if (newRound) { view = null; result = null; }
  const inGame = r.phase !== 'lobby';
  if (inGame && screen !== 'game') show('game');
  if (!inGame) { if (screen !== 'lobby') show('lobby'); app.classList.remove('rot'); layout(); renderLobby(); }
  if (r.phase === 'countdown' && (newRound || !prev || prev.phase === 'paused')) { lastCount = -1; if (newRound) countIntro(r.stage); else $('countIntro').replaceChildren(); }
  if (r.phase === 'playing' && prev?.phase !== 'playing') {
    startMusic(r.stage);
    if (!landscape) send({ t: 'pause' });
  }
  if (r.phase !== 'playing') { stopMusic(); input.reset(); }
  if (r.phase !== prev?.phase && r.phase !== 'lobby') $('toast').classList.remove('on'); // 카운트다운·대화상자를 가리지 않게
  input.enabled = r.phase === 'playing';
  over('pause', r.phase === 'paused');
  over('result', r.phase === 'result' && !!result);
  if (r.phase === 'paused') renderPause(r);
  $('pings').hidden = solo;
}

// ---- 타이틀: 로그인 → 방 만들기/입장 ----
const nameEl = $<HTMLInputElement>('name'), pinEl = $<HTMLInputElement>('pin'), codeEl = $<HTMLInputElement>('code');
const inviteCode = () => { const c = new URLSearchParams(location.search).get('room')?.replace(/\D/g, '') ?? ''; return c.length === 5 ? c : ''; };
function showTitle(err = '') {
  show('title'); layout();
  const on = !!(auth && profile);
  $('loginCard').hidden = on; $('homeCard').hidden = !on; $('newCard').hidden = true;
  $('loginErr').textContent = $('homeErr').textContent = err;
  if (!on) { nameEl.value = store.name; pinEl.value = ''; return; }
  const p = profile!, badges = Object.entries(p.badges).sort((x, y) => y[1] - x[1]);
  $('pName').textContent = p.name;
  $('pInfo').textContent = p.rounds
    ? `별 ${Object.values(p.stages).reduce((n, s) => n + s.stars, 0)}개 · 서빙 ${p.served}접시 · ${ago(p.lastPlayed)}`
    : '아직 함께한 기록이 없어요';
  $('pBadges').textContent = badges.map(([k, n]) => (n > 1 ? `${k}×${n}` : k)).join(' · ');
  const s = store.room, rj = $('rejoin');
  rj.hidden = !(s && s.name === auth!.name && Date.now() - s.at < 30 * 60_000);
  if (s) rj.textContent = `이어서 하기 (방 ${s.code})`;
}
function ago(t: number): string {
  const d = Math.floor((Date.now() - t) / 86400_000);
  return d <= 0 ? '오늘 플레이' : d === 1 ? '어제 플레이' : `${d}일 전 플레이`;
}
function logout() { auth = null; profile = null; saveSession(null); }

let logging = false;
async function login(create: boolean) {
  if (logging) return;
  const name = cleanNick(nameEl.value), pin = pinEl.value, err = (t: string) => { $('loginErr').textContent = t; $('newCard').hidden = true; $('loginCard').hidden = false; };
  if (!name) { err(`닉네임은 ${NICK_MIN}~${NICK_MAX}자로 정해 주세요. (특수기호 < > & " ' 제외)`); return; }
  if (!/^\d{4}$/.test(pin)) { err('PIN은 숫자 4자리예요.'); return; }
  logging = true; $<HTMLButtonElement>('login').disabled = $<HTMLButtonElement>('newYes').disabled = true;
  try {
    const res = await fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, pin, create }) });
    const r = (await res.json()) as LoginResult;
    if (r.ok) {
      auth = { name: r.profile.name, session: r.session }; profile = r.profile; saveSession(auth);
      store.name = r.profile.name; save(); pinEl.value = '';
      nameEl.blur(); pinEl.blur();
      toast(r.created ? `${r.profile.name} 님, 환영해요!` : `${r.profile.name} 님, 다시 만나 반가워요!`);
      const c = inviteCode();
      if (c) connect(c); else showTitle();
    } else if (r.code === 'new') {
      $('newName').textContent = name; $('loginErr').textContent = ''; $('loginCard').hidden = true; $('newCard').hidden = false;
    } else if (r.code === 'taken') err('방금 다른 사람이 만든 닉네임이에요. 다른 닉네임을 정해 주세요.');
    else if (r.code === 'locked') err(`PIN을 여러 번 틀렸어요. ${r.wait}초 뒤에 다시 해 주세요.`);
    else { pinEl.value = ''; err(`이미 있는 닉네임인데 PIN이 달라요. (${r.left}번 더 틀리면 잠시 잠겨요) 처음이라면 다른 닉네임을 정해 주세요.`); }
  } catch { err('서버에 연결하지 못했어요. 잠시 후 다시 해 주세요.'); }
  finally { logging = false; $<HTMLButtonElement>('login').disabled = $<HTMLButtonElement>('newYes').disabled = false; }
}
$('login').onclick = () => void login(false);
$('newYes').onclick = () => void login(true);
$('newNo').onclick = () => showTitle();
$('logout').onclick = () => { logout(); showTitle(); };
nameEl.onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) pinEl.focus(); };
pinEl.oninput = () => { pinEl.value = pinEl.value.replace(/\D/g, '').slice(0, 4); $('loginErr').textContent = ''; };
pinEl.onkeydown = (e) => { if (e.key === 'Enter') void login(false); };
$('create').onclick = async () => {
  loading('새 주방을 여는 중…');
  try {
    const r = await fetch('/api/rooms', { method: 'POST' });
    if (!r.ok) throw new Error(String(r.status));
    connect(((await r.json()) as { code: string }).code);
  } catch { showTitle('서버에 연결하지 못했어요. 잠시 후 다시 해 주세요.'); }
};
const doJoin = () => {
  const c = codeEl.value.replace(/\D/g, '');
  if (c.length !== 5) { $('homeErr').textContent = '방 코드 5자리를 입력해 주세요.'; codeEl.focus(); return; }
  codeEl.blur(); connect(c);
};
$('join').onclick = doJoin;
codeEl.oninput = () => { codeEl.value = codeEl.value.replace(/\D/g, '').slice(0, 5); $('homeErr').textContent = ''; };
codeEl.onkeydown = (e) => { if (e.key === 'Enter') doJoin(); };
$('rejoin').onclick = () => { if (store.room) connect(store.room.code); };
$('solo').onclick = () => startSolo();
$('loadingCancel').onclick = () => quit();
$('lostQuit').onclick = () => quit();

function drawLogo() {
  const c = $<HTMLCanvasElement>('logoArt'), g = c.getContext('2d')!;
  g.clearRect(0, 0, 560, 300);
  const put = (k: string, x: number, y: number, s: number, r = 0) => { g.save(); g.translate(x, y); g.rotate(r); g.drawImage(icon(k), -s / 2, -s / 2, s, s); g.restore(); };
  put('dish:burger3', 280, 165, 230); put('dish:tteokbokki', 120, 190, 170, -0.08); put('dish:pasta1', 440, 190, 170, 0.08);
  put('dish:kimbap2', 200, 76, 118, -0.15); put('dish:salad3', 366, 74, 118, 0.15); put('icon:knife', 46, 90, 80, -0.3); put('icon:pan', 516, 84, 84, 0.2);
}

// ---- 로비 ----
const starText = (n: number) => { const s = h('span', 'ss'); s.append(h('b', '', '★'.repeat(n)), '★'.repeat(3 - n)); if (!n) s.firstChild!.remove(); return s; };
function dishCard(r: Recipe): HTMLElement { return h('div', 'dish', '', img(`dish:${r.id}`), h('span', '', r.name), leavesEl(r, 'leaves')); }
function leavesEl(r: Recipe, cls: string): HTMLElement {
  const w = h('div', cls);
  for (const c of guide(r)) for (const l of c.leaves) {
    const e = h('div', 'leaf', '', img(l.raw), l.chop ? img('icon:knife', 'tl a') : null, c.tool ? img(`icon:${c.tool}`, 'tl b') : null);
    e.dataset.comp = c.comp; w.append(e);
  }
  return w;
}
const menuFor = (stage: number) => STAGES[stage]!.recipes.map((r) => dishCard(RECIPES[r]!));

function renderLobby() {
  const r = room!;
  $('codeCard').hidden = solo;
  $('roomCode').textContent = code;
  const seated = r.players.filter((p) => p).length, crew = solo ? 1 : Math.max(2, seated);
  $('slots').classList.toggle('one', solo);
  $('slots').replaceChildren(...r.players.map((p, i) => {
    const e = h('div', `slot${p ? '' : ' empty'}${p?.ready ? ' ready' : ''}`);
    const dot = h('i'); dot.style.background = LOOK[i]!.main;
    e.append(dot, h('span', 'nm', p?.name ?? '빈자리'));
    if (p && !p.online) { // 돌아오지 않는 사람은 뺄 수 있다. 다시 들어오면 빈자리에 앉는다
      e.append(h('span', 'st out', '자리 비움 ✕')); e.onclick = () => send({ t: 'kick', i });
    } else if (p) e.append(h('span', 'st', solo ? '연습 모드' : `${i === me ? '나 · ' : ''}${p.ready ? '준비 완료' : '준비 중'}`));
    return e;
  }));
  const mine = r.players[me], b = $('ready');
  b.textContent = solo ? '요리 시작!' : mine?.ready ? (seated > 1 ? `${r.players.filter((p) => p && !p.ready).length}명 기다리는 중` : '한 명 더 오면 시작') : seated > 2 ? `준비 완료! (${seated}인)` : '준비 완료!';
  b.classList.toggle('wait', !!mine?.ready);
  const best = solo ? soloOf(auth!.name).best : profile?.stages ?? {};
  $('stages').replaceChildren(...STAGES.map((s, i) => {
    const lock = i > r.unlocked;
    const e = h('button', `stage${i === r.stage ? ' sel' : ''}${lock ? ' lock' : ''}`, '', h('span', 'em', lock ? '🔒' : s.emoji), h('span', 'nm', s.name), starText(best[i]?.stars ?? 0));
    const page = Math.floor(i / 6); e.style.gridArea = `${1 + Math.floor((i % 6) / 3)} / ${1 + page * 3 + (i % 3)}`; // 6개씩 한 화면, 옆으로 넘긴다
    e.onclick = () => (lock ? toast('앞 스테이지에서 별 1개를 받으면 열려요') : send({ t: 'stage', i }));
    return e;
  }));
  const list = $('stages');
  if (list.dataset.s !== String(r.stage) && list.clientWidth) {
    list.dataset.s = String(r.stage);
    const e = list.children[r.stage] as HTMLElement, a = e.getBoundingClientRect(), b = list.getBoundingClientRect();
    if (a.left < b.left || a.right > b.right) list.scrollLeft += a.left - b.left - 4;
  }
  const b0 = best[r.stage];
  $('stageTip').textContent = `${crew > 2 ? `[${crew}인 난이도: 주문 ${(1 / CREW[crew - 1]!.every).toFixed(1)}배] ` : ''}${STAGES[r.stage]!.tip}${b0?.score ? `  · 최고 ${b0.score}점` : ''}`;
  if ($('menu').dataset.s !== String(r.stage)) { $('menu').dataset.s = String(r.stage); $('menu').replaceChildren(...menuFor(r.stage)); }
}
$('ready').onclick = () => { goFullscreen(); send({ t: 'ready', v: !room?.players[me]?.ready }); };
$('lobbyLeave').onclick = () => { send({ t: 'leave' }); store.room = null; save(); quit(); };
$('share').onclick = async () => {
  const url = `${location.origin}${location.pathname}?room=${code}`;
  try {
    if (navigator.share) await navigator.share({ title: '둘이서 한 주방', text: `같이 요리하자! 방 코드 ${code}`, url });
    else { await navigator.clipboard.writeText(url); toast('초대 링크를 복사했어요'); }
  } catch (e) { if ((e as Error).name !== 'AbortError') toast(`방 코드 ${code}를 알려 주세요`); }
};

// ---- 일시정지 ----
function renderPause(r: RoomInfo) {
  const off = r.players.findIndex((p) => p && !p.online), gone = off >= 0;
  const who = r.players[+r.reason.slice(-1)]?.name ?? '';
  $('pauseTitle').textContent = gone ? '연결이 끊겼어요' : '잠깐 쉬는 중';
  $('pauseText').textContent = gone ? `${r.players.flatMap((p) => (p && !p.online ? [p.name] : [])).join(', ')} 님이 돌아오면 이어서 할 수 있어요. (방 코드 ${code})` : solo ? STAGES[r.stage]!.tip : r.reason.startsWith('player') ? `${who} 님이 멈췄어요. 준비되면 누구든 계속할 수 있어요.` : '준비되면 계속하기를 눌러 주세요.';
  $('alone').textContent = r.players.filter((p) => p?.online).length > 1 ? '남은 사람끼리 계속하기' : '혼자 계속하기';
  $('resume').hidden = gone; $('alone').hidden = !gone; $('pauseRetry').hidden = gone;
  $('pauseMenu').replaceChildren(...(gone ? [] : menuFor(r.stage)));
}
$('pauseBtn').onclick = () => send({ t: 'pause' });
$('resume').onclick = () => { goFullscreen(); send({ t: 'resume' }); };
$('alone').onclick = () => send({ t: 'alone' });
$('pauseRetry').onclick = () => send({ t: 'retry' });
$('pauseLobby').onclick = () => send({ t: 'lobby' });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { input.reset(); if (room?.phase === 'playing') send({ t: 'pause' }); }
  else unlock();
});

// ---- 결과 ----
const PRAISE = ['괜찮아요, 몸 풀기였어요!', '합이 맞기 시작했어요!', '손발이 척척!', '환상의 호흡이에요!'];
let resTimers: number[] = [];
function showResult(r: Result) {
  // 함께 한 판은 서버가 각자 프로필에 저장하고, 연습 기록만 기기에 남긴다
  const best = r.score > ((solo ? soloOf(auth!.name).best : profile?.stages ?? {})[r.stage]?.score ?? 0);
  if (solo) recordSolo(auth!.name, r.stage, r.score, r.stars, r.unlocked);
  resTimers.forEach(clearTimeout); resTimers = [];
  $('resTitle').textContent = r.solo && r.stars === 3 ? '혼자서도 완벽해요!' : PRAISE[r.stars]!;
  $('resBest').hidden = !best || !r.score;
  $('resScore').textContent = '0';
  const stars = r.targets.map((t) => h('div', '', '★', h('small', '', `${t}점`)));
  $('resStars').replaceChildren(...stars);
  $('resStats').replaceChildren(...[`서빙 ${r.served}접시`, `팁 ${r.tips}점`, `최고 콤보 x${r.bestCombo}`].map((t) => h('span', '', t)));
  $('badges').classList.toggle('many', r.badges.length > 2);
  $('badges').replaceChildren(...r.badges.map((b, i) => {
    const e = h('div', 'badge', '', h('span', 'em', b.emoji), h('div', '', '', h('small', '', `${room?.players[i]?.name ?? '나'} 님${r.badges.length > 2 ? '' : '의 배지'}`), h('b', '', b.title), h('p', '', b.line)));
    e.style.borderColor = LOOK[i]!.main; return e;
  }));
  const hasNext = r.stage + 1 < STAGES.length;
  $('resNext').hidden = !hasNext || r.stage + 1 > r.unlocked;
  over('result', true);
  if (r.stars < 1 && hasNext && r.stage + 1 > r.unlocked) $('resStats').append(h('span', '', `별 1개까지 ${r.targets[0]! - r.score}점`));
  const t0 = performance.now(), dur = 900;
  const roll = () => {
    const k = Math.min(1, (performance.now() - t0) / dur);
    $('resScore').textContent = String(Math.round(r.score * k));
    if (k < 1 && room?.phase === 'result') requestAnimationFrame(roll);
  };
  roll();
  for (let i = 0; i < r.stars; i++) resTimers.push(window.setTimeout(() => { if (result !== r) return; stars[i]!.classList.add('on'); sfx('star', i); buzz(30); }, 500 + i * 380));
}
$('resRetry').onclick = () => send({ t: 'retry' });
$('resNext').onclick = () => send({ t: 'next' });
$('resLobby').onclick = () => send({ t: 'lobby' });

// ---- 입력 전송 ----
let seq = 1, last = { x: 0, y: 0, act: false }, lastSend = 0;
function pushInput(force = false, dash = false) {
  const s = input.read(), now = performance.now();
  const moved = s.x !== last.x || s.y !== last.y, acted = s.act !== last.act;
  // 방향이 바뀌면 최대 30Hz, 버튼·대시는 즉시, 변화가 없으면 하트비트만
  if (!force && !dash && !acted && !(moved && now - lastSend > 32) && now - lastSend < 900) return;
  last = s; lastSend = now; seq++;
  if (view?.onSent(seq, s.x, s.y, dash)) {
    sfx('dash');
    const p = view.pred!;
    renderer.event({ k: 'dash', x: p.x, y: p.y + 0.4 });
  }
  send({ t: 'in', s: seq, x: s.x, y: s.y, a: s.act, d: dash });
}
input.onAct = (down) => { if (room?.phase !== 'playing') return; pushInput(true); if (down) buzz(12); };
input.onDash = () => { if (room?.phase === 'playing' && view?.pred && view.pred.dashCd <= 0) { pushInput(true, true); buzz(18); } };
input.onPing = (k) => { if (room?.phase === 'playing' && !solo) send({ t: 'ping', k }); };

// ---- 이벤트 ----
let firstUntil = 0;
const MINE_ONLY = new Set(['nope', 'noorder']);
function onEvent(e: GameEvent) {
  if (MINE_ONLY.has(e.k) && e.p !== me) return;
  if (e.k === 'plate' && view && isPlated(view, e)) e = { ...e, k: 'plated' };
  renderer.event(e);
  if (e.k !== 'clock') sfx(e.k, e.v); else { sfx('clock', e.v); if (e.v === 30) hurryMusic(); }
  switch (e.k) {
    case 'serve': buzz([20, 40, 40]); $('score').parentElement!.classList.remove('bump'); void $('score').offsetWidth; $('score').parentElement!.classList.add('bump'); break;
    case 'chop': case 'scrub': if (e.p === me) buzz(10); break;
    case 'chopped': case 'noorder': if (e.p === me) buzz(28); break;
    case 'plated': if (e.p === me) buzz([15, 30, 25]); break;
    case 'warn': buzz([40, 60, 40]); break;
    case 'ping': if (e.p !== me) buzz([30, 50, 30]); if (e.v === 1) { firstUntil = performance.now() + 3000; ordersKey = ''; } break;
  }
}

// ---- HUD ----
const ACT_LABEL: Record<Act, string> = {
  take: '집기', put: '놓기', stack: '합치기', plate: '담기', chopPut: '썰기', chop: '썰기', cookAdd: '넣기', cookTake: '꺼내기', cookUndo: '빼기',
  rescue: '살리기', box: '집기', boxReturn: '돌려놓기', rackTake: '접시', rackPut: '놓기', sinkPut: '설거지', wash: '설거지', returnTake: '집기', serve: '서빙!', trash: '버리기',
};
let ordersKey = '', lastCount = -1;
const orderEls = new Map<number, HTMLElement>();
function hud(v: GameView) {
  const t = Math.ceil(v.time), ts = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  const te = $('timer');
  if (te.textContent !== ts) { te.textContent = ts; te.classList.toggle('hurry', t <= 30 && v.phase === 'playing'); }
  const sc = String(v.score);
  if ($('score').textContent !== sc || !$('stars').firstChild) {
    $('score').textContent = sc;
    $('stars').replaceChildren(starText(targets(v.stage, Math.max(1, v.players.length)).filter((x) => v.score >= x).length));
  }
  const tg = v.target, act = v.phase === 'playing' && tg?.act ? tg.act : null, lb = act ? ACT_LABEL[act] : '…';
  const al = $('actLabel');
  if (al.textContent !== lb) { al.textContent = lb; $('act').classList.toggle('idle', !act); $('act').classList.toggle('holdy', !!act && (HOLD_ACTS.has(act) || act === 'chopPut' || act === 'sinkPut')); }
  $('dash').classList.toggle('cool', (v.pred?.dashCd ?? 0) > 0);
  $('netWarn').hidden = solo || lost || room?.phase !== 'playing' || performance.now() - v.lastSnap < 1200;

  const prog = orderProgress({ ...v, players: v.players as never });
  const key = v.orders.map((o, i) => `${o.id}:${o.left}:${o.late}:${prog[i]}`).join('|') + (performance.now() < firstUntil);
  if (key !== ordersKey) {
    ordersKey = key;
    const ids = new Set(v.orders.map((o) => o.id));
    for (const [id, el] of orderEls) if (!ids.has(id) || !el.isConnected) { el.remove(); orderEls.delete(id); }
    const urgent = [...v.orders].filter((o) => !o.late).sort((a, b) => a.left - b.left)[0]?.id;
    v.orders.forEach((o, i) => {
      let e = orderEls.get(o.id);
      const r = RECIPES[o.r]!;
      if (!e) {
        const need = leavesEl(r, 'need');
        if (need.childElementCount === 1) need.classList.add('one');
        e = h('div', 'order', '', img(`dish:${o.r}`), need, h('div', 'bar', '', h('b')));
        e.title = r.name;
        orderEls.set(o.id, e); $('orders').append(e);
      }
      const k = Math.max(0, o.left / o.max);
      (e.querySelector('.bar b') as HTMLElement).style.transform = `scaleX(${k})`;
      e.classList.toggle('mid', !o.late && k < 0.55 && k >= 0.25); e.classList.toggle('low', !o.late && k < 0.25); e.classList.toggle('late', o.late);
      e.classList.toggle('first', o.id === urgent && performance.now() < firstUntil);
      e.querySelectorAll<HTMLElement>('.leaf').forEach((l) => l.classList.toggle('ok', prog[i]!.includes(l.dataset.comp!)));
    });
    const box = $('orders'), fit = Math.min(1, box.clientWidth / Math.max(1, box.scrollWidth)); // 카드가 많으면 살짝 줄여 다 보이게
    box.style.transform = fit < 1 ? `scale(${fit})` : '';
  }
  const c = $('count');
  const counting = v.phase === 'countdown';
  if (counting) {
    const n = Math.ceil(v.cd);
    if (n !== lastCount) {
      lastCount = n; const s = $('countNum'); s.textContent = n > 3 ? '준비!' : String(n); s.classList.toggle('word', n > 3);
      s.classList.remove('pop'); void s.offsetWidth; s.classList.add('pop'); if (n <= 3) sfx('count');
    }
    c.hidden = false;
  } else if (!c.hidden) { c.hidden = true; if (v.phase === 'playing') { sfx('go'); toast('요리 시작!'); } }
}
function countIntro(stage: number) {
  orderEls.forEach((e) => e.remove()); orderEls.clear(); ordersKey = '';
  $('stars').replaceChildren(); firstUntil = 0;
  const s = STAGES[stage]!, m = h('div', 'menu'); m.append(...menuFor(stage));
  $('countIntro').replaceChildren(h('div', 'card', '', h('h2', '', `${s.emoji} ${s.name}`), m));
}

let prevT = performance.now();
let ended = false;
function frame(now: number) {
  const dt = Math.min(0.05, Math.max(0, (now - prevT) / 1000)); prevT = now;
  if (needLayout) layout();
  if (screen === 'game' && view) {
    if (room?.phase === 'playing') pushInput();
    view.update(dt);
    for (const e of view.bumps.splice(0)) { renderer.event(e); if (e.p === me || e.v === me) { sfx('bump'); buzz(25); } }
    reviveRenderer(dt);
    renderer.draw(view, dt);
    hud(view);
    // 결과 화면에서는 스냅샷이 멈춰 view.phase가 playing으로 남으므로 방 상태로만 판단한다(종료음이 프레임마다 울리던 문제)
    if (room?.phase !== 'result') ended = false;
    else if (!ended) { ended = true; sfx('finish'); $('count').hidden = true; }
  }
  requestAnimationFrame(frame);
}

// ---- 시작 ----
syncToggles();
drawLogo();
layout();
const invited = inviteCode();
codeEl.value = invited;
if (auth && invited) connect(invited); // 새로고침 → 바로 복귀
else { logout(); showTitle(); }
// 캔버스에 쓰는 글자는 글꼴 조각이 먼저 와 있어야 제대로 그려진다
void document.fonts?.load('20px Jua', `${STAGES.map((s) => s.name).join('')}완성!타기직전꾹눌러살려요아직낼수없어요콤보여기봐이거먼저x+0123456789`).then(() => renderer.setStage(view?.stage ?? 0)).catch(() => {});
requestAnimationFrame(frame);
