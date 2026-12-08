/*
 * 판 읽기 판정(docs/26 6절 「판 읽기」, docs/60-curriculum-chess.md 2-2절): 폰 구조 낱말·열린 줄·전초기지·나쁜 비숍.
 * 모두 판의 기물 자리만으로 정해지는 정의다(둘 차례·수 읽기는 보지 않는다). 수 배우기 퀴즈의 답은 이 함수들로만 정한다.
 *
 * 정의와 출처(영어 위키백과, 2026-12-08 읽음):
 * - 외톨이 폰(Isolated pawn): 옆 세로줄에 같은 편 폰이 없는 폰
 * - 겹친 폰(Doubled pawns): 같은 세로줄에 같은 편 폰이 둘 이상
 * - 패스 폰(Passed pawn): 앞쪽(같은 세로줄과 옆 세로줄)에 상대 폰이 없어 상대 폰이 막거나 잡을 수 없는 폰
 * - 뒤처진 폰(Backward pawn): 반열린 줄에 있고, 다른 폰이 지켜 줄 수 없고, 안전하게 나아갈 수 없는 폰.
 *   「지켜 줄 수 없다」는 옆 세로줄의 내 폰이 모두 같은 가로줄이거나 더 앞에 있다는 뜻으로,
 *   「안전하게 나아갈 수 없다」는 바로 앞 칸을 상대 폰이 노린다는 뜻으로 센다.
 *   옆 세로줄에 내 폰이 하나도 없으면 외톨이 폰이라 부르므로 뒤처진 폰에서 뺀다(이 사이트가 정한 것)
 * - 폰 섬(chessprogramming 「Pawn Islands」): 내 폰이 없는 세로줄로 갈린 내 폰 무리
 * - 구멍(Glossary of chess 「Hole」): 그 편 진영 안이나 가까이에서 그 편 폰이 앞으로도 노릴 수 없는 칸.
 *   「진영 안이나 가까이」는 그 편에서 센 3~5번째 가로줄로 센다(이 사이트가 정한 것). 1·2번째 줄 칸은 그보다 뒤에 폰이 설 수 없어(폰은 1번째 줄에 서지 못한다) 어느 판에서나
 *   폰으로 지킬 수 없으니, 넣으면 그 줄 칸이 늘 모두 구멍이 되어 뺀다. 3~5번째 줄은 내 쪽 절반과 그 바로 앞이다
 * - 열린 줄(Open file): 폰이 하나도 없는 세로줄. 반열린 줄(Glossary 「Half-open file」): 한 편의 폰만 있는 세로줄.
 *   「내게 반열린 줄」은 내 폰은 없고 상대 폰만 있는 줄이다
 * - 전초기지(Outpost): 내 폰이 지키고, 상대 폰이 앞으로도 노릴 수 없는 칸. 위키백과는 내 쪽에서 센 4~7번째 가로줄이라 하고,
 *   초고수 평가(`@game/chess-ai` master.ts)는 4~6번째 줄을 쓴다. 기본은 초고수 평가와 같은 4~6, 퀴즈는 두 정의에서 답이 같은 판만 낸다
 * - 나쁜 비숍(Bishop (chess), Glossary 「Good bishop」·「Bad bishop」): 내 폰에 갇힌 비숍. 좋은 비숍은 내 폰이 비숍과 다른 색 칸에 있어
 *   잘 움직이는 비숍. 자료는 몇 개부터 나쁜지 말하지 않아, 가운데 세로줄(c~f)의 내 폰이 비숍과 같은 색 칸에 둘 이상이면 나쁜 비숍으로 센다
 *   (docs/60-curriculum-chess.md 2-2절의 작업 기준). 좋은 비숍은 그 반대로, 가운데 내 폰이 다른 색 칸에 둘 이상이고 같은 색 칸에 하나 이하다.
 *   둘 다 아닌 비숍도 있다
 */

import {
  type Board,
  inCheck,
  type Kind,
  legalMoves,
  other,
  type Position,
  SIDE_NAMES,
  type Side,
  squareName,
  xyOf,
} from "./board";
import { SIZE } from "./rules";

/** 그 편에서 센 가로줄(1~8). 백은 아래가 1, 흑은 위가 1 */
export function rankFor(at: number, side: Side): number {
  const y = xyOf(at)[1];
  return side === "w" ? SIZE - y : y + 1;
}

/** 세로줄 번호(a=0 … h=7) */
export const fileOf = (at: number): number => xyOf(at)[0];

/** 그 편 폰 자리들 */
export function pawnsOf(board: Board, side: Side): number[] {
  const out: number[] = [];
  for (let at = 0; at < board.length; at++)
    if (board[at] === `${side}P`) out.push(at);
  return out;
}

