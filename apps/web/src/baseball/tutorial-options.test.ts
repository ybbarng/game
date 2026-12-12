// 숫자야구 초급 「0을 쓰는 판과 네 자리」(docs/60-curriculum-baseball.md 2절 초급).
// 단원 글은 자리마다 가짓수를 곱하는 셈(tutorial-options.ts `countFactors`)으로 후보 수를 센다. 이 시험은 그 곱을 쓰지 않고
// 수를 하나하나 늘어놓아 세고, 답 가짓수는 비밀 수마다 엔진 `score`로 물어 센다.
import {
  allNumbers,
  isValidNumber,
  type Score,
  score,
} from "@game/baseball-engine";
import { describe, expect, it } from "vitest";

import { lessonQuizOrders } from "@/tutorial/answer-slots";
import {
  guessMissesEnough,
  hitChance,
  optionShortcutHits,
} from "@/tutorial/option-shortcuts";

import { BASEBALL_LESSONS } from "./tutorial";
import { answerLabel } from "./tutorial-answers";
import {
  ANSWER_GUESS,
  COUNT_SLIPS,
  type CountSlip,
  countFactors,
  countOptions,
  NONE_OPTION,
  OPTION_RULES,
  OPTIONS_EXPLAIN,
  OPTIONS_QUIZZES,
  type OptionsConcept,
  type OptionsQuiz,
  product,
  solveOptions,
  withComma,
} from "./tutorial-options";

const plain = (text: string) => text.replaceAll("**", "");

/* ───────── 곱 셈을 쓰지 않고 늘어놓아 센 값 ───────── */

/** `pool`의 숫자로 `digits`자리 글자를 모두 늘어놓는다(`distinct`면 같은 숫자를 다시 쓰지 않는다) */
function listed(pool: string, digits: number, distinct: boolean): string[] {
  let out = [""];
  for (let i = 0; i < digits; i++)
    out = out.flatMap((p) =>
      [...pool].filter((d) => !distinct || !p.includes(d)).map((d) => p + d),
    );
  return out;
}
const poolOf = (zero: boolean) => (zero ? "0123456789" : "123456789");

/** 오개념마다 늘어놓아 센 값(곱 셈과 따로). `first`가 있으면 그 숫자로 시작하는 것만 센다 */
function directCount(
  rules: { digits: number; zero: boolean },
  slip?: CountSlip,
  first?: string,
): number {
  const pool = poolOf(rules.zero);
  const list = (() => {
    switch (slip) {
      case undefined:
        return listed(pool, rules.digits, true);
      case "zeroLead":
        return listed(pool, rules.digits, true).filter(
          (n) => !n.startsWith("0"),
        );
      case "zeroSkip":
        return listed(poolOf(false), rules.digits, true);
      case "extraFull":
        // 앞 세 자리는 서로 다르게, 넷째부터는 모든 숫자를 다시 놓는다
        return rules.digits <= 3
          ? listed(pool, rules.digits, true)
          : listed(pool, 3, true).flatMap((p) =>
              listed(pool, rules.digits - 3, false).map((q) => p + q),
            );
      case "threeOnly":
        return listed(pool, 3, true);
      case "repeat":
        return listed(pool, rules.digits, false);
    }
  })();
  return list.filter((n) => first === undefined || n.startsWith(first)).length;
}

const SLIPS = Object.keys(COUNT_SLIPS) as CountSlip[];
const nameOf = (q: OptionsQuiz) =>
  `${q.concept}${q.first === undefined ? "" : ` ${q.first}로 시작`}`;
const countQuizzes = OPTIONS_QUIZZES.filter((q) => q.concept !== "answers");
const countNamed = countQuizzes.map((q) => [nameOf(q), q] as const);
const answersQuiz = OPTIONS_QUIZZES.find(
  (q) => q.concept === "answers",
) as OptionsQuiz;
const named = OPTIONS_QUIZZES.map((q) => [nameOf(q), q] as const);
const countIn = (option: string) => Number(option.replace(/[,개]/g, ""));

/** 네 자리 수 하나에 모든 비밀 수를 물었을 때 실제로 나오는 답 */
const seenAnswers = (() => {
  const seen = new Map<string, Score>();
  for (const secret of allNumbers(OPTION_RULES.answers)) {
    const s = score(secret, ANSWER_GUESS);
    seen.set(answerLabel(s), s);
  }
  return seen;
})();

