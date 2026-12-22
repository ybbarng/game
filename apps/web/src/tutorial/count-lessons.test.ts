// 마이티 중급 1 「남은 카드 세기」(count-lessons.ts). 정답을 모든 손을 아는 엔진 상태에서 따로 구해 견주고, 문제마다 가르치는
// 개념 하나만 모르는 셈은 틀리고 다른 개념만 모르는 셈은 맞히는지, 오답이 이름 붙은 틀린 셈에서만 나왔는지, 겉모습 지름길을 본다.
import {
  type Card,
  countPoints,
  isPointCard,
  JOKER,
  mightyOf,
  suitOf,
} from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { cardTipText } from "@/game/terms";
import { lessonTexts, toneProblems } from "@/study/tone";

import { lessonQuizOrders } from "./answer-slots";
import { asideGroups, asideShortcutFaults } from "./aside-shortcuts-suite";
import {
  COUNT_PROBLEMS,
  COUNT_STEP_DATA,
  EXAMPLE_LATER_GAME,
  exampleLater,
} from "./count-lessons";
import {
  COUNT_CONCEPTS,
  COUNT_WRONG,
  type CountAsked,
  countOption,
  countValue,
  without,
} from "./count-quiz";
import { LESSONS } from "./lessons";
import {
  ME,
  RECORD_RULES,
  type RecordGame,
  type RecordScene,
  replayGame,
} from "./mighty-record";
import {
  answerSpreadFaults,
  guessMissesEnough,
  optionShortcutFaults,
  rankShortcutHits,
} from "./option-shortcuts";

const LESSON = LESSONS.find((l) => l.id === "count");
const QUIZZES = (LESSON?.steps ?? []).flatMap((step, i) => {
  if (step.kind !== "quiz") return [];
  const data = COUNT_STEP_DATA.get(step);
  if (!data) throw new Error(`판정 자료가 없는 퀴즈: ${i + 1}쪽`);
  return [{ step, data, name: `${i + 1}쪽 ${data.asked.kind}` }];
});
const EACH = QUIZZES.map((q) => [q.name, q] as const);

/** 엔진 상태에서 내가 못 본 카드: 남의 손과, 주공이 아니면 묻은 카드 */
function hiddenCards(game: RecordGame): Card[] {
  const { round } = replayGame(game);
  return [
    ...round.hands.flatMap((h, seat) => (seat === ME ? [] : h)),
    ...(round.declarer === ME ? [] : round.discarded),
  ];
}

/** 단원 코드의 셈을 쓰지 않고 엔진 상태로 구한 답. 공약 문제는 내가 주공일 때만 묻은 점수를 넣는다(아니면 턴만 묻는다) */
function engineAnswer(game: RecordGame, asked: CountAsked): string {
  const { round } = replayGame(game);
  const hidden = hiddenCards(game);
  switch (asked.kind) {
    case "suit":
      return `${hidden.filter((c) => suitOf(c) === asked.suit).length}장`;
    case "points":
      return `${hidden.filter(isPointCard).length}장`;
    case "gap": {
      const won = [round.declarer, round.friend].reduce(
        (n: number, seat) =>
          n + (seat === null ? 0 : (round.history.scored[seat] ?? 0)),
        0,
      );
      const mine = round.declarer === ME ? countPoints(round.discarded) : 0;
      return `${(round.goal?.score ?? 0) - won - mine}장`;
    }
    case "roles": {
      const k = round.goal?.kiruda;
      const cards: [string, Card][] = [
        ["마이티", k === "S" ? "DA" : "SA"],
        ["조커", JOKER],
        ["조커콜 카드", k === "C" ? "S3" : "C3"],
      ];
      return cards
        .filter(([, c]) => hidden.includes(c))
        .map(([name]) => name)
        .join("·");
    }
    case "higher": {
      // 게임 카드 툴팁의 셈에, 나온 카드와 함께 내 손의 카드도 본 것으로 넣는다(게임에서는 나온 카드만 넣는다)
      const seen = new Set<Card>([
        ...round.tricks.flatMap((t) => t.plays.map((p) => p.card)),
        ...(round.trick?.plays.map((p) => p.card) ?? []),
        ...(round.hands[ME] ?? []),
      ]);
      const tip = cardTipText(
        asked.card,
        RECORD_RULES,
        round.goal?.kiruda ?? null,
        seen,
      );
      const inside = /\((.+)\)/.exec(tip)?.[1] ?? "";
      return inside === "최고패"
        ? "없어요"
        : inside
            .split(" ")
            .map((r) => `${tip[0]}${r}`)
            .join("·");
    }
  }
}

const optionOf = (
  scene: RecordScene,
  asked: CountAsked,
  concept: (typeof COUNT_CONCEPTS)[number],
) => countOption(countValue(scene, asked, without(concept)));

describe("정답과 보기", () => {
  it.each(EACH)("%s: 정답은 엔진 상태에서 따로 구한 답과 같다", (_n, q) => {
    expect(q.step.options[q.step.answer]).toBe(
      engineAnswer(q.data.game, q.data.asked),
    );
  });

  it.each(EACH)(
    "%s: 오답은 모두 개념 하나를 모르는 셈이나 이름 붙은 틀린 셈이 낸 값이고, 보기는 셋에서 다섯이다",
    (_n, { step, data }) => {
      const named = [
        ...COUNT_CONCEPTS.map((c) => optionOf(data.scene, data.asked, c)),
        ...COUNT_WRONG.flatMap((w) => {
          const v = w.value(data.scene, data.asked);
          return v === null ? [] : [countOption(v)];
        }),
      ];
      for (const [i, o] of step.options.entries())
        if (i !== step.answer) expect(named).toContain(o);
      expect(new Set(step.options).size).toBe(step.options.length);
      expect(step.options.length).toBeGreaterThanOrEqual(3);
      expect(step.options.length).toBeLessThanOrEqual(5);
    },
  );

  it("높은 카드를 묻는 무늬에는 마이티가 없다(마이티는 따로 센다)", () => {
    for (const { data } of QUIZZES) {
      if (data.asked.kind !== "higher") continue;
      const kiruda = data.scene.view.goal?.kiruda ?? "NT";
      expect(suitOf(mightyOf(RECORD_RULES, kiruda))).not.toBe(
        suitOf(data.asked.card),
      );
    }
  });
});

