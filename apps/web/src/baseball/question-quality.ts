/*
 * 숫자야구 중급 「좋은 질문은 고르게 나눈다」·「후보 밖의 수 묻기」의 셈(docs/60-curriculum-baseball.md 1절·2절 중급).
 * 모든 셈은 엔진의 답 묶음 함수 `partitionOf`를 거친다: 질문의 좋고 나쁨(평균 남는 후보·고르게 나뉨·가장 큰 묶음),
 * 1절 표의 물을 수 고르는 법 ①~④, 문제의 정답 판정, 개념 하나만 모르는 풀이, 겉모습만 보는 지름길 풀이.
 */
import {
  type AnswerGroup,
  allNumbers,
  type BaseballRules,
  type Clue,
  candidatesFor,
  partitionOf,
} from "@game/baseball-engine";

type Rules = Pick<BaseballRules, "digits" | "zero">;

/* ───────────────────────── 질문 하나의 값 ───────────────────────── */

/** 묶음 크기의 제곱 합. 남은 후보 수로 나누면 평균 남는 후보(0절)다. 정수라 견줄 때 끝자리 오차가 없다 */
export const sumSquares = (groups: readonly AnswerGroup[]) =>
  groups.reduce((s, g) => s + g.numbers.length * g.numbers.length, 0);

/** 평균 남는 후보: 묶음마다 n × n을 더해 남은 후보 수로 나눈 값(1절 ③의 기준) */
export function expectedLeft(groups: readonly AnswerGroup[]): number {
  const total = groups.reduce((s, g) => s + g.numbers.length, 0);
  return sumSquares(groups) / total;
}

/**
 * 고르게 나뉜 정도: 묶음마다 n × ln n을 더한 값(작을수록 고르다, 1절 ④의 기준 = 엔트로피가 큼).
 * 같은 크기 묶음들이면 늘 같은 값이 나오게 작은 묶음부터 더한다
 */
export const spreadScore = (groups: readonly AnswerGroup[]) =>
  groups
    .map((g) => g.numbers.length)
    .sort((a, b) => a - b)
    .reduce((s, n) => s + n * Math.log(n), 0);

/** 가장 큰 묶음의 크기(운 나쁠 때 남는 후보) */
export const largestGroup = (groups: readonly AnswerGroup[]) =>
  Math.max(0, ...groups.map((g) => g.numbers.length));

/** 이 질문으로 바로 맞힐 수 있나(물을 수가 남은 후보다 = 3S 묶음이 있다) */
export const canHit = (groups: readonly AnswerGroup[], digits: number) =>
  groups.some((g) => g.score.strikes === digits);

