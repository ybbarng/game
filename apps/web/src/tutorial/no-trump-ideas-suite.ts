// 시험 도우미(시험·판 고르기에서만 불러 쓴다): 「노기루다·노프렌드·런」 단원에서 가르치는 개념마다 그 개념만 모르는 풀이.
// 그 개념이 필요 없는 자리에서는 끝까지 바르게 읽는다(endgame-solver-suite.ts).
import {
  type Card,
  countPoints,
  isJoker,
  rankPower,
  suitOf,
} from "@game/mighty-engine";

import { bestMoves, sureWins, WRONG_IDEAS } from "./endgame-ideas-suite";
import {
  EndReader,
  type EndState,
  type Move,
  movesOf,
} from "./endgame-solver-suite";
import type { NoTrumpConcept } from "./no-trump-boards";
import { mightyIn } from "./power-ideas-suite";

const leading = (s: EndState) => s.trick.plays.length === 0;
const rank = (card: Card) => (isJoker(card) ? 99 : rankPower(card));
const highest = (moves: readonly Move[]): Move[] => {
  const top = Math.max(...moves.map((m) => rank(m.card)));
  return moves.filter((m) => rank(m.card) === top);
};

/** 남은 턴에서 상대편도 점수를 얻은 적이 없어 런이 될 수 있는 판: 여당이 얻은 것과 남은 점수 카드를 더하면 20장이다 */
export function canRun(s: EndState): boolean {
  const left = [...s.hands.flat(), ...s.trick.plays.map((p) => p.card)];
  return s.taken + countPoints(left) === 20;
}

/** 그 무늬가 다른 사람에게 없어서 이기는 카드. 간이 있는 판이라면 질 수 있다고 볼 카드다 */
export const aloneInSuit = (s: EndState, card: Card): boolean =>
  !isJoker(card) &&
  card !== mightyIn(s) &&
  s.hands.every(
    (hand, seat) =>
      seat === s.turn ||
      hand.every((c) => isJoker(c) || suitOf(c) !== suitOf(card)),
  );

/** 그 개념만 모르는 풀이가 고르는 수. 그 개념이 필요 없는 자리면 null(바르게 읽는다) */
const BLIND: Record<NoTrumpConcept, (s: EndState) => Move[] | null> = {
  // 노기루다에도 간이 있는 줄 알고, 다른 사람에게 없는 무늬를 내지 않는다
  long: (s) => {
    if (s.kiruda !== "NT" || !leading(s)) return null;
    const mine = s.ruling[s.turn] === true;
    const all = new EndReader().values(s);
    const rest = all.filter((v) => !aloneInSuit(s, v.move.card));
    if (rest.length === 0 || rest.length === all.length) return null;
    const best = Math[mine ? "max" : "min"](...rest.map((v) => v.value));
    return rest.filter((v) => v.value === best).map((v) => v.move);
  },
  // 지금 이기는 카드부터 낸다. 선을 되찾을 카드까지 먼저 쓴다
  back: (s) => {
    if (s.kiruda !== "NT" || !leading(s)) return null;
    const sure = sureWins(s).filter((m) => !aloneInSuit(s, m.card));
    return sure.length > 0 ? sure : null;
  },
  // 주공이 무엇을 쥐었는지 보지 않고 가장 높은 카드를 낸다. 꼭 이기는 카드가 있으면 바르게 읽는다
  away: (s) =>
    s.kiruda === "NT" &&
    leading(s) &&
    !s.ruling[s.turn] &&
    sureWins(s).length === 0
      ? highest(movesOf(s))
      : null,
  // 공약을 지키면 나머지는 내줘도 되는 줄 안다. 어느 수든 공약은 지키니 답을 고르지 못한다
  run: (s) => (canRun(s) && s.ruling[s.turn] ? movesOf(s) : null),
  // 공약을 막을 수 없으면 어느 카드를 내도 같다고 본다
  stop: (s) => (canRun(s) && !s.ruling[s.turn] ? movesOf(s) : null),
};

export const noTrumpBlindMoves = (
  concept: NoTrumpConcept,
  state: EndState,
): Move[] => BLIND[concept](state) ?? bestMoves(state);

/** 틀린 보기마다 붙는 이름: 그 수를 고르게 하는 틀린 생각 */
export const NO_TRUMP_WRONG_IDEAS: Record<string, (state: EndState) => Move[]> =
  {
    ...WRONG_IDEAS,
    "노기루다에도 간이 있는 줄 안다": (s) => BLIND.long(s) ?? [],
    "점수 카드가 아닌 것 가운데 가장 높은 카드를 낸다": (s) =>
      highest(movesOf(s).filter((m) => countPoints([m.card]) === 0)),
    "질 카드 가운데 가장 높은 것으로 상대의 높은 카드를 끌어낸다": (s) => {
      const sure = sureWins(s).map((m) => m.card);
      return leading(s)
        ? highest(movesOf(s).filter((m) => !sure.includes(m.card)))
        : [];
    },
  };
