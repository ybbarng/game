// 시험 도우미(시험에서만 불러 쓴다): 끝내기 문제에 숨은 선수나 처음부터 잡히는 돌이 있는지 본다.
// 문제의 정답은 표시된 곳(`spots`) 안에서만 두어 읽고, 선수인지는 단수가 되는지로 본다. 그래서 단수가 아니어도
// 끊겨서 받아야 하는 수와, 표시되지 않은 자리에서 이미 잡히는 돌을 모른다. 그런 것이 있으면 정답이 틀릴 수 있다.
//
// 이 검사가 보지 못하는 것
// - `CUT_DEPTH`수보다 길게 잡는 수
// - 잡는 첫 수나 돌에서 `CUT_NEAR`칸보다 먼 자리에 두는 수, 첫 수에서 `CUT_NEAR`칸보다 먼 무리를 함께 노리는 수
// - 혼자서도 잡히는 돌(표시된 곳의 돌)과 다른 돌을 함께 노리는 수
// - 돌을 잡지 않고 상대 땅 안에서 사는 수, 잡지 않고 땅만 줄이는 수
// 이런 것까지 없다고 말하려면 판 전체를 끝까지 읽어야 한다(endgame-whole-suite.ts)
import {
  type Board,
  boardHash,
  groupOf,
  neighbors,
  passAliveStones,
  pointName,
  type Stone,
  solveEndgame,
  tryPlace,
} from "@game/baduk-engine";
import type { BadukPuzzle } from "./puzzles";
import { endgameArea, PUZZLE_SIZE, puzzleState, spotsOf } from "./study";
import { endgameSpots } from "./study-explain";

type Endgame = Extract<BadukPuzzle, { kind: "endgame" }>;

/** 잡는 수를 몇 수까지 읽나(두 편 합, 잡는 첫 수부터) */
export const CUT_DEPTH = 7;
/** 첫 수와 돌에서 몇 칸 안까지 보나 */
export const CUT_NEAR = 3;

const name = (at: number) => pointName(at, PUZZLE_SIZE);
const side = (stone: Stone) => (stone === 1 ? "흑" : "백");
const other = (stone: Stone): Stone => (stone === 1 ? 2 : 1);

/** `from`에서 `CUT_NEAR`칸 안의 자리(돌이 있는 자리도 지나간다) */
function near(from: readonly number[]): Set<number> {
  const seen = new Set(from);
  let edge = [...from];
  for (let d = 0; d < CUT_NEAR; d++) {
    const next: number[] = [];
    for (const p of edge)
      for (const n of neighbors(p, PUZZLE_SIZE))
        if (!seen.has(n)) {
          seen.add(n);
          next.push(n);
        }
    edge = next;
  }
  return seen;
}

/** 둔 뒤의 판과, 바로 되따낼 수 없는 자리(패). 둘 수 없으면 null */
function put(
  board: Board,
  at: number,
  mover: Stone,
  ko: number,
): { board: Board; ko: number; took: boolean } | null {
  if (board[at] !== 0 || at === ko) return null;
  const placed = tryPlace(board, at, mover);
  if (!placed.ok) return null;
  const mine = groupOf(placed.board, at);
  const retake =
    placed.captured.length === 1 &&
    mine.stones.length === 1 &&
    mine.liberties.length === 1;
  return {
    board: placed.board,
    ko: retake ? (placed.captured[0] as number) : -1,
    took: placed.captured.length > 0,
  };
}

/**
 * `hunter`가 `depth`수 안에 `targets`(무리마다 돌 하나) 가운데 하나라도 따내나. 막는 쪽은 `area` 안 어디든 두거나 쉰다.
 * 기억하는 판에 남은 수와 패 자리를 함께 적는다(수가 줄기만 해 되풀이되는 길이 없다)
 */
function takesAny(
  board: Board,
  targets: readonly number[],
  area: readonly number[],
  hunter: Stone,
  toPlay: Stone,
  depth: number,
  ko: number,
  memo: Map<string, boolean>,
): boolean {
  if (targets.some((t) => board[t] !== other(hunter))) return true;
  // 잡는 쪽은 한 수에 활로를 하나만 메운다. 활로가 남은 수보다 많은 무리는 막는 쪽이 쉬기만 해도 못 잡는다
  const left = Math.floor((depth + (toPlay === hunter ? 1 : 0)) / 2);
  if (targets.every((t) => groupOf(board, t).liberties.length > left))
    return false;
  const key = `${boardHash(board)}:${toPlay}:${depth}:${ko}`;
  const known = memo.get(key);
  if (known !== undefined) return known;
  const next = (b: Board, k: number) =>
    takesAny(b, targets, area, hunter, other(toPlay), depth - 1, k, memo);
  // 막는 쪽은 쉬는 것부터 본다(쉬어도 못 잡으면 더 읽지 않는다). 잡는 쪽은 쉴 까닭이 없다
  let result = toPlay !== hunter && next(board, -1);
  if (toPlay === hunter || result) {
    const after = area
      .flatMap((at) => put(board, at, toPlay, ko) ?? [])
      .sort((a, b) => Number(b.took) - Number(a.took));
    result =
      toPlay === hunter
        ? after.some((n) => next(n.board, n.ko))
        : after.every((n) => next(n.board, n.ko));
  }
  memo.set(key, result);
  return result;
}

