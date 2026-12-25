// 시험 도우미(시험·판 고르기에서만 불러 쓴다): 「조커콜·조커 판단」 단원에서 가르치는 개념마다 그 개념만 모르는 풀이.
// 그 개념이 필요 없는 자리에서는 끝까지 바르게 읽는다(endgame-solver-suite.ts).
import { fullDeck, isJoker, suitOf } from "@game/mighty-engine";

import { bestMoves, winsNow } from "./endgame-ideas-suite";
import { type EndState, type Move, movesOf } from "./endgame-solver-suite";
import type { JokerPlayConcept } from "./joker-play-boards";
import { callCardIn, POWER_WRONG_IDEAS, seatWith } from "./power-ideas-suite";

export type JokerSpotKind = "pass" | "take" | "escape" | "deny";

/** 둘 사람에게 조커콜이 어떤 자리인가. 조커와 조커콜 카드가 모두 손에 남아 있고, 서로 상대편일 때만 있다 */
export function jokerSpotOf(s: EndState): JokerSpotKind | null {
  const [joker, call] = [seatWith(s, "JK"), seatWith(s, callCardIn(s))];
  if (joker < 0 || call < 0 || s.ruling[joker] === s.ruling[call]) return null;
  const leading = s.trick.plays.length === 0;
  if (joker === s.turn) return leading ? null : "escape";
  if (call === s.turn) return leading ? null : "take";
  if (s.ruling[joker] === s.ruling[s.turn]) return "deny";
  return leading ? "pass" : null;
}

/** 조커콜이 없는 판처럼 본다: 조커콜 카드를 이미 나온 기루다 아닌 카드로 바꾼다 */
export function withoutCall(s: EndState): EndState {
  const held = new Set([
    ...s.hands.flat(),
    ...s.trick.plays.map((p) => p.card),
  ]);
  const gone = fullDeck().find(
    (c) => !held.has(c) && !isJoker(c) && suitOf(c) !== s.kiruda,
  );
  if (!gone) throw new Error("이미 나온 카드가 없다");
  return { ...s, rules: { ...s.rules, jokerCall: gone } };
}

/** 조커콜이 있는 줄 모르고 카드의 세기만 견준다 */
const blindTo =
  (kind: JokerSpotKind) =>
  (s: EndState): Move[] | null =>
    jokerSpotOf(s) === kind ? bestMoves(withoutCall(s)) : null;

/** 그 개념만 모르는 풀이가 고르는 수. 그 개념이 필요 없는 자리면 null(바르게 읽는다) */
const BLIND: Record<JokerPlayConcept, (s: EndState) => Move[] | null> = {
  pass: blindTo("pass"),
  take: blindTo("take"),
  escape: blindTo("escape"),
  deny: blindTo("deny"),
  // 조커콜 카드가 있으면 늘 이 턴을 이겨 선이 된다
  yield: (s) =>
    jokerSpotOf(s) === "take" && winsNow(s).length ? winsNow(s) : null,
  // 상대편에게 조커콜 카드가 있으면 늘 조커를 바로 쓴다
  wait: (s) =>
    jokerSpotOf(s) === "escape"
      ? movesOf(s).filter((m) => isJoker(m.card))
      : null,
};

export const jokerBlindMoves = (
  concept: JokerPlayConcept,
  state: EndState,
): Move[] => BLIND[concept](state) ?? bestMoves(state);

/** 틀린 보기마다 붙는 이름: 그 수를 고르게 하는 틀린 생각 */
export const JOKER_WRONG_IDEAS: Record<string, (state: EndState) => Move[]> = {
  ...POWER_WRONG_IDEAS,
  "조커콜이 없는 것처럼 읽는다": (s) => bestMoves(withoutCall(s)),
  "이길 수 있으면 이긴다": winsNow,
  "쓸모없어 보이는 조커콜 카드를 버린다": (s) =>
    movesOf(s).filter((m) => m.card === callCardIn(s) && !m.jokerCall),
};
