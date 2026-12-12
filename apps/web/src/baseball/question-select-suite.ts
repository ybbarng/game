// 시험 도우미(bench·시험에서만 불러 쓴다): 숫자야구 중급 문제 장면 고르기.
// 컴퓨터 중수·고수·입문이 세 자리·1~9 비밀 수 504개를 하나씩 푼 판(판마다 난수 씨앗을 정함)에서 앞선 질문 한~세 개와
// 답을 장면으로 모으고, docs/60-curriculum-baseball.md 2절 중급 머리말의 기준을 지나는 장면만 문제 후보로 둔다.
// 그다음 개념마다 문제를 골라, 지름길 풀이(question-quality.ts `shortcutChances`, 빼기 두 번까지와 고르기의 조합)
// 어느 것도 그 묶음 문제의 3분의 2 넘게 맞히지 않게(기대값) 한다. 처음에는 한 문제씩 가장 높은 지름길이 덜 오르는 것을
// 고르고, 그 뒤 고른 문제를 하나씩 다른 후보로 바꿔 끼워 가장 높은 지름길이 내려가면 바꾼다.
// 몇 초 넘게 걸려 bench(question-select.strength.ts)가 돌리고, 고른 목록은 question-bench.json에 남긴다.
import {
  type BaseballBot,
  baseballBeginnerBot,
  baseballExpertBot,
  baseballIntermediateBot,
} from "@game/baseball-ai";
import {
  allNumbers,
  type Clue,
  candidatesFor,
  cluesOf,
  createBaseballScenario,
  PUZZLE_RULES,
  partitionOf,
  pendingSeats,
  step,
  viewOf,
} from "@game/baseball-engine";
import { createRng } from "@game/mighty-engine";

import { answerSlotsBest, placeAnswer } from "@/tutorial/answer-slots";

import { canHit, largestGroup, spreadScore, sumSquares } from "./answer-groups";
import {
  type QuestionConcept,
  type QuestionProblem,
  SHORTCUT_NAMES,
  shortcutChances,
  shortcutOk,
} from "./question-quality";

const RULES = PUZZLE_RULES;
const DIGITS = RULES.digits;

/** 고르기 기준 */
export const QUESTION_SELECT = {
  /** 개념마다 문제 수(2절 중급 표: 고르게 나눈다 15, 후보 밖 10) */
  perConcept: { even: 15, outside: 10 } as Record<QuestionConcept, number>,
  /**
   * 장면의 앞선 질문 수(한~세 개). 두 질문 뒤에는 남은 후보끼리 크게 갈리는 장면이 드물어 셋까지 쓴다.
   * 질문 글이 남은 후보를 모두 보여 준다
   */
  maxClues: 3,
  /** 손으로 답 묶음을 셀 수 있는 남은 후보 수 */
  minCandidates: 5,
  maxCandidates: 10,
  /** 오답 보기는 평균 남는 후보가 정답의 이 배를 넘는다(20% 넘게 큼) */
  worseRatio: 1.2,
  /** 보기 수 */
  options: 3,
  /** 오답으로 따져 볼 후보 밖의 수(판마다 섞은 차례로 앞에서부터) */
  outsidePool: 8,
  /** 장면마다 문제 후보로 둘 보기 차례 수(판마다 섞은 차례로 앞에서부터) */
  perScene: 16,
};

/** 장면을 모을 판을 두는 컴퓨터(차례대로 504판씩) */
export const SCENE_BOTS = [
  baseballIntermediateBot,
  baseballExpertBot,
  baseballBeginnerBot,
] as const;

/** 컴퓨터 `bot`이 비밀 수 `secret`을 푼 판에서 물은 수와 답(씨앗 `seed`) */
function playedClues(bot: BaseballBot, secret: string, seed: number): Clue[] {
  let state = createBaseballScenario({ rules: RULES, secret });
  const rng = createRng(seed);
  for (let guard = 0; guard < 1000; guard++) {
    if (state.phase !== "play" && state.phase !== "answer")
      return cluesOf(state, 0);
    const seat = pendingSeats(state)[0];
    if (seat === undefined) throw new Error("둘 자리가 없다");
    const result = step(state, seat, bot.decide(viewOf(state, seat), rng));
    if (!result.ok) throw new Error(result.error);
    state = result.state;
  }
  throw new Error("판이 끝나지 않는다");
}

/**
 * 판마다 장면(앞선 질문 1~maxClues개, 맞힌 뒤는 뺌). 판 번호 = 컴퓨터 차례 × 504 + 비밀 수의 차례,
 * 씨앗은 판 번호 + 1
 */
