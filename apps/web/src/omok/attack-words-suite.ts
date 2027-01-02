/**
 * 공격 문제의 틀린 수 글과 둘째 수부터의 도움말이 판에서 참인지 보는 틀. 단위 시험(`attack-words.test.ts`)은 두 번
 * 이하로 남은 판을, 긴 점검(`attack-words.strength.ts`)은 닿는 판 모두를 본다.
 * 「몇 번 안에 이기지 못해요」라고 잘라 말한 수는 조용한 수와 상대의 모든 응수까지 읽는다(`forced-win-suite.ts`)
 */
import {
  type Cell,
  fivePoints,
  forbiddenReason,
  fourMoves,
  legalMoves,
  makesThreeThreat,
  other,
  step as place,
  pointName,
  threatReplies,
  threatWinFirstMoves,
  winningFirstMoves,
} from "@game/omok-engine";

import {
  type AttackMidHint,
  attackMidHint,
  attackWrong,
  attackWrongText,
} from "./attack-words";
import { forcedWinAfter } from "./forced-win-suite";
import { OMOK_PUZZLE_SETS, type OmokPuzzle } from "./puzzles";
import {
  firstWins,
  judgeMove,
  meOf,
  puzzleState,
  replyFor,
  solutionOf,
  variantOf,
} from "./study";

export type Attack = Extract<OmokPuzzle, { kind: "attack" }>;

export const ATTACKS: readonly Attack[] = OMOK_PUZZLE_SETS.flatMap((set) =>
  set.puzzles.filter((p): p is Attack => p.kind === "attack"),
);

export interface Spot {
  board: readonly Cell[];
  /** 앞서 내가 둔 수 */
  step: number;
  /** 이번까지 남은 횟수 */
  left: number;
  /** 연습 판정이 맞다고 하는 수 */
  right: number[];
}

/** 첫 수는 정답만, 그다음은 맞는 수를 모두 따라가며 화면에서 닿는 판(상대는 화면의 응수). 끝난 판은 뺀다 */
export function spotsOf(puzzle: Attack): Spot[] {
  const spots: Spot[] = [];
  const seen = new Set<string>();
  const walk = (state: ReturnType<typeof puzzleState>, step: number) => {
    const { board } = state;
    const key = board.join("");
    if (seen.has(key)) return;
    seen.add(key);
    const left = puzzle.moves - step;
    const right =
      step === 0 ? [solutionOf(puzzle)] : firstWins(puzzle, board, left);
    spots.push({ board, step, left, right });
    for (const at of right) {
      if (judgeMove(puzzle, board, at, step) !== "next") continue;
      const mine = place(state, 0, { type: "place", at });
      if (!mine.ok) throw new Error(`${puzzle.id}: ${pointName(at)}`);
      const reply = replyFor(puzzle, mine.state.board);
      if (reply === null) throw new Error(`${puzzle.id}: 상대 응수가 없다`);
      const theirs = place(mine.state, 1, { type: "place", at: reply });
      if (!theirs.ok) throw new Error(`${puzzle.id}: ${pointName(reply)}`);
      walk(theirs.state, step + 1);
    }
  };
  walk(puzzleState(puzzle), 0);
  return spots;
}

/**
 * 그 판의 틀린 수 가운데 까닭이 거짓인 것(없어야 한다)과, 까닭마다 센 수. `moves`가 "fours"면 넷이 되는 수와 넷이 되지
 * 않는 수 하나만 본다(넷이 되지 않는 수는 모두 같은 갈래다)
 */
