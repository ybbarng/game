// 시험 도우미(시험·판 고르기에서만 불러 쓴다): 「판 끝 읽기」 단원에서 가르치는 개념마다 그 개념만 모르는 풀이.
// 그 개념이 필요 없는 자리에서는 끝까지 바르게 읽는다(endgame-solver-suite.ts). 그래서 문제마다 그 개념을 모르는 풀이만 틀리고
// 다른 개념을 모르는 풀이는 모두 맞는지 볼 수 있다.
import {
  type Card,
  countPoints,
  isJoker,
  rankPower,
} from "@game/mighty-engine";

import type { EndConcept } from "./endgame-lessons";
import {
  EndReader,
  type EndState,
  holderOf,
  type Move,
  movesOf,
  playMove,
} from "./endgame-solver-suite";

/** 카드만 보고 매기는 끗수. 조커는 가장 높게 본다 */
const rank = (card: Card) => (isJoker(card) ? 99 : rankPower(card));

const pickMost = (moves: readonly Move[], score: (m: Move) => number) => {
  const scores = moves.map(score);
  const top = Math.max(...scores);
  return moves.filter((_, i) => scores[i] === top);
};

const leading = (state: EndState) => state.trick.plays.length === 0;

/** 아홉째 턴 선이 조커를 쥐어, 부를 무늬만 고르는 자리 */
const onlyCalls = (state: EndState) =>
  leading(state) && movesOf(state).every((m) => isJoker(m.card));

/** 그 수를 둔 뒤 이번 턴이 끝날 수 있는 모든 끝: 이긴 자리와 이 턴의 점수 카드 장수 */
function turnEnds(
  state: EndState,
  move: Move,
): { winner: number; points: number }[] {
  const next = playMove(state, move);
  if (next.trickIndex > state.trickIndex) {
    const cards = [...state.trick.plays.map((p) => p.card), move.card];
    return [{ winner: next.turn, points: countPoints(cards) }];
  }
  return movesOf(next).flatMap((m) => turnEnds(next, m));
}

/** 이번 턴만 볼 때(서로 이번 턴의 점수만 최선으로) 우리 편이 얻는 점수에서 상대편이 얻는 점수를 뺀 것 */
function turnGain(state: EndState, move: Move, mine: boolean): number {
  const next = playMove(state, move);
  if (next.trickIndex > state.trickIndex) {
    const cards = [...state.trick.plays.map((p) => p.card), move.card];
    const points = countPoints(cards);
    return state.ruling[next.turn] === mine ? points : -points;
  }
  const gains = movesOf(next).map((m) => turnGain(next, m, mine));
  return next.ruling[next.turn] === mine
    ? Math.max(...gains)
    : Math.min(...gains);
}

/** 누가 무엇을 내도 내가 이 턴을 이기는 수 */
export const sureWins = (state: EndState): Move[] =>
  movesOf(state).filter((m) =>
    turnEnds(state, m).every((e) => e.winner === state.turn),
  );

/** 지금까지 나온 카드를 이기는 수 */
export const winsNow = (state: EndState): Move[] =>
  movesOf(state).filter((move) => {
    const seat = state.turn;
    const next: EndState = {
      ...state,
      trick: {
        ...state.trick,
        plays: [...state.trick.plays, { seat, card: move.card }],
      },
    };
    return holderOf(next) === seat;
  });

/** 끝까지 바르게 읽어 가장 좋은 수들 */
export function bestMoves(state: EndState): Move[] {
  const mine = state.ruling[state.turn] === true;
  const values = new EndReader().values(state);
  return pickMost(
    values.map((v) => v.move),
    (m) => {
      const v = values.find((x) => x.move === m)?.value as number;
      return mine ? v : -v;
    },
  );
}

/** 같은 편이 없는 듯 내가 이기는 턴만 세어 끝까지 읽은 수들 */
const aloneMoves = (s: EndState): Move[] =>
  bestMoves({ ...s, ruling: s.ruling.map((_, seat) => seat === s.turn) });

/** 이길 수 없는 턴에 「기루다도 점수 카드도 아닌 카드를 버린다」만 아는 풀이. 그런 자리가 아니면 null */
export const plainDumps = (s: EndState): Move[] | null =>
  leading(s) || winsNow(s).length > 0
    ? null
    : movesOf(s).filter(
        ({ card }) =>
          !isJoker(card) && card[0] !== s.kiruda && countPoints([card]) === 0,
      );