describe("후보 수: 늘어놓아 센 값과 같다", () => {
  it("세 자리·1~9 504개, 세 자리·0~9 720개, 네 자리·1~9 3,024개, 네 자리·0~9 5,040개(곱 셈·엔진·늘어놓기가 같다)", () => {
    const cases = [
      [{ digits: 3, zero: false }, 504],
      [{ digits: 3, zero: true }, 720],
      [{ digits: 4, zero: false }, 3024],
      [{ digits: 4, zero: true }, 5040],
    ] as const;
    for (const [rules, n] of cases) {
      expect(directCount(rules)).toBe(n);
      expect(product(countFactors(rules))).toBe(n);
      expect(allNumbers(rules)).toHaveLength(n);
    }
  });

  it.each(SLIPS)(
    "오개념 「%s」의 곱 셈은 그 오개념대로 늘어놓아 센 값과 같다(퀴즈 넷의 규칙·첫째 자리 모두)",
    (slip) => {
      for (const q of countQuizzes)
        expect(product(countFactors(q.rules, slip, q.first)), nameOf(q)).toBe(
          directCount(q.rules, slip, q.first),
        );
    },
  );

  it("맨 앞 0: 0으로 시작하는 수도 엔진이 비밀 수로 받고, 1~9에서는 받지 않는다", () => {
    expect(isValidNumber("012", OPTION_RULES.zero)).toBe(true);
    expect(isValidNumber("0123", OPTION_RULES.answers)).toBe(true);
    expect(isValidNumber("012", { digits: 3, zero: false })).toBe(false);
    expect(
      allNumbers(OPTION_RULES.zero).filter((n) => n.startsWith("0")),
    ).toHaveLength(directCount(OPTION_RULES.zero, undefined, "0"));
  });
});

describe("오답은 이름 붙은 틀린 셈에서만 나오고, 정답은 어느 틀린 셈에도 걸리지 않는다", () => {
  /**
   * 그 규칙에 닿는 오개념(정답과 따로 정한다): 0에 대한 둘은 0을 쓰는 규칙에만, 늘어난 자리에 대한 둘은 네 자리에만 닿는다.
   * 닿지 않는 오개념은 그 규칙에서 맞는 셈과 같은 수를 늘어놓는다
   */
  const touches = (
    rules: { digits: number; zero: boolean },
    slip: CountSlip,
  ) =>
    slip === "zeroLead" || slip === "zeroSkip"
      ? rules.zero
      : slip === "extraFull" || slip === "threeOnly"
        ? rules.digits > 3
        : true;

  it.each(countNamed)(
    "%s: 정답 보기는 늘어놓아 센 수이고, 그 규칙에 닿는 오개념 어느 것으로 세어도 그 값이 나오지 않는다",
    (_name, q) => {
      const right = directCount(q.rules, undefined, q.first);
      expect(countIn(q.quiz.options[q.quiz.answer] as string)).toBe(right);
      const applied = SLIPS.filter((s) => touches(q.rules, s));
      expect(applied.length).toBeGreaterThanOrEqual(3);
      for (const slip of applied)
        expect(directCount(q.rules, slip, q.first), slip).not.toBe(right);
      for (const slip of SLIPS.filter((s) => !touches(q.rules, s)))
        expect(directCount(q.rules, slip, q.first), slip).toBe(right);
    },
  );

  it.each(countNamed)(
    "%s: 오답 보기는 모두 어느 오개념으로 늘어놓아 센 값이고, 보기마다 적은 오개념 이름이 그 값을 낸다",
    (_name, q) => {
      const c = countOptions(q.rules, q.first);
      q.quiz.options.forEach((o, i) => {
        const v = countIn(o);
        const by = SLIPS.filter((s) => directCount(q.rules, s, q.first) === v);
        if (i === q.quiz.answer) expect(c.slips[i]).toEqual([]);
        else {
          expect(by.length, o).toBeGreaterThan(0);
          expect(c.slips[i]).toEqual(by);
        }
      });
      // 그 규칙에 닿는 오개념은 모두 보기에 있다(값을 골라 빼지 않는다)
      const shown = new Set(q.quiz.options.map(countIn));
      for (const s of SLIPS.filter((s) => touches(q.rules, s)))
        expect(shown.has(directCount(q.rules, s, q.first)), s).toBe(true);
    },
  );

  it("나올 수 없는 답: 정답 보기만 모든 비밀 수에 물어도 나오지 않고, 오답 보기는 나오거나(2S 1B) 실제로 빠진 답이 있다(없음)", () => {
    const { options, answer } = answersQuiz.quiz;
    expect(options[answer]).toBe("3S 1B");
    expect(seenAnswers.has("3S 1B")).toBe(false);
    for (const o of options) {
      if (o === options[answer]) continue;
      if (o === NONE_OPTION) expect(seenAnswers.size).toBeLessThan(15);
      else expect(seenAnswers.has(o), o).toBe(true);
    }
  });
});