export function checkReasons(
  puzzle: Attack,
  { board, step, left, right }: Spot,
  moves: "all" | "fours" = "all",
): { wrong: string[]; counts: Record<string, number> } {
  const me = meOf(puzzle);
  const variant = variantOf(puzzle);
  const fives = fivePoints(board, me, variant);
  const later = left > 1 ? winningFirstMoves(board, me, variant, left + 1) : [];
  /** 물음이 말한 수단(넷, 또는 넷과 열린 셋)으로 남은 횟수 안에 이기는 첫 수 */
  const byMeans = puzzle.threes
    ? threatWinFirstMoves(board, me, variant, left)
    : winningFirstMoves(board, me, variant, left);
  /** 글이 말하는 것마다, 이 수에서 참인가. 잘라 말하면 조용한 수와 상대의 모든 응수까지 읽는다 */
  const claims: [RegExp, (at: number) => boolean][] = [
    [/다섯이 되지 않아요/, (at) => left === 1 && !fives.includes(at)],
    [/이길 수 있지만/, (at) => later.includes(at)],
    [
      /이기지 못해요|안에는 안 돼요/,
      (at) => !forcedWinAfter(board, me, variant, at, left).wins,
    ],
    [/몰아 .* 이기는 수가 아니에요/, (at) => !byMeans.includes(at)],
    [/이기는 길이 있어요/, () => right.every((at) => byMeans.includes(at))],
  ];
  const wrong: string[] = [];
  const counts: Record<string, number> = {};
  let misses = legalMoves(board, me, variant).filter(
    (at) => !right.includes(at),
  );
  if (moves === "fours") {
    const fours = fourMoves(board, me, variant);
    const plain = misses.find((at) => !fours.includes(at));
    misses = misses.filter((at) => at === plain || fours.includes(at));
  }
  for (const at of misses) {
    const kind = attackWrong(puzzle, board, at, step);
    counts[kind] = (counts[kind] ?? 0) + 1;
    const text = attackWrongText(puzzle, kind, step);
    const said = claims.filter(([words]) => words.test(text));
    if (
      said.length === 0 ||
      said.some(([, holds]) => !holds(at)) ||
      // 늦게라도 이기는 수를 못 이긴다고만 하지 않는다
      (kind === "notInTime" && later.includes(at))
    )
      wrong.push(`${step + 1}번째 수 ${pointName(at)} ${text}`);
  }
  return { wrong, counts };
}

const withStone = (board: readonly Cell[], at: number, stone: Cell): Cell[] => {
  const next = [...board];
  next[at] = stone;
  return next;
};

/** 막을 수 없는 넷을 만드는 수: 다섯 자리가 둘 이상이거나, 하나인데 상대에게 금지다 */
function unstoppables(puzzle: Attack, board: readonly Cell[]): number[] {
  const me = meOf(puzzle);
  const variant = variantOf(puzzle);
  return fourMoves(board, me, variant).filter((at) => {
    const after = withStone(board, at, me);
    const fives = fivePoints(after, me, variant);
    const [only] = fives;
    return (
      fives.length >= 2 ||
      (only !== undefined &&
        forbiddenReason(after, only, other(me), variant) !== null)
    );
  });
}

/** 넷(셋까지 쓰는 문제는 열린 셋도)을 만들고, 상대가 어떻게 막아도 막을 수 없는 넷을 만들 수 있는 수 */
function pushes(puzzle: Attack, board: readonly Cell[]): number[] {
  const me = meOf(puzzle);
  const variant = variantOf(puzzle);
  const tries = fourMoves(board, me, variant);
  if (puzzle.threes)
    for (const at of legalMoves(board, me, variant))
      if (!tries.includes(at) && makesThreeThreat(board, at, me, variant))
        tries.push(at);
  return tries.filter((at) => {
    const after = withStone(board, at, me);
    return threatReplies(after, me, variant).every(
      (reply) =>
        unstoppables(puzzle, withStone(after, reply, other(me))).length > 0,
    );
  });
}

/** 둘째 수부터의 판에서 도움말의 갈래와 그 말에 맞는 수 */
export function saidBy(
  puzzle: Attack,
  { board, step }: Spot,
): { kind: AttackMidHint; said: number[] } {
  const kind = attackMidHint(puzzle, board, step);
  const said = {
    five: () => fivePoints(board, meOf(puzzle), variantOf(puzzle)),
    last: () => unstoppables(puzzle, board),
    push: () => pushes(puzzle, board),
  }[kind]();
  return { kind, said: said.sort((a, b) => a - b) };
}
