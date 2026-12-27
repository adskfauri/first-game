// 통합 스모크 테스트: 로컬 서버를 직접 띄우고 WebSocket 클라이언트 여러 개로 2인·3인·4인 방을 로그인부터 라운드 종료·프로필 저장까지 돌린다.
// 사용: npm run smoke   (이미 떠 있는 서버를 쓰려면 BASE=http://... — 그 서버에 QA 프로필이 만들어진다)
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { newPlayer, newStations, type GameState, type Result } from '../src/shared/game.ts';
import type { LoginResult, Profile } from '../src/shared/profile.ts';
import type { ClientMsg, RoomInfo, ServerMsg, Snap } from '../src/shared/protocol.ts';
import { bot, newMem } from '../test/bot.ts';

const PORT = 8799;
const BASE = process.env.BASE ?? `http://127.0.0.1:${PORT}`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let server: ChildProcess | null = null, dir = '';
async function startServer() {
  dir ||= mkdtempSync(join(tmpdir(), 'kitchen-'));
  let log = '';
  server = spawn(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'dev', '--port', String(PORT), '--persist-to', dir, '--var', 'ROUND_SECONDS:45'],
    { env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' }, stdio: ['ignore', 'pipe', 'pipe'] });
  server.stdout!.on('data', (d) => { log += d; }); server.stderr!.on('data', (d) => { log += d; });
  for (let i = 0; i < 80; i++) { try { if ((await fetch(BASE)).ok) return; } catch { /* 아직 */ } await sleep(250); }
  throw new Error(`서버가 뜨지 않음\n${log.slice(-1500)}`);
}
async function stopServer() {
  if (!server) return;
  const s = server; server = null;
  await new Promise<void>((r) => { s.once('exit', () => r()); s.kill('SIGTERM'); setTimeout(() => { s.kill('SIGKILL'); r(); }, 4000).unref(); });
}
let failed = 0, passed = 0;
const check = (ok: boolean, name: string) => { console.log(`${ok ? '✅' : '❌'} ${name}`); if (ok) passed++; else failed++; };
const section = (t: string) => console.log(`\n[${t}]`);

const login = async (name: unknown, pin: unknown, create = false) => {
  const r = await fetch(`${BASE}/api/login`, { method: 'POST', body: JSON.stringify({ name, pin, create }) });
  return { status: r.status, body: (await r.json()) as LoginResult & Partial<{ session: string; profile: Profile; created: boolean; code: string }> };
};

class Client {
  ws: WebSocket; you = -1; room: RoomInfo | null = null; snaps: Snap[] = []; err = ''; closed = false;
  profile: Profile | null = null; result: Result | null = null; events: Record<string, number> = {};
  play = false; private seq = 1; private mem = newMem();
  private g = { stage: 0, orders: [], stations: newStations(0), players: Array.from({ length: 4 }, () => newPlayer(0, 0)) } as unknown as GameState;
  constructor(code: string, name: string, session: string) {
    this.ws = new WebSocket(`${BASE.replace(/^http/, 'ws')}/api/rooms/${code}/ws`);
    this.ws.onopen = () => this.send({ t: 'join', name, session });
    this.ws.onclose = () => { this.closed = true; };
    this.ws.onmessage = (e) => this.on(JSON.parse(String(e.data)) as ServerMsg);
  }
  private on(m: ServerMsg) {
    if (m.t === 'welcome') this.you = m.you;
    if (m.t === 'room') this.room = m;
    if (m.t === 'err') this.err = m.code;
    if (m.t === 'profile') this.profile = m.profile;
    if (m.t === 'result') this.result = m;
    if (m.t !== 'snap') return;
    this.snaps.push(m);
    for (const e of m.ev ?? []) this.events[e.k] = (this.events[e.k] ?? 0) + 1;
    const g = this.g;
    if (m.st) {
      g.stations = newStations(0);
      for (const o of m.st) Object.assign(g.stations[o.i]!, { item: o.it ?? null, prog: o.p ?? 0, c: o.c ?? [], cs: o.s ?? 0, ct: o.ct ?? 0, n: o.n ?? 0 });
    }
    if (m.or) g.orders = m.or;
    m.pl.forEach((q, i) => Object.assign(g.players[i]!, { x: q.x, y: q.y, fx: q.fx, fy: q.fy, hold: q.h }));
    if (m.ph !== 'playing' || this.ws.readyState !== 1) return;
    const o = this.play ? bot(g, this.you, this.mem) : { x: 0, y: 0, act: false };
    if (this.play || m.now % 500 < 50) this.send({ t: 'in', s: ++this.seq, x: o.x, y: o.y, a: o.act, d: false });
  }
  send(m: ClientMsg) { this.ws.send(JSON.stringify(m)); }
  async until(f: () => unknown, ms = 8000) { const t = Date.now(); while (!f() && Date.now() - t < ms) await sleep(20); return !!f(); }
}

/** 3~4인 방: 가운데 사람이 나간 뒤 셋이 시작하고, 끝나면 돌아와 넷이서 한 판 더 */
async function crewRoom(id: string) {
  const names = ['라', '마', '바', '사'].map((c) => `QA${c}${id}`), out: [boolean, string][] = [];
  const ses = await Promise.all(names.map(async (n) => (await login(n, '2468', true)).body.session!));
  const { code } = (await (await fetch(`${BASE}/api/rooms`, { method: 'POST' })).json()) as { code: string };
  const c: Client[] = [];
  for (let i = 0; i < 4; i++) { c.push(new Client(code, names[i]!, ses[i]!)); await c[i]!.until(() => c[i]!.room); }
  out.push([c.every((v, i) => v.you === i), '네 명이 0~3번 자리에 앉음']);
  c[1]!.send({ t: 'leave' }); await c[0]!.until(() => !c[0]!.room!.players[1]);
  const three = [c[0]!, c[2]!, c[3]!];
  three.forEach((v) => { v.play = true; v.send({ t: 'ready', v: true }); });
  await three[2]!.until(() => three[2]!.room?.phase === 'playing');
  out.push([three.every((v, i) => v.you === i) && three[0]!.snaps.at(-1)!.pl.length === 3, '가운데가 빈 채 셋이 시작 → 자리 번호를 당김']);
  await three[2]!.until(() => three[0]!.events.chopped && three[0]!.snaps.at(-1)!.pl.every((p) => p.a > 1), 15000);
  out.push([three[0]!.snaps.at(-1)!.pl.every((p) => p.a > 1), '세 명의 조작이 각자 자기 요리사에게 감']);
  await c[0]!.until(() => c[0]!.result, 90000);
  const r = c[0]!.result;
  out.push([!!r && r.badges.length === 3 && r.score > 0, `3인 라운드 종료: 점수 ${r?.score}, 별 ${r?.stars}, 배지 ${r?.badges.length}개`]);
  await Promise.all(three.map((v) => v.until(() => v.profile?.rounds === 1)));
  out.push([three.every((v) => v.profile?.rounds === 1 && v.profile.stages[0]?.score === r?.score), '세 명 모두 프로필에 저장']);
  const back = new Client(code, names[1]!, ses[1]!); back.play = true;
  await back.until(() => back.you === 3);
  c[0]!.snaps = []; c[0]!.send({ t: 'retry' });
  await back.until(() => back.room?.phase === 'playing');
  out.push([c[0]!.snaps.at(-1)?.pl.length === 4, '결과 화면에서 들어온 사람까지 넷이서 다음 판']);
  const n = c[0]!.events.serve ?? 0;
  out.push([await c[0]!.until(() => (c[0]!.events.serve ?? 0) > n, 30000), '4인 라운드 서빙']);
  c[0]!.send({ t: 'pause' });
  for (const v of [...three, back]) v.send({ t: 'leave' });
  return out;
}

async function main() {
  const id = String(Math.floor(Math.random() * 1e6)).padStart(6, '0'), A = `QA가${id}`, B = `QA나${id}`, C = `QA다${id}`;
  const D = `QA아${id}`, E = `QA자${id}`;
  section('프로필');
  const page = await fetch(BASE);
  check(page.ok && (await page.text()).includes('둘이서'), '정적 페이지 응답');
  check((await login(A, '1234')).status === 404, '없는 닉네임은 바로 만들지 않고 새로 만들지 묻는다');
  const both = await Promise.all([login(A, '1234', true), login(A, '9999', true), login(A, '5555', true)]);
  check(both.filter((r) => r.status === 200).length === 1 && both.filter((r) => r.status === 409).length === 2, '동시에 같은 닉네임을 만들어도 하나만 생성');
  const pinA = ['1234', '9999', '5555'][both.findIndex((r) => r.status === 200)]!, badPin = pinA === '0000' ? '1111' : '0000';
  check((await login(`  ${A.toLowerCase()} `, '4321', true)).status === 409, '대소문자·공백만 다른 닉네임도 중복으로 거부');
  const wrong = await login(A, badPin);
  check(wrong.status === 401 && !JSON.stringify(wrong.body).includes('session'), 'PIN이 틀리면 거부');
  const a1 = await login(A, pinA);
  check(a1.status === 200 && a1.body.profile?.name === A && a1.body.created === false, '같은 닉네임+PIN으로 기존 프로필 불러오기');
  check(!/pinHash|salt|sessions/.test(JSON.stringify(a1.body)), '응답에 PIN 해시·솔트가 섞이지 않음');
  for (const [n, p, why] of [['가', '1234', '1자'], ['가나다라마바사아자차카', '1234', '11자'], ['<b>x', '1234', '금지 문자'], [B, '12a4', '숫자가 아닌 PIN'], [B, '123', '3자리 PIN']] as const) {
    check((await login(n, p, true)).status === 400, `잘못된 입력 거부: ${why}`);
  }
  const b1 = await login(B, '2222', true), c1 = await login(C, '3333', true);
  check(b1.status === 200 && c1.status === 200, '다른 닉네임은 정상 생성');
  const lock = await Promise.all(Array.from({ length: 8 }, () => login(C, '0001')));
  check(lock.some((r) => r.status === 429) && (await login(C, '3333')).status === 429, 'PIN 연속 실패 시 잠금(동시 시도 포함)');
  const sa = a1.body.session!, sb = b1.body.session!, sc = c1.body.session!;

  section('입장');
  const { code } = (await (await fetch(`${BASE}/api/rooms`, { method: 'POST' })).json()) as { code: string };
  check(/^\d{5}$/.test(code), '방 생성');
  const a = new Client(code, A, sa);
  check(await a.until(() => a.room), '1번 입장');
  let b = new Client(code, B, sb);
  check(await b.until(() => b.room?.players.slice(0, 2).every((p) => p?.online)) && await a.until(() => a.room?.players[1]), '2번 입장');
  check([a, b].every((v) => v.room?.players[0]?.name === A && v.room.players[1]?.name === B), '두 사람 닉네임이 서로 보임');
  const third = new Client(code, C, sc);
  check(await third.until(() => third.you === 2), '3번째 입장');
  const [sd, se] = await Promise.all([D, E].map(async (n) => (await login(n, '1357', true)).body.session!));
  const fourth = new Client(code, D, sd!);
  check(await fourth.until(() => fourth.you === 3), '4번째 입장');
  const fifth = new Client(code, E, se!);
  check(await fifth.until(() => fifth.err === 'full'), '5번째 입장 거부');
  third.send({ t: 'leave' }); fourth.send({ t: 'leave' });
  check(await a.until(() => a.room?.players.filter((p) => p).length === 2), '나간 자리가 비워짐');
  const ghost = new Client('00000', C, sc);
  check(await ghost.until(() => ghost.err === 'no_room'), '잘못된 방 코드 거부');
  const fake = new Client(code, A, 'f'.repeat(64));
  check(await fake.until(() => fake.err === 'auth') && !a.closed, '남의 닉네임을 사칭한 입장 거부');
  check((await fetch(`${BASE}/api/rooms/abc/ws`)).status === 404, '형식이 틀린 방 주소 404');
  check((await fetch(`${BASE}/api/login`, { method: 'POST', headers: { Origin: 'https://evil.example' }, body: '{}' })).status === 403, '다른 출처의 요청 거부');

  const crew = crewRoom(id).catch((e): [boolean, string][] => [[false, `3~4인 방 오류: ${e}`]]);
  section('라운드');
  a.send({ t: 'ready', v: true }); await sleep(100);
  check(a.room?.phase === 'lobby', '한 명만 준비하면 시작하지 않음');
  a.play = b.play = true;
  b.send({ t: 'ready', v: true });
  check(await b.until(() => b.room?.phase === 'countdown'), '둘 다 준비 → 카운트다운');
  check(await b.until(() => b.room?.phase === 'playing'), '게임 시작');
  b.snaps = []; await sleep(1000);
  check(b.snaps.length >= 15 && b.snaps.length <= 25, `스냅샷 초당 ${b.snaps.length}회(기준 20)`);
  a.ws.send('{"t":"in","s":99999,"x":999,"y":0}'); a.ws.send('쓰레기 값'); await sleep(150);
  check(!a.closed, '잘못된 메시지 무시');
  check(await a.until(() => a.events.serve, 25000), '첫 주문 서빙');

  section('이탈과 복귀');
  const at = a.snaps.at(-1)!.time;
  b.ws.close();
  check(await a.until(() => a.room?.phase === 'paused'), '상대 이탈 → 일시정지');
  const intruder = new Client(code, C, sc);
  check(await intruder.until(() => intruder.err === 'busy'), '라운드 중 끊긴 자리는 남이 가로챌 수 없음');
  await sleep(1000);
  const b2 = new Client(code, B, sb); b2.play = true;
  check(await b2.until(() => b2.you === 1 && b2.room?.phase === 'countdown'), '재접속 → 같은 자리 복귀');
  check(await a.until(() => a.room?.phase === 'playing') && at - a.snaps.at(-1)!.time < 1.5, '멈춘 시간부터 라운드 재개');
  b = b2;

  section('라운드 종료와 저장');
  check(await a.until(() => a.result, 180000) && await b.until(() => b.result), '라운드 종료 → 결과 화면');
  const r = a.result!;
  check(r.served > 0 && r.score > 0 && r.badges.length === 2, `점수 ${r.score}, 서빙 ${r.served}, 별 ${r.stars}, 배지 ${r.badges.map((v) => v.title).join(' / ')}`);
  check(await a.until(() => a.profile?.rounds === 1) && await b.until(() => b.profile?.rounds === 1), '각자 프로필 갱신 알림');
  const pa = (await login(A, pinA)).body.profile!, pb = (await login(B, '2222')).body.profile!;
  check([pa, pb].every((p) => p.stages[0]?.score === r.score && p.stages[0].stars === r.stars && p.lastPlayed > 0), '스테이지 최고 점수·별·마지막 플레이 저장');
  check(pa.badges[r.badges[0]!.title] === 1 && pb.badges[r.badges[1]!.title] === 1, '배지가 각자 프로필에 저장');
  check(pa.served === r.stats[0]!.serve && pb.served === r.stats[1]!.serve && pa.served + pb.served === r.served, `총 서빙 수 저장 (${pa.served} + ${pb.served})`);
  check(pa.unlocked === (r.stars > 0 ? 1 : 0), `스테이지 해금 저장 (별 ${r.stars}개 → ${pa.unlocked + 1}단계까지)`);
  a.send({ t: 'leave' }); b.send({ t: 'leave' }); await sleep(200);

  section('3~4인 방');
  for (const [ok, name] of await crew) check(ok, name);

  if (server) {
    section('서버 재시작');
    await stopServer(); await startServer();
    const again = (await login(A, pinA)).body.profile;
    check(JSON.stringify(again) === JSON.stringify(pa), '서버를 껐다 켜도 프로필 유지');
    const back = new Client(code, A, sa);
    check(await back.until(() => back.room), '서버를 껐다 켜도 방과 로그인 유지');
  }
}
try { if (!process.env.BASE) await startServer(); await main(); } catch (e) { console.error(e); failed++; }
await stopServer();
if (dir) rmSync(dir, { recursive: true, force: true });
console.log(failed ? `\n실패 ${failed}건 / 통과 ${passed}건` : `\n모두 통과 (${passed}건)`);
process.exit(failed ? 1 : 0);
