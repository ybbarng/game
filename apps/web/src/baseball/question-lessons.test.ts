// 숫자야구 중급 「좋은 질문은 고르게 나눈다」·「후보 밖의 수 묻기」(docs/60-curriculum-baseball.md 2절 중급, 3절 차례 2).
// 정답 판정·틀린 풀이·지름길·해설 숫자를 모두 엔진 답 묶음 `partitionOf`로 센다(answer-groups.ts·question-quality.ts).
// 문제 목록은 장면 고르기 bench(question-select.strength.ts)가 남긴 기록이라, 여기서는 그 기록이 지금 소스로 만든 것인지와
// 문제마다의 기준을 본다.
import {
  type Action,
  allNumbers,
  type Clue,
  candidatesFor,
  createBaseballScenario,
  PUZZLE_RULES,
  partitionOf,
  score,
} from "@game/baseball-engine";
import { describe, expect, it } from "vitest";

import { groupFaultsOf } from "@/tutorial/answer-slots";
import { hitChance } from "@/tutorial/option-shortcuts";

import { averageLeftOf, canHit, sumSquares } from "./answer-groups";
import { explainBaseball } from "./kit";
import RECORD from "./question-bench.json";
import { questionSourceCount, questionSourceHash } from "./question-hash-suite";
import { QUESTION_PROBLEMS } from "./question-problems";
import {
  bestQuestions,
  CRITERIA,
  type QuestionConcept,
  SHORTCUT_NAMES,
  type ShortcutInput,
  shortcutHits,
  shortcutOk,
  WITHOUT,
} from "./question-quality";
import {
  placedProblem,
  QUESTION_SELECT,
  questionSlots,
} from "./question-select-suite";
import { BASEBALL_LESSONS } from "./tutorial";
import {
  averageText,
  EVEN_EXPLAIN,
  EVEN_QUIZZES,
  OUTSIDE_EXPLAIN,
  OUTSIDE_QUIZZES,
  type QuestionQuiz,
} from "./tutorial-questions";

const RULES = PUZZLE_RULES;
const DIGITS = RULES.digits;
const ALL = allNumbers(RULES);
const plain = (text: string) => text.replaceAll("**", "");

const QUIZZES: readonly QuestionQuiz[] = [...EVEN_QUIZZES, ...OUTSIDE_QUIZZES];
const named = QUIZZES.map(
  (q) =>
    [
      `${q.problem.concept} ${q.problem.clues.map((c) => `${c.guess}:${c.strikes}S${c.balls}B`).join(" ")}`,
      q,
    ] as const,
);
const evens = named.filter(([, q]) => q.problem.concept === "even");
const outsides = named.filter(([, q]) => q.problem.concept === "outside");

/** 단원(배우기 단원 id)마다 넣은 문제와 개념 */
const UNITS: Record<
  string,
  { concept: QuestionConcept; quizzes: readonly QuestionQuiz[] }
> = {
  narrow: { concept: "even", quizzes: EVEN_QUIZZES },
  real: { concept: "outside", quizzes: OUTSIDE_QUIZZES },
};

const isCandidate = (q: QuestionQuiz, o: string) =>
  canHit(partitionOf(o, q.candidates), DIGITS);

/** 보기 가운데 후보인 것(화면 차례) */
const insideOf = (q: QuestionQuiz) =>
  q.problem.options.filter((o) => isCandidate(q, o));

const inputOf = (q: QuestionQuiz): ShortcutInput => ({
  options: q.problem.options,
  clues: q.problem.clues,
  candidates: q.candidates,
  digits: DIGITS,
});

