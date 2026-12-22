// 하트 중급 1 「남은 카드 세기」(count-lessons.ts). 정답은 단원 셈을 쓰지 않고 구한다: 장수·점수·카드 묶음은 엔진이 아는 실제 손에서
// 바로 세고, 「누구 손에 있나」·「내가 먹을까」는 내 화면이 똑같은 다른 판들(hearts-worlds-suite.ts)에서 늘 같은지 갈리는지로 본다.
// 문제마다 가르치는 개념 하나 때문에 풀리는지, 겉모습 지름길로 풀리지 않는지도 본다.
import { createHeartsScenario, pointsOf, step } from "@game/hearts-engine";
import { type Card, rankPower, suitOf } from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { cardLabel } from "@/game/terms";
import { lessonTexts, toneProblems } from "@/study/tone";
import { lessonQuizOrders } from "@/tutorial/answer-slots";
import {
  asideGroups,
  asideShortcutFaults,
} from "@/tutorial/aside-shortcuts-suite";
import {
  answerSpreadFaults,
  guessMissesEnough,
  optionShortcutFaults,
  rankShortcutHits,
} from "@/tutorial/option-shortcuts";

import { COUNT_PROBLEMS, COUNT_STEP_DATA } from "./count-lessons";
import {
  COUNT_CONCEPTS,
  COUNT_WRONG,
  type CountAsked,
  type CountConcept,
  countOption,
  countValue,
  without,
} from "./count-quiz";
import {
  atMyTurn,
  type HeartsGame,
  replayGame,
  type sceneOf,
} from "./hearts-record";
import { sameRecordWorlds, takingOutcomes } from "./hearts-worlds-suite";
import { HEARTS_LESSONS, HEARTS_TUTORIAL_RULES } from "./tutorial";

const LESSON = HEARTS_LESSONS.find((l) => l.id === "hearts-count");
const QUIZZES = (LESSON?.steps ?? []).flatMap((s, i) => {
  if (s.kind !== "quiz") return [];
  const data = COUNT_STEP_DATA.get(s);
  if (!data) throw new Error(`판정 자료가 없는 퀴즈: ${i + 1}쪽`);
  return [
    { step: s, data, name: `${i + 1}쪽 ${data.asked.kind} ${data.concept}` },
  ];
});
const EACH = QUIZZES.map((q) => [q.name, q] as const);

/** 자리마다 화면에 보이는 이름(0번이 나) */
const HOLDER = [
  "내 손에 있어요",
  "민준 손에 있어요",
  "서연 손에 있어요",
  "지호 손에 있어요",
];

/** 내 화면이 똑같은 판들에서 그 카드를 쥔 자리(-1은 이미 나옴) */
const holdersOf = (game: HeartsGame, card: Card): number[] => [
  ...new Set(
    sameRecordWorlds(game, 60).map((w) =>
      w.round.hands.findIndex((h) => h.includes(card)),
    ),
  ),
];

