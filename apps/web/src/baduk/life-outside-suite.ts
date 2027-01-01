// 시험 도우미(시험에서만 불러 쓴다): 사활 문제를 정한 자리(`area`) 밖까지 넣어 본다.
// 판정은 정한 자리 안의 수만 읽는다. 둘러싼 벽이 끊겨 활로가 적으면, 밖에서 벽을 단수로 몰아 한 수를 벌거나
// 벽을 따내고 벗어나는 수가 있어 안쪽만 읽은 답이 틀린다(docs/25 7절 「정한 자리 밖의 단수」).
import {
  type Board,
  boardHash,
  canKill,
  groupOf,
  type LifeProblem,
  neighbors,
  passAliveStones,
  type Stone,
  tryPlace,
} from "@game/baduk-engine";

import type { BadukPuzzle } from "./puzzles";
import {
  lifeDepth,
  lifeProblem,
  PUZZLE_SIZE,
  puzzleState,
  solutionOf,
} from "./study";

export type Life = Extract<BadukPuzzle, { kind: "life" }>;

const place = (board: Board, at: number, stone: Stone): Board | null => {
  const r = tryPlace(board, at, stone);
  return r.ok ? r.board : null;
};

/** 정한 자리 안에서 `toPlay`부터 두어 무리를 따내는 데 걸리는 수(두 편 합). 못 따내면 Infinity */
function pliesToKill(
  board: Board,
  problem: LifeProblem,
  toPlay: Stone,
  max: number,
): number {
  for (let depth = 0; depth <= max; depth++)
    if (canKill(board, problem, toPlay, depth)) return depth;
  return Number.POSITIVE_INFINITY;
}

/** 잡히는 쪽이 잡히기 전까지 정한 자리 밖에 둘 수 있는 수의 상한 */
function outsideMoves(p: Life, board: Board, problem: LifeProblem): number {
  const max = lifeDepth(p) + 2;
  if (p.goal === "kill") {
    const next = place(board, solutionOf(p), 1);
    if (!next) throw new Error(`${p.id}: 정답을 둘 수 없다`);
    return Math.floor(pliesToKill(next, problem, 2, max) / 2);
  }
  // 흑이 첫 수를 밖에 둔 것은 정한 자리 안에서 쉰 것과 같다
  const firsts = problem.area
    .filter((at) => at !== solutionOf(p))
    .map((at) => place(board, at, 1))
    .filter((next) => next !== null);
  const plies = [board, ...firsts].map((b) => pliesToKill(b, problem, 2, max));
  return Math.floor(Math.max(...plies) / 2) + 1;
}

/**
 * 둘러싼 벽이 든든한가. 벽 무리마다 산 돌이거나, 정한 자리 밖의 활로가 그사이 상대가 밖에 둘 수 있는 수보다 많다.
 * 까닭: 상대가 밖에만 두어도 벽을 따내기 전에 잡혀, 벽을 지키느라 안쪽 수를 미룰 일이 없다. 그래서 안쪽만 읽은 결과가 판 전체에서도 맞다.
 * 노리는 무리와 떨어진 같은 편 돌이 정한 자리 밖에 있으면 거짓이다. 그 돌을 따내도 빈자리에 되두어 안쪽 돌을 되따낼 수 있는데,
 * 안쪽만 읽으면 그 자리를 보지 않는다(옥집 문제)
 */
export function firmWalls(p: Life): boolean {
  const { board } = puzzleState(p);
  const problem = lifeProblem(p);
  const owner = board[problem.target] as Stone;
  const killer = (3 - owner) as Stone;
  const inside = new Set(problem.area);
  const group = groupOf(board, problem.target);
  if (group.liberties.some((l) => !inside.has(l))) return false;
  const apart = (at: number) => !inside.has(at) && !group.stones.includes(at);
  if (board.some((cell, at) => cell === owner && apart(at))) return false;
  const alive = passAliveStones(board, killer);
  const walls = board.flatMap((cell, at) =>
    cell === killer && !inside.has(at) && !alive.has(at) ? [at] : [],
  );
  if (walls.length === 0) return true;
  const moves = outsideMoves(p, board, problem);
  return walls.every(
    (at) =>
      groupOf(board, at).liberties.filter((l) => !inside.has(l)).length > moves,
  );
}