describe("개념 짝: 문제는 가르치는 개념 하나 때문에 풀린다", () => {
  const chance = (q: OptionsQuiz, without?: OptionsConcept) =>
    hitChance(solveOptions(q, without), q.quiz.answer);

  it.each(named)("%s: 맞게 푸는 풀이는 정답 하나를 고른다", (_name, q) => {
    expect(solveOptions(q)).toEqual([q.quiz.answer]);
  });

  it.each(named)(
    "%s: 이 개념만 모르는 풀이는 틀리고, 같은 단원의 다른 개념만 모르는 풀이는 맞힌다",
    (_name, q) => {
      expect(chance(q, q.concept)).toBe(0);
      expect(solveOptions(q, q.concept)).toHaveLength(1);
      for (const other of ["zero", "four", "answers"] as const)
        if (other !== q.concept)
          expect(solveOptions(q, other), other).toEqual([q.quiz.answer]);
    },
  );

  it("개념 셋: 0~9 둘, 네 자리 후보 수 둘, 나올 수 없는 답 하나", () => {
    expect(OPTIONS_QUIZZES.map(nameOf)).toEqual([
      "zero",
      "zero 0로 시작",
      "four",
      "four 9로 시작",
      "answers",
    ]);
  });
});

describe("지름길: 퀴즈 다섯 묶음(화면 차례의 글 보기 지름길, 공용 optionShortcutHits)", () => {
  const lesson = BASEBALL_LESSONS.find((l) => l.id === "out");
  const orders = lessonQuizOrders(BASEBALL_LESSONS).get("out") ?? [];
  /** 화면에 보이는 차례(공용 셈 `lessonQuizOrders`, 화면 `LessonPlayer`와 같다)의 보기와 정답 자리 */
  const shown = OPTIONS_QUIZZES.map((q) => {
    const order = orders[lesson?.steps.indexOf(q.quiz) ?? -1] as number[];
    return {
      options: order.map((k) => q.quiz.options[k] as string),
      answer: order.indexOf(q.quiz.answer),
    };
  });
  const hits = optionShortcutHits(shown);

  it("다섯 모두 단원 글이 차례를 정하지 않고(placed 없음) 공용 정답 자리 셈이 화면 차례를 정한다. 개수 보기는 차례 있는 보기다", () => {
    for (const q of OPTIONS_QUIZZES) expect(q.quiz.placed).toBeUndefined();
    for (const q of countQuizzes) {
      expect(q.quiz.ordered).toBe(true);
      const values = q.quiz.options.map(countIn);
      expect(values).toEqual([...values].sort((a, b) => a - b));
    }
    expect(answersQuiz.quiz.ordered).toBe(false);
    for (const s of shown) expect(s.answer).toBeGreaterThanOrEqual(0);
  });

  // 이름 붙은 예외: 퀴즈가 다섯이라 기준(다섯 가운데 3.33 미만)을 어느 보기 차례로도 지키지 못한다. 개수 퀴즈 넷의 정답이 모두
  // 보기 가운데쯤(가장 작거나 크지 않음)이고 「504개」가 세 퀴즈에 되풀이되어, 「수가 둘째로 작은 보기」(`num 2째로 작은`, 「3,024개」처럼 쉼표 든
  // 수도 제 크기로 읽는다) 같은 고르기가 넷을 맞힌다. 정답 자리는 단원 글이 정하지 않고(placed 없음) 공용 셈에 맡기며, 공용 셈이
  // 낸 차례의 값이 가능한 차례 가운데 가장 낮은 값과 같은지 본다. 퀴즈를 늘릴 때 다시 본다(docs/map.json 할 일). 나아지면 이
  // 시험이 실패한다
  it("예외: 가능한 보기 차례 아흔여섯 가지 가운데 가장 센 지름길이 가장 덜 맞히는 값은 4이고, 공용 셈이 낸 화면 차례의 값도 4다(「수가 둘째로 작은 보기」(num 2째로 작은) 4/5)", () => {
    const perms = (n: number): number[][] =>
      n === 1
        ? [[0]]
        : perms(n - 1).flatMap((p) =>
            Array.from({ length: n }, (_, at) => [
              ...p.slice(0, at),
              n - 1,
              ...p.slice(at),
            ]),
          );
    // 차례 있는 보기는 원래 차례나 거꾸로, 「나올 수 없는 답」은 여섯 차례 모두
    const choices = OPTIONS_QUIZZES.map(({ quiz: q }) =>
      q.ordered
        ? [
            { options: [...q.options], answer: q.answer },
            {
              options: [...q.options].reverse(),
              answer: q.options.length - 1 - q.answer,
            },
          ]
        : perms(q.options.length).map((p) => ({
            options: p.map((k) => q.options[k] as string),
            answer: p.indexOf(q.answer),
          })),
    );
    let least = Number.POSITIVE_INFINITY;
    let count = 0;
    const walk = (i: number, acc: { options: string[]; answer: number }[]) => {
      if (i === choices.length) {
        count++;
        least = Math.min(least, Math.max(...optionShortcutHits(acc).values()));
        return;
      }
      for (const c of choices[i] ?? []) walk(i + 1, [...acc, c]);
    };
    walk(0, []);
    expect(count).toBe(96);
    expect(least).toBe(4);
    expect(guessMissesEnough(least, shown.length)).toBe(false);
    expect(Math.max(...hits.values())).toBe(least);
    expect(hits.get("num 2째로 작은")).toBe(4);
  });
});

