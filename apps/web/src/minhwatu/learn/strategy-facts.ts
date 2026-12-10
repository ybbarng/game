/*
 * 민화투 기본 전략 「무엇을 먹을까」 단원 글 속 숫자(근거 항목). 규칙·카드·차이는 약 막기 단원의 근거 항목(yak-facts.ts)을 그대로 쓰고,
 * 이 단원에만 나오는 숫자(약을 이루면 받는 점수, 받는 사람 수, 먹은 뒤 장수, 카드 점수 합)를 더한다.
 * 값은 엔진·장면·bench 기록에서 센다. 시험(strategy-lessons.test.ts)이 근거 항목마다 따로 다시 센다.
 */
import { sumPoints, type YakId } from "@game/minhwatu-engine";

import { yakWorth } from "./strategy-quiz";
import type { YakFact } from "./yak-facts";
import { yakHave } from "./yak-quiz";

/**
 * 이 단원에만 나오는 숫자
 * - yakWorth: 약을 이루면 받는 점수 모두(약 점수 × 받는 사람 수)
 * - haveAfter: 그 사람이 그 약 카드를 `add`장 더 먹으면 모두 몇 장인지
 * - points: 그 카드들의 카드 점수 합
 */
export type StrategyOnlyFact =
  | { kind: "yakWorth"; yak: YakId; shown: string }
  | {
      kind: "haveAfter";
      pile: readonly string[];
      yak: YakId;
      add: number;
      shown: string;
    }
  | { kind: "points"; cards: readonly string[]; shown: string };

export type StrategyFact = YakFact | StrategyOnlyFact;

export const toldStrategy = (fact: StrategyFact) => `**${fact.shown}**`;

export const strategyFact = {
  yakWorth: (yak: YakId): StrategyOnlyFact => ({
    kind: "yakWorth",
    yak,
    shown: `${yakWorth(yak)}점`,
  }),
  haveAfter: (
    pile: readonly string[],
    yak: YakId,
    add: number,
  ): StrategyOnlyFact => ({
    kind: "haveAfter",
    pile,
    yak,
    add,
    shown: `${yakHave(pile, yak) + add}장`,
  }),
  points: (cards: readonly string[]): StrategyOnlyFact => ({
    kind: "points",
    cards,
    shown: `${sumPoints(cards)}점`,
  }),
};
