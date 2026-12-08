import {
  type Board,
  boardHash,
  groupOf,
  neighbors,
  type Stone,
  tryPlace,
} from "@game/baduk-engine";

/*
 * 잡기 읽기(engine puzzle.ts `captureMoves`·`canCapture`)가 훑는 수순 나무에서, 읽는 길에 이미 나온 판이 다시 나오는 수
 * (그래서 읽기가 둘 수 없는 수로 막는 수)가 몇 번 나오는지 센다. 0이면 그 문제의 읽기 결과에 패·되풀이가 끼지 않는다.
 * 후보는 엔진과 같다: 공격하는 쪽 첫 수는 판 전체, 그다음은 노리는 무리의 활로와(활로가 둘 이상이면) 활로 둘레 빈 자리,
 * 받는 쪽은 활로로 뻗기와 노리는 무리에 붙은 활로 둘 이하 상대 무리의 활로, 그리고 쉬기.
 * 엔진 후보 규칙이 바뀌면 여기도 함께 고친다(widen-race.test.ts가 이 함수로 먹여치기 문제를 본다)
 */

const other = (s: Stone): Stone => (s === 1 ? 2 : 1);

function attackCandidates(board: Board, target: number): number[] {
  const size = Math.round(Math.sqrt(board.length));
  const libs = groupOf(board, target).liberties;
  const set = new Set(libs);
  if (libs.length >= 2)
    for (const l of libs)
      for (const n of neighbors(l, size)) if (board[n] === 0) set.add(n);
  return [...set];
}

function defenseCandidates(board: Board, target: number): number[] {
  const size = Math.round(Math.sqrt(board.length));
  const g = groupOf(board, target);
  const color = board[target] as Stone;
  const set = new Set(g.liberties);
  const seen = new Set<number>();
  for (const s of g.stones)
    for (const n of neighbors(s, size)) {
      if (board[n] !== other(color) || seen.has(n)) continue;
      const e = groupOf(board, n);
      for (const x of e.stones) seen.add(x);
      if (e.liberties.length <= 2) for (const l of e.liberties) set.add(l);
    }
  return [...set];
}

/**
 * `attacker`가 `n`수 안에 노리는 무리를 따내려 할 때 훑는 수순 나무에서, 길에 나온 판이 다시 나오는 수의 개수.
 * `first`를 주면 첫 수를 그 자리로 정한다(정답 수순을 읽는 나무). 엔진처럼 노리는 무리의 활로가 남은 수보다 많은 판은 더 읽지 않는다
 */
export function captureRepeats(
  start: Board,
  attacker: Stone,
  target: number,
  n: number,
  first?: number,
): number {
  let repeats = 0;
  const path = new Set([boardHash(start)]);
  const step = (board: Board, mover: Stone, at: number): Board | null => {
    const placed = tryPlace(board, at, mover);
    if (!placed.ok) return null;
    const key = boardHash(placed.board);
    if (path.has(key)) {
      repeats++;
      return null;
    }
    return placed.board;
  };
  const attack = (board: Board, left: number, opening: boolean) => {
    if (board[target] !== other(attacker) || left <= 0) return;
    if (groupOf(board, target).liberties.length > left) return;
    const moves = opening
      ? first !== undefined
        ? [first]
        : board.flatMap((c, i) => (c === 0 ? [i] : []))
      : attackCandidates(board, target);
    for (const at of moves) {
      const next = step(board, attacker, at);
      if (!next) continue;
      const key = boardHash(next);
      path.add(key);
      defend(next, left - 1);
      path.delete(key);
    }
  };
  const defend = (board: Board, left: number) => {
    if (board[target] !== other(attacker) || left <= 0) return;
    attack(board, left, false); // 쉬기
    for (const at of defenseCandidates(board, target)) {
      const next = step(board, other(attacker), at);
      if (!next) continue;
      const key = boardHash(next);
      path.add(key);
      attack(next, left, false);
      path.delete(key);
    }
  };
  attack(start, n, true);
  return repeats;
}
