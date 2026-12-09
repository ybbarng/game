// 숫자야구 중급 「좋은 질문은 고르게 나눈다」·「후보 밖의 수 묻기」(docs/60-curriculum-baseball.md 2절 중급, 3절 차례 2).
// 정답 판정·틀린 풀이·지름길·해설 숫자를 모두 엔진 답 묶음 `partitionOf`로 센다(question-quality.ts).
// 장면 목록은 장면 고르기 도구(question-select-suite.ts)가 다시 골라도 같아야 한다.
import {
  allNumbers,
  candidatesFor,
  PUZZLE_RULES,
  partitionOf,
  score,
} from "@game/baseball-engine";
import { describe, expect, it } from "vitest";

import { QUESTION_PROBLEMS } from "./question-problems";
import {
  bestQuestions,
  CRITERIA,
  canHit,
  type QuestionConcept,
  shortcutHits,
  shortcutOk,
  sumSquares,
  WITHOUT,
} from "./question-quality";
import { QUESTION_SELECT, selectProblems } from "./question-select-suite";
import { BASEBALL_LESSONS } from "./tutorial";
import {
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

describe("장면 고르기", () => {
  it("컴퓨터 세 단계가 둔 판에서 다시 고르면 문제 목록과 같다", () => {
    expect(selectProblems()).toEqual(QUESTION_PROBLEMS);
  });

  it("문제는 고르게 나눈다 15개, 후보 밖 10개이고 장면은 앞선 질문 한~세 개, 남은 후보 5~10개다", () => {
    expect(EVEN_QUIZZES).toHaveLength(QUESTION_SELECT.perConcept.even);
    expect(OUTSIDE_QUIZZES).toHaveLength(QUESTION_SELECT.perConcept.outside);
    expect([EVEN_QUIZZES.length, OUTSIDE_QUIZZES.length]).toEqual([15, 10]);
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

  it.each(named.filter(([, q]) => q.problem.concept === "even"))(
    "%s: 정답은 남은 후보이고, 정답보다 작은 오답 후보가 있다",
    (_name, q) => {
      const correct = q.problem.options[q.problem.answer] as string;
      expect(isCandidate(q, correct)).toBe(true);
      expect(
        q.problem.options.some((o) => o < correct && isCandidate(q, o)),
      ).toBe(true);
    },
  );

  it.each(named.filter(([, q]) => q.problem.concept === "outside"))(
    "%s: 정답은 후보 밖의 수이고, 오답에 남은 후보 가운데 가장 좋은 수(②)와 후보 밖의 수가 하나씩 있다",
    (_name, q) => {
      const { options, answer } = q.problem;
      expect(isCandidate(q, options[answer] as string)).toBe(false);
      const wrong = options.filter((_, i) => i !== answer);
      const inside = wrong.filter((o) => isCandidate(q, o));
      expect(inside).toHaveLength(1);
      expect(bestQuestions(q.candidates, q.candidates, "expected")).toContain(
        inside[0],
      );
    },
  );
});

describe("개념 짝: 문제는 가르치는 개념 하나 때문에 풀린다", () => {
  it.each(named)(
    "%s: 그 개념만 모르는 풀이로는 정답이 나오지 않는다",
    (_name, q) => {
      const { concept, options, answer } = q.problem;
      expect(WITHOUT[concept](q.candidates, options, DIGITS)).not.toBe(answer);
    },
  );

  it("단원마다 문제는 그 단원의 개념 하나만 가르친다(같은 단원에 다른 개념이 없다)", () => {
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

  it.each(named.filter(([, q]) => q.problem.concept === "even"))(
    "%s: 「후보 밖의 수 묻기」만 모르는 풀이(후보 안에서만 고름)로도 정답이 나온다",
    (_name, q) => {
      const { options, answer } = q.problem;
      expect(WITHOUT.outside(q.candidates, options, DIGITS)).toBe(answer);
    },
  );

  it.each(named.filter(([, q]) => q.problem.concept === "outside"))(
    "%s: 후보 밖 문제는 「고르게 나눈다」를 바탕으로 해서, 그것만 몰라도(후보 찍기) 틀린다",
    (_name, q) => {
      const { options, answer } = q.problem;
      expect(WITHOUT.even(q.candidates, options, DIGITS)).not.toBe(answer);
    },
  );
});

/** 개념 묶음의 지름길 입력 */
const shortcutInputs = (quizzes: readonly QuestionQuiz[]) =>
  quizzes.map((q) => ({
    input: {
      options: q.problem.options,
      clues: q.problem.clues,
      candidates: q.candidates,
      digits: DIGITS,
    },
    answer: q.problem.answer,
  }));

describe("지름길: 어느 겉모습 풀이도 개념 묶음 문제의 3분의 2 넘게 맞히지 못한다", () => {
  it("고르게 나눈다 15문제에서 지름길마다 맞힌 수", () => {
    const hits = shortcutHits(shortcutInputs(EVEN_QUIZZES));
    expect(Object.fromEntries(hits)).toEqual({
      "화면 첫 보기": 5,
      "화면 둘째 보기": 5,
      "화면 셋째 보기": 5,
      "가장 작은 수": 0,
      "가장 큰 수": 9,
      "가운데 크기의 수": 6,
      "후보인 수": 5,
      "후보가 아닌 수": 0,
      "후보 가운데 가장 작은 수": 0,
      "후보 가운데 가장 큰 수": 9,
      "후보가 아닌 수 가운데 가장 작은 수": 0,
      "후보가 아닌 수 가운데 가장 큰 수": 0,
      "앞 질문과 겹치는 숫자가 가장 적은 수": 4,
      "앞 질문과 겹치는 숫자가 가장 많은 수": 0,
      "앞 질문과 같은 자리 숫자가 가장 적은 수": 2,
      "앞 질문과 같은 자리 숫자가 가장 많은 수": 1,
      "지운 숫자를 쓰지 않는 수": 5,
      "지운 숫자를 쓰는 수": 1,
    });
    for (const [name, h] of hits)
      expect(shortcutOk(h, EVEN_QUIZZES.length), name).toBe(true);
  });

  it("후보 밖 10문제에서 지름길마다 맞힌 수", () => {
    const hits = shortcutHits(shortcutInputs(OUTSIDE_QUIZZES));
    expect(Object.fromEntries(hits)).toEqual({
      "화면 첫 보기": 4,
      "화면 둘째 보기": 3,
      "화면 셋째 보기": 3,
      "가장 작은 수": 1,
      "가장 큰 수": 5,
      "가운데 크기의 수": 4,
      "후보인 수": 0,
      "후보가 아닌 수": 4,
      "후보 가운데 가장 작은 수": 0,
      "후보 가운데 가장 큰 수": 0,
      "후보가 아닌 수 가운데 가장 작은 수": 5,
      "후보가 아닌 수 가운데 가장 큰 수": 5,
      "앞 질문과 겹치는 숫자가 가장 적은 수": 2,
      "앞 질문과 겹치는 숫자가 가장 많은 수": 0,
      "앞 질문과 같은 자리 숫자가 가장 적은 수": 3,
      "앞 질문과 같은 자리 숫자가 가장 많은 수": 0,
      "지운 숫자를 쓰지 않는 수": 5,
      "지운 숫자를 쓰는 수": 2,
    });
    for (const [name, h] of hits)
      expect(shortcutOk(h, OUTSIDE_QUIZZES.length), name).toBe(true);
  });

  it("지름길 기준은 「맞힌 수 < 문제 수 × 2/3」이다(15문제면 9개까지, 10문제면 6개까지)", () => {
    expect([shortcutOk(9, 15), shortcutOk(10, 15)]).toEqual([true, false]);
    expect([shortcutOk(6, 10), shortcutOk(7, 10)]).toEqual([true, false]);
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
    groups: m[1] as string,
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
    "%s: 해설 끝은 정답과, 그 개념만 모르는 풀이가 고르는 보기를 짚는다",
    (_name, q) => {
      const { options, answer, concept } = q.problem;
      const explain = plain(q.quiz.explain);
      const correct = options[answer] as string;
      const wrongPick = options[
        WITHOUT[concept](q.candidates, options, DIGITS)
      ] as string;
      expect(explain).toMatch(new RegExp(`${correct}[은는] `));
      expect(explain).toMatch(new RegExp(`${wrongPick}[을를] 묻는 것보다`));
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

  it.each(named)(
    "%s: 설명대로 맞히는 3S 묶음을 0개로 쳐도(바로 맞히는 덤을 쳐 줘도) 정답이 가장 작다",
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

  it("단원 안 문제 차례는 설명 → 문제, 정답 자리는 셋 모두 쓴다", () => {
    for (const [id, unit] of Object.entries(UNITS)) {
      const steps = BASEBALL_LESSONS.find((l) => l.id === id)?.steps ?? [];
      const explain = id === "narrow" ? EVEN_EXPLAIN : OUTSIDE_EXPLAIN;
      expect(steps.slice(-unit.quizzes.length - 1)).toEqual([
        explain,
        ...unit.quizzes.map((q) => q.quiz),
      ]);
      const at = new Set(unit.quizzes.map((q) => q.problem.answer));
      expect(at).toEqual(new Set([0, 1, 2]));
    }
  });
});
