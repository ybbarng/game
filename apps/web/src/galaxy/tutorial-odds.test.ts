// 초급 「주사위 합」과 중급 「어디에 많이 멈추나」(docs/60-curriculum-galaxy.md 2절).
// 퀴즈 정답이 판정 함수(judgeSums·judgeWhere)의 답인지, 손으로 센 두 주사위 36가지와 같은지, 「이번 차례 안」 확률이
// 실제 엔진(stepWithDice)으로 굴린 길과 맞는지, 문제마다 가르치는 개념 하나만 모르는 풀이로는 답이 달라지는지,
// 글 속 숫자가 모두 대상 이름과 묶인 사실이고 다시 세면 같은지 본다.

import { landingRate } from "@game/galaxy-ai";
import {
  ASTEROID,
  COMET,
  OBSERVATORY,
  stepWithDice,
} from "@game/galaxy-engine";
import { describe, expect, it } from "vitest";

import { toneProblems } from "@/study/tone";

import { GALAXY_LESSONS } from "./tutorial";
import {
  bigger,
  judgeSums,
  judgeWhere,
  NEAR_SAME_OPTION,
  ODDS_EXPLAINS,
  type OddsFact,
  oddsFactText,
  SAME_OPTION,
  SUMS_CONCEPT_VARIANT,
  SUMS_LESSON,
  SUMS_PROBLEMS,
  type SumsConcept,
  type SumsProblem,
  squareName,
  sumsValue,
  WHERE_CONCEPT_VARIANT,
  WHERE_LESSON,
  WHERE_PROBLEMS,
  WHERE_RATE,
  type WhereConcept,
  type WhereProblem,
  whereValues,
} from "./tutorial-odds";
import {
  sceneFacts,
  sceneState,
  squareOfStar,
  TUTORIAL_BOARD,
} from "./tutorial-scene";

/* ───────────── 손으로 세는 두 주사위(엔진 코드를 쓰지 않는다) ───────────── */

const ROLLS: [number, number][] = [];
for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) ROLLS.push([a, b]);
const handWays = (sum: number) =>
  ROLLS.filter(([a, b]) => a + b === sum).length;
const handDoubles = ROLLS.filter(([a, b]) => a === b).length;
const ahead = (from: number, to: number) => (to - from + 32) % 32;

/** 손으로 센 정답 값 */
function handSums(p: SumsProblem): number {
  const ask = p.ask;
  switch (ask.kind) {
    case "ways":
      return handWays(ask.sum);
    case "compare": {
      const n = handWays(ahead(ask.from, ask.near));
      const f = handWays(ahead(ask.from, ask.far));
      return n > f ? 0 : f > n ? 1 : 2;
    }
    case "double":
      return handDoubles / 36;
    case "triple":
      return (handDoubles / 36) ** 3;
    case "turn":
      return Number.NaN;
  }
}

const eachSums = SUMS_PROBLEMS.map((p) => [p.id, p] as const);
const eachWhere = WHERE_PROBLEMS.map((p) => [p.id, p] as const);
const sumsRight = (p: SumsProblem) => {
  const { answer, values } = judgeSums(p.ask, p.wrong);
  return p.ask.kind === "compare" ? answer : values[answer];
};

/* ───────────── 「주사위 합」 ───────────── */