/** 노리는 무리의 운명: 따인다, 두 눈을 내고 산다 */
export type Fate = "dies" | "lives";

/**
 * 흑이 `first`에 둔 뒤 백부터 `depth`수(두 편 합) 안에, 상대가 무엇을 두어도 노리는 무리가 `fate`가 되나.
 * 두 편 모두 정한 자리와, 그때그때 그 둘레 무리의 활로에 둔다. 바로 되따내는 패는 두 편 모두 막는다.
 * 거짓이면 반대 운명이라는 뜻이 아니라, 그 깊이까지 보이지 못했다는 뜻이다
 */
export function surely(
  p: Life,
  first: number,
  fate: Fate,
  depth: number,
): boolean {
  const { board } = puzzleState(p);
  const { target, area } = lifeProblem(p);
  const owner = board[target] as Stone;
  const killer = (3 - owner) as Stone;
  const zone = [
    ...area,
    ...board.flatMap((c, at) => (c === owner ? [at] : [])),
  ];

  /** 둘 만한 자리: 무리 안팎의 빈 자리, 닿은 벽의 활로, 활로가 적은 벽을 에운 돌의 활로 */
  const spots = (b: Board): number[] => {
    const out = new Set(zone.filter((at) => b[at] === 0));
    for (const l of groupOf(b, target).liberties) out.add(l);
    const seen = new Set<number>();
    for (const at of [...groupOf(b, target).stones, ...area].flatMap((s) =>
      neighbors(s, PUZZLE_SIZE),
    )) {
      if (b[at] !== killer || seen.has(at)) continue;
      const wall = groupOf(b, at);
      for (const s of wall.stones) seen.add(s);
      for (const l of wall.liberties) out.add(l);
      if (wall.liberties.length > 3) continue;
      for (const n of wall.stones.flatMap((s) => neighbors(s, PUZZLE_SIZE)))
        if (b[n] === owner) for (const l of groupOf(b, n).liberties) out.add(l);
    }
    return [...out];
  };

  /** 이 수 안에 이룸을 보인 가장 작은 깊이와, 못 이룬 가장 큰 깊이 */
  const memo = new Map<string, { won: number; lost: number }>();
  const alive = new Map<string, boolean>();
  const isAlive = (b: Board, hash: string) => {
    const known = alive.get(hash);
    if (known !== undefined) return known;
    const found = passAliveStones(b, owner).has(target);
    alive.set(hash, found);
    return found;
  };
  const side = fate === "dies" ? killer : owner;
  /** `side`가 뜻을 이루나: 잡는 편은 따내면, 사는 편은 산 모양이 되면 이룬다. `ko`는 되돌아가면 안 되는 판 */
  const wins = (b: Board, toPlay: Stone, left: number, ko: string): boolean => {
    if (b[target] !== owner) return side === killer;
    const hash = boardHash(b);
    if (isAlive(b, hash)) return side === owner;
    if (left <= 0) return false;
    const key = `${hash}:${toPlay}:${ko}`;
    const known = memo.get(key) ?? { won: Number.POSITIVE_INFINITY, lost: 0 };
    if (left >= known.won) return true;
    if (left <= known.lost) return false;
    const other = (3 - toPlay) as Stone;
    const after = (at: number): boolean | null => {
      const next = place(b, at, toPlay);
      if (!next || boardHash(next) === ko) return null;
      return wins(next, other, left - 1, hash);
    };
    const pass = () => wins(b, other, left - 1, "");
    const result =
      toPlay === side
        ? spots(b).some((at) => after(at) === true) || (ko !== "" && pass())
        : pass() && spots(b).every((at) => after(at) !== false);
    if (result) known.won = left;
    else known.lost = left;
    memo.set(key, known);
    return result;
  };

  const start = place(board, first, 1);
  if (!start) throw new Error(`${p.id}: 둘 수 없는 첫 수 ${first}`);
  const ko = boardHash(board);
  for (let d = 0; d <= depth; d++) if (wins(start, 2, d, ko)) return true;
  return false;
}
