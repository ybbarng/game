/*
 * 숫자야구 고급 「맞힐 확률 키우기」의 셈(docs/60-curriculum-baseball.md 2절 고급, 3절 차례 3).
 * 기회가 한 번이나 두 번 남았을 때 물을 수마다 맞힐 확률을 엔진 답 묶음 `partitionOf`로 센다(문서의 식).
 * - 한 번 남음: 물을 수가 남은 후보면 1 ÷ 남은 후보, 아니면 0
 * - 두 번 남음: (3S를 뺀 답 묶음 수 + 물을 수가 후보면 1) ÷ 남은 후보 = 3S 묶음까지 센 답 묶음 수 ÷ 남은 후보.
 *   첫 답을 받으면 비밀 수는 그 묶음 안에 있고, 둘째 질문에서 그 묶음의 후보 하나를 물어 1 ÷ 묶음 크기로 맞힌다
 * 정답, 틀린 셈(오답이 나오는 곳), 개념 하나만 모르는 풀이, 지름길이 모두 이 파일의 셈을 거친다.
 * 시험(win-lessons.test.ts)은 이 식 대신 비밀 수마다 따라가 직접 센 확률로 다시 센다.
 */
import { type Clue, PUZZLE_RULES, partitionOf } from "@game/baseball-engine";

import {
  type FeatureDef,
  type FeatureFacts,
  shortcutTable,
  tableHits,
} from "@/tutorial/option-shortcuts";

import { canHit, sumSquares } from "./answer-groups";
import {
  FEATURES,
  factsOf,
  KTHS,
  type OptionFacts,
  type QuestionFactKey,
  type ShortcutInput,
} from "./question-quality";

const DIGITS = PUZZLE_RULES.digits;

/** 남은 기회 수 */
export type Chances = 1 | 2;

/** 문제가 가르치는 개념: 한 번 남으면 후보만 맞힐 수 있다 · 두 번 남으면 답 묶음이 많은 수가 낫다 */
export type WinConcept = "one" | "two";

/** 개념마다 남은 기회 수 */
export const CHANCES_OF: Record<WinConcept, Chances> = { one: 1, two: 2 };

/** 문제 장면: 세 자리·1~9에서 지금까지 물은 수와 답, 화면 차례의 보기 셋, 정답 보기 번호 */
export interface WinProblem {
  concept: WinConcept;
  clues: readonly Clue[];
  options: readonly string[];
  answer: number;
  /** 장면을 가져온 판(장면 고르기 도구가 적음) */
  game: number;
}

/**
 * 맞힐 확률의 분자(분모는 남은 후보 수). 한 번 남으면 후보일 때 1, 두 번 남으면 3S 묶음까지 센 답 묶음 수
 * (= 3S를 뺀 답 묶음 수 + 후보면 1)
 */
export function winCount(
  guess: string,
  candidates: readonly string[],
  chances: Chances,
): number {
  const groups = partitionOf(guess, candidates);
  const hit = canHit(groups, DIGITS) ? 1 : 0;
  if (chances === 1) return hit;
  return groups.filter((g) => g.score.strikes !== DIGITS).length + hit;
}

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

/** 맞힐 확률이 가장 큰 수들(`pool` 차례) */
export const bestWin = (
  candidates: readonly string[],
  pool: readonly string[],
  chances: Chances,
) => bestOf(pool, (g) => winCount(g, candidates, chances), "max");

/** 보기 가운데 `picked`에 든 것의 번호 */
const indexesOf = (options: readonly string[], picked: readonly string[]) =>
  options.flatMap((o, i) => (picked.includes(o) ? [i] : []));

/* ───────────────────────── 틀린 셈 ───────────────────────── */

/**
 * 이름 붙은 틀린 셈: 장면(남은 후보, 남은 기회)만 보고 `pool`에서 고르는 수들. 정답과 상관없이 정의한다.
 * 문제에서는 보기 셋 모두를 `pool`로 준다(배우는 사람이 보기를 견주는 셈). 오답 보기는 모두 이 가운데 하나 이상이 고른
 * 수이고, 정답은 어느 틀린 셈도 고르지 않는다(`winOptionFaults`, 시험이 본다)
 */
export interface WrongCalc {
  id: "average" | "swap";
  name: string;
  pick(
    candidates: readonly string[],
    pool: readonly string[],
    chances: Chances,
  ): string[];
}

export const WRONG_CALCS: readonly WrongCalc[] = [
  {
    id: "average",
    name: "평균 남는 후보가 가장 작은 수(중급까지의 셈)",
    pick: (candidates, pool) =>
      bestOf(pool, (g) => sumSquares(partitionOf(g, candidates)), "min"),
  },
  {
    id: "swap",
    name: "남은 기회를 바꿔 센 수(한 번 남았는데 답 묶음 수로, 두 번 남았는데 후보인지로)",
    pick: (candidates, pool, chances) =>
      bestWin(candidates, pool, chances === 1 ? 2 : 1),
  },
];

/**
 * 보기 셋이 이 단원 문제로 쓸 만한지(어긋남 글, 없으면 빈 배열). 틀린 셈은 보기 셋 모두(정답 포함)에 쓴다.
 * - 맞힐 확률이 가장 큰 보기는 정답 하나뿐이다
 * - 어느 틀린 셈도 정답을 고르지 않는다
 * - 틀린 셈마다 오답 하나 이상을 고르고, 오답은 모두 어느 틀린 셈이 고른 보기다
 * 장면 고르기(win-select-suite.ts)와 시험(win-lessons.test.ts)이 같은 셈으로 본다
 */
