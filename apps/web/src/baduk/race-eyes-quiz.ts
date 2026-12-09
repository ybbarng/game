import { copula, subj } from "@/lib/josa";
import { answerSlots, placeAnswer } from "@/tutorial/answer-slots";

import type { BadukPuzzle } from "./puzzles";
import {
  type CountRules,
  FULL_RULES,
  judgeByCount,
  type RaceJudgment,
  rawLiberties,
} from "./race-eyes";
import { puzzleState, raceProblem } from "./study";
import { raceTallyWords } from "./study-explain";

/*
 * 수상전 「유가무가·큰 눈」 판단 문제(docs/25 7-1): 흑이 먼저 둘 때 □ 흑 무리 수, △ 백 무리 수, 누가 먼저 따내나.
 * 정답은 단원의 세는 법(`judgeByCount`)이 정하고, 수 보기에는 그 문제의 개념을 모르고 센 값과 공배 칸을 그대로 센 값을 넣는다.
 * 수 보기는 작은 것부터 둔다(차례 있는 보기). 정답 화면 자리는 묶음의 물음 전체를 한 묶음으로 공용 셈
 * (`tutorial/answer-slots.ts`)이 정하고(고르게, 차례 규칙 없이), 보기가 셋보다 적으면 그 순위에 정답이 오도록 정답 바로
 * 아래·위의 수를 채운다. 누가 따내나는 공용 섞기로 둔다.
 * race-eyes.test.ts가 개념 짝(그 개념만 모르는 셈은 적어도 하나를 틀린다)과 지름길을 이 물음으로 본다.
 */

type Race = Extract<BadukPuzzle, { kind: "race" }>;
type Eyes = Race & { eyes: NonNullable<Race["eyes"]> };

export interface EyesQuestion {
  /** 물음 종류: 흑 수, 백 수, 누가 따내나 */
  kind: "black" | "white" | "winner";
  q: string;
  options: string[];
  answer: number;
  /** 수 보기는 작은 것부터(화면에서 차례를 깨지 않는다) */
  ordered?: boolean;
  why: string;
}

/** 수 보기의 값(작은 것부터) */
export interface CountOptions {
  values: number[];
  answer: number;
}

export const WINNER_OPTIONS = ["흑이 먼저 따내요.", "백이 먼저 따내요."];

/** 그 문제의 개념만 뺀 세는 법 */
export const rulesWithout = (concept: Eyes["eyes"]["concept"]): CountRules =>
  concept === "yugamuga"
    ? { ...FULL_RULES, yugamuga: false }
    : { ...FULL_RULES, bigEye: false };

/**
 * 수 보기: 정답 `right`와 이름 붙은 틀린 셈 값 `wrong`(그 개념만 모르는 셈, 공배 칸 그대로, 0 밑은 뺀다)만 작은 것부터 둔다
 * (차례 있는 보기). 틀린 셈이 하나라도 정답과 다르면 그것만 둔다(보기 둘이나 셋). 모두 정답과 같을 때(그 개념이 이 색의
 * 수에 닿지 않을 때)만 수를 셀 때 흔한 실수 「공배 하나를 빼먹음」(−1)·「공배 하나를 두 번 셈」(+1)을 쓴다
 */
export function countOptions(
  right: number,
  wrong: readonly number[],
  /** 틀린 셈이 모두 정답과 같을 때 쓸 흔한 실수: −1 공배 하나를 빼먹음, +1 공배 하나를 두 번 셈(0 밑이면 +1) */
  slip: -1 | 1 = -1,
): CountOptions {
  const named = wrong.filter((v) => v >= 0 && v !== right);
  // 정답이 두 틀린 셈 사이에 끼면(늘 가운데) 앞 것(그 개념만 모르는 셈)만 둔다: 「가운데 값」 지름길이 묶음을 다 맞히지 않게
  const straddle = named.some((v) => v < right) && named.some((v) => v > right);
  const kept = straddle ? named.slice(0, 1) : named;
  const values = new Set([right, ...kept]);
  if (values.size < 2) values.add(right + slip >= 0 ? right + slip : right + 1);
  const sorted = [...values].sort((a, b) => a - b);
  return { values: sorted, answer: sorted.indexOf(right) };
}

/** 판단 문제의 세는 값: 정답 셈, 그 개념만 모르는 셈, 공배 칸 그대로 */
function countsOf(p: Eyes) {
  const board = puzzleState(p).board;
  const prob = raceProblem(p);
  return {
    right: judgeByCount(board, prob),
    naive: judgeByCount(board, prob, rulesWithout(p.eyes.concept)),
    raw: rawLiberties(board, prob),
  };
}