export function* playedScenes(): Generator<{ game: number; clues: Clue[] }> {
  const secrets = allNumbers(RULES);
  for (const [b, bot] of SCENE_BOTS.entries())
    for (const [i, secret] of secrets.entries()) {
      const game = b * secrets.length + i;
      const clues = playedClues(bot, secret, game + 1);
      for (let n = 1; n <= QUESTION_SELECT.maxClues && n <= clues.length; n++) {
        const prefix = clues.slice(0, n);
        if (prefix.some((c) => c.strikes === DIGITS)) break;
        yield { game, clues: prefix };
      }
    }
}

interface Rated {
  guess: string;
  expected: number;
  spread: number;
  largest: number;
  hit: boolean;
}

/** `x`가 `best`보다 세 기준 모두에서 나쁘고, 평균 남는 후보가 정해 둔 배를 넘는다 */
export function clearlyWorse(
  x: Omit<Rated, "guess" | "hit">,
  best: Omit<Rated, "guess" | "hit">,
): boolean {
  return (
    x.expected > QUESTION_SELECT.worseRatio * best.expected &&
    x.spread > best.spread + 1e-9 &&
    x.largest > best.largest
  );
}

/** 질문 하나를 세 기준으로 잰 값(엔진 `partitionOf`) */
export function rate(guess: string, candidates: readonly string[]): Rated {
  const groups = partitionOf(guess, candidates);
  return {
    guess,
    expected: sumSquares(groups),
    spread: spreadScore(groups),
    largest: largestGroup(groups),
    hit: canHit(groups, DIGITS),
  };
}

/** 판 번호와 글자로 만든 FNV-1a 값(판마다 정해진 섞기 차례) */
function mixKey(game: number, text: string): number {
  let h = 0x811c9dc5;
  for (const ch of `${game}|${text}`)
    h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  return h;
}

/** 오답 후보를 판마다 정해진 차례로 섞는다(수의 크기 차례로만 보면 123·124 같은 작은 수가 늘 오답이 된다) */
const mixed = <T>(items: readonly T[], game: number, text: (t: T) => string) =>
  [...items].sort((a, b) => mixKey(game, text(a)) - mixKey(game, text(b)));

/** 정답과 오답 둘을 화면 세 자리에 놓는 모든 차례 */
function arrangements(
  correct: string,
  wrongs: readonly (readonly [string, string])[],
): { shown: string[]; answer: number }[] {
  const out: { shown: string[]; answer: number }[] = [];
  for (const [a, b] of wrongs)
    for (const [x, y] of [
      [a, b],
      [b, a],
    ] as const)
      for (let at = 0; at < QUESTION_SELECT.options; at++) {
        const shown = [x, y];
        shown.splice(at, 0, correct);
        out.push({ shown, answer: at });
      }
  return out;
}

/** 이 장면에서 낼 수 있는 보기 차례들 */
function sceneArrangements(
  concept: QuestionConcept,
  best: readonly Rated[],
  rated: readonly Rated[],
  game: number,
): { shown: string[]; answer: number }[] {
  const out: { shown: string[]; answer: number }[] = [];
  for (const correct of best) {
    const worse = mixed(
      rated.filter((r) => clearlyWorse(r, correct)),
      game,
      (r) => r.guess,
    );
    const outside = worse
      .filter((r) => !r.hit)
      .slice(0, QUESTION_SELECT.outsidePool);
    let pairs: (readonly [string, string])[];
    if (concept === "even") {
      // 정답은 남은 후보. 오답 가운데 후보가 하나 넘게 있어(후보 찍기로 정답이 정해지지 않게),
      // 다른 하나는 나쁜 후보나 후보 밖의 수다
      const inside = worse.filter((r) => r.hit);
      pairs = inside.flatMap((a, i) => [
        ...inside.slice(i + 1).map((b) => [a.guess, b.guess] as const),
        ...outside.map((b) => [a.guess, b.guess] as const),
      ]);
    } else {
      // 오답 하나는 ②가 고르는 가장 좋은 후보, 하나는 나쁜 후보 밖의 수
      const inside = rated.filter((r) => r.hit);
      const bestIn = Math.min(...inside.map((r) => r.expected));
      const w1 = inside.find((r) => r.expected === bestIn) as Rated;
      if (!clearlyWorse(w1, correct)) continue;
      pairs = outside.map((r) => [w1.guess, r.guess] as const);
    }
    out.push(...arrangements(correct.guess, pairs));
  }
  return mixed(out, game, (a) => a.shown.join("")).slice(
    0,
    QUESTION_SELECT.perScene,
  );
}

/** 문제 후보 하나: 장면, 보기 차례, 지름길마다 맞힐 확률 */
interface PoolItem {
  problem: QuestionProblem;
  chances: Float64Array;
}

