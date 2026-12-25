// 실행 중인 서버에 두 명이 접속해 한 판을 흉내 내는 점검 스크립트.
// 사용: npm run dev 를 켜 둔 상태에서  npm run smoke  (다른 주소: BASE=https://... npm run smoke)
import type { ClientMsg, RoomInfo, ServerMsg, Snap } from '../src/shared/protocol.ts';

const BASE = process.env.BASE ?? 'http://127.0.0.1:8787';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = (ok: boolean, name: string) => { console.log(`${ok ? '✅' : '❌'} ${name}`); if (!ok) failed++; };

class Client {
  ws: WebSocket; token = ''; you = -1; room: RoomInfo | null = null; snaps: Snap[] = []; err = ''; closed = false;
  constructor(code: string, name: string, token?: string) {
    this.ws = new WebSocket(`${BASE.replace(/^http/, 'ws')}/api/rooms/${code}/ws`);
    this.ws.onopen = () => this.send({ t: 'join', name, prog: 0, ...(token ? { token } : {}) });
    this.ws.onclose = () => { this.closed = true; };
    this.ws.onmessage = (e) => {
      if (e.data === 'pong') return;
      const m = JSON.parse(String(e.data)) as ServerMsg;
      if (m.t === 'welcome') { this.token = m.token; this.you = m.you; }
      if (m.t === 'room') this.room = m;
      if (m.t === 'snap') this.snaps.push(m);
      if (m.t === 'err') this.err = m.code;
    };
  }
  send(m: ClientMsg) { this.ws.send(JSON.stringify(m)); }
  async until(f: () => unknown, ms = 8000) { const t = Date.now(); while (!f() && Date.now() - t < ms) await sleep(20); return !!f(); }
}

const page = await fetch(BASE);
check(page.ok && (await page.text()).includes('둘이서'), '정적 페이지 응답');
const { code } = (await (await fetch(`${BASE}/api/rooms`, { method: 'POST' })).json()) as { code: string };
check(/^\d{5}$/.test(code), '방 생성');
const a = new Client(code, '남편');
check(await a.until(() => a.room), '1번 입장');
const b = new Client(code, '아내');
check(await b.until(() => b.room?.players.every((p) => p?.online)), '2번 입장');
const c = new Client(code, '손님');
check(await c.until(() => c.err === 'full'), '3번째 접속 거부');
const x = new Client('00000', '유령');
check(await x.until(() => x.err === 'no_room'), '없는 방 접속 거부');
const bad = await fetch(`${BASE}/api/rooms`, { method: 'POST', headers: { Origin: 'https://evil.example' } });
check(bad.status === 403, '다른 출처의 요청 거부');

a.send({ t: 'ready', v: true }); await sleep(100);
check(a.room?.phase === 'lobby', '한 명만 준비하면 시작하지 않음');
b.send({ t: 'ready', v: true });
check(await b.until(() => b.room?.phase === 'countdown'), '둘 다 준비 → 카운트다운');
check(await b.until(() => b.room?.phase === 'playing'), '플레이 시작');
const x0 = b.snaps.at(-1)!.pl[0]!.x;
b.snaps = [];
a.send({ t: 'in', s: 1, x: 1, y: 0, a: false, d: false });
await sleep(1000);
a.send({ t: 'in', s: 2, x: 0, y: 0, a: false, d: false });
check(b.snaps.length >= 15 && b.snaps.length <= 25, `스냅샷 초당 ${b.snaps.length}회`);
check(b.snaps.at(-1)!.pl[0]!.x > x0 + 0.5, '상대 화면에서도 이동이 보임');
a.ws.send('{"t":"in","s":3,"x":999,"y":0}'); a.ws.send('쓰레기 값'); await sleep(150);
check(!a.closed && b.snaps.at(-1)!.pl[0]!.m === 0, '잘못된 입력 무시');

b.ws.close();
check(await a.until(() => a.room?.phase === 'paused'), '상대 이탈 → 일시정지');
const b2 = new Client(code, '아내', b.token);
check(await b2.until(() => b2.you === b.you && b2.room?.phase === 'countdown'), '재접속 → 같은 자리 복귀');
check(await a.until(() => a.room?.phase === 'playing'), '라운드 재개');
a.send({ t: 'leave' }); b2.send({ t: 'leave' });
await sleep(200);
console.log(failed ? `\n실패 ${failed}건` : '\n모두 통과');
process.exit(failed ? 1 : 0);
