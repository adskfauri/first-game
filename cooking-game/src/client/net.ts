import type { ClientMsg, ServerMsg } from '../shared/protocol.ts';
import { RoomCore, TICK, type Joiner } from '../shared/room.ts';

export type LinkState = 'connecting' | 'open' | 'lost' | 'closed';
export interface Transport {
  send(m: ClientMsg): void;
  close(): void;
}
export interface Handlers { onMsg(m: ServerMsg): void; onLink(s: LinkState): void }

/** 끊기면 스스로 다시 연결하는 WebSocket. 연결될 때마다 join을 보내 같은 자리로 복귀한다. */
export class WsTransport implements Transport {
  private ws: WebSocket | null = null;
  private dead = false;
  private tries = 0;
  private lastRx = 0;
  private beat: number;
  private retry = 0;
  private opened = false;
  private code: string;
  private join: () => ClientMsg;
  private h: Handlers;

  constructor(code: string, join: () => ClientMsg, h: Handlers) {
    this.code = code; this.join = join; this.h = h;
    this.open();
    this.beat = window.setInterval(() => {
      if (this.ws?.readyState !== WebSocket.OPEN) return;
      if (performance.now() - this.lastRx > 9000) { this.reconnect(); return; }
      this.ws.send('ping');
    }, 3000);
    addEventListener('online', this.kick);
    addEventListener('pageshow', this.kick);
    document.addEventListener('visibilitychange', this.kick);
  }
  private kick = () => {
    if (this.dead || document.hidden) return;
    if (!this.ws || this.ws.readyState >= WebSocket.CLOSING) { this.tries = 0; clearTimeout(this.retry); this.open(); return; }
    // 백그라운드에 있는 동안 소켓이 조용히 죽는 경우가 많다. 바로 찔러 보고 답이 없으면 새로 연결한다
    const ws = this.ws, seen = this.lastRx;
    if (ws.readyState !== WebSocket.OPEN || performance.now() - seen < 1500) return;
    ws.send('ping');
    setTimeout(() => { if (this.ws === ws && this.lastRx === seen) { this.tries = 0; this.reconnect(); } }, 1500);
  };
  private open() {
    if (this.dead) return;
    this.h.onLink(this.opened ? 'lost' : 'connecting');
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/rooms/${this.code}/ws`);
    this.ws = ws;
    ws.onopen = () => { this.lastRx = performance.now(); ws.send(JSON.stringify(this.join())); };
    ws.onmessage = (e) => {
      if (this.ws !== ws) return;
      this.lastRx = performance.now();
      if (e.data === 'pong') return;
      const m = JSON.parse(e.data as string) as ServerMsg;
      if (m.t === 'welcome') { this.tries = 0; this.opened = true; this.h.onLink('open'); }
      if (m.t === 'err' && m.fatal) this.close();
      this.h.onMsg(m);
    };
    ws.onclose = (e) => {
      if (this.ws !== ws || this.dead) return;
      if (e.code === 4001) { this.close(); this.h.onMsg({ t: 'err', code: 'replaced', msg: '다른 창에서 이 자리로 접속했어요.', fatal: true }); return; }
      this.reconnect();
    };
  }
  private reconnect() {
    const old = this.ws; this.ws = null;
    try { old?.close(); } catch { /* 이미 닫힘 */ }
    if (this.dead) return;
    this.h.onLink(this.opened ? 'lost' : 'connecting');
    clearTimeout(this.retry);
    this.retry = window.setTimeout(() => this.open(), Math.min(3000, 300 * 2 ** this.tries++));
  }
  send(m: ClientMsg) { if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m)); }
  close() {
    this.dead = true; clearInterval(this.beat); clearTimeout(this.retry);
    removeEventListener('online', this.kick); removeEventListener('pageshow', this.kick); document.removeEventListener('visibilitychange', this.kick);
    try { this.ws?.close(); } catch { /* 이미 닫힘 */ }
    this.h.onLink('closed');
  }
}

/** 혼자 연습: 서버와 똑같은 방 로직을 브라우저 안에서 돌린다. */
export class LocalTransport implements Transport {
  private core: RoomCore;
  private timer: number;
  private last = performance.now();
  private acc = 0;
  private dead = false;
  constructor(join: Joiner, h: Handlers) {
    this.core = new RoomCore({ code: '', solo: true }, {
      out: (_, m) => { if (!this.dead) h.onMsg(structuredClone(m)); },
      seed: () => Math.floor(Math.random() * 2 ** 32),
    });
    this.timer = window.setInterval(() => {
      const now = performance.now();
      this.acc += Math.min(0.25, (now - this.last) / 1000); this.last = now;
      while (this.acc >= TICK) { this.acc -= TICK; this.core.tick(); }
    }, TICK * 1000);
    h.onLink('open');
    this.core.join(join);
  }
  send(m: ClientMsg) { if (!this.dead) this.core.handle(0, m); }
  close() { this.dead = true; clearInterval(this.timer); }
}
