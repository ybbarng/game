/*
 * 숫자야구 질문 하나의 값(docs/60-curriculum-baseball.md 0절 「답 묶음」·「평균 남는 후보」).
 * 배우기 중급 문제와 다시 보기 해설이 같은 셈을 쓴다. 답 묶음은 엔진 `partitionOf`가 나누고,
 * 맞히는 3S도 답 하나라 1개짜리 묶음으로 센다(0절 정의).
 */
import { type AnswerGroup, partitionOf } from "@game/baseball-engine";

/** 묶음 크기의 제곱 합. 묻기 전 남은 후보 수로 나누면 평균 남는 후보다. 정수라 견줄 때 끝자리 오차가 없다 */
export const sumSquares = (groups: readonly AnswerGroup[]) =>
  groups.reduce((s, g) => s + g.numbers.length * g.numbers.length, 0);

/** 평균 남는 후보: 묶음마다 n × n을 더해 묻기 전 남은 후보 수로 나눈 값(후보가 없으면 0) */
export function averageLeft(groups: readonly AnswerGroup[]): number {
  const total = groups.reduce((s, g) => s + g.numbers.length, 0);
  return total === 0 ? 0 : sumSquares(groups) / total;
}

/** `guess`를 물었을 때 `candidates`의 평균 남는 후보 */
export const averageLeftOf = (guess: string, candidates: readonly string[]) =>
  averageLeft(partitionOf(guess, candidates));

/**
 * 고르게 나뉜 정도: 묶음마다 n × ln n을 더한 값(작을수록 고르다, 1절 ④의 기준 = 엔트로피가 큼).
 * 같은 크기 묶음들이면 늘 같은 값이 나오게 작은 묶음부터 더한다
 */
export const spreadScore = (groups: readonly AnswerGroup[]) =>
  groups
    .map((g) => g.numbers.length)
    .sort((a, b) => a - b)
    .reduce((s, n) => s + n * Math.log(n), 0);

/** 가장 큰 묶음의 크기(운 나쁠 때 남는 후보) */
export const largestGroup = (groups: readonly AnswerGroup[]) =>
  Math.max(0, ...groups.map((g) => g.numbers.length));

/** 이 질문으로 바로 맞힐 수 있나(물을 수가 남은 후보다 = 3S 묶음이 있다) */
export const canHit = (groups: readonly AnswerGroup[], digits: number) =>
  groups.some((g) => g.score.strikes === digits);
