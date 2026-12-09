/*
 * 나이롱뽕 꼴 「손패에서 짝 찾기」 퀴즈의 판정(docs/60-curriculum-nyrongppong.md 0단계 H4).
 * 자연뽕은 나이롱뽕 엔진 `naturalPpongMonths`로, 뽕을 부를 수 있는지는 엔진 `step`이 실제로 응답 창을 여는지로 정한다.
 * 나이롱뽕 엔진을 쓰므로 고스톱·민화투 화면이 싣는 card-quiz.ts와 떼어 둔다.
 */
import { cardOf, HWATU_DECK, type Month, sameMonth } from "@game/hwatu";
import {
  createNyrongppongScenario,
  naturalPpongMonths,
  step,
} from "@game/nyrongppong-engine";

import {
  type Answer,
  type Ask,
  fits,
  type Knows,
  kindLabel,
  sameList,
} from "./card-quiz";

/**
 * 나이롱뽕 손패 퀴즈가 묻는 것(그 밖의 물음은 card-quiz.ts의 `Ask`)
 * - bundle: 손패에서 자연뽕(같은 달 석 장 이상)인 달
 * - call: 남이 `discard`를 버렸을 때 내 손패로 뽕을 부를 수 있나
 */
export type HandAsk =
  | Ask
  | { kind: "bundle"; hand: readonly string[] }
  | { kind: "call"; discard: string; hand: readonly string[] };

/** 손패에서 묶음으로 세는 달. 아는 풀이는 엔진(`naturalPpongMonths`), 모르는 풀이는 두 장 모인 달까지 센다 */
export function bundleMonths(hand: readonly string[], knows: Knows): Month[] {
  if (knows.has("bundle")) return naturalPpongMonths(hand);
  const counts = new Map<Month, number>();
  for (const id of hand) {
    const m = cardOf(id).month;
    counts.set(m, (counts.get(m) ?? 0) + 1);
  }
  return [...counts]
    .filter(([, n]) => n >= 2)
    .map(([m]) => m)
    .sort((a, b) => a - b);
}

/**
 * 남이 `discard`를 버렸을 때 내(0번) 손패 `hand`로 뽕을 부를 수 있나. 나이롱뽕 엔진이 실제로 나에게 응답 창을 여는지로 본다:
 * 1번 자리가 여섯 장(버릴 차례)에서 그 카드를 버린다
 */
export function engineCanCall(
  discard: string,
  hand: readonly string[],
): boolean {
  const used = new Set([discard, ...hand]);
  const filler = HWATU_DECK.map((c) => c.id).filter(
    (id) => !used.has(id) && !sameMonth(id, discard),
  );
  const theirs = [discard, ...filler.slice(0, 5)];
  const state = createNyrongppongScenario({
    hands: [[...hand], theirs],
    turn: 1,
  });
  const result = step(state, 1, { type: "discard", card: discard });
  if (!result.ok) throw new Error(result.error);
  return result.state.call?.responses.some((r) => r.seat === 0) === true;
}

/** 엔진이 뽕 응답 창을 여는 가장 적은 같은 달 장수(1장부터 늘려 본다) */
export function engineNeed(): number {
  const discard = "07p";
  const same = HWATU_DECK.filter((c) => c.month === 7 && c.id !== discard).map(
    (c) => c.id,
  );
  const others = ["01p", "02p", "03p", "05p"];
  for (let k = 1; k <= same.length; k++)
    if (engineCanCall(discard, [...same.slice(0, k), ...others.slice(k - 1)]))
      return k;
  throw new Error("엔진이 뽕 응답 창을 열지 않는다");
}

/** 엔진이 묶음(자연뽕)으로 세는 가장 적은 같은 달 장수 */
export function engineBundle(): number {
  const four = HWATU_DECK.filter((c) => c.month === 4).map((c) => c.id);
  for (let k = 1; k <= four.length; k++)
    if (naturalPpongMonths(four.slice(0, k)).length > 0) return k;
  throw new Error("엔진이 묶음을 세지 않는다");
}

/** 뽕을 부를 수 있다고 떠올리나 */
function callSeen(discard: string, hand: readonly string[], knows: Knows) {
  if (knows.has("same-month") && knows.has("need-two"))
    return engineCanCall(discard, hand);
  const d = cardOf(discard);
  const matching = hand.filter((id) =>
    knows.has("same-month")
      ? sameMonth(id, discard)
      : kindLabel(cardOf(id)) === kindLabel(d),
  ).length;
  return knows.has("need-two") ? engineNeed() <= matching : matching >= 1;
}

/** 나이롱뽕 손패 퀴즈 판정. 그 밖의 물음은 공통 판정(`fits`)으로 넘긴다 */
export function fitsHand(ask: HandAsk, answer: Answer, knows: Knows): boolean {
  switch (ask.kind) {
    case "bundle":
      return (
        answer.kind === "monthList" &&
        sameList(answer.months, bundleMonths(ask.hand, knows))
      );
    case "call":
      return (
        answer.kind === "yesNo" &&
        answer.yes === callSeen(ask.discard, ask.hand, knows)
      );
    default:
      return fits(ask, answer, knows);
  }
}