/** 엔진 상태에서 바로 구한 답. 단원의 셈(count-quiz.ts)을 부르지 않는다 */
function engineAnswer(game: HeartsGame, asked: CountAsked): string {
  const { hands, passes } = replayGame(game).round;
  const others = hands.slice(1).flat();
  const list = (cards: readonly Card[]) =>
    cards.length === 0 ? "없어요" : cards.map(cardLabel).join("·");
  const down = (a: Card, b: Card) => rankPower(b) - rankPower(a);
  switch (asked.kind) {
    case "suit":
      return `${others.filter((c) => suitOf(c) === asked.suit).length}장`;
    case "points":
      // 아직 나오지 않은 점수 = 네 사람 손에 남아 있는 점수
      return `${pointsOf(hands.flat(), HEARTS_TUTORIAL_RULES)}점`;
    case "kept": {
      const kept = new Set(others.filter((c) => passes[0]?.includes(c)));
      const order = "CDSH";
      return list(
        [...kept].sort(
          (a, b) =>
            order.indexOf(a[0] ?? "") - order.indexOf(b[0] ?? "") ||
            rankPower(a) - rankPower(b),
        ),
      );
    }
    case "higher":
    case "lower": {
      const sign = asked.kind === "higher" ? 1 : -1;
      return list(
        others
          .filter((c) => suitOf(c) === suitOf(asked.card))
          .filter((c) => sign * (rankPower(c) - rankPower(asked.card)) > 0)
          .sort(down),
      );
    }
    case "where": {
      const holders = holdersOf(game, asked.card);
      if (holders.length > 1) return "누구 손에 있는지 몰라요";
      return HOLDER[holders[0] ?? -1] ?? "이미 나왔어요";
    }
    case "receiver": {
      // 물음이 「내가 넘긴 카드」라고 하니 정말 넘긴 카드여야 한다
      if (!passes[0]?.includes(asked.card)) return "넘기지 않은 카드";
      return holdersOf(game, asked.card)
        .map((seat) => ["나", "민준", "서연", "지호"][seat] ?? "이미 나옴")
        .join("·");
    }
    case "lead": {
      const outcomes = new Set(
        sameRecordWorlds(game, 12).flatMap((w) => [
          ...takingOutcomes(w, asked.card),
        ]),
      );
      if (outcomes.size > 1) return "남이 내는 카드에 달렸어요";
      return outcomes.has(true) ? "꼭 내가 먹어요" : "절대 내가 먹지 않아요";
    }
  }
}

const optionWithout = (
  scene: ReturnType<typeof sceneOf>,
  asked: CountAsked,
  concept: CountConcept,
) => countOption(asked, countValue(scene, asked, without(concept)));

describe("가르치는 규칙(엔진)", () => {
  it("한 판의 점수는 하트 13장 13점과 ♠Q 13점으로 26점이다", () => {
    const deck = replayGame(atMyTurn(QUIZZES[0]?.data.game as HeartsGame, 1))
      .round.hands;
    const points = deck
      .flat()
      .map((c) => [c, pointsOf([c], HEARTS_TUTORIAL_RULES)] as const);
    expect(points.filter(([c]) => suitOf(c) === "H").map(([, p]) => p)).toEqual(
      Array(13).fill(1),
    );
    expect(points.filter(([c, p]) => suitOf(c) !== "H" && p > 0)).toEqual([
      ["SQ", 13],
    ]);
  });

  it("먹은 카드는 손에 들어가지 않는다", () => {
    let state = createHeartsScenario({
      rules: HEARTS_TUTORIAL_RULES,
      phase: "play",
      leader: 0,
      hands: [
        ["DA", "C3"],
        ["D2", "C4"],
        ["D3", "C5"],
        ["D4", "C6"],
      ],
    });
    for (const [seat, card] of (["DA", "D2", "D3", "D4"] as const).entries()) {
      const result = step(state, seat, { type: "play", card });
      if (!result.ok) throw new Error(result.error);
      state = result.state;
    }
    expect(state.round.taken[0]).toHaveLength(4);
    expect(state.round.hands[0]).toEqual(["C3"]);
  });
});

describe("정답과 보기", () => {
  it.each(EACH)("%s: 정답은 엔진으로 따로 구한 답과 같다", (_n, q) => {
    expect(q.step.options[q.step.answer]).toBe(
      engineAnswer(q.data.game, q.data.asked),
    );
  });

  it.each(EACH)(
    "%s: 오답은 개념 하나를 모르는 셈이나 이름 붙은 틀린 셈이 낸 값이고, 보기는 셋이나 넷이다",
    (_n, { step: s, data }) => {
      const named = [
        ...COUNT_CONCEPTS.map((c) => optionWithout(data.scene, data.asked, c)),
        ...COUNT_WRONG.flatMap((w) => {
          const v = w.value(data.scene, data.asked);
          return v === null ? [] : [countOption(data.asked, v)];
        }),
      ];
      for (const [i, o] of s.options.entries())
        if (i !== s.answer) expect(named).toContain(o);
      expect(new Set(s.options).size).toBe(s.options.length);
      expect([3, 4]).toContain(s.options.length);
    },
  );
});

