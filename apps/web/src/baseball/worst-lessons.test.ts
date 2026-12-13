// 숫자야구 고급 「평균과 최악」(docs/60-curriculum-baseball.md 2절 고급, 3절 차례 4).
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
import {
  AVERAGE_DEFINITION,
  GROUP_DEFINITION,
  WHY_SQUARE,
} from "./tutorial-questions";
import { SCREEN_EXPLAIN } from "./tutorial-screen";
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
  WORST_CALC_SHORTCUTS,
  WORST_WRONG_CALCS,
  worstCalcChances,
  worstOptionFaults,
} from "./worst-case";
import {
  WORST_SELECT,
  WORST_SHORTCUT_NAMES,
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
      for (const p of picks) expect(p).not.toContain(correct);
      // 평균 셈(개념 짝)은 늘 오답을 고른다. 「후보인 수」는 보기에 후보가 없으면 아무것도 고르지 않는다
      expect(picks[0]?.length).toBeGreaterThan(0);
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
    "%s: 틀린 셈이 고른 보기는 직접 센 값으로도 그 셈의 가장 좋은 보기다(평균은 제곱 합이 가장 작고, 묶음 수는 가장 많고, 후보는 남은 후보인 보기)",
    (_name, q) => {
      const { options } = q.problem;
      const [average, groups, candidate] = WORST_WRONG_CALCS;
      // 후보인 보기는 그 수가 비밀 수일 때 3S가 나오는 보기다
      expect(candidate?.pick(q.candidates, options)).toEqual(
        options.filter((o) =>
          q.candidates.some((s) => score(s, o).strikes === DIGITS),
        ),
      );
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
    "%s: 정답이 그대로 가장 작은 보기여도 틀린 셈이 정답을 고르면 걸린다(오답을 한 답으로만 몰리는 수로 바꾸면 평균·묶음 수 셈이 정답을 고른다)",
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
      for (const c of WORST_WRONG_CALCS.filter((c) => c.id !== "candidate"))
        expect(faults).toContain(`${c.name}: 정답을 골라요.`);
    },
  );

  it.each(named)(
    "%s: 두 오답은 서로 다른 셈에서 나오거나 답 묶음 모양이 다르다",
    (_name, q) => {
      const { options } = q.problem;
      const wrongs = options.filter((o) => o !== correctOf(q));
      const calcsOf = (o: string) =>
        WORST_WRONG_CALCS.filter((c) =>
          c.pick(q.candidates, options).includes(o),
        )
          .map((c) => c.id)
          .join(",");
      const shape = (o: string) =>
        [...directSizes(o, q.candidates)].sort((a, b) => a - b).join(".");
      const [a, b] = wrongs as [string, string];
      expect(calcsOf(a) !== calcsOf(b) || shape(a) !== shape(b)).toBe(true);
    },
  );

  it("같은 셈·같은 모양의 두 오답을 넣으면 확인이 걸린다(정답 자리와 다른 틀린 셈 확인은 그대로)", () => {
    // 첫 문제의 정답에, 평균 남는 후보가 정답보다 작고 가장 큰 묶음은 더 크며 모양이 같은 후보 밖의 수 둘을 오답으로 둔다
    const q = WORST_QUIZZES[0] as WorstQuiz;
    const correct = correctOf(q);
    const shape = (o: string) =>
      [...directSizes(o, q.candidates)].sort((p, r) => p - r).join(".");
    const byShape = new Map<string, string[]>();
    for (const o of ALL)
      if (
        !q.candidates.includes(o) &&
        directSquares(o, q.candidates) < directSquares(correct, q.candidates) &&
        directLargest(o, q.candidates) > directLargest(correct, q.candidates)
      )
        byShape.set(shape(o), [...(byShape.get(shape(o)) ?? []), o]);
    const twin = [...byShape.values()]
      .find((os) => os.length >= 2)
      ?.slice(0, 2);
    expect(twin).toHaveLength(2);
    const faults = worstOptionFaults(
      q.candidates,
      [correct, ...(twin ?? [])],
      0,
    );
    expect(
      faults.some((f) =>
        f.endsWith("같은 셈에서 나온 같은 모양의 오답이에요."),
      ),
    ).toBe(true);
  });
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

  /** 셈 지름길(평균 셈의 반대, 묶음 수가 가장 적은 수)을 직접 센 값으로 고른 보기 */
  const calcPicks = (q: WorstQuiz) => {
    const { options } = q.problem;
    const squares = options.map((o) => directSquares(o, q.candidates));
    const kinds = options.map((o) => directKinds(o, q.candidates));
    return [
      options.filter((_, i) => squares[i] === Math.max(...squares)),
      options.filter((_, i) => kinds[i] === Math.min(...kinds)),
    ];
  };
  const calcHits = WORST_CALC_SHORTCUTS.map((_, k) =>
    WORST_QUIZZES.reduce((sum, q) => {
      const p = calcPicks(q)[k] as string[];
      return sum + (p.includes(correctOf(q)) ? 1 / p.length : 0);
    }, 0),
  );

  it("겉모습 지름길 4,137가지 모두 기준(6문제의 3분의 2 미만) 안이다", () => {
    expect(hits.size).toBe(4137);
    expect(
      [...hits].filter(([, h]) => !guessMissesEnough(h, WORST_QUIZZES.length)),
    ).toEqual([]);
  });

  it("셈 지름길 「평균 남는 후보가 가장 큰 보기」·「답 묶음이 가장 적은 보기」도 기준 안이고(직접 센 값), 그 보기가 오답인 문제가 섞여 있다", () => {
    for (const [k, s] of WORST_CALC_SHORTCUTS.entries()) {
      expect(guessMissesEnough(calcHits[k] as number, 6), s.name).toBe(true);
      const misses = WORST_QUIZZES.filter(
        (q) => !(calcPicks(q)[k] as string[]).includes(correctOf(q)),
      );
      expect(misses.length, s.name).toBeGreaterThanOrEqual(2);
      // 단원 셈(worst-case.ts)과 직접 센 값이 같다
      expect(
        WORST_QUIZZES.reduce(
          (sum, q) =>
            sum +
            (worstCalcChances(
              q.candidates,
              q.problem.options,
              q.problem.answer,
            )[k] as number),
          0,
        ),
      ).toBeCloseTo(calcHits[k] as number, 9);
    }
  });

  it("묶음 전체에서 가장 센 지름길 값(겉모습 4,137가지 + 셈 지름길 둘)", () => {
    expect(WORST_SHORTCUT_NAMES).toHaveLength(4139);
    const all = [...hits.values(), ...calcHits];
    expect(Math.max(...all)).toBeCloseTo(WORST_STRONGEST, 6);
  });
});

