// 시험 도우미(시험에서만 불러 쓴다): 끝내기 문제에 숨은 선수나 처음부터 잡히는 돌이 있는지 본다.
// 문제의 정답은 표시된 곳(`spots`) 안에서만 두어 읽고, 선수인지는 단수가 되는지로 본다. 그래서 단수가 아니어도
// 끊겨서 받아야 하는 수와, 표시되지 않은 자리에서 이미 잡히는 돌을 모른다. 그런 것이 있으면 정답이 틀릴 수 있다.
// 읽는 범위는 돌에서 `CUT_NEAR`칸 안, `CUT_DEPTH`수까지다. 그보다 길거나 먼 수는 보지 않는다
import {
  type Board,
  canKill,
  groupOf,
  neighbors,
  pointName,
  type Stone,
  solveEndgame,
  tryPlace,
} from "@game/baduk-engine";
import type { BadukPuzzle } from "./puzzles";
import { endgameArea, PUZZLE_SIZE, puzzleState, spotsOf } from "./study";
import { endgameSpots } from "./study-explain";

type Endgame = Extract<BadukPuzzle, { kind: "endgame" }>;

/** 잡는 수를 몇 수까지 읽나(두 편 합) */
export const CUT_DEPTH = 5;
/** 돌에서 몇 칸 안의 빈 점에 두어 보나 */
export const CUT_NEAR = 3;

const name = (at: number) => pointName(at, PUZZLE_SIZE);
const side = (stone: Stone) => (stone === 1 ? "흑" : "백");
const other = (stone: Stone): Stone => (stone === 1 ? 2 : 1);

/** 무리에서 `CUT_NEAR`칸 안의 빈 점(잡는 쪽 돌은 지나가지 못한다) */
function nearEmpties(board: Board, stones: readonly number[]): number[] {
  const enemy = other(board[stones[0] as number] as Stone);
  const seen = new Set(stones);
  const out: number[] = [];
  let edge = [...stones];
  for (let d = 0; d < CUT_NEAR; d++) {
    const next: number[] = [];
    for (const p of edge)
      for (const n of neighbors(p, PUZZLE_SIZE)) {
        if (seen.has(n) || board[n] === enemy) continue;
        seen.add(n);
        if (board[n] === 0) out.push(n);
        next.push(n);
      }
    edge = next;
  }
  return out;
}

/** 상대가 먼저 두면 잡히는 무리마다, 그 돌과 잡는 첫 수 */
function killable(board: Board): { stones: number[]; by: number[] }[] {
  const out: { stones: number[]; by: number[] }[] = [];
  const seen = new Set<number>();
  for (let p = 0; p < board.length; p++) {
    const own = board[p];
    if (!own || seen.has(p)) continue;
    const { stones, liberties } = groupOf(board, p);
    for (const s of stones) seen.add(s);
    const enemy = other(own);
    const problem = { target: p, area: nearEmpties(board, stones) };
    // 잡는 쪽은 한 수에 활로를 하나만 메운다. 활로가 잡는 쪽이 둘 수보다 많으면 사는 쪽이 쉬기만 해도 못 잡으니 읽지 않는다
    for (let depth = 2 * liberties.length - 1; depth <= CUT_DEPTH; depth += 2) {
      if (!canKill(board, problem, enemy, depth)) continue;
      const by = problem.area.filter((at) => {
        const placed = tryPlace(board, at, enemy);
        return placed.ok && canKill(placed.board, problem, own, depth - 1);
      });
      out.push({ stones: [...stones], by });
      break;
    }
  }
  return out;
}

const words = (stones: readonly number[]) =>
  [...stones]
    .sort((a, b) => a - b)
    .map(name)
    .join("·");

/** 처음 판에서 이미 상대가 먼저 두면 잡히는데, 잡는 자리가 표시된 곳 밖에 있는 돌(「흑 G1 ← G2」) */
export function unmarkedWeak(puzzle: Endgame): string[] {
  const { board } = puzzleState(puzzle);
  const marked = new Set(endgameArea(puzzle));
  return killable(board)
    .filter((k) => k.by.some((at) => !marked.has(at)))
    .map(
      (k) =>
        `${side(board[k.stones[0] as number] as Stone)} ${words(k.stones)} ← ${words(k.by)}`,
    );
}

/**
 * 해설이 선수가 아니라고 하는 수인데, 두고 나서 상대가 손을 빼면 전에는 못 잡던 돌을 잡는 수(「흑 E3 → E2·E1」).
 * 거꾸로 선수라고 했는데 잡을 돌이 없는 수도 적는다(「흑 E3: 선수인데 잡을 돌이 없음」)
 */
export function hiddenSente(puzzle: Endgame): string[] {
  const { board } = puzzleState(puzzle);
  const before = new Set(killable(board).flatMap((k) => k.stones));
  const told = endgameSpots(puzzle);
  return spotsOf(puzzle).flatMap((spot, i) =>
    ([1, 2] as const).flatMap((mover) => {
      const at = solveEndgame(board, spot, mover).best.find((m) => m !== null);
      if (at === undefined || at === null) return [];
      const placed = tryPlace(board, at, mover);
      if (!placed.ok) throw new Error(`${puzzle.id}: ${name(at)}에 둘 수 없다`);
      const won = killable(placed.board).filter(
        (k) =>
          placed.board[k.stones[0] as number] !== mover &&
          !k.stones.some((s) => before.has(s)),
      );
      const sente = mover === 1 ? told[i]?.blackSente : told[i]?.whiteSente;
      const move = `${side(mover)} ${name(at)}`;
      if (sente) return won.length ? [] : [`${move}: 선수인데 잡을 돌이 없음`];
      return won.map((k) => `${move} → ${words(k.stones)}`);
    }),
  );
}
