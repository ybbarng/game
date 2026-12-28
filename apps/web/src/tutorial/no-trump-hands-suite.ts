/*
 * 시험 도우미(시험과 bench에서만 불러 쓴다): 「노기루다·노프렌드·런」에서 무엇을 부를지 묻는 문제의 근거. 둘을 잰다.
 *
 * - 문제에 낸 패(`measureHand`): 내 손을 그 패로 정해 두고 나머지 마흔세 장을 판마다 다시 나눠 두 갈래를 끝까지 둔다. 비슷한 패의
 *   평균이 아니라 바로 그 패로 잰 것이라, 평균과 반대인 패를 문제로 내는 일이 없다.
 * - 본 재기(`NO_TRUMP_SITUATIONS`) 옆의 패(`NEARBY`): 높은 카드가 서너 장이거나 한 무늬가 다섯 장인 패. 단원이 말하는 조건의 바깥이
 *   어떤지 보려고 잰다.
 * - 패를 고를 때 쓴 씨앗과 여기서 쓰는 씨앗은 겹치지 않는다.
 */
import {
  type Card,
  createRng,
  fullDeck,
  shuffleInPlace,
} from "@game/mighty-engine";

import { dealtHand } from "./bid-cells-suite";
import { BID_HANDS, type BidHandId } from "./no-trump-hands";
import {
  NO_TRUMP_SITUATIONS,
  type NoTrumpGroup,
  type NoTrumpPair,
  type NoTrumpSituation,
  playSituation,
  shapeOf,
} from "./no-trump-pairs-suite";

export const NO_TRUMP_HANDS = {
  /** 패 하나, 자리 하나를 묶음마다 두는 판 수(갈래마다 이만큼) */
  rounds: 300,
  firstSeed: { a: 1_400_000_001, b: 1_500_000_001 },
} as const;

/** 이름은 「노기루다 13 - 가장 많은 무늬 13」 */
export const NEARBY = {
  /** 네 장을 넘는 무늬가 없고 A·K·조커가 서너 장 */
  flatSome: {
    kind: "goal",
    score: 13,
    suit: ({ hand, kiruda }) => {
      const { high, length } = shapeOf(hand);
      return (high === 3 || high === 4) && length <= 4 ? kiruda : null;
    },
  },
  /** 한 무늬가 다섯 장이고 A·K·조커가 세 장 이상(♠가 긴 패는 뺀다) */
  five: {
    kind: "goal",
    score: 13,
    suit: ({ hand }) => {
      const { suit, high, length, alone } = shapeOf(hand);
      return length === 5 && alone && high >= 3 && suit !== "S" ? suit : null;
    },
  },
} as const satisfies Record<string, NoTrumpSituation>;

export type NearbyId = keyof typeof NEARBY;

/** 문제의 패가 드는 자리 */
export const HAND_SITUATION: Record<BidHandId, NoTrumpSituation> = {
  flat: NO_TRUMP_SITUATIONS.flatHigh,
  flatFour: NEARBY.flatSome,
  long: NO_TRUMP_SITUATIONS.longBack,
  longOne: NO_TRUMP_SITUATIONS.longAlone,
  alone: NO_TRUMP_SITUATIONS.friendLong,
};

function collect(
  group: NoTrumpGroup,
  rounds: number,
  play: (seed: number) => NoTrumpPair | null,
) {
  const pairs: NoTrumpPair[] = [];
  for (
    let seed: number = NO_TRUMP_HANDS.firstSeed[group];
    pairs.length < rounds;
    seed++
  ) {
    const pair = play(seed);
    if (pair) pairs.push(pair);
  }
  return pairs;
}

/** 내 손만 그 패로 두고 나머지를 다시 나눈다 */
function redealt(cards: readonly Card[], seed: number) {
  const rest = fullDeck().filter((c) => !cards.includes(c));
  shuffleInPlace(createRng(seed), rest);
  const others = [0, 1, 2, 3].map((s) => rest.slice(s * 10, s * 10 + 10));
  return { hands: [[...cards], ...others], kitty: rest.slice(40) };
}

/** 문제의 패로 두 갈래를 한 판씩 */
export function playHand(id: BidHandId, seed: number) {
  const { cards, kiruda } = BID_HANDS[id];
  return playSituation(HAND_SITUATION[id], seed, {
    preset: redealt(cards, seed),
    hand: [...cards],
    kiruda,
    key: id,
  });
}

/** 씨앗으로 나눈 내 패가 옆의 패이면 두 갈래를 한 판씩, 아니면 null */
export const playNearby = (id: NearbyId, seed: number) =>
  playSituation(NEARBY[id], seed, dealtHand(seed));

export const measureHand = (
  id: BidHandId,
  group: NoTrumpGroup,
  rounds: number = NO_TRUMP_HANDS.rounds,
) => collect(group, rounds, (seed) => playHand(id, seed));

export const measureNearby = (
  id: NearbyId,
  group: NoTrumpGroup,
  rounds: number = NO_TRUMP_HANDS.rounds,
) => collect(group, rounds, (seed) => playNearby(id, seed));