describe("문제가 가르치는 개념", () => {
  it.each(EACH)(
    "%s: 그 개념만 모르면 틀리고, 다른 개념만 모르면 맞는다",
    (_n, { step: s, data }) => {
      const right = s.options[s.answer];
      expect(
        COUNT_CONCEPTS.filter(
          (c) => optionWithout(data.scene, data.asked, c) !== right,
        ),
      ).toEqual([data.concept]);
    },
  );

  it.each(EACH.filter(([, q]) => q.data.concept === "unknown"))(
    "%s: 따라 내지 않은 기록까지 봐도 쥐었을 수 있는 사람이 둘 넘게 남는다",
    (_n, { data }) => {
      const { asked, game, scene } = data;
      if (asked.kind !== "where") throw new Error("카드 한 장을 묻지 않는다");
      const suit = suitOf(asked.card);
      const missed = new Set(
        scene.record.tricks
          .filter((t) => t.leadSuit === suit)
          .flatMap((t) => t.plays.filter((p) => suitOf(p.card) !== suit))
          .map((p) => p.seat),
      );
      const holders = holdersOf(game, asked.card);
      expect(holders.length).toBeGreaterThanOrEqual(2);
      expect(holders.filter((seat) => missed.has(seat))).toEqual([]);
    },
  );

  it("개념을 모두 묻는다", () => {
    expect(new Set(QUIZZES.map((q) => q.data.concept))).toEqual(
      new Set(COUNT_CONCEPTS),
    );
    expect(QUIZZES).toHaveLength(Object.values(COUNT_PROBLEMS).flat().length);
  });

  it("넘기는 방향 넷이 모두 나오고, 왼쪽·오른쪽·맞은편은 받은 사람을 묻는 문제가 있다", () => {
    expect(new Set(QUIZZES.map((q) => q.data.game.direction))).toEqual(
      new Set(["left", "right", "across", "none"]),
    );
    const receivers = QUIZZES.filter(
      (q) =>
        q.data.asked.kind === "receiver" ||
        (q.data.asked.kind === "where" && q.data.concept === "passed"),
    ).map((q) => q.data.game.direction);
    expect(new Set(receivers)).toEqual(new Set(["left", "right", "across"]));
  });

  it("♠Q가 있을 수 있는 네 곳(나옴·내 손·받은 사람·모름)과, 모르는 까닭 둘(넘기지 않은 카드·안 넘기는 판)을 모두 묻는다", () => {
    const queen = QUIZZES.filter(
      (q) => q.data.asked.kind === "where" && q.data.asked.card === "SQ",
    );
    expect(new Set(queen.map((q) => q.step.options[q.step.answer]))).toEqual(
      new Set([
        "이미 나왔어요",
        "내 손에 있어요",
        "민준 손에 있어요",
        "누구 손에 있는지 몰라요",
      ]),
    );
    const unknown = queen
      .filter((q) => q.data.concept === "unknown")
      .map((q) => q.data.game.direction === "none");
    expect(new Set(unknown)).toEqual(new Set([true, false]));
  });

  it("설명에 적은 남은 카드가 없는 경우도 묻는다: 더 높은 카드가 없을 때, 그 무늬가 남의 손에 아예 없을 때", () => {
    expect(
      QUIZZES.filter((q) => q.data.asked.kind === "higher").map(
        (q) => q.step.options[q.step.answer],
      ),
    ).toContain("없어요");
    const left = QUIZZES.flatMap(({ data }) => {
      const { asked, game } = data;
      if (asked.kind !== "lead") return [];
      const others = replayGame(game).round.hands.slice(1).flat();
      return [others.filter((c) => suitOf(c) === suitOf(asked.card)).length];
    });
    expect(left).toContain(0);
    expect(left.filter((n) => n > 0)).toHaveLength(3);
  });

  it("먹을지 묻는 문제에는 먹는다·먹지 않는다·달렸다가 모두 있고, 엔진에서 내가 그 카드로 시작할 수 있다", () => {
    const lead = QUIZZES.flatMap((q) =>
      q.data.asked.kind === "lead" ? [{ ...q, card: q.data.asked.card }] : [],
    );
    expect(new Set(lead.map((q) => q.step.options[q.step.answer])).size).toBe(
      3,
    );
    for (const { data, card } of lead) {
      const { decision } = data.scene.view;
      expect(decision).toMatchObject({ kind: "play", leading: true });
      expect(decision?.kind === "play" && decision.cards).toContain(card);
    }
  });
});

