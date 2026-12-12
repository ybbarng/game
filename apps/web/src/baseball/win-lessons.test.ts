// 숫자야구 고급 「맞힐 확률 키우기」(docs/60-curriculum-baseball.md 2절 고급, 3절 차례 3).
// 정답·틀린 셈·지름길·해설 숫자는 win-chance.ts가 문서의 식(답 묶음 수 ÷ 남은 후보)으로 센다. 이 시험은 그 식을 쓰지 않고
// 남은 후보 하나하나를 비밀 수로 두고 따라가(엔진 `score`만 써서) 맞힐 확률을 직접 센 값으로 다시 본다.
// 문제 목록은 장면 고르기 bench(win-select.strength.ts)가 남긴 기록이라, 여기서는 그 기록이 지금 소스로 만든 것인지와
// 문제마다의 기준을 본다.
import {
  allNumbers,
  type Clue,
  candidatesFor,
  PUZZLE_RULES,
  score,
} from "@game/baseball-engine";
import { describe, expect, it } from "vitest";

import { groupFaultsOf } from "@/tutorial/answer-slots";
import { guessMissesEnough, hitChance } from "@/tutorial/option-shortcuts";

import { averageLeftOf } from "./answer-groups";
import { winSourceCount, winSourceHash } from "./question-hash-suite";
import { placedProblem } from "./question-select-suite";
import { BASEBALL_LESSONS } from "./tutorial";
import {
  AVERAGE_DEFINITION,
  EVEN_QUIZZES,
  GROUP_DEFINITION,
  OUTSIDE_QUIZZES,
} from "./tutorial-questions";
import {
  questionText,
  WIN_EXPLAIN,
  WIN_PROBLEMS,
  WIN_QUIZZES,
  type WinQuiz,
} from "./tutorial-win";
import RECORD from "./win-bench.json";
import {
  CHANCES_OF,
  type Chances,
  inQuestionText,
  solveByAverage,
  WIN_SHORTCUT_NAMES,
  WITHOUT,
  WRONG_CALCS,
  winCount,
  winOptionFaults,
  winShortcutHits,
} from "./win-chance";
import { shapeOf, WIN_SELECT, winOrder, winSlots } from "./win-select-suite";

const RULES = PUZZLE_RULES;
const DIGITS = RULES.digits;
const ALL = allNumbers(RULES);
const plain = (text: string) => text.replaceAll("**", "");

const named = WIN_QUIZZES.map(
  (q) =>
    [
      `${q.problem.concept} ${q.problem.clues.map((c) => `${c.guess}:${c.strikes}S${c.balls}B`).join(" ")}`,
      q,
    ] as const,
);
const ones = named.filter(([, q]) => q.problem.concept === "one");
const twos = named.filter(([, q]) => q.problem.concept === "two");
const chancesOf = (q: WinQuiz) => CHANCES_OF[q.problem.concept];
const correctOf = (q: WinQuiz) => q.problem.options[q.problem.answer] as string;

/* ───────── 식을 쓰지 않고 직접 센 값 ───────── */

const answerKey = (secret: string, guess: string) => {
  const s = score(secret, guess);
  return `${s.strikes}-${s.balls}`;
};
const solved = (secret: string, guess: string) =>
  score(secret, guess).strikes === DIGITS;

/**
 * 남은 후보 하나하나를 비밀 수로 두고 `guess`를 물어 맞히는 비밀 수의 수. 두 번 남으면 첫 답이 같은 비밀 수끼리 모아,
 * 그 답을 받았을 때 둘째로 물을 수를 모든 수(504개) 가운데 가장 많이 맞히는 것으로 고른다
 */
function directWins(
  guess: string,
  candidates: readonly string[],
  chances: Chances,
): number {
  const first = candidates.filter((s) => solved(s, guess)).length;
  if (chances === 1) return first;
  const byAnswer = new Map<string, string[]>();
  for (const s of candidates) {
    if (solved(s, guess)) continue;
    const k = answerKey(s, guess);
    byAnswer.set(k, [...(byAnswer.get(k) ?? []), s]);
  }
  let second = 0;
  for (const secrets of byAnswer.values())
    second += Math.max(
      ...ALL.map((x) => secrets.filter((s) => solved(s, x)).length),
    );
  return first + second;
}