/** 칸의 폰 편(폰이 아니면 null) */
function pawnSide(board: Board, at: number): Side | null {
  const cell = board[at];
  return cell === "wP" ? "w" : cell === "bP" ? "b" : null;
}

/** 그 세로줄들에 있는 그 편 폰의 가로줄(그 편에서 센 것) */
function pawnRanks(
  board: Board,
  side: Side,
  files: readonly number[],
  from: Side = side,
): number[] {
  return pawnsOf(board, side)
    .filter((at) => files.includes(fileOf(at)))
    .map((at) => rankFor(at, from));
}

/** 바로 옆 세로줄 번호들(가장자리면 하나) */
export const neighborFiles = (file: number): number[] =>
  [file - 1, file + 1].filter((f) => f >= 0 && f < SIZE);

/** 외톨이 폰: 옆 세로줄에 같은 편 폰이 없다 */
export function isIsolatedPawn(board: Board, at: number): boolean {
  const side = pawnSide(board, at);
  if (!side) return false;
  return pawnRanks(board, side, neighborFiles(fileOf(at))).length === 0;
}

/** 겹친 폰: 같은 세로줄에 같은 편 폰이 하나 더 있다 */
export function isDoubledPawn(board: Board, at: number): boolean {
  const side = pawnSide(board, at);
  if (!side) return false;
  return pawnRanks(board, side, [fileOf(at)]).length >= 2;
}

/** 패스 폰: 같은 세로줄과 옆 세로줄에서 앞쪽에 상대 폰이 없다 */
export function isPassedPawn(board: Board, at: number): boolean {
  const side = pawnSide(board, at);
  if (!side) return false;
  const file = fileOf(at);
  const rank = rankFor(at, side);
  return pawnRanks(
    board,
    other(side),
    [file, ...neighborFiles(file)],
    side,
  ).every((r) => r <= rank);
}

/** 뒤처진 폰: 반열린 줄에 있고, 옆 내 폰이 모두 같은 줄이거나 앞에 있어 지켜 줄 수 없고, 바로 앞 칸을 상대 폰이 노린다 */
export function isBackwardPawn(board: Board, at: number): boolean {
  const side = pawnSide(board, at);
  if (!side) return false;
  const file = fileOf(at);
  const rank = rankFor(at, side);
  const enemy = other(side);
  const beside = pawnRanks(board, side, neighborFiles(file));
  if (beside.length === 0) return false; // 외톨이 폰
  if (beside.some((r) => r < rank)) return false; // 뒤의 내 폰이 올라와 지킬 수 있다
  if (pawnRanks(board, enemy, [file]).length > 0) return false; // 반열린 줄이 아니다
  // 바로 앞 칸을 노리는 상대 폰: 옆 세로줄, 내 쪽에서 센 두 줄 앞
  return pawnRanks(board, enemy, neighborFiles(file), side).includes(rank + 2);
}

/** 폰 섬: 내 폰이 없는 세로줄로 갈린 무리. 무리마다 세로줄 번호들 */
export function pawnIslands(board: Board, side: Side): number[][] {
  const files = new Set(pawnsOf(board, side).map(fileOf));
  const islands: number[][] = [];
  let current: number[] = [];
  for (let f = 0; f < SIZE; f++) {
    if (files.has(f)) current.push(f);
    else if (current.length > 0) {
      islands.push(current);
      current = [];
    }
  }
  if (current.length > 0) islands.push(current);
  return islands;
}

/** 그 편 폰이 앞으로도 이 칸을 노릴 수 없나(옆 세로줄에 이 칸보다 뒤에 있는 그 편 폰이 없다) */
function pawnCanNeverHit(board: Board, at: number, side: Side): boolean {
  const rank = rankFor(at, side);
  return pawnRanks(board, side, neighborFiles(fileOf(at))).every(
    (r) => r >= rank,
  );
}

/** 그 편의 구멍: 그 편에서 센 3~5번째 가로줄의 칸으로, 그 편 폰이 앞으로도 노릴 수 없다 */
export function isHole(board: Board, at: number, side: Side): boolean {
  const rank = rankFor(at, side);
  return rank >= 3 && rank <= 5 && pawnCanNeverHit(board, at, side);
}

/** 열린 줄: 폰이 하나도 없는 세로줄 */
export function isOpenFile(board: Board, file: number): boolean {
  for (let y = 0; y < SIZE; y++) {
    const cell = board[y * SIZE + file];
    if (cell === "wP" || cell === "bP") return false;
  }
  return true;
}

/** 그 편에게 반열린 줄: 그 편 폰은 없고 상대 폰만 있다 */
export function isHalfOpenFile(
  board: Board,
  file: number,
  side: Side,
): boolean {
  return (
    pawnRanks(board, side, [file]).length === 0 &&
    pawnRanks(board, other(side), [file]).length > 0
  );
}

