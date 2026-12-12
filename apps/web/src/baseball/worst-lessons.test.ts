// 숫자야구 고급 「평균과 최악」(docs/60-curriculum-baseball.md 2절 고급, 3절 차례 5).
// 정답·틀린 셈·해설 숫자는 worst-case.ts가 엔진 답 묶음 `partitionOf`로 센다. 이 시험은 `partitionOf`를 쓰지 않고 남은 후보
// 하나하나를 비밀 수로 두고 엔진 `score`로 답을 세어(같은 답끼리 모은 수) 다시 본다.
// 문제 목록은 장면 고르기 bench(worst-select.strength.ts)가 남긴 기록이라, 여기서는 그 기록이 지금 소스로 만든 것인지와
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

import { worstSourceCount, worstSourceHash } from "./question-hash-suite";
import { solveAll } from "./question-quality";
import { placedProblem } from "./question-select-suite";
import { BASEBALL_LESSONS } from "./tutorial";
import { AVERAGE_DEFINITION, GROUP_DEFINITION } from "./tutorial-questions";
import {
  EXAMPLE_SIZES,
  STRATEGY_FACTS,
  WORST_EXPLAIN,
  WORST_PROBLEMS,
  WORST_QUIZZES,
  type WorstQuiz,
  worstQuestionText,
} from "./tutorial-worst";
import { winShortcutHits } from "./win-chance";
import RECORD from "./worst-bench.json";
import {
  solveByCalc,
  solveWorst,
  WITHOUT,
  WORST_WRONG_CALCS,
  worstOptionFaults,
} from "./worst-case";
import {
  WORST_SELECT,
  worstOrder,
  worstShapeOf,
  worstSlots,
} from "./worst-select-suite";

const RULES = PUZZLE_RULES;
const DIGITS = RULES.digits;
const ALL = allNumbers(RULES);
const plain = (text: string) => text.replaceAll("**", "");

const named = WORST_QUIZZES.map(
  (q) =>
    [
      q.problem.clues
        .map((c) => `${c.guess}:${c.strikes}S${c.balls}B`)
        .join(" "),
      q,
    ] as const,
);
const correctOf = (q: WorstQuiz) =>
  q.problem.options[q.problem.answer] as string;

/* ───────── partitionOf를 쓰지 않고 센 값 ───────── */

/** 답마다 그 답이 나오는 남은 후보 수(엔진 `score`로 센다) */
function directSizes(guess: string, candidates: readonly string[]) {
  const sizes = new Map<string, number>();
  for (const s of candidates) {
    const a = score(s, guess);
    const key = `${a.strikes}-${a.balls}`;
    sizes.set(key, (sizes.get(key) ?? 0) + 1);
  }
  return [...sizes.values()];
}
const directLargest = (g: string, c: readonly string[]) =>
  Math.max(...directSizes(g, c));
const directKinds = (g: string, c: readonly string[]) =>
  directSizes(g, c).length;
const directSquares = (g: string, c: readonly string[]) =>
  directSizes(g, c).reduce((a, n) => a + n * n, 0);

/* ───────── 기록 ───────── */

describe("문제 기록", () => {
  it("기록은 지금 소스(엔진·컴퓨터·난수·셈·고르기·정답 자리 공용 셈·공용 지름길 정의·맞힐 확률 장면과 지름길 표, 열여덟 파일)로 고른 것이다. 다르면 bench를 UPDATE=1로 다시 돌린다", () => {
    expect(worstSourceCount()).toBe(18);
    expect(RECORD.source).toBe(worstSourceHash());
    expect(RECORD.count).toBe(WORST_SELECT.count);
  });

  it("문제는 여섯이고 판 번호 차례다. 판·모양(남은 후보 수와 보기마다 묶음 크기)은 겹치지 않는다", () => {
    expect(WORST_PROBLEMS).toHaveLength(6);
    expect(worstOrder(WORST_PROBLEMS)).toEqual(WORST_PROBLEMS);
    expect(new Set(WORST_PROBLEMS.map((p) => p.game)).size).toBe(6);
    expect(
      new Set(WORST_QUIZZES.map((q) => worstShapeOf(q.problem, q.candidates)))
        .size,
    ).toBe(6);
    for (const q of WORST_QUIZZES) {
      expect(q.problem.concept).toBe("worst");
      expect(q.problem.clues.length).toBeGreaterThanOrEqual(1);
      expect(q.problem.clues.length).toBeLessThanOrEqual(3);
      expect(q.candidates.length).toBeGreaterThanOrEqual(5);
      expect(q.candidates.length).toBeLessThanOrEqual(10);
      expect(q.problem.options).toHaveLength(3);
    }
  });

  it("정답 화면 자리는 공용 셈(worstSlots)이 정한 자리이고, 고르고 차례·화면 보기 지름길에도 걸리지 않는다", () => {
    const slots = WORST_PROBLEMS.map((p) => p.answer);
    expect(worstSlots(WORST_PROBLEMS)).toEqual(slots);
    expect(
      groupFaultsOf({
        name: "worst",
        slots,
        counts: WORST_PROBLEMS.map((p) => p.options.length),
        shown: WORST_PROBLEMS.map((p) => [...p.options]),
      }),
    ).toEqual([]);
    for (const q of WORST_QUIZZES) {
      expect(placedProblem(q.problem, q.problem.answer)).toEqual(q.problem);
      expect(q.quiz.placed).toBe("worst");
      expect(q.quiz.ordered).toBe(false);
    }
  });
});

