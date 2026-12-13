// 시험 도우미(bench에서만 불러 쓴다): 「금지에서 빠져나오기(흑)」 장면 고르기.
// 컴퓨터끼리 둔 렌주 판에서 흑 차례 장면을 모으고, 가벼운 거르기(엔진 몰아붙이기 읽기 `vct.ts`) 뒤 남은 장면만
// 무거운 증명(escape-proof-suite.ts, 양쪽 모든 수 읽기)에 넘긴다. 거르기는 후보를 줄이기만 하고 답을 정하지 않는다:
// 문제로 쓰는 장면의 정답·오답은 모두 증명이 정한다.
import { createRng, nextInt } from "@game/mighty-engine";
import { type OmokBot, omokBotFor } from "@game/omok-ai";
import {
  type Cell,
  createMatch,
  emptyBoard,
  fivePoints,
  forbiddenReason,
  legalMoves,
  pointAt,
  pointName,
  STANDARD_RULES,
  seatToMove,
  step,
  stoneOfSeat,
  threatWinLength,
  viewOf,
  xyOf,
} from "@game/omok-engine";

/** 컴퓨터끼리 둔 판의 흑 차례 장면 */
export interface EscapeCandidate {
  /** 어디서 왔나(씨앗, 몇 수째) */
  from: string;
  black: string[];
  white: string[];
}

const placed = (board: readonly Cell[], at: number, stone: 1 | 2): Cell[] => {
  const next = [...board];
  next[at] = stone;
  return next;
};

/**
 * 가벼운 거르기: 흑이 한 수 쉰다면 백이 넷과 셋 위협으로 `within`수 안에 이기고(렌주), 흑에게 금지가 없다면(자유 규칙) 못 이긴다
 */
export function looksLikeEscape(
  board: readonly Cell[],
  within: number,
  tally?: Record<string, number>,
): boolean {
  const note = (k: string) => {
    if (tally) tally[k] = (tally[k] ?? 0) + 1;
  };
  if (fivePoints(board, 1, "renju").length > 0) return false;
  if (fivePoints(board, 2, "renju").length > 0) return false;
  if (threatWinLength(board, 2, "renju", within) === null) return false;
  note("백 위협");
  if (threatWinLength(board, 2, "free", within) !== null) return false;
  note("금지 때문");
  return true;
}

/**
 * 백이 넷을 만들 자리(`aims`)마다 그 넷의 다섯 자리 가운데, 백이 그 자리에 둔 판에서 흑에게 금지인 자리.
 * 이것이 비면 백의 위협은 금지 노림이 아니다(예: 흑의 이기는 자리가 금지라 백의 평범한 열린 셋을 못 막는 판)
 */
export function aimedTargets(
  board: readonly Cell[],
  aims: readonly number[],
): number[] {
  return [
    ...new Set(
      aims.flatMap((m) => {
        const after = placed(board, m, 2);
        return fivePoints(after, 2, "renju").filter(
          (x) => forbiddenReason(after, x, 1, "renju") !== null,
        );
      }),
    ),
  ];
}

/**
 * 컴퓨터 `levels`(흑, 백 단계)가 렌주로 둔 한 판의 흑 차례 장면들(흑 돌 `minStones`개부터).
 * 같은 단계끼리는 씨앗이 달라도 같은 판이 되풀이되므로, 첫 `opening`수는 씨앗으로 판 가운데 7×7 안에 흩어 둔다
 */
export function gameScenes(
  levels: readonly [number, number],
  seed: number,
  opening = 0,
  minStones = 5,
): { from: string; board: Cell[] }[] {
  let { state } = createMatch({ ...STANDARD_RULES, variant: "renju" }, seed);
  const rng = createRng(seed * 7919 + opening);
  const bots = [omokBotFor(levels[0]), omokBotFor(levels[1])];
  const scenes: { from: string; board: Cell[] }[] = [];
  for (let guard = 0; guard < 225; guard++) {
    const seat = seatToMove(state);
    if (seat === null) break;
    const stone = stoneOfSeat(state, seat);
    let at: number;
    if (state.moves.length < opening) {
      const near = legalMoves(state.board, stone, "renju").filter((q) => {
        const [x, y] = xyOf(q);
        return Math.abs(x - 7) <= 3 && Math.abs(y - 7) <= 3;
      });
      at = near[nextInt(rng, near.length)] as number;
    } else {
      const action = (bots[stone - 1] as OmokBot).decide(
        viewOf(state, seat),
        rng,
      );
      if (action.type !== "place") break;
      at = action.at;
    }
    const result = step(state, seat, { type: "place", at });
    if (!result.ok) break;
    state = result.state;
    const n = state.moves.length;
    // 백이 막 둔 뒤 = 흑 차례
    if (state.phase === "play" && n % 2 === 0 && n / 2 >= minStones)
      scenes.push({
        from: `${levels.join("-")}/${opening}/${seed}/${n}`,
        board: [...state.board],
      });
  }
  return scenes;
}

/** 자리 이름 목록으로 판을 만든다 */
export function boardFrom(
  black: readonly string[],
  white: readonly string[],
): Cell[] {
  const board = emptyBoard();
  for (const p of black) board[pointAt(p)] = 1;
  for (const p of white) board[pointAt(p)] = 2;
  return board;
}

/** 판을 자리 이름 목록으로 */
export function stonesOf(board: readonly Cell[]): {
  black: string[];
  white: string[];
} {
  const black: string[] = [];
  const white: string[] = [];
  board.forEach((c, at) => {
    if (c === 1) black.push(pointName(at));
    if (c === 2) white.push(pointName(at));
  });
  return { black, white };
}
