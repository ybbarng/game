// 시험 도우미(bench와 단위 시험에서만 불러 쓴다): 중급 「별자리 완성이 승부」 설명 글의 bench 숫자를 잰다.
// 컴퓨터 중수 넷이 넷이서 하는 기본 판을 끝까지 두고, 판 끝에 별자리를 하나라도 완성한 자리와 못 한 자리가
// 각각 몇 번 1등했는지 센다(같은 1등은 나눠 센다). 결정적이다(판 i의 시드는 `seedStart + i`).
// 기록은 completion-bench.json, 기록이 기댄 소스 지문은 completion-hash-suite.ts.

import { galaxyIntermediateBot, playGalaxy } from "@game/galaxy-ai";
import { isComplete, STANDARD_RULES } from "@game/galaxy-engine";

/** bench 기록 */
export interface CompletionRecord {
  /** 기록을 만든 소스 지문(`completionSourceHash`) */
  source: string;
  /** 둔 판 수 */
  games: number;
  /** 첫 판 시드 */
  seedStart: number;
  /** 판 끝에 별자리를 하나라도 완성한 자리 수(판마다 자리를 모두 센 합) */
  completedSeats: number;
  /** 그 자리가 1등한 몫(같은 1등은 나눠 센다) */
  completedWins: number;
  /** 하나도 완성하지 못한 자리 수 */
  otherSeats: number;
  /** 그 자리가 1등한 몫 */
  otherWins: number;
}

/** 기본 판 수와 시드(docs/48 16-9 bench와 같은 시드 30,000부터) */
export const COMPLETION_GAMES = 1000;
export const COMPLETION_SEED = 30_000;

/** 컴퓨터 중수 넷이 둔 기본 판에서 완성한 자리·못 한 자리의 1등 몫을 센다 */
export function measureCompletion(
  games: number,
  seedStart: number,
): Omit<CompletionRecord, "source"> {
  const rules = { ...STANDARD_RULES, players: 4 as const };
  const bots = Array.from(
    { length: rules.players },
    () => galaxyIntermediateBot,
  );
  const tally = {
    games,
    seedStart,
    completedSeats: 0,
    completedWins: 0,
    otherSeats: 0,
    otherWins: 0,
  };
  for (let g = 0; g < games; g++) {
    const { state } = playGalaxy({ bots, rules, seed: seedStart + g });
    const standings = state.result?.standings ?? [];
    const winners = standings.filter((s) => s.rank === 1).map((s) => s.seat);
    for (let seat = 0; seat < rules.players; seat++) {
      const done = state.board.groups.some((_, i) =>
        isComplete(state, seat, i),
      );
      const win = winners.includes(seat) ? 1 / winners.length : 0;
      if (done) {
        tally.completedSeats += 1;
        tally.completedWins += win;
      } else {
        tally.otherSeats += 1;
        tally.otherWins += win;
      }
    }
  }
  return tally;
}
