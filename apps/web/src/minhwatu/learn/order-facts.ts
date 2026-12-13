/*
 * 민화투 「광 먼저냐 약 먼저냐」 단원 글 속 숫자(근거 항목). 규칙·카드·차이·약 점수는 앞 전략 단원의 근거 항목
 * (yak-facts.ts·strategy-facts.ts)을 그대로 쓰고, 이 단원에만 나오는 숫자(못 본 그 달 카드 장수, 남이 그 달 카드를 하나라도
 * 쥐었을 확률)를 더한다. 값은 장면과 판정이 쓰는 공용 셈(`hwatu/learn/count-core.ts`)으로 센다. 시험(order-lessons.test.ts)이
 * 못 본 카드를 늘어놓고 따로 다시 센다.
 */
import { type Month, monthOf } from "@game/hwatu";

import { PER_MONTH, percent } from "@/hwatu/learn/count-core";

import { FULL, handIn, pilesIn, stealChance } from "./order-quiz";
import type { StrategyFact } from "./strategy-facts";
import { type Move, unseenOf, type YakScene } from "./yak-quiz";

/**
 * 이 단원에만 나오는 숫자
 * - perMonth: 한 달 카드 장수
 * - inHand·inPiles: 내 손패·먹은 패(나·지우·하준 모두)에 있는 그 달 카드 장수
 * - left: 내 자리에서 못 본 그 달 카드 장수
 * - steal: 남(지우·하준)이 그 수로 먹을 바닥 카드의 달 카드를 하나라도 쥐었을 확률(백분율, 소수점 아래 반올림)
 */
export type OrderOnlyFact =
  | { kind: "perMonth"; shown: string }
  | {
      kind: "inHand" | "inPiles" | "left";
      scene: YakScene;
      month: Month;
      shown: string;
    }
  | { kind: "steal"; scene: YakScene; move: Move; shown: string };

export type OrderFact = StrategyFact | OrderOnlyFact;

export const toldOrder = (fact: OrderFact) => `**${fact.shown}**`;

export const orderFact = {
  perMonth: (): OrderOnlyFact => ({
    kind: "perMonth",
    shown: `${PER_MONTH}장`,
  }),
  inHand: (scene: YakScene, month: Month): OrderOnlyFact => ({
    kind: "inHand",
    scene,
    month,
    shown: `${handIn(scene, month)}장`,
  }),
  inPiles: (scene: YakScene, month: Month): OrderOnlyFact => ({
    kind: "inPiles",
    scene,
    month,
    shown: `${pilesIn(scene, month)}장`,
  }),
  left: (scene: YakScene, month: Month): OrderOnlyFact => ({
    kind: "left",
    scene,
    month,
    shown: `${unseenOf(scene).filter((id) => monthOf(id) === month).length}장`,
  }),
  steal: (scene: YakScene, move: Move): OrderOnlyFact => ({
    kind: "steal",
    scene,
    move,
    shown: percent(stealChance(scene, move, FULL)),
  }),
};
