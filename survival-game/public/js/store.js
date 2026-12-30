// 저장: 이 기기의 localStorage에 둔다. 읽지 못하는 저장은 이유를 구분하고 함부로 지우지 않는다
export const KEY = { save: 'last-neighborhood:save', bak: 'last-neighborhood:backup', rec: 'last-neighborhood:records', opt: 'last-neighborhood:options', own: 'last-neighborhood:owner' };
/** 저장 형식 번호. 옛 저장을 못 읽게 바꿀 때만 올리고, UP에 이전 번호에서 올리는 함수를 넣는다 */
export const VER = 1;
const UP = {};
const APP = 'last-neighborhood', LIMIT = 2e6, BAK_EVERY = 60000;

export const valid = (s) => !!s && s.v === VER && [s.t, s.seed, s.p?.x, s.p?.y, s.p?.hp].every(Number.isFinite) && s.p.hp > 0 && [s.box, s.doors, s.z, s.p.inv].every(Array.isArray);
export function upgrade(s) { while (s && s.v < VER && UP[s.v]) s = UP[s.v](s); return s; }
const newer = (s) => Number.isInteger(s?.v) && s.v > VER;

export class Vault {
  constructor(ls, now = Date.now) { this.ls = ls; this.now = now; this.id = null; this.bakAt = 0; this.size = 0; }
  // 사생활 보호 모드 등에서 저장소가 막혀도 게임은 돌아가야 한다
  raw(k) { try { return this.ls().getItem(k); } catch { return null; } }
  get(k) { try { return JSON.parse(this.raw(k)); } catch { return null; } }
  put(k, t) { try { this.ls().setItem(k, t); return true; } catch { return false; } }
  set(k, v) { return this.put(k, JSON.stringify(v)); }
  del(k) { try { this.ls().removeItem(k); } catch { /* 저장소 없음 */ } }

  /** 읽을 수 있는 저장을 최근 것부터 */
  list() { return [KEY.save, KEY.bak].map((k) => ({ k, s: upgrade(this.get(k)) })).filter((v) => valid(v.s)); }
  /** none 없음 · ok 읽을 수 있음 · newer 더 새로운 게임에서 만든 저장 · broken 깨짐 */
  state() { if (this.raw(KEY.save) === null && this.raw(KEY.bak) === null) return 'none'; if (newer(this.get(KEY.save))) return 'newer'; return this.list().length ? 'ok' : 'broken'; }

  /** 이 창이 저장의 주인이 된다. 두 창이 번갈아 덮어쓰지 않게 마지막에 시작한 창만 쓴다 */
  claim() { const id = Math.random().toString(36).slice(2) + this.now().toString(36); this.id = this.put(KEY.own, id) ? id : null; }
  mine() { const o = this.raw(KEY.own); return !this.id || !o || o === this.id; }
  /** ok 저장함 · full 저장할 수 없음 · lost 다른 창이 이어 하는 중 */
  write(s) {
    if (!this.mine()) return 'lost'; const text = JSON.stringify(s);
    // 1분마다 직전 저장을 예비본으로 남긴다. 쓰는 도중 꺼지거나 깨져도 되돌아갈 곳이 있다
    if (this.now() - this.bakAt > BAK_EVERY) { const old = this.raw(KEY.save); if (old && valid(upgrade(this.get(KEY.save))) && this.put(KEY.bak, old)) this.bakAt = this.now(); }
    let ok = this.put(KEY.save, text);
    // 공간이 모자라면 예비본 자리를 비워 최신 저장을 살린다. 그래도 안 되면 예비본을 되돌린다
    if (!ok) { const bak = this.raw(KEY.bak); if (bak !== null) { this.del(KEY.bak); ok = this.put(KEY.save, text); if (!ok) this.put(KEY.bak, bak); } }
    if (ok) this.size = text.length; return ok ? 'ok' : 'full';
  }
  /** 예비본으로 시작했을 때: 못 읽는 저장이 예비본을 덮지 않게 한다 */
  keepBak() { this.bakAt = this.now(); }
  wipe() { this.del(KEY.save); this.del(KEY.bak); this.bakAt = 0; }
}

/** 내보낼 글. 읽지 못하는 저장은 원본 그대로 꺼내 둔다 */
export function pack(vault) { const v = vault.state() === 'newer' ? null : vault.list()[0]; return v ? JSON.stringify({ app: APP, kind: 'save', at: new Date(vault.now()).toISOString(), save: v.s }) : vault.raw(KEY.save) ?? vault.raw(KEY.bak); }
/** 가져온 글을 저장으로. 밖에서 온 파일이므로 믿지 않는다. 문제가 있으면 이유를 담아 던진다 */
export function unpack(text, items) {
  const no = (m) => { throw new Error(m); }; if (text.length > LIMIT) no('파일이 너무 크다'); let d; try { d = JSON.parse(text); } catch { no('저장 파일이 아니다'); }
  if (d?.app !== undefined && d.app !== APP) no('다른 게임의 저장이다'); const raw = d?.save ?? d; if (newer(raw)) no('더 새로운 게임에서 만든 저장이다. 게임을 새로 고친 뒤 다시 가져오자'); const s = upgrade(raw); if (!valid(s)) no('저장 파일이 아니거나 깨졌다');
  // 화면에 그대로 그려지는 글이 있어 태그가 섞인 파일은 받지 않는다
  const walk = (v, depth) => { if (depth > 12) no('저장 파일이 깨졌다'); if (typeof v === 'string') { if (/[<>&"]/.test(v)) no('저장 파일이 깨졌다'); } else if (v && typeof v === 'object') { for (const [k, x] of Object.entries(v)) { walk(k, depth + 1); walk(x, depth + 1); } } }; walk(s, 0);
  const things = [s.p.inv, ...s.box.map((b) => (b ? b[1] : [])), (s.drops ?? []).map((d) => d?.it), ...(s.corpses ?? []).map((c) => c?.items ?? []), ...(s.lp?.ev ?? []).map((e) => e?.box?.items ?? [])];
  if (things.some((L) => !Array.isArray(L) || L.some((i) => !i || !Object.hasOwn(items, i.id) || !Number.isFinite(i.n))) || [s.p.hot ?? []].flat().some((h) => h && !Object.hasOwn(items, h))) no('모르는 물건이 들어 있다'); return s;
}