/* ───────── 정답 ───────── */

describe("정답: 직접 센 가장 큰 묶음이 보기 가운데 가장 작은 하나", () => {
  it.each(named)("%s: 정답만 가장 큰 묶음이 가장 작다", (_name, q) => {
    const largest = q.problem.options.map((o) =>
      directLargest(o, q.candidates),
    );
    const best = largest[q.problem.answer] as number;
    largest.forEach((v, i) => {
      if (i !== q.problem.answer)
        expect(v, q.problem.options[i]).toBeGreaterThan(best);
    });
    expect(solveWorst(q.candidates, q.problem.options)).toEqual([
      q.problem.answer,
    ]);
  });

  it.each(named)(
    "%s: 정답은 평균 남는 후보가 보기 가운데 가장 작지 않다(평균과 최악이 다른 질문을 고른다)",
    (_name, q) => {
      const squares = q.problem.options.map((o) =>
        directSquares(o, q.candidates),
      );
      expect(squares[q.problem.answer]).toBeGreaterThan(Math.min(...squares));
    },
  );
});

/* ───────── 틀린 셈 ───────── */

describe("오답은 이름 붙은 틀린 셈에서만 나오고, 정답은 어느 틀린 셈에도 걸리지 않는다", () => {
  it.each(named)(
    "%s: 틀린 셈을 정답 포함 보기 셋 모두에 써도 정답을 고르지 않고, 오답은 모두 어느 틀린 셈이 고른 보기다",
    (_name, q) => {
      const { options } = q.problem;
      const correct = correctOf(q);
      const picks = WORST_WRONG_CALCS.map((c) => c.pick(q.candidates, options));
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
        worstOptionFaults(q.candidates, options, q.problem.answer),
      ).toEqual([]);
    },
  );

  it.each(named)(
    "%s: 틀린 셈이 고른 보기는 직접 센 값으로도 그 셈의 가장 좋은 보기다(평균은 제곱 합이 가장 작고, 묶음 수는 가장 많다)",
    (_name, q) => {
      const { options } = q.problem;
      const [average, groups] = WORST_WRONG_CALCS;
      const least = Math.min(
        ...options.map((o) => directSquares(o, q.candidates)),
      );
      expect(average?.pick(q.candidates, options)).toEqual(
        options.filter((o) => directSquares(o, q.candidates) === least),
      );
      const most = Math.max(
        ...options.map((o) => directKinds(o, q.candidates)),
      );
      expect(groups?.pick(q.candidates, options)).toEqual(
        options.filter((o) => directKinds(o, q.candidates) === most),
      );
    },
  );

  it.each(named)(
    "%s: 정답이 그대로 가장 작은 보기여도 틀린 셈이 정답을 고르면 걸린다(오답을 한 답으로만 몰리는 수로 바꾸면 두 셈이 정답을 고른다)",
    (_name, q) => {
      // 모든 후보가 한 답 묶음에 드는 수: 가장 큰 묶음·평균 남는 후보가 남은 후보 수만큼 크고 묶음은 하나뿐이다
      const flat = ALL.filter((o) => directKinds(o, q.candidates) === 1).slice(
        0,
        2,
      );
      expect(flat).toHaveLength(2);
      const options = [correctOf(q), ...flat];
      for (const f of flat)
        expect(directLargest(correctOf(q), q.candidates)).toBeLessThan(
          directLargest(f, q.candidates),
        );
      const faults = worstOptionFaults(q.candidates, options, 0);
      // 정답은 그대로 가장 작은 보기라 「가장 작은 보기」 확인은 걸리지 않고, 틀린 셈 확인만 걸린다
      expect(faults.some((f) => f.startsWith("가장 큰 묶음이"))).toBe(false);
      for (const c of WORST_WRONG_CALCS)
        expect(faults).toContain(`${c.name}: 정답을 골라요.`);
    },
  );
});

/* ───────── 개념 짝 ───────── */

