/*
 * 시험 도우미(시험과 bench에서만 불러 쓴다): 마이티 고급 4 「프렌드의 운영」 설명의 근거. 둘째 턴을 시작할 때 프렌드의 정체를 모두에게
 * 알린 갈래와 알리지 않은 갈래를 각각 고수 다섯이 끝까지 두게 하고, 여당 득점을 판마다 견준다.
 *
 * - 바꾸는 것은 정체 하나다. 프렌드 카드는 두 갈래 모두 아직 프렌드 손에 있고, 손과 나온 카드와 난수도 같다. 그래서 이 차이는
 *   「정체를 숨기는 것만의 값」이다. 카드를 써서 드러난 판이 얼마나 손해인지는 아니다.
 * - 패와 공약과 프렌드를 정하는 법은 초급 6(`power-pairs-suite.ts`)의 것을 쓴다. 프렌드 카드가 첫 턴에 나온 판은 뺀다.
 * - 알린 상태는 엔진이 프렌드를 드러낼 때(`match.ts` `revealFriend`)와 같게 만든다(`reveal-pairs.test.ts`가 견준다).
 * - 묶음 둘은 겹치지 않는 씨앗을 쓰고, 다른 단원의 씨앗과도 겹치지 않는다.
 */
import { createRng, type MatchState } from "@game/mighty-engine";

import { botStep, openRound } from "./power-pairs-suite";

export const REVEAL_PAIRS = {
  /** 프렌드 카드마다 묶음마다 두는 판 수(갈래마다 이만큼) */
  rounds: 300,
  firstSeed: { a: 1_900_000_001, b: 2_000_000_001 },
} as const;

export type RevealGroup = keyof typeof REVEAL_PAIRS.firstSeed;

/** 프렌드로 부른 카드 */
export const REVEAL_IDS = ["mighty", "joker"] as const;
export type RevealId = (typeof REVEAL_IDS)[number];

/** [씨앗, 알렸을 때 여당 득점, 알리지 않았을 때 여당 득점] */
export type RevealPair = [seed: number, shown: number, hidden: number];

/** 프렌드의 정체만 알린다. 엔진처럼 프렌드 앞에 쌓인 점수 카드는 여당 몫으로 치운다 */
export function revealed(state: MatchState): MatchState {
  const next = structuredClone(state);
  const { round } = next;
  if (round.friend === null || round.friendRevealed)
    throw new Error("숨은 프렌드가 없다");
  round.friendRevealed = true;
  round.pointPiles[round.friend] = [];
  return next;
}

/** 둘째 턴을 시작하는 상태. 프렌드에 맞지 않는 패이거나 첫 턴에 프렌드 카드가 나왔으면 null */
export function secondTurn(id: RevealId, seed: number): MatchState | null {
  const rng = createRng(seed ^ 0x5bd1e995);
  const open = openRound(id, seed, rng);
  if (!open) return null;
  let { state } = open;
  while (state.round.trickIndex === 0) state = botStep(state, rng).state;
  return state.round.friendRevealed ? null : state;
}

/** 판 끝까지 고수가 둔 여당 득점 */
function finish(from: MatchState, seed: number) {
  const rng = createRng(seed ^ 0x2545f491);
  let state = from;
  for (;;) {
    const { state: next, points } = botStep(state, rng);
    if (points !== null) return points;
    state = next;
  }
}

export function playReveal(id: RevealId, seed: number): RevealPair | null {
  const state = secondTurn(id, seed);
  return state && [seed, finish(revealed(state), seed), finish(state, seed)];
}

/** `rounds`판이 찰 때까지 씨앗을 차례로 본다 */
export function measureReveal(
  id: RevealId,
  group: RevealGroup,
  rounds: number = REVEAL_PAIRS.rounds,
): RevealPair[] {
  const pairs: RevealPair[] = [];
  for (
    let seed: number = REVEAL_PAIRS.firstSeed[group];
    pairs.length < rounds;
    seed++
  ) {
    const pair = playReveal(id, seed);
    if (pair) pairs.push(pair);
  }
  return pairs;
}
