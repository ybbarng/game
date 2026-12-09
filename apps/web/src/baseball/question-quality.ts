/*
 * 숫자야구 중급 「좋은 질문은 고르게 나눈다」·「후보 밖의 수 묻기」의 셈(docs/60-curriculum-baseball.md 1절·2절 중급).
 * 모든 셈은 엔진의 답 묶음 함수 `partitionOf`와 answer-groups.ts의 값을 거친다: 1절 표의 물을 수 고르는 법 ①~④,
 * 문제의 정답 판정, 개념 하나만 모르는 풀이, 겉모습만 보는 지름길 풀이.
 */
import {
  type AnswerGroup,
  allNumbers,
  type BaseballRules,
  type Clue,
  partitionOf,
} from "@game/baseball-engine";

import { guessMissesEnough } from "@/tutorial/option-shortcuts";

import { canHit, largestGroup, spreadScore, sumSquares } from "./answer-groups";

type Rules = Pick<BaseballRules, "digits" | "zero">;

/** 질문을 견주는 기준 셋. 값이 작을수록 좋은 질문이다 */
export const CRITERIA = {
  /** 평균 남는 후보(정답을 정하는 기준, 1절 ③) */
  expected: sumSquares,
  /** 고르게 나뉨(엔트로피, 1절 ④) */
  spread: spreadScore,
  /** 가장 큰 묶음 */
  largest: largestGroup,
} as const;
export type Criterion = keyof typeof CRITERIA;

/** 같은 값인가(고르게 나뉨은 실수라 아주 작은 차이는 같다고 본다) */
const sameValue = (a: number, b: number) => Math.abs(a - b) <= 1e-9;

/** `candidates`를 두고 `pool`에서 기준 값이 가장 작은 수들(같은 값이 여럿이면 모두, `pool` 차례) */
export function bestQuestions(
  candidates: readonly string[],
  pool: readonly string[],
  criterion: Criterion,
): string[] {
  const value = CRITERIA[criterion];
  let best = Number.POSITIVE_INFINITY;
  let out: string[] = [];
  for (const guess of pool) {
    const v = value(partitionOf(guess, candidates));
    if (sameValue(v, best)) out.push(guess);
    else if (v < best) {
      best = v;
      out = [guess];
    }
  }
  return out;
}

/* ───────────────────────── 1절 표: 물을 수 고르는 법 ───────────────────────── */

/**
 * ① 남은 후보 가운데 가장 작은 수, ② 남은 후보 가운데 평균 남는 후보가 가장 작은 수,
 * ③ 모든 수 가운데 평균 남는 후보가 가장 작은 수, ④ 모든 수 가운데 답이 가장 고르게 나뉘는 수
 */
export type Strategy = 1 | 2 | 3 | 4;

/**
 * 고르는 법대로 물을 수(1절 「셈 방법」): 가장 좋은 값을 내는 수 가운데 남은 후보가 있으면 그중 가장 작은 수,
 * 없으면 가장 작은 수. 남은 후보가 둘 이하면 가장 작은 후보
 */
export function strategyGuess(
  strategy: Strategy,
  candidates: readonly string[],
  all: readonly string[],
): string {
  if (strategy === 1 || candidates.length <= 2) return candidates[0] as string;
  const best = bestQuestions(
    candidates,
    strategy === 2 ? candidates : all,
    strategy === 4 ? "spread" : "expected",
  );
  const isCandidate = new Set(candidates);
  return best.find((g) => isCandidate.has(g)) ?? (best[0] as string);
}

/**
 * 모든 비밀 수를 고르는 법대로 풀어 맞히기까지 물은 횟수의 평균(소수 둘째 자리)과 가장 많은 수.
 * 첫 질문은 그 규칙에서 가장 작은 수. 같은 남은 후보에서는 같은 수를 물으니 답 묶음을 따라 나무로 센다
 */
