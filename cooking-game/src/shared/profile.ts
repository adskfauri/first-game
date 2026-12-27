// 프로필 규칙(순수 로직): 닉네임/PIN 검증, 로그인, 잠금, 라운드 결과 반영
import { STAGES } from './data.ts';

export interface StageBest { score: number; stars: number }
/** 클라이언트에 보여 주는 프로필. 비밀 정보는 들어가지 않는다. */
export interface Profile {
  name: string;
  unlocked: number; // 열린 마지막 스테이지 번호(0부터)
  stages: Record<string, StageBest>;
  badges: Record<string, number>; // 배지 이름 → 받은 횟수
  served: number; // 내가 직접 서빙한 총 접시 수
  rounds: number;
  lastPlayed: number; // 마지막 플레이 시각(ms), 없으면 0
  createdAt: number;
}
export interface RoundRecord { key: string; stage: number; score: number; stars: number; served: number; badge: string }

export interface ProfileSave {
  v: 1; profile: Profile; salt: string; pinHash: string;
  sessions: { h: string; exp: number }[];
  fails: number; lockUntil: number;
  applied: string[]; // 이미 반영한 라운드(중복 저장 방지)
}

export const NICK_MIN = 2;
export const NICK_MAX = 10;
export const PIN_ITERATIONS = 20_000;
export const MAX_FAILS = 5;
const SESSION_TTL = 30 * 24 * 3600_000;
const MAX_SESSIONS = 5;

/** 화면에 보일 닉네임. 규칙에 어긋나면 null */
export function cleanNick(v: unknown): string | null {
  if (typeof v !== 'string' || v.length > 60) return null;
  const s = v.normalize('NFC').replace(/\s+/g, ' ').trim();
  if (/[\p{C}<>&"'`\\/]/u.test(s.replace(/\u200d/g, ''))) return null;
  const n = [...s].length;
  return n >= NICK_MIN && n <= NICK_MAX ? s : null;
}
/** 같은 닉네임인지 비교하는 열쇠: 대소문자·공백·전각 차이는 같은 이름으로 본다 */
export const nickKey = (name: string) => name.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
export const validPin = (v: unknown): v is string => typeof v === 'string' && /^\d{4}$/.test(v);

const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b as ArrayBuffer)].map((v) => v.toString(16).padStart(2, '0')).join('');
const randomHex = (n: number) => hex(crypto.getRandomValues(new Uint8Array(n)));
const enc = (s: string) => new TextEncoder().encode(s);
async function hashPin(pin: string, salt: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc(pin), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc(salt), iterations: PIN_ITERATIONS }, key, 256));
}
const sha = async (s: string) => hex(await crypto.subtle.digest('SHA-256', enc(s)));
function equal(a: string, b: string): boolean {
  let d = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1));
  return d === 0;
}

export type LoginResult =
  | { ok: true; created: boolean; session: string; profile: Profile }
  | { ok: false; code: 'new' | 'taken' | 'pin' | 'locked'; wait?: number; left?: number };

/** 별을 받은 스테이지의 다음 단계까지 열린다. 스테이지가 나중에 추가돼도 예전 기록으로 이어서 열어 준다. */
export const unlockedOf = (unlocked: number, stages: Record<string, StageBest>) =>
  Math.min(STAGES.length - 1, Math.max(unlocked, ...Object.entries(stages).map(([i, b]) => (b.stars > 0 ? +i + 1 : 0))));

/** 닉네임 하나를 담당하는 저장소. save가 null이면 아직 없는 닉네임 */
export class ProfileCore {
  s: ProfileSave | null;
  private persist: () => void;
  constructor(save: ProfileSave | null, persist: () => void) {
    this.s = save; this.persist = persist;
    if (save) save.profile.unlocked = unlockedOf(save.profile.unlocked, save.profile.stages);
  }

  /** create=false면 불러오기만, true면 새로 만들기만 한다(이미 있으면 거부). */
  async login(name: string, pin: string, create: boolean, now = Date.now()): Promise<LoginResult> {
    if (create) {
      if (this.s) return { ok: false, code: 'taken' };
      const salt = randomHex(16), pinHash = await hashPin(pin, salt);
      if (this.s) return { ok: false, code: 'taken' }; // 해시하는 사이 다른 요청이 먼저 만들었다
      this.s = {
        v: 1, salt, pinHash, sessions: [], fails: 0, lockUntil: 0, applied: [],
        profile: { name, unlocked: 0, stages: {}, badges: {}, served: 0, rounds: 0, lastPlayed: 0, createdAt: now },
      };
      return this.open(true, now);
    }
    const s = this.s;
    if (!s) return { ok: false, code: 'new' };
    if (s.lockUntil > now) return { ok: false, code: 'locked', wait: Math.ceil((s.lockUntil - now) / 1000) };
    // 동시에 여러 번 찍어 보는 시도도 세도록, 확인하기 전에 먼저 실패로 기록한다
    s.fails++;
    if (s.fails >= MAX_FAILS) s.lockUntil = now + Math.min(15 * 60_000, 30_000 * 2 ** (s.fails - MAX_FAILS));
    const fails = s.fails;
    this.persist();
    if (!equal(await hashPin(pin, s.salt), s.pinHash)) {
      return fails >= MAX_FAILS ? { ok: false, code: 'locked', wait: Math.ceil((s.lockUntil - now) / 1000) } : { ok: false, code: 'pin', left: MAX_FAILS - fails };
    }
    s.fails = 0; s.lockUntil = 0;
    return this.open(false, now);
  }

  private async open(created: boolean, now: number): Promise<LoginResult> {
    const s = this.s!, session = randomHex(32);
    const h = await sha(session);
    s.sessions = [...s.sessions.filter((v) => v.exp > now), { h, exp: now + SESSION_TTL }].slice(-MAX_SESSIONS);
    this.persist();
    return { ok: true, created, session, profile: structuredClone(s.profile) };
  }

  /** 로그인 때 받은 세션이 맞으면 프로필을 돌려준다. */
  async verify(session: string, now = Date.now()): Promise<Profile | null> {
    if (!this.s) return null;
    const h = await sha(session);
    return this.s.sessions.some((v) => v.exp > now && equal(v.h, h)) ? structuredClone(this.s.profile) : null;
  }

  /** 라운드 결과 반영. 같은 라운드가 두 번 와도 한 번만 더한다. */
  record(r: RoundRecord, now = Date.now()): Profile | null {
    const s = this.s;
    if (!s) return null;
    if (!s.applied.includes(r.key)) {
      const p = s.profile, old = p.stages[r.stage];
      p.stages[r.stage] = { score: Math.max(r.score, old?.score ?? 0), stars: Math.max(r.stars, old?.stars ?? 0) };
      if (r.stars > 0) p.unlocked = Math.max(p.unlocked, Math.min(STAGES.length - 1, r.stage + 1));
      p.badges[r.badge] = (p.badges[r.badge] ?? 0) + 1;
      p.served += r.served; p.rounds++; p.lastPlayed = now;
      s.applied = [...s.applied, r.key].slice(-30);
      this.persist();
    }
    return structuredClone(s.profile);
  }
}
