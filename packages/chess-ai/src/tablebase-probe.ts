/*
 * 엔진 판(`Position`)을 끝내기 표(`tablebase.ts`)의 판으로 옮겨 값을 읽는다. 증명 탐색(`proof.ts`)이 기물 넷 이하 판을 표로 닫을 때 쓴다.
 * 표는 두 킹과 편마다 기물 하나까지이고 폰은 흑만 다룬다. 백에만 폰이 있으면 판을 위아래로 뒤집고 색을 바꿔 같은 표로 읽는다.
 * 칸 번호는 엔진과 표가 같다(y*8+x, a8=0·h1=63).
 */

import type { Cell, Position } from "@game/chess-engine";

import { MATE } from "./search";
import {
  type TbBoard,
  type TbMaterial,
  type TbPiece,
  type TbSide,
  tbOutcome,
} from "./tablebase";

/** 같은 세로줄에서 위아래로 뒤집은 칸 */
const flipSquare = (at: number) => (7 - (at >> 3)) * 8 + (at & 7);

/**
 * 기물 넷 이하 판을 끝내기 표의 판으로. 다룰 수 없는 판(기물이 많음, 두 편 모두 폰, 캐슬링 권리가 남음)이면 null.
 * `flipped`면 색을 바꿨다: 표의 백은 판의 흑, 표의 흑 폰은 판의 백 폰이다
 */
export function tablebaseBoardOf(
  pos: Position,
): { material: TbMaterial; board: TbBoard; flipped: boolean } | null {
  if (pos.castling !== "" && pos.castling !== "-") return null;
  const w: { kind: string; at: number }[] = [];
  const b: { kind: string; at: number }[] = [];
  pos.board.forEach((cell: Cell, at) => {
    if (cell === "") return;
    (cell[0] === "w" ? w : b).push({ kind: cell[1] as string, at });
  });
  if (w.length > 2 || b.length > 2) return null;
  const wk = w.find((p) => p.kind === "K");
  const bk = b.find((p) => p.kind === "K");
  if (!wk || !bk) return null;
  const wp = w.find((p) => p.kind !== "K");
  const bp = b.find((p) => p.kind !== "K");
  if (wp?.kind === "P" && bp?.kind === "P") return null;
  const flipped = wp?.kind === "P";
  if (!flipped)
    return {
      material: {
        white: (wp?.kind as TbPiece | undefined) ?? null,
        black: (bp?.kind as TbPiece | undefined) ?? null,
      },
      board: {
        stm: pos.turn,
        wk: wk.at,
        bk: bk.at,
        a: wp?.at ?? -1,
        b: bp?.at ?? -1,
      },
      flipped,
    };
  return {
    material: {
      white: (bp?.kind as TbPiece | undefined) ?? null,
      black: "P",
    },
    board: {
      stm: (pos.turn === "w" ? "b" : "w") as TbSide,
      wk: flipSquare(bk.at),
      bk: flipSquare(wk.at),
      a: bp ? flipSquare(bp.at) : -1,
      b: flipSquare((wp as { at: number }).at),
    },
    flipped,
  };
}

/**
 * 끝내기 표로 판 값(둘 차례 편에서 본 negamax 값, 메이트는 MATE − 메이트된 판의 플라이). 다룰 수 없는 판은 null.
 * `ply`는 이 판까지 둔 플라이 + 1이다(증명 탐색과 같은 셈). 뒤집은 판의 「둘 차례 편」은 색이 바뀐 같은 편이다
 */
export function tablebaseLeaf(pos: Position, ply: number): number | null {
  const tb = tablebaseBoardOf(pos);
  if (!tb) return null;
  const o = tbOutcome(tb.material, tb.board);
  if (o === "draw") return 0;
  return o.winner === tb.board.stm
    ? MATE - ply - o.plies
    : -MATE + ply + o.plies;
}