describe("문제 기록", () => {
  it("기록은 지금 소스(엔진·컴퓨터·난수·셈·고르기·정답 자리 공용 셈·공용 지름길 정의 열네 파일)로 고른 것이다. 다르면 bench를 UPDATE=1로 다시 돌린다", () => {
    expect(questionSourceCount()).toBe(14);
    expect(RECORD.source).toBe(questionSourceHash());
  });

  it.each([
    ["even", EVEN_QUIZZES],
    ["outside", OUTSIDE_QUIZZES],
  ] as const)(
    "%s: 정답 화면 자리는 공용 셈(questionSlots)이 정한 자리이고, 고르고 차례 지름길에도 걸리지 않는다",
    (concept, quizzes) => {
      const slots = quizzes.map((q) => q.problem.answer);
      const counts = quizzes.map((q) => q.problem.options.length);
      expect(
        groupFaultsOf({
          name: concept,
          slots,
          counts,
          shown: quizzes.map((q) => [...q.problem.options]),
        }),
      ).toEqual([]);
      // 같은 셈으로 다시 정해도 같은 자리·같은 화면 차례가 나온다(들어온 보기 차례와 상관없다)
      expect(
        questionSlots(
          concept,
          quizzes.map((q) => q.problem),
        ),
      ).toEqual(slots);
      for (const q of quizzes) {
        expect(placedProblem(q.problem, q.problem.answer)).toEqual(q.problem);
        expect(q.quiz.placed).toBe(concept);
      }
    },
  );

  it("문제는 고르게 나눈다 15개, 후보 밖 10개이고, 장면은 판마다 하나, 앞선 질문 한~세 개, 남은 후보 5~10개다", () => {
    expect([EVEN_QUIZZES.length, OUTSIDE_QUIZZES.length]).toEqual([15, 10]);
    expect(QUESTION_SELECT.perConcept).toEqual({ even: 15, outside: 10 });
    expect(new Set(QUESTION_PROBLEMS.map((p) => p.game)).size).toBe(25);
    for (const q of QUIZZES) {
      expect(q.problem.clues.length).toBeGreaterThanOrEqual(1);
      expect(q.problem.clues.length).toBeLessThanOrEqual(3);
      expect(q.candidates.length).toBeGreaterThanOrEqual(5);
      expect(q.candidates.length).toBeLessThanOrEqual(10);
    }
  });
});

describe("정답: 평균 남는 후보가 가장 작은 보기, 다른 기준으로 견줘도 같다", () => {
  it.each(named)("%s", (_name, q) => {
    const { options, answer } = q.problem;
    const correct = options[answer] as string;
    const groups = options.map((o) => partitionOf(o, q.candidates));
    for (const criterion of Object.keys(
      CRITERIA,
    ) as (keyof typeof CRITERIA)[]) {
      const value = CRITERIA[criterion];
      const best = value(groups[answer] ?? []);
      for (const [i, g] of groups.entries())
        if (i !== answer)
          expect(value(g), `${criterion}: ${options[i]}`).toBeGreaterThan(best);
    }
    // 오답은 평균 남는 후보가 정답보다 20% 넘게 크다(2절 중급 머리말)
    for (const [i, g] of groups.entries())
      if (i !== answer)
        expect(sumSquares(g)).toBeGreaterThan(
          1.2 * sumSquares(groups[answer] ?? []),
        );
    // 정답은 모든 수 가운데 ③(평균 남는 후보)과 ④(고르게 나뉨)가 함께 가장 좋다고 하는 수다
    expect(bestQuestions(q.candidates, ALL, "expected")).toContain(correct);
    expect(bestQuestions(q.candidates, ALL, "spread")).toContain(correct);
  });

  it.each(named)(
    "%s: 맞히는 3S 묶음을 0개로 쳐도(바로 맞히는 덤을 쳐 줘도) 정답이 가장 작다",
    (_name, q) => {
      const { options, answer } = q.problem;
      const withBonus = options.map((o) =>
        partitionOf(o, q.candidates).reduce(
          (s, g) =>
            g.score.strikes === DIGITS
              ? s
              : s + g.numbers.length * g.numbers.length,
          0,
        ),
      );
      const best = withBonus[answer] as number;
      withBonus.forEach((v, i) => {
        if (i !== answer) expect(v, options[i]).toBeGreaterThan(best);
      });
    },
  );

  it.each(evens)(
    "%s: 정답은 남은 후보이고, 후보인 보기가 둘 넘게 있다",
    (_name, q) => {
      const correct = q.problem.options[q.problem.answer] as string;
      expect(isCandidate(q, correct)).toBe(true);
      expect(insideOf(q).length).toBeGreaterThanOrEqual(2);
    },
  );

  it("고르게 나눈다 문제: 정답의 후보 안 순위(작은 쪽부터)가 섞이고, 후보인 오답이 정답보다 큰 문제와 작은 문제가 모두 있다", () => {
    const ranks = new Map<string, number>();
    let larger = 0;
    let smaller = 0;
    for (const [, q] of evens) {
      const inside = [...insideOf(q)].sort();
      const correct = q.problem.options[q.problem.answer] as string;
      const key = `${inside.indexOf(correct) + 1}/${inside.length}`;
      ranks.set(key, (ranks.get(key) ?? 0) + 1);
      if (inside.some((o) => o > correct)) larger++;
      if (inside.some((o) => o < correct)) smaller++;
    }
    expect(Object.fromEntries(ranks)).toEqual({
      "1/2": 5,
      "2/2": 5,
      "1/3": 2,
      "2/3": 1,
      "3/3": 2,
    });
    expect([larger, smaller]).toEqual([8, 8]);
  });

  it.each(outsides)(
    "%s: 정답은 후보 밖의 수이고, 오답에 후보 가운데 가장 좋은 수(②)와 후보 밖의 수가 하나씩 있다",
    (_name, q) => {
      const { options, answer } = q.problem;
      expect(isCandidate(q, options[answer] as string)).toBe(false);
      const inside = insideOf(q);
      expect(inside).toHaveLength(1);
      expect(bestQuestions(q.candidates, q.candidates, "expected")).toContain(
        inside[0],
      );
    },
  );
});

