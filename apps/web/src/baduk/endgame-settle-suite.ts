// 시험 도우미(시험·bench에서만 불러 쓴다): 끝내기 문제 하나를 확인해 기록(endgame-checked.json)의 한 줄을 만드는 계산.
// 어느 문제를 얼마나 깊게 보는지, 무엇을 정답·둘째 값으로 삼는지, 어떤 수순을 고르는지가 모두 여기 있다.
// 이 파일은 기록의 지문(endgame-checked-suite.ts)에 들어, 바꾸면 bench로 다시 세야 단위 시험이 통과한다
import { pointName } from "@game/baduk-engine";

import { hiddenSente, unmarkedWeak } from "./endgame-cut-suite";
import { type Fits, keepsWhole, settleMoves } from "./endgame-proof-suite";
import { readWhole, wholeArea } from "./endgame-whole-suite";
import type { BadukPuzzle } from "./puzzles";
import { endgameArea, PUZZLE_SIZE, puzzleState, solutionOf } from "./study";
import { compareStory, endgameSpots } from "./study-explain";

export type Endgame = Extract<BadukPuzzle, { kind: "endgame" }>;

/** 판 전체를 끝까지 읽은 문제. 새로 만드는 끝내기 문제는 여기에 든다 */
export const READ_WHOLE: readonly string[] = [
  "endgame-bigger-9",
  "endgame-sente-9",
  "endgame-sente-10",
  "endgame-four-7",
  "endgame-four-8",
  "endgame-four-9",
  "endgame-four-10",
  "endgame-four-11",
];

/**
 * 첫 수마다의 값을 확정하는(endgame-proof-suite.ts) 문제. 「네 곳의 역끝내기」만 뺀다: 장면이 많아 5분 안에 끝나지 않는 판이 있고,
 * 첫 수마다의 값은 four-reverse-checked.json에 따로 있다
 */
export const isSettled = (p: Endgame) => p.mode !== "four-reverse";
/** 상대가 판 어디에 두어도 정답이 그대로인지까지 보는 문제 */
export const isKept = (p: Endgame) =>
  p.mode === "compare" || READ_WHOLE.includes(p.id);
/** 확정할 때와 판 전체를 볼 때 읽는 장면의 상한. 넘는 판은 모르는 것이라, 기록을 쓰지 않고 오류로 멈춘다 */
const SETTLE_LIMIT = 3_000_000;
const KEEP_LIMIT = 5_000_000;

export interface EndgameCheck {
  id: string;
  /** 판(흑·백 돌과 곳)과, 해설이 곳마다 부르는 자리·크기·선수인지, 읽을 때 두는 자리 */
  key: string;
  hidden: string[];
  weak: string[];
  settled?:
    | {
        /** 첫 수마다 표시된 곳(과 단수를 잇거나 따내는 자리) 안에서 끝까지 두었을 때의 점수 차(흑 − 백), 큰 것부터 */
        scores: string;
        /** 그 가운데 확정하지 못한 첫 수 */
        unproven: string;
        /** 정답부터 두 편이 끝까지 가장 좋게 둔 수순 */
        line?: string;
        /** 상대가 판 어디에 두어도 그 값을 지키는지 보이지 못한 첫 수 */
        lost?: string[];
        /** 확정할 때와 판 전체를 볼 때 읽은 장면 수 */
        scenes: number[];
      }
    | undefined;
  whole?: {
    /** 상대가 이어 두면 잡힐 수도 있는 돌. 나머지 돌은 모두 산다 */
    shaky: string;
    /** 두 편이 둘 수 있게 둔 빈 점 */
    open: string;
    /** 첫 수마다 끝까지 가장 좋게 두었을 때의 점수 차(흑 − 백), 큰 것부터 */
    scores: string;
  };
}

const names = (points: readonly number[]) =>
  points.map((p) => pointName(p, PUZZLE_SIZE)).join(" ");