/** 직접 센 답의 가짓수(3S 포함) */
const directAnswers = (guess: string, candidates: readonly string[]) =>
  new Set(candidates.map((s) => answerKey(s, guess))).size;

/* ───────── 기록 ───────── */

describe("문제 기록", () => {
  it("기록은 지금 소스(엔진·컴퓨터·난수·셈·고르기·정답 자리 공용 셈·공용 지름길 정의, 열여섯 파일)로 고른 것이다. 다르면 bench를 UPDATE=1로 다시 돌린다", () => {
    expect(winSourceCount()).toBe(16);
    expect(RECORD.source).toBe(winSourceHash());
    expect(RECORD.perConcept).toEqual(WIN_SELECT.perConcept);
  });

  it("문제는 한 번 남음 넷, 두 번 남음 넷이고 번갈아 놓인다. 판·모양(남은 후보 수와 보기마다 묶음 크기)은 겹치지 않는다", () => {
    expect(WIN_PROBLEMS.map((p) => p.concept)).toEqual([
      "one",
      "two",
      "one",
      "two",
      "one",
      "two",
      "one",
      "two",
    ]);
    expect(winOrder(WIN_PROBLEMS)).toEqual(WIN_PROBLEMS);
    expect(new Set(WIN_PROBLEMS.map((p) => p.game)).size).toBe(8);
    expect(
      new Set(WIN_QUIZZES.map((q) => shapeOf(q.problem, q.candidates))).size,
    ).toBe(8);
    for (const q of WIN_QUIZZES) {
      expect(q.problem.clues.length).toBeGreaterThanOrEqual(1);
      expect(q.problem.clues.length).toBeLessThanOrEqual(3);
      expect(q.candidates.length).toBeGreaterThanOrEqual(5);
      expect(q.candidates.length).toBeLessThanOrEqual(10);
      expect(q.problem.options).toHaveLength(3);
    }
  });

  it("정답 화면 자리는 공용 셈(winSlots)이 정한 자리이고, 고르고 차례·화면 보기 지름길에도 걸리지 않는다", () => {
    const slots = WIN_PROBLEMS.map((p) => p.answer);
    expect(winSlots(WIN_PROBLEMS)).toEqual(slots);
    expect(
      groupFaultsOf({
        name: "win",
        slots,
        counts: WIN_PROBLEMS.map((p) => p.options.length),
        shown: WIN_PROBLEMS.map((p) => [...p.options]),
      }),
    ).toEqual([]);
    for (const q of WIN_QUIZZES) {
      expect(placedProblem(q.problem, q.problem.answer)).toEqual(q.problem);
      expect(q.quiz.placed).toBe("win");
      expect(q.quiz.ordered).toBe(false);
    }
  });
});

/* ───────── 정답 ───────── */

describe("정답: 직접 센 맞힐 확률이 보기 가운데 가장 큰 하나", () => {
  it.each(named)(
    "%s: 문서의 식(답 묶음 수 ÷ 남은 후보)과 직접 센 값이 같고, 정답만 가장 크다",
    (_name, q) => {
      const chances = chancesOf(q);
      const wins = q.problem.options.map((o) =>
        directWins(o, q.candidates, chances),
      );
      const best = wins[q.problem.answer] as number;
      wins.forEach((w, i) => {
        if (i !== q.problem.answer)
          expect(w, q.problem.options[i]).toBeLessThan(best);
      });
      // 단원이 쓰는 식(win-chance.ts `winCount`)은 기회 수마다 직접 센 맞힌 수와 같다
      for (const o of q.problem.options)
        for (const k of [1, 2] as const)
          expect(winCount(o, q.candidates, k), `${o} ${k}번`).toBe(
            directWins(o, q.candidates, k),
          );
    },
  );

  it.each(ones)(
    "%s: 한 번 남음의 정답은 보기 가운데 하나뿐인 후보다",
    (_name, q) => {
      expect(q.problem.options.filter((o) => q.candidates.includes(o))).toEqual(
        [correctOf(q)],
      );
    },
  );

  it.each(twos)(
    "%s: 두 번 남음의 정답은 후보가 아니다(후보인 보기는 「한 번 남은 셈」이 고르는 오답)",
    (_name, q) => {
      expect(q.candidates).not.toContain(correctOf(q));
      expect(
        q.problem.options.some(
          (o) => o !== correctOf(q) && q.candidates.includes(o),
        ),
      ).toBe(true);
    },
  );
});