/** 개념마다 문제 후보를 모은다(같은 장면은 한 번만) */
export function buildPool(): Record<QuestionConcept, PoolItem[]> {
  const all = allNumbers(RULES);
  const pool: Record<QuestionConcept, PoolItem[]> = { even: [], outside: [] };
  const seen = new Set<string>();
  for (const { game, clues } of playedScenes()) {
    const key = clues.map((c) => `${c.guess}:${c.strikes}${c.balls}`).join(" ");
    if (seen.has(key)) continue;
    seen.add(key);
    const candidates = candidatesFor(RULES, clues);
    if (
      candidates.length < QUESTION_SELECT.minCandidates ||
      candidates.length > QUESTION_SELECT.maxCandidates
    )
      continue;
    const rated = all.map((g) => rate(g, candidates));
    const minExpected = Math.min(...rated.map((r) => r.expected));
    const minSpread = Math.min(...rated.map((r) => r.spread));
    // ③과 ④가 함께 가장 좋다고 하는 수만 정답이 된다(둘이 갈리는 장면은 쓰지 않는다)
    const best = rated.filter(
      (r) =>
        r.expected === minExpected && Math.abs(r.spread - minSpread) <= 1e-9,
    );
    if (best.length === 0) continue;
    const bestInside = best.filter((r) => r.hit);
    const concept: QuestionConcept = bestInside.length > 0 ? "even" : "outside";
    for (const { shown, answer } of sceneArrangements(
      concept,
      concept === "even" ? bestInside : best,
      rated,
      game,
    ))
      pool[concept].push({
        problem: { concept, clues, options: shown, answer, game },
        chances: shortcutChances(
          { options: shown, clues, candidates, digits: DIGITS },
          answer,
        ),
      });
  }
  return pool;
}

/** 지름길마다 맞힌 수 합의 가장 큰 값과 제곱 합(작을수록 좋다) */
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
 * 한 개념의 문제 `count`개 고르기. 다른 개념이 쓴 판(`usedGames`)과 이미 고른 판은 쓰지 않는다.
 * 한 문제씩 더하고(가장 높은 지름길이 덜 오르는 것), 그 뒤 하나씩 바꿔 끼워 나아지면 바꾼다
 */