export const endgameKey = (p: Endgame) =>
  [
    ...[p.black, p.white, ...p.spots].map((xs) => xs.join(" ")),
    endgameSpots(p)
      .map(
        (s) =>
          `${names([s.move])} ${s.size}${s.blackSente ? " 흑 선수" : ""}${s.whiteSente ? " 백 선수" : ""}`,
      )
      .join(", "),
    names(endgameArea(p)),
  ].join("|");

/** 첫 수마다의 점수 차, 큰 것부터 */
const scoreText = (rows: readonly { at: number | null; score: number }[]) =>
  [...rows]
    .sort((a, b) => b.score - a.score)
    .map((m) => `${m.at === null ? "쉬기" : names([m.at])} ${m.score}`)
    .join(", ");

/**
 * 「역끝내기냐 큰 후수냐」의 수순이 해설과 같은 순서인지: 곳마다 해설이 말한 편이 처음 두고, 백이 선수로 두면 흑이 바로 받는다.
 * 값이 같은 다른 순서도 있어(역끝내기 곳이 남은 채 다른 곳을 이어 두는 등) 해설과 어긋나는 수순은 고르지 않는다
 */
function storyOrder(p: Endgame): Fits {
  const { rev, big, small, revWins } = compareStory(p);
  const firstBy = [
    { spot: rev.spot, by: revWins ? 1 : 2 },
    { spot: big.spot, by: revWins ? 2 : 1 },
    { spot: small.spot, by: revWins ? 1 : 2 },
  ];
  const { replies } = rev.theirs;
  return (board, mover, at) => {
    const asked =
      !revWins &&
      mover === 1 &&
      rev.spot.some((q) => board[q] === 2) &&
      replies.every((q) => board[q] === 0);
    if (asked) return at !== null && replies.includes(at);
    const fresh = firstBy.find(
      ({ spot }) =>
        at !== null && spot.includes(at) && spot.every((q) => board[q] === 0),
    );
    return fresh === undefined || fresh.by === mover;
  };
}

function settleEndgame(p: Endgame): EndgameCheck["settled"] {
  const { board } = puzzleState(p);
  const area = endgameArea(p);
  const { rows, scenes, lineFrom, guide } = settleMoves(
    board,
    area,
    1,
    SETTLE_LIMIT,
  );
  const text = (some: typeof rows) =>
    scoreText(some.map((r) => ({ at: r.at, score: r.low })));
  const settled = {
    scores: text(rows),
    unproven: text(rows.filter((r) => !r.proven)),
    scenes: [scenes],
  };
  if (!isKept(p)) return settled;
  const best = solutionOf(p);
  const score = rows.find((r) => r.at === best)?.low as number;
  const rest = Math.max(...rows.flatMap((r) => (r.at === best ? [] : r.high)));
  const claim = { best, score, rest };
  const { lost, read } = keepsWhole(board, area, claim, guide, KEEP_LIMIT);
  const each = (moves: readonly (number | null)[]) =>
    moves.map((at) => (at === null ? "쉬기" : names([at])));
  return {
    ...settled,
    scenes: [scenes, read],
    line: each(
      lineFrom(best, p.mode === "compare" ? storyOrder(p) : undefined),
    ).join(" "),
    lost: each(lost),
  };
}

export function checkEndgame(p: Endgame): EndgameCheck {
  const { board } = puzzleState(p);
  const check: EndgameCheck = {
    id: p.id,
    key: endgameKey(p),
    hidden: hiddenSente(p),
    weak: unmarkedWeak(p),
    ...(isSettled(p) ? { settled: settleEndgame(p) } : {}),
  };
  if (!READ_WHOLE.includes(p.id)) return check;
  const { open, shaky } = wholeArea(board);
  return {
    ...check,
    whole: {
      shaky: names(shaky),
      open: names(open),
      scores: scoreText(readWhole(board)),
    },
  };
}