describe("지름길: 보기 겉모습만 보는 풀이", () => {
  // 화면(LessonPlayer)과 같은 셈으로 정한 보기 차례
  const orders = lessonQuizOrders(HEARTS_LESSONS).get("hearts-count") ?? [];
  const problems = (LESSON?.steps ?? []).flatMap((s, i) => {
    const order = orders[i];
    return s.kind === "quiz" && order
      ? [
          {
            options: order.map((o) => s.options[o] as string),
            answer: order.indexOf(s.answer),
          },
        ]
      : [];
  });

  it("보기 글로 고르거나 빼는 풀이와 정답 쏠림이 기준 안이다", () => {
    expect(problems).toHaveLength(QUIZZES.length);
    expect(optionShortcutFaults(problems)).toEqual([]);
    expect(answerSpreadFaults(problems)).toEqual([]);
  });

  it("물음 앞 도움 문장만 보고는 답을 좁히지 못한다", () => {
    const groups = asideGroups(
      LESSON?.steps ?? [],
      (s) => COUNT_STEP_DATA.get(s)?.asked.kind,
    );
    expect(asideShortcutFaults(groups)).toEqual([]);
  });

  it("장수·점수 문제에서 순위만 보고 고르는 풀이는 3분의 1 넘게 틀린다", () => {
    const ranked = QUIZZES.filter((q) => q.step.ordered).map((q) => ({
      rank: q.step.answer,
      count: q.step.options.length,
    }));
    expect(ranked).toHaveLength(8);
    for (const h of rankShortcutHits(ranked))
      expect(guessMissesEnough(h.hits, h.total), `${h.name} ${h.hits}`).toBe(
        true,
      );
  });
});

describe("글", () => {
  it("설명은 한 쪽에 다섯 문단을 넘지 않는다", () => {
    for (const s of LESSON?.steps ?? [])
      if (s.kind === "explain")
        expect(s.body.length, s.title).toBeLessThanOrEqual(5);
  });

  it("설명·물음·풀이는 해요체 마침표 문장이고, 빠진 값이 없다", () => {
    expect(LESSON).toBeDefined();
    // 단원 요약은 목록의 이름표라 문장이 아니다
    const texts = lessonTexts(LESSON ? [LESSON] : []).slice(1);
    expect(toneProblems(texts)).toEqual([]);
    expect(JSON.stringify(LESSON?.steps)).not.toMatch(
      /undefined|\(으\)|\(이\)|이\(가\)/,
    );
  });

  it("장수 풀이의 뺄셈은 식대로 계산되고 정답과 같다", () => {
    const suits = QUIZZES.filter((q) => q.data.asked.kind === "suit");
    expect(suits.length).toBeGreaterThan(0);
    for (const { step: s } of suits) {
      const [, left, right] =
        / ([\d −]+) = (\d+)장이에요/.exec(s.explain) ?? [];
      const [first = 0, ...rest] = (left ?? "").split(" − ").map(Number);
      expect(rest.reduce((n, x) => n - x, first)).toBe(Number(right));
      expect(s.options[s.answer]).toBe(`${right}장`);
    }
  });

  it("버린 카드 풀이는 턴과 버린 사람, 그 턴의 선 무늬를 말한다", () => {
    const explains = QUIZZES.map((q) => q.step.explain).join("\n");
    expect(explains).toContain(
      "♠Q는 6턴에 민준이 냈어요. ♣로 시작한 턴에 버린 카드예요.",
    );
    expect(explains).toContain(
      "4턴의 ♣A(민준), 5턴의 ♣J(민준)처럼 다른 무늬로 시작한 턴에 나온 카드도 세요.",
    );
  });
});