/* ───────── 틀린 셈 ───────── */

describe("오답은 이름 붙은 틀린 셈에서만 나오고, 정답은 어느 틀린 셈에도 걸리지 않는다", () => {
  it.each(named)(
    "%s: 틀린 셈을 정답 포함 보기 셋 모두에 써도 정답을 고르지 않고, 오답은 모두 어느 틀린 셈이 고른 보기다",
    (_name, q) => {
      const { options } = q.problem;
      const chances = chancesOf(q);
      const correct = correctOf(q);
      const picks = WRONG_CALCS.map((c) =>
        c.pick(q.candidates, options, chances),
      );
      for (const p of picks) {
        expect(p).not.toContain(correct);
        expect(p.length).toBeGreaterThan(0);
      }
      for (const o of options)
        if (o !== correct)
          expect(
            picks.some((p) => p.includes(o)),
            o,
          ).toBe(true);
      expect(
        winOptionFaults(q.candidates, options, q.problem.answer, chances),
      ).toEqual([]);
    },
  );

  it.each(named)(
    "%s: 「평균 남는 후보가 가장 작은 수」로 고른 오답은 직접 센 평균 남는 후보도 보기 가운데 가장 작다",
    (_name, q) => {
      const { options } = q.problem;
      const picked = (WRONG_CALCS[0] as (typeof WRONG_CALCS)[number]).pick(
        q.candidates,
        options,
        chancesOf(q),
      );
      // 평균 남는 후보 = Σ 답마다 (그 답이 나오는 비밀 수)² ÷ 남은 후보, 답은 엔진 `score`로 나눈다
      const direct = (o: string) => {
        const sizes = new Map<string, number>();
        for (const s of q.candidates)
          sizes.set(answerKey(s, o), (sizes.get(answerKey(s, o)) ?? 0) + 1);
        return [...sizes.values()].reduce((a, n) => a + n * n, 0);
      };
      const least = Math.min(...options.map(direct));
      expect(picked).toEqual(options.filter((o) => direct(o) === least));
    },
  );

  it.each(ones)(
    "%s: 정답이 그대로 가장 큰 보기여도 틀린 셈이 정답을 고르면 걸린다(오답을 한 답으로만 몰리는 수로 바꾸면 평균 셈이 정답을 고른다)",
    (_name, q) => {
      // 후보 밖이면서 모든 후보가 한 답 묶음에 드는 수: 평균 남는 후보가 남은 후보 수만큼 커서 평균 셈이 고르지 않는다
      const flat = ALL.filter(
        (o) =>
          !q.candidates.includes(o) && directAnswers(o, q.candidates) === 1,
      ).slice(0, 2);
      expect(flat).toHaveLength(2);
      const options = [correctOf(q), ...flat];
      expect(directWins(correctOf(q), q.candidates, 1)).toBeGreaterThan(
        directWins(flat[0] as string, q.candidates, 1),
      );
      const faults = winOptionFaults(q.candidates, options, 0, 1);
      // 정답은 그대로 가장 큰 보기라 「가장 큰 보기」 확인은 걸리지 않고, 틀린 셈 확인만 걸린다
      expect(faults.some((f) => f.startsWith("맞힐 확률이 가장 큰"))).toBe(
        false,
      );
      expect(faults).toContain(`${WRONG_CALCS[0]?.name}: 정답을 골라요.`);
    },
  );

  it.each(twos)(
    "%s: 두 번 남음에서 정답이 그대로 가장 큰 보기여도 「남은 기회를 바꿔 센 셈」(후보인지)이 정답을 고르면 걸린다",
    (_name, q) => {
      // 답 묶음이 가장 많은 후보를 정답 자리에, 한 답으로만 몰리는 후보 밖의 수 둘을 오답으로 둔다
      const byGroups = [...q.candidates].sort(
        (a, b) =>
          directAnswers(b, q.candidates) - directAnswers(a, q.candidates),
      );
      const best = byGroups[0] as string;
      const flat = ALL.filter(
        (o) =>
          !q.candidates.includes(o) && directAnswers(o, q.candidates) === 1,
      ).slice(0, 2);
      expect(flat).toHaveLength(2);
      const options = [best, ...flat];
      for (const f of flat)
        expect(directWins(best, q.candidates, 2)).toBeGreaterThan(
          directWins(f, q.candidates, 2),
        );
      const faults = winOptionFaults(q.candidates, options, 0, 2);
      expect(faults.some((f) => f.startsWith("맞힐 확률이 가장 큰"))).toBe(
        false,
      );
      expect(faults).toContain(`${WRONG_CALCS[1]?.name}: 정답을 골라요.`);
    },
  );
});

