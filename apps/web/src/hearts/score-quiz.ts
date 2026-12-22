/*
 * 하트 입문 1·4의 점수 셈(docs/60-curriculum-hearts.md 입문 1·4): 판 끝 점수, 문 슛, 게임 끝.
 *
 * 표 하나(`ScoreBoard`)에 적은 자리마다의 먹은 카드와 점수를 보고 묻는 것(`ScoreAsked`)의 답을 「아는 개념 묶음」으로 센다. 모든 개념을
 * 알면 엔진과 같고(시험이 본다), 하나를 모르면 그 자리에서 흔히 하는 틀린 답이 된다. 오답은 그 틀린 답과 이름 붙은 틀린 생각
 * (`SCORE_WRONG`)에서만 나온다.
 */
import { wa } from "@/lib/josa";

import { SEAT_NAMES } from "./tutorial-tricks";

/** 한 사람이 한 판에서 먹은 점수 카드 */
export interface Taken {
  hearts: number;
  queen: boolean;
  /** ◆J(옵션을 켠 게임의 표에만 적는다) */
  jack?: boolean;
}

/** 점수 글. 0점 아래는 빼기 기호로 적는다(「−10점」) */
export const signedPoints = (points: number) =>
  `${points < 0 ? "−" : ""}${Math.abs(points)}점`;

/** 표 한 줄(한 사람). 표에는 적은 칸만 보인다 */
export interface ScoreRow {
  taken?: Taken;
  /** 지난 판까지의 점수 */
  before?: number;
  /** 이 판에서 받는 점수. 묻는 자리는 null(표에 「?」) */
  points?: number | null;
  /** 이 판까지 더한 점수 */
  after?: number;
}

/** 자리 차례(나, 민준, 서연, 지호) */
export type ScoreBoard = FourSeats<ScoreRow>;

/** 자리마다 하나씩, 넷 */
export type FourSeats<T> = readonly [T, T, T, T];

/** 네 자리의 값으로 표를 만든다. 자리가 넷이 아니면 타입이 막는다 */
export const boardFrom = <T>(
  [me, left, across, right]: FourSeats<T>,
  row: (value: T, seat: number) => ScoreRow,
): ScoreBoard => [row(me, 0), row(left, 1), row(across, 2), row(right, 3)];

export const END_SCORE = 100;
const MOON = 26;

export type ScoreConcept =
  /** ♠Q는 13점 */
  | "queen"
  /** 네 사람 점수를 더하면 26점 */
  | "rest"
  /** 이 판의 점수를 지난 점수에 더한다 */
  | "add"
  /** 남이 문 슛을 하면 26점을 받는다 */
  | "moonOther"
  /** 문 슛을 한 사람은 0점 */
  | "moonMine"
  /** 하트 한 장을 놓치면 문 슛이 아니다 */
  | "missHeart"
  /** ♠Q를 놓치면 문 슛이 아니다 */
  | "missQueen"
  /** 남이 하트를 한 장이라도 먹으면 문 슛은 막힌다 */
  | "blocked"
  /** 남이 ♠Q를 먹어도 문 슛은 막힌다 */
  | "blockedQueen"
  /** 남이 먹은 점수 카드가 없으면 아직 할 수 있다 */
  | "open"
  /** 100점에 못 미치면 이어서 한다 */
  | "under"
  /** 정확히 100점이어도 끝난다 */
  | "exact"
  /** 판 도중에는 끝나지 않는다 */
  | "midRound"
  /** 100점을 넘은 사람이 아니라 점수가 가장 낮은 사람이 이긴다 */
  | "lowest"
  /** 가장 낮은 사람이 여럿이면 함께 이긴다 */
  | "share"
  /** 가장 낮은 사람이 여럿이어도 게임은 끝난다 */
  | "tieEnds";