/** 그 개념만 모르는 풀이가 고르는 수. 그 개념이 필요 없는 자리면 null(바르게 읽는다) */
const BLIND: Record<EndConcept, (state: EndState) => Move[] | null> = {
  // 남은 카드를 보지 않고 끗수가 높은 카드가 세다고 본다. 꼭 이길 카드가 없는 손이면 가장 센 카드를 가릴 일이 없다
  top: (s) =>
    leading(s) && !onlyCalls(s) && sureWins(s).length > 0
      ? pickMost(movesOf(s), (m) => rank(m.card))
      : null,
  // 이기는 카드부터 낸다. 마지막 턴에 물패가 남는 것을 보지 않는다
  last: (s) => {
    const sure = leading(s) && !onlyCalls(s) ? sureWins(s) : [];
    return sure.length > 0 ? sure : null;
  },
  // 같은 편이 이겨도 우리 것이 되는 줄 모르고 내가 이기는 턴만 센다
  mate: (s) => (leading(s) ? null : aloneMoves(s)),
  // 내가 선일 때 같은 편이 이기게 할 수 있는 줄 모르고 내가 이기는 턴만 센다. 어느 것이나 같으면 이기려고 높은 카드를 낸다
  pass: (s) =>
    leading(s) && !onlyCalls(s)
      ? pickMost(aloneMoves(s), (m) => rank(m.card))
      : null,
  // 이길 수 없으면 아무 물패나 같다고 보고 가장 낮은 카드를 버린다
  dump: (s) =>
    leading(s) || winsNow(s).length > 0
      ? null
      : pickMost(movesOf(s), (m) => -rank(m.card)),
  // 이기는 카드가 있으면 이번 턴만 보고 고른다. 점수가 같으면 낮은 카드
  win: (s) => {
    if (leading(s) || winsNow(s).length === 0) return null;
    const mine = s.ruling[s.turn] === true;
    return pickMost(
      movesOf(s),
      (m) => turnGain(s, m, mine) * 100 - rank(m.card),
    );
  },
  // 조커를 더 아껴 둘 수 있다고 보고, 조커를 뺀 카드 가운데서만 가장 좋은 것을 고른다
  joker: (s) => {
    const mine = s.ruling[s.turn] === true;
    const rest = new EndReader()
      .values(s)
      .filter(({ move }) => !isJoker(move.card));
    if (rest.length === 0 || !s.hands[s.turn]?.some(isJoker)) return null;
    const best = pickMost(
      rest.map((v) => v.move),
      (m) => {
        const v = rest.find((x) => x.move === m)?.value as number;
        return mine ? v : -v;
      },
    );
    return best;
  },
  // 조커는 무엇을 불러도 이기니, 마지막에 남을 내 카드의 무늬를 부른다
  call: (s) => {
    if (!onlyCalls(s)) return null;
    const kept = s.hands[s.turn]?.find((c) => !isJoker(c));
    return movesOf(s).filter((m) => kept?.startsWith(m.jokerSuit as string));
  },
};

export const blindMoves = (concept: EndConcept, state: EndState): Move[] =>
  BLIND[concept](state) ?? bestMoves(state);

/** 부를 무늬만 고르는 자리의 틀린 생각 */
export const WRONG_CALLS: Record<string, (state: EndState) => Move[]> = {
  "마지막에 남을 내 카드의 무늬를 부른다": (s) => blindMoves("call", s),
  "늘 기루다를 부른다": (s) =>
    movesOf(s).filter((m) => m.jokerSuit === s.kiruda),
  "다음 사람에게 보이는 점수 카드의 무늬를 부른다": (s) => {
    const next = s.hands[(s.turn + 1) % s.hands.length] ?? [];
    return movesOf(s).filter((m) =>
      next.some(
        (c) => countPoints([c]) > 0 && c.startsWith(m.jokerSuit as string),
      ),
    );
  },
};

/** 카드를 고르는 자리의 틀린 보기마다 붙는 이름: 그 수를 고르게 하는 틀린 생각 */
export const WRONG_IDEAS: Record<string, (state: EndState) => Move[]> = {
  "끗수가 가장 높은 카드부터 낸다": (s) =>
    pickMost(movesOf(s), (m) => rank(m.card)),
  "가장 낮은 카드부터 낸다": (s) => pickMost(movesOf(s), (m) => -rank(m.card)),
  "이기는 카드부터 낸다": (s) => (leading(s) ? sureWins(s) : winsNow(s)),
  "이번 턴의 점수만 본다": (s) => {
    const mine = s.ruling[s.turn] === true;
    return pickMost(movesOf(s), (m) => turnGain(s, m, mine));
  },
  "내가 이기는 턴만 센다": aloneMoves,
  "기루다도 점수 카드도 아닌 카드를 버린다": (s) => plainDumps(s) ?? [],
  "점수 카드는 늘 아낀다": (s) =>
    movesOf(s).filter((m) => countPoints([m.card]) === 0),
  "조커를 마지막까지 아낀다": (s) =>
    s.hands[s.turn]?.some(isJoker)
      ? movesOf(s).filter((m) => !isJoker(m.card))
      : [],
};
