import {
  applyMove,
  type Board,
  HAN_BONUS,
  inCheck,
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
 * 「빅장 길을 막고 외통하기」의 해설과 틀린 까닭을 장면에서 만들고, 시험이 같은 셈으로 문제를 다시 본다.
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
 * - guard: 옮긴 기물이 옆에서 한의 궁이 갈 자리를 지킨다
 * - second: 두 궁 사이에 하나뿐이던 한의 기물 말고 내 기물이 하나 더 섰다
 */
export interface Barred {
  how: "leave" | "between" | "guard" | "second";
  /** 막지 않으면 한의 궁이 빅장을 부르러 갈 자리(second면 한의 기물이 비켜 갈 자리) */
  squares: number[];
  /** 그 가운데 옮긴 기물이 노려서 한의 궁이 아예 갈 수 없게 된 자리 */
  shut: number[];
}

/**
 * 이 수가 한의 빅장을 막나. 막지 않으면 한이 다음 수에 빅장을 부를 수 있었고,
 * 둔 뒤에는 한이 빅장을 부를 수가 하나도 없고, 그 까닭이 하나일 때만 값이 있다
 */
export function barsBikjang(board: Board, move: Move): Barred | null {
  const threats = facingMoves(board, "h");
  const after = applyMove(board, move);
  if (
    threats.length === 0 ||
    kingsFacing(after) ||
    facingMoves(after, "h").length > 0
  )
    return null;
  const squares = threats.map((t) => t.to);
  if (board[move.from] === "cK") return { how: "leave", squares, shut: [] };
  const [kx, ky] = xyOf(kingOf(after, "c"));
  const [mx, my] = xyOf(move.to);
  const below = (point: number) => xyOf(point)[1] < my && my < ky;
  if (threats.some((t) => board[t.from] !== "hK"))
    return mx === kx && below(kingOf(after, "h"))
      ? { how: "second", squares, shut: [] }
      : null;
  const reachable = new Set(
    legalMoves(after, "h", false)
      .filter((m) => after[m.from] === "hK")
      .map((m) => m.to),
  );
  const shut = squares.filter((s) => !reachable.has(s));
  // 갈 수 없게 된 자리는 옮긴 기물이 노려서여야 까닭을 그 기물로 말할 수 있다
  const byMover = threats
    .filter((t) => shut.includes(t.to))
    .every((t) =>
      legalMoves(applyMove(after, t), "c", false).some(
        (m) => m.from === move.to && m.to === t.to,
      ),
    );
  if (!byMover) return null;
  if (mx === kx)
    return squares.every(below) ? { how: "between", squares, shut } : null;
  return { how: "guard", squares, shut };
}

const pieceName = (board: Board, at: number) =>
  KIND_NAMES[(board[at] as string)[1] as Kind];

const names = (squares: readonly number[]) =>
  squares.map(pointName).sort().join("·");

/** 한의 빅장을 막은 까닭을 한 문장으로 */
export function explainBarred(board: Board, move: Move): string[] {
  const barred = barsBikjang(board, move);
  if (!barred) return [];
  const { how, squares, shut } = barred;
  const to = ro(pointName(move.to));
  const mover = pieceName(board, move.from);
  if (how === "leave")
    return [`궁을 ${to} 비켜, 한이 다음 수에 두 궁을 마주 보게 할 수 없어요.`];
  if (how === "second")
    return [
      `${obj(mover)} ${to} 옮겨 두 궁 사이에 기물을 하나 더 세웠어요. 이제 한의 기물이 비켜도 빅장이 안 돼요.`,
    ];
  if (how === "guard")
    return [
      `${obj(mover)} ${to} 옮겨 ${obj(names(squares))} 지켰어요. 한의 궁이 그리로 가면 잡히니, 가서 빅장을 부를 수 없어요.`,
    ];
  const open = squares.filter((s) => !shut.includes(s));
  return [
    [
      `${obj(mover)} ${to} 옮겨 두 궁이 마주 볼 세로줄에 세웠어요.`,
      ...(shut.length > 0
        ? [
            `${subj(mover)} 그 줄을 노려서, 한의 궁은 ${ro(names(shut))} 갈 수 없어요.`,
          ]
        : []),
      ...(open.length > 0
        ? [`한의 궁이 ${ro(names(open))} 가도 사이가 막혀 빅장이 안 돼요.`]
        : []),
    ].join(" "),
  ];
}

/** 두 편 점수와 앞선 편 */
export function scoreLine(board: Board): string {
  const cho = materialScore(board, "c");
  const han = materialScore(board, "h");
  return `남은 기물을 세면 초는 ${cho}점, 한은 덤 ${HAN_BONUS}점을 더해 ${han}점이에요. ${subj(cho > han ? "초" : "한")} 앞서요.`;
}

/** 장군을 받았는데, 두 궁 사이에 하나뿐인 내 기물이 장군 부른 기물을 잡으면 빅장이 되는 수 */
export const baitMoves = (board: Board): Move[] =>
  inCheck(board, "c")
    ? facingMoves(board, "c").filter(
        (m) => board[m.from] !== "cK" && board[m.to] !== "",
      )
    : [];

/** 내 궁이 옮기면 한의 궁이 다음 수에 따라와 두 궁이 마주 보게 되는 자리 */
export const chasedSquares = (board: Board): number[] =>
  legalMoves(board, "c", false)
    .filter((m) => {
      if (board[m.from] !== "cK") return false;
      const after = applyMove(board, m);
      return facingMoves(after, "h").some((r) => after[r.from] === "hK");
    })
    .map((m) => m.to);

/** 「빅장, 부를까 피할까」 해설: 점수를 견주고, 부른 까닭이나 막은 까닭을 말한다 */
export function explainFacing(board: Board, move: Move): string[] {
  const lead = choLead(board);
  const to = ro(pointName(move.to));
  const mover = pieceName(board, move.from);
  if (lead > 0)
    return [
      scoreLine(board),
      `${
        mover === KIND_NAMES.K
          ? `궁을 ${to} 옮기면 두 궁이 마주 봐`
          : `두 궁 사이에 하나뿐이던 ${obj(mover)} ${to} 비키면 두 궁이 마주 봐`
      } 빅장이에요. 판이 점수로 끝나 초가 이겨요.`,
    ];
  const bait = baitMoves(board)[0];
  return [
    scoreLine(board),
    // 덤을 빼면 앞뒤가 바뀌는 판
    ...(lead + HAN_BONUS > 0
      ? ["덤을 빼고 세면 초가 앞선 것으로 잘못 봐요."]
      : []),
    "빅장이 되면 한이 이기니, 내가 불러도 안 되고 한이 부르게 두어도 안 돼요.",
    ...(bait
      ? [
          `두 궁 사이에는 내 ${pieceName(board, bait.from)} 하나뿐이에요. 장군을 부른 ${obj(pieceName(board, bait.to))} ${ro(pieceName(board, bait.from))} 잡으면 그 자리가 비어 빅장이 돼요.`,
          `장군은 궁으로 피해요. ${ro(names(chasedSquares(board)))} 가면 한의 궁이 따라와 마주 봐요. ${to} 가면 두 궁 사이에 ${subj(pieceName(board, bait.from))} 그대로 있어 빅장이 안 돼요.`,
        ]
      : explainBarred(board, move)),
    "다음에는 한의 기물을 잡아 점수를 뒤집거나 외통을 노려요.",
  ];
}

/** 틀렸을 때 보일 글 */
export interface WrongText {
  wrong: string;
  wrongHint: string;
}

export const CALLED = "빅장이 되어 점수로 졌어요.";

/** 빅장을 배우지 않는 묶음에서 빅장을 말할 때 붙이는 풀이 */
export const FACING =
  "두 궁이 같은 세로줄에서 사이에 기물 없이 마주 보면 빅장이고, 그 자리에서 판이 점수로 끝나요.";

/** 이 수 뒤에 한이 빅장을 부르는 길 */
export function hanCalls(after: Board): string | null {
  const calls = facingMoves(after, "h");
  const [first] = calls;
  if (!first) return null;
  const king = calls.filter((m) => after[m.from] === "hK").map((m) => m.to);
  return king.length > 0
    ? `한의 궁이 ${ro(names(king))} 가서 빅장을 부를 수 있어요.`
    : `한의 ${subj(pieceName(after, first.from))} 비켜서 빅장을 부를 수 있어요.`;
}

/**
 * 내가 둔 뒤(`after`) 한이 빅장으로 점수에서 이기는 수순을 말한다. 수순은 한의 수부터 두 궁이 마주 볼 때까지고,
 * 내 수로 끝나면 장군을 피한 내 궁이 마주 서는 것이다. 점수는 빅장이 된 판의 것이다
 */
export function calledText(after: Board, line: readonly Move[]): WrongText {
  const [first] = line as [Move];
  const end = line.reduce(applyMove, after);
  const taken = after[first.to] !== "";
  const took = `${pointName(first.to)}의 ${taken ? obj(pieceName(after, first.to)) : ""}`;
  const mover = pieceName(after, first.from);
  const to = ro(pointName(first.to));
  const score = `그때 ${scoreLine(end)}`;
  if (line.length % 2 === 0) {
    const fled = line[line.length - 1] as Move;
    return {
      wrong: "빅장이 되어 한이 점수로 이겨요.",
      wrongHint: `한이 ${taken ? `${took} 잡으며` : `${obj(mover)} ${to} 옮겨`} 장군을 부를 수 있어요. 내 궁이 ${ro(pointName(fled.to))} 피하면 두 궁이 마주 봐 빅장이 돼요. ${FACING} ${score}`,
    };
  }
  const calls =
    line.length > 1
      ? `한이 먼저 ${taken ? `${took} 잡고` : `${obj(mover)} ${to} 옮기고`}, 그다음 빅장을 부를 수 있어요.`
      : taken
        ? `한이 ${took} 잡으면서 빅장을 부를 수 있어요.`
        : after[first.from] === "hK"
          ? `한의 궁이 ${to} 가서 빅장을 부를 수 있어요.`
          : `한의 ${subj(mover)} ${to} 비켜서 빅장을 부를 수 있어요.`;
  return {
    wrong: "한이 빅장을 불러 점수로 이겨요.",
    wrongHint: `${calls} ${FACING} ${score}`,
  };
}

/**
 * 「빅장, 부를까 피할까」에서 틀린 까닭: 뒤진 판에서 빅장을 불렀거나, 한의 빅장을 막지 못했다.
 * 앞선 판에서 다른 수를 두었으면 null(화면의 기본 글)
 */
export function facingWrong(board: Board, move: Move): WrongText | null {
  if (choLead(board) > 0) return null;
  const after = applyMove(board, move);
  if (kingsFacing(after)) return { wrong: CALLED, wrongHint: scoreLine(after) };
  const calls = hanCalls(after);
  return calls
    ? {
        wrong: "한이 빅장을 불러 점수로 이겨요.",
        wrongHint: `${calls} ${scoreLine(after)}`,
      }
    : null;
}

/** 빅장을 모르면(빅장이 되는 수는 없는 셈) 이 첫 수가 두 수 외통으로 보이나. 두자마자 빅장인 수는 넘기지 않는다 */
export function looksLikeMateInTwo(board: Board, move: Move): boolean {
  const mated = (b: Board) =>
    inCheck(b, "h") && legalMoves(b, "h", true).length === 0;
  const canMate = (b: Board) =>
    legalMoves(b, "c", true).some((m) => mated(applyMove(b, m)));
  const after = applyMove(board, move);
  const replies = legalMoves(after, "h", true);
  if (replies.length === 0) return inCheck(after, "h");
  return (
    (inCheck(after, "h") || canMate(after)) &&
    replies.every((r) => canMate(applyMove(after, r)))
  );
}

/**
 * 「빅장 길을 막고 외통하기」 첫 수가 틀린 까닭: 빅장을 불렀거나, 외통 모양은 맞지만 한이 빅장으로 빠져나간다.
 * 외통 모양부터 아니면 null(화면의 기본 글)
 */
export function mateBehindWrong(board: Board, move: Move): WrongText | null {
  const after = applyMove(board, move);
  if (kingsFacing(after)) return { wrong: CALLED, wrongHint: scoreLine(after) };
  const calls = hanCalls(after);
  if (!calls || !looksLikeMateInTwo(board, move)) return null;
  return {
    wrong: "외통하기 전에 한이 빅장을 불러요.",
    wrongHint: `${calls} 두 궁 사이에 기물을 세우거나, 한의 궁이 갈 자리를 지키면서 몰아야 해요.`,
  };
}