/* ───────── 글 ───────── */

describe("글: 숫자와 사실은 늘어놓아 센 값과 같다", () => {
  const body = plain(
    OPTIONS_EXPLAIN.kind === "explain" ? OPTIONS_EXPLAIN.body.join(" ") : "",
  );

  it("설명의 후보 수 두 셈과 맨 앞 0의 예", () => {
    expect(body).toContain(
      `9 × 8 × 7 = ${withComma(directCount({ digits: 3, zero: false }))}개`,
    );
    expect(body).toContain(
      `10 × 9 × 8 × 7 = ${withComma(directCount({ digits: 4, zero: true }))}개`,
    );
    const example = body.match(/예를 들어 (\d+)도 세 자리 비밀 수예요/)?.[1];
    expect(example?.startsWith("0")).toBe(true);
    expect(isValidNumber(example, OPTION_RULES.zero)).toBe(true);
  });

  it.each(countNamed)(
    "%s: 해설의 곱 셈은 늘어놓아 센 값이고, 틀린 보기마다 그 값을 낸 오개념 풀이가 있다",
    (_name, q) => {
      const text = plain(q.quiz.explain);
      const right = directCount(q.rules, undefined, q.first);
      const m = text.match(/그래서 ([\d × ]+) = ([\d,]+)개/);
      expect(m).not.toBeNull();
      const factors = (m?.[1] ?? "").split(" × ").map(Number);
      expect(factors.reduce((a, b) => a * b, 1)).toBe(right);
      expect(Number((m?.[2] ?? "").replaceAll(",", ""))).toBe(right);
      for (const o of q.quiz.options) {
        if (countIn(o) === right) continue;
        expect(text).toContain(`${o}는`);
      }
      // 「앞 세 자리 셈 n개에 넷째 자리 k가지를 곱해」의 n·k는 늘어놓아 센 앞 세 자리 수와 쓸 수 있는 숫자 수다
      const extra = text.match(
        /앞 세 자리 셈 ([\d,]+)개에 넷째 자리 (\d+)가지/,
      );
      if (q.rules.digits === 4) {
        expect(extra).not.toBeNull();
        expect(Number((extra?.[1] ?? "").replaceAll(",", ""))).toBe(
          directCount(q.rules, "threeOnly", q.first),
        );
        expect(Number(extra?.[2])).toBe(poolOf(q.rules.zero).length);
      }
    },
  );

  it("나올 수 없는 답 해설: 답 꼴 수·나올 수 있는 답 수·2S 1B 예는 비밀 수마다 물어 센 값이다", () => {
    const text = plain(answersQuiz.quiz.explain);
    let shapes = 0;
    for (let s = 0; s <= 4; s++) for (let b = 0; s + b <= 4; b++) shapes++;
    expect(text).toContain(`답 꼴은 ${shapes}가지`);
    expect(text).toContain(`나올 수 있는 답은 ${seenAnswers.size}가지예요.`);
    expect(seenAnswers.size).toBe(14);
    const example = text.match(
      /비밀 수가 (\d{4})일 때 (\d{4})[을를] 물으면 2S 1B예요/,
    );
    expect(example).not.toBeNull();
    expect(score(example?.[1] as string, example?.[2] as string)).toEqual({
      strikes: 2,
      balls: 1,
    });
  });

  it("「아웃으로 숫자 지우기」 단원 끝이 「답 아홉 가지」 다음 설명 → 퀴즈 다섯이다", () => {
    const steps = BASEBALL_LESSONS.find((l) => l.id === "out")?.steps ?? [];
    expect(steps.slice(-6)).toEqual([
      OPTIONS_EXPLAIN,
      ...OPTIONS_QUIZZES.map((q) => q.quiz),
    ]);
  });
});
