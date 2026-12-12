// 시험 도우미(bench·시험에서만 불러 쓴다): 숫자야구 고급 「평균과 최악」 문제 장면 고르기.
// 「맞힐 확률 키우기」와 같은 장면(win-select-suite.ts `winScenes`), 곧 컴퓨터 중수·고수·입문이 세 자리·1~9 비밀 수 504개를
// 하나씩 푼 판에서 앞선 질문 한~세 개와 답, 남은 후보 5~10개인 장면을 모은다. 장면마다 쓸 만한 보기 셋을 만들고(`sceneTriples`),
// 지름길 풀이(win-chance.ts `winShortcutChances`) 어느 것도 묶음 문제의 3분의 2 넘게 맞히지 않게(기대값) 여섯을 고른다.
// 몇 초 넘게 걸려 bench(worst-select.strength.ts)가 돌리고, 고른 목록은 worst-bench.json에 남긴다.
import {
  allNumbers,
  candidatesFor,
  PUZZLE_RULES,
  partitionOf,
} from "@game/baseball-engine";

import { answerSlotsBest, groupFaultsOf } from "@/tutorial/answer-slots";
import { guessMissesEnough } from "@/tutorial/option-shortcuts";
import { sumSquares } from "./answer-groups";
import { placedProblem } from "./question-select-suite";
import { WIN_SHORTCUT_NAMES, winShortcutChances } from "./win-chance";
import { winScenes } from "./win-select-suite";
import {
  groupCountOf,
  largestOf,
  WORST_CALC_SHORTCUTS,
  WORST_WRONG_CALCS,
  type WorstProblem,
  worstCalcChances,
  worstOptionFaults,
} from "./worst-case";

const RULES = PUZZLE_RULES;
const DIGITS = RULES.digits;

/** 고르기 기준 */
export const WORST_SELECT = {
  /** 문제 수(2절 고급 표 「문제 6」) */
  count: 6,
  /** 장면마다 쓸 만한 보기 셋의 수(판마다 섞은 차례로 앞에서부터) */
  perScene: 40,
  /** 장면마다 쓸 만한지 따져 볼 보기 셋의 수(섞은 차례로 앞에서부터) */
  checkLimit: 1500,
  /** 장면마다 정답 후보로 볼 수(섞은 차례로 앞에서부터) */
  perPart: 30,
  /** 정답 후보마다 틀린 셈 하나의 오답 후보로 볼 수(섞은 차례로 앞에서부터) */
  perWrong: 6,
};

/** 정답 화면 자리를 정하는 씨앗 */
export const WORST_SLOT_SEED = "baseball/worst";

/** 판 번호와 글자로 만든 FNV-1a 값(판마다 정해진 섞기 차례, 중급·「맞힐 확률 키우기」 고르기와 같은 셈) */
function mixKey(game: number, text: string): number {
  let h = 0x811c9dc5;
  for (const ch of `${game}|${text}`)
    h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  return h;
}

const mixed = <T>(items: readonly T[], game: number, text: (t: T) => string) =>
  [...items].sort((a, b) => mixKey(game, text(a)) - mixKey(game, text(b)));

/**
 * 한 장면에서 따져 볼 보기 재료. 셈은 모든 수(504개)를 두고 한다.
 * - 정답 후보: 모든 수에 틀린 셈(`WORST_WRONG_CALCS`)을 쓰면 고르는 수를 뺀 나머지(섞은 차례로 `perPart`개)
 * - 오답 후보(정답 후보마다): 가장 큰 묶음이 그 정답보다 큰 수 가운데 틀린 셈마다 그 셈의 값이 정답보다 좋은 수(평균 셈은
 *   평균 남는 후보가 정답보다 작은 수, 묶음 수 셈은 답 묶음이 정답보다 많은 수, 후보 셈은 남은 후보, 섞은 차례로 `perWrong`개).
 *   두 셈의 오답 후보끼리 짝 짓는다
 * 정답을 「가장 큰 묶음이 가장 작은 수」로, 오답을 각 셈의 가장 좋은 수로만 좁히면 두 오답이 늘 같은 모양으로 나와 정답이
 * 「평균이 가장 큰 보기」·「묶음이 가장 적은 보기」로 풀렸다(2026-12-12 HQ 리뷰). 보기 셋이 쓸 만한지는 보기 가운데서 센
 * `worstOptionFaults`로 다시 본다(시험과 같은 셈)
 */
