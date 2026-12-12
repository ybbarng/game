// 시험 도우미(bench·시험에서만 불러 쓴다): 숫자야구 고급 「맞힐 확률 키우기」 문제 장면 고르기.
// 중급 장면 고르기(question-select-suite.ts `playedScenes`)와 같은 판, 곧 컴퓨터 중수·고수·입문이 세 자리·1~9 비밀 수
// 504개를 하나씩 푼 판에서 앞선 질문 한~세 개와 답을 장면으로 모은다. 장면마다 한 번 남음·두 번 남음 문제를 만들 수 있는지
// 보고(아래 `sceneChoices`), 지름길 풀이(win-chance.ts `winShortcutChances`) 어느 것도 묶음 문제의 3분의 2 넘게 맞히지
// 않게(기대값) 개념마다 넷씩 고른다. 몇 초 넘게 걸려 bench(win-select.strength.ts)가 돌리고, 고른 목록은 win-bench.json에 남긴다.
import {
  allNumbers,
  candidatesFor,
  PUZZLE_RULES,
  partitionOf,
} from "@game/baseball-engine";

import { answerSlotsBest, groupFaultsOf } from "@/tutorial/answer-slots";
import { guessMissesEnough } from "@/tutorial/option-shortcuts";

import { placedProblem, playedScenes } from "./question-select-suite";
import {
  bestWin,
  CHANCES_OF,
  WIN_SHORTCUT_NAMES,
  type WinConcept,
  type WinProblem,
  WRONG_CALCS,
  winCount,
  winOptionFaults,
  winShortcutChances,
} from "./win-chance";

const RULES = PUZZLE_RULES;
const DIGITS = RULES.digits;

/** 고르기 기준 */
export const WIN_SELECT = {
  /** 개념마다 문제 수(2절 고급 표: 한 번 남은 장면 넷, 두 번 남은 장면 넷) */
  perConcept: { one: 4, two: 4 } as Record<WinConcept, number>,
  /** 손으로 답 묶음을 셀 수 있는 남은 후보 수(중급과 같다) */
  minCandidates: 5,
  maxCandidates: 10,
  /** 장면마다 정답·오답 두 개 짝으로 따져 볼 수(판마다 섞은 차례로 앞에서부터) */
  perScene: 16,
  /** 장면마다 쓸 만한지 따져 볼 보기 셋의 수(섞은 차례로 앞에서부터) */
  checkLimit: 400,
  /** 정답 후보·오답 후보마다 짝 지어 볼 수(섞은 차례로 앞에서부터) */
  perPart: 12,
  /** 단원 안 문제 차례: 한 번 남음과 두 번 남음을 번갈아(한 번 남음부터) */
  order: "alternate",
};

/** 정답 화면 자리를 정하는 씨앗 */
export const WIN_SLOT_SEED = "baseball/win";

/** 판 번호와 글자로 만든 FNV-1a 값(판마다 정해진 섞기 차례, 중급 고르기와 같은 셈) */
function mixKey(game: number, text: string): number {
  let h = 0x811c9dc5;
  for (const ch of `${game}|${text}`)
    h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  return h;
}

const mixed = <T>(items: readonly T[], game: number, text: (t: T) => string) =>
  [...items].sort((a, b) => mixKey(game, text(a)) - mixKey(game, text(b)));

/**
 * 한 장면에서 따져 볼 보기 재료(정답 후보와 틀린 셈마다 오답 후보). 셈은 모든 수(504개)를 두고 한다.
 * - 정답 후보: 모든 수에 틀린 셈(`WRONG_CALCS`)을 쓰면 고르는 수를 뺀 나머지 가운데 맞힐 확률이 가장 큰 수
 * - 오답 후보: 맞힐 확률이 정답보다 작은 수 가운데 틀린 셈마다 그 셈이 가장 먼저 고를 수(그 셈의 값이 가장 좋은 수)
 * 보기 셋이 쓸 만한지는 보기 가운데서 센 `winOptionFaults`로 다시 본다(시험과 같은 셈).
 * 정답을 「모든 수 가운데 맞힐 확률이 가장 큰 수」로, 오답을 「모든 수 가운데 평균 남는 후보가 가장 작은 수」로 좁히면 두 번
 * 남은 장면이 한 모양(후보 일곱, 4 ÷ 7 대 3 ÷ 7)만 남는다. 평균 남는 후보가 가장 작은 수가 대개 답 묶음도 가장 많기
 * 때문이다(2026-12-12 판 1,512개에서 셈)
 */
