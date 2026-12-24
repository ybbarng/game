// 「인원이 다른 판」: 정답을 그 인원의 표준 규칙으로 엔진에 다시 묻고, 문제마다 가르치는 것 하나로 답이 갈리는지와 글의 사실을 본다.
import {
  type Card,
  countPoints,
  decisionFor,
  deckFor,
  type RuleSet,
} from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { cardLabel } from "@/game/terms";

import { guessMissesEnough } from "./option-shortcuts";
import { elected, seatAnswer, sendOut, settled } from "./seat-answers-suite";
import {
  type CallResult,
  SEAT_PROBLEMS,
  SEAT_ROWS,
  type SeatConcept,
  type SeatProblem,
  seatLesson,
  seatRules,
} from "./seat-lessons";

const ALL = Object.values(SEAT_PROBLEMS).flat();
const EACH = ALL.map(
  (p) => [`${p.players}명 ${p.concept} ${p.setting}`, p] as const,
);
const steps = seatLesson().steps;
const said = JSON.stringify(steps);

/** 답 하나를 견줄 글로 */
const text = (answer: unknown) =>
  Array.isArray(answer) ? answer.join() : String(answer);
const rightOf = (p: SeatProblem) =>
  text("right" in p ? p.right : (p.choices[0] as unknown));
const wrongsOf = (p: SeatProblem) =>
  p.choices.map(text).filter((c) => c !== rightOf(p));

/* ---------- 틀린 생각 ---------- */

type Thought = (p: SeatProblem) => unknown;
/** 그 물음에만 답하는 풀이 */
const only =
  <A extends SeatProblem["ask"]>(
    ask: A,
    think: (p: Extract<SeatProblem, { ask: A }>) => unknown,
  ): Thought =>
  (p) =>
    p.ask === ask ? think(p as Extract<SeatProblem, { ask: A }>) : null;
/** 다른 인원의 표준 규칙대로 푼다 */
const as =
  (players: number): Thought =>
  (p) =>
    seatAnswer(p, seatRules(players));

/** 그 개념만 모르는 풀이 */
const MISSED: Record<SeatConcept, Record<string, Thought>> = {
  deck: {
    "네 명 판에서 조커콜 카드 ♣3·♠3을 남기지 않고 뺀다": only("missing", (p) =>
      p.players === 4 ? p.choices.filter((c) => /^[CS]3/.test(c)) : null,
    ),
    "세 명 판도 네 명 판처럼 뺀다": only("missing", (p) =>
      p.players === 3 ? as(4)(p) : null,
    ),
  },
  lowest: { "다섯 명 판의 최소 공약부터 부른다": only("lowest", as(5)) },
  above: {
    "앞사람이 불렀어도 최소 공약부터 부른다": only("lowest", (p) =>
      as(p.players)({ ...p, before: null }),
    ),
  },
  jokerFriend: {
    "다섯 명 판처럼 조커를 부른다": only("friend", (p) =>
      as(5)({ ...p, choices: ["JK"] }),
    ),
  },
  base: { "최소 공약 대신 13을 뺀다": only("base", as(5)) },
  share: {
    "프렌드가 있든 없든 다섯 명 판의 주공처럼 두 몫을 받는다": only(
      "share",
      (p) => p.each * 2,
    ),
    "주공도 프렌드처럼 늘 한 몫을 받는다": only("share", (p) => p.each),
  },
  miss: {
    "지목은 한 번뿐이라 빠진 사람이 없어도 시작한다": only("call", (p) =>
      p.where === "hand" ? null : "start",
    ),
  },
  until: {
    "인원과 상관없이 한 사람만 뺀다": only("call", (p) =>
      p.where === "hand" ? "begin" : null,
    ),
    "인원과 상관없이 한 번 더 지목한다": only("call", (p) =>
      p.where === "hand" ? "next" : null,
    ),
  },
  redeal: {
    "처음 받은 장수 그대로 한다": only(
      "cards",
      (p) => elected(seatRules(p.players)).round.hands[1]?.length,
    ),
  },
  out: { "빠진 사람도 야당과 함께 낸다": only("out", () => "opposition") },
};

