/*
 * 화투 「복기」 「나쁜 수 찾기」 판정 공용 셈. 민화투 복기(M13, minhwatu/learn/review-quiz.ts)와 고스톱 복기(G15,
 * gostop/learn/review-quiz.ts)가 함께 쓴다.
 *
 * 「나쁜 수 찾기」는 앞 전략 단원의 어림 셈(게임마다 `value`)을 거꾸로 쓴다: 그 앎으로 값이 가장 작은 수가 가장 나쁘다.
 * 장면 고르기·굴려 보기는 시험 도우미 `review-select-suite.ts`에 있다.
 */
import type { CardMove } from "./strategy-pick";

/** 게임이 넘기는 「나쁜 수 찾기」 판정 셋 */
export interface ReviewRules<S, M extends CardMove, C extends string> {
  concepts: readonly C[];
  /** 그 앎으로 본 수의 값(앞 전략 단원 판정) */
  value: (scene: S, m: M, k: ReadonlySet<C>) => number;
  full: ReadonlySet<C>;
  knowingWithout: (...missing: C[]) => ReadonlySet<C>;
  /** 판정 가름 폭(이보다 작은 차이는 갈렸다고 보지 않는다) */
  margin: number;
  /** 보기로 쓸 수 있는 수(고르기 칸 없이 카드 한 장으로 정해지는 수) */
  plainMoves: (scene: S) => M[];
  same: (a: M, b: M) => boolean;
  /** 그 수로 먹는 바닥 카드(낸 카드 빼고, 바닥에 내려놓으면 빈 배열) */
  taken: (scene: S, m: M) => readonly string[];
  /** 보기 수 */
  optionCount: number;
}

/** 판정: 보기 가운데 그 앎으로 값이 가장 작은 수(같으면 앞 보기) */
export function badWith<S, M extends CardMove, C extends string>(
  r: ReviewRules<S, M, C>,
  scene: S,
  options: readonly M[],
  k: ReadonlySet<C>,
): number {
  let worst = 0;
  let worstValue = Infinity;
  for (const [i, m] of options.entries()) {
    const v = r.value(scene, m, k);
    if (v < worstValue - 1e-9) {
      worst = i;
      worstValue = v;
    }
  }
  return worst;
}

/** 판정의 가름 폭: 가장 나쁜 수와 그다음 나쁜 수의 값 차이 */
export function badMargin<S, M extends CardMove, C extends string>(
  r: ReviewRules<S, M, C>,
  scene: S,
  options: readonly M[],
  k: ReadonlySet<C>,
): number {
  const values = options.map((m) => r.value(scene, m, k)).sort((a, b) => a - b);
  return (values[1] ?? Infinity) - (values[0] ?? 0);
}

/** 그 앎으로 정답(보기 0번)을 다른 보기보다 가름 폭 넘게 나쁘게 보는가 */
export function picksBad<S, M extends CardMove, C extends string>(
  r: ReviewRules<S, M, C>,
  scene: S,
  options: readonly M[],
  k: ReadonlySet<C>,
): boolean {
  const [first, ...rest] = options.map((m) => r.value(scene, m, k));
  return Math.min(...rest) - (first ?? Infinity) >= r.margin;
}

/** 그 문제를 실제로 가르는 개념: 그 개념 하나만 모르면 판정이 정답을 가름 폭 넘게 나쁘다고 보지 못하는 개념 모두 */
export const reviewSplitting = <S, M extends CardMove, C extends string>(
  r: ReviewRules<S, M, C>,
  scene: S,
  options: readonly M[],
): C[] =>
  r.concepts.filter((c) => !picksBad(r, scene, options, r.knowingWithout(c)));
