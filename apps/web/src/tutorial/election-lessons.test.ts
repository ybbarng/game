// 마이티 입문 5에 더한 쪽: 선거를 엔진에 그대로 두어 정답을 다시 구하고, 문제마다 가르치는 개념 하나로 풀리는지 본다.
import {
  type Card,
  countPoints,
  createMatch,
  decisionFor,
  deckFor,
  type GameEvent,
  isDealMiss,
  isJoker,
  presetRules,
  type RuleSet,
  step,
} from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import {
  type Call,
  callsText,
  ELECTION_PROBLEMS,
  type ElectionConcept,
  type ElectionProblem,
  type Next,
  nextLabel,
} from "./election-lessons";

const RULES = presetRules("standard5");
const ALL = Object.values(ELECTION_PROBLEMS).flat();
const EACH = ALL.map((p) => [`${p.ask} ${p.concept}`, p] as const);
const ME = 0;

/* ---------- 엔진 ---------- */

/** 딜러부터 `calls`대로 부르고 포기한다. `mine`은 내 손 */
function election(
  dealer: number,
  calls: readonly Call[],
  { rules = RULES, mine }: { rules?: RuleSet; mine?: readonly Card[] } = {},
) {
  const rest = deckFor(rules).filter((c) => !mine?.includes(c));
  const hands = [0, 1, 2, 3, 4].map((seat) =>
    seat === ME && mine ? [...mine] : rest.splice(0, 10),
  );
  let { state } = createMatch({
    rules,
    seed: 1,
    firstBeginner: dealer,
    presetDeal: { hands, kitty: rest },
  });
  const events: GameEvent[] = [];
  calls.forEach((call, i) => {
    // 적은 차례가 엔진의 차례와 같은지도 본다
    const seat = (dealer + i) % 5;
    const result = step(
      state,
      seat,
      call ? { type: "bid", goal: call } : { type: "pass" },
    );
    if (!result.ok) throw new Error(`${i + 1}번째: ${result.error}`);
    state = result.state;
    events.push(...result.events);
  });
  return { state, events };
}

function nextOf(
  p: Extract<ElectionProblem, { ask: "next" }>,
  rules = RULES,
): Next {
  const { state, events } = election(p.dealer, p.calls, { rules });
  if (events.some((e) => e.type === "allPassed")) return { kind: "redeal" };
  if (state.round.declarer !== null)
    return { kind: "elected", seat: state.round.declarer };
  return { kind: "turn", seat: state.round.turn as number };
}

function answerOf(p: ElectionProblem): unknown {
  switch (p.ask) {
    case "bid": {
      // 내 차례까지 온 선거면 엔진이 받는지 보고, 내 차례가 오지 않으면 부를 수 없다
      const { state } = election(p.dealer, p.calls);
      return step(state, ME, { type: "bid", goal: p.goal }).ok;
    }
    case "pass":
      return step(election(p.dealer, []).state, ME, { type: "pass" }).ok;
    case "next":
      return nextOf(p);
    case "dealMiss": {
      const { state } = election(p.dealer, p.calls, { mine: p.hand });
      return step(state, ME, { type: "dealMiss" }).ok;
    }
    case "dealer": {
      const hand = ELECTION_PROBLEMS.dealMiss[0];
      if (hand?.ask !== "dealMiss") throw new Error("딜미스 패가 없다");
      // 딜러부터 내 앞까지 포기하고 내가 딜미스를 선언한다
      const before = Array.from({ length: (5 - p.dealer) % 5 }, () => null);
      const { state } = election(p.dealer, before, { mine: hand.hand });
      const money = [...state.money];
      const result = step(state, ME, { type: "dealMiss" });
      if (!result.ok) throw new Error(result.error);
      expect(result.state.money).toEqual(money);
      expect(result.state.round.turn).toBe(result.state.round.beginner);
      return result.state.round.beginner;
    }
  }
}
const rightOf = (p: ElectionProblem): unknown =>
  "can" in p ? p.can : p.choices[0];

/* ---------- 개념 하나를 모르는 셈 ---------- */

/** 차례표만 보고 다음을 정하는 셈. 개념을 하나씩 뺄 수 있다 */
function thinkNext(
  dealer: number,
  calls: readonly Call[],
  misses: ElectionConcept | null,
): Next {
  const last = (dealer + calls.length - 1) % 5;
  const seatOf = (i: number) => (dealer + i) % 5;
  const passed = new Set(calls.flatMap((c, i) => (c ? [] : [seatOf(i)])));
  const bids = calls.flatMap((c, i) => (c ? [{ seat: seatOf(i), c }] : []));
  const top = bids.at(-1);
  if (top?.c.score === 20 && misses !== "top")
    return { kind: "elected", seat: top.seat };
  if (passed.size === 5)
    return misses === "allPass"
      ? { kind: "elected", seat: dealer }
      : { kind: "redeal" };
  if (passed.size === 4) {
    const alone = [0, 1, 2, 3, 4].find((s) => !passed.has(s)) as number;
    if (top ? misses !== "lastOne" : misses === "notYet")
      return { kind: "elected", seat: alone };
    return { kind: "turn", seat: alone };
  }
  let next = (last + 1) % 5;
  if (misses !== "passOut") while (passed.has(next)) next = (next + 1) % 5;
  return { kind: "turn", seat: next };
}

/** 이름 붙은 틀린 생각(다음에 일어날 일) */
const NEXT_MISTAKES: Record<
  string,
  (p: Extract<ElectionProblem, { ask: "next" }>) => Next