export function solveAll(
  strategy: Strategy,
  rules: Rules,
): { mean: string; max: number } {
  const all = allNumbers(rules);
  let total = 0;
  let max = 0;
  const walk = (
    candidates: readonly string[],
    asked: number,
    guess: string,
  ) => {
    for (const g of partitionOf(guess, candidates)) {
      if (g.score.strikes === rules.digits) {
        total += asked;
        max = Math.max(max, asked);
      } else
        walk(g.numbers, asked + 1, strategyGuess(strategy, g.numbers, all));
    }
  };
  walk(all, 1, all[0] as string);
  return { mean: (total / all.length).toFixed(2), max };
}

/* ───────────────────────── 문제: 보기 셋에서 고르기 ───────────────────────── */

/** 문제가 가르치는 개념: 고르게 나눈다(정답이 남은 후보) · 후보 밖의 수가 더 나을 때가 있다(정답이 후보 밖의 수) */
export type QuestionConcept = "even" | "outside";

/** 문제 장면: 세 자리·1~9에서 지금까지 물은 수와 답, 화면 차례의 보기 셋, 정답 보기 번호 */
export interface QuestionProblem {
  concept: QuestionConcept;
  clues: readonly Clue[];
  options: readonly string[];
  answer: number;
  /** 장면을 가져온 판(장면 고르기 도구가 적음) */
  game: number;
}

/** 보기마다 답 묶음(엔진 `partitionOf`) */
export function optionGroups(
  candidates: readonly string[],
  options: readonly string[],
): AnswerGroup[][] {
  return options.map((o) => partitionOf(o, candidates));
}

/** 값이 가장 작은 보기 번호들 */
function argMins(
  values: readonly number[],
  among: readonly number[],
): number[] {
  const best = Math.min(...among.map((i) => values[i] as number));
  return among.filter((i) => values[i] === best);
}

/** 정답 판정: 평균 남는 후보가 가장 작은 보기(하나여야 한다) */
export function pickBest(
  candidates: readonly string[],
  options: readonly string[],
): number {
  const values = optionGroups(candidates, options).map(sumSquares);
  const best = argMins(
    values,
    options.map((_, i) => i),
  );
  if (best.length !== 1) throw new Error(`정답 보기가 ${best.length}개`);
  return best[0] as number;
}

/**
 * 개념 하나만 모르는 풀이: 그 풀이가 고를 수 있는 보기들(이 가운데 아무거나 고른다).
 * 맞힐 확률은 정답이 들어 있으면 1 ÷ 보기 수, 없으면 0
 */
export type PartialSolver = (
  candidates: readonly string[],
  options: readonly string[],
  digits: number,
) => number[];

/** 후보인 보기(3S 묶음이 있는 수) */
function insideOptions(
  candidates: readonly string[],
  options: readonly string[],
  digits: number,
): number[] {
  return optionGroups(candidates, options).flatMap((g, i) =>
    canHit(g, digits) ? [i] : [],
  );
}

/** 「고르게 나눈다」만 모르는 풀이: 묶음을 견주지 않고 후보 가운데 아무거나 찍는다(후보가 없으면 아무 보기나) */
export const pickWithoutEven: PartialSolver = (candidates, options, digits) => {
  const inside = insideOptions(candidates, options, digits);
  return inside.length > 0 ? inside : options.map((_, i) => i);
};

/**
 * 「후보 밖의 수 묻기」만 모르는 풀이: 후보 안에서만 고른다. 후보인 보기 가운데 평균 남는 후보가 가장 작은 것
 * (후보인 보기가 없으면 모든 보기에서)
 */
export const pickWithoutOutside: PartialSolver = (
  candidates,
  options,
  digits,
) => {
  const inside = insideOptions(candidates, options, digits);
  const pool = inside.length > 0 ? inside : options.map((_, i) => i);
  const values = optionGroups(candidates, options).map(sumSquares);
  return argMins(values, pool);
};