/** 질문을 견주는 기준 셋. 값이 작을수록 좋은 질문이다 */
export const CRITERIA = {
  /** 평균 남는 후보(정답을 정하는 기준) */
  expected: sumSquares,
  /** 고르게 나뉨(엔트로피) */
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

/** 문제가 가르치는 개념: 고르게 나눈다(보기가 모두 남은 후보) · 후보 밖의 수가 더 나을 때가 있다 */
export type QuestionConcept = "even" | "outside";

/** 문제 장면: 세 자리·1~9에서 지금까지 물은 수와 답, 화면 차례의 보기 셋, 정답 보기 번호 */
export interface QuestionProblem {
  concept: QuestionConcept;
  clues: readonly Clue[];
  options: readonly string[];
  answer: number;
  /** 장면을 가져온 판(모든 비밀 수를 작은 차례로 둔 번호, 장면 고르기 도구가 적음) */
  game: number;
}

/** 보기마다 답 묶음(엔진 `partitionOf`) */
export function optionGroups(
  candidates: readonly string[],
  options: readonly string[],
): AnswerGroup[][] {
  return options.map((o) => partitionOf(o, candidates));
}

/** 장면의 남은 후보 */
export const problemCandidates = (rules: Rules, clues: readonly Clue[]) =>
  candidatesFor(rules, clues);

/** 값이 가장 작은 보기 번호(같으면 앞 보기) */
function argMin(values: readonly number[]): number {
  let at = 0;
  values.forEach((v, i) => {
    if (v < (values[at] as number)) at = i;
  });
  return at;
}

/** 정답 판정: 평균 남는 후보가 가장 작은 보기 */
export function pickBest(
  candidates: readonly string[],
  options: readonly string[],
): number {
  return argMin(optionGroups(candidates, options).map(sumSquares));
}

/**
 * 「고르게 나눈다」만 모르는 풀이: 묶음을 견주지 않고 남은 후보 가운데 하나를 찍는다.
 * 보기 가운데 후보(3S 묶음이 있는 수)를 1절 ①처럼 가장 작은 수부터 고른다. 후보가 없으면 가장 작은 보기
 */
export function pickWithoutEven(
  candidates: readonly string[],
  options: readonly string[],
  digits: number,
): number {
  const groups = optionGroups(candidates, options);
  const hits = options.flatMap((o, i) =>
    canHit(groups[i] as AnswerGroup[], digits) ? [[o, i] as const] : [],
  );
  const pool = hits.length > 0 ? hits : options.map((o, i) => [o, i] as const);
  return [...pool].sort(([a], [b]) => a.localeCompare(b))[0]?.[1] as number;
}

/**
 * 「후보 밖의 수 묻기」만 모르는 풀이: 후보 안에서만 고른다. 후보인 보기 가운데 평균 남는 후보가 가장 작은 것
 * (후보인 보기가 없으면 모든 보기에서)
 */
export function pickWithoutOutside(
  candidates: readonly string[],
  options: readonly string[],
  digits: number,
): number {
  const groups = optionGroups(candidates, options);
  const inside = options.flatMap((_, i) =>
    canHit(groups[i] as AnswerGroup[], digits) ? [i] : [],
  );
  const pool = inside.length > 0 ? inside : options.map((_, i) => i);
  const values = pool.map((i) => sumSquares(groups[i] as AnswerGroup[]));
  return pool[argMin(values)] as number;
}

/** 개념마다 그 개념만 모르는 풀이 */
export const WITHOUT: Record<
  QuestionConcept,
  (
    candidates: readonly string[],
    options: readonly string[],
    digits: number,
  ) => number
> = {
  even: pickWithoutEven,
  outside: pickWithoutOutside,
};

/* ───────────────────────── 지름길 풀이 ───────────────────────── */

/** 지름길이 보는 것: 화면 차례의 보기, 앞서 물은 수, 남은 후보 */
export interface ShortcutInput {
  options: readonly string[];
  clues: readonly Clue[];
  candidates: readonly string[];
  digits: number;
}

export interface Shortcut {
  name: string;
  pick(input: ShortcutInput): number;
}

/** 값이 가장 큰(또는 작은) 보기. 같은 값이 여럿이면 화면 앞 보기 */
function byValue(
  options: readonly string[],
  value: (o: string) => number,
  want: "min" | "max",
): number {
  const values = options.map(value);
  const target = want === "min" ? Math.min(...values) : Math.max(...values);
  return values.indexOf(target);
}

/** 조건에 맞는 첫 보기(없으면 첫 보기) */
const firstWhere = (options: readonly string[], ok: (o: string) => boolean) =>
  Math.max(0, options.findIndex(ok));

/** 앞서 물은 수에 나온 숫자를 몇 개 쓰나 */
const sharedDigits = (o: string, clues: readonly Clue[]) =>
  [...o].filter((d) => clues.some((c) => c.guess.includes(d))).length;

/** 앞서 물은 수와 같은 자리에 같은 숫자가 몇 개인가 */
const samePlaces = (o: string, clues: readonly Clue[]) =>
  [...o].filter((d, i) => clues.some((c) => c.guess[i] === d)).length;

/** 남은 후보 어디에도 없는 숫자(지운 숫자)를 쓰나 */
const usesErased = (o: string, candidates: readonly string[]) =>
  [...o].some((d) => !candidates.some((c) => c.includes(d)));

const isCandidate = (input: ShortcutInput, o: string) =>
  canHit(partitionOf(o, input.candidates), input.digits);

/** 후보인(또는 후보가 아닌) 보기 가운데 가장 작은·큰 수(그런 보기가 없으면 모든 보기에서) */
function extremeWhere(
  input: ShortcutInput,
  inside: boolean,
  want: "min" | "max",
): number {
  const pool = input.options.filter((o) => isCandidate(input, o) === inside);
  const from = pool.length > 0 ? pool : input.options;
  return byValue(
    input.options,
    (o) =>
      from.includes(o)
        ? Number(o)
        : want === "min"
          ? Number.POSITIVE_INFINITY
          : Number.NEGATIVE_INFINITY,
    want,
  );
}

/**
 * 개념 없이 겉모습만 보고 고르는 풀이. 화면 자리, 수의 크기, 후보인지, 앞 질문과 겹치는 숫자·자리, 지운 숫자를
 * 쓰는지를 정답·오답 양쪽 방향으로 본다(고정 규칙 1절 「문제는 그 문제가 가르치는 개념 하나 때문에」)
 */
export const SHORTCUTS: readonly Shortcut[] = [
  { name: "화면 첫 보기", pick: () => 0 },
  { name: "화면 둘째 보기", pick: () => 1 },
  { name: "화면 셋째 보기", pick: () => 2 },
  {
    name: "가장 작은 수",
    pick: ({ options }) => byValue(options, Number, "min"),
  },
  {
    name: "가장 큰 수",
    pick: ({ options }) => byValue(options, Number, "max"),
  },
  {
    name: "가운데 크기의 수",
    pick: ({ options }) => {
      const sorted = [...options].sort();
      return options.indexOf(sorted[1] as string);
    },
  },
  {
    name: "후보인 수",
    pick: (input) => firstWhere(input.options, (o) => isCandidate(input, o)),
  },
  {
    name: "후보가 아닌 수",
    pick: (input) => firstWhere(input.options, (o) => !isCandidate(input, o)),
  },
  {
    name: "후보 가운데 가장 작은 수",
    pick: (input) => extremeWhere(input, true, "min"),
  },
  {
    name: "후보 가운데 가장 큰 수",
    pick: (input) => extremeWhere(input, true, "max"),
  },
  {
    name: "후보가 아닌 수 가운데 가장 작은 수",
    pick: (input) => extremeWhere(input, false, "min"),
  },
  {
    name: "후보가 아닌 수 가운데 가장 큰 수",
    pick: (input) => extremeWhere(input, false, "max"),
  },
  {
    name: "앞 질문과 겹치는 숫자가 가장 적은 수",
    pick: ({ options, clues }) =>
      byValue(options, (o) => sharedDigits(o, clues), "min"),
  },
  {
    name: "앞 질문과 겹치는 숫자가 가장 많은 수",
    pick: ({ options, clues }) =>
      byValue(options, (o) => sharedDigits(o, clues), "max"),
  },
  {
    name: "앞 질문과 같은 자리 숫자가 가장 적은 수",
    pick: ({ options, clues }) =>
      byValue(options, (o) => samePlaces(o, clues), "min"),
  },
  {
    name: "앞 질문과 같은 자리 숫자가 가장 많은 수",
    pick: ({ options, clues }) =>
      byValue(options, (o) => samePlaces(o, clues), "max"),
  },
  {
    name: "지운 숫자를 쓰지 않는 수",
    pick: ({ options, candidates }) =>
      firstWhere(options, (o) => !usesErased(o, candidates)),
  },
  {
    name: "지운 숫자를 쓰는 수",
    pick: ({ options, candidates }) =>
      firstWhere(options, (o) => usesErased(o, candidates)),
  },
];

/** 지름길 기준: 어느 지름길도 묶음 문제의 3분의 1 넘게 틀린다(맞힌 수 < 문제 수 × 2/3, 화투 `shortcutOk`와 같은 기준) */
export const shortcutOk = (hits: number, total: number) =>
  total - hits > total / 3;

/** 문제 묶음에서 지름길마다 맞힌 수 */
export function shortcutHits(
  problems: readonly { input: ShortcutInput; answer: number }[],
): Map<string, number> {
  const out = new Map<string, number>();
  for (const s of SHORTCUTS)
    out.set(
      s.name,
      problems.filter((p) => s.pick(p.input) === p.answer).length,
    );
  return out;
}
