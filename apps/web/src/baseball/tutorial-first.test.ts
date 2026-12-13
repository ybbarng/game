// 숫자야구 중급 「첫 질문은 무엇이든 같다」(docs/60-curriculum-baseball.md 2절 중급).
// 단원 글은 고르는 숫자 × 갈 자리 × 남은 자리 채우기의 곱(tutorial-first.ts `firstFactors`)으로 센다. 이 시험은 그 곱을 쓰지 않고
// 수를 하나하나 늘어놓아 엔진 `score`로 센다. 틀린 셈(오개념)도 그 오개념대로 늘어놓아 따로 센다.
import {
  allNumbers,
  digitPool,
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
import { answerLabel, TWO_CLUE_EXPLAIN } from "./tutorial-answers";
import {
  EXAMPLE_TARGET,
  FIRST_EXPLAIN,
  FIRST_QUIZZES,
  FIRST_SLIPS,
  type FirstQuiz,
  type FirstRules,
  type FirstSlip,
  firstOptions,
  RENAMED_GUESS,
  solveFirst,
  TABLE_GUESS,
  TABLE_RULES,
} from "./tutorial-first";
import { EVEN_EXPLAIN } from "./tutorial-questions";

const plain = (text: string) => text.replaceAll("**", "");
const same = (a: Score, b: Score) =>
  a.strikes === b.strikes && a.balls === b.balls;
const countIn = (option: string) => Number(option.replace(/[,개]/g, ""));
const SLIPS = Object.keys(FIRST_SLIPS) as FirstSlip[];
const named = FIRST_QUIZZES.map(
  (q) =>
    [
      `${q.rules.digits}자리·${q.rules.zero ? "0~9" : "1~9"} ${q.guess}에 ${answerLabel(q.target)}`,
      q,
    ] as const,
);

/* ───────── 곱 셈을 쓰지 않고 늘어놓아 센 값 ───────── */

/** `pool`의 서로 다른 숫자로 된 `digits`자리 글자를 모두 늘어놓는다 */
function listed(pool: readonly string[], digits: number): string[] {
  let out = [""];
  for (let i = 0; i < digits; i++)
    out = out.flatMap((p) =>
      pool.filter((d) => !p.includes(d)).map((d) => p + d),
    );
  return out;
}

/** 물은 수에 답이 `target`인 비밀 수 수(맞는 셈) */
const direct = (rules: FirstRules, guess: string, target: Score) =>
  listed(digitPool(rules), rules.digits).filter((n) =>
    same(score(n, guess), target),
  ).length;

/**
 * 오개념대로 늘어놓아 센 값(볼은 하나까지). 비밀 수 글자와 「어느 숫자가 볼·스트라이크인지」 고른 것의 짝을 센다.
 * - pickNone: 맞은 숫자를 물은 수의 앞쪽 숫자로 정해 둔 것만 센다
 * - ballSpots: 볼인 숫자를 갈 수 있는 자리 가운데 가장 앞 한 곳에만 둔다
 * - ballAnywhere: 볼인 숫자를 원래 자리에도 둔다(스트라이크 자리만 뺀다)
 * - fillGuessed: 남은 자리에 답이 센 숫자만 빼고 물은 수의 다른 숫자도 둔다
 * - tableCopy: 세 자리·1~9에 123을 물었을 때의 값
 */
function directSlip(
  rules: FirstRules,
  guess: string,
  target: Score,
  slip: FirstSlip,
): number {
  if (slip === "tableCopy") return direct(TABLE_RULES, TABLE_GUESS, target);
  const { strikes: s, balls: b } = target;
  const digits = [...guess];
  let count = 0;
  for (const n of listed(digitPool(rules), rules.digits)) {
    // 맞은 숫자를 고르는 모든 길: 스트라이크 숫자 s개(제자리), 볼 숫자 b개(제자리 아님, 오개념이면 제자리도)
    const present = digits.filter((d) => n.includes(d));
    const strikeSets = subsets(
      digits.filter((d) => n.indexOf(d) === guess.indexOf(d)),
      s,
    );
    for (const strikes of strikeSets) {
      const ballChoices =
        b === 0
          ? [[] as string[]]
          : present
              .filter((d) => !strikes.includes(d))
              .filter(
                (d) =>
                  slip === "ballAnywhere" || n.indexOf(d) !== guess.indexOf(d),
              )
              .map((d) => [d]);
      for (const balls of ballChoices) {
        const matched = [...strikes, ...balls];
        // 나머지 물은 숫자는 비밀 수에 없다(오개념 fillGuessed는 있어도 된다)
        const others = present.filter((d) => !matched.includes(d));
        if (slip !== "fillGuessed" && others.length > 0) continue;
        if (slip === "pickNone") {
          // 맞은 숫자는 물은 수의 앞 s개가 스트라이크, 그다음 b개가 볼로 정해 둔 것만
          const fixed = digits.slice(0, s + b);
          if (matched.join("") !== fixed.join("")) continue;
        }
        if (slip === "ballSpots" && balls.length === 1) {
          const d = balls[0] as string;
          const spots = [...Array(rules.digits).keys()].filter(
            (i) =>
              i !== guess.indexOf(d) &&
              !strikes.some((t) => guess.indexOf(t) === i),
          );
          if (n.indexOf(d) !== spots[0]) continue;
        }
        count++;
      }
    }
  }
  return count;
}

function subsets<T>(items: readonly T[], k: number): T[][] {
  if (k === 0) return [[]];
  return items.flatMap((x, i) =>
    subsets(items.slice(i + 1), k - 1).map((rest) => [x, ...rest]),
  );
}

/** 그 장면에 닿는 오개념: 볼 둘은 볼이 있을 때, 표 옮기기는 표와 규칙이 다를 때(정답과 상관없이 정한다) */
const touches = (q: FirstQuiz, slip: FirstSlip) =>
  slip === "ballSpots" || slip === "ballAnywhere"
    ? q.target.balls > 0
    : slip === "tableCopy"
      ? q.rules.digits !== TABLE_RULES.digits ||
        q.rules.zero !== TABLE_RULES.zero
      : true;

describe("첫 질문 표: 늘어놓아 센 값과 같다", () => {
  it("세 자리·1~9에 123을 물으면 답마다 남는 후보는 1절 표 그대로다(504개를 늘어놓아 셈)", () => {
    const expected: [Score, number][] = [
      [{ strikes: 0, balls: 1 }, 180],
      [{ strikes: 0, balls: 0 }, 120],
      [{ strikes: 1, balls: 0 }, 90],
      [{ strikes: 0, balls: 2 }, 54],
      [{ strikes: 1, balls: 1 }, 36],
      [{ strikes: 2, balls: 0 }, 18],
      [{ strikes: 1, balls: 2 }, 3],
      [{ strikes: 0, balls: 3 }, 2],
      [{ strikes: 3, balls: 0 }, 1],
      [{ strikes: 2, balls: 1 }, 0],
    ];
    for (const [target, n] of expected)
      expect(
        direct(TABLE_RULES, TABLE_GUESS, target),
        answerLabel(target),
      ).toBe(n);
    const body = plain(
      FIRST_EXPLAIN.kind === "explain" ? FIRST_EXPLAIN.body.join(" ") : "",
    );
    for (const [target, n] of expected)
      if (n > 0 && target.strikes < 3)
        expect(body).toContain(`${answerLabel(target)} ${n}개`);
    expect(body).toContain("맞히는 3S는 1개예요");
    expect(body).toContain("2S 1B는 나오지 않아요");
    expect(body).toContain("후보 504개가");
  });

  it("세 자리·1~9와 세 자리·0~9는 어떤 수를 먼저 물어도 답마다 남는 후보 수가 같다(모든 첫 질문)", () => {
    for (const rules of [TABLE_RULES, { digits: 3, zero: true } as const]) {
      const all = allNumbers(rules);
      const key = (guess: string) => {
        const m = new Map<string, number>();
        for (const n of all) {
          const s = score(n, guess);
          const k = `${s.strikes}-${s.balls}`;
          m.set(k, (m.get(k) ?? 0) + 1);
        }
        return [...m].sort().join(",");
      };
      const first = key(all[0] as string);
      for (const g of all) expect(key(g), g).toBe(first);
    }
  });

  it("네 자리도 첫 질문의 숫자·자리를 바꿔도 같다(퀴즈의 수, 가장 작은 수, 0을 앞·가운데·뒤에 둔 수)", () => {
    for (const rules of [
      { digits: 4, zero: true } as const,
      { digits: 4, zero: false } as const,
    ]) {
      const all = allNumbers(rules);
      const key = (guess: string) => {
        const m = new Map<string, number>();
        for (const n of all) {
          const s = score(n, guess);
          const k = `${s.strikes}-${s.balls}`;
          m.set(k, (m.get(k) ?? 0) + 1);
        }
        return [...m].sort().join(",");
      };
      const guesses = rules.zero
        ? ["0123", "2690", "9876", "5038", "1407"]
        : ["1234", "2695", "9876", "5138"];
      const first = key(guesses[0] as string);
      for (const g of guesses) expect(key(g), g).toBe(first);
    }
  });

  it("설명의 다른 첫 질문(947)도 123과 답마다 남는 후보 수가 같다", () => {
    for (let s = 0; s <= 3; s++)
      for (let b = 0; s + b <= 3; b++)
        expect(
          direct(TABLE_RULES, RENAMED_GUESS, { strikes: s, balls: b }),
        ).toBe(direct(TABLE_RULES, TABLE_GUESS, { strikes: s, balls: b }));
  });

  it("설명의 곱 예(123에 1S 1B)는 늘어놓아 센 값이고, 마디가 스트라이크 숫자·볼 숫자·볼 자리·남은 자리 차례다", () => {
    const body = plain(
      FIRST_EXPLAIN.kind === "explain" ? FIRST_EXPLAIN.body.join(" ") : "",
    );
    const n = direct(TABLE_RULES, TABLE_GUESS, EXAMPLE_TARGET);
    expect(body).toContain(
      `스트라이크인 숫자 3가지 × 남은 숫자 가운데 볼인 숫자 2가지 × 볼이 갈 자리 1가지 × 남은 한 자리 6가지 = ${n}개예요`,
    );
  });

  it("설명의 「물은 수에 없는 숫자」 개수는 그 규칙의 쓰는 숫자에서 물은 숫자를 뺀 수다", () => {
    const body = plain(
      FIRST_EXPLAIN.kind === "explain" ? FIRST_EXPLAIN.body.join(" ") : "",
    );
    // 그 규칙의 가장 작은 수를 물었을 때 쓰는 숫자 가운데 그 수에 없는 숫자를 하나하나 센다
    const unused = (digits: 3 | 4, zero: boolean) => {
      const guess = allNumbers({ digits, zero })[0] as string;
      return digitPool({ zero }).filter((d) => !guess.includes(d)).length;
    };
    expect(body).toContain(
      `세 자리·1~9는 ${unused(3, false)}개인데, 세 자리·0~9는 ${unused(3, true)}개, 네 자리·0~9는 ${unused(4, true)}개`,
    );
    expect([unused(3, false), unused(3, true), unused(4, true)]).toEqual([
      6, 7, 6,
    ]);
  });
});

describe("오답은 이름 붙은 틀린 셈에서만 나오고, 정답은 어느 틀린 셈에도 걸리지 않는다", () => {
  it.each(named)(
    "%s: 정답 보기는 늘어놓아 센 수이고, 그 장면에 닿는 오개념 어느 것으로 세어도 그 값이 나오지 않는다",
    (_name, q) => {
      const right = direct(q.rules, q.guess, q.target);
      expect(countIn(q.quiz.options[q.quiz.answer] as string)).toBe(right);
      const applied = SLIPS.filter((s) => touches(q, s));
      expect(applied.length).toBeGreaterThanOrEqual(3);
      for (const slip of applied)
        expect(directSlip(q.rules, q.guess, q.target, slip), slip).not.toBe(
          right,
        );
      for (const slip of SLIPS.filter((s) => !touches(q, s)))
        expect(directSlip(q.rules, q.guess, q.target, slip), slip).toBe(right);
    },
  );

  it.each(named)(
    "%s: 오답 보기는 모두 어느 오개념으로 늘어놓아 센 값이고, 보기마다 적은 오개념 이름이 그 값을 낸다",
    (_name, q) => {
      const c = firstOptions(q.rules, q.guess, q.target);
      q.quiz.options.forEach((o, i) => {
        const v = countIn(o);
        const by = SLIPS.filter(
          (s) => directSlip(q.rules, q.guess, q.target, s) === v,
        );
        if (i === q.quiz.answer) expect(c.slips[i]).toEqual([]);
        else {
          expect(by.length, o).toBeGreaterThan(0);
          expect(c.slips[i]).toEqual(by);
        }
      });
      // 그 장면에 닿는 오개념은 모두 보기에 있다(값을 골라 빼지 않는다)
      const shown = new Set(q.quiz.options.map(countIn));
      for (const s of SLIPS.filter((s) => touches(q, s)))
        expect(shown.has(directSlip(q.rules, q.guess, q.target, s)), s).toBe(
          true,
        );
    },
  );
});

describe("개념 짝: 문제는 가르치는 개념 하나 때문에 풀린다", () => {
  it.each(named)(
    "%s: 맞게 푸는 풀이는 정답 하나를, 개념만 모르는 풀이(세 자리·1~9 표를 옮김)는 다른 보기 하나를 고른다",
    (_name, q) => {
      expect(solveFirst(q)).toEqual([q.quiz.answer]);
      const wrong = solveFirst(q, "first");
      expect(wrong).toHaveLength(1);
      expect(hitChance(wrong, q.quiz.answer)).toBe(0);
    },
  );

  it("단원 개념은 하나라 같은 단원의 다른 개념만 모르는 풀이는 없다. 퀴즈 둘 모두 그 개념이다", () => {
    expect(FIRST_QUIZZES.map((q) => q.concept)).toEqual(["first", "first"]);
  });
});

describe("같은 사실을 두 번 묻지 않는다", () => {
  it("퀴즈 둘은 규칙이 서로 다르고, 세 자리·1~9(설명 표와 「좋은 질문은 고르게 나눈다」 설명이 이미 보이는 값)가 아니다", () => {
    const keys = FIRST_QUIZZES.map((q) => `${q.rules.digits}${q.rules.zero}`);
    expect(new Set(keys).size).toBe(FIRST_QUIZZES.length);
    for (const q of FIRST_QUIZZES)
      expect(q.rules.digits === 3 && !q.rules.zero).toBe(false);
    // 설명의 곱 예와 같은 답 꼴이 아니다
    for (const q of FIRST_QUIZZES)
      expect(same(q.target, EXAMPLE_TARGET)).toBe(false);
    const even =
      EVEN_EXPLAIN.kind === "explain" ? EVEN_EXPLAIN.body.join(" ") : "";
    expect(even).toContain("123");
  });
});

describe("글: 해설의 숫자는 늘어놓아 센 값과 같다", () => {
  it.each(named)(
    "%s: 해설의 곱은 정답 값이고, 물은 수에 없는 숫자 수가 맞고, 틀린 보기마다 그 값을 낸 오개념 풀이가 있다",
    (_name, q) => {
      const text = plain(q.quiz.explain);
      const right = direct(q.rules, q.guess, q.target);
      const m = text.match(/그래서 (.+?) = ([\d,]+)개/);
      expect(m).not.toBeNull();
      const factors = (m?.[1] ?? "").match(/\d+/g)?.map(Number) ?? [];
      expect(factors.reduce((a, b) => a * b, 1)).toBe(right);
      expect(Number((m?.[2] ?? "").replaceAll(",", ""))).toBe(right);
      expect(text).toContain(
        `물은 수에 없는 숫자는 ${digitPool(q.rules).filter((d) => !q.guess.includes(d)).length}개예요`,
      );
      for (const o of q.quiz.options) {
        if (countIn(o) === right) continue;
        expect(text).toMatch(new RegExp(`${o}[은는] `));
      }
      expect(plain(q.quiz.question)).toContain(`첫 질문으로 ${q.guess}`);
    },
  );
});

describe("지름길: 퀴즈 두 묶음(화면 차례의 글 보기 지름길, 공용 optionShortcutHits)", () => {
  // 단원 글이 공용 셈(`answerSlotsBest`)으로 화면 차례를 정해 두었다(placed). 화면은 다시 섞지 않는다
  const orders = lessonQuizOrders(BASEBALL_LESSONS).get("narrow") ?? [];
  const lesson = BASEBALL_LESSONS.find((l) => l.id === "narrow");
  const shown = FIRST_QUIZZES.map((q) => ({
    options: q.quiz.options,
    answer: q.quiz.answer,
  }));
  const hits = optionShortcutHits(shown);

  it("둘 모두 단원 글이 공용 정답 자리 셈으로 차례를 정했고(placed 「first」, 화면이 다시 섞지 않음), 개수 보기는 작은 차례나 거꾸로다", () => {
    for (const q of FIRST_QUIZZES) {
      expect(q.quiz.placed).toBe("first");
      expect(orders[lesson?.steps.indexOf(q.quiz) ?? -1]).toBeNull();
      expect(q.quiz.ordered).toBe(true);
      const values = q.quiz.options.map(countIn);
      const up = [...values].sort((a, b) => a - b);
      expect([up, [...up].reverse()]).toContainEqual(values);
    }
  });

  // 이름 붙은 예외: 퀴즈가 둘이라 기준(둘 가운데 1.33 미만, 곧 한 문제까지)을 어느 보기 차례로도 지키지 못한다. 차례 있는 보기는
  // 원래 차례나 거꾸로뿐이라 네 가지 차례 모두에서 두 문제를 함께 맞히거나 한 문제와 반을 맞히는 지름길이 있다. 단원 글이 정한
  // 차례의 값이 가능한 차례 가운데 가장 낮은 값과 같은지 본다. 퀴즈를 늘릴 때 다시 본다(docs/map.json 할 일). 나아지면 이 시험이
  // 실패한다
  it("예외: 가능한 보기 차례 네 가지 가운데 가장 센 지름길이 가장 덜 맞히는 값은 1.5이고, 단원 글이 정한 화면 차례의 값도 1.5다", () => {
    let least = Number.POSITIVE_INFINITY;
    const choices = FIRST_QUIZZES.map(({ quiz: q }) => [
      { options: [...q.options], answer: q.answer },
      {
        options: [...q.options].reverse(),
        answer: q.options.length - 1 - q.answer,
      },
    ]);
    for (const a of choices[0] ?? [])
      for (const b of choices[1] ?? [])
        least = Math.min(
          least,
          Math.max(...optionShortcutHits([a, b]).values()),
        );
    expect(least).toBe(1.5);
    expect(guessMissesEnough(least, shown.length)).toBe(false);
    expect(Math.max(...hits.values())).toBe(least);
  });
});

describe("넣은 자리", () => {
  it("「후보 좁히기」 단원의 「답 두 개 겹쳐 읽기」 열두 문제 뒤, 「좋은 질문은 고르게 나눈다」 설명 앞이다", () => {
    const steps = BASEBALL_LESSONS.find((l) => l.id === "narrow")?.steps ?? [];
    const at = steps.indexOf(FIRST_EXPLAIN);
    expect(steps.indexOf(TWO_CLUE_EXPLAIN)).toBe(at - 13);
    expect(steps.slice(at, at + 4)).toEqual([
      FIRST_EXPLAIN,
      ...FIRST_QUIZZES.map((q) => q.quiz),
      EVEN_EXPLAIN,
    ]);
  });
});