describe("개념 짝: 문제는 「가장 큰 묶음」 때문에 풀린다", () => {
  it.each(named)(
    "%s: 가장 큰 묶음을 모르는 풀이(중급까지의 셈, 평균 남는 후보가 가장 작은 보기)는 틀린다",
    (_name, q) => {
      expect(
        hitChance(
          WITHOUT.worst(q.candidates, q.problem.options),
          q.problem.answer,
        ),
      ).toBe(0);
    },
  );

  it.each(named)(
    "%s: 틀린 셈 둘 가운데 어느 것으로 풀어도 틀린다",
    (_name, q) => {
      for (const c of WORST_WRONG_CALCS)
        expect(
          hitChance(
            solveByCalc(c)(q.candidates, q.problem.options),
            q.problem.answer,
          ),
          c.id,
        ).toBe(0);
    },
  );
});

/* ───────── 지름길 ───────── */

describe("지름길: 어느 겉모습 풀이도 여섯 문제의 3분의 2 넘게 맞히지 못한다(기대값, 단원 개념이 하나라 묶음 전체가 개념 묶음)", () => {
  const hits = winShortcutHits(
    WORST_QUIZZES.map((q) => ({
      input: {
        options: q.problem.options,
        clues: q.problem.clues,
        candidates: q.candidates,
        digits: DIGITS,
      },
      answer: q.problem.answer,
    })),
  );

  it("「맞힐 확률 키우기」와 같은 지름길 4,137가지 모두 기준(6문제의 3분의 2 미만) 안이고, 가장 많이 맞힌 것은 3개다", () => {
    expect(hits.size).toBe(4137);
    expect(
      [...hits].filter(([, h]) => !guessMissesEnough(h, WORST_QUIZZES.length)),
    ).toEqual([]);
    expect(Math.max(...hits.values())).toBeCloseTo(3, 6);
  });
});

/* ───────── 글 ───────── */

/** 해설에서 보기 하나의 셈: 「597을 물으면 1B 3개·아웃 2개로 나뉘어 가장 큰 묶음이 3개, 평균 남는 후보는 약 2.3개예요.」 */
function shownOption(explain: string, option: string) {
  const m = plain(explain).match(
    new RegExp(
      `${option}[을를] 물으면 (.+?)[으]?로 나뉘어 가장 큰 묶음이 (\\d+)개, 평균 남는 후보는 (약 )?([\\d.]+)개예요\\.`,
    ),
  );
  if (!m) throw new Error(`${option}: 해설에 셈이 없다`);
  return {
    sizes: (m[1] as string)
      .split("·")
      .map((t) => Number(t.match(/(\d+)개$/)?.[1])),
    largest: Number(m[2]),
    average: Number(m[4]),
  };
}