export function sceneChoices(
  concept: WinConcept,
  candidates: readonly string[],
  all: readonly string[],
): { answers: string[]; wrongs: string[][] } {
  const chances = CHANCES_OF[concept];
  const caught = new Set(
    WRONG_CALCS.flatMap((c) => c.pick(candidates, all, chances)),
  );
  const answers = bestWin(
    candidates,
    all.filter((g) => !caught.has(g)),
    chances,
  );
  if (answers.length === 0)
    return { answers, wrongs: WRONG_CALCS.map(() => []) };
  const top = winCount(answers[0] as string, candidates, chances);
  const lower = all.filter((g) => winCount(g, candidates, chances) < top);
  return {
    answers,
    wrongs: WRONG_CALCS.map((c) => c.pick(candidates, lower, chances)),
  };
}

/** 문제 후보 하나: 장면과 보기, 지름길마다 맞힐 확률(정답을 세 자리에 둔 평균) */
interface PoolItem {
  problem: WinProblem;
  chances: Float64Array;
  /** 문제 모양(`shapeOf`) */
  shape: string;
}

/** 정답을 `at` 자리에 둔 문제의 지름길 확률 */
function chancesAt(p: WinProblem, at: number): Float64Array {
  const moved = placedProblem(p, at);
  return winShortcutChances(
    {
      options: moved.options,
      clues: p.clues,
      candidates: candidatesFor(RULES, p.clues),
      digits: DIGITS,
    },
    moved.answer,
  );
}

/**
 * 한 장면에서 쓸 만한 보기 셋(정답이 맨 앞)들. 재료마다 섞은 차례로 앞에서 `perPart`개까지만 짝 짓고, 섞은 차례로
 * `checkLimit`개까지 `winOptionFaults`로 보아 쓸 만한 것을 `perScene`개까지 낸다
 */
export function sceneTriples(
  concept: WinConcept,
  candidates: readonly string[],
  all: readonly string[],
  game: number,
): [string, string, string][] {
  const { answers, wrongs } = sceneChoices(concept, candidates, all);
  const part = (xs: readonly string[]) =>
    mixed(xs, game, (x) => x).slice(0, WIN_SELECT.perPart);
  const [w1 = [], w2 = []] = wrongs.map(part);
  const triples: [string, string, string][] = [];
  for (const a of part(answers))
    for (const x of w1)
      for (const y of w2) if (x !== y) triples.push([a, x, y]);
  const usable: [string, string, string][] = [];
  for (const t of mixed(triples, game, (t) => t.join("")).slice(
    0,
    WIN_SELECT.checkLimit,
  )) {
    if (usable.length >= WIN_SELECT.perScene) break;
    if (winOptionFaults(candidates, t, 0, CHANCES_OF[concept]).length === 0)
      usable.push(t);
  }
  return usable;
}

/** 장면 고르기가 보는 장면(같은 장면은 한 번만, 남은 후보 수가 기준 안인 것) */
export function* winScenes(): Generator<{
  game: number;
  clues: WinProblem["clues"];
  candidates: string[];
}> {
  const seen = new Set<string>();
  for (const { game, clues } of playedScenes()) {
    const key = clues.map((c) => `${c.guess}:${c.strikes}${c.balls}`).join(" ");
    if (seen.has(key)) continue;
    seen.add(key);
    const candidates = candidatesFor(RULES, clues);
    if (
      candidates.length >= WIN_SELECT.minCandidates &&
      candidates.length <= WIN_SELECT.maxCandidates
    )
      yield { game, clues, candidates };
  }
}

/**
 * 문제 모양: 남은 후보 수와 보기마다 답 묶음 크기(정답 먼저, 오답은 모양 차례). 숫자 이름만 다르고 셈이 같은 문제를
 * 한 묶음에 두 번 두지 않으려고 쓴다(엄격하게 고르면 두 번 남은 문제가 모두 「후보 일곱, 4 ÷ 7 대 3 ÷ 7」이었다)
 */
export function shapeOf(
  problem: WinProblem,
  candidates: readonly string[],
): string {
  const sizes = (o: string) =>
    partitionOf(o, candidates)
      .map((g) => g.numbers.length)
      .sort((a, b) => a - b)
      .join(".");
  const correct = problem.options[problem.answer] as string;
  const wrongs = problem.options
    .filter((_, i) => i !== problem.answer)
    .map(sizes)
    .sort();
  return [problem.concept, candidates.length, sizes(correct), ...wrongs].join(
    " ",
  );
}