/** 묶음에서 가장 센 지름길이 맞힌 수(기대값). 장면 고르기 기록이 바뀌면 다시 적는다 */
const WORST_STRONGEST = 3;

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
    "%s: 오답 풀이의 「운 나쁘면 k개」·「평균 남는 후보가 …개로 가장 작고」·「답 묶음이 m개로 가장 많고」·「후보라서」는 직접 센 값이다",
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
            `(?<!\\d)(?:\\d{3}·)*${o}(?:·\\d{3})*[은는] ((?:[^.]|\\d\\.\\d|아요\\. )*?), 운 나쁘면 (\\d+)개가 남아 ${correctOf(q)}[을를] 물을 때보다 많아요\\.`,
          ),
        );
        expect(m, o).not.toBeNull();
        expect(Number(m?.[2])).toBe(directLargest(o, q.candidates));
        const why = m?.[1] ?? "";
        // 같은 셈이 함께 고른 보기는 「269와 함께」로 밝힌다(그 보기도 같은 값이다)
        const g = why.match(
          /답 묶음이 (\d+)개로 (?:([\d·]+)[와과] 함께 )?보기 가운데 가장 많/,
        );
        if (g?.[2])
          for (const other of g[2].split("·"))
            expect(directKinds(other, q.candidates)).toBe(Number(g[1]));
        if (g) {
          expect(Number(g[1])).toBe(directKinds(o, q.candidates));
          expect(Number(g[1])).toBe(Math.max(...kinds));
        }
        const a = why.match(
          /평균 남는 후보가 (약 )?([\d.]+)개로 (?:([\d·]+)[와과] 함께 )?보기 가운데 가장 작/,
        );
        if (a) {
          expect(Number(a[2])).toBe(
            Math.round((directSquares(o, q.candidates) * 10) / n) / 10,
          );
          expect(directSquares(o, q.candidates)).toBe(Math.min(...squares));
          for (const other of a[3]?.split("·") ?? [])
            expect(directSquares(other, q.candidates)).toBe(
              directSquares(o, q.candidates),
            );
        }
        // 값이 같은 다른 보기가 있으면 「…와 함께」로 밝힌다
        const tiedAvg = q.problem.options.filter(
          (x) =>
            x !== o &&
            directSquares(x, q.candidates) === directSquares(o, q.candidates),
        );
        if (a && tiedAvg.length > 0) expect(a[3]).toBe(tiedAvg.join("·"));
        const c = why.includes("후보라서 바로 맞힐 수도 있");
        if (c)
          expect(q.candidates.some((s) => score(s, o).strikes === DIGITS)).toBe(
            true,
          );
        expect(g !== null || a !== null || c, o).toBe(true);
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
    expect(body).toContain(
      "가장 큰 답 묶음의 크기를 짧게 가장 큰 묶음이라고 불러요.",
    );
    // 평균 남는 후보를 묶음 크기 × 묶음 크기로 세는 까닭도 함께 둔다
    expect(body).toContain(plain(WHY_SQUARE));
  });

  const avg = (sizes: readonly number[]) =>
    sizes.reduce((a, n) => a + n * n, 0) / sizes.reduce((a, n) => a + n, 0);
  const tenth = (x: number) => Math.round(x * 10) / 10;

  it("예의 첫 쌍: 묶음 크기 글과 평균·가장 큰 묶음은 크기로 센 값이고, 평균은 첫 질문이, 가장 큰 묶음은 둘째 질문이 작다(둘째 질문이 묶음이 적다)", () => {
    const { lumpy, even } = EXAMPLE_SIZES;
    for (const s of [lumpy, even]) expect(s.reduce((a, n) => a + n, 0)).toBe(8);
    expect(avg(lumpy)).toBeLessThan(avg(even));
    expect(Math.max(...lumpy)).toBeGreaterThan(Math.max(...even));
    expect(even.length).toBeLessThan(lumpy.length);
    expect(body).toContain(
      `후보 8개를 3개·1개·1개·1개·1개·1개로 나누는 질문은 평균 남는 후보가 약 ${tenth(avg(lumpy))}개로 작고 묶음도 ${lumpy.length}개로 많지만, 가장 큰 묶음이 3개예요.`,
    );
    expect(body).toContain(
      `2개·2개·2개·2개로 나누는 질문은 평균 남는 후보가 ${avg(even)}개로 더 크고 묶음도 ${even.length}개뿐이지만, 가장 큰 묶음은 2개로 더 작아요.`,
    );
  });

  it("예의 둘째 쌍: 묶음이 많고 평균이 작은 쪽이 가장 큰 묶음도 작다(첫 쌍과 반대라 「묶음이 적은 쪽」·「평균이 큰 쪽」 같은 한 규칙이 되지 않는다)", () => {
    const { split, heavy } = EXAMPLE_SIZES;
    for (const s of [split, heavy])
      expect(s.reduce((a, n) => a + n, 0)).toBe(8);
    expect(split.length).toBeGreaterThan(heavy.length);
    expect(avg(split)).toBeLessThan(avg(heavy));
    expect(Math.max(...split)).toBeLessThan(Math.max(...heavy));
    expect(body).toContain(
      `2개·2개·2개·1개·1개로 나누는 질문은 4개·2개·2개로 나누는 질문보다 묶음이 많고 평균 남는 후보도 약 ${tenth(avg(split))}개 대 ${avg(heavy)}개로 작은데, 가장 큰 묶음도 2개 대 4개로 더 작아요.`,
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
    // 근거(두 방법의 평균 차이와 가장 많이 걸린 횟수 차이)가 주장(평균보다 운 나쁠 때 차이가 크다)과 맞다
    const meanGap = Number(smallest.mean) - Number(average.mean);
    expect(smallest.max - average.max).toBeGreaterThan(meanGap);
    expect(body).toContain("평균보다 운 나쁠 때에서 차이가 더 크게 나요.");
    expect(body).toContain(
      `평균은 ${meanGap.toFixed(2)}번밖에 줄지 않지만, 가장 많이 걸리는 횟수는 ${smallest.max - average.max}번 줄어요.`,
    );
  });

  it("「실전」 단원에서 「후보 밖의 수 묻기」 뒤가 설명 → 문제 여섯이고, 그 뒤는 「남은 후보 화면 쓰기」 설명이다", () => {
    const steps = BASEBALL_LESSONS.find((l) => l.id === "real")?.steps ?? [];
    const at = steps.indexOf(WORST_EXPLAIN);
    expect(steps.slice(at, at + 8)).toEqual([
      WORST_EXPLAIN,
      ...WORST_QUIZZES.map((q) => q.quiz),
      SCREEN_EXPLAIN,
    ]);
  });
});
