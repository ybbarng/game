/*
 * 숫자야구 고급 「평균과 최악」의 셈(docs/60-curriculum-baseball.md 2절 고급, 3절 차례 4).
 * 물을 수마다 엔진 답 묶음 `partitionOf`로 가장 큰 묶음(운 나쁠 때 남는 후보)을 센다. 정답은 보기 가운데 가장 큰 묶음이
 * 가장 작은 수 하나다. 정답, 틀린 셈(오답이 나오는 곳), 개념을 모르는 풀이가 모두 이 파일의 셈을 거친다.
 * 지름길은 고급 「맞힐 확률 키우기」와 같은 겉모습 표(win-chance.ts `winShortcutHits`, 문제 글에 나온 수까지 4,137가지)에
 * 이 단원의 셈 지름길(`WORST_CALC_SHORTCUTS`: 평균 셈의 반대, 묶음 수가 가장 적은 수)을 더해 센다.
 * 시험(worst-lessons.test.ts)은 `partitionOf` 대신 엔진 `score`로 비밀 수마다 답을 세어 다시 본다.
 */
import { type Clue, partitionOf } from "@game/baseball-engine";

import { largestGroup, sumSquares } from "./answer-groups";

/** 문제가 가르치는 개념: 운 나쁠 때를 줄이려면 가장 큰 묶음이 가장 작은 수를 고른다 */
export type WorstConcept = "worst";

/** 문제 장면: 세 자리·1~9에서 지금까지 물은 수와 답, 화면 차례의 보기 셋, 정답 보기 번호 */
export interface WorstProblem {
  concept: WorstConcept;
  clues: readonly Clue[];
  options: readonly string[];
  answer: number;
  /** 장면을 가져온 판(장면 고르기 도구가 적음) */
  game: number;
}

/** `guess`를 물었을 때 가장 큰 답 묶음의 크기 */
export const largestOf = (guess: string, candidates: readonly string[]) =>
  largestGroup(partitionOf(guess, candidates));

/** 답 묶음 수(3S 묶음도 하나로 센다) */
export const groupCountOf = (guess: string, candidates: readonly string[]) =>
  partitionOf(guess, candidates).length;

/** `pool` 가운데 값이 가장 큰(`want` = max)·작은 것들(`pool` 차례) */
function bestOf(
  pool: readonly string[],
  value: (g: string) => number,
  want: "max" | "min",
): string[] {
  const values = pool.map(value);
  const target = want === "max" ? Math.max(...values) : Math.min(...values);
  return pool.filter((_, i) => values[i] === target);
}

/** 가장 큰 묶음이 가장 작은 수들(`pool` 차례) */
export const bestWorst = (
  candidates: readonly string[],
  pool: readonly string[],
) => bestOf(pool, (g) => largestOf(g, candidates), "min");

/** 보기 가운데 `picked`에 든 것의 번호 */
const indexesOf = (options: readonly string[], picked: readonly string[]) =>
  options.flatMap((o, i) => (picked.includes(o) ? [i] : []));

/* ───────────────────────── 틀린 셈 ───────────────────────── */

/**
 * 이름 붙은 틀린 셈: 남은 후보만 보고 `pool`에서 고르는 수들. 정답과 상관없이 정의한다.
 * 문제에서는 보기 셋 모두를 `pool`로 준다. 오답 보기는 모두 이 가운데 하나 이상이 고른 수이고, 정답은 어느 틀린 셈도
 * 고르지 않는다(`worstOptionFaults`, 시험이 본다)
 */
export interface WorstWrongCalc {
  id: "average" | "groups" | "candidate";
  name: string;
  pick(candidates: readonly string[], pool: readonly string[]): string[];
}

/**
 * 「후보인 수」 셈은 평균·묶음 수 셈과 달리 답 묶음이 적은 오답을 낸다. 평균 남는 후보가 정답보다 작거나 답 묶음이 정답보다
 * 많은 오답만 있으면 정답이 늘 「답 묶음이 가장 적은 보기」라 개념 없이 풀렸다(2026-12-12 HQ 리뷰)
 */
export const WORST_WRONG_CALCS: readonly WorstWrongCalc[] = [
  {
    id: "average",
    name: "평균 남는 후보가 가장 작은 수(중급의 셈)",
    pick: (candidates, pool) =>
      bestOf(pool, (g) => sumSquares(partitionOf(g, candidates)), "min"),
  },
  {
    id: "groups",
    name: "답 묶음이 가장 많은 수(잘게 나뉘면 큰 묶음도 작다고 봄)",
    pick: (candidates, pool) =>
      bestOf(pool, (g) => groupCountOf(g, candidates), "max"),
  },
  {
    id: "candidate",
    name: "후보인 수(바로 맞힐 수도 있으니 운 나빠도 덜 남는다고 봄)",
    pick: (candidates, pool) => pool.filter((g) => candidates.includes(g)),
  },
];

/**
 * 보기 셋이 이 단원 문제로 쓸 만한지(어긋남 글, 없으면 빈 배열). 틀린 셈은 보기 셋 모두(정답 포함)에 쓴다.
 * - 가장 큰 묶음이 가장 작은 보기는 정답 하나뿐이다
 * - 어느 틀린 셈도 정답을 고르지 않는다(「후보인 수」는 보기에 후보가 없으면 아무것도 고르지 않는다)
 * - 평균 셈은 오답 하나 이상을 고르고(개념 짝), 오답은 모두 어느 틀린 셈이 고른 보기다
 * - 두 오답이 같은 셈에서만 나오고 답 묶음 모양까지 같지 않다
 * 장면 고르기(worst-select-suite.ts)와 시험(worst-lessons.test.ts)이 같은 셈으로 본다
 */