/* ───────── 개념 짝 ───────── */

describe("개념 짝: 문제는 가르치는 개념 하나 때문에 풀린다", () => {
  const chance = (
    q: WinQuiz,
    solver: (
      c: readonly string[],
      o: readonly string[],
      k: Chances,
    ) => number[],
  ) =>
    hitChance(
      solver(q.candidates, q.problem.options, chancesOf(q)),
      q.problem.answer,
    );

  it.each(named)(
    "%s: 중급까지만 아는 풀이(보기 가운데 평균 남는 후보가 가장 작은 수)로는 틀린다",
    (_name, q) => {
      expect(chance(q, solveByAverage)).toBe(0);
    },
  );

  it.each(ones)(
    "%s: 「한 번 남으면 후보만」만 모르는 풀이(늘 답 묶음 수로 셈)는 틀리고, 「두 번 남으면 답 묶음 수」만 모르는 풀이는 맞힌다",
    (_name, q) => {
      expect(chance(q, WITHOUT.one)).toBe(0);
      expect(WITHOUT.two(q.candidates, q.problem.options, 1)).toEqual([
        q.problem.answer,
      ]);
    },
  );

  it.each(twos)(
    "%s: 「두 번 남으면 답 묶음 수」만 모르는 풀이(늘 후보인지로 셈)는 틀리고, 「한 번 남으면 후보만」만 모르는 풀이는 맞힌다",
    (_name, q) => {
      expect(chance(q, WITHOUT.two)).toBe(0);
      expect(WITHOUT.one(q.candidates, q.problem.options, 2)).toEqual([
        q.problem.answer,
      ]);
    },
  );

  it("단원 안 문제는 모두 이 단원 개념 둘 가운데 하나이고, 둘 다 넷씩이다", () => {
    const lesson = BASEBALL_LESSONS.find((l) => l.id === "fair");
    const quizzes = new Set(WIN_QUIZZES.map((q) => q.quiz));
    expect(lesson?.steps.filter((s) => quizzes.has(s as never))).toHaveLength(
      8,
    );
    expect([ones.length, twos.length]).toEqual([4, 4]);
  });
});

/* ───────── 지름길 ───────── */

