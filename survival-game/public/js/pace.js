// 프레임 간격 고르기: 화면 주기를 알아내 시간 간격을 다듬고, 주기를 놓치기 시작하면 화질을 한 칸씩 낮춘다. DOM을 쓰지 않아 Node에서 검증한다
const N = 40, HZ60 = 1 / 60;
/** 낮추는 순서: [해상도 배율, 번짐·차폐, 다중표본]. 해상도 15%는 눈에 거의 띄지 않아 먼저 줄인다 */
export const STEPS = [[1, 1, 4], [0.85, 1, 2], [0.85, 0, 2], [0.72, 0, 2], [0.6, 0, 0], [0.5, 0, 0]];

export class Pace {
  constructor(lv = 0) { this.lv = lv; this.T = HZ60; this.half = false; this.i = 0; this.raw = new Float32Array(N); this.busy = 0; this.bad = 0; this.good = 0; this.wait = 1; this.drift = 0; this.odd = false; this.lock = false; this.probe = 0; this.flat = 0; this.med = 0; this.late = 0; this.from = lv; }
  /** 주사율이 높은 화면에서 주기를 못 지키면 두 번에 한 번만 그려 간격을 고르게 한다 */
  skip() { if (!this.half) return false; this.odd = !this.odd; return this.odd; }
  /** raw 지난 그림과의 간격(초), work 이 창이 계산에 쓴 시간(초). 화질 단계가 바뀌면 true */
  add(raw, work) {
    if (raw > 0.4 || raw <= 0) { this.i = 0; this.busy = 0; return false; } this.raw[this.i++] = raw; if (work > this.T * 0.75) this.busy++; if (this.i < N) return false;
    const s = [...this.raw].sort((a, b) => a - b), med = s[N >> 1], was = this.T, prev = this.med; this.i = 0; this.med = med; if (med < HZ60 * 1.06 && !this.capped) this.T = Math.max(1 / 250, med); else if (!this.capped) this.T = Math.min(this.T, HZ60);
    let late = 0; for (const r of s) if (r > this.T * 1.4) late++; late /= N; this.late = late; const busy = this.busy / N; this.busy = 0; if (this.wait > 0) { this.wait--; return false; }
    if (late > 0.07 && busy < late * 0.5) {
      this.good = 0; this.bad += late > 0.25 ? 2 : 1; if (this.bad < 2) return false; this.bad = 0;
      if (this.T < 1 / 85 && !this.half) { this.half = true; this.T = was * 2; this.wait = 1; return false; }
      // 두 칸을 낮춰도 간격이 그대로 일정하면 기기가 30fps로 묶인 것이다(절전 모드). 화질을 되돌리고 그 주기에 맞춘다
      if (Math.abs(med - prev) < med * 0.04 && s[N - 4] - s[3] < med * 0.12) this.flat++; else this.flat = 0; if (this.flat >= 3 && med < 0.04) { this.capped = true; this.T = med; this.lv = this.from; this.wait = 1; return true; }
      if (this.probe) { this.lock = true; this.probe = 0; } if (this.lv >= STEPS.length - 1) return false; this.lv++; this.wait = 1; return true;
    }
    this.bad = 0; if (late > 0.02) { this.good = 0; return false; } this.good++; if (this.probe && ++this.probe > 12) this.probe = 0;
    // 20초쯤 한 번도 놓치지 않으면 한 칸 올려 본다. 다시 끊기면 되돌리고 그만둔다
    if (this.good >= 32 && this.lv > 0 && !this.lock) { this.good = 0; this.lv--; this.probe = 1; this.wait = 1; return true; } return false;
  }
  /** 화면 주기에 붙인 시간 간격. 타이머 오차로 흔들리는 1~3ms가 움직임에 드러나지 않게 하고, 쌓인 차이는 조금씩 갚는다 */
  dt(raw) { const T = this.T, n = Math.max(1, Math.round(raw / T)); if (n > 3 || Math.abs(raw - n * T) > T * 0.35) { this.drift = 0; return raw; } this.drift += raw - n * T; const c = Math.max(-T * 0.08, Math.min(T * 0.08, this.drift)); this.drift -= c; return n * T + c; }
}
