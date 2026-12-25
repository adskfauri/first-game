// 기기에 남기는 값: 닉네임, 기록, 설정, 재접속 정보
export interface Best { score: number; stars: number }
interface Data { name: string; mute: boolean; vib: boolean; unlocked: number; solo: Record<string, Best>; duo: Record<string, Best>; room: { code: string; token: string; at: number } | null; seen: number }
const KEY = 'couple-kitchen/v1';
const DEF: Data = { name: '', mute: false, vib: true, unlocked: 0, solo: {}, duo: {}, room: null, seen: 0 };

function load(): Data {
  try { return { ...DEF, solo: {}, duo: {}, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return { ...DEF, solo: {}, duo: {} }; }
}
export const store: Data = load();
export function save() { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* 사생활 보호 모드 */ } }

/** 최고 기록이면 true */
export function record(solo: boolean, stage: number, score: number, stars: number, unlocked: number): boolean {
  const t = solo ? store.solo : store.duo, old = t[stage];
  const best = score > (old?.score ?? 0);
  t[stage] = { score: Math.max(score, old?.score ?? 0), stars: Math.max(stars, old?.stars ?? 0) };
  store.unlocked = Math.max(store.unlocked, unlocked);
  save();
  return best;
}