describe("「주사위 합」 판정과 셈", () => {
  it("여덟 문제가 「주사위 합」 퀴즈이고, 「지원금과 별빛 쌓임」 뒤·「어디에 많이 멈추나」 앞에 있다", () => {
    const ids = GALAXY_LESSONS.map((l) => l.id);
    expect(ids.slice(ids.indexOf("salary"), ids.indexOf("salary") + 3)).toEqual(
      ["salary", "sums", "where"],
    );
    expect(SUMS_PROBLEMS).toHaveLength(8);
    expect(SUMS_LESSON.steps.filter((s) => s.kind === "quiz")).toEqual(
      SUMS_PROBLEMS.map((p) => p.quiz),
    );
  });

  it.each(eachSums)(
    "%s: 퀴즈 정답은 판정 함수가 낸 것이고, 손으로 센 36가지와 같다",
    (_id, p) => {
      const { answer, values } = judgeSums(p.ask, p.wrong);
      expect(p.quiz.answer).toBe(answer);
      if (p.ask.kind === "compare") expect(p.quiz.options[2]).toBe(SAME_OPTION);
      else expect(p.quiz.options).toHaveLength(values.length);
      if (p.ask.kind !== "turn")
        expect(sumsRight(p)).toBeCloseTo(handSums(p), 12);
    },
  );

  it("「이번 차례 안」 확률: 손으로 따라간 더블 길과 같고, 엔진으로 굴린 길이 그 칸에 멈춘다", () => {
    const p = SUMS_PROBLEMS.find((x) => x.ask.kind === "turn") as SumsProblem;
    if (p.ask.kind !== "turn") throw new Error("이번 차례 문제가 아니다");
    const { from, to } = p.ask;
    const k = ahead(from, to);
    // 첫 굴림이 더블(d, d)이면 2d칸 간 뒤 남은 칸을 굴린다. 둘째도 더블이면 셋째(더블이면 소행성대라 닿지 못함)
    let hand = handWays(k) / 36;
    const paths: [number, number][][] = [[[6, 6]]];
    for (let d = 1; 2 * d < k; d++) {
      const rest = k - 2 * d;
      hand += (1 / 36) * (handWays(rest) / 36);
      for (const r of ROLLS) if (r[0] + r[1] === rest) paths.push([[d, d], r]);
      for (let e = 1; 2 * e < rest; e++) {
        const last = rest - 2 * e;
        const notDouble = ROLLS.filter(
          ([a, b]) => a + b === last && a !== b,
        ).length;
        hand += (1 / 36) * (1 / 36) * (notDouble / 36);
      }
    }
    expect(sumsRight(p)).toBeCloseTo(hand, 12);
    // 이 자리에서 첫 굴림 더블로 서는 칸은 별 칸뿐이라 공문·혜성이 끼지 않는다(그래서 손 셈이 판정과 같다)
    for (let d = 1; 2 * d < k; d++)
      expect(TUTORIAL_BOARD.squares[(from + 2 * d) % 32]?.kind).toBe("star");
    // 엔진: 더블 뒤 한 번 더 굴린 길이 실제로 그 칸에 멈춘다. 길의 별은 내 별로 두어(사기·입찰 없이) 바로 다시 굴린다
    const between = Array.from({ length: k }, (_, i) => (from + 1 + i) % 32);
    const start = sceneState({
      kind: "board",
      round: 6,
      positions: [from, 0],
      stars: between
        .filter((sq) => TUTORIAL_BOARD.squares[sq]?.kind === "star")
        .map((square) => ({ square, owner: 0 })),
    });
    for (const path of paths) {
      let state = start;
      for (const dice of path) {
        const rolled = stepWithDice(state, 0, dice);
        if (!rolled.ok) throw new Error(`${path.join(" → ")}: ${rolled.error}`);
        state = rolled.state;
      }
      expect(state.positions[0]).toBe(to);
    }
    expect(paths.length).toBeGreaterThan(1);
  });
});