export function worstOptionFaults(
  candidates: readonly string[],
  options: readonly string[],
  answer: number,
): string[] {
  const out: string[] = [];
  const best = indexesOf(options, bestWorst(candidates, options));
  if (best.length !== 1 || best[0] !== answer)
    out.push(`가장 큰 묶음이 가장 작은 보기 ${best.join("·")}, 정답 ${answer}`);
  const picks = WORST_WRONG_CALCS.map((c) =>
    indexesOf(options, c.pick(candidates, options)),
  );
  WORST_WRONG_CALCS.forEach((c, k) => {
    const p = picks[k] as number[];
    if (p.includes(answer)) out.push(`${c.name}: 정답을 골라요.`);
    if (c.id === "average" && !p.some((i) => i !== answer))
      out.push(`${c.name}: 오답을 고르지 않아요.`);
  });
  options.forEach((o, i) => {
    if (i !== answer && !picks.some((p) => p.includes(i)))
      out.push(`${o}: 어느 틀린 셈도 고르지 않아요.`);
  });
  // 두 오답이 같은 셈에서만 나오고 답 묶음 모양까지 같으면, 정답이 늘 그 셈의 반대 끝에 서서 개념 없이 풀린다
  const wrongs = options.flatMap((_, i) => (i === answer ? [] : [i]));
  if (wrongs.length === 2) {
    const [a, b] = wrongs as [number, number];
    const calcsOf = (i: number) =>
      WORST_WRONG_CALCS.filter((_, k) => (picks[k] as number[]).includes(i))
        .map((c) => c.id)
        .join(",");
    const shape = (i: number) => shapeKey(options[i] as string, candidates);
    if (calcsOf(a) === calcsOf(b) && shape(a) === shape(b))
      out.push(
        `${options[a]}·${options[b]}: 같은 셈에서 나온 같은 모양의 오답이에요.`,
      );
  }
  return out;
}

/** 답 묶음 모양(묶음 크기를 작은 차례로) */
export const shapeKey = (guess: string, candidates: readonly string[]) =>
  partitionOf(guess, candidates)
    .map((g) => g.numbers.length)
    .sort((a, b) => a - b)
    .join(".");

/* ───────────────────────── 셈 지름길 ───────────────────────── */

/**
 * 「가장 큰 묶음」을 세지 않고 앞 단원의 셈만 거꾸로 쓰는 풀이(이름 붙은 지름길). 평균 셈과 묶음 수 셈이 늘 오답을 고르면
 * 그 반대 끝이 늘 정답이 되니, 이 풀이들도 묶음 문제의 3분의 2 넘게 맞히지 못해야 한다(고르기와 시험이 본다)
 */
export const WORST_CALC_SHORTCUTS: readonly {
  name: string;
  pick(candidates: readonly string[], options: readonly string[]): string[];
}[] = [
  {
    name: "평균 남는 후보가 가장 큰 보기(평균 셈의 반대)",
    pick: (candidates, options) =>
      bestOf(options, (g) => sumSquares(partitionOf(g, candidates)), "max"),
  },
  {
    name: "답 묶음이 가장 적은 보기",
    pick: (candidates, options) =>
      bestOf(options, (g) => groupCountOf(g, candidates), "min"),
  },
];

/** 셈 지름길마다 이 문제를 맞힐 확률(`WORST_CALC_SHORTCUTS` 차례, 여럿 고르면 1 ÷ 고른 수) */
export function worstCalcChances(
  candidates: readonly string[],
  options: readonly string[],
  answer: number,
): number[] {
  return WORST_CALC_SHORTCUTS.map((s) => {
    const picked = s.pick(candidates, options);
    return picked.includes(options[answer] as string) ? 1 / picked.length : 0;
  });
}

/* ───────────────────────── 풀이 ───────────────────────── */

/** 보기 가운데 그 풀이가 고를 수 있는 보기 번호들(이 가운데 아무거나 고른다) */
export type WorstSolver = (
  candidates: readonly string[],
  options: readonly string[],
) => number[];

/** 맞게 푸는 풀이: 보기 가운데 가장 큰 묶음이 가장 작은 것 */
export const solveWorst: WorstSolver = (candidates, options) =>
  indexesOf(options, bestWorst(candidates, options));

/** 틀린 셈마다 그 셈으로 푸는 풀이(「가장 큰 묶음」을 모르는 사람이 쓰는 셈) */
export const solveByCalc =
  (calc: WorstWrongCalc): WorstSolver =>
  (candidates, options) =>
    indexesOf(options, calc.pick(candidates, options));

/**
 * 「가장 큰 묶음」을 모르는 풀이: 중급까지 배운 셈대로 평균 남는 후보가 가장 작은 보기를 고른다(이 단원 문제는 모두 틀려야
 * 한다)
 */
export const WITHOUT: Record<WorstConcept, WorstSolver> = {
  worst: solveByCalc(WORST_WRONG_CALCS[0] as WorstWrongCalc),
};
