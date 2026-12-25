import { DurableObject } from 'cloudflare:workers';
import { MAX_MSG, parseClient, type ServerMsg } from '../shared/protocol.ts';
import { RoomCore, TICK, type RoomSave } from '../shared/room.ts';

export interface Env { ASSETS: Fetcher; ROOM: DurableObjectNamespace<RoomDO> }

const EMPTY_TTL = 30 * 60_000; // 아무도 없으면 30분 뒤 방 삭제
const SAVE_EVERY = 5_000; // 플레이 중 저장 간격
const PLAY_SILENCE = 6_000; // 플레이 중 이만큼 조용하면 끊긴 것으로 본다(입력 하트비트 1초)
const IDLE_SILENCE = 25_000; // 로비에서 ping이 끊긴 소켓 판정
const MAX_MSGS_PER_SEC = 80;
const FLOOD_MSGS_PER_SEC = 400;

interface Conn { slot: number; last: number; winStart: number; count: number }

/** 방 코드 하나 = Durable Object 하나. 게임 상태는 전부 여기서 결정한다. */
export class RoomDO extends DurableObject<Env> {
  private core: RoomCore | null = null;
  private conns = new Map<WebSocket, Conn>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private last = 0;
  private acc = 0;
  private savedAt = 0;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS room (id INTEGER PRIMARY KEY, data TEXT NOT NULL)');
    const row = ctx.storage.sql.exec<{ data: string }>('SELECT data FROM room WHERE id = 1').toArray()[0];
    if (!row) return;
    // 최대 절전에서 깨어난 경우 살아 있는 소켓의 자리를 복원한다
    const online: number[] = [];
    for (const ws of ctx.getWebSockets()) {
      const slot = (ws.deserializeAttachment() as { slot?: number } | null)?.slot ?? -1;
      this.conns.set(ws, { slot, last: Date.now(), winStart: 0, count: 0 });
      if (slot >= 0) online.push(slot);
    }
    this.core = this.makeCore(JSON.parse(row.data) as RoomSave);
    this.core.markRestored(online);
  }

  private makeCore(init: RoomSave | { code: string; solo: boolean }) {
    return new RoomCore(init, {
      out: (slot, msg) => this.send(slot, msg),
      token: () => crypto.randomUUID(),
      seed: () => crypto.getRandomValues(new Uint32Array(1))[0]!,
    });
  }

  private send(slot: number | null, msg: ServerMsg) {
    const text = JSON.stringify(msg);
    for (const [ws, c] of this.conns) {
      if (c.slot < 0 || (slot !== null && c.slot !== slot)) continue;
      try { ws.send(text); } catch { /* 닫히는 중인 소켓 */ }
    }
  }

  async create(code: string): Promise<boolean> {
    if (this.core) return false;
    this.core = this.makeCore({ code, solo: false });
    this.save();
    await this.ctx.storage.setAlarm(Date.now() + EMPTY_TTL);
    return true;
  }

  override async fetch(): Promise<Response> {
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    if (!this.core) {
      this.fail(server, 'no_room', '방을 찾을 수 없어요. 코드를 다시 확인해 주세요.');
    } else if (this.conns.size >= 6) {
      this.fail(server, 'full', '이미 두 명이 요리 중인 방이에요.');
    } else {
      this.conns.set(server, { slot: -1, last: Date.now(), winStart: 0, count: 0 });
      server.serializeAttachment({ slot: -1 });
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  private fail(ws: WebSocket, code: string, msg: string) {
    ws.send(JSON.stringify({ t: 'err', code, msg, fatal: true } satisfies ServerMsg));
    ws.close(4000, code);
  }

  override async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    const c = this.conns.get(ws), core = this.core;
    if (!c || !core) return;
    const now = Date.now();
    c.last = now;
    if (now - c.winStart >= 1000) { c.winStart = now; c.count = 0; }
    c.count++;
    if (c.count > FLOOD_MSGS_PER_SEC) { this.drop(ws); ws.close(4008, 'flood'); return; }
    if (c.count > MAX_MSGS_PER_SEC || typeof raw !== 'string' || raw.length > MAX_MSG) return;
    const m = parseClient(raw);
    if (!m) return;

    if (m.t === 'join') {
      if (c.slot >= 0) return;
      this.dropStale(now);
      const slot = core.pickSlot(m.token);
      if (slot < 0) {
        this.conns.delete(ws);
        this.fail(ws, 'full', '이미 두 명이 요리 중인 방이에요.');
        return;
      }
      // 같은 사람이 다시 접속했으면 옛 소켓을 정리한다
      for (const [old, oc] of [...this.conns]) if (oc.slot === slot) { this.conns.delete(old); old.close(4001, 'replaced'); }
      // join()이 보내는 환영 메시지를 받으려면 자리를 먼저 알아야 한다
      c.slot = slot;
      ws.serializeAttachment({ slot });
      core.join(m);
      await this.ctx.storage.deleteAlarm();
      this.save();
    } else if (c.slot >= 0) {
      core.handle(c.slot, m);
      if (m.t === 'leave') { this.conns.delete(ws); ws.close(1000, 'bye'); await this.afterDrop(); }
      if (m.t !== 'in' && m.t !== 'ping') this.save();
    }
    this.syncTimer();
  }

  override async webSocketClose(ws: WebSocket) { this.drop(ws); await this.afterDrop(); }
  override async webSocketError(ws: WebSocket) { this.drop(ws); await this.afterDrop(); }

  private drop(ws: WebSocket) {
    const c = this.conns.get(ws);
    if (!c) return;
    this.conns.delete(ws);
    if (c.slot >= 0) this.core?.disconnect(c.slot);
  }

  private async afterDrop() {
    this.syncTimer();
    if (!this.core) return;
    this.save();
    if (!this.core.anyOnline) await this.ctx.storage.setAlarm(Date.now() + EMPTY_TTL);
  }

  /** 새 접속이 들어올 때, 응답 없는 소켓이 자리를 막고 있으면 비운다 */
  private dropStale(now: number) {
    for (const [ws, c] of [...this.conns]) {
      const seen = Math.max(c.last, this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? 0);
      if (c.slot >= 0 && now - seen > IDLE_SILENCE) { this.drop(ws); ws.close(4002, 'stale'); }
    }
  }

  private syncTimer() {
    const run = !!this.core?.active;
    if (run && !this.timer) {
      this.last = Date.now(); this.acc = 0;
      for (const c of this.conns.values()) c.last = this.last;
      this.timer = setInterval(() => this.loop(), TICK * 1000);
    } else if (!run && this.timer) { clearInterval(this.timer); this.timer = null; }
  }

  private loop() {
    const core = this.core!;
    const now = Date.now();
    this.acc += Math.min(0.25, (now - this.last) / 1000);
    this.last = now;
    while (this.acc >= TICK && core.active) { this.acc -= TICK; core.tick(); }
    for (const [ws, c] of [...this.conns]) {
      if (c.slot >= 0 && now - c.last > PLAY_SILENCE) { this.drop(ws); ws.close(4002, 'stale'); void this.afterDrop(); }
    }
    if (now - this.savedAt > SAVE_EVERY || !core.active) this.save();
    this.syncTimer();
  }

  private save() {
    if (!this.core) return;
    this.savedAt = Date.now();
    this.ctx.storage.sql.exec('INSERT OR REPLACE INTO room (id, data) VALUES (1, ?)', JSON.stringify(this.core.s));
  }

  override async alarm() {
    if (this.core?.anyOnline) return;
    for (const ws of this.ctx.getWebSockets()) ws.close(4003, 'expired');
    this.conns.clear();
    this.core = null;
    await this.ctx.storage.deleteAll();
    this.ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS room (id INTEGER PRIMARY KEY, data TEXT NOT NULL)');
  }
}