function chooseFor(
  items: readonly PoolItem[],
  count: number,
  usedGames: ReadonlySet<number>,
  log?: (line: string) => void,
): PoolItem[] {
  const n = SHORTCUT_NAMES.length;
  const chosen: PoolItem[] = [];
  const tally = new Float64Array(n);
  const games = () => new Set(chosen.map((c) => c.problem.game));
  const trial = new Float64Array(n);
  for (let k = 0; k < count; k++) {
    const taken = games();
    let pick: PoolItem | null = null;
    let pickScore = { max: Number.POSITIVE_INFINITY, squares: 0 };
    for (const item of items) {
      const g = item.problem.game;
      if (usedGames.has(g) || taken.has(g)) continue;
      for (let i = 0; i < n; i++)
        trial[i] = (tally[i] as number) + (item.chances[i] as number);
      const s = scoreOf(trial);
      if (better(s, pickScore)) {
        pick = item;
        pickScore = s;
      }
    }
    if (!pick) throw new Error(`문제 후보가 모자라다(${k}/${count})`);
    chosen.push(pick);
    for (let i = 0; i < n; i++)
      tally[i] = (tally[i] as number) + (pick.chances[i] as number);
  }
  // 바꿔 끼우기: 나아지는 것이 없을 때까지
  for (let pass = 0; pass < 50; pass++) {
    let improved = false;
    for (let s = 0; s < chosen.length; s++) {
      // 다른 자리가 쓴 판(이 자리를 바꿔도 그대로다)
      const taken = new Set(
        chosen.filter((_, i) => i !== s).map((c) => c.problem.game),
      );
      let current = scoreOf(tally);
      for (const item of items) {
        const g = item.problem.game;
        const now = chosen[s] as PoolItem;
        if (item === now || usedGames.has(g) || taken.has(g)) continue;
        for (let i = 0; i < n; i++)
          trial[i] =
            (tally[i] as number) -
            (now.chances[i] as number) +
            (item.chances[i] as number);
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
      `바꿔 끼우기 ${pass + 1}번째: 가장 높은 지름길 ${scoreOf(tally).max.toFixed(2)}/${count}`,
    );
    if (!improved) break;
  }
  return chosen;
}

/** 정답 화면 자리를 정하는 씨앗(개념 묶음마다) */
export const slotSeed = (concept: QuestionConcept) => `baseball/${concept}`;

/**
 * 정답을 `at` 자리에 둔 문제. 보기(물을 수)는 크기 차례가 아니라 차례 없는 보기로 보고(`ordered: false`), 정답을 뺀 보기를
 * 글자 차례로 맞춘 뒤 판 번호를 씨앗으로 전체를 섞는다(공용 `placeAnswer`). 들어온 보기 차례와 상관없이 같은 결과가 나온다
 */
export function placedProblem<
  P extends { options: readonly string[]; answer: number; game: number },
>(p: P, at: number): P {
  const correct = p.options[p.answer] as string;
  const wrongs = p.options.filter((_, i) => i !== p.answer).sort();
  const placed = placeAnswer(
    { options: [correct, ...wrongs], answer: 0, ordered: false },
    at,
    `baseball/${p.game}`,
  );
  return { ...p, options: [...placed.options], answer: placed.answer };
}

/**
 * 한 개념 묶음(판 번호 차례)의 정답 화면 자리: 공용 셈(`answerSlotsBest`, 씨앗 `slotSeed`)의 섞기 앞 `SLOT_TRIES`개
 * 가운데 그 자리로 정답을 옮겨도 어느 지름길도 묶음 문제의 3분의 2 넘게 맞히지 않는 것 중 가장 센 지름길이 가장 덜
 * 맞히는 것(없으면 null). 장면 고르기와 단원 시험이 같은 셈으로 기록의 자리를 정하고 확인한다
 */
export function questionSlots(
  concept: QuestionConcept,
  problems: readonly QuestionProblem[],
): number[] | null {
  // 문제마다 자리별 지름길 확률(자리 하나의 화면 차례는 그 자리만으로 정해진다)
  const chances = problems.map((p) => {
    const candidates = candidatesFor(RULES, p.clues);
    return p.options.map((_, at) => {
      const moved = placedProblem(p, at);
      return shortcutChances(
        { options: moved.options, clues: p.clues, candidates, digits: DIGITS },
        moved.answer,
      );
    });
  });
  const tally = new Float64Array(SHORTCUT_NAMES.length);
  return answerSlotsBest(
    slotSeed(concept),
    problems.map((p) => p.options.length),
    (slots) => {
      tally.fill(0);
      slots.forEach((s, i) => {
        const c = chances[i]?.[s] as Float64Array;
        for (let k = 0; k < tally.length; k++)
          tally[k] = (tally[k] as number) + (c[k] as number);
      });
      if (!tally.every((h) => shortcutOk(h, problems.length))) return null;
      return Math.max(...tally);
    },
    SLOT_TRIES,
  );
}

/** 정답 자리를 찾아볼 섞기 수 */
const SLOT_TRIES = 2000;

/**
 * 문제 고르기: 개념마다 정해 둔 수만큼(한 판에서 하나만), 판 번호 차례로. 정답 화면 자리는 고른 뒤 개념 묶음마다
 * 공용 셈으로 정한다(`questionSlots`, 고르게·차례 규칙 없이). 그 자리로는 지름길 기준을 넘지 못하면 멈춘다
 */
export function selectProblems(
  log?: (line: string) => void,
): QuestionProblem[] {
  const pool = buildPool();
  log?.(
    `문제 후보: 고르게 나눈다 ${pool.even.length}, 후보 밖 ${pool.outside.length}`,
  );
  const used = new Set<number>();
  const out: QuestionProblem[] = [];
  for (const concept of ["even", "outside"] as const) {
    const count = QUESTION_SELECT.perConcept[concept];
    const chosen = chooseFor(pool[concept], count, used, log);
    const ordered = chosen
      .map((c) => c.problem)
      .sort((a, b) => a.game - b.game);
    const slots = questionSlots(concept, ordered);
    log?.(`${concept} 정답 자리: ${slots ? slots.join("") : "찾지 못함"}`);
    if (!slots)
      throw new Error(
        `${concept}: 공용 셈의 정답 자리로는 지름길 기준을 넘지 못한다`,
      );
    const tally = new Float64Array(SHORTCUT_NAMES.length);
    for (const c of chosen) {
      used.add(c.problem.game);
      for (let i = 0; i < tally.length; i++)
        tally[i] = (tally[i] as number) + (c.chances[i] as number);
    }
    const over = SHORTCUT_NAMES.filter(
      (_, i) => !shortcutOk(tally[i] as number, count),
    );
    if (over.length > 0)
      throw new Error(
        `${concept}: 지름길 ${over.length}개가 기준을 넘는다. 예: ${over[0]}`,
      );
    out.push(...ordered.map((p, i) => placedProblem(p, slots[i] as number)));
  }
  return out.sort((a, b) => a.game - b.game);
}