const OTHERS: Record<string, Thought> = {
  "네 명 판에서 5도 뺀다": only("missing", (p) =>
    p.players === 4 ? p.choices.filter((c) => c.endsWith("5")) : null,
  ),
  "세 명 판에서 8도 뺀다": only("missing", (p) =>
    p.players === 3 ? p.choices.filter((c) => c.endsWith("8")) : null,
  ),
  "최소 공약보다 하나 높게 불러야 한다": only(
    "lowest",
    (p) => seatRules(p.players).minGoal + 1,
  ),
  "앞사람과 같은 수도 부를 수 있다": only("lowest", (p) => p.before),
  "내 손에 있는 카드도 부를 수 있다": only("friend", (p) =>
    p.choices.filter((c) => p.hand.includes(c)),
  ),
  "최소 공약을 넘은 장수를 2배로 하지 않는다": only(
    "base",
    (p) => p.points - seatRules(p.players).minGoal,
  ),
  "프렌드 몫을 빼지 않고 야당 셋의 것을 모두 받는다": only("share", (p) =>
    p.friend ? p.each * 3 : null,
  ),
  "세 명 판에서도 다섯 명 판에서 혼자 한 주공처럼 네 몫을 받는다": only(
    "share",
    (p) => (p.players === 3 ? p.each * 4 : null),
  ),
  "지목에 실패하면 주공이 빠진다": only("call", (p) =>
    p.where === "hand" ? null : "leave",
  ),
  "남의 손에 있는 카드를 지목하면 실패다": only("call", (p) =>
    p.where === "hand" ? "again" : null,
  ),
  "이미 빠진 사람을 한 번 더 뺀 것으로 센다": only("call", (p) =>
    p.where === "gone" ? "begin" : null,
  ),
  "빠진 사람의 여덟 장만 다섯 명이 나누고 바닥 카드는 섞지 않는다": only(
    "cards",
    () => 8 + Math.floor(8 / 5),
  ),
  "빠진 사람은 주공 편이다": only("out", () => "friend"),
};

/* ---------- 시험 ---------- */

describe("정답과 오답", () => {
  it.each(EACH)(
    "%s: 정답은 그 인원의 표준 규칙으로 구한 엔진 값이다",
    (_, p) => {
      expect(text(as(p.players)(p))).toBe(rightOf(p));
    },
  );

  it.each(EACH)(
    "%s: 가르치는 것만 모르면 오답, 다른 것만 모르면 정답이 나온다",
    (_, p) => {
      const mine = Object.values(MISSED[p.concept]).map((t) => text(t(p)));
      expect(wrongsOf(p).some((w) => mine.includes(w))).toBe(true);
      const others = Object.entries(MISSED)
        .filter(([concept]) => concept !== p.concept)
        .flatMap(([, thoughts]) => Object.values(thoughts).map((t) => t(p)))
        .filter((answer) => answer !== null)
        .map(text);
      // 앞사람이 부르지 않은 판에서 「최소 공약부터」는 옳은 풀이다
      expect(others.filter((answer) => answer !== rightOf(p))).toEqual([]);
    },
  );

  it.each(EACH)("%s: 오답은 모두 이름 붙은 틀린 생각에서 나온다", (_, p) => {
    const thoughts = [
      ...Object.values(MISSED[p.concept]),
      ...Object.values(OTHERS),
    ].map((think) => text(think(p)));
    expect(wrongsOf(p).filter((w) => !thoughts.includes(w))).toEqual([]);
  });

  it("틀린 생각은 모두 어느 문제의 오답으로 쓰인다", () => {
    const unused = [...Object.values(MISSED), OTHERS]
      .flatMap((thoughts) => Object.entries(thoughts))
      .filter(
        ([, think]) => !ALL.some((p) => wrongsOf(p).includes(text(think(p)))),
      );
    expect(unused.map(([name]) => name)).toEqual([]);
  });

  it("늘 다섯 명 판대로 고르는 풀이는 3분의 2를 넘게 맞히지 못한다", () => {
    // 지목과 빠진 사람은 다섯 명 판에 없어 짐작할 수 없다
    const known = ALL.filter((p) => p.ask !== "call" && p.ask !== "out");
    const hits = known.filter((p) => text(as(5)(p)) === rightOf(p));
    expect(guessMissesEnough(hits.length, known.length)).toBe(true);
  });

  it("인원과 물음이 같아도 답이 갈리는 짝이 있어, 인원 이름만 보고는 풀 수 없다", () => {
    const answers = new Map<string, Set<string>>();
    for (const p of ALL) {
      const key = `${p.players} ${p.ask}`;
      answers.set(key, (answers.get(key) ?? new Set()).add(rightOf(p)));
    }
    const split = [...answers].filter(([, a]) => a.size > 1).map(([k]) => k);
    expect(split.sort()).toEqual(["4 lowest", "4 share", "6 call", "7 call"]);
  });
});

