// 클라이언트 ↔ 서버 메시지 형식과 클라이언트 메시지 검증
import { STAGES } from './data.ts';
import type { GameEvent, Item, Order, Result } from './game.ts';

export type Phase = 'lobby' | 'countdown' | 'playing' | 'paused' | 'result';

export type ClientMsg =
  | { t: 'join'; token?: string; name: string; prog: number }
  | { t: 'stage'; i: number }
  | { t: 'ready'; v: boolean }
  | { t: 'in'; s: number; x: number; y: number; a: boolean; d: boolean }
  | { t: 'ping'; k: number }
  | { t: 'pause' } | { t: 'resume' } | { t: 'alone' }
  | { t: 'retry' } | { t: 'next' } | { t: 'lobby' } | { t: 'leave' };

export interface SnapPlayer { x: number; y: number; fx: number; fy: number; h: Item | null; w: number; d: 0 | 1; m: 0 | 1; a: number; g: number }
/** 비어 있지 않은 스테이션만 담는다. i=번호 */
export interface SnapStation { i: number; it?: Item; p?: number; c?: string[]; s?: number; ct?: number; n?: number }
export interface Snap {
  t: 'snap'; ph: Phase; cd: number; now: number; time: number; score: number; combo: number; served: number;
  pl: SnapPlayer[]; st?: SnapStation[]; or?: Order[]; ev?: GameEvent[];
}
export interface RoomInfo {
  t: 'room'; phase: Phase; solo: boolean; stage: number; unlocked: number; reason: string; round: number;
  players: ({ name: string; ready: boolean; online: boolean } | null)[];
}
export type ServerMsg =
  | { t: 'welcome'; token: string; you: number; code: string }
  | RoomInfo
  | Snap
  | ({ t: 'result' } & Result)
  | { t: 'err'; code: string; msg: string; fatal?: boolean };

export const MAX_MSG = 512;
export const NAME_MAX = 8;

export function cleanName(v: unknown): string {
  const s = typeof v === 'string' ? v : '';
  const t = s.replace(/[\p{C}<>&"'`]/gu, '').replace(/\s+/g, ' ').trim();
  return [...t].slice(0, NAME_MAX).join('') || '요리사';
}

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** 형식과 범위가 올바른 메시지만 통과시킨다. 이상하면 null */
export function parseClient(raw: unknown): ClientMsg | null {
  if (typeof raw !== 'string' || raw.length > MAX_MSG) return null;
  let m: Record<string, unknown>;
  try { m = JSON.parse(raw); } catch { return null; }
  if (!m || typeof m !== 'object') return null;
  switch (m.t) {
    case 'join': {
      const token = typeof m.token === 'string' && /^[0-9a-f-]{36}$/.test(m.token) ? m.token : undefined;
      const prog = num(m.prog) ? Math.max(0, Math.min(STAGES.length - 1, Math.floor(m.prog))) : 0;
      return { t: 'join', name: cleanName(m.name), prog, ...(token ? { token } : {}) };
    }
    case 'stage': return Number.isInteger(m.i) && STAGES[m.i as number] ? { t: 'stage', i: m.i as number } : null;
    case 'ready': return typeof m.v === 'boolean' ? { t: 'ready', v: m.v } : null;
    case 'in':
      if (!num(m.x) || !num(m.y) || Math.abs(m.x) > 1.01 || Math.abs(m.y) > 1.01) return null;
      if (!Number.isSafeInteger(m.s) || (m.s as number) < 0) return null;
      return { t: 'in', s: m.s as number, x: m.x, y: m.y, a: m.a === 1 || m.a === true, d: m.d === 1 || m.d === true };
    case 'ping': return m.k === 0 || m.k === 1 ? { t: 'ping', k: m.k } : null;
    case 'pause': case 'resume': case 'alone': case 'retry': case 'next': case 'lobby': case 'leave':
      return { t: m.t };
    default: return null;
  }
}
