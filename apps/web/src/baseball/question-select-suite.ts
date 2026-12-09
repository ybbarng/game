// 시험 도우미(시험에서만 불러 쓴다): 숫자야구 중급 문제 장면 고르기.
// 컴퓨터(중수, 모자라면 고수·입문)가 세 자리·1~9 비밀 수 504개를 하나씩 푼 판(비밀 수마다 난수 씨앗을 정함)에서
// 앞선 질문 한~세 개와 답을 장면으로 모으고, docs/60-curriculum-baseball.md 2절 중급 머리말의 기준을 지나는 장면만
// 문제로 고른다. 지름길 풀이(question-quality.ts `SHORTCUTS`)가 개념 묶음 문제의 3분의 2 넘게 맞히지 않게 보기와
// 화면 차례를 고르고, 정답 화면 자리는 묶음 안에서 가·나·다를 돌린다.
// question-problems.ts의 문제 목록은 이 도구가 고른 것이고, question-lessons.test.ts가 다시 골라 같은지 본다.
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

import {
  canHit,
  largestGroup,
  type QuestionConcept,
  type QuestionProblem,
  SHORTCUTS,
  type ShortcutInput,
  shortcutOk,
  spreadScore,
  sumSquares,
} from "./question-quality";

const RULES = PUZZLE_RULES;
const DIGITS = RULES.digits;