describe("개념 짝: 문제는 가르치는 개념 하나 때문에 풀린다", () => {
  const chance = (q: QuestionQuiz, concept: QuestionConcept) =>
    hitChance(
      WITHOUT[concept](q.candidates, q.problem.options, DIGITS),
      q.problem.answer,
    );

  it.each(evens)(
    "%s: 「고르게 나눈다」만 모르는 풀이(후보 아무거나 찍기)로는 정답이 정해지지 않는다(맞힐 확률 1/2 이하)",
    (_name, q) => {
      expect(chance(q, "even")).toBeLessThanOrEqual(1 / 2);
    },
  );

  it.each(outsides)(
    "%s: 「후보 밖」만 모르는 풀이(후보 안에서만 고름)와 「고르게 나눈다」만 모르는 풀이 모두 틀린다",
    (_name, q) => {
      expect(chance(q, "outside")).toBe(0);
      expect(chance(q, "even")).toBe(0);
    },
  );

  it.each(evens)(
    "%s: 같은 중급의 다른 개념 「후보 밖」만 모르는 풀이로는 정답이 나온다",
    (_name, q) => {
      expect(WITHOUT.outside(q.candidates, q.problem.options, DIGITS)).toEqual([
        q.problem.answer,
      ]);
    },
  );

  it("개념만 모르는 풀이가 맞힐 기대값은 묶음 문제의 3분의 2보다 작다", () => {
    const sum = (list: typeof named, concept: QuestionConcept) =>
      list.reduce((s, [, q]) => s + chance(q, concept), 0);
    expect(sum(evens, "even")).toBeCloseTo(6.667, 2);
    expect(shortcutOk(sum(evens, "even"), evens.length)).toBe(true);
    expect(sum(outsides, "outside")).toBe(0);
  });

  it("단원마다 문제는 그 단원의 개념 하나만 가르친다", () => {
    for (const [id, unit] of Object.entries(UNITS)) {
      const lesson = BASEBALL_LESSONS.find((l) => l.id === id);
      const quizzes = new Set(unit.quizzes.map((q) => q.quiz));
      expect(lesson?.steps.filter((s) => quizzes.has(s as never))).toHaveLength(
        unit.quizzes.length,
      );
      expect(new Set(unit.quizzes.map((q) => q.problem.concept))).toEqual(
        new Set([unit.concept]),
      );
    }
  });
});

