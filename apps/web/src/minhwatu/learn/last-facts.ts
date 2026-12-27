/*
 * 민화투 「마지막 두 장」 단원 글 속 숫자(근거 항목). 규칙·카드·카드 점수 합은 앞 전략 단원의 근거 항목(yak-facts.ts·strategy-facts.ts)을
 * 그대로 쓰고, 이 단원에만 나오는 숫자를 더한다. 값은 장면·판정·bench 기록에서 센다. 시험(last-lessons.test.ts)이 엔진으로 모든
 * 경우를 둬 따로 다시 센다.
 */
import type { PlayerCount } from "@game/minhwatu-engine";

import { PER_MONTH, percent } from "@/hwatu/learn/count-core";

import { matesOf, returnChance } from "./last-quiz";
import type { StrategyFact } from "./strategy-facts";
import type { YakScene } from "./yak-quiz";

/**
 * 이 단원에만 나오는 숫자
 * - perMonth: 한 달 카드 장수
 * - back: 지금 놓은 카드를 내가 도로 먹을 확률(인원, 못 본 짝 장수)
 * - mates: 그 카드의 못 본 짝 장수
 * - missRate: 쉬운 규칙이 틀린 비율(기록) · mineSpots: 내 약과 남의 약이 갈린 자리 수(기록)
 * - worlds: 못 본 카드가 놓일 수 있는 경우 수 · sureGap: 정답이 적어도 이만큼 높다(소수 첫째 자리에서 내림)
 */
export type LastOnlyFact =
  | { kind: "perMonth"; shown: string }
  | { kind: "back"; players: PlayerCount; mates: number; shown: string }
  | { kind: "mates"; scene: YakScene; card: string; shown: string }
  | { kind: "missRate" | "mineSpots"; players: 2 | 3; shown: string }
  | { kind: "cases" | "sureGap"; problem: number; shown: string };

export type LastFact = StrategyFact | LastOnlyFact;
export const toldLast = (fact: LastFact) => `**${fact.shown}**`;

export const lastFact = {
  perMonth: (): LastOnlyFact => ({
    kind: "perMonth",
    shown: `${PER_MONTH}장`,
  }),
  back: (players: PlayerCount, mates: number): LastOnlyFact => ({
    kind: "back",
    players,
    mates,
    shown: percent(returnChance(players, mates)),
  }),
  mates: (scene: YakScene, card: string): LastOnlyFact => ({
    kind: "mates",
    scene,
    card,
    shown: `${matesOf(scene, card).length}장`,
  }),
  missRate: (
    players: 2 | 3,
    t: { clear: number; right: { easy: number } },
  ): LastOnlyFact => ({
    kind: "missRate",
    players,
    shown: percent(1 - t.right.easy / t.clear),
  }),
  mineSpots: (players: 2 | 3, spots: number): LastOnlyFact => ({
    kind: "mineSpots",
    players,
    shown: `${spots}곳`,
  }),
  cases: (problem: number, worlds: number): LastOnlyFact => ({
    kind: "cases",
    problem,
    shown: `${worlds}가지`,
  }),
  sureGap: (problem: number, gap: number): LastOnlyFact => ({
    kind: "sureGap",
    problem,
    shown: `${(Math.floor(gap * 10 + 1e-9) / 10).toFixed(1)}점`,
  }),
};
