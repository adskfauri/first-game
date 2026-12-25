// 봇으로 스테이지별 예상 점수를 뽑아 별 기준을 조정할 때 쓴다: node scripts/balance.ts
import { STAGES } from '../src/shared/data.ts';
import { applyInput, newGame, tick, targets } from '../src/shared/game.ts';
import { bot, newMem } from '../test/bot.ts';

for (let s = 0; s < STAGES.length; s++) for (const n of [1, 2]) {
  const scores: number[] = [], served: number[] = [];
  let missed = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const g = newGame(s, n, seed * 977);
    const mem = Array.from({ length: n }, newMem);
    let seq = 1;
    while (!g.over) {
      for (let i = 0; i < n; i++) { const o = bot(g, i, mem[i]!, mem); applyInput(g.players[i]!, seq++, o.x, o.y, o.act, o.dash); }
      tick(g, 1 / 40); g.events = [];
    }
    scores.push(g.score); served.push(g.served); missed += g.missed;
  }
  const avg = (a: number[]) => Math.round((a.reduce((x, y) => x + y, 0) / a.length) * 10) / 10;
  console.log(STAGES[s]!.name, `${n}인`, '평균', avg(scores), '최소', Math.min(...scores), '최대', Math.max(...scores), '서빙', avg(served), '놓침', missed, '기준', targets(s, n === 1).join('/'));
}