describe("지름길: 어느 겉모습 풀이도 묶음 여덟 문제의 3분의 2 넘게 맞히지 못한다(기대값)", () => {
  const hitsOf = (quizzes: readonly WinQuiz[]) =>
    winShortcutHits(
      quizzes.map((q) => ({
        input: {
          options: q.problem.options,
          clues: q.problem.clues,
          candidates: q.candidates,
          digits: DIGITS,
        },
        answer: q.problem.answer,
      })),
    );
  const hits = hitsOf(WIN_QUIZZES);

  // 한 번 남은 넷만의 묶음은 보지 않는다: 정답이 보기 가운데 하나뿐인 후보라 「후보인 수」가 늘 넷을 맞히고, 그것이
  // 그 개념의 정의다(2026-12-12 HQ 결정, 체스 룩 대 폰 「자르기 빼기」 선례)
  it("두 번 남은 넷만 묶어도 모든 지름길이 기준(4문제의 3분의 2 미만) 안이고, 가장 많이 맞힌 것은 2.5개다", () => {
    const two = hitsOf(twos.map(([, q]) => q));
    const over = [...two].filter(([, h]) => !guessMissesEnough(h, 4));
    expect(over).toEqual([]);
    expect(Math.max(...two.values())).toBeCloseTo(2.5, 6);
  });

  it("지름길은 중급 겉모습에 「문제 글에 나온 수」를 더해 빼기 두 번까지와 고르기 스물한 가지를 이은 4,137가지다", () => {
    expect(WIN_SHORTCUT_NAMES).toHaveLength(4137);
    expect(new Set(WIN_SHORTCUT_NAMES).size).toBe(4137);
    expect(WIN_SHORTCUT_NAMES).toContain("문제 글에 나온 수 빼기 → 아무거나");
  });

  it("여덟 문제 전체에서 모든 지름길이 기준 안이고, 가장 많이 맞힌 것은 4.5개다", () => {
    const over = [...hits].filter(([, h]) => !guessMissesEnough(h, 8));
    expect(over).toEqual([]);
    expect(Math.max(...hits.values())).toBeCloseTo(4.5, 6);
  });

  it("후보·문제 글에 나온 수로 고르거나 빼는 지름길(맞힌 수 기대값)", () => {
    const pick = (names: string[]) =>
      Object.fromEntries(names.map((n) => [n, hits.get(n)]));
    expect(
      pick([
        "후보인 수",
        "후보가 아닌 수",
        "문제 글에 나온 수",
        "문제 글에 나온 수 빼기 → 아무거나",
        "후보가 아닌 수 빼기 → 아무거나",
      ]),
    ).toEqual({
      "후보인 수": 4,
      "후보가 아닌 수": 2,
      "문제 글에 나온 수": 4,
      "문제 글에 나온 수 빼기 → 아무거나": 2,
      "후보가 아닌 수 빼기 → 아무거나": 4,
    });
  });

  it.each(named)(
    "%s: 「문제 글에 나온 수」는 실제 질문 글에 그 세 자리 수가 나온 보기다",
    (_name, q) => {
      const text = plain(q.quiz.question);
      const input = {
        options: q.problem.options,
        clues: q.problem.clues,
        candidates: q.candidates,
        digits: DIGITS,
      };
      for (const o of q.problem.options)
        expect(inQuestionText(input, o), o).toBe(
          new RegExp(`(^|[^\\d])${o}([^\\d]|$)`).test(text),
        );
    },
  );

  it("중급 두 묶음도 「문제 글에 나온 수」를 더한 지름길로 기준 안이다", () => {
    for (const quizzes of [EVEN_QUIZZES, OUTSIDE_QUIZZES]) {
      const mid = winShortcutHits(
        quizzes.map((q) => ({
          input: {
            options: q.problem.options,
            clues: q.problem.clues,
            candidates: q.candidates,
            digits: DIGITS,
          },
          answer: q.problem.answer,
        })),
      );
      expect(
        [...mid].filter(([, h]) => !guessMissesEnough(h, quizzes.length)),
      ).toEqual([]);
    }
  });
});

/* ───────── 글 ───────── */

/** 해설에서 보기 하나의 두 번 셈: 「597을 물으면 … 답 묶음이 5개, 두 번 안에 맞힐 확률은 5 ÷ 10이에요.」 */
function shownTwo(explain: string, option: string) {
  const m = plain(explain).match(
    new RegExp(
      `${option}[을를] 물으면 (.+?)[으]?로 나뉘어 답 묶음이 (\\d+)개, 두 번 안에 맞힐 확률은 (\\d+) ÷ (\\d+)(이에요|예요)\\.`,
    ),
  );
  if (!m) throw new Error(`${option}: 해설에 셈이 없다`);
  const sizes = (m[1] as string)
    .split("·")
    .map((t) => Number(t.match(/(\d+)개$/)?.[1]));
  return {
    sizes,
    groups: Number(m[2]),
    wins: Number(m[3]),
    total: Number(m[4]),
  };
}

