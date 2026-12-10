/*
 * 퀸 대 폰 문제 판(docs/26 6절 「퀸 대 폰」). 모두 백 차례이고 흑 폰은 2번째 가로줄, 흑 킹은 폰 바로 옆에 있다.
 * 문제마다 가르치는 개념 하나(`concept`)를 적는다. 정답(백이 이기나 비기나)은 bench가 정확한 표로 센 값이고
 * (`kqkp-checked.json`), 단위 시험이 이 단원의 판정(`qpJudge`)과 같은지 본다.
 * - pawn-file(폰 세로줄): 가운데·나이트 폰은 내 킹이 멀어도 이기고, 비숍·룩 폰은 내 킹이 멀면 흑 킹이 구석으로 가
 *   스테일메이트를 노려 비긴다
 * - king-near(내 킹 거리): 비숍·룩 폰은 내 킹이 이기는 칸에 정해진 수 안에 닿는지로 가린다(폰까지의 거리가 아니다)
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

/** 문제가 가르치는 개념(머리 주석) */
export type QpConcept = "pawn-file" | "king-near";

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

/**
 * 문제 판(묶음 차례). 개념마다 여섯이고 이김 셋·비김 셋이다. 개념이 섞이게 늘어놓는다.
 * - pawn-file: 가운데 폰에 내 킹이 폰에서 킹 걸음 5~6(이김), 룩 폰에 내 킹이 그보다 가까운 4~5지만 이기는 칸에 못 닿음(비김)
 * - king-near: 비숍 폰에 내 킹이 폰 곁(킹 걸음 1~2)이지만 이기는 칸에 한 수에 못 닿거나 예외 칸 d1(비김),
 *   룩 폰에 내 킹이 폰에서 3~4로 멀지만 이기는 칸에 두 수 안에 닿음(이김)
 * 그래서 내 킹과 폰의 킹 걸음 거리 문턱(가까우면 이김)으로는 어느 개념 묶음도 3분의 2 넘게 맞히지 못한다(시험이 봄)
 */
export const QP_CASES: readonly QpCase[] = [
  c(1, "a8", "h8", "d2", "e2", "pawn-file"),
  c(2, "d4", "d8", "b2", "c2", "king-near"),
  c(3, "e5", "d8", "b2", "a2", "pawn-file"),
  c(4, "e2", "d8", "b2", "a2", "king-near"),
  c(5, "h8", "a8", "e2", "d2", "pawn-file"),
  c(6, "e4", "e8", "g2", "f2", "king-near"),
  c(7, "d5", "e8", "g2", "h2", "pawn-file"),
  c(8, "d3", "e8", "g2", "h2", "king-near"),
  c(9, "d1", "d8", "b2", "c2", "king-near"),
  c(10, "a7", "h7", "d2", "e2", "pawn-file"),
  c(11, "d4", "h5", "b2", "a2", "king-near"),
  c(12, "f2", "h5", "b2", "a2", "pawn-file"),
];