describe("「주사위 합」 문제가 가르치는 개념 때문에 풀린다", () => {
  it.each(eachSums)(
    "%s: 그 개념만 모르는 풀이로는 정답이 나오지 않는다",
    (_id, p) => {
      const variant = SUMS_CONCEPT_VARIANT[p.concept];
      const right = judgeSums(p.ask, p.wrong);
      const wrong = judgeSums(p.ask, p.wrong, variant);
      expect(wrong.answer).not.toBe(right.answer);
      // 셈 문제는 그 풀이가 고를 값이 틀린 보기로 있다
      if (p.ask.kind !== "compare")
        expect(right.values).toContain(sumsValue(p.ask, variant));
    },
  );

  it("가르치는 개념 다섯을 모두 문제로 묻는다", () => {
    expect([...new Set(SUMS_PROBLEMS.map((p) => p.concept))].sort()).toEqual(
      (Object.keys(SUMS_CONCEPT_VARIANT) as SumsConcept[]).slice().sort(),
    );
  });

  it("단원의 중심 개념(합마다 길의 수가 다름)을 모르는 풀이는 문제의 절반 넘게 틀린다", () => {
    const misses = SUMS_PROBLEMS.filter(
      (p) =>
        judgeSums(p.ask, p.wrong, "uniform").answer !==
        judgeSums(p.ask, p.wrong).answer,
    ).length;
    expect(misses * 2).toBeGreaterThan(SUMS_PROBLEMS.length);
  });

  const compares = SUMS_PROBLEMS.filter((p) => p.ask.kind === "compare");
  const SHORTCUTS: Record<string, (p: SumsProblem) => number> = {
    "늘 가까운 별": () => 0,
    "늘 먼 별": () => 1,
    "늘 같아요": () => 2,
  };
  it.each(Object.keys(SHORTCUTS))(
    "어림짐작 「%s」은 견주는 문제를 3분의 1 넘게 틀린다",
    (name) => {
      const pick = SHORTCUTS[name] as (p: SumsProblem) => number;
      const misses = compares.filter((p) => pick(p) !== p.quiz.answer).length;
      expect(misses * 3).toBeGreaterThan(compares.length);
    },
  );

  it("정답 보기 자리가 한쪽으로 쏠리지 않는다(어느 자리도 절반을 넘지 않는다)", () => {
    for (const i of [0, 1, 2])
      expect(
        SUMS_PROBLEMS.filter((p) => p.quiz.answer === i).length * 2,
      ).toBeLessThanOrEqual(SUMS_PROBLEMS.length);
  });

  it.each(eachSums.filter(([, p]) => p.ask.kind !== "compare"))(
    "%s: 셈 문제 보기는 서로 20% 넘게 다르다",
    (_id, p) => {
      const { values } = judgeSums(p.ask, p.wrong);
      for (let i = 1; i < values.length; i++) {
        const a = values[i - 1] ?? 0;
        const b = values[i] ?? 0;
        expect(b - a).toBeGreaterThan(0.2 * b);
      }
    },
  );
});

/* ───────────── 「어디에 많이 멈추나」 ───────────── */

describe("「어디에 많이 멈추나」 판정과 셈", () => {
  it("다섯 문제가 「어디에 많이 멈추나」 퀴즈이고 「무엇을 살까」 바로 앞에 있다", () => {
    const ids = GALAXY_LESSONS.map((l) => l.id);
    expect(ids[ids.indexOf("where") + 1]).toBe("what");
    expect(WHERE_PROBLEMS).toHaveLength(5);
    expect(WHERE_LESSON.steps.filter((s) => s.kind === "quiz")).toEqual(
      WHERE_PROBLEMS.map((p) => p.quiz),
    );
  });

  it("멈추는 평균은 엔진 규칙으로 센 판 전체 평균(landingRate)을 소수 셋째 자리로 반올림한 값이다", () => {
    const rate = landingRate(TUTORIAL_BOARD);
    rate.forEach((r, sq) => {
      expect(WHERE_RATE[sq]).toBe(Math.round(r * 1000));
    });
  });

  it.each(eachWhere)(
    "%s: 퀴즈 정답은 판정 함수가 낸 것이고, 글에 보인 평균으로 손으로 견줘도 같다",
    (_id, p) => {
      expect(p.quiz.answer).toBe(judgeWhere(p.ask));
      expect(p.quiz.options[2]).toBe(NEAR_SAME_OPTION);
      const [x, y] = whereValues(p.ask);
      const lo = Math.min(x, y);
      const hand = Math.max(x, y) - lo <= 0.2 * lo ? 2 : x > y ? 0 : 1;
      expect(hand).toBe(p.quiz.answer);
    },
  );

  it("「이용료 평균」 문제의 이용료는 엔진 rentOf 값이고 손 셈(별 값의 20%, 10 단위 반올림)과 같다", () => {
    const p = WHERE_PROBLEMS.find(
      (x) => x.ask.kind === "income",
    ) as WhereProblem;
    if (p.ask.kind !== "income") throw new Error("이용료 문제가 아니다");
    const facts = sceneFacts(
      p.quiz.scene?.kind === "board" ? p.quiz.scene : { kind: "board" },
    );
    for (const id of [p.ask.a, p.ask.b]) {
      const value = TUTORIAL_BOARD.squares[squareOfStar(id)]?.star?.value ?? 0;
      const rent = p.facts.find((f) => f.kind === "rent" && f.target === id)
        ?.values[0];
      expect(rent).toBe(Math.round((value * 0.2) / 10) * 10);
      expect(facts.owners[squareOfStar(id)]).toBe(0);
    }
  });

  it("모퉁이 셋(소행성대·관측지·혜성)만 별 칸 평균보다 20% 넘게 많이 밟히고, 별 칸끼리와 우주국은 20% 안쪽이다", () => {
    const stars = TUTORIAL_BOARD.squares.flatMap((s) =>
      s.star ? [WHERE_RATE[s.index] ?? 0] : [],
    );
    const hi = Math.max(...stars);
    const lo = Math.min(...stars);
    const mean = stars.reduce((a, b) => a + b, 0) / stars.length;
    expect(bigger(hi, lo)).toBe(2);
    for (const corner of [ASTEROID, OBSERVATORY, COMET])
      expect(bigger(WHERE_RATE[corner] ?? 0, mean)).toBe(0);
    expect(bigger(WHERE_RATE[0] ?? 0, lo)).toBe(2);
    expect(bigger(WHERE_RATE[0] ?? 0, hi)).toBe(2);
  });
});