describe("문제 글: 숫자와 사실은 직접 센 값과 같다", () => {
  it.each(named)(
    "%s: 질문의 단서·남은 후보와 그림이 장면과 같다",
    (_name, q) => {
      const { quiz, problem } = q;
      expect(q.candidates).toEqual(candidatesFor(RULES, problem.clues));
      expect(quiz.question).toBe(worstQuestionText(problem, q.candidates));
      const question = plain(quiz.question);
      for (const c of problem.clues) expect(question).toContain(c.guess);
      expect(question).toContain(
        `남은 후보는 ${q.candidates.join("·")}, ${q.candidates.length}개예요.`,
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

  it.each(named)(
    "%s: 해설의 보기마다 묶음 크기·가장 큰 묶음·평균 남는 후보는 직접 센 값이고, 글의 숫자로 다시 견줘도 정답이 가장 작다",
    (_name, q) => {
      const n = q.candidates.length;
      const shown = q.problem.options.map((o) => {
        const s = shownOption(q.quiz.explain, o);
        expect([...s.sizes].sort()).toEqual(
          [...directSizes(o, q.candidates)].sort(),
        );
        expect(s.largest).toBe(directLargest(o, q.candidates));
        expect(s.largest).toBe(Math.max(...s.sizes));
        expect(s.average).toBe(
          Math.round((directSquares(o, q.candidates) * 10) / n) / 10,
        );
        return s.largest;
      });
      const best = shown[q.problem.answer] as number;
      shown.forEach((v, i) => {
        if (i !== q.problem.answer) expect(v).toBeGreaterThan(best);
      });
      expect(plain(q.quiz.explain)).toContain(
        `${correctOf(q)}의 가장 큰 묶음이 가장 작아요.`,
      );
    },
  );

  it.each(named)(
    "%s: 오답 풀이의 「운 나쁘면 k개」·「평균 남는 후보가 가장 작고(…개)」·「답 묶음이 m개로 가장 많지만」은 직접 센 값이다",
    (_name, q) => {
      const text = plain(q.quiz.explain);
      const n = q.candidates.length;
      const kinds = q.problem.options.map((o) => directKinds(o, q.candidates));
      const squares = q.problem.options.map((o) =>
        directSquares(o, q.candidates),
      );
      for (const o of q.problem.options) {
        if (o === correctOf(q)) continue;
        // 까닭이 같은 오답은 「247·375는 …」 한 문장으로 묶인다
        const m = text.match(
          new RegExp(
            `(?<!\\d)(?:\\d{3}·)*${o}(?:·\\d{3})*[은는] ((?:[^.]|\\d\\.\\d)*?), 운 나쁘면 (\\d+)개가 남아 ${correctOf(q)}보다 많아요\\.`,
          ),
        );
        expect(m, o).not.toBeNull();
        expect(Number(m?.[2])).toBe(directLargest(o, q.candidates));
        const why = m?.[1] ?? "";
        const g = why.match(/답 묶음[이도] (\d+)개로/);
        if (g) {
          expect(Number(g[1])).toBe(directKinds(o, q.candidates));
          expect(Number(g[1])).toBe(Math.max(...kinds));
        }
        const a = why.match(
          /평균 남는 후보가 가장 작[고지]만?\((약 )?([\d.]+)개\)/,
        );
        if (a) {
          expect(Number(a[2])).toBe(
            Math.round((directSquares(o, q.candidates) * 10) / n) / 10,
          );
          expect(directSquares(o, q.candidates)).toBe(Math.min(...squares));
        }
        expect(g !== null || a !== null, o).toBe(true);
      }
    },
  );
});

describe("단원 설명: 어느 단원부터 열어도 셈하는 법이 있다", () => {
  const body = plain(
    WORST_EXPLAIN.kind === "explain" ? WORST_EXPLAIN.body.join(" ") : "",
  );

  it("설명에 답 묶음·평균 남는 후보의 뜻과 셈, 가장 큰 묶음의 뜻이 있다", () => {
    expect(body).toContain(plain(GROUP_DEFINITION));
    expect(body).toContain(plain(AVERAGE_DEFINITION));
    expect(body).toContain("이 크기를 가장 큰 묶음이라고 해요.");
  });

  it("예의 두 질문: 묶음 크기 글과 평균·가장 큰 묶음은 크기로 센 값이고, 평균은 첫 질문이, 가장 큰 묶음은 둘째 질문이 작다", () => {
    const avg = (sizes: readonly number[]) =>
      sizes.reduce((a, n) => a + n * n, 0) / sizes.reduce((a, n) => a + n, 0);
    const { lumpy, even } = EXAMPLE_SIZES;
    expect(lumpy.reduce((a, n) => a + n, 0)).toBe(8);
    expect(even.reduce((a, n) => a + n, 0)).toBe(8);
    expect(avg(lumpy)).toBeLessThan(avg(even));
    expect(Math.max(...lumpy)).toBeGreaterThan(Math.max(...even));
    expect(body).toContain(
      `후보 8개를 3개·1개·1개·1개·1개·1개로 나누는 질문은 평균 남는 후보가 약 ${Math.round(avg(lumpy) * 10) / 10}개, 가장 큰 묶음이 3개예요.`,
    );
    expect(body).toContain(
      `2개·2개·2개·2개로 나누는 질문은 평균 남는 후보가 ${avg(even)}개로 더 크지만, 가장 큰 묶음은 2개로 더 작아요.`,
    );
  });

  it("물음 수: 세 자리·1~9 비밀 수 504개를 모두 풀어 잰 값(가장 작은 후보 차례 4.86번·8번, 평균 남는 후보 4.74번·6번)과 그 차이", () => {
    const smallest = solveAll(1, RULES);
    const average = solveAll(3, RULES);
    expect(STRATEGY_FACTS.smallest).toEqual(smallest);
    expect(STRATEGY_FACTS.average).toEqual(average);
    expect(body).toContain(
      `평균 ${smallest.mean}번, 가장 많이 ${smallest.max}번 걸려요.`,
    );
    expect(body).toContain(
      `평균 ${average.mean}번, 가장 많이 ${average.max}번이에요.`,
    );
    expect(body).toContain(
      `평균은 ${(Number(smallest.mean) - Number(average.mean)).toFixed(2)}번 차이지만 운 나쁜 비밀 수에서는 ${smallest.max - average.max}번 차이가 나요.`,
    );
  });

  it("「실전」 단원 끝이 설명 → 문제 여섯이다", () => {
    const steps = BASEBALL_LESSONS.find((l) => l.id === "real")?.steps ?? [];
    expect(steps.slice(-7)).toEqual([
      WORST_EXPLAIN,
      ...WORST_QUIZZES.map((q) => q.quiz),
    ]);
  });
});