/** 개념마다 문제 후보를 모은다 */
export function buildWinPool(): Record<WinConcept, PoolItem[]> {
  const all = allNumbers(RULES);
  const pool: Record<WinConcept, PoolItem[]> = { one: [], two: [] };
  for (const { game, clues, candidates } of winScenes()) {
    for (const concept of ["one", "two"] as const) {
      for (const [a, x, y] of sceneTriples(concept, candidates, all, game)) {
        const problem: WinProblem = {
          concept,
          clues,
          options: [a, ...[x, y].sort()],
          answer: 0,
          game,
        };
        const sum = new Float64Array(WIN_SHORTCUT_NAMES.length);
        for (let at = 0; at < 3; at++) {
          const c = chancesAt(problem, at);
          for (let i = 0; i < sum.length; i++)
            sum[i] = (sum[i] as number) + (c[i] as number) / 3;
        }
        pool[concept].push({
          problem,
          chances: sum,
          shape: shapeOf(problem, candidates),
        });
      }
    }
  }
  return pool;
}

/** 묶음 문제 수: 여덟 문제 전체와 두 번 남은 넷 */
const TOTAL = WIN_SELECT.perConcept.one + WIN_SELECT.perConcept.two;
const TWO_COUNT = WIN_SELECT.perConcept.two;

/**
 * 두 묶음(여덟 문제 전체 `all`, 두 번 남은 넷 `two`)의 지름길 맞힌 수를 그 묶음 문제 수로 나눈 것 가운데 가장 큰 값과
 * 맞힌 수 제곱 합(작을수록 좋다). 한 번 남은 넷만의 묶음은 보지 않는다: 그 정답은 보기 가운데 하나뿐인 후보라
 * 「후보인 수」가 늘 넷을 맞히고, 이것은 그 개념의 정의다(2026-12-12 HQ 결정)
 */
function scoreOf(
  all: Float64Array,
  two: Float64Array,
): { max: number; squares: number } {
  let max = 0;
  let squares = 0;
  for (const v of all) {
    if (v / TOTAL > max) max = v / TOTAL;
    squares += v * v;
  }
  for (const v of two) {
    if (v / TWO_COUNT > max) max = v / TWO_COUNT;
    squares += v * v;
  }
  return { max, squares };
}

const better = (
  a: { max: number; squares: number },
  b: { max: number; squares: number },
) =>
  a.max < b.max - 1e-9 ||
  (Math.abs(a.max - b.max) <= 1e-9 && a.squares < b.squares - 1e-9);

/**
 * 두 개념의 문제를 한 묶음으로 고른다(지름길은 여덟 문제 전체와 두 번 남은 넷으로 센다, `scoreOf`). 판은 한 번씩만 쓴다.
 * 한 문제씩 번갈아 더하고(가장 높은 지름길이 덜 오르는 것), 그 뒤 같은 개념 안에서 바꿔 끼워 나아지면 바꾼다
 */
function chooseWin(
  pool: Record<WinConcept, PoolItem[]>,
  log?: (line: string) => void,
): PoolItem[] {
  const n = WIN_SHORTCUT_NAMES.length;
  const chosen: PoolItem[] = [];
  const tally = new Float64Array(n);
  const trial = new Float64Array(n);
  const tallyTwo = new Float64Array(n);
  const trialTwo = new Float64Array(n);
  /** `trial` = `tally` − `minus` + `plus`, `trialTwo`도 같게(두 번 남은 문제만 센다) */
  const fill = (minus: PoolItem | null, plus: PoolItem) => {
    for (let i = 0; i < n; i++) {
      const m = minus ? (minus.chances[i] as number) : 0;
      const p = plus.chances[i] as number;
      trial[i] = (tally[i] as number) - m + p;
      trialTwo[i] =
        (tallyTwo[i] as number) -
        (minus?.problem.concept === "two" ? m : 0) +
        (plus.problem.concept === "two" ? p : 0);
    }
  };
  const plan: WinConcept[] = [];
  for (let k = 0; k < WIN_SELECT.perConcept.one; k++) plan.push("one", "two");
  /** 판과 모양은 한 번씩만(`skip` 자리의 문제는 빼고 센다) */
  const blocked = (skip: number) => {
    const others = chosen.filter((_, i) => i !== skip);
    const games = new Set(others.map((c) => c.problem.game));
    const shapes = new Set(others.map((c) => c.shape));
    return (item: PoolItem) =>
      games.has(item.problem.game) || shapes.has(item.shape);
  };
  for (const concept of plan) {
    const taken = blocked(-1);
    let pick: PoolItem | null = null;
    let pickScore = { max: Number.POSITIVE_INFINITY, squares: 0 };
    for (const item of pool[concept]) {
      if (taken(item)) continue;
      fill(null, item);
      const s = scoreOf(trial, trialTwo);
      if (better(s, pickScore)) {
        pick = item;
        pickScore = s;
      }
    }
    if (!pick) throw new Error(`${concept}: 문제 후보가 모자라다`);
    chosen.push(pick);
    fill(null, pick);
    tally.set(trial);
    tallyTwo.set(trialTwo);
  }
  for (let pass = 0; pass < 50; pass++) {
    let improved = false;
    for (let s = 0; s < chosen.length; s++) {
      const now0 = chosen[s] as PoolItem;
      const taken = blocked(s);
      let current = scoreOf(tally, tallyTwo);
      for (const item of pool[now0.problem.concept]) {
        const now = chosen[s] as PoolItem;
        if (item === now || taken(item)) continue;
        fill(now, item);
        const next = scoreOf(trial, trialTwo);
        if (better(next, current)) {
          tally.set(trial);
          tallyTwo.set(trialTwo);
          chosen[s] = item;
          current = next;
          improved = true;
        }
      }
    }
    log?.(
      `바꿔 끼우기 ${pass + 1}번째: 여덟 문제 ${Math.max(...tally).toFixed(2)}/${TOTAL}, 두 번 남은 넷 ${Math.max(...tallyTwo).toFixed(2)}/${TWO_COUNT}`,
    );
    if (!improved) break;
  }
  return chosen;
}

