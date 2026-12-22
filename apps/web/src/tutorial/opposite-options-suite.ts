/*
 * 시험 도우미: 「더해서 100%가 되는 두 보기 가운데 하나」를 고르는 풀이. 물은 것의 반대쪽 확률을 보기로 두면 셈하지 않고도 정답이 둘
 * 가운데 하나로 좁혀진다. 화면에 보이는 정수 퍼센트로 짝을 찾는다.
 */
import { percentText } from "./card-odds";

export interface PercentProblem {
  /** 보기의 값, 작은 것부터 */
  values: readonly number[];
  answer: number;
}

/**
 * 짝 가운데 작은 쪽(또는 큰 쪽)을 골랐을 때 맞힐 기대값. 짝이 여럿이면 그 가운데 아무것이나, 없으면 보기 가운데 아무것이나 고른다
 */
export function oppositeHit(
  { values, answer }: PercentProblem,
  side: "작은 쪽" | "큰 쪽",
): number {
  const shown = values.map((v) => Number.parseFloat(percentText(v)));
  const picks = shown.flatMap((a, i) =>
    shown.flatMap((b, j) =>
      i < j && a + b === 100 ? [side === "작은 쪽" ? i : j] : [],
    ),
  );
  const from = picks.length > 0 ? picks : values.map((_, i) => i);
  return from.filter((i) => i === answer).length / from.length;
}
