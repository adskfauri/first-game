// 기기에 남기는 값: 닉네임, 설정, 혼자 연습 기록(닉네임별), 마지막 방. PIN은 저장하지 않는다.
import { unlockedOf, type StageBest } from '../shared/profile.ts';

export interface Solo { unlocked: number; best: Record<string, StageBest> }
interface Data { name: string; mute: boolean; vib: boolean; solo: Record<string, Solo>; room: { code: string; name: string; at: number } | null }
const KEY = 'couple-kitchen/v2';

function load(): Data {
  const d: Data = { name: '', mute: false, vib: true, solo: {}, room: null };
  try { return { ...d, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return d; }
}
export const store: Data = load();
export function save() { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* 사생활 보호 모드 */ } }

export const soloOf = (name: string): Solo => {
  const s = store.solo[name] ?? { unlocked: 0, best: {} };
  return { ...s, unlocked: unlockedOf(s.unlocked, s.best) };
};
export function recordSolo(name: string, stage: number, score: number, stars: number, unlocked: number) {
  const s = soloOf(name), old = s.best[stage];
  s.best[stage] = { score: Math.max(score, old?.score ?? 0), stars: Math.max(stars, old?.stars ?? 0) };
  s.unlocked = Math.max(s.unlocked, unlocked);
  store.solo[name] = s;
  save();
}

// 로그인 세션은 이 탭에서만 유지한다(새로고침·재연결용). 탭을 닫으면 PIN을 다시 묻는다.
const SKEY = 'couple-kitchen/session';
export interface Session { name: string; session: string }
export function loadSession(): Session | null { try { return JSON.parse(sessionStorage.getItem(SKEY) ?? 'null'); } catch { return null; } }
export function saveSession(s: Session | null) { try { if (s) sessionStorage.setItem(SKEY, JSON.stringify(s)); else sessionStorage.removeItem(SKEY); } catch { /* 저장소 차단 */ } }
