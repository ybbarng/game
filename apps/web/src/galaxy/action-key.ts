import type { Action, Decision } from "@game/galaxy-engine";

import { boardMayAct, boardMayTake } from "@/lib/space-for-focused";

/** 이 키가 지금 결정에 두는 수: Space 굴리기·차례 끝내기, B 사기, N 넘기기. 누른 채 있는 키는 다음 결정에 수를 두지 않는다 */
export function actionForKey(
  e: KeyboardEvent,
  decision: Decision,
): Action | null {
  if (e.key === " ") {
    if (!boardMayAct(e)) return null;
    if (decision.kind === "roll") return { type: "roll" };
    return decision.kind === "end" ? { type: "end" } : null;
  }
  if (decision.kind !== "buy" || e.repeat || !boardMayTake(e)) return null;
  if (e.key === "b" && decision.canAfford) return { type: "buy" };
  return e.key === "n" ? { type: "pass" } : null;
}
