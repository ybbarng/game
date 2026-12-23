/** 마이티 돈 시험이 같이 쓰는 도우미: 컴퓨터끼리 끝까지 둔 판 */
import { heuristicBot } from "@game/mighty-ai";
import {
  type PlayerView,
  presetRules,
  type RulePresetId,
} from "@game/mighty-engine";

import { MightyLocalMatch } from "./mighty-local-match";

export interface PlayedRound {
  /** 판이 끝난 화면 */
  view: PlayerView;
  /** 그 판을 시작할 때의 돈 */
  start: number[];
}

/** 컴퓨터끼리 `done`이 참일 때까지(없으면 게임이 끝날 때까지) 두고, 끝난 판을 차례대로 돌려준다 */
export function playRounds(
  players: number,
  seed: number,
  done: (rounds: PlayedRound[]) => boolean = () => false,
): { match: MightyLocalMatch; rounds: PlayedRound[] } {
  const match = new MightyLocalMatch({
    rules: presetRules(`standard${players}` as RulePresetId),
    seed,
    bot: heuristicBot,
  });
  let start = [...match.current().money];
  const rounds: PlayedRound[] = [];
  const off = match.subscribe(({ view, events }) => {
    if (events.some((e) => e.type === "roundStarted")) start = [...view.money];
    if (events.some((e) => e.type === "roundScored"))
      rounds.push({ view, start });
  });
  for (let i = 0; match.current().phase !== "gameOver" && !done(rounds); i++) {
    const view = match.current();
    if (!view.decision) throw new Error(`멈췄다: ${view.phase}`);
    match.submit(heuristicBot.decide(view, { seed: i }));
  }
  off();
  return { match, rounds };
}

/** 표준 5마 첫 판을 끝까지 둔 대국 */
export function firstRound(): PlayedRound & { match: MightyLocalMatch } {
  const { match, rounds } = playRounds(5, 41, (r) => r.length === 1);
  return { match, ...(rounds[0] as PlayedRound) };
}