/** 예전 「고르게 나눈다」 목록(첫 PR). 오답 하나가 늘 정답보다 작은 후보였다 */
const OLD_EVEN: readonly {
  clues: Clue[];
  options: string[];
  answer: number;
}[] = (
  [
    ["568:01 641:02 426:10", "716 415 274", 0],
    ["398:00 756:10 246:01", "154 451 712", 1],
    ["487:00 621:01 592:02", "239 578 915", 2],
    ["987:10 367:00 912:11", "924 182 745", 0],
    ["439:10 536:00 719:11", "417 879 328", 1],
    ["586:01 367:00 415:02", "148 841 152", 2],
    ["853:10 473:00 659:11", "951 869 213", 0],
    ["145:00 973:10 928:01", "263 672 876", 1],
    ["853:01 628:02 287:10", "265 142 486", 2],
    ["645:10 735:11", "875 743 581", 0],
    ["561:00 234:10 738:01", "279 297 984", 1],
    ["954:01 418:00 639:02", "365 563 392", 2],
    ["269:00 371:10 481:01", "875 354 479", 0],
    ["149:00 267:10 253:01", "568 837 542", 1],
    ["528:01 483:01 876:10", "274 891 372", 2],
  ] as const
).map(([clues, options, answer]) => ({
  clues: clues.split(" ").map((c) => {
    const [guess, sb] = c.split(":") as [string, string];
    return { guess, strikes: Number(sb[0]), balls: Number(sb[1]) };
  }),
  options: options.split(" "),
  answer,
}));

describe("지름길: 어느 겉모습 풀이도 개념 묶음 문제의 3분의 2 넘게 맞히지 못한다(기대값)", () => {
  const hitsOf = (list: typeof named) =>
    shortcutHits(
      list.map(([, q]) => ({ input: inputOf(q), answer: q.problem.answer })),
    );

  it("지름길은 빼기 두 번까지와 고르기 열아홉 가지를 이은 2,755가지다", () => {
    expect(SHORTCUT_NAMES).toHaveLength(2755);
    expect(new Set(SHORTCUT_NAMES).size).toBe(2755);
  });

  // 정답 화면 자리를 공용 셈으로 정한 뒤(차례 규칙 없이 고르게) 화면 자리를 보는 지름길이 조금 세졌다(고르게 나눈다 7 → 8.5).
  // 섞기 2,000개 가운데 가장 센 지름길이 가장 덜 맞히는 자리를 고르자 7.5로 줄었다
  it.each([
    ["고르게 나눈다", evens, 7.5],
    ["후보 밖", outsides, 6],
  ] as const)(
    "%s: 모든 지름길이 기준 안이고, 가장 많이 맞힌 것은 %s개다",
    (_name, list, top) => {
      const hits = hitsOf(list);
      const over = [...hits].filter(([, h]) => !shortcutOk(h, list.length));
      expect(over).toEqual([]);
      expect(Math.max(...hits.values())).toBeCloseTo(top, 6);
    },
  );

  it("검토에서 짚은 지름길과 그 반대쪽(맞힌 수 기대값)", () => {
    const even = hitsOf(evens);
    const outside = hitsOf(outsides);
    const pick = (m: Map<string, number>, names: string[]) =>
      Object.fromEntries(names.map((n) => [n, m.get(n)]));
    expect(
      pick(even, [
        "후보가 아닌 수 빼기 → 가장 작은 수",
        "후보가 아닌 수 빼기 → 둘째로 작은 수",
        "후보가 아닌 수 빼기 → 가장 큰 수",
        "후보가 아닌 수 빼기 → 가장 작은 수 빼기 → 화면 첫 보기",
        "후보가 아닌 수 빼기 → 가장 작은 수 빼기 → 아무거나",
        "후보가 아닌 수 빼기 → 아무거나",
      ]),
    ).toEqual({
      "후보가 아닌 수 빼기 → 가장 작은 수": 7,
      "후보가 아닌 수 빼기 → 둘째로 작은 수": 6,
      "후보가 아닌 수 빼기 → 가장 큰 수": 7,
      "후보가 아닌 수 빼기 → 가장 작은 수 빼기 → 화면 첫 보기": 6,
      "후보가 아닌 수 빼기 → 가장 작은 수 빼기 → 아무거나": 6.5,
      "후보가 아닌 수 빼기 → 아무거나": 6.666666666666666,
    });
    expect(
      pick(outside, [
        "후보인 수 빼기 → 아무거나",
        "후보인 수 빼기 → 지운 숫자를 쓰는 수 빼기 → 아무거나",
        "후보인 수 빼기 → 지운 숫자를 쓰지 않는 수 빼기 → 아무거나",
        "후보가 아닌 수",
      ]),
    ).toEqual({
      "후보인 수 빼기 → 아무거나": 5,
      "후보인 수 빼기 → 지운 숫자를 쓰는 수 빼기 → 아무거나": 5.5,
      "후보인 수 빼기 → 지운 숫자를 쓰지 않는 수 빼기 → 아무거나": 4.5,
      "후보가 아닌 수": 5,
    });
  });

  it("지름길 셈은 예전 목록의 「후보 가운데 둘째로 작은 수」(15/15)를 잡는다", () => {
    const hits = shortcutHits(
      OLD_EVEN.map((p) => ({
        input: {
          options: p.options,
          clues: p.clues,
          candidates: candidatesFor(RULES, p.clues),
          digits: DIGITS,
        },
        answer: p.answer,
      })),
    );
    expect(
      hits.get("후보가 아닌 수 빼기 → 가장 작은 수 빼기 → 가장 작은 수"),
    ).toBe(15);
    expect(shortcutOk(15, 15)).toBe(false);
  });

  it("지름길 기준은 「맞힌 수 기대값 < 문제 수 × 2/3」이다(15문제면 10 미만, 10문제면 6.67 미만)", () => {
    expect([shortcutOk(9.99, 15), shortcutOk(10, 15)]).toEqual([true, false]);
    expect([shortcutOk(6.6, 10), shortcutOk(7, 10)]).toEqual([true, false]);
  });
});