export function winOptionFaults(
  candidates: readonly string[],
  options: readonly string[],
  answer: number,
  chances: Chances,
): string[] {
  const out: string[] = [];
  const best = indexesOf(options, bestWin(candidates, options, chances));
  if (best.length !== 1 || best[0] !== answer)
    out.push(`맞힐 확률이 가장 큰 보기 ${best.join("·")}, 정답 ${answer}`);
  const picks = WRONG_CALCS.map((c) =>
    indexesOf(options, c.pick(candidates, options, chances)),
  );
  WRONG_CALCS.forEach((c, k) => {
    const p = picks[k] as number[];
    if (p.includes(answer)) out.push(`${c.name}: 정답을 골라요.`);
    if (!p.some((i) => i !== answer))
      out.push(`${c.name}: 오답을 고르지 않아요.`);
  });
  options.forEach((o, i) => {
    if (i !== answer && !picks.some((p) => p.includes(i)))
      out.push(`${o}: 어느 틀린 셈도 고르지 않아요.`);
  });
  return out;
}

/* ───────────────────────── 개념 하나만 모르는 풀이 ───────────────────────── */

/** 보기 가운데 그 풀이가 고를 수 있는 보기 번호들(이 가운데 아무거나 고른다) */
export type WinSolver = (
  candidates: readonly string[],
  options: readonly string[],
  chances: Chances,
) => number[];

/** 맞게 푸는 풀이: 보기 가운데 맞힐 확률이 가장 큰 것 */
export const solveWin: WinSolver = (candidates, options, chances) =>
  indexesOf(options, bestWin(candidates, options, chances));

/**
 * 개념마다 그 개념만 모르는 풀이. 「한 번 남으면 후보만」을 모르면 늘 답 묶음 수로 세고,
 * 「두 번 남으면 답 묶음 수」를 모르면 늘 후보인지로만 센다
 */
export const WITHOUT: Record<WinConcept, WinSolver> = {
  one: (candidates, options) =>
    indexesOf(options, bestWin(candidates, options, 2)),
  two: (candidates, options) =>
    indexesOf(options, bestWin(candidates, options, 1)),
};

/** 중급 개념만 아는 풀이: 보기 가운데 평균 남는 후보가 가장 작은 것(이 단원 문제는 모두 틀려야 한다) */
export const solveByAverage: WinSolver = (candidates, options) =>
  indexesOf(
    options,
    (WRONG_CALCS[0] as WrongCalc).pick(candidates, options, 1),
  );

/* ───────────────────────── 지름길 ───────────────────────── */

type Key = QuestionFactKey | "text";

/** 중급 지름길 겉모습에 「문제 글에 나온 수인가」를 더한 것 */
type WinFacts = OptionFacts &
  FeatureFacts<Key> & {
    /** 문제 글에 그대로 나온 수(앞서 물은 수나 글에 늘어놓은 남은 후보)면 1 */
    text: number;
  };

/**
 * 문제 글에 나온 수: 질문 글은 앞서 물은 수와 남은 후보를 모두 늘어놓는다(tutorial-win.ts `questionText`,
 * 시험이 글과 맞는지 본다)
 */
export function inQuestionText(input: ShortcutInput, option: string): boolean {
  return (
    input.clues.some((c) => c.guess === option) ||
    input.candidates.includes(option)
  );
}

function winFactsOf(input: ShortcutInput): WinFacts[] {
  return factsOf(input).map((f, i) => ({
    ...f,
    text: inQuestionText(input, input.options[i] as string) ? 1 : 0,
  }));
}

const WIN_FEATURES: readonly FeatureDef<Key>[] = [
  ...FEATURES,
  {
    key: "text",
    min: "문제 글에 나오지 않은 수",
    max: "문제 글에 나온 수",
  },
];

/**
 * 지름길 표(공용 `option-shortcuts.ts` `shortcutTable`): 중급과 같은 겉모습(수의 크기·후보인지·앞 질문과 겹치는 숫자·같은
 * 자리 숫자·지운 숫자·화면 자리)에 「문제 글에 나온 수」를 더해, 값마다 가장 작은·큰 보기 빼기를 두 번까지 한 뒤
 * 아무거나·가장 작은·큰 것·k번째를 고른다
 */
const TABLE = shortcutTable<Key, WinFacts>({
  features: WIN_FEATURES,
  kths: KTHS,
});

export const WIN_SHORTCUT_NAMES: readonly string[] = TABLE.names;

/** 지름길마다 이 문제를 맞힐 확률(`WIN_SHORTCUT_NAMES` 차례) */
export const winShortcutChances = (input: ShortcutInput, answer: number) =>
  TABLE.chances(winFactsOf(input), answer);

/** 문제 묶음에서 지름길마다 맞힌 수의 기대값 */
export function winShortcutHits(
  problems: readonly { input: ShortcutInput; answer: number }[],
): Map<string, number> {
  return tableHits(
    TABLE,
    problems.map((p) => ({ facts: winFactsOf(p.input), answer: p.answer })),
  );
}
