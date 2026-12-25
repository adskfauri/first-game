// 프레임 시간을 보고 화질 단계를 정한다. 느리면 내리고, 30fps로 묶인 기기(iOS 저전력 모드)는 화질 탓이 아니므로 되돌린다.
export interface Tier { dpr: number; shadow: number; fx: number } // 픽셀 비율 상한, 그림자 해상도(0=가짜 그림자만), 파티클 양
export const TIERS: Tier[] = [
  { dpr: 2, shadow: 1024, fx: 1 },
  { dpr: 1.5, shadow: 512, fx: 0.8 },
  { dpr: 1.25, shadow: 0, fx: 0.6 },
  { dpr: 0.9, shadow: 0, fx: 0.4 },
];
const WINDOW = 45, SLOW = 21.5; // 약 46fps보다 느리면 한 단계 내린다

export class Quality {
  tier: number; locked = false;
  private start: number; private n = 0; private sum = 0; private bad = 0; private skip = 20;
  constructor(tier: number) { this.tier = this.start = tier; }

  /** 프레임 간격(ms)을 넣는다. 단계가 바뀌면 true */
  feed(ms: number): boolean {
    if (this.locked || ms > 250 || ms <= 0) return false; // 탭 전환 등으로 튄 값은 버린다
    if (this.skip > 0) { this.skip--; return false; }
    this.sum += ms;
    if (++this.n < WINDOW) return false;
    const avg = this.sum / this.n; this.n = this.sum = 0;
    if (avg < SLOW) { this.bad = 0; return false; }
    if (++this.bad < 2 && avg < 45) return false;
    this.bad = 0; this.skip = 15;
    if (this.tier < TIERS.length - 1) { this.tier += avg > 45 && this.tier < TIERS.length - 2 ? 2 : 1; return true; }
    this.locked = true;
    if (Math.abs(avg - 33.3) < 1.5 && this.start < 1.5) { this.tier = Math.max(1, this.start); return true; }
    return false;
  }
}
/** 처음 단계: 메모리·코어가 적은 기기는 낮게 시작한다 */
export function firstTier(nav: { deviceMemory?: number; hardwareConcurrency?: number }): number {
  const mem = nav.deviceMemory ?? 8, cpu = nav.hardwareConcurrency ?? 8;
  return mem <= 2 || cpu <= 2 ? 2 : mem <= 4 && cpu <= 4 ? 1 : 0;
}
