/*
 * 고스톱 「흔들기·폭탄 할까」 단원(docs/60-curriculum-gostop.md 4절 ⑦, G12)의 「폭탄 뒤 더미만 뒤집을까」 문제의 장면과 판정.
 *
 * - 장면(`FlipScene`)은 맞고에서 내가 폭탄을 한 뒤, 더미만 뒤집는 차례가 남은 채 내 차례를 시작할 때 내 자리에서 보이는 것이다:
 *   내 손패, 바닥, 두 사람의 먹은 패, 상대 손패 장수, 남은 더미만 뒤집는 차례 수, 폭탄을 한 달(흔든 기록). 손으로 짓지 않고
 *   컴퓨터 중수 둘이 둔 판에서 장면 고르기 도구(flip-select-suite.ts)가 골라 기록(flip-bench.json)에 남긴다.
 * - 손패가 두 장인 장면만 쓴다. 그러면 보기는 이 차례에 할 수 있는 모든 수(더미만 뒤집기, 손패 두 장)라 오답을 따로 고르지
 *   않는다. 모든 오답은 이름 붙은 틀린 생각(`WRONG_IDEAS`) 하나에서 나온다. 틀린 생각은 수의 겉모습(뒤집기인지, 바닥과 짝이
 *   맞는 카드인지)으로만 정하고 정답은 보지 않는다.
 * - 개념은 하나다(`match`: 손패에 바닥과 짝이 맞는 카드가 있으면 그 카드로 먹고, 없으면 더미만 뒤집어 카드를 바닥에 내주지
 *   않는다). 개념을 둘(먹기·내주지 않기)로 나누면 개념마다 정답이 늘 같은 쪽(카드, 뒤집기)이라 「더미만 뒤집기를 고른다」
 *   지름길이 한 개념 묶음을 다 맞힌다. 하나로 두면 한 묶음에 두 쪽이 섞인다.
 * - 판정 `flipWith`: 개념을 알면 짝이 맞는 카드를, 없으면 뒤집기. 모르면 「짝 맞는 카드는 아껴 두고 짝 없는 카드부터 낸다」
 *   (짝 없는 카드가 없으면 뒤집기). 손패 두 장 장면에서는 개념을 모르는 판정이 늘 틀린다.
 *   개념을 모르는 판정을 틀린 생각 `dumpJunk` 하나로 정한 까닭: 개념을 모르는 사람은 짝을 보지 않으니 두 갈래(짝이 있다·없다)
 *   모두에서 같은 일을 해야 하는데, 두 갈래 모두에서 틀리는 틀린 생각은 `dumpJunk`뿐이다. 다른 틀린 생각 `flipFirst`(늘 뒤집기)로
 *   두면 짝이 없는 갈래를 모두 맞혀 문제 8개 가운데 5개를 맞힌다. 그 풀이는 지름길 「「더미만 뒤집기」 고르기」와 같은 셈이라
 *   지름길 기준(3분의 2 미만, 5/8 < 5.33)으로 따로 막는다(flip-lessons.test.ts).
 * - 정답은 컴퓨터 비교(1절 정의)이고 고수 컴퓨터도 같은 수를 골라야 한다. 판정은 문제를 고를 때 개념이 가르는지 보는 데 쓴다.
 */
import {
  createGostopScenario,
  type GostopState,
  MATGO_RULES,
  scoreCaptured,
} from "@game/gostop-engine";
import { HWATU_DECK, type Month, monthOf } from "@game/hwatu";

import { TAGS, type Tag } from "@/hwatu/learn/card-quiz";

import { DEFAULT_GUKJIN } from "../settings";

export const ME = 0;
export const OPP = 1;

export const FLIP_RULES = { ...MATGO_RULES, gukjin: DEFAULT_GUKJIN };

/* ───────────────────────── 장면 ───────────────────────── */

/** 폭탄 뒤 더미만 뒤집는 차례가 남은 채 내 차례를 시작할 때 내 자리에서 보이는 것 */
export interface FlipScene {
  /** 내 손패 */
  hand: string[];
  floor: string[];
  /** 나·상대의 먹은 패 */
  captured: [string[], string[]];
  /** 상대 손패 장수 */
  oppHand: number;
  /** 남은 더미만 뒤집는 차례 수 */
  flips: number;
  /** 내가 폭탄을 한 달(흔든 기록. 그 달 넉 장은 내 먹은 패에 있다) */
  bombMonth: Month;
}

/** 더미 장수: 남은 차례마다 더미 한 장을 뒤집는다(내 손패 + 뒤집기만 하는 차례 + 상대 손패) */
export const deckOf = (scene: FlipScene) =>
  scene.hand.length + scene.flips + scene.oppHand;

const ALL_IDS = HWATU_DECK.map((c) => c.id);

export const visibleOf = (scene: FlipScene) => [
  ...scene.hand,
  ...scene.floor,
  ...scene.captured[ME],
  ...scene.captured[OPP],
];

/** 내 자리에서 못 본 카드(상대 손패와 더미에 있다) */
export function unseenOf(scene: FlipScene): string[] {
  const seen = new Set(visibleOf(scene));
  return ALL_IDS.filter((id) => !seen.has(id));
}

/** 그 사람의 먹은 패 점수(기본 설정 「국진은 유리하게」) */
export const scoreOf = (cards: readonly string[]) =>
  scoreCaptured(cards, DEFAULT_GUKJIN).total;

/**
 * 장면을 엔진 상태로: 못 본 카드 `unseen`(차례대로 상대 손패, 나머지 더미)을 채우고, 내가 낼 차례로 둔다.
 * 폭탄 한 번은 흔들기 기록 하나(`shakes`)와 남은 더미만 뒤집는 차례(`flipOwed`)로 남는다
 */
