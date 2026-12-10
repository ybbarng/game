/*
 * 퀸 대 폰 문제 판(docs/26 6절 「퀸 대 폰」). 모두 백 차례이고 흑 폰은 2번째 가로줄, 흑 킹은 폰 바로 옆에 있다.
 * 문제마다 가르치는 개념 하나(`concept`)를 적는다. 정답(백이 이기나 비기나)은 bench가 정확한 표로 센 값이고
 * (`kqkp-checked.json`), 단위 시험이 이 단원의 판정(`qpJudge`)과 같은지 본다.
 * - queen-alone: 가운데·나이트 폰은 내 킹이 멀어도 퀸 혼자 흑 킹을 폰 앞에 세워 이긴다
 * - pawn-file: 비숍·룩 폰은 내 킹이 멀면 흑 킹이 구석으로 가 스테일메이트를 노려 비긴다
 * - king-near: 비숍·룩 폰도 내 킹이 정한 칸에 가까우면 이긴다
 */

/** 폰 세로줄 갈래 */
export type QpFile = "center" | "knight" | "bishop" | "rook";

/** 폰 칸(「c2」)의 세로줄 갈래: d·e 가운데, b·g 나이트, c·f 비숍, a·h 룩 */
export function qpFile(p: string): QpFile {
  const f = p[0] as string;
  if ("de".includes(f)) return "center";
  if ("bg".includes(f)) return "knight";
  if ("cf".includes(f)) return "bishop";
  return "rook";
}

const sq = (name: string) =>
  (8 - Number(name[1])) * 8 + (name.charCodeAt(0) - 97);

/** 두 칸 사이 킹 걸음 수(칸 이름) */
export const qpKingSteps = (a: string, b: string) => {
  const i = sq(a);
  const j = sq(b);
  return Math.max(Math.abs((i & 7) - (j & 7)), Math.abs((i >> 3) - (j >> 3)));
};

const square = (x: number, rank: number) =>
  `${String.fromCharCode(97 + x)}${rank}`;

/**
 * 내 킹이 닿아야 이기는 칸과 수(영어 위키백과 「Queen versus pawn endgame」, 흑 킹이 폰 옆 구석 쪽에 있는 판):
 * 비숍 폰은 한 수(c2 폰이면 b3·d2), 룩 폰은 두 수(a2 폰이면 b3·c2). 판 오른쪽은 좌우로 뒤집은 칸. 가운데·나이트 폰은 null.
 * `except`는 표로 세어 규칙과 달리 비기는 내 킹 칸(비숍 폰 c2의 d1, f2의 e1, bench `zone`)
 */
export function qpTargets(
  p: string,
): { squares: string[]; moves: number; except: string[] } | null {
  const kind = qpFile(p);
  const f = p.charCodeAt(0) - 97;
  const toCorner = f < 4 ? -1 : 1;
  if (kind === "bishop")
    return {
      squares: [square(f + toCorner, 3), square(f - toCorner, 2)],
      moves: 1,
      except: [square(f - toCorner, 1)],
    };
  if (kind === "rook")
    return {
      squares: [square(f - toCorner, 3), square(f - 2 * toCorner, 2)],
      moves: 2,
      except: [],
    };
  return null;
}

/** 내 킹(wk)이 이기는 칸에 정해진 수 안에 닿는가(규칙과 달리 비기는 칸은 뺀다). 가운데·나이트 폰은 폰까지 킹 걸음 2 이하 */
export function qpKingNear(c: Pick<QpCase, "wk" | "p">): boolean {
  const t = qpTargets(c.p);
  if (!t) return qpKingSteps(c.wk, c.p) <= 2;
  if (t.except.includes(c.wk)) return false;
  return t.squares.some((s) => qpKingSteps(c.wk, s) <= t.moves);
}

/** 폰 쪽 구석(c2·a2 폰이면 a1, f2·h2 폰이면 h1) */
export const qpCorner = (p: string) => (p.charCodeAt(0) - 97 < 4 ? "a1" : "h1");

/** 문제가 가르치는 개념 */
export type QpConcept = "queen-alone" | "pawn-file" | "king-near";

/** 문제 판 하나: [백 킹, 퀸, 흑 킹, 흑 폰] 칸과 개념 */
export interface QpCase {
  id: string;
  wk: string;
  q: string;
  bk: string;
  p: string;
  concept: QpConcept;
}

const c = (
  n: number,
  wk: string,
  q: string,
  bk: string,
  p: string,
  concept: QpConcept,
): QpCase => ({ id: `qp-judge-${n}`, wk, q, bk, p, concept });

/** 문제 판(묶음 차례). 개념이 섞이게 늘어놓는다 */
export const QP_CASES: readonly QpCase[] = [
  c(1, "a8", "h8", "d2", "e2", "queen-alone"),
  c(2, "h8", "d8", "b2", "c2", "pawn-file"),
  c(3, "e3", "d8", "b2", "c2", "king-near"),
  c(4, "a8", "h7", "f2", "g2", "queen-alone"),
  c(5, "h7", "d8", "b2", "a2", "pawn-file"),
  c(6, "d3", "e8", "g2", "f2", "king-near"),
  c(7, "a8", "e8", "g2", "f2", "pawn-file"),
  c(8, "h8", "a8", "e2", "d2", "queen-alone"),
  c(9, "d3", "d8", "b2", "a2", "king-near"),
  c(10, "a7", "e8", "g2", "h2", "pawn-file"),
  c(11, "h6", "d8", "b1", "c2", "pawn-file"),
  c(12, "e4", "e8", "g2", "h2", "king-near"),
  c(13, "h8", "d8", "c1", "b2", "queen-alone"),
  c(14, "h8", "h5", "b2", "c2", "pawn-file"),
];
