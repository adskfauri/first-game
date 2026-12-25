import { DurableObject } from 'cloudflare:workers';
import { ProfileCore, type LoginResult, type Profile, type ProfileSave, type RoundRecord } from '../shared/profile.ts';
import type { Env } from './room-do.ts';

/** 닉네임 하나 = Durable Object 하나. 같은 닉네임 요청은 모두 여기로 모이므로 중복 생성이 생기지 않는다. */
export class ProfileDO extends DurableObject<Env> {
  private core: ProfileCore;
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const sql = ctx.storage.sql;
    sql.exec('CREATE TABLE IF NOT EXISTS profile (id INTEGER PRIMARY KEY, data TEXT NOT NULL)');
    const row = sql.exec<{ data: string }>('SELECT data FROM profile WHERE id = 1').toArray()[0];
    this.core = new ProfileCore(row ? (JSON.parse(row.data) as ProfileSave) : null, () => {
      sql.exec('INSERT OR REPLACE INTO profile (id, data) VALUES (1, ?)', JSON.stringify(this.core.s));
    });
  }
  login(name: string, pin: string, create: boolean): Promise<LoginResult> { return this.core.login(name, pin, create); }
  verify(session: string): Promise<Profile | null> { return this.core.verify(session); }
  record(r: RoundRecord): Profile | null { return this.core.record(r); }
}