/** 개념마다 그 개념만 모르는 풀이 */
export const WITHOUT: Record<QuestionConcept, PartialSolver> = {
  even: pickWithoutEven,
  outside: pickWithoutOutside,
};

/** 고를 수 있는 보기들 가운데 아무거나 고를 때 정답을 맞힐 확률 */
export const hitChance = (picks: readonly number[], answer: number) =>
  picks.includes(answer) ? 1 / picks.length : 0;

/* ───────────────────────── 지름길 풀이 ───────────────────────── */

/** 지름길이 보는 것: 화면 차례의 보기, 앞서 물은 수, 남은 후보 */
export interface ShortcutInput {
  options: readonly string[];
  clues: readonly Clue[];
  candidates: readonly string[];
  digits: number;
}

/** 보기 하나의 겉모습(지름길이 보는 값) */
interface OptionFacts {
  /** 수의 크기 */
  num: number;
  /** 후보면 1 */
  cand: number;
  /** 앞서 물은 수에 나온 숫자를 몇 개 쓰나 */
  shared: number;
  /** 앞서 물은 수와 같은 자리에 같은 숫자가 몇 개인가 */
  same: number;
  /** 남은 후보 어디에도 없는 숫자(지운 숫자)를 쓰면 1 */
  erased: number;
  /** 화면 자리 */
  pos: number;
}

function factsOf(input: ShortcutInput): OptionFacts[] {
  const { options, clues, candidates, digits } = input;
  return options.map((o, pos) => ({
    num: Number(o),
    cand: canHit(partitionOf(o, candidates), digits) ? 1 : 0,
    shared: [...o].filter((d) => clues.some((c) => c.guess.includes(d))).length,
    same: [...o].filter((d, i) => clues.some((c) => c.guess[i] === d)).length,
    erased: [...o].some((d) => !candidates.some((c) => c.includes(d))) ? 1 : 0,
    pos,
  }));
}

/** 겉모습 값마다 「가장 작은 것·큰 것」의 이름 */
const FEATURES: readonly {
  key: keyof OptionFacts;
  min: string;
  max: string;
}[] = [
  { key: "num", min: "가장 작은 수", max: "가장 큰 수" },
  { key: "cand", min: "후보가 아닌 수", max: "후보인 수" },
  {
    key: "shared",
    min: "앞 질문과 겹치는 숫자가 가장 적은 수",
    max: "앞 질문과 겹치는 숫자가 가장 많은 수",
  },
  {
    key: "same",
    min: "앞 질문과 같은 자리 숫자가 가장 적은 수",
    max: "앞 질문과 같은 자리 숫자가 가장 많은 수",
  },
  {
    key: "erased",
    min: "지운 숫자를 쓰지 않는 수",
    max: "지운 숫자를 쓰는 수",
  },
  { key: "pos", min: "화면 첫 보기", max: "화면 마지막 보기" },
];

/** 고르기: 남은 보기에서 고를 보기들(여럿이면 그 가운데 아무거나) */
type Chooser = (
  left: readonly number[],
  facts: readonly OptionFacts[],
) => number[];

/** 남은 보기 가운데 값이 가장 작은(큰) 것들 */
const extreme =
  (key: keyof OptionFacts, want: "min" | "max"): Chooser =>
  (left, facts) => {
    const values = left.map((i) => (facts[i] as OptionFacts)[key]);
    const target = want === "min" ? Math.min(...values) : Math.max(...values);
    return left.filter((i) => (facts[i] as OptionFacts)[key] === target);
  };

/** 남은 보기를 값 차례로 놓았을 때 k번째(모자라면 남은 것 아무거나) */
const kth =
  (key: keyof OptionFacts, k: number, want: "small" | "large"): Chooser =>
  (left, facts) => {
    if (left.length < k) return [...left];
    const sorted = [...left].sort(
      (a, b) =>
        ((facts[a] as OptionFacts)[key] - (facts[b] as OptionFacts)[key]) *
        (want === "small" ? 1 : -1),
    );
    return [sorted[k - 1] as number];
  };