export type ScoreAsked =
  /** 네 사람이 이 판에서 받는 점수 */
  | { kind: "points" }
  /** 표에 「?」로 둔 사람의 점수 */
  | { kind: "rest"; seat: number }
  /** 그 자리가 이 판에서 받는 점수 */
  | { kind: "round"; seat: number }
  /** 이 판까지 더한 그 자리의 점수 */
  | { kind: "sum"; seat: number }
  /** 그 자리가 이 판에서 아직 문 슛을 할 수 있나 */
  | { kind: "alive"; seat: number }
  /** 판이 끝난 뒤 게임이 끝나나 */
  | { kind: "end" }
  /** 판 도중에 게임이 끝나나 */
  | { kind: "midEnd" }
  /** 가장 낮은 사람이 여럿일 때 게임이 끝나나 */
  | { kind: "tieEnd" }
  /** 누가 이겼나 */
  | { kind: "winner" };

/** 네 사람 점수나 이긴 자리는 수 여럿, 한 사람 점수는 수, 할 수 있나·끝나나는 참거짓 */
export type ScoreValue = readonly number[] | number | boolean;

type Knows = (concept: ScoreConcept) => boolean;

const takenIn = (board: ScoreBoard, seat: number): Taken =>
  board[seat]?.taken ?? { hearts: 0, queen: false };
const afterIn = (board: ScoreBoard) => board.map((row) => row.after as number);

/** 문 슛을 한 자리. 없으면 -1 */
function shooterBy(board: ScoreBoard, knows: Knows): number {
  return board.findIndex((_, seat) => {
    const { hearts, queen } = takenIn(board, seat);
    return (
      hearts >= (knows("missHeart") ? 13 : 12) && (queen || !knows("missQueen"))
    );
  });
}

function pointsBy(board: ScoreBoard, seat: number, knows: Knows): number {
  const { hearts, queen } = takenIn(board, seat);
  const eaten = hearts + (queen ? (knows("queen") ? 13 : 1) : 0);
  const shooter = shooterBy(board, knows);
  if (shooter < 0) return eaten;
  if (seat === shooter) return knows("moonMine") ? 0 : eaten;
  return eaten + (knows("moonOther") ? MOON : 0);
}

/** 가장 낮은(모르면 가장 높은) 점수를 받은 자리들 */
function winnersBy(board: ScoreBoard, knows: Knows): number[] {
  const after = afterIn(board);
  const best = knows("lowest") ? Math.min(...after) : Math.max(...after);
  const seats = after.flatMap((score, seat) => (score === best ? [seat] : []));
  return knows("share") ? seats : seats.slice(0, 1);
}

function valueBy(
  board: ScoreBoard,
  asked: ScoreAsked,
  knows: Knows,
): ScoreValue {
  switch (asked.kind) {
    case "points":
      return board.map((_, seat) => pointsBy(board, seat, knows));
    case "rest": {
      const others = board.reduce((sum, row) => sum + (row.points ?? 0), 0);
      return knows("rest") ? MOON - others : others;
    }
    case "round":
      return pointsBy(board, asked.seat, knows);
    case "sum": {
      const points = pointsBy(board, asked.seat, knows);
      return knows("add")
        ? (board[asked.seat]?.before as number) + points
        : points;
    }
    case "alive": {
      const others = board
        .map((_, seat) => takenIn(board, seat))
        .filter((_, seat) => seat !== asked.seat);
      const hearts = others.some((t) => t.hearts > 0);
      const queen = others.some((t) => t.queen);
      if (hearts || queen)
        return !(
          (hearts && knows("blocked")) ||
          (queen && knows("blockedQueen"))
        );
      return knows("open");
    }
    case "end": {
      const top = Math.max(...afterIn(board));
      if (top === END_SCORE) return knows("exact");
      return top > END_SCORE || !knows("under");
    }
    case "midEnd":
      return !knows("midRound");
    case "tieEnd":
      return knows("tieEnds");
    case "winner":
      return winnersBy(board, knows);
  }
}

export const scoreValue = (board: ScoreBoard, asked: ScoreAsked): ScoreValue =>
  valueBy(board, asked, () => true);

/** 그 개념 하나만 모르는 셈 */
export const without =
  (concept: ScoreConcept) =>
  (board: ScoreBoard, asked: ScoreAsked): ScoreValue =>
    valueBy(board, asked, (c) => c !== concept);

const seatOf = (asked: ScoreAsked) => ("seat" in asked ? asked.seat : 0);