describe("「어디에 많이 멈추나」 문제가 가르치는 개념 때문에 풀린다", () => {
  it.each(eachWhere)(
    "%s: 그 개념만 모르는 풀이로는 정답이 나오지 않는다",
    (_id, p) => {
      expect(judgeWhere(p.ask, WHERE_CONCEPT_VARIANT[p.concept])).not.toBe(
        p.quiz.answer,
      );
    },
  );

  it("소행성대 문제는 「궤도 이탈」 하나만 가르친다: 세 번째 더블만 모르는 풀이로도 답이 그대로다", () => {
    const p = WHERE_PROBLEMS.find((x) => x.id === "asteroid") as WhereProblem;
    expect(p.concept).toBe("orbitCard");
    expect(judgeWhere(p.ask, "noTripleJail")).toBe(p.quiz.answer);
  });

  it("가르치는 개념 다섯을 모두 문제로 묻는다", () => {
    expect([...new Set(WHERE_PROBLEMS.map((p) => p.concept))].sort()).toEqual(
      (Object.keys(WHERE_CONCEPT_VARIANT) as WhereConcept[]).slice().sort(),
    );
  });

  it("단원의 중심 개념(모퉁이 셋만 많이 밟힘)을 모르는 풀이(모든 칸이 같다)는 문제의 절반 넘게 틀린다", () => {
    const misses = WHERE_PROBLEMS.filter(
      (p) => judgeWhere(p.ask, "uniform") !== p.quiz.answer,
    ).length;
    expect(misses * 2).toBeGreaterThan(WHERE_PROBLEMS.length);
  });

  const SHORTCUTS: Record<string, (p: WhereProblem) => number> = {
    "모퉁이 칸, 없으면 앞 보기": (p) =>
      p.ask.kind === "rate" &&
      [ASTEROID, OBSERVATORY, COMET, 0].includes(p.ask.b)
        ? 1
        : 0,
    "늘 거의 같아요": () => 2,
    "늘 앞 보기": () => 0,
  };
  it.each(Object.keys(SHORTCUTS))(
    "어림짐작 「%s」은 문제를 3분의 1 넘게 틀린다",
    (name) => {
      const pick = SHORTCUTS[name] as (p: WhereProblem) => number;
      const misses = WHERE_PROBLEMS.filter(
        (p) => pick(p) !== p.quiz.answer,
      ).length;
      expect(misses * 3).toBeGreaterThan(WHERE_PROBLEMS.length);
    },
  );

  it("정답 보기 자리가 한쪽으로 쏠리지 않는다(어느 자리도 절반을 넘지 않는다)", () => {
    for (const i of [0, 1, 2])
      expect(
        WHERE_PROBLEMS.filter((p) => p.quiz.answer === i).length * 2,
      ).toBeLessThanOrEqual(WHERE_PROBLEMS.length);
  });

  it.each(eachWhere)(
    "%s: 견주는 두 값은 「거의 같아요」 가름(20%)에서 넉넉히 떨어져 있다(반올림 하나로 답이 바뀌지 않는다)",
    (_id, p) => {
      const [x, y] = whereValues(p.ask);
      const ratio = Math.max(x, y) / Math.min(x, y);
      expect(Math.abs(ratio - 1.2)).toBeGreaterThan(0.02);
    },
  );
});

