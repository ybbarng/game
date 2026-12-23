/** 시험 도우미: 사람 자리도 컴퓨터가 두게 해 혼자 하기 기록 하나를 만든다(다시 보기 시험) */
import type { GameKit, KitBot } from "@/game/kit";
import { LocalMatch } from "@/game/local-match";

import type { GameArchive } from "./archive";

/** 게임마다 형이 달라 틀은 모양만 본다 */
// biome-ignore lint/suspicious/noExplicitAny: 게임마다 형이 다르다
export type AnyGameKit = GameKit<any, any, any, any, any, any>;

export function soloArchive(options: {
  game: string;
  kit: AnyGameKit;
  rules: unknown;
  seed: number;
  // biome-ignore lint/suspicious/noExplicitAny: 게임마다 형이 다르다
  bot: KitBot<any, any>;
  /** 내 행동을 많아야 몇 번 하나 */
  steps: number;
  /** 이 화면이 되면 거기까지만 남긴다 */
  until?: (view: { roundNumber: number }) => boolean;
}): GameArchive {
  const { game, kit, rules, seed, bot, steps, until } = options;
  const match = new LocalMatch({ kit, rules, seed, bot });
  for (let i = 0; i < steps; i++) {
    const view = match.current() as { decision: unknown; roundNumber: number };
    if (!view.decision || until?.(view)) break;
    match.submit(bot.decide(view, { seed: i }));
  }
  const saved = match.save();
  return {
    id: `solo:${seed}`,
    game,
    mode: "solo",
    startedAt: 0,
    updatedAt: 0,
    rules: saved.rules,
    seed: saved.seed,
    log: saved.log,
    seat: 0,
    seatNames: null,
    rounds: 0,
    over: false,
  };
}
