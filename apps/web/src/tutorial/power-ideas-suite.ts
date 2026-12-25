// 시험 도우미(시험·판 고르기에서만 불러 쓴다): 「마이티·조커·조커콜 쓰는 때」 단원에서 가르치는 개념마다 그 개념만 모르는 풀이.
// 그 개념이 필요 없는 자리에서는 끝까지 바르게 읽는다(endgame-solver-suite.ts).
import {
  type Card,
  countPoints,
  isJoker,
  jokerCallOf,
  mightyOf,
  rankPower,
  suitOf,
} from "@game/mighty-engine";

import { bestMoves, winsNow } from "./endgame-ideas-suite";
import {
  EndReader,
  type EndState,
  holderOf,
  type Move,
  movesOf,
} from "./endgame-solver-suite";
import type { PowerConcept } from "./power-boards";

export const mightyIn = ({ rules, kiruda }: EndState): Card =>
  mightyOf(rules, kiruda);
export const callCardIn = ({ rules, kiruda }: EndState): Card =>
  jokerCallOf(rules, kiruda);

const leading = (s: EndState) => s.trick.plays.length === 0;
/** 마이티나 조커 */
const strong = (s: EndState, card: Card) =>
  isJoker(card) || card === mightyIn(s);
export const seatWith = (s: EndState, card: Card) =>
  s.hands.findIndex((h) => h.includes(card));

const canCall = (s: EndState) => movesOf(s).some((m) => m.jokerCall);
const inMightySuit = (s: EndState) => (c: Card) =>
  !isJoker(c) && suitOf(c) === suitOf(mightyIn(s));
/** 마이티를 쥔 상대편이 가진 마이티 무늬 카드 수(마이티도 센다). 상대편에게 마이티가 없으면 0 */
const mightySuitCount = (s: EndState) => {
  const seat = seatWith(s, mightyIn(s));
  if (seat < 0 || s.ruling[seat] === s.ruling[s.turn]) return 0;
  return s.hands[seat]?.filter(inMightySuit(s)).length ?? 0;
};
/** 마이티를 쥔 상대편에게 그 무늬의 다른 카드가 없다: 그 무늬가 나오면 마이티를 낼 수밖에 없다 */
export const mightyAlone = (s: EndState) => mightySuitCount(s) === 1;
/** 마이티를 쥔 상대편에게 그 무늬의 다른 카드가 있다: 그 무늬가 나와도 마이티를 남길 수 있다 */
export const mightyGuarded = (s: EndState) => mightySuitCount(s) > 1;
/** 선이고 조커콜을 외칠 수 없을 때 마이티 무늬를 내는 수들 */
const mightySuitLeads = (s: EndState) =>
  leading(s) && !canCall(s)
    ? movesOf(s).filter((m) => inMightySuit(s)(m.card))
    : [];
/** 상대편이 이기고 있는 턴을 내 마이티나 조커로 이길 수 있다 */
export const canSpend = (s: EndState) =>
  !leading(s) &&
  s.ruling[holderOf(s)] !== s.ruling[s.turn] &&
  winsNow(s).some((m) => strong(s, m.card));

/** 그 수들만 있다고 보고 끝까지 읽어 고른 가장 좋은 수들 */
function bestAmong(s: EndState, keep: (m: Move) => boolean): Move[] {
  const sign = s.ruling[s.turn] ? 1 : -1;
  const rest = new EndReader().values(s).filter((v) => keep(v.move));
  const top = Math.max(...rest.map((v) => sign * v.value));
  return rest.filter((v) => sign * v.value === top).map((v) => v.move);
}

/** 그 개념만 모르는 풀이가 고르는 수. 그 개념이 필요 없는 자리면 null(바르게 읽는다) */
const BLIND: Record<PowerConcept, (s: EndState) => Move[] | null> = {
  // 조커콜로 상대편 조커의 힘을 없앨 수 있는 줄 모르고, 외치지 않는 수만 견준다
  call: (s) => (canCall(s) ? bestAmong(s, (m) => !m.jokerCall) : null),
  // 외칠 수 있으면 늘 외친다
  hold: (s) =>
    canCall(s) ? movesOf(s).filter((m) => m.jokerCall === true) : null,
  // 마이티를 나오게 할 수 있는 줄 모르고, 그 무늬를 뺀 카드만 견준다
  pull: (s) =>
    leading(s) && !canCall(s) && mightyAlone(s)
      ? bestAmong(s, (m) => !inMightySuit(s)(m.card))
      : null,
  // 그 무늬를 내면 늘 마이티가 나온다고 본다
  guarded: (s) =>
    mightyGuarded(s) && mightySuitLeads(s).length ? mightySuitLeads(s) : null,
  // 센 카드를 더 아껴 둘 수 있다고 보고, 마이티와 조커를 뺀 카드만 견준다
  spend: (s) => (canSpend(s) ? bestAmong(s, (m) => !strong(s, m.card)) : null),
  // 이길 수 있으면 센 카드로 바로 이긴다
  save: (s) =>
    canSpend(s) ? winsNow(s).filter((m) => strong(s, m.card)) : null,
};

/** 그 개념을 써야 하는 자리인가 */
export const needs = (concept: PowerConcept, state: EndState): boolean =>
  BLIND[concept](state) !== null;

export const powerBlindMoves = (
  concept: PowerConcept,
  state: EndState,
): Move[] => BLIND[concept](state) ?? bestMoves(state);

const power = (card: Card) => (isJoker(card) ? 99 : rankPower(card));
const pick = (
  s: EndState,
  keep: (c: Card) => boolean,
  by: (c: Card) => number,
): Move[] => {
  const moves = movesOf(s).filter((m) => !m.jokerCall && keep(m.card));
  const top = Math.max(...moves.map((m) => by(m.card)));
  return moves.filter((m) => by(m.card) === top);
};
const plain = (s: EndState) => (c: Card) => !strong(s, c);
const isTrump = (s: EndState) => (c: Card) =>
  plain(s)(c) && suitOf(c) === s.kiruda;

/** 틀린 보기마다 붙는 이름: 그 수를 고르게 하는 틀린 생각 */
export const POWER_WRONG_IDEAS: Record<string, (state: EndState) => Move[]> = {
  "외칠 수 있으면 늘 조커콜을 외친다": (s) =>
    movesOf(s).filter((m) => m.jokerCall),
  "조커콜 카드는 외치지 않고 버린다": (s) =>
    canCall(s) ? pick(s, (c) => c === callCardIn(s), power) : [],
  "센 카드가 있으면 바로 쓴다": (s) =>
    movesOf(s).filter((m) => strong(s, m.card)),
  "마이티 무늬를 내면 늘 마이티가 나온다": mightySuitLeads,
  "센 카드를 빼고 가장 높은 카드를 낸다": (s) => pick(s, plain(s), power),
  "가장 낮은 카드를 낸다": (s) => pick(s, plain(s), (c) => -power(c)),
  "기루다를 낸다": (s) => pick(s, isTrump(s), power),
  "점수 카드가 아닌 카드 가운데 가장 낮은 것을 낸다": (s) =>
    pick(
      s,
      (c) => plain(s)(c) && countPoints([c]) === 0,
      (c) => -power(c),
    ),
  "기루다가 아닌 가장 높은 카드를 낸다": (s) =>
    pick(s, (c) => plain(s)(c) && suitOf(c) !== s.kiruda, power),
};