/* ───────────── 글 속 숫자 ───────────── */

/** 사실의 값을 따로 다시 센다(손 셈과 엔진 표) */
function recount(fact: OddsFact): number[] {
  const v = fact.values;
  switch (fact.kind) {
    case "outcomes":
      return [6, 36];
    case "sum":
      return [v[0] ?? 0];
    case "ways":
      return [v[0] ?? 0, handWays(v[0] ?? 0)];
    case "pairs":
      return [v[0] ?? 0];
    case "table":
      return Array.from({ length: 11 }, (_, i) => handWays(i + 2));
    case "ahead":
      return [v[0] ?? 0];
    case "fraction":
      return [v[0] ?? 0, 36];
    case "reduced": {
      const [n = 0, d = 0] = v;
      const g = (a: number, b: number): number => (b === 0 ? a : g(b, a % b));
      return [n, d, n / g(n, d), d / g(n, d)];
    }
    case "doubles":
      return [handDoubles];
    case "triple":
      return [36 / handDoubles, (36 / handDoubles) ** 3];
    case "percent":
      return [v[0] ?? 0];
    case "rate":
    case "rateShort":
    case "rateName":
      return [WHERE_RATE[Number(fact.target)] ?? 0];
    case "total":
      return [ROLLS.length];
    case "rateRange": {
      const stars = TUTORIAL_BOARD.squares.flatMap((s) =>
        s.star
          ? [Math.round((landingRate(TUTORIAL_BOARD)[s.index] ?? 0) * 1000)]
          : [],
      );
      return [Math.min(...stars), Math.max(...stars)];
    }
    case "more":
      return [v[0] ?? 0];
    case "same":
      return [20];
    case "rent": {
      const value =
        TUTORIAL_BOARD.squares[squareOfStar(fact.target)]?.star?.value ?? 0;
      return [Math.round((value * 0.2) / 10) * 10, value, 200];
    }
    case "income": {
      const value =
        TUTORIAL_BOARD.squares[squareOfStar(fact.target)]?.star?.value ?? 0;
      const rent = Math.round((value * 0.2) / 10) * 10;
      const rate = WHERE_RATE[squareOfStar(fact.target)] ?? 0;
      return [rent, rate, rent * rate];
    }
    case "rounding":
      return [10];
    case "rule":
      return [200];
    case "value":
      return [
        TUTORIAL_BOARD.squares[squareOfStar(fact.target)]?.star?.value ?? 0,
      ];
  }
}

function factProblems(facts: readonly OddsFact[]) {
  return facts.flatMap((fact) => {
    const text = oddsFactText(fact.kind, fact.target, recount(fact));
    return text === fact.text
      ? []
      : [`${fact.kind}: 「${fact.text}」 ≠ 「${text}」`];
  });
}

/** 글에 보인 사실끼리 이어지는지(셈 결과를 따로 셈해 본다) */
function shownProblems(facts: readonly OddsFact[]): string[] {
  const out: string[] = [];
  facts.forEach((m, i) => {
    if (m.kind !== "more") return;
    // 「약 n% 더」는 바로 앞에 보인 두 값(별 칸 범위, 두 이용료 평균, 또는 두 칸의 평균)으로 다시 센 값이다
    const pair: number[] = [];
    for (let k = i - 1; k >= 0 && pair.length < 2; k--) {
      const f = facts[k] as OddsFact;
      if (f.kind === "rateRange" && pair.length === 0) {
        pair.push(f.values[0] ?? 0, f.values[1] ?? 0);
      } else if (f.kind === "income") pair.push(f.values[2] ?? 0);
      else if (
        (f.kind === "rate" ||
          f.kind === "rateShort" ||
          f.kind === "rateName") &&
        !facts.slice(k + 1, i).some((x) => x.kind === "income")
      )
        pair.push(f.values[0] ?? 0);
    }
    const [x = 0, y = 0] = pair;
    const again = Math.round(
      (100 * (Math.max(x, y) - Math.min(x, y))) / Math.min(x, y),
    );
    if (again !== m.values[0]) out.push(`더 많은 몫 ${m.values[0]} ≠ ${again}`);
  });
  // 「첫 굴림만 + 더블 뒤에 더하는 몫 = 이번 차례 안」이 보인 퍼센트끼리 맞는다
  const percents = facts.filter((f) => f.kind === "percent");
  if (percents.length === 3) {
    const [a = 0, b = 0, c = 0] = percents.map((f) => f.values[0] ?? 0);
    if (a + b !== c) out.push(`퍼센트 ${a} + ${b} ≠ ${c}`);
  }
  // 분수 바로 뒤의 퍼센트는 그 분수를 셈한 값이다
  facts.forEach((f, i) => {
    const prev = facts[i - 1];
    if (f.kind !== "percent" || prev?.kind !== "fraction") return;
    const [n = 0, d = 1] = prev.values;
    if (Math.round((1000 * n) / d) !== f.values[0])
      out.push(`퍼센트 ${f.values[0]} ≠ ${n}/${d}`);
  });
  return out;
}

