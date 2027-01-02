// 시험 도우미(시험·bench에서만 불러 쓴다): 끝내기 문제 하나를 확인해 기록(endgame-checked.json)의 한 줄을 만드는 계산.
// 어느 문제를 얼마나 깊게 보는지, 무엇을 정답·둘째 값으로 삼는지, 어떤 수순을 고르는지가 모두 여기 있다.
// 이 파일은 기록의 지문(endgame-checked-suite.ts)에 들어, 바꾸면 bench로 다시 세야 단위 시험이 통과한다
import { pointName, solveEndgame } from "@game/baduk-engine";

import { hiddenSente, unmarkedWeak } from "./endgame-cut-suite";
import { type Fits, keepsWhole, settleMoves } from "./endgame-proof-suite";
import { readSente, type SenteCheck, settleSente } from "./endgame-sente-suite";
import { readWhole, wholeArea } from "./endgame-whole-suite";
import { newAtari } from "./new-atari";
import type { BadukPuzzle } from "./puzzles";
import { endgameArea, PUZZLE_SIZE, puzzleState, solutionOf } from "./study";
import { compareStory, endgameSpots } from "./study-explain";

export type Endgame = Extract<BadukPuzzle, { kind: "endgame" }>;

/**
 * 판 전체를 끝까지 읽는 문제 가운데, 한 점 틀린 값이 걸리는지(`keepsEdges`)를 단위 시험이 그때그때 다시 읽을 만큼 가벼운 것.
 * 나머지는 그 결과를 기록에 적고 단위 시험은 기록을 본다
 */
export const QUICK_WHOLE: readonly string[] = [
  "endgame-bigger-14",
  "endgame-bigger-12",
  "endgame-bigger-13",
  "endgame-bigger-9",
  "endgame-sente-12",
  "endgame-sente-13",
  "endgame-sente-9",
  "endgame-sente-11",
  "endgame-sente-14",
  "endgame-sente-10",
  "endgame-four-9",
];

/**
 * 판 전체를 끝까지 읽은 문제. 새로 만드는 끝내기 문제는 여기에 든다.
 * 네 곳 끝내기 3번은 땅이 넓어 상한을 넘는다(표시된 곳과 단수 자리 안에서만 확정한다)
 */
export const READ_WHOLE: readonly string[] = [
  ...QUICK_WHOLE,
  "endgame-sente-15",
  "endgame-four-12",
  "endgame-four-13",
  "endgame-four-14",
  "endgame-four-15",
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
/** 선수인지 읽을 때의 상한. 넘으면 기록에 「모름」으로 적는다(통과로 치지 않는다) */
const SENTE_LIMIT = 1_500_000;

export interface EndgameCheck {
  id: string;
  /** 판(흑·백 돌과 곳)과, 해설이 곳마다 부르는 자리·크기·선수인지, 읽을 때 두는 자리. 「역끝내기냐 큰 후수냐」는 해설이 말하는 순서도 */
  key: string;
  hidden: string[];
  weak: string[];
  /** 두면 상대 돌이 단수가 되는 곳마다, 해설이 선수라고 하는지와 둔 뒤의 판을 읽은 답(endgame-sente-suite.ts) */
  sente: SenteRow[];
  settled?:
    | {
        /** 첫 수마다 표시된 곳과, 단수가 되는 돌의 자리·활로 안에서 끝까지 두었을 때의 점수 차(흑 − 백), 큰 것부터 */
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
    /** `QUICK_WHOLE`이 아닌 문제만 적는다 */
    edges?: KeepsEdges;
  };
}

/** 지키지 못한 첫 수(「E7 쉬기」, 없으면 빈 글). 둘씩인 것은 먼저 볼 수를 알려 줄 때와 알려 주지 않을 때다 */
export interface KeepsEdges {
  /** 판 전체를 끝까지 읽은 값 그대로 */
  exact: string[];
  /** 정답의 값을 한 점 높였을 때 */
  higher: string[];
  /** 나머지의 값을 한 점 낮췄을 때 */
  lower: string[];
}

export interface SenteRow extends SenteCheck {
  /** 두는 편과 자리(「흑 F2」) */
  move: string;
  told: "선수" | "후수";
}

const names = (points: readonly number[]) =>
  points.map((p) => pointName(p, PUZZLE_SIZE)).join(" ");
const eachMove = (moves: readonly (number | null)[]) =>
  moves.map((at) => (at === null ? "쉬기" : names([at])));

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
    ...(p.mode === "compare" ? [storyKey(p)] : []),
  ].join("|");

/** 수순을 고르는 데 쓰는 해설의 셈(`storyOrder`): 어느 곳이 역끝내기·큰 후수·작은 후수이고 무엇부터 두는지 */
function storyKey(p: Endgame): string {
  const { rev, big, small, revWins } = compareStory(p);
  const at = (s: { move: number }) => names([s.move]);
  return `역끝내기 ${at(rev)}, 큰 후수 ${at(big)}, 작은 후수 ${at(small)}, ${revWins ? "역끝내기" : "큰 후수"}부터`;
}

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

