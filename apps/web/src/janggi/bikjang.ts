import {
  applyMove,
  type Board,
  HAN_BONUS,
  KIND_NAMES,
  type Kind,
  kingOf,
  kingsFacing,
  legalMoves,
  type Move,
  materialScore,
  pointName,
  type Side,
  xyOf,
} from "@game/janggi-engine";

import { obj, ro, subj } from "@/lib/josa";

/*
 * 빅장을 부르거나 막는 수(기본 규칙: 빅장이 되면 점수로 판이 끝난다). 수 배우기 「빅장, 부를까 피할까」와
 * 「빅장 길을 막고 외통하기」의 해설을 장면에서 만들고, 시험이 같은 셈으로 문제를 다시 본다.
 */

/** 초 점수에서 한 점수(덤 포함)를 뺀 값. 덤이 0.5점 단위라 0이 될 수 없다 */
export const choLead = (board: Board) =>
  materialScore(board, "c") - materialScore(board, "h");

/** 이 편이 두면 바로 빅장이 되는 수 */
export const facingMoves = (board: Board, side: Side): Move[] =>
  legalMoves(board, side, false).filter((m) =>
    kingsFacing(applyMove(board, m)),
  );

/**
 * 한의 빅장을 막은 까닭
 * - leave: 내 궁이 다른 세로줄로 비켰다
 * - between: 옮긴 기물이 두 궁 사이에 섰다
 * - guard: 옮긴 기물이 한의 궁이 갈 자리를 지킨다
 */
export interface Barred {
  how: "leave" | "between" | "guard";
  /** 막지 않으면 한의 궁이 빅장을 부르러 갈 자리 */
  squares: number[];
}

/**
 * 이 수가 한의 빅장을 막나. 막지 않으면 한의 궁이 옮겨 빅장을 부를 수 있었고,
 * 둔 뒤에는 한이 빅장을 부를 수가 하나도 없고, 그 까닭이 하나일 때만 값이 있다
 */
export function barsBikjang(board: Board, move: Move): Barred | null {
  const threats = facingMoves(board, "h");
  if (threats.length === 0) return null;
  if (threats.some((t) => board[t.from] !== "hK")) return null;
  const after = applyMove(board, move);
  if (kingsFacing(after) || facingMoves(after, "h").length > 0) return null;
  const squares = threats.map((t) => t.to);
  if (board[move.from] === "cK") return { how: "leave", squares };
  const [kx, ky] = xyOf(kingOf(after, "c"));
  const [mx, my] = xyOf(move.to);
  if (mx === kx)
    return squares.every((s) => xyOf(s)[1] < my) && my < ky
      ? { how: "between", squares }
      : null;
  const guards = threats.every((t) =>
    legalMoves(applyMove(after, t), "c", false).some(
      (m) => m.from === move.to && m.to === t.to,
    ),
  );
  return guards ? { how: "guard", squares } : null;
}

const pieceName = (board: Board, at: number) =>
  KIND_NAMES[(board[at] as string)[1] as Kind];

/** 한의 빅장을 막은 까닭을 한 문장으로 */
export function explainBarred(board: Board, move: Move): string[] {
  const barred = barsBikjang(board, move);
  if (!barred) return [];
  const to = ro(pointName(move.to));
  const mover = pieceName(board, move.from);
  const squares = barred.squares.map(pointName).sort().join("·");
  if (barred.how === "leave")
    return [`궁을 ${to} 비켜, 한의 궁이 다음 수에 내 궁과 마주 볼 수 없어요.`];
  if (barred.how === "between")
    return [
      `${obj(mover)} ${to} 옮겨 두 궁이 마주 볼 세로줄을 막았어요. 한의 궁이 ${ro(squares)} 가도 빅장이 안 돼요.`,
    ];
  return [
    `${obj(mover)} ${to} 옮겨 ${obj(squares)} 지켰어요. 한의 궁이 그리로 가면 잡히니, 가서 빅장을 부를 수 없어요.`,
  ];
}

/** 점수를 견주는 문장. 덤을 빼면 앞뒤가 바뀌는 판이면 그것도 알린다 */
function explainScore(board: Board): string[] {
  const cho = materialScore(board, "c");
  const han = materialScore(board, "h");
  const lead = cho > han;
  const lines = [
    `초는 ${cho}점, 한은 덤 ${HAN_BONUS}점을 더해 ${han}점이에요. ${subj(lead ? "초" : "한")} 앞서요.`,
  ];
  if (!lead && cho > han - HAN_BONUS)
    lines.push("덤을 빼고 세면 초가 앞선 것으로 잘못 봐요.");
  return lines;
}

/** 「빅장, 부를까 피할까」 해설: 점수를 견주고, 부른 까닭이나 막은 까닭을 말한다 */
export function explainFacing(board: Board, move: Move): string[] {
  const score = explainScore(board);
  if (choLead(board) > 0)
    return [
      ...score,
      `궁을 ${ro(pointName(move.to))} 옮기면 두 궁이 마주 봐 빅장이에요. 판이 점수로 끝나 초가 이겨요.`,
    ];
  return [
    ...score,
    "빅장이 되면 한이 이기니, 내가 불러도 안 되고 한이 부르게 두어도 안 돼요.",
    ...explainBarred(board, move),
  ];
}
