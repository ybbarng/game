import {
  type Board,
  boardHash,
  type LifeProblem,
  passAliveStones,
  ReadingPath,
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
 * `before`는 읽기 전에 이미 나온 판들의 지문이다
 */
function koReader(
  problem: LifeProblem,
  freeSide: Stone,
  before: readonly string[],
) {
  const { target, area } = problem;
  type Path = ReadingPath<boolean>;
  /** `at`에 둔 판에서 `then`을 읽은 답. 둘 수 없으면 null */
  const after = (
    board: Board,
    at: number,
    stone: Stone,
    path: Path,
    then: (next: Board) => boolean,
  ): boolean | null => {
    const tried = tryPlace(board, at, stone);
    if (!tried.ok) return null;
    const key = boardHash(tried.board);
    const free = stone === freeSide;
    if (!free && path.blocks(key)) return null;
    path.add(key, tried.board, free);
    const answer = then(tried.board);
    path.delete();
    return answer;
  };

  const readLive = (
    board: Board,
    toPlay: Stone,
    depth: number,
    path: Path,
  ): boolean => {
    const owner = board[target] as Stone | 0;
    if (!owner) return false;
    if (passAliveStones(board, owner).has(target)) return true;
    if (depth <= 0) return false;
    const key = `${boardHash(board)}:${toPlay}:${depth}`;
    const known = path.recall(key);
    if (known !== undefined) return known;
    const outer = path.open();
    const lives = (at: number) =>
      after(
        board,
        at,
        toPlay,
        path,
        (next) =>
          next[target] === owner &&
          readLive(next, other(toPlay), depth - 1, path),
      );
    const result =
      toPlay === owner
        ? area.some((at) => lives(at) === true)
        : readLive(board, other(toPlay), depth - 1, path) &&
          area.every((at) => lives(at) !== false);
    return path.close(outer, key, result);
  };

  const readKill = (
    board: Board,
    toPlay: Stone,
    depth: number,
    path: Path,
  ): boolean => {
    const owner = board[target] as Stone | 0;
    if (!owner) return true;
    if (depth <= 0) return false;
    if (passAliveStones(board, owner).has(target)) return false;
    const key = `${boardHash(board)}:${toPlay}:${depth}`;
    const known = path.recall(key);
    if (known !== undefined) return known;
    const outer = path.open();
    const dies = (at: number) =>
      after(
        board,
        at,
        toPlay,
        path,
        (next) =>
          next[target] !== owner ||
          readKill(next, other(toPlay), depth - 1, path),
      );
    const passed = () => readKill(board, other(toPlay), depth - 1, path);
    const result =
      toPlay !== owner
        ? area.some((at) => dies(at) === true) || passed()
        : area.every((at) => dies(at) !== false) && passed();
    return path.close(outer, key, result);
  };

  return {
    canLive: (board: Board, toPlay: Stone, depth: number) =>
      readLive(board, toPlay, depth, new ReadingPath(before)),
    canKill: (board: Board, toPlay: Stone, depth: number) =>
      readKill(board, toPlay, depth, new ReadingPath(before)),
  };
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
): { goal: boolean; opposite: boolean } | null {
  const placed = tryPlace(board, at, 1);
  if (!placed.ok) return null;
  const after = placed.board;
  const before = [boardHash(board), boardHash(after)];
  const whiteWins = koReader(problem, 2, before);
  const blackWins = koReader(problem, 1, before);
  if (board[problem.target] === 1) {
    // 사는 문제: 백이 모든 패를 이겨도 산다 / 흑이 모든 패를 이겨도 잡힌다
    return {
      goal: whiteWins.canLive(after, 2, depth - 1),
      opposite: blackWins.canKill(after, 2, depth - 1),
    };
  }
  // 잡는 문제: 백이 모든 패를 이겨도 잡힌다 / 흑이 모든 패를 이겨도 백이 산다
  return {
    goal: whiteWins.canKill(after, 2, depth - 1),
    opposite: blackWins.canLive(after, 2, depth - 1),
  };
}
