// 시험 도우미(시험·판 고르기에서만 불러 쓴다): 「프렌드의 운영」 단원에서 가르치는 개념마다 그 개념만 모르는 풀이.
// 그 개념이 필요 없는 자리에서는 끝까지 바르게 읽는다(endgame-solver-suite.ts). 나는 늘 프렌드이고, 프렌드 카드는 마이티다.
import {
  type Card,
  countPoints,
  isJoker,
  rankPower,
  suitOf,
} from "@game/mighty-engine";

import {
  bestMoves,
  sureWins,
  WRONG_IDEAS,
  winsNow,
} from "./endgame-ideas-suite";
import {
  EndReader,
  type EndState,
  holderOf,
  type Move,
  movesOf,
  playMove,
} from "./endgame-solver-suite";
import type { FriendConcept } from "./friend-play-boards";
import { mightyIn } from "./power-ideas-suite";

const leading = (s: EndState) => s.trick.plays.length === 0;
const rank = (card: Card) => (isJoker(card) ? 99 : rankPower(card));
const highest = (moves: readonly Move[]): Move[] => {
  const top = Math.max(...moves.map((m) => rank(m.card)));
  return moves.filter((m) => rank(m.card) === top);
};

/** 지금 낼 수 있는 프렌드 카드(마이티) */
const friendCard = (s: EndState): Move[] =>
  movesOf(s).filter((m) => m.card === mightyIn(s));

/** 그 카드를 낸 뒤 모두 가장 좋은 카드를 내면 이번 턴을 이기는 자리 */
export function winnerAfter(s: EndState, move: Move): number {
  let now = playMove(s, move);
  while (now.trickIndex === s.trickIndex)
    now = playMove(now, bestMoves(now)[0] as Move);
  return now.turn;
}

/** 선인 내가 냈을 때 주공이 이번 턴을 이기는 카드 */
export const handsOver = (s: EndState): Move[] =>
  leading(s)
    ? movesOf(s).filter((m) => {
        const winner = winnerAfter(s, m);
        return winner !== s.turn && s.ruling[winner] === true;
      })
    : [];

/** 그 개념만 모르는 풀이가 고르는 수. 그 개념이 필요 없는 자리면 null(바르게 읽는다) */
const BLIND: Record<FriendConcept, (s: EndState) => Move[] | null> = {
  // 이길 수 있으면 프렌드 카드로 이긴다. 다른 카드로도 이길 수 있는 줄 보지 않는다
  other: (s) => {
    if (leading(s) || s.ruling[holderOf(s)]) return null;
    const wins = winsNow(s);
    const mighty = wins.filter((m) => m.card === mightyIn(s));
    return mighty.length > 0 && wins.length > mighty.length ? mighty : null;
  },
  // 주공이 이기고 있어도 프렌드 카드를 낸다
  load: (s) => {
    if (leading(s) || !s.ruling[holderOf(s)]) return null;
    const mighty = friendCard(s);
    return mighty.length > 0 ? mighty : null;
  },
  // 프렌드 카드로만 이길 수 있으면 늘 지금 이긴다
  save: (s) => {
    if (leading(s) || s.ruling[holderOf(s)]) return null;
    const wins = winsNow(s);
    return wins.length > 0 && wins.every((m) => m.card === mightyIn(s))
      ? wins
      : null;
  },
  // 프렌드 카드를 늘 아낀다
  spend: (s) => {
    if (leading(s) || s.ruling[holderOf(s)] || friendCard(s).length === 0)
      return null;
    const rest = new EndReader()
      .values(s)
      .filter((v) => v.move.card !== mightyIn(s));
    if (rest.length === 0) return null;
    const top = Math.max(...rest.map((v) => v.value));
    return rest.filter((v) => v.value === top).map((v) => v.move);
  },
  // 선이면 이기는 카드부터, 없으면 가장 높은 카드를 낸다. 주공이 이기게 할 수 있는 줄 보지 않는다
  pass: (s) => {
    if (!leading(s)) return null;
    const sure = sureWins(s);
    return sure.length > 0 ? sure : highest(movesOf(s));
  },
  // 선이 되면 늘 바로 주공에게 넘긴다
  keep: (s) => {
    const over = handsOver(s);
    return over.length > 0 ? over : null;
  },
};

export const friendBlindMoves = (
  concept: FriendConcept,
  state: EndState,
): Move[] => BLIND[concept](state) ?? bestMoves(state);

/** 틀린 보기마다 붙는 이름: 그 수를 고르게 하는 틀린 생각 */
export const FRIEND_WRONG_IDEAS: Record<string, (s: EndState) => Move[]> = {
  ...WRONG_IDEAS,
  "프렌드 카드를 바로 낸다": friendCard,
  "프렌드 카드를 늘 아낀다": (s) => BLIND.spend(s) ?? [],
  "선이 되면 바로 주공에게 넘긴다": handsOver,
  "기루다를 낸다": (s) =>
    highest(
      movesOf(s).filter(
        ({ card }) =>
          !isJoker(card) && card !== mightyIn(s) && suitOf(card) === s.kiruda,
      ),
    ),
  "점수 카드가 아닌 것 가운데 가장 높은 카드를 낸다": (s) =>
    highest(movesOf(s).filter((m) => countPoints([m.card]) === 0)),
  "프렌드 카드 말고 가장 높은 카드를 낸다": (s) =>
    highest(movesOf(s).filter((m) => m.card !== mightyIn(s))),
};