const slipCache = new WeakMap<readonly BadukPuzzle[], (-1 | 1)[]>();
/**
 * 묶음의 판단 문제마다 흑·백 수 물음에서 쓸 흔한 실수(틀린 셈이 모두 정답과 같을 때만 쓰인다, 문제 차례 × 2 + 색).
 * 개념마다 다른 물음의 정답이 가장 작은 값인 수와 가장 큰 값인 수를 세어, 적은 쪽이 되게 고른다(−1이면 정답이 가장 큰
 * 값, +1이면 가장 작은 값). 한쪽만 쓰면 「가장 큰 값」 지름길이 묶음을 거의 다 맞힌다
 */
function slipsOf(list: readonly BadukPuzzle[]): (-1 | 1)[] {
  const cached = slipCache.get(list);
  if (cached) return cached;
  const eyes = eyesIn(list);
  const out: (-1 | 1)[] = eyes.flatMap(() => [-1, -1] as (-1 | 1)[]);
  const tally = new Map<string, { min: number; max: number }>();
  eyes.forEach((p, i) => {
    const t = tally.get(p.eyes.concept) ?? { min: 0, max: 0 };
    tally.set(p.eyes.concept, t);
    const { right, naive, raw } = countsOf(p);
    (
      [
        [right.black, naive.black, raw.black],
        [right.white, naive.white, raw.white],
      ] as const
    ).forEach(([r, n, w], k) => {
      const needs = [n, w].every((v) => v < 0 || v === r);
      const slip: -1 | 1 = !needs || t.max <= t.min ? -1 : 1;
      out[i * 2 + k] = slip;
      const c = countOptions(r, [n, w], slip);
      if (c.answer === 0) t.min++;
      if (c.answer === c.values.length - 1) t.max++;
    });
  });
  slipCache.set(list, out);
  return out;
}

/** 판단 문제의 정답 판단(정답 셈) */
export function eyesJudgment(p: Race): RaceJudgment {
  return judgeByCount(puzzleState(p).board, raceProblem(p));
}

/** 판단 문제 물음 셋. `list`는 그 문제가 든 묶음의 문제들 */
export function eyesQuestions(
  p: Eyes,
  list: readonly BadukPuzzle[],
): EyesQuestion[] {
  const { right, naive, raw } = countsOf(p);
  // 누가 따내나의 정답 화면 자리는 묶음의 그 물음 전체를 한 묶음으로 공용 셈이 정한다. 수 보기는 작은 것부터 그대로 둔다
  const index = eyesIn(list).findIndex((q) => q.id === p.id);
  const at = eyesSlots(list)[index];
  const slips = slipsOf(list);
  const slip = (k: number): -1 | 1 => slips[index * 2 + k] ?? -1;
  const black = countOptions(right.black, [naive.black, raw.black], slip(0));
  const white = countOptions(right.white, [naive.white, raw.white], slip(1));
  const tally = { libs: right.libs, black: right.black, white: right.white };
  const winner = right.winner === 1 ? "흑" : "백";
  const winnerQuestion: EyesQuestion = {
    kind: "winner",
    q: "흑이 먼저 두면 누가 먼저 따낼까요?",
    options: WINNER_OPTIONS,
    answer: right.winner === 1 ? 0 : 1,
    why:
      right.winner === 1
        ? `흑 차례이고 흑 수(${right.black})가 백 수(${right.white})보다 적지 않아 ${subj(winner)} 먼저 따내요.`
        : `흑이 먼저 두어도 흑 수(${right.black})가 백 수(${right.white})보다 적어 ${subj(winner)} 먼저 따내요.`,
  };
  return [
    {
      kind: "black",
      q: "□ 흑 무리는 몇 수인가요?",
      options: black.values.map((v) => `${v}수`),
      answer: black.answer,
      ordered: true,
      why: `흑은 ${copula(raceTallyWords(tally, 1))}.`,
    },
    {
      kind: "white",
      q: "△ 백 무리는 몇 수인가요?",
      options: white.values.map((v) => `${v}수`),
      answer: white.answer,
      ordered: true,
      why: `백은 ${copula(raceTallyWords(tally, 2))}.`,
    },
    // 누가 따내나는 차례 없는 보기라 공용 섞기로 둔다
    placeAnswer(winnerQuestion, at as number, `baduk/race-eyes/${p.id}/winner`),
  ];
}

/** 묶음 안 판단 문제(유가무가·큰 눈) */
const eyesIn = (list: readonly BadukPuzzle[]): Eyes[] =>
  list.filter((q): q is Eyes => q.kind === "race" && q.eyes !== undefined);

const slotCache = new WeakMap<readonly BadukPuzzle[], number[]>();
/** 묶음의 판단 문제마다 「누가 따내나」(차례 없는 보기) 정답 화면 자리 */
export function eyesSlots(list: readonly BadukPuzzle[]): number[] {
  const cached = slotCache.get(list);
  if (cached) return cached;
  const eyes = eyesIn(list);
  const slots = answerSlots(
    `baduk/race-eyes/${eyes.map((q) => q.id).join(",")}`,
    eyes.map(() => WINNER_OPTIONS.length),
  );
  slotCache.set(list, slots);
  return slots;
}
