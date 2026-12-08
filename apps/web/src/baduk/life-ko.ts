import {
  type Board,
  boardHash,
  type LifeProblem,
  passAliveStones,
  type Stone,
  tryPlace,
} from "@game/baduk-engine";

/*
 * 패가 낀 사활 문제의 판정을 패와 상관없이 다시 읽는다(docs/25 7절 「패가 끼는 사활 문제」).
 * 엔진 읽기(puzzle.ts `canLive`·`canKill`)는 정한 자리 안의 수와 쉬기만 두어 팻감(바깥 수)이 없다. 그래서 같은 판 모양 금지
 * (이 바둑의 실제 규칙)로 되따내기가 막히면 패를 먼저 따낸 쪽이 이기는 것으로 읽는다. 엔진의 이 막음은 고치지 않는다.
 * 여기서는 한 편이 모든 패를 이긴다고 보고 읽는다: 그 편에게는 같은 판 모양 금지를 걸지 않는다(팻감이 끝없이 있는 셈).
 * 상대가 모든 패를 이겨도 정답으로 목표를 이루고, 내가 모든 패를 이겨도 오답이면 반대 결과면 판정이 패에 기대지 않는다.
 * 같은 판 되풀이는 깊이로 끊긴다. 엔진 읽기와 같은 차례·같은 깊이로 읽는다
 */

const other = (s: Stone): Stone => (s === 1 ? 2 : 1);

/**
 * `freeSide`가 모든 패를 이긴다고 보는 사활 읽기(그 편 수에는 같은 판 모양 금지를 걸지 않는다).
 * `pathInMemo`면 기억 열쇠에 읽는 길(지나온 판 모양들)을 넣는다. 엔진처럼 길을 빼면 길마다 막히는 수가 다른 판의 결과가
 * 기억에서 섞일 수 있어, 그 영향이 없는지 견줄 때 쓴다(느리다)
 */
export function koReader(freeSide: Stone, pathInMemo = false) {
  const memoKey = (
    board: Board,
    toPlay: Stone,
    depth: number,
    path: Set<string>,
  ) =>
    pathInMemo
      ? `${boardHash(board)}:${toPlay}:${depth}:${[...path].sort().join(",")}`
      : `${boardHash(board)}:${toPlay}:${depth}`;
  const place = (board: Board, at: number, stone: Stone, path: Set<string>) => {
    const tried = tryPlace(board, at, stone);
    if (!tried.ok) return null;
    const key = boardHash(tried.board);
    if (stone !== freeSide && path.has(key)) return null;
    return { board: tried.board, key };
  };

  const canLive = (
    board: Board,
    problem: LifeProblem,
    toPlay: Stone,
    depth: number,
    path: Set<string>,
    memo: Map<string, boolean>,
  ): boolean => {
    const owner = board[problem.target] as Stone | 0;
    if (!owner) return false;
    if (passAliveStones(board, owner).has(problem.target)) return true;
    if (depth <= 0) return false;
    const key = memoKey(board, toPlay, depth, path);
    const known = memo.get(key);
    if (known !== undefined) return known;
    let result: boolean;
    if (toPlay === owner) {
      result = false;
      for (const at of problem.area) {
        const next = place(board, at, toPlay, path);
        if (!next) continue;
        path.add(next.key);
        const ok = canLive(
          next.board,
          problem,
          other(toPlay),
          depth - 1,
          path,
          memo,
        );
        path.delete(next.key);
        if (ok) {
          result = true;
          break;
        }
      }
    } else {
      result = canLive(board, problem, other(toPlay), depth - 1, path, memo);
      if (result)
        for (const at of problem.area) {
          const next = place(board, at, toPlay, path);
          if (!next) continue;
          path.add(next.key);
          const ok =
            next.board[problem.target] === owner &&
            canLive(next.board, problem, other(toPlay), depth - 1, path, memo);
          path.delete(next.key);
          if (!ok) {
            result = false;
            break;
          }
        }
    }
    memo.set(key, result);
    return result;
  };

  const canKill = (
    board: Board,
    problem: LifeProblem,
    toPlay: Stone,
    depth: number,
    path: Set<string>,
    memo: Map<string, boolean>,
  ): boolean => {
    const owner = board[problem.target] as Stone | 0;
    if (!owner) return true;
    if (depth <= 0) return false;
    if (passAliveStones(board, owner).has(problem.target)) return false;
    const key = memoKey(board, toPlay, depth, path);
    const known = memo.get(key);
    if (known !== undefined) return known;
    const killer = other(owner);
    const after = (at: number | null): boolean | null => {
      if (at === null)
        return canKill(board, problem, other(toPlay), depth - 1, path, memo);
      const next = place(board, at, toPlay, path);
      if (!next) return null;
      if (next.board[problem.target] !== owner) return true;
      path.add(next.key);
      const ok = canKill(
        next.board,
        problem,
        other(toPlay),
        depth - 1,
        path,
        memo,
      );
      path.delete(next.key);
      return ok;
    };
    const moves: (number | null)[] = [...problem.area, null];
    let result: boolean;
    if (toPlay === killer) {
      result = false;
      for (const at of moves)
        if (after(at) === true) {
          result = true;
          break;
        }
    } else {
      result = true;
      for (const at of moves)
        if (after(at) === false) {
          result = false;
          break;
        }
    }
    memo.set(key, result);
    return result;
  };

  return { canLive, canKill };
}

/**
 * 흑이 첫 수 `at`을 둔 뒤, 패와 상관없는 결과.
 * `goal`: 목표(사는 문제면 흑 무리가 산다, 잡는 문제면 백 무리를 잡는다)를 상대가 모든 패를 이겨도 이루나.
 * `opposite`: 반대 결과(사는 문제면 흑 무리가 잡힌다, 잡는 문제면 백 무리가 산다)가 흑이 모든 패를 이겨도 나오나
 */
export function koSureAfter(
  board: Board,
  problem: LifeProblem,
  at: number,
  depth: number,
  pathInMemo = false,
): { goal: boolean; opposite: boolean } | null {
  const placed = tryPlace(board, at, 1);
  if (!placed.ok) return null;
  const after = placed.board;
  const path = () => new Set([boardHash(board), boardHash(after)]);
  const owner = board[problem.target];
  const whiteWins = koReader(2, pathInMemo);
  const blackWins = koReader(1, pathInMemo);
  if (owner === 1) {
    // 사는 문제: 백이 모든 패를 이겨도 산다 / 흑이 모든 패를 이겨도 잡힌다
    return {
      goal: whiteWins.canLive(after, problem, 2, depth - 1, path(), new Map()),
      opposite:
        after[problem.target] !== 1 ||
        blackWins.canKill(after, problem, 2, depth - 1, path(), new Map()),
    };
  }
  // 잡는 문제: 백이 모든 패를 이겨도 잡힌다 / 흑이 모든 패를 이겨도 백이 산다
  return {
    goal:
      after[problem.target] !== 2 ||
      whiteWins.canKill(after, problem, 2, depth - 1, path(), new Map()),
    opposite: blackWins.canLive(
      after,
      problem,
      2,
      depth - 1,
      path(),
      new Map(),
    ),
  };
}