export function sceneChoices(
  candidates: readonly string[],
  all: readonly string[],
  game: number,
): { answer: string; wrongs: string[][] }[] {
  const caught = new Set(
    WORST_WRONG_CALCS.flatMap((c) => c.pick(candidates, all)),
  );
  const stats = new Map(
    all.map((g) => [
      g,
      {
        largest: largestOf(g, candidates),
        squares: sumSquares(partitionOf(g, candidates)),
        groups: groupCountOf(g, candidates),
      },
    ]),
  );
  const of = (g: string) =>
    stats.get(g) as { largest: number; squares: number; groups: number };
  const answers = mixed(
    all.filter((g) => !caught.has(g)),
    game,
    (x) => x,
  ).slice(0, WORST_SELECT.perPart);
  return answers.map((a) => {
    const larger = all.filter((g) => of(g).largest > of(a).largest);
    const part = (xs: readonly string[]) =>
      mixed(xs, game, (x) => a + x).slice(0, WORST_SELECT.perWrong);
    return {
      answer: a,
      wrongs: [
        part(larger.filter((g) => of(g).squares < of(a).squares)),
        part(larger.filter((g) => of(g).groups > of(a).groups)),
        part(larger.filter((g) => candidates.includes(g))),
      ],
    };
  });
}

/** 한 장면에서 쓸 만한 보기 셋(정답이 맨 앞)들 */
export function sceneTriples(
  candidates: readonly string[],
  all: readonly string[],
  game: number,
): [string, string, string][] {
  const triples: [string, string, string][] = [];
  for (const { answer: a, wrongs } of sceneChoices(candidates, all, game))
    for (let i = 0; i < wrongs.length; i++)
      for (let j = i + 1; j < wrongs.length; j++)
        for (const x of wrongs[i] ?? [])
          for (const y of wrongs[j] ?? []) if (x !== y) triples.push([a, x, y]);
  const usable: [string, string, string][] = [];
  for (const t of mixed(triples, game, (t) => t.join("")).slice(
    0,
    WORST_SELECT.checkLimit,
  )) {
    if (usable.length >= WORST_SELECT.perScene) break;
    if (worstOptionFaults(candidates, t, 0).length === 0) usable.push(t);
  }
  return usable;
}

/**
 * 문제 모양: 남은 후보 수와 보기마다 답 묶음 크기(정답 먼저, 오답은 모양 차례). 숫자 이름만 다르고 셈이 같은 문제를
 * 한 묶음에 두 번 두지 않으려고 쓴다
 */
export function worstShapeOf(
  problem: WorstProblem,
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
  return [candidates.length, sizes(correct), ...wrongs].join(" ");
}

/** 지름길 수: 겉모습 표(`WIN_SHORTCUT_NAMES`) 뒤에 셈 지름길(`WORST_CALC_SHORTCUTS`) */
export const WORST_SHORTCUT_NAMES: readonly string[] = [
  ...WIN_SHORTCUT_NAMES,
  ...WORST_CALC_SHORTCUTS.map((s) => s.name),
];

/** 정답을 `at` 자리에 둔 문제의 지름길 확률(`WORST_SHORTCUT_NAMES` 차례) */
function chancesAt(p: WorstProblem, at: number): Float64Array {
  const moved = placedProblem(p, at);
  const candidates = candidatesFor(RULES, p.clues);
  const look = winShortcutChances(
    { options: moved.options, clues: p.clues, candidates, digits: DIGITS },
    moved.answer,
  );
  const out = new Float64Array(WORST_SHORTCUT_NAMES.length);
  out.set(look);
  out.set(
    worstCalcChances(candidates, moved.options, moved.answer),
    look.length,
  );
  return out;
}

interface PoolItem {
  problem: WorstProblem;
  /** 지름길마다 맞힐 확률(정답을 세 자리에 둔 평균) */
  chances: Float64Array;
  shape: string;
}

/** 문제 후보를 모은다 */
export function buildWorstPool(): PoolItem[] {
  const all = allNumbers(RULES);
  const pool: PoolItem[] = [];
  for (const { game, clues, candidates } of winScenes()) {
    for (const [a, x, y] of sceneTriples(candidates, all, game)) {
      const problem: WorstProblem = {
        concept: "worst",
        clues,
        options: [a, ...[x, y].sort()],
        answer: 0,
        game,
      };
      const sum = new Float64Array(WORST_SHORTCUT_NAMES.length);
      for (let at = 0; at < 3; at++) {
        const c = chancesAt(problem, at);
        for (let i = 0; i < sum.length; i++)
          sum[i] = (sum[i] as number) + (c[i] as number) / 3;
      }
      pool.push({
        problem,
        chances: sum,
        shape: worstShapeOf(problem, candidates),
      });
    }
  }
  return pool;
}