/** 개념 하나를 모르는 셈 말고, 사람이 흔히 하는 틀린 셈 */
export const SCORE_WRONG = {
  "♠Q를 먹은 사람은 하트를 세지 않는다": (board) =>
    board.map((_, seat) => {
      const { hearts, queen } = takenIn(board, seat);
      return queen ? 13 : hearts;
    }),
  "♠Q를 잊고 하트 13점에서 뺀다": (board) =>
    13 - board.reduce((sum, row) => sum + (row.points ?? 0), 0),
  "이 판의 점수를 지난 점수에서 뺀다": (board, asked) =>
    (board[seatOf(asked)]?.before as number) -
    pointsBy(board, seatOf(asked), () => true),
  "남이 문 슛을 하면 하트 13점만 받는다": (board, asked) =>
    (board[seatOf(asked)]?.before as number) + 13,
  "문 슛을 한 사람의 점수에서 26점을 뺀다": (board, asked) =>
    (board[seatOf(asked)]?.before as number) - MOON,
  "문 슛이면 먹은 카드와 상관없이 26점을 받는다": () => MOON,
  "문 슛에 실패하면 26점을 받는다": () => MOON,
  "100점을 넘지 않은 사람이 모두 이긴다": (board) =>
    afterIn(board).flatMap((score, seat) => (score < END_SCORE ? [seat] : [])),
} as const satisfies Record<
  string,
  (board: ScoreBoard, asked: ScoreAsked) => ScoreValue
>;
export type ScoreWrong = keyof typeof SCORE_WRONG;

/** 자리 이름을 「나와 서연」·「나, 민준, 서연」으로 잇는다 */
export function seatList(seats: readonly number[]): string {
  const names = seats.map((seat) => SEAT_NAMES[seat] as string);
  return names.length === 2
    ? `${wa(names[0] as string)} ${names[1]}`
    : names.join(", ");
}

/** 보기 글 */
export function scoreOption(
  asked: ScoreAsked,
  value: ScoreValue,
  board: ScoreBoard,
): string {
  switch (asked.kind) {
    case "points":
      return (value as readonly number[])
        .map((points, seat) => `${SEAT_NAMES[seat]}\u00a0${points}점`)
        .join(", ");
    case "winner":
      return seatList(value as readonly number[]);
    case "alive":
      return value ? "남은 점수 카드를 모두 먹으면 성공해요" : "이미 막혔어요";
    case "end":
      return value ? "게임이 끝나요" : "다음 판을 이어서 해요";
    case "midEnd":
      return value ? "바로 게임이 끝나요" : "이 판을 끝까지 해요";
    case "tieEnd":
      return value
        ? `게임이 끝나고 ${seatList(winnersBy(board, () => true))} 모두 이겨요`
        : "한 사람만 가장 낮아질 때까지 이어서 해요";
    default:
      return `${value}점`;
  }
}

export interface ScoreProblem {
  board: ScoreBoard;
  asked: ScoreAsked;
  /** 이 문제가 가르치는 개념 하나 */
  concept: ScoreConcept;
  /** 물음이 다시 알려 주는 앞 개념 */
  tells?: readonly ScoreConcept[];
  /** 그 개념을 모르는 셈에 더하는 틀린 생각 */
  wrongs?: readonly ScoreWrong[];
  /** 셈이 아닌 틀린 생각을 적은 보기 */
  also?: string;
}

/** 보기: 수는 작은 것부터(`ordered`), 글은 정답부터 */
export function scoreOptions(p: ScoreProblem): {
  options: string[];
  answer: number;
  ordered?: true;
} {
  const right = scoreValue(p.board, p.asked);
  const values = [
    right,
    without(p.concept)(p.board, p.asked),
    ...(p.wrongs ?? []).map((w) => SCORE_WRONG[w](p.board, p.asked)),
  ];
  const text = (v: ScoreValue) => scoreOption(p.asked, v, p.board);
  if (typeof right !== "number")
    return {
      options: [...values.map(text), ...(p.also ? [p.also] : [])],
      answer: 0,
    };
  const sorted = [...new Set(values as number[])].sort((a, b) => a - b);
  return {
    options: sorted.map(text),
    answer: sorted.indexOf(right),
    ordered: true,
  };
}