/**
 * 확정할 때 둘 자리: 표시된 곳 모두에, 어느 편이든 거기에 두어 새로 단수가 되는 돌의 자리와 활로를 더한 것.
 * 돌이 따내진 자리에 되놓는 수까지 봐야 값이 맞는다(2027-01-01, 빼고 읽어 네 곳 끝내기 15번 D2의 손해 4점을 2점으로 알았다).
 * 「역끝내기냐 큰 후수냐」는 넣으면 장면이 상한을 넘어 표시된 곳만 읽는다(정답과 둘째 값은 `keepsWhole`이 판 전체로 본다)
 */
function settleArea(p: Endgame): number[] {
  const { board } = puzzleState(p);
  const marked = endgameArea(p);
  if (p.mode === "compare") return marked;
  const threatened = marked.flatMap((move) =>
    ([1, 2] as const).flatMap((mover) => {
      const { at, replies } = newAtari(board, move, mover);
      return [...at, ...replies];
    }),
  );
  return [...new Set([...marked, ...threatened])];
}

function settleEndgame(p: Endgame): EndgameCheck["settled"] {
  const { board } = puzzleState(p);
  const area = settleArea(p);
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
  return {
    ...settled,
    scenes: [scenes, read],
    line: eachMove(
      lineFrom(best, p.mode === "compare" ? storyOrder(p) : undefined),
    ).join(" "),
    lost: eachMove(lost),
  };
}

/**
 * 두면 단수가 되는 곳마다 정말 선수인지 읽는다. 판 전체를 읽을 수 있는 문제는 판 전체로, 나머지는 표시된 곳과 단수 자리 안에서
 * 읽는다. 큰 두 묶음(「역끝내기냐 큰 후수냐」·「네 곳의 역끝내기」)은 장면이 많아 따내진 자리에 다시 두는 수는 빼고 읽는다
 */
export function checkSente(p: Endgame): SenteRow[] {
  const { board } = puzzleState(p);
  const area = endgameArea(p);
  const retake = p.mode !== "compare" && p.mode !== "four-reverse";
  return endgameSpots(p).flatMap((s) =>
    ([1, 2] as const).flatMap((mover) => {
      const told = mover === 1 ? s.blackSente : s.whiteSente;
      const { stones, replies } = mover === 1 ? s.mine : s.theirs;
      if (stones === 0 && !told) return [];
      const at =
        mover === 1
          ? s.move
          : solveEndgame(board, s.spot, 2).best.find((m) => m !== null);
      if (at === undefined || at === null) return [];
      return [
        {
          move: `${mover === 1 ? "흑" : "백"} ${names([at])}`,
          told: told ? ("선수" as const) : ("후수" as const),
          ...(READ_WHOLE.includes(p.id)
            ? readSente(board, at, mover, replies)
            : settleSente(board, area, at, mover, SENTE_LIMIT, {
                receives: replies,
                retake,
              })),
        },
      ];
    }),
  );
}

/**
 * `keepsWhole`이 맞는 값은 지킨다고, 한 점 틀린 값은 못 지킨다고 하는지. `score`·`rest`는 판 전체를 끝까지 읽은 정답의 값과 둘째 값이다
 */
export function keepsEdges(
  p: Endgame,
  score: number,
  rest: number,
  limit = KEEP_LIMIT,
): KeepsEdges {
  const { board } = puzzleState(p);
  const area = endgameArea(p);
  const best = solutionOf(p);
  const { guide } = settleMoves(board, area, 1, SETTLE_LIMIT);
  const untold: typeof guide = () => () => [];
  const lost = (claim: { best: number; score: number; rest: number }) =>
    [guide, untold].map((tell) =>
      eachMove(keepsWhole(board, area, claim, tell, limit).lost).join(" "),
    );
  return {
    exact: lost({ best, score, rest }),
    higher: lost({ best, score: score + 1, rest }),
    lower: lost({ best, score, rest: rest - 1 }),
  };
}

export function checkEndgame(p: Endgame): EndgameCheck {
  const { board } = puzzleState(p);
  const check: EndgameCheck = {
    id: p.id,
    key: endgameKey(p),
    hidden: hiddenSente(p),
    weak: unmarkedWeak(p),
    sente: checkSente(p),
    ...(isSettled(p) ? { settled: settleEndgame(p) } : {}),
  };
  if (!READ_WHOLE.includes(p.id)) return check;
  const { open, shaky } = wholeArea(board);
  const scores = readWhole(board);
  const [top, second] = scores.map((m) => m.score) as [number, number];
  return {
    ...check,
    whole: {
      shaky: names(shaky),
      open: names(open),
      scores: scoreText(scores),
      ...(QUICK_WHOLE.includes(p.id)
        ? {}
        : { edges: keepsEdges(p, top, second) }),
    },
  };
}
