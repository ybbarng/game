/*
 * 민화투 「인원에 따라」(docs/60-curriculum-minhwatu.md 4절, M12)의 판단 판정: 인원이 바뀌면 내 약 하나의 값이 바뀌어 고를 카드가
 * 바뀌는가.
 *
 * - 장면은 앞 전략 단원과 같은 꼴(`YakScene`)이고, 인원은 먹은 패 줄 수다(둘이서·넷이서 장면).
 * - 판정은 앞 전략 단원의 어림 셈(`strategy-quiz.ts` `valueWith`: 먹는 수면 카드 점수 + 내 약 진행 + 남의 약 막기, 바닥에 두는
 *   수면 남에게 내줄 값)을 그대로 쓴다. 그 셈의 내 약 몫(끝내기·채우기·내 약 카드 지키기)은 약 점수 × 받는 사람 수(인원 − 1)에
 *   비례하고, 남의 약 몫(막기·내주기)은 내가 낼 약 점수 하나라 인원과 상관없다.
 * - 개념 하나(`players`): 내 약 하나의 값은 약 점수 × (인원 − 1)이다. 모르면 인원과 상관없이 셋이서처럼 두 사람에게서 받는다고
 *   본다(내 약 몫을 (인원 − 1)이 아니라 2로 센다). 셋이서 장면에서는 두 판정이 같아 둘이서·넷이서 장면만 갈린다.
 * - 이 파일은 `strategy-quiz.ts`를 고치지 않고 그 셈을 불러 내 약 몫만 다시 센다. 그 파일을 고치면 앞 단원 bench 기록 넷의 소스
 *   지문이 바뀐다.
 */
import type { PlayerCount } from "@game/minhwatu-engine";

import {
  FULL,
  type Knows,
  PICK_MARGIN,
  STRATEGY_CONCEPTS,
  type StrategyConcept,
  valueWith,
} from "./strategy-quiz";
import { type Move, PLAYERS, playersOf, type YakScene } from "./yak-quiz";

/** 내 약 몫을 이루는 앞 전략 단원 개념(이 셋을 모두 모르면 판정의 내 약 몫이 0이다) */
const OWN_CONCEPTS: readonly StrategyConcept[] = ["finish", "progress", "keep"];

/** 이 단원 판정의 앎: 앞 전략 단원 개념 여섯과 인원 */
export interface PlayersKnows {
  strategy: Knows;
  /** 내 약 하나의 값이 약 점수 × (인원 − 1)임을 안다(모르면 셋이서처럼 × 2) */
  players: boolean;
}

export type PlayersConcept = StrategyConcept | "players";
/** 개념 묶음: 이 단원 개념(인원)과 앞 전략 단원 개념 여섯 */
export const PLAYERS_JUDGE_CONCEPTS: readonly PlayersConcept[] = [
  "players",
  ...STRATEGY_CONCEPTS,
];
/** 이 단원이 문제로 내는 개념 */
export const PLAYERS_TAUGHT = "players" as const;
/** 「인원에 따라」 단원 id(단원 글·고르기 도구·배우기 목록이 함께 쓴다) */
export const PLAYERS_LESSON_ID = "players";

export const JUDGE_FULL: PlayersKnows = { strategy: FULL, players: true };
/** 그 개념 하나만 모르는 앎 */
export function judgeWithout(c: PlayersConcept): PlayersKnows {
  if (c === "players") return { strategy: FULL, players: false };
  return {
    strategy: new Set([...FULL].filter((x) => x !== c)),
    players: true,
  };
}

const without = (k: Knows, missing: readonly StrategyConcept[]): Knows =>
  new Set([...k].filter((c) => !missing.includes(c)));

/**
 * 앞 전략 단원 판정의 내 약 몫: 그 앎의 값 − 내 약 몫을 이루는 개념(끝내기·채우기·지키기)을 뺀 앎의 값. 그 셈에서 내 약 몫은
 * 약 점수 × (인원 − 1)에 비례하고, 남의 약 몫과 카드 점수는 이 셋을 빼도 그대로다
 */
export const ownPart = (scene: YakScene, m: Move, k: Knows) =>
  valueWith(scene, m, k) - valueWith(scene, m, without(k, OWN_CONCEPTS));

/** 인원을 `assumed`명으로 알 때의 값: 내 약 몫만 (assumed − 1) ÷ (인원 − 1)배로 다시 센다 */
export function valueAssuming(
  scene: YakScene,
  m: Move,
  k: Knows,
  assumed: PlayerCount,
): number {
  const n = playersOf(scene);
  const own = ownPart(scene, m, k);
  return valueWith(scene, m, k) - own + (own * (assumed - 1)) / (n - 1);
}

/** 그 앎으로 본 수의 값. 인원을 모르면 셋이서로 본다 */
export const judgeValue = (scene: YakScene, m: Move, k: PlayersKnows) =>
  k.players
    ? valueWith(scene, m, k.strategy)
    : valueAssuming(scene, m, k.strategy, PLAYERS);

/** 판정: 보기 가운데 그 앎으로 가장 값이 큰 수(같으면 앞 보기) */
export function judgePick(
  scene: YakScene,
  options: readonly Move[],
  k: PlayersKnows,
): number {
  let best = 0;
  let bestValue = -Infinity;
  for (const [i, m] of options.entries()) {
    const v = judgeValue(scene, m, k);
    if (v > bestValue + 1e-9) {
      best = i;
      bestValue = v;
    }
  }
  return best;
}

/** 판정의 가름 폭: 고른 수와 다음 수의 값 차이 */
export function judgeMargin(
  scene: YakScene,
  options: readonly Move[],
  k: PlayersKnows,
): number {
  const values = options
    .map((m) => judgeValue(scene, m, k))
    .sort((a, b) => b - a);
  return (values[0] ?? 0) - (values[1] ?? -Infinity);
}

/** 그 앎으로 정답(보기 0번)을 다른 보기보다 가름 폭 넘게 높게 보는가 */
export function judgePicksAnswer(
  scene: YakScene,
  options: readonly Move[],
  k: PlayersKnows,
): boolean {
  const [first, ...rest] = options.map((m) => judgeValue(scene, m, k));
  return (first ?? -Infinity) - Math.max(...rest) >= PICK_MARGIN;
}

/** 그 보기를 실제로 가르는 개념: 그 개념 하나만 모르면 판정이 정답을 가름 폭 넘게 고르지 못하는 개념 모두 */
export const judgeSplitting = (
  scene: YakScene,
  options: readonly Move[],
): PlayersConcept[] =>
  PLAYERS_JUDGE_CONCEPTS.filter(
    (c) => !judgePicksAnswer(scene, options, judgeWithout(c)),
  );

export { PICK_MARGIN };
