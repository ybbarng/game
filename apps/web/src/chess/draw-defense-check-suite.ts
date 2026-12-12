// 시험 도우미(시험·bench에서 불러 쓴다): 「스테일메이트로 비기는 수비」 문제마다 흑의 모든 수를 증명한다.
// 증명은 되풀이를 아는 증명 탐색(`@game/chess-ai` `proveMove`)이고, 기물 넷 이하 판은 끝내기 표(`tablebaseLeaf`)로 닫는다.
// 퀸 대 폰 판은 기물 넷 표(승급 뒤 짜임까지)를 만들어 몇 분 걸려 bench(`draw-defense.strength.ts`)가 돌리고, 결과를
// `draw-defense-checked.json`에 남긴다. 킹 대 킹+폰 판은 기물 셋 표라 단위 시험이 바로 돌린다.
import { proveMove, tablebaseLeaf } from "@game/chess-ai";
import { legalMoves, moveToSan, parseFen } from "@game/chess-engine";

import type { DdCase } from "./draw-defense-cases";

/** 수 하나의 결과(흑에서 본 것). hold는 「지지 않음」만 증명됨 */
export type DdResult = "win" | "draw" | "hold" | "loss" | "unknown";

/** 수 하나의 증명 결과(기보와 결과) */
export interface DdMoveCheck {
  san: string;
  result: DdResult;
}

/** 증명 깊이 상한(플라이) */
export const DD_PROOF_DEPTH = 12;
/** 수 하나의 판 수 상한(깊이마다) */
export const DD_PROOF_BUDGET = 3_000_000;

/** 증명 구간을 결과로 */
function resultOf(lo: number, hi: number): DdResult {
  if (lo > 0) return "win";
  if (hi < 0) return "loss";
  if (lo === 0 && hi === 0) return "draw";
  if (lo >= 0) return "hold";
  return "unknown";
}

/**
 * 문제 하나의 모든 흑 수를 증명한다: 지지 않음(lo ≥ 0)이나 짐(hi < 0)이 증명될 때까지 깊이를 늘린다. 표로 닫히는 판은 비김이
 * 정확히 0으로 나온다(draw). 무한 체크는 흑이 다른 수로 이기지 못한다는 것까지 읽으면 너무 길어 「지지 않음」(hold)까지만 본다
 */
export function checkDdCase(c: DdCase): DdMoveCheck[] {
  const pos = parseFen(c.fen);
  return legalMoves(pos).map((m) => {
    const r = proveMove(pos, m, {
      maxDepth: DD_PROOF_DEPTH,
      budget: DD_PROOF_BUDGET,
      leaf: tablebaseLeaf,
      goal: "hold",
    });
    return { san: moveToSan(pos, m), result: resultOf(r.value.lo, r.value.hi) };
  });
}
