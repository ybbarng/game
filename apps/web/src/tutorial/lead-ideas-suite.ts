// 시험 도우미(시험·판 고르기에서만 불러 쓴다): 「주공의 첫 턴과 기루다 빼기」 단원에서 가르치는 개념마다 그 개념만 모르는 풀이.
// 그 개념이 필요 없는 자리에서는 끝까지 바르게 읽는다(endgame-solver-suite.ts).
import {
  type Card,
  countPoints,
  isJoker,
  mightyOf,
  rankPower,
  suitOf,
} from "@game/mighty-engine";

import { bestMoves } from "./endgame-ideas-suite";
import { type EndState, type Move, movesOf } from "./endgame-solver-suite";
import type { LeadConcept } from "./lead-lessons";

const mightyIn = ({ rules, kiruda }: EndState) => mightyOf(rules, kiruda);

export const isTrump = (state: EndState, card: Card) =>
  !isJoker(card) && card !== mightyIn(state) && suitOf(card) === state.kiruda;

const highFirst = (cards: readonly Card[]) =>
  [...cards].sort((a, b) => rankPower(b) - rankPower(a));

const mine = (s: EndState) => s.hands[s.turn] as readonly Card[];
const myTrumps = (s: EndState) =>
  highFirst(mine(s).filter((c) => isTrump(s, c)));

const others = (s: EndState, ruling: boolean) =>
  s.hands.flatMap((h, seat) =>
    seat !== s.turn && s.ruling[seat] === ruling ? h : [],
  );
export const foeTrumps = (s: EndState) =>
  others(s, false).filter((c) => isTrump(s, c));

/** 같은 무늬에 더 높은 카드가 남지 않은 다른 무늬 카드 */
export const sideTops = (s: EndState): Card[] =>
  highFirst(
    mine(s).filter(
      (c) =>
        !isJoker(c) &&
        c !== mightyIn(s) &&
        !isTrump(s, c) &&
        s.hands
          .flat()
          .every(
            (o) =>
              isJoker(o) ||
              o === mightyIn(s) ||
              suitOf(o) !== suitOf(c) ||
              rankPower(o) <= rankPower(c),
          ),
    ),
  );

const movesWith = (s: EndState, cards: readonly (Card | undefined)[]) =>
  movesOf(s).filter((m) => cards.includes(m.card));

/** 그 개념만 모르는 풀이가 고르는 수. 그 개념이 필요 없는 자리면 null(바르게 읽는다) */
const BLIND: Record<LeadConcept, (s: EndState) => Move[] | null> = {
  // 기루다를 먼저 빼지 않고, 다른 무늬의 가장 센 카드로 점수부터 얻으려 한다
  draw: (s) => {
    const tops = sideTops(s);
    return foeTrumps(s).length > 0 && myTrumps(s).length > 0 && tops.length > 0
      ? movesWith(s, tops)
      : null;
  },
  // 높은 기루다를 아끼려고 낮은 기루다부터 낸다
  high: (s) => {
    const trumps = myTrumps(s);
    return foeTrumps(s).length > 0 &&
      trumps.length >= 2 &&
      !others(s, true).some((c) => c === `${s.kiruda}A`)
      ? movesWith(s, [trumps.at(-1)])
      : null;
  },
  // 야당에게 기루다가 없는데도 기루다를 더 낸다
  stop: (s) =>
    foeTrumps(s).length === 0 && myTrumps(s).length > 0
      ? movesWith(s, myTrumps(s))
      : null,
  // 프렌드에게 기루다 A가 있는데도 가장 높은 기루다부터 낸다
  ace: (s) =>
    myTrumps(s).length >= 2 && others(s, true).includes(`${s.kiruda}A` as Card)
      ? movesWith(s, [myTrumps(s)[0]])
      : null,
  // 프렌드에게 조커가 있는데도 마이티로 먼저 이긴다
  back: (s) =>
    others(s, true).some(isJoker) && mine(s).includes(mightyIn(s))
      ? movesWith(s, [mightyIn(s)])
      : null,
};

/** 그 개념을 써야 하는 자리인가 */
export const needs = (concept: LeadConcept, state: EndState): boolean =>
  BLIND[concept](state) !== null;

export const leadBlindMoves = (concept: LeadConcept, state: EndState): Move[] =>
  BLIND[concept](state) ?? bestMoves(state);

/** 틀린 보기마다 붙는 이름: 그 수를 고르게 하는 틀린 생각 */
export const LEAD_WRONG_IDEAS: Record<string, (state: EndState) => Move[]> = {
  "다른 무늬의 가장 센 카드부터 낸다": (s) => movesWith(s, sideTops(s)),
  "다른 무늬 가운데 높은 카드부터 낸다": (s) =>
    movesWith(s, [
      highFirst(mine(s).filter((c) => !isTrump(s, c) && c !== mightyIn(s)))[0],
    ]),
  "질 카드부터 버린다": (s) =>
    movesWith(s, [
      highFirst(mine(s).filter((c) => !isTrump(s, c) && c !== mightyIn(s))).at(
        -1,
      ),
    ]),
  "낮은 기루다부터 낸다": (s) => movesWith(s, [myTrumps(s).at(-1)]),
  "높은 기루다부터 낸다": (s) => movesWith(s, [myTrumps(s)[0]]),
  "프렌드의 기루다 A가 이길 턴이니 점수 카드인 기루다를 얹는다": (s) =>
    others(s, true).includes(`${s.kiruda}A` as Card)
      ? movesWith(
          s,
          myTrumps(s).filter((c) => countPoints([c]) > 0),
        )
      : [],
  "마이티부터 낸다": (s) => movesWith(s, [mightyIn(s)]),
};
