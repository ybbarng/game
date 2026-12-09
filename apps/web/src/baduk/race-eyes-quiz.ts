import { copula, obj, subj } from "@/lib/josa";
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

/** 수 보기 수 */
const COUNT_OPTIONS = 3;

/** 정답 `right`와 함께 꼭 넣을 값 `extra`(0 밑은 뺀다)로, 작은 것부터 놓았을 때 정답이 올 수 있는 순위들 */
export function countRanks(right: number, extra: readonly number[]): number[] {
  const forced = [...new Set(extra.filter((v) => v >= 0 && v !== right))];
  const below = forced.filter((v) => v < right).length;
  const above = forced.filter((v) => v > right).length;
  const out: number[] = [];
  // 아래에 정답보다 작은 0 이상의 값을 `rank`개 둘 수 있어야 한다(0 ~ right−1, right개)
  for (let rank = 0; rank < COUNT_OPTIONS; rank++)
    if (below <= rank && above <= COUNT_OPTIONS - 1 - rank && rank <= right)
      out.push(rank);
  return out;
}

/**
 * 정답 `right`와 함께 넣을 값 `extra`로 수 보기 셋을 만든다. 보기는 작은 것부터 두고(차례 있는 보기), 정답이 `rank`번째에
 * 오도록 모자란 값을 정답 바로 아래·위에서 채운다(공용 셈이 정한 자리, `countRanks` 가운데 하나여야 한다)
 */
export function countOptions(
  right: number,
  extra: readonly number[],
  rank: number,
): CountOptions {
  if (!countRanks(right, extra).includes(rank))
    throw new Error(`정답 ${obj(String(right))} ${rank}번째에 둘 수 없다`);
  const values = new Set([right, ...extra.filter((v) => v >= 0)]);
  const below = () => [...values].filter((v) => v < right).length;
  for (let v = right - 1; below() < rank && v >= 0; v--) values.add(v);
  for (let v = right + 1; values.size < COUNT_OPTIONS; v++) values.add(v);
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
  // 정답 화면 자리: 묶음의 물음 전체를 한 묶음으로 공용 셈이 정한다(수 보기는 작은 것부터 두고 그 순위에 정답이 오게 채운다)
  const at = eyesSlots(list);
  const first =
    eyesIn(list).findIndex((q) => q.id === p.id) * ASKED_COUNTS.length;
  const slot = (k: number) => at[first + k] as number;
  const black = countOptions(right.black, [naive.black, raw.black], slot(0));
  const white = countOptions(right.white, [naive.white, raw.white], slot(1));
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
    placeAnswer(winnerQuestion, slot(2), `baduk/race-eyes/${p.id}/winner`),
  ];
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
  const eyes = eyesIn(list);
  // 수 물음은 꼭 넣을 값 때문에 정답이 갈 수 있는 순위가 정해진다
  const ranks = eyes.flatMap((p) => {
    const { right, naive, raw } = countsOf(p);
    return [
      countRanks(right.black, [naive.black, raw.black]),
      countRanks(right.white, [naive.white, raw.white]),
      [0, 1],
    ];
  });
  const slots = answerSlots(
    `baduk/race-eyes/${eyes.map((q) => q.id).join(",")}`,
    eyes.flatMap(() => ASKED_COUNTS),
    { allowed: (i, s) => (ranks[i] as number[]).includes(s) },
  );
  slotCache.set(list, slots);
  return slots;
}