/** 해설 속 「**x**는 평균 남는 후보가 2.6개로」의 값 */
function shownAverage(explain: string, option: string): number | null {
  const m = plain(explain).match(
    new RegExp(`${subjectOf(option)} 평균 남는 후보가 (약 )?([\\d.]+)개로`),
  );
  return m ? Number(m[2]) : null;
}

/** 문장 머리의 「856은」, 까닭이 같아 묶인 「856·841은」의 856·841(조사는 묶음 끝에) */
const subjectOf = (o: string) => `(?<!\\d)(?:\\d{3}·)*${o}(?:·\\d{3})*[은는]`;

/** 한 문장 안의 글자(마침표는 소수점 「2.1」만 넘는다) */
const IN_SENTENCE = "(?:[^.]|\\d\\.\\d)";

const roundedAverage = (o: string, q: WinQuiz) =>
  Math.round(averageLeftOf(o, q.candidates) * 10) / 10;

describe("문제 글: 숫자와 사실은 직접 센 값과 같다", () => {
  it.each(named)(
    "%s: 질문의 단서·남은 후보와 그림이 장면과 같고, 남은 기회를 밝힌다",
    (_name, q) => {
      const { quiz, problem } = q;
      expect(q.candidates).toEqual(candidatesFor(RULES, problem.clues));
      expect(quiz.question).toBe(questionText(problem, q.candidates));
      const question = plain(quiz.question);
      for (const c of problem.clues) expect(question).toContain(c.guess);
      expect(question).toContain(
        `남은 후보는 ${q.candidates.join("·")}, ${q.candidates.length}개예요.`,
      );
      expect(question).toContain(
        problem.concept === "one"
          ? "후공인 나에게 공정 규칙으로 한 번이 남았어요."
          : "후공인 나는 지금 한 번, 공정 규칙으로 한 번 더 물을 수 있어요.",
      );
      const secret = quiz.scene?.secret as string;
      expect(q.candidates).toContain(secret);
      expect(quiz.scene?.guesses).toEqual(problem.clues.map((c) => c.guess));
      for (const c of problem.clues as Clue[])
        expect(score(secret, c.guess)).toEqual({
          strikes: c.strikes,
          balls: c.balls,
        });
    },
  );

  it.each(ones)(
    "%s: 한 번 남음 해설의 1 ÷ 남은 후보, 하나뿐인 후보, 보기마다의 평균·답 묶음 수와 「가장」 말은 직접 센 값이다",
    (_name, q) => {
      const text = plain(q.quiz.explain);
      const n = q.candidates.length;
      const correct = correctOf(q);
      expect(text).toContain(
        `남은 후보 ${n}개 가운데 무엇을 물어도 맞힐 확률은 1 ÷ ${n}`,
      );
      expect(text).toContain(`보기 가운데 후보는 ${correct}뿐이에요.`);
      const { options } = q.problem;
      const averages = options.map((o) => averageLeftOf(o, q.candidates));
      const answers = options.map((o) => directAnswers(o, q.candidates));
      for (const o of options) {
        if (o === correct) continue;
        const shown = shownAverage(text, o);
        if (shown !== null) {
          expect(shown).toBe(roundedAverage(o, q));
          expect(averageLeftOf(o, q.candidates)).toBe(Math.min(...averages));
        }
        const g = text.match(
          new RegExp(
            `${subjectOf(o)} ${IN_SENTENCE}*?답 묶음[이도] (\\d+)개로 (보기 가운데 )?가장 많`,
          ),
        );
        if (g) {
          expect(Number(g[1])).toBe(directAnswers(o, q.candidates));
          expect(Number(g[1])).toBe(Math.max(...answers));
        }
        expect(shown !== null || g !== null, o).toBe(true);
        expect(text).toMatch(
          new RegExp(
            `${subjectOf(o)} ${IN_SENTENCE}*?후보가 아니라 지금은 맞힐 확률이 0이에요\\.`,
          ),
        );
      }
    },
  );

  it.each(twos)(
    "%s: 두 번 남음 해설의 보기마다 답 묶음 크기·수·확률은 직접 센 값이고, 글의 숫자로 다시 셈해도 정답이 가장 크다",
    (_name, q) => {
      const text = q.quiz.explain;
      const shown = q.problem.options.map((o) => {
        const s = shownTwo(text, o);
        const sizes = new Map<string, number>();
        for (const c of q.candidates)
          sizes.set(answerKey(c, o), (sizes.get(answerKey(c, o)) ?? 0) + 1);
        expect([...s.sizes].sort()).toEqual([...sizes.values()].sort());
        expect(s.groups).toBe(s.sizes.length);
        expect(s.wins).toBe(directWins(o, q.candidates, 2));
        expect(s.total).toBe(q.candidates.length);
        return s.wins;
      });
      const best = shown[q.problem.answer] as number;
      shown.forEach((v, i) => {
        if (i !== q.problem.answer) expect(v).toBeLessThan(best);
      });
    },
  );

  it.each(named)(
    "%s: 맺음 글의 「정답의 평균 남는 후보가 평균으로 고른 오답보다 크다」는 직접 센 값이다",
    (_name, q) => {
      const text = plain(q.quiz.explain);
      const correct = correctOf(q);
      const m = text.match(
        new RegExp(
          `${correct}[은는] 평균 남는 후보가 (약 )?([\\d.]+)개로 ([\\d·]+)보다 크지만`,
        ),
      );
      expect(m, "맺음 글").not.toBeNull();
      expect(Number(m?.[2])).toBe(roundedAverage(correct, q));
      for (const o of (m?.[3] ?? "").split("·"))
        expect(averageLeftOf(correct, q.candidates)).toBeGreaterThan(
          averageLeftOf(o, q.candidates),
        );
    },
  );
});