/**
 * 상대(`hunter`)가 `at`에 두면 `CUT_DEPTH`수 안에 잡히는 무리의 돌. 없으면 빈 목록. `safe`의 돌은 보지 않는다.
 * `together`면 무리마다 따로가 아니라 근처 무리를 함께 노려 어느 하나라도 잡는지 보고, 그 무리들을 모두 적는다
 */
function huntedBy(
  board: Board,
  at: number,
  hunter: Stone,
  safe: ReadonlySet<number>,
  together: boolean,
): number[] {
  const placed = put(board, at, hunter, -1);
  if (!placed) return [];
  const prey = other(hunter);
  const gone = board.flatMap((c, p) =>
    c === prey && placed.board[p] !== prey && !safe.has(p) ? [p] : [],
  );
  if (gone.length > 0) return gone;
  const seen = new Set<number>();
  const chains: number[][] = [];
  for (const p of near([at])) {
    if (placed.board[p] !== prey || seen.has(p) || safe.has(p)) continue;
    const { stones, liberties } = groupOf(placed.board, p);
    for (const s of stones) seen.add(s);
    if (liberties.length <= (CUT_DEPTH - 1) / 2) chains.push([...stones]);
  }
  const caught = (hunted: number[][]) =>
    takesAny(
      placed.board,
      hunted.map((c) => c[0] as number),
      [...near([at, ...hunted.flat()])].sort((a, b) => a - b),
      hunter,
      prey,
      CUT_DEPTH - 1,
      placed.ko,
      new Map(),
    );
  if (!together) return chains.filter((c) => caught([c])).flat();
  return chains.length > 1 && caught(chains) ? chains.flat() : [];
}

const words = (stones: Iterable<number>) =>
  [...new Set(stones)]
    .sort((a, b) => a - b)
    .map(name)
    .join("·");

/**
 * `prey`편 돌 가운데 상대가 어디든 한 수 두면 잡히는 것: 잡는 첫 수마다 잡히는 돌. `ignore`의 돌은 세지 않는다.
 * 혼자서도 잡히는 돌을 먼저 찾고, 함께 노리는 수는 그 돌을 빼고 본다. 이미 잡히는 돌이 둘이면 상대가 아무 데나 두어도
 * 둘 가운데 하나는 잡혀, 그 수가 노린 것처럼 보이기 때문이다
 */
function weakOf(
  board: Board,
  prey: Stone,
  ignore: ReadonlySet<number> = new Set(),
): { by: number; stones: number[] }[] {
  const hunt = (safe: ReadonlySet<number>, together: boolean) =>
    board.flatMap((c, at) => {
      const stones =
        c === 0 ? huntedBy(board, at, other(prey), safe, together) : [];
      return stones.length > 0 ? [{ by: at, stones }] : [];
    });
  const safe = new Set([...passAliveStones(board, prey), ...ignore]);
  const alone = hunt(safe, false);
  const rest = new Set([...safe, ...alone.flatMap((w) => w.stones)]);
  return [...alone, ...hunt(rest, true)];
}

/** 처음 판에서 이미 상대가 먼저 두면 잡히는데, 잡는 자리가 표시된 곳 밖에 있는 돌(「흑 G1 ← G2」) */
export function unmarkedWeak(puzzle: Endgame): string[] {
  const { board } = puzzleState(puzzle);
  const marked = new Set(endgameArea(puzzle));
  return ([1, 2] as const).flatMap((prey) => {
    const weak = weakOf(board, prey).filter((w) => !marked.has(w.by));
    if (weak.length === 0) return [];
    return [
      `${side(prey)} ${words(weak.flatMap((w) => w.stones))} ← ${words(weak.map((w) => w.by))}`,
    ];
  });
}

/**
 * 해설이 선수가 아니라고 하는 수인데, 두고 나서 상대가 손을 빼면 전에는 못 잡던 돌을 잡는 수(「흑 E3 → E2·E1」).
 * 거꾸로 선수라고 했는데 잡을 돌이 없는 수도 적는다(「흑 E3: 선수인데 잡을 돌이 없음」)
 */
export function hiddenSente(puzzle: Endgame): string[] {
  const { board } = puzzleState(puzzle);
  const before = ([1, 2] as const).map(
    (prey) => new Set(weakOf(board, prey).flatMap((w) => w.stones)),
  );
  const told = endgameSpots(puzzle);
  return spotsOf(puzzle).flatMap((spot, i) =>
    ([1, 2] as const).flatMap((mover) => {
      const at = solveEndgame(board, spot, mover).best.find((m) => m !== null);
      if (at === undefined || at === null) return [];
      const placed = tryPlace(board, at, mover);
      if (!placed.ok) throw new Error(`${puzzle.id}: ${name(at)}에 둘 수 없다`);
      const prey = other(mover);
      const won = weakOf(placed.board, prey, before[prey - 1]);
      const sente = mover === 1 ? told[i]?.blackSente : told[i]?.whiteSente;
      const move = `${side(mover)} ${name(at)}`;
      if (sente) return won.length ? [] : [`${move}: 선수인데 잡을 돌이 없음`];
      return won.length
        ? [`${move} → ${words(won.flatMap((w) => w.stones))}`]
        : [];
    }),
  );
}