/** 단원 안 문제 차례: 개념마다 판 번호 차례로 놓고 한 번 남음부터 번갈아 */
export function winOrder(problems: readonly WinProblem[]): WinProblem[] {
  const by = (c: WinConcept) =>
    problems.filter((p) => p.concept === c).sort((a, b) => a.game - b.game);
  const one = by("one");
  const two = by("two");
  return one.flatMap((p, i) => [p, ...(two[i] ? [two[i] as WinProblem] : [])]);
}

/** 정답 자리를 찾아볼 섞기 수 */
const SLOT_TRIES = 2000;

/**
 * 묶음(단원 차례)의 정답 화면 자리: 공용 셈(`answerSlotsBest`, 씨앗 `WIN_SLOT_SEED`)의 섞기 앞 `SLOT_TRIES`개 가운데
 * 그 자리로 정답을 옮겨도 어느 지름길도 여덟 문제 전체와 두 번 남은 넷 각각의 3분의 2 넘게 맞히지 않고 공용 화면
 * 점검(`groupFaultsOf`)도 지나는 것 중 가장 센 지름길이(묶음 문제 수로 나눠) 가장 덜 맞히는 것(없으면 null).
 * 장면 고르기와 단원 시험이 같은 셈으로 자리를 정하고 확인한다
 */
export function winSlots(problems: readonly WinProblem[]): number[] | null {
  const chances = problems.map((p) =>
    p.options.map((_, at) => chancesAt(p, at)),
  );
  const twoCount = problems.filter((p) => p.concept === "two").length;
  const tally = new Float64Array(WIN_SHORTCUT_NAMES.length);
  const tallyTwo = new Float64Array(WIN_SHORTCUT_NAMES.length);
  return answerSlotsBest(
    WIN_SLOT_SEED,
    problems.map((p) => p.options.length),
    (slots) => {
      tally.fill(0);
      tallyTwo.fill(0);
      slots.forEach((s, i) => {
        const c = chances[i]?.[s] as Float64Array;
        const two = problems[i]?.concept === "two";
        for (let k = 0; k < tally.length; k++) {
          tally[k] = (tally[k] as number) + (c[k] as number);
          if (two) tallyTwo[k] = (tallyTwo[k] as number) + (c[k] as number);
        }
      });
      if (!tally.every((h) => guessMissesEnough(h, problems.length)))
        return null;
      if (!tallyTwo.every((h) => guessMissesEnough(h, twoCount))) return null;
      const placed = problems.map((p, i) =>
        placedProblem(p, slots[i] as number),
      );
      const faults = groupFaultsOf({
        name: "win",
        slots: placed.map((p) => p.answer),
        counts: placed.map((p) => p.options.length),
        shown: placed.map((p) => [...p.options]),
      });
      if (faults.length > 0) return null;
      return Math.max(
        Math.max(...tally) / problems.length,
        Math.max(...tallyTwo) / twoCount,
      );
    },
    SLOT_TRIES,
  );
}

/** 문제 고르기: 개념마다 넷, 단원 차례(`winOrder`), 정답 화면 자리는 `winSlots`. 기준을 넘지 못하면 멈춘다 */
export function selectWinProblems(log?: (line: string) => void): WinProblem[] {
  const pool = buildWinPool();
  log?.(
    `문제 후보: 한 번 남음 ${pool.one.length}, 두 번 남음 ${pool.two.length}`,
  );
  const ordered = winOrder(chooseWin(pool, log).map((c) => c.problem));
  const slots = winSlots(ordered);
  log?.(`정답 자리: ${slots ? slots.join("") : "찾지 못함"}`);
  if (!slots)
    throw new Error("공용 셈의 정답 자리로는 지름길 기준을 넘지 못한다");
  return ordered.map((p, i) => placedProblem(p, slots[i] as number));
}