describe("문제는 가르치는 개념 때문에 풀린다", () => {
  it.each(EACH)(
    "%s: 그 개념만 모르는 셈은 틀린 보기를, 다른 개념만 모르는 셈은 정답을 고른다",
    (_n, { step, data }) => {
      const right = step.options[step.answer];
      for (const c of COUNT_CONCEPTS) {
        const picked = optionOf(data.scene, data.asked, c);
        expect(step.options).toContain(picked);
        if (c === data.concept) expect(picked, c).not.toBe(right);
        else expect(picked, c).toBe(right);
      }
    },
  );

  it("커리큘럼 「배울 것」의 갈래를 모두 묻고, 개념마다 문제가 둘 이상이다", () => {
    expect(new Set(QUIZZES.map((q) => q.data.asked.kind))).toEqual(
      new Set(Object.keys(COUNT_PROBLEMS)),
    );
    for (const c of COUNT_CONCEPTS)
      expect(
        QUIZZES.filter((q) => q.data.concept === c).length,
        c,
      ).toBeGreaterThanOrEqual(2);
    // 묻은 카드는 장수·점수 카드·공약 셋 모두에서, 기루다가 바뀌는 두 경우(♠·♣)를 모두 묻는다
    const of = (c: string) => QUIZZES.filter((q) => q.data.concept === c);
    expect(of("buried").map((q) => q.data.asked.kind)).toEqual([
      "suit",
      "points",
      "gap",
    ]);
    expect(of("swap").map((q) => q.data.game.goal[0])).toEqual(["S", "C"]);
  });
});

describe("지름길: 보기 겉모습만 보는 풀이", () => {
  // 화면(LessonPlayer)과 같은 셈으로 정한 보기 차례
  const orders = lessonQuizOrders(LESSONS).get("count") ?? [];
  const problems = (LESSON?.steps ?? []).flatMap((step, i) => {
    const order = orders[i];
    return step.kind === "quiz" && order
      ? [
          {
            options: order.map((o) => step.options[o] as string),
            answer: order.indexOf(step.answer),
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
      (step) => COUNT_STEP_DATA.get(step)?.asked.kind,
    );
    expect(asideShortcutFaults(groups)).toEqual([]);
  });

  it("장수 문제에서 순위만 보고 고르는 풀이는 3분의 1 넘게 틀린다", () => {
    const ranked = QUIZZES.filter((q) => q.step.ordered).map((q) => ({
      rank: q.step.answer,
      count: q.step.options.length,
    }));
    expect(ranked.length).toBeGreaterThanOrEqual(8);
    for (const h of rankShortcutHits(ranked))
      expect(guessMissesEnough(h.hits, h.total), `${h.name} ${h.hits}`).toBe(
        true,
      );
  });
});

describe("글", () => {
  it("설명·물음·풀이는 해요체 마침표 문장이다", () => {
    expect(LESSON).toBeDefined();
    // 단원 요약은 목록의 이름표라 문장이 아니다
    const texts = lessonTexts(LESSON ? [LESSON] : []).slice(1);
    expect(toneProblems(texts)).toEqual([]);
  });

  it("장수 풀이는 정답 장수로 끝나는 뺄셈이다", () => {
    for (const { step } of QUIZZES) {
      if (!step.ordered) continue;
      const [, sum, left] = /((?:\d+ − )+\d+) = (\d+)장/.exec(step.explain) ?? [
        "",
        "",
        "",
      ];
      const [first = 0, ...rest] = (sum ?? "").split(" − ").map(Number);
      expect(rest.reduce((n, x) => n - x, first)).toBe(Number(left));
      expect(`${left}장`).toBe(step.options[step.answer]);
    }
  });

  it("설명의 예시 판에서 공약까지 더 필요한 장수는 엔진 득점으로 구한 것과 같다", () => {
    expect(countOption(countValue(exampleLater(), { kind: "gap" }))).toBe(
      engineAnswer(EXAMPLE_LATER_GAME, { kind: "gap" }),
    );
  });

  it("내가 주공이 아닌 공약 문제는 턴에서 가져온 것만 묻고, 풀이에 묻은 점수 카드를 밝힌다", () => {
    const gaps = QUIZZES.filter((q) => q.data.asked.kind === "gap");
    const [asDeclarer, asOther] = [true, false].map((mine) =>
      gaps.filter(
        (q) => (replayGame(q.data.game).round.declarer === ME) === mine,
      ),
    );
    expect(asOther?.length).toBeGreaterThan(0);
    for (const { step } of asOther ?? []) {
      expect(step.question).toContain("턴에서 가져온 것만 세면");
      expect(step.explain).toContain("주공이 묻은 점수 카드가 있으면");
    }
    expect(asDeclarer?.length).toBeGreaterThan(0);
    for (const { step } of asDeclarer ?? [])
      expect(step.question).not.toContain("턴에서 가져온 것만 세면");
  });
});