describe("단원 설명: 어느 단원부터 열어도 셈하는 법이 있다", () => {
  const body = plain(
    WIN_EXPLAIN.kind === "explain" ? WIN_EXPLAIN.body.join(" ") : "",
  );

  it("설명에 맞힐 확률의 뜻, 한 번·두 번 남았을 때의 셈, 답 묶음과 평균 남는 후보의 셈이 있다", () => {
    expect(body).toContain(
      "맞힐 확률을 따져요. 남은 기회 안에 비밀 수를 맞힐 가능성이에요.",
    );
    expect(body).toContain(
      "어느 후보를 물어도 맞힐 확률은 1 ÷ 남은 후보 수로 같고, 후보가 아닌 수는 0이에요.",
    );
    // 묶음 하나마다 (k ÷ 남은 후보) × (1 ÷ k)를 보이고, 3S는 「센다」로만 말한다(「뺀다」와 함께 쓰지 않는다)
    expect(body).toContain(
      "(k ÷ 남은 후보 수) × (1 ÷ k) = 1 ÷ 남은 후보 수예요.",
    );
    expect(body).toContain(
      "두 번 안에 맞힐 확률은 3S 묶음까지 센 답 묶음 수 ÷ 남은 후보 수예요.",
    );
    expect(body).not.toContain("3S를 뺀");
    expect(body).toContain(plain(GROUP_DEFINITION));
    expect(body).toContain(plain(AVERAGE_DEFINITION));
  });

  it("「비밀 수와 공정한 답」 단원 끝이 설명 → 문제 여덟 → 「고수와 한 판」 미션이다(공정 규칙을 알리는 단원)", () => {
    const steps = BASEBALL_LESSONS.find((l) => l.id === "fair")?.steps ?? [];
    expect(steps.slice(-10, -1)).toEqual([
      WIN_EXPLAIN,
      ...WIN_QUIZZES.map((q) => q.quiz),
    ]);
    const last = steps.at(-1);
    expect(last?.kind === "mission" && last.title).toBe("고수와 한 판");
  });
});
