/*
 * 「스테일메이트로 비기는 수비」 화면 판정과 칸 도우미(docs/26 6절). 문제 판 자료는 `draw-defense-cases.ts`에 따로 둔다
 * (증명 기록의 소스 지문은 문제 판·증명 도구만 덮고 이 파일은 덮지 않는다).
 * - 정답 칸: 흑 킹을 옮기면 백에게 흑을 스테일메이트로 만드는 수가 생기는 칸(`stalemateTrap`). 문제 판은 이런 칸이 하나뿐이다
 * - 틀린 생각: 폰 곁에 서기(`near`, 폰 바로 둘레 여덟 칸), 폰에서 떨어지기(`flee`). 고를 칸은 흑 킹이 갈 수 있는 모든 칸이고,
 *   정답이 아닌 칸은 둘 가운데 하나에 맞는다
 * - 개념마다 그 개념대로 고르는 풀이(`conceptPick`): 구석(corner)은 구석 칸, 승급 칸(promo)은 폰의 승급 칸. 그 개념만 모르는
 *   사람은 다른 개념의 규칙으로 고른다(개념 짝 시험)
 */

import {
  applyMove,
  inCheck,
  legalMoves,
  type Move,
  type Position,
  parseFen,
  squareAt,
} from "@game/chess-engine";

import type { DdCase, DdConcept } from "./draw-defense-cases";

/** 고를 칸을 고르는 생각: 정답(스테일메이트를 노림)과 이름 붙은 틀린 생각 */
export type DdIdea = "trap" | "near" | "flee";

/** 틀린 생각 */
export type DdMistake = Exclude<DdIdea, "trap">;

/** 틀린 생각의 이름(해설·문서·시험이 함께 쓴다) */
export const DD_MISTAKES: Readonly<Record<DdMistake, string>> = {
  near: "폰 곁에 서기",
  flee: "폰에서 떨어지기",
};

/** 개념의 이름 */
export const DD_CONCEPTS: Readonly<Record<DdConcept, string>> = {
  corner: "구석으로",
  promo: "승급 칸으로",
};

export const fileOf = (s: string) => s.charCodeAt(0) - 97;
export const rankOf = (s: string) => Number(s[1]);

/** 두 칸 사이 킹 걸음 수(칸 이름) */
export const kingSteps = (a: string, b: string) =>
  Math.max(Math.abs(fileOf(a) - fileOf(b)), Math.abs(rankOf(a) - rankOf(b)));

/** 판에서 기물 자리(칸 이름, 없으면 null) */
export function whereIs(fen: string, cell: string): string | null {
  const at = parseFen(fen).board.indexOf(cell as Position["board"][number]);
  return at < 0
    ? null
    : `${String.fromCharCode(97 + (at & 7))}${8 - (at >> 3)}`;
}

/** 판의 폰 자리(문제 판에는 폰이 하나뿐이다) */
export function pawnOf(c: Pick<DdCase, "fen">): string {
  const p = whereIs(c.fen, "bP") ?? whereIs(c.fen, "wP");
  if (!p) throw new Error(`폰이 없는 판: ${c.fen}`);
  return p;
}

/** 폰의 승급 칸(백 폰은 8번째, 흑 폰은 1번째 가로줄) */
export function promotionSquare(c: Pick<DdCase, "fen">): string {
  const p = pawnOf(c);
  const white = whereIs(c.fen, "wP") === p;
  return `${p[0]}${white ? 8 : 1}`;
}

/** 구석 칸인가 */
export const isCorner = (sq: string) =>
  (sq[0] === "a" || sq[0] === "h") && (sq[1] === "1" || sq[1] === "8");

/** 흑 킹을 그 칸으로 옮기는 수(둘 수 없으면 오류) */
export function ddMove(c: Pick<DdCase, "fen" | "piece">, sq: string): Move {
  const pos = parseFen(c.fen);
  const m = legalMoves(pos).find(
    (x) => x.from === squareAt(c.piece) && x.to === squareAt(sq),
  );
  if (!m) throw new Error(`둘 수 없는 수: ${c.piece}→${sq} (${c.fen})`);
  return m;
}

/** 둘 차례 편이 스테일메이트인가(둘 수가 없고 체크도 아님) */
export const isStalemate = (pos: Position) =>
  legalMoves(pos).length === 0 && !inCheck(pos.board, pos.turn);

/** 그 수를 두면 백이 흑을 스테일메이트로 만드는 수들 */
export function stalemateReplies(pos: Position, m: Move): Move[] {
  const after = applyMove(pos, m);
  return legalMoves(after).filter((r) => isStalemate(applyMove(after, r)));
}

/** 스테일메이트를 노리는 수: 두고 나면 백의 어떤 수가 흑을 스테일메이트로 만든다 */
export const stalemateTrap = (pos: Position, m: Move) =>
  stalemateReplies(pos, m).length > 0;

/** 고를 칸이 어느 생각에 맞나: 스테일메이트를 노리면 정답, 아니면 폰 곁인지로 둘 가운데 하나 */
export function ddIdea(c: DdCase, sq: string): DdIdea {
  if (stalemateTrap(parseFen(c.fen), ddMove(c, sq))) return "trap";
  return kingSteps(sq, pawnOf(c)) === 1 ? "near" : "flee";
}

/** 그 생각으로 푼 칸(고를 칸 가운데 그 생각에 맞는 칸이 하나면 그 칸, 아니면 null) */
export function ddPick(c: DdCase, idea: DdIdea): string | null {
  const hits = c.choices.filter((sq) => ddIdea(c, sq) === idea);
  return hits.length === 1 ? (hits[0] as string) : null;
}

/** 정답 칸 */
export const ddAnswer = (c: DdCase) => ddPick(c, "trap");

/**
 * 개념 하나대로 고르는 풀이(고를 칸 가운데, 없으면 null).
 * - corner(구석으로): 구석 칸. 여럿이면 폰에서 가까운 것(같으면 고르지 못함)
 * - promo(승급 칸으로): 폰의 승급 칸
 */
export function conceptPick(c: DdCase, concept: DdConcept): string | null {
  if (concept === "promo") {
    const promo = promotionSquare(c);
    return c.choices.includes(promo) ? promo : null;
  }
  const corners = c.choices.filter(isCorner);
  if (corners.length === 0) return null;
  const p = pawnOf(c);
  const near = Math.min(...corners.map((sq) => kingSteps(sq, p)));
  const best = corners.filter((sq) => kingSteps(sq, p) === near);
  return best.length === 1 ? (best[0] as string) : null;
}

/** 그 개념만 모르는 풀이: 다른 개념의 규칙으로 고른다 */
export const otherConcept = (concept: DdConcept): DdConcept =>
  concept === "corner" ? "promo" : "corner";
