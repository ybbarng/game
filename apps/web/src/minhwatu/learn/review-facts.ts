/*
 * 민화투 「복기」 단원 글 속 숫자(근거 항목). 규칙·카드·약 숫자는 앞 단원 근거 항목(yak-facts.ts·strategy-facts.ts)을 그대로
 * 쓰고, 이 단원에만 나오는 숫자(다시 보기 해설의 평가 경계, 다른 보기가 나쁜 수보다 높은 평균 차이)를
 * 더한다. 시험(review-lessons.test.ts)이 근거 항목마다 따로 다시 센다.
 */
import { VERDICT_STEPS } from "../verdict";
import type { StrategyFact } from "./strategy-facts";
import { pointsText } from "./yak-facts";
import { sameMove } from "./yak-quiz";

/** 기록 한 문제(근거 항목이 보는 것만): 보기와, 수마다 꼴찌 수보다 높은 평균 차이 */
export interface AboveProblem {
  options: { card: string; target?: string }[];
  comparison: {
    stats: { move: { card: string; target?: string } }[];
    above: { diff: number }[];
  };
}

/** 기록 보기 `option`이 나쁜 수(보기 0번, 손패의 수 가운데 평균 꼴찌)보다 높은 평균 차이 */
export function aboveOf(p: AboveProblem, option: number): number {
  const o = p.options[option];
  const i = p.comparison.stats.findIndex((s) => o && sameMove(s.move, o));
  const g = p.comparison.above[i];
  if (!g) throw new Error("기록에 없는 보기");
  return g.diff;
}

/**
 * 이 단원에만 나오는 숫자
 * - verdictStep: 다시 보기 해설이 좋은·괜찮은·아쉬운 수로 보는 어림 값 차이의 위 경계(점)
 * - above: 기록 문제의 보기가 나쁜 수보다 높은 굴려 보기 평균 차이(점, 소수 첫째 자리)
 */
export type ReviewOnlyFact =
  | { kind: "verdictStep"; step: keyof typeof VERDICT_STEPS; shown: string }
  | { kind: "above"; problem: number; option: number; shown: string }
  | {
      kind: "greedy";
      problem: number;
      which: "mine" | "expert";
      shown: string;
    }
  | { kind: "loss"; problem: number; shown: string };

/** 「해설 평가 읽기」 기록 한 문제(근거 항목이 보는 것만) */
export interface ValuedCase {
  mineValue: number;
  expertValue: number;
}

export type ReviewFact = StrategyFact | ReviewOnlyFact;

export const toldReview = (fact: ReviewFact) => `**${fact.shown}**`;

export const reviewFact = {
  verdictStep: (step: keyof typeof VERDICT_STEPS): ReviewOnlyFact => ({
    kind: "verdictStep",
    step,
    shown: `${VERDICT_STEPS[step]}점`,
  }),
  above: (
    p: AboveProblem,
    problem: number,
    option: number,
  ): ReviewOnlyFact => ({
    kind: "above",
    problem,
    option,
    shown: pointsText(aboveOf(p, option)),
  }),
  /** 「해설 평가 읽기」 문제의 내 수·고수의 수 중수 어림 값(정수만 고른다) */
  greedy: (
    c: ValuedCase,
    problem: number,
    which: "mine" | "expert",
  ): ReviewOnlyFact => ({
    kind: "greedy",
    problem,
    which,
    shown: `${which === "mine" ? c.mineValue : c.expertValue}점`,
  }),
  /** 해설이 쓰는 차이: 고수의 수 − 내 수 */
  loss: (c: ValuedCase, problem: number): ReviewOnlyFact => ({
    kind: "loss",
    problem,
    shown: `${c.expertValue - c.mineValue}점`,
  }),
};
