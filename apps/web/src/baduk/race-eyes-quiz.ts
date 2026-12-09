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
 * 보기가 셋보다 적으면 정답 둘레의 수를 위·아래 번갈아 더한다. 화면 정답 자리는 묶음의 물음 전체를 한 묶음으로 공용 셈
 * (`tutorial/answer-slots.ts`)이 정한다(고르게, 차례 규칙 없이).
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
 * 정답 `right`와 함께 넣을 값 `extra`로 수 보기를 만든다. 셋보다 적으면 `up`이면 정답 위로(right+1, right+2…),
 * 아니면 아래로 더하고, 아래로 0 밑까지 내려가면 위로 더한다
 */
export function countOptions(
  right: number,
  extra: readonly number[],
  up: boolean,
): CountOptions {
  const values = new Set([right, ...extra.filter((v) => v >= 0)]);
  let next = up ? right + 1 : right - 1;
  let step = up ? 1 : -1;
  while (values.size < 3) {
    if (next < 0) {
      step = 1;
      next = right + 1;
    }
    values.add(next);
    next += step;
  }
  const sorted = [...values].sort((a, b) => a - b);
  return { values: sorted, answer: sorted.indexOf(right) };
}

/** 묶음 안 차례(보기 위·아래를 번갈아 더하는 데 쓴다) */
function indexOf(p: Eyes, list: readonly BadukPuzzle[]): number {
  return Math.max(
    0,
    list.findIndex((q) => q.id === p.id),
  );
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
  const board = puzzleState(p).board;
  const prob = raceProblem(p);
  const right = judgeByCount(board, prob);
  const naive = judgeByCount(board, prob, rulesWithout(p.eyes.concept));
  const raw = rawLiberties(board, prob);
  const i = indexOf(p, list);
  const black = countOptions(
    right.black,
    [naive.black, raw.black],
    i % 2 === 0,
  );
  const white = countOptions(
    right.white,
    [naive.white, raw.white],
    i % 2 === 1,
  );
  const tally = { libs: right.libs, black: right.black, white: right.white };
  const winner = right.winner === 1 ? "흑" : "백";
  const asked: EyesQuestion[] = [
    {
      kind: "black",
      q: "□ 흑 무리는 몇 수인가요?",
      options: black.values.map((v) => `${v}수`),
      answer: black.answer,
      why: `흑은 ${copula(raceTallyWords(tally, 1))}.`,
    },
    {
      kind: "white",
      q: "△ 백 무리는 몇 수인가요?",
      options: white.values.map((v) => `${v}수`),
      answer: white.answer,
      why: `백은 ${copula(raceTallyWords(tally, 2))}.`,
    },
    {
      kind: "winner",
      q: "흑이 먼저 두면 누가 먼저 따낼까요?",
      options: WINNER_OPTIONS,
      answer: right.winner === 1 ? 0 : 1,
      why:
        right.winner === 1
          ? `흑 차례이고 흑 수(${right.black})가 백 수(${right.white})보다 적지 않아 ${subj(winner)} 먼저 따내요.`
          : `흑이 먼저 두어도 흑 수(${right.black})가 백 수(${right.white})보다 적어 ${subj(winner)} 먼저 따내요.`,
    },
  ];
  // 화면 보기 차례: 묶음의 물음 전체를 한 묶음으로 공용 셈이 정한 자리에 정답을 둔다(나머지 보기는 작은 것부터)
  const at = eyesSlots(list);
  const first = eyesIn(list).findIndex((q) => q.id === p.id) * asked.length;
  return asked.map((q, k) => placeAnswer(q, at[first + k] ?? q.answer));
}

/** 묶음 안 판단 문제(유가무가·큰 눈) */
const eyesIn = (list: readonly BadukPuzzle[]): Eyes[] =>
  list.filter((q): q is Eyes => q.kind === "race" && q.eyes !== undefined);

/** 물음 셋의 보기 수(흑 수·백 수는 셋, 누가 따내나는 둘) */
const ASKED_COUNTS = [3, 3, WINNER_OPTIONS.length];

const slotCache = new WeakMap<readonly BadukPuzzle[], number[]>();
/** 묶음의 판단 문제 물음(문제 차례, 문제마다 흑 수·백 수·누가 따내나)의 정답 화면 자리 */
export function eyesSlots(list: readonly BadukPuzzle[]): number[] {
  const cached = slotCache.get(list);
  if (cached) return cached;
  const ids = eyesIn(list).map((q) => q.id);
  const slots = answerSlots(
    `baduk/race-eyes/${ids.join(",")}`,
    ids.flatMap(() => ASKED_COUNTS),
  );
  slotCache.set(list, slots);
  return slots;
}