/** 해설에서 보기 하나의 셈: 「**975**를 물으면 … (2×2 + 3×3) ÷ 10 = 약 2.4개예요.」 */
function shownSum(explain: string, option: string) {
  const m = plain(explain).match(
    new RegExp(
      `${option}[을를] 물으면 (.+?)로 나뉘어 평균 남는 후보가 \\(([^)]+)\\) ÷ (\\d+) = (약 )?([\\d.]+)개예요\\.`,
    ),
  );
  if (!m) throw new Error(`${option}: 해설에 셈이 없다`);
  const sizes = (m[2] as string).split(" + ").map((t) => {
    const [a, b] = t.split("×").map(Number);
    if (a !== b) throw new Error(`${t}: 같은 수를 곱하지 않았다`);
    return a as number;
  });
  return {
    sizes,
    total: Number(m[3]),
    rough: m[4] !== undefined,
    shown: Number(m[5]),
  };
}

describe("문제 글: 숫자는 모두 엔진 셈에서 온다", () => {
  it.each(named)(
    "%s: 질문의 단서·남은 후보와 그림이 장면과 같다",
    (_name, q) => {
      const { quiz, problem } = q;
      expect(q.candidates).toEqual(candidatesFor(RULES, problem.clues));
      const question = plain(quiz.question);
      for (const c of problem.clues) expect(question).toContain(c.guess);
      expect(question).toContain(
        `남은 후보는 ${q.candidates.join("·")}, ${q.candidates.length}개예요.`,
      );
      expect(quiz.options).toEqual(problem.options);
      expect(quiz.answer).toBe(problem.answer);
      const secret = quiz.scene?.secret as string;
      expect(q.candidates).toContain(secret);
      expect(quiz.scene?.guesses).toEqual(problem.clues.map((c) => c.guess));
      for (const c of problem.clues)
        expect(score(secret, c.guess)).toEqual({
          strikes: c.strikes,
          balls: c.balls,
        });
    },
  );

  it.each(named)(
    "%s: 해설의 보기마다 묶음 크기는 엔진 답 묶음이고, 글에 보인 숫자로 다시 셈해도 정답이 가장 작다",
    (_name, q) => {
      const { quiz, problem } = q;
      const shown = problem.options.map((o) => {
        const s = shownSum(quiz.explain, o);
        const groups = partitionOf(o, q.candidates);
        expect(s.sizes).toEqual(groups.map((g) => g.numbers.length));
        expect(s.total).toBe(q.candidates.length);
        // 학습자가 글의 크기로 다시 셈한 값
        const value = s.sizes.reduce((a, n) => a + n * n, 0) / s.total;
        expect(s.shown).toBe(Math.round(value * 10) / 10);
        expect(s.rough).toBe(Math.round(value * 10) !== value * 10);
        return s.shown;
      });
      const best = shown[problem.answer] as number;
      shown.forEach((v, i) => {
        if (i !== problem.answer) expect(v).toBeGreaterThan(best);
      });
    },
  );

  it.each(named)(
    "%s: 해설 끝은 정답을 짚고, 한 가지 찍기(가장 작은 수부터 등)를 기준으로 말하지 않는다",
    (_name, q) => {
      const { options, answer, concept } = q.problem;
      const explain = plain(q.quiz.explain);
      const correct = options[answer] as string;
      expect(explain).toMatch(new RegExp(`${correct}[은는] `));
      expect(explain).not.toMatch(/가장 작은 (수|후보)부터|숫자가 가장 작은/);
      if (concept === "even")
        expect(explain).toContain("후보를 하나 찍어 묻기보다");
      else
        expect(explain).toContain(
          `후보 가운데 평균 남는 후보가 가장 작은 ${insideOf(q)[0]}`,
        );
    },
  );
});