/** 사실 조각을 모두 지운 뒤 남은 숫자(정거장 「1단」은 낱말이라 뺀다) */
function strayNumbers(texts: readonly string[], facts: readonly OddsFact[]) {
  const pieces = [...new Set(facts.map((f) => f.text))].sort(
    (a, b) => b.length - a.length,
  );
  return texts.flatMap((t) => {
    let rest = t;
    for (const piece of pieces) rest = rest.split(piece).join("");
    return rest.replace(/1단/g, "").match(/\d[\d.,]*/g) ?? [];
  });
}

const allProblems: (SumsProblem | WhereProblem)[] = [
  ...SUMS_PROBLEMS,
  ...WHERE_PROBLEMS,
];

describe("글 속 숫자는 대상 이름과 묶인 사실이다", () => {
  it.each(allProblems.map((p) => [p.id, p] as const))(
    "%s: 사실마다 값을 따로 다시 세면 같은 글 조각이 나오고, 보인 값끼리 다시 셈해도 같다",
    (_id, p) => {
      expect(factProblems(p.facts)).toEqual([]);
      expect(shownProblems(p.facts)).toEqual([]);
    },
  );

  it.each(allProblems.map((p) => [p.id, p] as const))(
    "%s: 질문·해설에 사실 밖 숫자가 없다(셈 문제 보기는 판정 값)",
    (_id, p) => {
      expect(strayNumbers([p.quiz.question, p.quiz.explain], p.facts)).toEqual(
        [],
      );
    },
  );

  it.each(ODDS_EXPLAINS.map((e) => [e.step.title, e] as const))(
    "설명 「%s」: 숫자는 모두 사실이고 다시 세면 같다",
    (_title, e) => {
      expect(factProblems(e.facts)).toEqual([]);
      expect(shownProblems(e.facts)).toEqual([]);
      expect(strayNumbers(e.step.body, e.facts)).toEqual([]);
    },
  );

  it("두 사실의 값을 맞바꾸면 다시 센 값과 달라 잡힌다", () => {
    const p = WHERE_PROBLEMS.find((x) => x.id === "asteroid") as WhereProblem;
    const [i, j] = p.facts.flatMap((f, k) => (f.kind === "rate" ? [k] : []));
    const swapped = p.facts.map((f, k) => {
      const other = k === i ? p.facts[j ?? 0] : k === j ? p.facts[i ?? 0] : f;
      const values = other?.values ?? f.values;
      return { ...f, values, text: oddsFactText(f.kind, f.target, values) };
    });
    expect(factProblems(swapped)).toHaveLength(2);
  });

  it("글에 손으로 적은 숫자를 잡는다", () => {
    const p = SUMS_PROBLEMS.find((x) => x.id === "ways") as SumsProblem;
    expect(
      strayNumbers([`${p.quiz.explain} 합 8은 5가지예요.`], p.facts),
    ).toEqual(["8", "5"]);
  });

  it("보인 평균으로 다시 센 「더 많은 몫」이 글과 다르면 잡는다", () => {
    const p = WHERE_PROBLEMS.find(
      (x) => x.id === "observatory",
    ) as WhereProblem;
    const facts = p.facts.map((f) =>
      f.kind === "more" ? { ...f, values: [(f.values[0] ?? 0) + 10] } : f,
    );
    expect(shownProblems(facts)).toHaveLength(1);
  });
});

/* ───────────── 단원 하나만 보고 풀기 ───────────── */