/** 묶음의 지름길 맞힌 수 가운데 가장 큰 것과 제곱 합(작을수록 좋다) */
function scoreOf(tally: Float64Array): { max: number; squares: number } {
  let max = 0;
  let squares = 0;
  for (const v of tally) {
    if (v > max) max = v;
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
 * 문제를 고른다. 판과 모양은 한 번씩만 쓴다. 한 문제씩 더하고(가장 높은 지름길이 덜 오르는 것), 그 뒤 바꿔 끼워 나아지면
 * 바꾼다
 */
function chooseWorst(
  pool: readonly PoolItem[],
  log?: (line: string) => void,
): PoolItem[] {
  const n = WORST_SHORTCUT_NAMES.length;
  const chosen: PoolItem[] = [];
  const tally = new Float64Array(n);
  const trial = new Float64Array(n);
  const fill = (minus: PoolItem | null, plus: PoolItem) => {
    for (let i = 0; i < n; i++)
      trial[i] =
        (tally[i] as number) -
        (minus ? (minus.chances[i] as number) : 0) +
        (plus.chances[i] as number);
  };
  const blocked = (skip: number) => {
    const others = chosen.filter((_, i) => i !== skip);
    const games = new Set(others.map((c) => c.problem.game));
    const shapes = new Set(others.map((c) => c.shape));
    return (item: PoolItem) =>
      games.has(item.problem.game) || shapes.has(item.shape);
  };
  for (let k = 0; k < WORST_SELECT.count; k++) {
    const taken = blocked(-1);
    let pick: PoolItem | null = null;
    let pickScore = { max: Number.POSITIVE_INFINITY, squares: 0 };
    for (const item of pool) {
      if (taken(item)) continue;
      fill(null, item);
      const s = scoreOf(trial);
      if (better(s, pickScore)) {
        pick = item;
        pickScore = s;
      }
    }
    if (!pick) throw new Error("문제 후보가 모자라다");
    chosen.push(pick);
    fill(null, pick);
    tally.set(trial);
  }
  for (let pass = 0; pass < 50; pass++) {
    let improved = false;
    for (let s = 0; s < chosen.length; s++) {
      const taken = blocked(s);
      let current = scoreOf(tally);
      for (const item of pool) {
        const now = chosen[s] as PoolItem;
        if (item === now || taken(item)) continue;
        fill(now, item);
        const next = scoreOf(trial);
        if (better(next, current)) {
          tally.set(trial);
          chosen[s] = item;
          current = next;
          improved = true;
        }
      }
    }
    log?.(
      `바꿔 끼우기 ${pass + 1}번째: ${Math.max(...tally).toFixed(2)}/${WORST_SELECT.count} (${WORST_SHORTCUT_NAMES.filter(
        (_, i) => (tally[i] as number) >= Math.max(...tally) - 1e-9,
      )
        .slice(0, 3)
        .join(" / ")})`,
    );
    if (!improved) break;
  }
  return chosen;
}

/** 단원 안 문제 차례: 판 번호 차례 */
export const worstOrder = (problems: readonly WorstProblem[]) =>
  [...problems].sort((a, b) => a.game - b.game);

/** 정답 자리를 찾아볼 섞기 수 */
const SLOT_TRIES = 2000;

/**
 * 묶음의 정답 화면 자리: 공용 셈(`answerSlotsBest`, 씨앗 `WORST_SLOT_SEED`)의 섞기 앞 `SLOT_TRIES`개 가운데 그 자리로 정답을
 * 옮겨도 어느 지름길도 묶음 문제의 3분의 2 넘게 맞히지 않고 공용 화면 점검(`groupFaultsOf`)도 지나는 것 중 가장 센 지름길이
 * 가장 덜 맞히는 것(없으면 null). 장면 고르기와 단원 시험이 같은 셈으로 자리를 정하고 확인한다
 */
export function worstSlots(problems: readonly WorstProblem[]): number[] | null {
  const chances = problems.map((p) =>
    p.options.map((_, at) => chancesAt(p, at)),
  );
  const tally = new Float64Array(WORST_SHORTCUT_NAMES.length);
  return answerSlotsBest(
    WORST_SLOT_SEED,
    problems.map((p) => p.options.length),
    (slots) => {
      tally.fill(0);
      slots.forEach((s, i) => {
        const c = chances[i]?.[s] as Float64Array;
        for (let k = 0; k < tally.length; k++)
          tally[k] = (tally[k] as number) + (c[k] as number);
      });
      if (!tally.every((h) => guessMissesEnough(h, problems.length)))
        return null;
      const placed = problems.map((p, i) =>
        placedProblem(p, slots[i] as number),
      );
      const faults = groupFaultsOf({
        name: "worst",
        slots: placed.map((p) => p.answer),
        counts: placed.map((p) => p.options.length),
        shown: placed.map((p) => [...p.options]),
      });
      if (faults.length > 0) return null;
      return Math.max(...tally);
    },
    SLOT_TRIES,
  );
}

/** 문제 고르기: 여섯, 판 번호 차례, 정답 화면 자리는 `worstSlots`. 기준을 넘지 못하면 멈춘다 */
export function selectWorstProblems(
  log?: (line: string) => void,
): WorstProblem[] {
  const pool = buildWorstPool();
  log?.(`문제 후보: ${pool.length}`);
  const ordered = worstOrder(chooseWorst(pool, log).map((c) => c.problem));
  const slots = worstSlots(ordered);
  log?.(`정답 자리: ${slots ? slots.join("") : "찾지 못함"}`);
  if (!slots)
    throw new Error("공용 셈의 정답 자리로는 지름길 기준을 넘지 못한다");
  return ordered.map((p, i) => placedProblem(p, slots[i] as number));
}