export function flipState(
  scene: FlipScene,
  unseen: readonly string[],
): GostopState {
  const opp = unseen.slice(0, scene.oppHand);
  const deck = unseen.slice(scene.oppHand);
  if (deck.length !== deckOf(scene))
    throw new Error("못 본 카드 장수가 상대 손패·더미와 맞지 않는다");
  const base = createGostopScenario({
    rules: FLIP_RULES,
    hands: [[...scene.hand], opp],
    floor: scene.floor,
    deck,
    captured: [[...scene.captured[ME]], [...scene.captured[OPP]]],
  });
  return { ...base, shakes: [1, 0], flipOwed: [scene.flips, 0] };
}

/* ───────────────────────── 수 ───────────────────────── */

/** 수 하나: 손패에서 낼 카드, 또는 더미만 뒤집기(`card`가 `FLIP_CARD`) */
export interface FlipMove {
  card: string;
}

/** 문제 장면의 손패 장수(이때 보기가 그 차례의 모든 수: 더미만 뒤집기, 손패 두 장) */
export const FLIP_HAND = 2;

/** 더미만 뒤집기를 나타내는 값(카드 id가 아니다) */
export const FLIP_CARD = "flip";
export const FLIP: FlipMove = { card: FLIP_CARD };
export const isFlip = (m: FlipMove) => m.card === FLIP_CARD;
export const sameFlipMove = (a: FlipMove, b: FlipMove) => a.card === b.card;

/** 그 장면의 모든 수: 더미만 뒤집기, 손패 차례대로 카드 */
export const flipMovesOf = (scene: FlipScene): FlipMove[] => [
  FLIP,
  ...scene.hand.map((card) => ({ card })),
];

/** 바닥에서 그 카드와 짝이 맞는 카드 */
export const floorMatches = (scene: FlipScene, card: string) =>
  scene.floor.filter((id) => monthOf(id) === monthOf(card));

/** 바닥과 짝이 맞는 손패 */
export const eatersOf = (scene: FlipScene) =>
  scene.hand.filter((id) => floorMatches(scene, id).length > 0);

/* ───────────────────────── 개념과 판정 ───────────────────────── */

export type FlipConcept = "match";
export const FLIP_CONCEPTS: readonly FlipConcept[] = ["match"];

export type Knows = ReadonlySet<FlipConcept>;
export const FULL: Knows = new Set(FLIP_CONCEPTS);
export const knowingWithout = (...missing: FlipConcept[]): Knows =>
  new Set(FLIP_CONCEPTS.filter((c) => !missing.includes(c)));
export const NONE: Knows = knowingWithout(...FLIP_CONCEPTS);

/**
 * 판정: 개념을 알면 짝이 맞는 카드(여럿이면 손패 차례로 첫 카드)로 먹고, 없으면 더미만 뒤집는다.
 * 모르면 짝 맞는 카드는 아껴 두고 짝 없는 카드(손패 차례로 첫 카드)부터 낸다. 짝 없는 카드가 없으면 뒤집는다
 */
export function flipWith(scene: FlipScene, k: Knows): FlipMove {
  const eaters = eatersOf(scene);
  if (k.has("match")) {
    const card = eaters[0];
    return card === undefined ? FLIP : { card };
  }
  const junk = scene.hand.find((id) => !eaters.includes(id));
  return junk === undefined ? FLIP : { card: junk };
}

/** 그 개념 하나만 모르면 판정이 모든 개념을 아는 판정과 다른 수를 고르는 개념 모두 */
export const flipSplitting = (scene: FlipScene): FlipConcept[] =>
  FLIP_CONCEPTS.filter(
    (c) =>
      !sameFlipMove(flipWith(scene, knowingWithout(c)), flipWith(scene, FULL)),
  );

/* ───────────────────────── 틀린 생각 ───────────────────────── */

/**
 * 오답이 나오는 틀린 생각. 수의 겉모습으로만 정한다(정답을 보지 않는다).
 * - flipFirst: 더미만 뒤집는 차례는 생기는 대로 먼저 쓴다 → 더미만 뒤집기
 * - dumpJunk: 짝 맞는 카드는 나중에 먹으려 아껴 두고, 짝 없는 카드부터 낸다 → 바닥과 짝이 없는 카드
 */
export type WrongIdea = "flipFirst" | "dumpJunk";
export const WRONG_IDEAS: Record<WrongIdea, string> = {
  flipFirst: "더미만 뒤집는 차례는 생기는 대로 먼저 쓴다",
  dumpJunk: "짝 맞는 카드는 아껴 두고 짝 없는 카드부터 낸다",
};

/** 그 수를 고르게 하는 틀린 생각(짝이 맞는 카드는 어느 틀린 생각도 고르지 않아 null) */
export function wrongIdeaOf(scene: FlipScene, m: FlipMove): WrongIdea | null {
  if (isFlip(m)) return "flipFirst";
  return floorMatches(scene, m.card).length === 0 ? "dumpJunk" : null;
}

/* ───────────────────────── 보기 글 ───────────────────────── */

/** 손패 카드에 다는 글자(손패 차례: 가·나) */
export const tagOf = (scene: FlipScene, card: string): Tag =>
  TAGS[scene.hand.indexOf(card)] as Tag;

/** 보기 글: 「더미만 뒤집기」, 「가 카드 내기」 */
export const FLIP_LABEL = "더미만 뒤집기";
export const moveLabel = (scene: FlipScene, m: FlipMove) =>
  isFlip(m) ? FLIP_LABEL : `${tagOf(scene, m.card)} 카드 내기`;
