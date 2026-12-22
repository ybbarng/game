// 시험 도우미(시험·판 고르기에서만 불러 쓴다): 하트 「판 끝 읽기」 단원에서 가르치는 개념마다 그 개념만 모르는 풀이.
// 풀이마다 판을 보는 눈 하나만 틀리고, 그 눈으로 판 끝까지 읽는다(`@game/hearts-ai` `HeartsEndReader`). 그래서 문제마다 그 개념을
// 모르는 풀이만 답을 하나로 정하지 못하고, 다른 개념을 모르는 풀이는 모두 맞는지 볼 수 있다.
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
  type Trick,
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

const isMyQueen = (p: Trick["plays"][number]) =>
  p.seat === ME && p.card === QUEEN_OF_SPADES;

/** 그 개념만 모르는 풀이가 판을 보는 눈. 모두 이 눈으로 판 끝까지 읽는다 */
const BLIND: Record<EndConcept, (state: HeartsEnd) => Partial<HeartsEndEyes>> =
  {
    // 선을 넘길 수 있는 줄 모른다: 내가 시작한 턴은 남이 먹어도 다음 선이 다시 나라고 본다
    exit: () => ({
      leaderAfter: (trick, winner) => (trick.leader === ME ? ME : winner),
    }),
    // 따라 낼 사람이 없는 무늬는 낮은 카드로 시작해도 내가 먹는 줄 모른다
    long: () => ({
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
    last: () => ({
      counted: (cards, trickIndex) =>
        trickIndex === HAND_SIZE - 1 ? [] : cards,
    }),
    // ♠Q를 내가 먹을 수 있는 줄 모른다: 언제 내도 남이 먹는다고 본다
    safe: () => ({
      winnerOf: (trick) => {
        const winner = trickWinner(trick);
        return winner === ME && trick.plays.some(isMyQueen)
          ? (ME + 1) % PLAYER_COUNT
          : winner;
      },
    }),
    // 더 높은 ♠를 낼 수밖에 없는 사람이 있는 줄 모른다: ♠Q로 시작하면 늘 내가 먹는다고 본다
    lead: () => ({
      winnerOf: (trick) => {
        const [first] = trick.plays;
        return first && isMyQueen(first) ? ME : trickWinner(trick);
      },
    }),
    // ♠Q를 나중에 버려도 될 때가 있는 줄 모른다: 이번 턴에 내지 않은 ♠Q는 결국 내가 먹는다고 본다
    hold: (now) => ({
      winnerOf: (trick, trickIndex) =>
        trickIndex > now.trickIndex && trick.plays.some(isMyQueen)
          ? ME
          : trickWinner(trick),
    }),
  };

export const blindCards = (concept: EndConcept, state: HeartsEnd): Card[] =>
  leastCards(state, BLIND[concept](state));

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
  "선은 넘어가지 않는다": (s) => blindCards("exit", s),
  "낮은 카드로 시작하면 늘 남이 먹는다": (s) => blindCards("long", s),
  "마지막 턴을 세지 않는다": (s) => blindCards("last", s),
  "♠Q는 언제 내도 남이 먹는다": (s) => blindCards("safe", s),
  "♠Q로 시작하면 늘 내가 먹는다": (s) => blindCards("lead", s),
  "이번 턴에 내지 않은 ♠Q는 내가 먹는다": (s) => blindCards("hold", s),
  "♠Q는 늘 맨 먼저 낸다": (s) =>
    heartsEndMoves(s).filter((c) => c === QUEEN_OF_SPADES),
  "남이 나에게 좋게 내 준다": (s) => leastCards(s, { against: false }),
};