describe("다시 보기 해설과 같은 셈", () => {
  it.each(named)(
    "%s: 다시 보기 해설이 보기마다 보이는 평균 남는 후보는 단원 해설과 같은 값이다",
    (_name, q) => {
      const state = createBaseballScenario({
        rules: RULES,
        secret: q.candidates[0] as string,
        guesses: q.problem.clues.map((c) => c.guess),
      });
      for (const o of q.problem.options) {
        const action: Action = { type: "guess", guess: o };
        const review = explainBaseball(
          state,
          { seat: 0, action },
          null,
          0,
          () => "나",
        );
        const value = averageLeftOf(o, q.candidates);
        expect(review.reasons[0]).toContain(`평균 ${value.toFixed(1)}개`);
        expect(averageText(partitionOf(o, q.candidates))).toMatch(
          new RegExp(`${Math.round(value * 10) / 10}개$`),
        );
      }
    },
  );
});

describe("단원 설명: 어느 단원부터 열어도 셈하는 법이 있다", () => {
  const body = (step: typeof EVEN_EXPLAIN) =>
    plain(step.kind === "explain" ? step.body.join(" ") : "");

  it.each([
    ["narrow", EVEN_EXPLAIN],
    ["real", OUTSIDE_EXPLAIN],
  ] as const)(
    "%s 단원 설명에 답 묶음과 평균 남는 후보의 셈이 있다",
    (id, step) => {
      const text = body(step);
      expect(text).toContain(
        "남은 후보 하나하나를 비밀 수라고 치고, 물을 수에 나올 답이 같은 것끼리 모은 것을 답 묶음이라고 해요.",
      );
      expect(text).toContain(
        "묶음마다 묶음 크기 × 묶음 크기를 더해 묻기 전 남은 후보 수로 나눠요. 맞히는 3S도 1개짜리 묶음으로 똑같이 세요.",
      );
      expect(text).not.toMatch(/가장 작은 수부터/);
      const lesson = BASEBALL_LESSONS.find((l) => l.id === id);
      expect(lesson?.steps).toContain(step);
    },
  );

  it("처음 질문 123의 답 묶음과 평균 남는 후보는 1절 첫 질문 표 값이다(엔진 답 묶음으로 셈)", () => {
    const text = body(EVEN_EXPLAIN);
    expect(text).toContain(
      "처음에는 후보가 9 × 8 × 7 = 504개예요. 123을 물으면 아웃 120개·1B 180개·2B 54개·3B 2개·1S 90개·1S 1B 36개·1S 2B 3개·2S 18개·3S 1개로 나뉘어요.",
    );
    expect(text).toContain("평균 남는 후보는 약 118개예요.");
  });

  it("단원 안 문제 차례는 설명 → 문제다(정답 화면 자리는 지름길 시험의 화면 자리 고르기가 본다, 「실전」은 그 뒤에 「평균과 최악」)", () => {
    for (const [id, unit] of Object.entries(UNITS)) {
      const steps = BASEBALL_LESSONS.find((l) => l.id === id)?.steps ?? [];
      const explain = id === "narrow" ? EVEN_EXPLAIN : OUTSIDE_EXPLAIN;
      const at = steps.indexOf(explain);
      expect(at).toBeGreaterThan(0);
      if (id === "narrow")
        expect(at + unit.quizzes.length + 1).toBe(steps.length);
      expect(steps.slice(at, at + unit.quizzes.length + 1)).toEqual([
        explain,
        ...unit.quizzes.map((q) => q.quiz),
      ]);
    }
  });
});
