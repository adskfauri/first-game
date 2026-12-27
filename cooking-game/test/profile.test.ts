import { describe, expect, it } from 'vitest';
import { MAX_FAILS, ProfileCore, cleanNick, nickKey, validPin, type ProfileSave } from '../src/shared/profile.ts';
import { STAGES } from '../src/shared/data.ts';

function make() {
  let disk = '';
  const c: ProfileCore = new ProfileCore(null, () => { disk = JSON.stringify(c.s); });
  return { c, disk: () => disk, reload: () => new ProfileCore(JSON.parse(disk) as ProfileSave, () => {}) };
}
const rec = (o = {}) => ({ key: 'r1', stage: 0, score: 300, stars: 1, served: 4, badge: '칼질 장인', ...o });

describe('닉네임·PIN 규칙', () => {
  it('2~10자만 허용하고 위험한 문자는 거부한다', () => {
    expect(cleanNick('  우리  여보 ')).toBe('우리 여보');
    expect(cleanNick('가')).toBeNull();
    expect(cleanNick('가나다라마바사아자차')).toBe('가나다라마바사아자차');
    expect(cleanNick('가나다라마바사아자차카')).toBeNull();
    expect(cleanNick('여보💕')).toBe('여보💕');
    for (const v of ['<b>', 'a\u0000b', 'a/b', '\u202e여보', 3, null]) expect(cleanNick(v)).toBeNull();
  });
  it('아이폰 자모 분리 입력과 대소문자·공백 차이를 같은 이름으로 본다', () => {
    expect(nickKey(cleanNick('여보'.normalize('NFD'))!)).toBe(nickKey('여보'));
    expect(nickKey('My Love')).toBe(nickKey('mylove'));
  });
  it('PIN은 숫자 4자리', () => {
    expect(validPin('0123')).toBe(true);
    for (const v of ['123', '12345', '12a4', '１２３４', 1234, undefined]) expect(validPin(v)).toBe(false);
  });
});

describe('프로필', () => {
  it('저장 후 다시 불러오고, PIN 평문과 세션 원문은 저장하지 않는다', async () => {
    const m = make();
    const made = await m.c.login('여보', '7391', true);
    if (!made.ok) throw new Error();
    m.c.record(rec());
    // 무작위 해시와 시각 숫자에는 우연히 7391이 들어갈 수 있어 빼고 본다
    expect(m.disk().replace(/[0-9a-f]{32,}|\d{13}/g, '')).not.toContain('7391');
    expect(m.disk()).not.toContain(made.session);
    const c2 = m.reload(), again = await c2.login('여보', '7391', false);
    expect(again).toMatchObject({ ok: true, created: false, profile: { name: '여보', served: 4, unlocked: 1, stages: { 0: { score: 300, stars: 1 } }, badges: { '칼질 장인': 1 } } });
    expect((await c2.verify(made.session))?.name).toBe('여보');
    expect(await c2.verify('0'.repeat(64))).toBeNull();
  });
  it('없는 닉네임은 new, 있는 닉네임으로 만들면 taken', async () => {
    const { c } = make();
    expect(await c.login('여보', '1111', false)).toMatchObject({ code: 'new' });
    const r = await Promise.all([c.login('여보', '1111', true), c.login('여보', '2222', true)]);
    expect(r.map((v) => v.ok).sort()).toEqual([false, true]);
    expect(await c.login('여보', '3333', true)).toMatchObject({ code: 'taken' });
  });
  it('PIN이 틀리면 거부하고 연속으로 틀리면 잠갔다가 풀린다', async () => {
    const { c } = make(); const t = 1_000_000;
    await c.login('여보', '1111', true, t);
    expect(await c.login('여보', '0000', false, t)).toMatchObject({ ok: false, code: 'pin', left: MAX_FAILS - 1 });
    for (let i = 1; i < MAX_FAILS; i++) await c.login('여보', '0000', false, t);
    expect(await c.login('여보', '1111', false, t + 1000)).toMatchObject({ code: 'locked', wait: 29 });
    expect(await c.login('여보', '1111', false, t + 31_000)).toMatchObject({ ok: true });
    expect(c.s!.fails).toBe(0);
  });
  it('최고 기록만 남고, 같은 라운드는 두 번 더하지 않는다', async () => {
    const { c } = make();
    await c.login('여보', '1111', true);
    c.record(rec()); c.record(rec());
    c.record(rec({ key: 'r2', score: 100, stars: 0, served: 1, badge: '설거지 요정' }));
    expect(c.s!.profile).toMatchObject({ rounds: 2, served: 5, unlocked: 1, stages: { 0: { score: 300, stars: 1 } }, badges: { '칼질 장인': 1, '설거지 요정': 1 } });
    c.record(rec({ key: 'r3', stage: STAGES.length - 1, stars: 3 }));
    expect(c.s!.profile.unlocked).toBe(STAGES.length - 1);
  });
  it('스테이지가 6개이던 때 마지막까지 깬 기록은 새 스테이지로 이어진다', async () => {
    const { c } = make();
    await c.login('여보', '1111', true);
    const old = structuredClone(c.s!);
    old.profile.unlocked = 5; old.profile.stages = { 5: { score: 400, stars: 1 } };
    const again = await new ProfileCore(old, () => {}).login('여보', '1111', false);
    expect(again.ok && again.profile.unlocked).toBe(6);
    old.profile.unlocked = 5; old.profile.stages = { 5: { score: 90, stars: 0 } };
    expect(new ProfileCore(old, () => {}).s!.profile.unlocked).toBe(5);
  });
});
