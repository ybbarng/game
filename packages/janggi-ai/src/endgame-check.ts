import type { Board } from "@game/janggi-engine";
import * as engine from "@game/janggi-engine";

import {
  boardOfIndex,
  type EndgameMaterial,
  endgameTable,
  probeEndgame,
  type TableRule,
  tableSize,
} from "./endgame-table";

/*
 * 승패표 확인 도구(단위 시험·bench가 쓴다). 표와 따로, 엔진 규칙(`legalMoves`·장군·빅장·쉬기)만으로
 * 판 하나의 값을 다음 판들의 표 값에서 다시 센다. 모든 판에서 표 값과 같으면 표가 엔진 규칙대로 채워진 것이다
 * (외통된 판은 엔진으로 바로 보고, 그 밖의 판은 「다음 판 값에서 한 수 더한 값」이라 아래부터 차례로 맞는다).
 */

/** 엔진 규칙으로 센 판의 값(외통까지 수 + 1, 0이면 이기지 못하거나 판이 이어질 수 없음) */
export function referenceValue(
  board: Board,
  toMove: "c" | "h",
  rule: TableRule,
): number {
  const forbidden = rule === "forbidden";
  const facing = engine.kingsFacing(board);
  const hanChecked = engine.inCheck(board, "h");
  const hanMoves = engine.legalMoves(board, "h", forbidden);
  if (toMove === "c") {
    // 빅장이거나 한이 장군을 받는 채 초 차례인 판은 생기지 않는다
    if (facing || hanChecked) return 0;
    let best = 0;
    for (const move of engine.legalMoves(board, "c", forbidden)) {
      const after = engine.applyMove(board, move);
      let v: number;
      if (
        engine.inCheck(after, "h") &&
        engine.legalMoves(after, "h", forbidden).length === 0
      )
        v = 1;
      else if (!forbidden && engine.kingsFacing(after)) v = 0;
      else v = probeEndgame(after, "h", rule) ?? 0;
      if (v > 0 && (best === 0 || v < best)) best = v;
    }
    return best === 0 ? 0 : best + 1;
  }
  // 빅장 금지면 두 궁이 마주 보는 판은 생기지 않는다(어느 편도 그런 수를 둘 수 없다)
  if (facing && forbidden) return 0;
  // 점수 규칙에서 초가 두어 빅장이 됐어도 외통이면 외통이 먼저다
  if (hanChecked && hanMoves.length === 0) return 1;
  if (facing) return 0; // 빅장으로 이미 점수로 끝난 판
  let worst = 0;
  const after = hanMoves.map((m) => engine.applyMove(board, m));
  if (!hanChecked) after.push([...board]); // 쉬기
  for (const next of after) {
    if (!forbidden && engine.kingsFacing(next)) return 0;
    const v = probeEndgame(next, "c", rule) ?? 0;
    if (v === 0) return 0;
    if (v > worst) worst = v;
  }
  return worst + 1;
}

/** 짜임 하나의 표를 판 번호 `step`마다 하나씩 엔진으로 다시 세어 어긋난 판 수를 센다 */
export function checkTable(
  m: EndgameMaterial,
  rule: TableRule,
  step: number,
  offset = 0,
): { checked: number; mismatches: number; first: string | null } {
  const { value } = endgameTable(m, rule);
  let checked = 0;
  let mismatches = 0;
  let first: string | null = null;
  for (let i = offset; i < tableSize(m); i += step) {
    const pos = boardOfIndex(m, i);
    if (!pos) continue;
    checked++;
    const want = referenceValue(pos.board, pos.toMove, rule);
    const got = value[i] as number;
    if (want !== got) {
      mismatches++;
      first ??= `${i} ${pos.toMove} 표 ${got} 엔진 ${want} ${pos.board
        .map((c, at) => (c ? `${engine.pointName(at)}${c}` : ""))
        .filter(Boolean)
        .join(" ")}`;
    }
  }
  return { checked, mismatches, first };
}

/** 표 요약: 놓일 수 있는 초 차례 판 수, 그 가운데 초가 이기는 판 수, 가장 긴 판의 수(초 차례) */
export function summarize(
  m: EndgameMaterial,
  rule: TableRule,
): { positions: number; wins: number; longest: number; longestAt: number } {
  const { value } = endgameTable(m, rule);
  const half = tableSize(m) / 2;
  let positions = 0;
  let wins = 0;
  let longest = 0;
  let longestAt = -1;
  for (let i = 0; i < half; i++) {
    const pos = boardOfIndex(m, i);
    if (!pos) continue;
    if (engine.kingsFacing(pos.board) || engine.inCheck(pos.board, "h"))
      continue;
    positions++;
    const v = value[i] as number;
    if (v === 0) continue;
    wins++;
    if (v - 1 > longest) {
      longest = v - 1;
      longestAt = i;
    }
  }
  return { positions, wins, longest, longestAt };
}
