// 시험 도우미(시험·판 고르기에서만 불러 쓴다): 하트 「판 끝 읽기」 단원에서 가르치는 개념마다 그 개념만 모르는 풀이.
// 그 개념이 필요 없는 자리에서는 끝까지 바르게 읽는다(`@game/hearts-ai` `HeartsEndReader`). 그래서 문제마다 그 개념을 모르는 풀이만
// 틀리고 다른 개념을 모르는 풀이는 모두 맞는지 볼 수 있다.
import {
  type HeartsEnd,
  type HeartsEndEyes,
  HeartsEndReader,
  heartsEndMoves,
  playHeartsEnd,
} from "@game/hearts-ai";
import {
  HAND_SIZE,
  isPenaltyCard,
  leadSuit,
  PLAYER_COUNT,
  pointsOf,
  QUEEN_OF_SPADES,
  trickWinner,
} from "@game/hearts-engine";
import { type Card, rankPower, suitOf } from "@game/mighty-engine";

import type { EndConcept } from "./endgame-scenes";
import { ME } from "./hearts-record";

const pickMost = (cards: readonly Card[], score: (c: Card) => number) => {
  const top = Math.max(...cards.map(score));
  return cards.filter((c) => score(c) === top);
};

/** 끝까지 읽어 내 점수가 가장 적은 카드들. `eyes`로 틀린 눈을 끼운다 */
export function leastCards(
  state: HeartsEnd,
  eyes: Partial<HeartsEndEyes> = {},
): Card[] {
  const values = new HeartsEndReader(ME, eyes).values(state);
  const least = Math.min(...values.map((v) => v.value));
  return values.filter((v) => v.value === least).map((v) => v.card);
}

const leading = (state: HeartsEnd) => state.trick.plays.length === 0;
const holdsQueen = (state: HeartsEnd) =>
  state.hands[ME]?.includes(QUEEN_OF_SPADES) ?? false;

/** 그 개념만 모르는 풀이가 고르는 카드. 그 개념이 필요 없는 자리면 null(바르게 읽는다) */
const BLIND: Record<EndConcept, (state: HeartsEnd) => Card[] | null> = {
  // 선을 넘길 카드가 필요한 줄 모르고, 높은 카드부터 털어 낸다
  exit: (s) =>
    leading(s) && !holdsQueen(s)
      ? pickMost(heartsEndMoves(s), rankPower)
      : null,
  // 따라 낼 사람이 없는 무늬는 낮은 카드로 시작해도 내가 먹는 줄 모른다
  long: (s) =>
    leastCards(s, {
      winnerOf: (trick) => {
        const suit = leadSuit(trick);
        const followed = trick.plays
          .slice(1)
          .some((p) => suitOf(p.card) === suit);
        return followed
          ? trickWinner(trick)
          : (trick.leader + 1) % PLAYER_COUNT;
      },
    }),
  // 마지막 턴은 고를 것이 없다고 세지 않는다
  last: (s) =>
    leastCards(s, {
      counted: (cards, trickIndex) =>
        trickIndex === HAND_SIZE - 1 ? [] : cards,
    }),
  // ♠Q를 쥐고도 언제 넘길지 따지지 않고, 가장 높은 카드부터 낸다
  queen: (s) => (holdsQueen(s) ? pickMost(heartsEndMoves(s), rankPower) : null),
};

export const blindCards = (concept: EndConcept, state: HeartsEnd): Card[] =>
  BLIND[concept](state) ?? leastCards(state);

/** 이번 턴만 볼 때(남은 셋은 이번 턴에 나를 가장 많이 먹이려 할 때) 내가 먹는 점수 */
export function turnPoints(state: HeartsEnd, card: Card): number {
  const next = playHeartsEnd(state, card);
  if (next.trickIndex > state.trickIndex)
    return next.turn === ME
      ? pointsOf([...state.trick.plays.map((p) => p.card), card], state.rules)
      : 0;
  return Math.max(...heartsEndMoves(next).map((c) => turnPoints(next, c)));
}

/** 틀린 보기마다 붙는 이름: 그 카드를 고르게 하는 틀린 생각 */
export const WRONG_IDEAS: Record<string, (state: HeartsEnd) => Card[]> = {
  "가장 높은 카드부터 털어 낸다": (s) => pickMost(heartsEndMoves(s), rankPower),
  "가장 낮은 카드부터 낸다": (s) =>
    pickMost(heartsEndMoves(s), (c) => -rankPower(c)),
  "점수 카드부터 없앤다": (s) => heartsEndMoves(s).filter(isPenaltyCard),
  "이번 턴에 먹는 점수만 본다": (s) =>
    pickMost(heartsEndMoves(s), (c) => -turnPoints(s, c)),
  "낮은 카드로 시작하면 늘 남이 먹는다": (s) => blindCards("long", s),
  "마지막 턴을 세지 않는다": (s) => blindCards("last", s),
  "♠Q는 늘 맨 먼저 낸다": (s) =>
    heartsEndMoves(s).filter((c) => c === QUEEN_OF_SPADES),
  "남이 나에게 좋게 내 준다": (s) => leastCards(s, { against: false }),
};