> = {
  "한 바퀴를 돌면 가장 높이 부른 사람이 당선된다": (p) => ({
    kind: "elected",
    seat: (p.dealer + p.calls.findLastIndex((c) => c !== null)) % 5,
  }),
  "한 바퀴를 돌면 포기해도 딜러 다음부터 차례가 다시 온다": (p) => ({
    kind: "turn",
    seat: (p.dealer + p.calls.length) % 5,
  }),
  "하린 다음은 늘 내 차례다": () => ({ kind: "turn", seat: ME }),
  "네 명이 포기하면 모두 포기한 것이다": () => ({ kind: "redeal" }),
  "먼저 부른 사람에게 되묻는다": (p) => ({
    kind: "turn",
    seat: (p.dealer + p.calls.findIndex((c) => c !== null)) % 5,
  }),
};

/** 딜미스가 되는지 규칙을 따라 세는 셈. 개념을 하나씩 뺄 수 있다 */
function thinkDealMiss(
  p: Extract<ElectionProblem, { ask: "dealMiss" }>,
  misses: ElectionConcept | null,
): boolean {
  if (misses !== "myTurn" && (p.dealer + p.calls.length) % 5 !== ME)
    return false;
  if (misses === "afterBid" && p.calls.some((c) => c !== null)) return false;
  const points = p.hand.filter(
    (c) =>
      (countPoints([c]) > 0 && !(misses === "mightyCounts" && c === "SA")) ||
      (misses === "jokerZero" && isJoker(c)),
  );
  if (points.length === 0) return true;
  const tens = points.filter((c) => c.endsWith("10"));
  if (misses === "twoTens") return tens.length === points.length;
  if (points.length > 1) return false;
  if (misses === "ten") return false;
  return misses === "otherOne" || tens.length === 1;
}

/** 개념 하나만 모르는 사람의 답 */
function naive(p: ElectionProblem, misses: ElectionConcept | null): unknown {
  switch (p.ask) {
    case "bid": {
      const passed = p.calls.some(
        (c, i) => c === null && (p.dealer + i) % 5 === ME,
      );
      const bid = p.calls.some((c, i) => c && (p.dealer + i) % 5 === ME);
      if (passed) return misses === "passOut";
      return !(bid && misses === "bidAgain");
    }
    case "pass":
      return misses !== "dealerPass";
    case "next":
      return thinkNext(p.dealer, p.calls, misses);
    case "dealMiss":
      return thinkDealMiss(p, misses);
    case "dealer":
      // 딜러가 다음 사람으로 넘어간다고 본다
      return misses === "sameDealer" ? (p.dealer + 1) % 5 : p.dealer;
  }
}

const CONCEPTS = [...new Set(ALL.map((p) => p.concept))];

describe("정답", () => {
  it.each(EACH)("%s: 정답은 엔진에 그대로 두어 본 값이다", (_, p) => {
    expect(rightOf(p)).toEqual(answerOf(p));
  });

  it("딜미스 패는 열 장이고, 표준 규칙의 조건으로만 갈린다", () => {
    for (const p of ALL)
      if (p.ask === "dealMiss") {
        expect(new Set(p.hand).size).toBe(10);
        // 내 차례가 아니라서 못 하는 문제는 패만 보면 딜미스다
        expect(isDealMiss(RULES, p.hand, "NT")).toBe(
          p.can || p.concept === "myTurn",
        );
      }
  });

  it("모두 포기해 다시 나눌 때도 딜러는 그대로다", () => {
    for (const p of ALL)
      if (p.ask === "next" && p.concept === "allPass") {
        const { round } = election(p.dealer, p.calls).state;
        expect([round.beginner, round.turn]).toEqual([p.dealer, p.dealer]);
      }
  });

  it("옵션이라고 밝힌 규칙은 엔진에서 다르게 돈다", () => {
    const again = election(0, [null, { kiruda: "H", score: 14 }], {
      rules: { ...RULES, passAgain: true },
    });
    expect(again.state.round.election.passed[0]).toBe(false);
    const { state } = election(0, [], {
      rules: { ...RULES, firstBidderMayPass: false },
    });
    expect(decisionFor(state, 0)).toMatchObject({ canPass: false });
  });
});

describe("개념", () => {
  it.each(EACH)(
    "%s: 그 개념만 모르면 틀리고, 틀린 답이 보기에 있다",
    (_, p) => {
      const guess = naive(p, p.concept);
      expect(guess).not.toEqual(rightOf(p));
      if ("choices" in p) expect(p.choices.slice(1)).toContainEqual(guess);
    },
  );

  it.each(EACH)("%s: 다른 개념만 모르면 정답을 고른다", (_, p) => {
    const missed = [null, ...CONCEPTS.filter((c) => c !== p.concept)].filter(
      (c) => JSON.stringify(naive(p, c)) !== JSON.stringify(rightOf(p)),
    );
    expect(missed).toEqual([]);
  });

  it("다음에 일어날 일을 묻는 문제의 오답은 모두 이름 붙은 틀린 생각에서 나온다", () => {
    for (const p of ALL)
      if (p.ask === "next") {
        const thoughts = [
          naive(p, p.concept),
          ...Object.values(NEXT_MISTAKES).map((f) => f(p)),
        ];
        for (const c of p.choices.slice(1))
          expect(thoughts, `${p.concept} ${nextLabel(c)}`).toContainEqual(c);
      }
  });
});

describe("선거 기록 글", () => {
  it("이어서 포기한 사람은 한 문장으로 묶고, 조사를 이름과 수에 맞춘다", () => {
    expect(callsText(4, [{ kiruda: "S", score: 13 }, null, null])).toBe(
      "하린이 **♠13**을 불렀어요. 나, 민준이 포기했어요.",
    );
    expect(callsText(0, [null])).toBe("내가 포기했어요.");
    expect(nextLabel({ kind: "turn", seat: ME })).toBe("내 차례예요");
    expect(nextLabel({ kind: "turn", seat: 1 })).toBe("민준의 차례예요");
  });
});