const textOf = (lesson: "sums" | "where") =>
  ODDS_EXPLAINS.filter((e) => e.lesson === lesson)
    .flatMap((e) => e.step.body)
    .join("\n");

const SUMS_RULE: Record<SumsConcept, RegExp> = {
  order: /첫째와 둘째 주사위 눈이 서로 바뀐 것도 다른 경우로 세요/,
  ways: /합 2부터 합 12까지 경우의 수는 차례로 1·2·3·4·5·6·5·4·3·2·1가지예요/,
  doubles:
    /\*\*더블\*\*\(주사위 두 개가 같은 숫자\)이 되는 경우는 1과 1부터 6과 6까지 6가지/,
  multiply: /연달아 일어날 확률은 곱해요/,
  again: /더블이 나오면 멈춘 칸에서 할 일을 하고 \*\*한 번 더\*\* 굴려요/,
};
const WHERE_RULE: Record<WhereConcept, RegExp> = {
  orbitCard:
    /공문 「궤도 이탈」과, 한 차례에 더블.*세 번 연달아 나오는 것이 우주선을 소행성대로 보내요/,
  invite: /공문 「관측지 초청」은 관측지로/,
  cometCard: /공문 「혜성 꼬리」는 혜성으로 보내요/,
  longRun: /판을 여러 바퀴 돌면 처음 어디서 출발했는지는 잊혀/,
  value: /별을 고를 때는 얼마나 자주 멈추는지보다 값을 봐요/,
};

describe("단원 하나만 보고도 풀 수 있다(단원은 아무 차례로 시작한다)", () => {
  it.each(Object.entries(SUMS_RULE))(
    "「주사위 합」 개념 %s: 설명 글에 있다",
    (_c, rule) => {
      expect(textOf("sums")).toMatch(rule);
    },
  );
  it.each(Object.entries(WHERE_RULE))(
    "「어디에 많이 멈추나」 개념 %s: 설명 글에 있다",
    (_c, rule) => {
      expect(textOf("where")).toMatch(rule);
    },
  );

  it("「어디에 많이 멈추나」 칸 견주기에 드는 평균(모퉁이 넷·별 칸 범위)이 설명 글의 사실이다", () => {
    const facts = ODDS_EXPLAINS.filter((e) => e.lesson === "where").flatMap(
      (e) => e.facts,
    );
    expect(
      facts
        .filter((f) => f.kind === "rateName")
        .map((f) => Number(f.target))
        .sort((a, b) => a - b),
    ).toEqual([0, ASTEROID, OBSERVATORY, COMET]);
    expect(facts.some((f) => f.kind === "rateRange")).toBe(true);
  });

  it.each(
    [...SUMS_PROBLEMS, ...WHERE_PROBLEMS]
      .filter((p) => p.quiz.scene?.kind === "board")
      .map((p) => [p.id, p] as const),
  )("%s: 질문이 말한 자리·칸이 판 그림과 같다", (_id, p) => {
    const scene = p.quiz.scene;
    if (scene?.kind !== "board") throw new Error("판 장면이 없다");
    const state = sceneState(scene);
    const ask = p.ask;
    if (ask.kind === "compare" || ask.kind === "turn") {
      expect(p.quiz.question).toContain(
        `내 우주선은 ${squareName(ask.from)}에 있어요`,
      );
      expect(state.positions[0]).toBe(ask.from);
      const targets = ask.kind === "compare" ? [ask.near, ask.far] : [ask.to];
      expect(scene.marked).toEqual(targets);
      for (const t of targets)
        expect(p.quiz.question).toContain(`${ahead(ask.from, t)}칸 앞`);
    } else if (ask.kind === "rate") {
      expect(scene.marked).toEqual([ask.a, ask.b]);
    } else if (ask.kind === "income") {
      expect(scene.marked).toEqual([squareOfStar(ask.a), squareOfStar(ask.b)]);
      expect(p.quiz.question).toContain("내 별");
    }
  });
});

describe("글 말투", () => {
  it("설명·질문·해설은 해요체 마침표 문장이다", () => {
    expect(
      toneProblems([
        ...ODDS_EXPLAINS.flatMap((e) => e.step.body),
        ...allProblems.flatMap((p) => [p.quiz.question, p.quiz.explain]),
      ]),
    ).toEqual([]);
  });
});