/**
 * 그 편의 전초기지: 그 편에서 센 4번째 ~ `lastRank`번째 가로줄, 그 편 폰이 지금 지키고, 상대 폰이 앞으로도 노릴 수 없는 칸.
 * `lastRank` 기본 6은 초고수 평가와 같고, 위키백과 정의는 7이다
 */
export function isOutpost(
  board: Board,
  at: number,
  side: Side,
  lastRank = 6,
): boolean {
  const rank = rankFor(at, side);
  if (rank < 4 || rank > lastRank) return false;
  const guarded = pawnRanks(board, side, neighborFiles(fileOf(at))).includes(
    rank - 1,
  );
  return guarded && pawnCanNeverHit(board, at, other(side));
}

/** 가운데 세로줄(c~f). 좋은·나쁜 비숍을 셀 때 보는 세로줄 */
export const CENTER_FILES: readonly number[] = [2, 3, 4, 5];

/** 그 편의 가운데 폰(c~f 세로줄) 자리 */
export function centralPawns(board: Board, side: Side): number[] {
  return pawnsOf(board, side).filter((p) => CENTER_FILES.includes(fileOf(p)));
}

/** 칸 색(0·1). 같은 값이면 같은 색 칸이다 */
export const squareColor = (at: number): number => {
  const [x, y] = xyOf(at);
  return (x + y) % 2;
};

/** 이 비숍과 같은 색 칸에 선 같은 편 가운데 폰(c~f 세로줄) 자리 */
export function bishopColorPawns(board: Board, at: number): number[] {
  const cell = board[at];
  if (cell !== "wB" && cell !== "bB") return [];
  const side = cell[0] as Side;
  return centralPawns(board, side).filter(
    (p) => squareColor(p) === squareColor(at),
  );
}

/** 나쁜 비숍: 같은 편 가운데 폰이 비숍과 같은 색 칸에 둘 이상 */
export function isBadBishop(board: Board, at: number): boolean {
  const cell = board[at];
  if (cell !== "wB" && cell !== "bB") return false;
  return bishopColorPawns(board, at).length >= 2;
}

/** 좋은 비숍: 같은 편 가운데 폰이 비숍과 다른 색 칸에 둘 이상이고, 같은 색 칸에는 하나 이하 */
export function isGoodBishop(board: Board, at: number): boolean {
  const cell = board[at];
  if (cell !== "wB" && cell !== "bB") return false;
  const side = cell[0] as Side;
  const central = centralPawns(board, side);
  const same = central.filter((p) => squareColor(p) === squareColor(at));
  return same.length <= 1 && central.length - same.length >= 2;
}

/**
 * 손으로 놓은 판(배우기 그림·퀴즈 판)의 기본 규칙 점검. 어긋난 까닭들, 맞으면 빈 목록.
 * 보는 것: 편마다 킹 하나, 폰 8개 이하, 첫·끝 가로줄에 폰 없음, 처음 수보다 많은 기물(승급한 것)이 사라진 폰 수 이하,
 * 둘 차례가 아닌 편이 체크를 받지 않음, 둘 차례인 편이 둘 수 있는 수가 있음(메이트·스테일메이트가 아님).
 * 처음 판에서 실제 수로 닿을 수 있는지(폰이 잡은 횟수와 사라진 상대 기물 수가 맞는지 등)와 캐슬링·앙파상 권리는 보지 않는다
 */
export function setupProblems(pos: Position): string[] {
  const out: string[] = [];
  const START: Record<Kind, number> = { K: 1, Q: 1, R: 2, B: 2, N: 2, P: 8 };
  for (const side of ["w", "b"] as const) {
    const count = (k: Kind) =>
      pos.board.filter((c) => c === `${side}${k}`).length;
    const name = SIDE_NAMES[side];
    if (count("K") !== 1) out.push(`${name} 킹이 하나가 아니에요.`);
    const pawns = count("P");
    if (pawns > 8) out.push(`${name} 폰이 8개보다 많아요.`);
    const extra = (["Q", "R", "B", "N"] as const).reduce(
      (n, k) => n + Math.max(0, count(k) - START[k]),
      0,
    );
    if (extra > 8 - pawns)
      out.push(`${name} 승급한 기물이 사라진 폰보다 많아요.`);
  }
  pos.board.forEach((cell, at) => {
    const y = xyOf(at)[1];
    if ((cell === "wP" || cell === "bP") && (y === 0 || y === SIZE - 1))
      out.push(`첫·끝 가로줄에 폰이 있어요(${squareName(at)}).`);
  });
  if (out.length > 0) return out;
  if (inCheck(pos.board, other(pos.turn)))
    out.push("둘 차례가 아닌 편이 체크를 받고 있어요.");
  if (legalMoves(pos).length === 0) out.push("둘 차례인 편이 둘 수가 없어요.");
  return out;
}