describe("글", () => {
  const FIVE = seatRules(5);

  it("물음은 인원부터 말하고, 장면은 규칙을 알려 주지 않는다", () => {
    for (const s of steps)
      if (s.kind === "quiz")
        expect(s.question).toMatch(/^(세|네|여섯|일곱) 명이 해요\./);
    const told = ALL.map((p) => p.setting).filter((s) =>
      /규칙|수 있어요|수 없어요|야 해요|때문/.test(s),
    );
    expect(told).toEqual([]);
  });

  it("장면이 말하는 공약과 점수는 자료와 같다", () => {
    for (const p of ALL) {
      const numbers = [...p.setting.matchAll(/(\d+)[장점]/g)].map((m) =>
        Number(m[1]),
      );
      const given =
        p.ask === "base"
          ? [p.goal, p.points]
          : p.ask === "share"
            ? [p.each]
            : p.ask === "lowest" && p.before
              ? [p.before]
              : [];
      expect(numbers).toEqual(given);
    }
  });

  it("다섯 명 판과 다른 옵션은 최소 공약과 프렌드뿐이라, 카드를 내고 이기는 법은 같다", () => {
    expect(said).toContain("**카드를 내고 이기는 법은 똑같아요.**");
    const differs = (n: number) =>
      (Object.keys(FIVE) as (keyof RuleSet)[]).filter(
        (k) =>
          // 마지막 턴 조커의 힘도 다르지만, 어느 인원에서도 마지막 턴에 조커를 낼 수 없어 쓰이지 않는다
          k !== "jokerEffectInLastTrick" &&
          JSON.stringify(seatRules(n)[k]) !== JSON.stringify(FIVE[k]),
      );
    for (const n of [3, 4, 5, 6, 7])
      expect(seatRules(n).jokerInLastTrick).toBe(false);
    expect([3, 4, 6, 7].map((n) => differs(n).sort())).toEqual([
      ["friend", "jokerFriend", "minGoal", "playerCount"],
      ["jokerFriend", "minGoal", "playerCount"],
      ["playerCount"],
      ["playerCount"],
    ]);
  });

  it.each([
    [4, 43, /^[SHDC][24]$|^[HD]3$/],
    [3, 33, /^[SHDC][24567]$/],
  ] as const)(
    "%s명 판은 %s장이고, 글이 말한 카드만 뺀다. 뺀 것에 점수 카드는 없다",
    (n, size, out) => {
      const deck = deckFor(seatRules(n));
      const removed = deckFor(FIVE).filter((c) => !deck.includes(c));
      expect(deck).toHaveLength(size);
      expect(removed).toEqual(deckFor(FIVE).filter((c) => out.test(c)));
      expect(countPoints(removed)).toBe(0);
    },
  );

  it("정리 표의 줄은 엔진과 같다", () => {
    const rows = [3, 4, 5, 6, 7].map((n) => {
      const rules = seatRules(n);
      const friend = rules.jokerFriend ? "있음" : "조커 빼고";
      return [
        n,
        deckFor(rules).length,
        elected(rules).round.hands[1]?.length,
        rules.minGoal,
        rules.friend ? friend : "없음",
      ];
    });
    expect(SEAT_ROWS).toEqual(rows);
  });

  it("네 명 판에서도 사람 지목, 초구 프렌드, 노프렌드를 고를 수 있다", () => {
    expect(said).toContain("사람을 지목하거나, 첫 턴을 이긴 사람을");
    const state = settled(seatRules(4));
    state.round.phase = "friend";
    const decision = decisionFor(state, 0);
    const kinds =
      decision?.kind === "friend" ? decision.options.map((o) => o.kind) : [];
    expect([...new Set(kinds)].sort()).toEqual([
      "card",
      "firstTrick",
      "none",
      "player",
    ]);
  });

  it("프렌드 문제: 손 열 장과 묻은 석 장은 그 판의 서로 다른 카드이고, 물음이 묻은 카드를 그대로 말한다", () => {
    for (const p of SEAT_PROBLEMS.friend) {
      if (p.ask !== "friend") throw new Error("프렌드 문제가 아니다");
      const mine = new Set([...p.hand, ...p.buried]);
      expect([p.hand.length, p.buried.length, mine.size]).toEqual([10, 3, 13]);
      expect(deckFor(seatRules(p.players))).toEqual(
        expect.arrayContaining([...mine]),
      );
      expect(p.setting).toContain(p.buried.map(cardLabel).join("·"));
    }
  });

  it("여섯 명과 일곱 명 판의 처음 바닥 카드 장수는 글과 같다", () => {
    for (const [n, name] of [
      [6, "여섯"],
      [7, "일곱"],
    ] as const) {
      const { hands, deck } = elected(seatRules(n)).round;
      expect(said).toContain(
        `${name} 명은 ${hands[1]?.length}장씩 받고 바닥 카드가 ${deck.length}장이에요.`,
      );
    }
  });

  it("세 명 판의 기본 점수는 글이 말한 최소 공약부터 센다", () => {
    expect(said).toContain(
      "최소 공약은 12예요. 기본 점수를 셀 때도 **13 대신 12를 빼요**.",
    );
    const [, base] = SEAT_PROBLEMS.goal;
    if (base?.ask !== "base") throw new Error("기본 점수 문제가 아니다");
    const three = { ...base, players: 3, goal: 14, points: 15 } as const;
    expect(seatAnswer(three, seatRules(3))).toBe((14 - 12) * 2 + (15 - 14));
  });

  it.each([6, 7])(
    "%s명 판은 바닥 카드를 받기 전에 지목하고, 다섯 명이 남으면 모두 열 장에 바닥 카드 3장이 된다",
    (n) => {
      let state = elected(seatRules(n));
      const start = state.round.hands[0]?.length;
      for (let seat = 1; seat <= n - 5; seat++) {
        expect(state.round.phase).toBe("kill");
        expect(state.round.hands[0]).toHaveLength(start as number);
        state = sendOut(state, seat);
      }
      const { phase, players, hands } = state.round;
      expect(phase).toBe("exchange");
      // 주공은 바닥 카드 3장까지 받아 열세 장이다
      expect(players.map((s) => (hands[s] as Card[]).length)).toEqual([
        13, 10, 10, 10, 10,
      ]);
    },
  );

  it("지목한 뒤에는 다시 지목하거나, 한 번 더 지목하거나, 판을 시작하는 셋만 일어난다", () => {
    const real = new Set<CallResult>();
    const spots = [
      [6, 0, "kitty"],
      [6, 0, "hand"],
      [7, 0, "kitty"],
      [7, 0, "hand"],
      [7, 1, "kitty"],
      [7, 1, "gone"],
      [7, 1, "hand"],
    ] as const;
    const [base] = SEAT_PROBLEMS.call as [SeatProblem];
    for (const [players, gone, where] of spots)
      real.add(
        as(players)({
          ...base,
          players,
          gone,
          where,
        } as SeatProblem) as CallResult,
      );
    expect([...real].sort()).toEqual(["again", "begin", "next"]);
  });
});