/** 고르기 기준 */
export const QUESTION_SELECT = {
  /** 개념마다 문제 수(2절 중급 표: 고르게 나눈다 15, 후보 밖 10) */
  perConcept: { even: 15, outside: 10 } as Record<QuestionConcept, number>,
  /**
   * 장면의 앞선 질문 수(한~세 개). 두 질문 뒤에는 정답 후보보다 큰 나쁜 후보가 있는 장면이 드물어
   * 「후보 가운데 가장 큰 수」 지름길을 막으려고 셋까지 쓴다. 질문 글이 남은 후보를 모두 보여 준다
   */
  maxClues: 3,
  /** 손으로 답 묶음을 셀 수 있는 남은 후보 수 */
  minCandidates: 5,
  maxCandidates: 10,
  /** 오답 보기는 평균 남는 후보가 정답의 이 배를 넘는다(20% 넘게 큼) */
  worseRatio: 1.2,
  /** 보기 수와 오답 후보를 몇 개까지 따져 볼지 */
  options: 3,
  wrongPool: 12,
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

/**
 * 오답 후보를 판마다 정해진 차례로 섞는다(수의 크기 차례로만 보면 123·124 같은 작은 수가 늘 오답이 된다).
 * 판 번호와 수로 만든 FNV-1a 값 차례
 */
function mixed<T extends { guess: string }>(
  items: readonly T[],
  game: number,
): T[] {
  const key = (guess: string) => {
    let h = 0x811c9dc5;
    for (const ch of `${game}|${guess}`)
      h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
    return h;
  };
  return [...items].sort((a, b) => key(a.guess) - key(b.guess));
}

/** 정답 보기 화면 자리: 개념 묶음 안 k번째 문제는 k % 보기 수 */
export const answerAt = (k: number) => k % QUESTION_SELECT.options;

/** 정답과 오답 둘을 화면 자리에 놓은 차례들 */
function arrangements(
  correct: string,
  wrongs: readonly (readonly [string, string])[],
  at: number,
): string[][] {
  const out: string[][] = [];
  for (const [a, b] of wrongs)
    for (const [x, y] of [
      [a, b],
      [b, a],
    ] as const) {
      const shown = [x, y];
      shown.splice(at, 0, correct);
      out.push(shown);
    }
  return out;
}

/** 문제 고르기: 판 차례로 장면을 보며 개념마다 정해 둔 수만큼(한 판에서 하나만) */
export function selectProblems(
  log?: (line: string) => void,
): QuestionProblem[] {
  const all = allNumbers(RULES);
  const out: QuestionProblem[] = [];
  const usedGames = new Set<number>();
  const seen = new Set<string>();
  const tallies: Record<QuestionConcept, Map<string, number>> = {
    even: new Map(),
    outside: new Map(),
  };
  const counts: Record<QuestionConcept, number> = { even: 0, outside: 0 };
  const done = () =>
    (Object.keys(counts) as QuestionConcept[]).every(
      (c) => counts[c] >= QUESTION_SELECT.perConcept[c],
    );
  for (const { game, clues } of playedScenes()) {
    if (done()) break;
    if (usedGames.has(game)) continue;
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
    if (counts[concept] >= QUESTION_SELECT.perConcept[concept]) continue;
    // 가장 좋은 수가 여럿이면 그 하나하나를 정답으로 두고 보기 차례를 모두 따져 본다
    const shownList: string[][] = [];
    for (const correct of concept === "even" ? bestInside : best) {
      const worse = mixed(
        rated.filter((r) => clearlyWorse(r, correct)),
        game,
      );
      let pairs: (readonly [string, string])[];
      if (concept === "even") {
        // 정답은 남은 후보. 오답 하나는 정답보다 작은 후보라 ①(가장 작은 후보 찍기)이 그것을 고르고,
        // 다른 하나는 나쁜 후보나 후보 밖의 수다
        const smaller = worse
          .filter((r) => r.hit && r.guess < correct.guess)
          .slice(0, QUESTION_SELECT.wrongPool);
        const rest = [
          ...worse.filter((r) => r.hit),
          ...worse.filter((r) => !r.hit).slice(0, QUESTION_SELECT.wrongPool),
        ];
        pairs = smaller.flatMap((a) =>
          rest
            .filter((b) => b.guess !== a.guess)
            .map((b) => [a.guess, b.guess] as const),
        );
      } else {
        // 오답 하나는 ②가 고르는 가장 좋은 후보, 하나는 나쁜 후보 밖의 수
        const inside = rated.filter((r) => r.hit);
        const bestIn = Math.min(...inside.map((r) => r.expected));
        const w1 = inside.find((r) => r.expected === bestIn) as Rated;
        if (!clearlyWorse(w1, correct)) continue;
        pairs = worse
          .filter((r) => !r.hit)
          .slice(0, QUESTION_SELECT.wrongPool)
          .map((r) => [w1.guess, r.guess] as const);
      }
      shownList.push(
        ...arrangements(correct.guess, pairs, answerAt(counts[concept])),
      );
    }
    const at = answerAt(counts[concept]);
    const target = QUESTION_SELECT.perConcept[concept];
    const tally = tallies[concept];
    let chosen: { shown: string[]; worst: number; sum: number } | null = null;
    for (const shown of shownList) {
      const input: ShortcutInput = {
        options: shown,
        clues,
        candidates,
        digits: DIGITS,
      };
      let worst = 0;
      let sum = 0;
      let ok = true;
      for (const s of SHORTCUTS) {
        const after = (tally.get(s.name) ?? 0) + (s.pick(input) === at ? 1 : 0);
        if (!shortcutOk(after, target)) ok = false;
        worst = Math.max(worst, after);
        sum += after;
      }
      if (!ok) continue;
      if (
        !chosen ||
        worst < chosen.worst ||
        (worst === chosen.worst && sum < chosen.sum)
      )
        chosen = { shown, worst, sum };
    }
    if (!chosen) {
      log?.(`버림 ${concept} 판 ${game}: ${key} 보기 차례 ${shownList.length}`);
      continue;
    }
    const input: ShortcutInput = {
      options: chosen.shown,
      clues,
      candidates,
      digits: DIGITS,
    };
    for (const s of SHORTCUTS)
      if (s.pick(input) === at) tally.set(s.name, (tally.get(s.name) ?? 0) + 1);
    counts[concept]++;
    usedGames.add(game);
    out.push({
      concept,
      clues,
      options: chosen.shown,
      answer: at,
      game,
    });
    log?.(
      `${concept} 판 ${game}: ${key} → ${chosen.shown.join(" ")} (정답 ${at})`,
    );
  }
  return out;
}