/** 빼기: 값이 가장 작은(큰) 보기를 뺀다. 다 빠지면 빼지 않는다 */
interface Drop {
  name: string;
  apply(left: readonly number[], facts: readonly OptionFacts[]): number[];
}
const DROPS: readonly Drop[] = FEATURES.flatMap((f) =>
  (["min", "max"] as const).map((want) => ({
    name: `${want === "min" ? f.min : f.max} 빼기`,
    apply(left: readonly number[], facts: readonly OptionFacts[]) {
      const hit = extreme(f.key, want)(left, facts);
      const rest = left.filter((i) => !hit.includes(i));
      return rest.length > 0 ? rest : [...left];
    },
  })),
);

/** 고르기: 남은 보기에서 하나(값이 같은 것이 여럿이면 그 가운데 아무거나) */
const PICKS: readonly { name: string; pick: Chooser }[] = [
  { name: "아무거나", pick: (left) => [...left] },
  ...FEATURES.flatMap((f) => [
    { name: f.min, pick: extreme(f.key, "min") },
    { name: f.max, pick: extreme(f.key, "max") },
  ]),
  ...[2, 3].flatMap((k) => [
    {
      name: `${k === 2 ? "둘" : "셋"}째로 작은 수`,
      pick: kth("num", k, "small"),
    },
    {
      name: `${k === 2 ? "둘" : "셋"}째로 큰 수`,
      pick: kth("num", k, "large"),
    },
    {
      name: `화면 ${k === 2 ? "둘" : "셋"}째 보기`,
      pick: kth("pos", k, "small"),
    },
  ]),
];

/** 빼기 차례(없음, 하나, 서로 다른 둘) */
const CHAINS: readonly (readonly Drop[])[] = [
  [],
  ...DROPS.map((d) => [d]),
  ...DROPS.flatMap((a) => DROPS.filter((b) => b !== a).map((b) => [a, b])),
];

/** 지름길 이름: 「후보가 아닌 수 빼기 → 가장 작은 수 빼기 → 화면 첫 보기」 */
export const SHORTCUT_NAMES: readonly string[] = CHAINS.flatMap((chain) =>
  PICKS.map((p) => [...chain.map((d) => d.name), p.name].join(" → ")),
);

/**
 * 지름길마다 이 문제를 맞힐 확률(`SHORTCUT_NAMES` 차례). 보기 겉모습만 보고, 빼기를 두 번까지 한 뒤
 * 남은 보기에서 고른다. 고를 것이 여럿 남으면 그 가운데 아무거나 고르니 1 ÷ 남은 수로 센다
 */
export function shortcutChances(
  input: ShortcutInput,
  answer: number,
): Float64Array {
  const facts = factsOf(input);
  const all = facts.map((_, i) => i);
  const out = new Float64Array(SHORTCUT_NAMES.length);
  let at = 0;
  for (const chain of CHAINS) {
    let left: number[] = all;
    for (const d of chain) left = d.apply(left, facts);
    for (const p of PICKS) out[at++] = hitChance(p.pick(left, facts), answer);
  }
  return out;
}

/** 지름길 기준: 어느 지름길도 묶음 문제의 3분의 1 넘게 틀린다(맞힌 수 기대값 < 문제 수 × 2/3, 공용 `option-shortcuts.ts`) */
export const shortcutOk = guessMissesEnough;

/** 문제 묶음에서 지름길마다 맞힌 수의 기대값 */
export function shortcutHits(
  problems: readonly { input: ShortcutInput; answer: number }[],
): Map<string, number> {
  const sums = new Float64Array(SHORTCUT_NAMES.length);
  for (const p of problems) {
    const c = shortcutChances(p.input, p.answer);
    for (let i = 0; i < sums.length; i++)
      sums[i] = (sums[i] as number) + (c[i] as number);
  }
  return new Map(SHORTCUT_NAMES.map((n, i) => [n, sums[i] as number]));
}
