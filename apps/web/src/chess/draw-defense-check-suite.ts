// 시험 도우미(시험·bench에서 불러 쓴다): 「스테일메이트로 비기는 수비」 문제마다 흑의 모든 수를 증명한다.
// 증명은 되풀이를 아는 증명 탐색(`@game/chess-ai` `proveMove`)이고, 기물 넷 이하 판은 끝내기 표(`tablebaseLeaf`)로 닫는다.
// 퀸 대 비숍 폰 판은 기물 넷 표(승급 뒤 짜임까지)를 만들어 몇 분 걸려 bench(`draw-defense.strength.ts`)가 돌리고, 결과를
// `draw-defense-checked.json`에 남긴다. 킹 대 킹+폰 판은 기물 셋 표라 단위 시험이 바로 돌린다.
import { proveMove, tablebaseLeaf } from "@game/chess-ai";
import { legalMoves, moveToSan, parseFen } from "@game/chess-engine";

import type { DdCase } from "./draw-defense-cases";

/** 수 하나의 결과(흑에서 본 것) */
export type DdResult = "win" | "draw" | "loss" | "unknown";

/** 수 하나의 증명 결과(기보와 결과) */
export interface DdMoveCheck {
  san: string;
  result: DdResult;
}

/** 증명 깊이 상한(플라이). 문제 판은 흑의 수 하나 뒤 바로 표로 닫힌다 */
const DD_PROOF_DEPTH = 4;

/** 문제 하나의 모든 흑 수를 이김·짐·비김이 정확히 가려질 때까지 증명한다 */
export function checkDdCase(c: DdCase): DdMoveCheck[] {
  const pos = parseFen(c.fen);
  return legalMoves(pos).map((m) => {
    const { value } = proveMove(pos, m, {
      maxDepth: DD_PROOF_DEPTH,
      leaf: tablebaseLeaf,
      goal: "sign",
    });
    const result: DdResult =
      value.lo > 0
        ? "win"
        : value.hi < 0
          ? "loss"
          : value.lo === 0 && value.hi === 0
            ? "draw"
            : "unknown";
    return { san: moveToSan(pos, m), result };
  });
}
