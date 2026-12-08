// 공식 묶음을 쥐는 방향. 공식 모음 그림(`algs/check.ts` `caseStart`)과 훈련(`judge.ts` `makeTrainCase`)이 함께 쓴다.
import type { AlgSet } from "./types";

/**
 * 흰 면을 아래로(z2) 쥐는 묶음. 4×4 패리티는 그 상황을 가르치는 강(「3×3처럼 풀기와 패리티」·야우 「3×3처럼 끝내기」)이
 * 흰 면을 아래로 쥐고 마지막 층에서 보이므로 같이 쥔다(docs/47 16-85)
 */
const HELD_SETS: ReadonlySet<AlgSet> = new Set([
  "parity-4x4",
  "oll",
  "pll",
  "f2l",
  "2look-oll",
  "2look-pll",
  "ortega-oll",
  "ortega-pbl",
  "coll",
  "zbll",
  "1lll",
]);

/** 묶음을 쥐는 돌리기("z2": 흰 면 아래로, "": 흰 면 위로) */
export function setHold(set: AlgSet): "z2" | "" {
  return HELD_SETS.has(set) ? "z2" : "";
}
