import {
  type Board,
  boardHash,
  type RaceProblem,
  type RaceWinner,
  type Stone,
  tryPlace,
} from "@game/baduk-engine";

/*
 * 패가 낀 수상전의 판정을 패와 상관없이 다시 읽는다(사활 문제의 life-ko.ts와 같은 생각, docs/25 7-1 「유가무가·큰 눈」).
 * 엔진 수상전 읽기(puzzle.ts `raceWinner`)는 정한 자리 안의 수와 쉬기만 두어 팻감이 없다. 그래서 같은 판 모양 금지로
 * 되따내기가 막히면 패를 먼저 따낸 쪽이 이기는 것으로 읽는다(큰 눈 안을 메우고 따내는 수순에서 생길 수 있다).
 * 여기서는 한 편(`freeSide`)이 모든 패를 이긴다고 보고, 그 편의 수에는 같은 판 모양 금지를 걸지 않는다(팻감이 끝없이 있는 셈).
 * 같은 판 되풀이는 깊이로 끊긴다. 엔진 읽기와 같은 차례·같은 깊이·같은 쉬기 규칙(두 편이 잇달아 쉬면 0)으로 읽는다
 */

const other = (s: Stone): Stone => (s === 1 ? 2 : 1);

/** `freeSide`가 모든 패를 이긴다고 보는 수상전 읽기. 값은 엔진 `raceWinner`와 같은 뜻이다 */
export function raceKoWinner(
  board: Board,
  problem: RaceProblem,
  toPlay: Stone,
  depth: number,
  freeSide: Stone,
  path: Set<string> = new Set([boardHash(board)]),
): RaceWinner {
  const memo = new Map<string, RaceWinner>();
  const read = (
    b: Board,
    turn: Stone,
    left: number,
    passed: boolean,
  ): RaceWinner => {
    if (b[problem.white] !== 2) return 1;
    if (b[problem.black] !== 1) return 2;
    if (left <= 0) return 0;
    const key = `${boardHash(b)}:${turn}:${left}:${passed}`;
    const known = memo.get(key);
    if (known !== undefined) return known;
    const rank = (w: RaceWinner) => (w === turn ? 2 : w === 0 ? 1 : 0);
    let best: RaceWinner = passed ? 0 : read(b, other(turn), left - 1, true);
    for (const at of problem.area) {
      if (rank(best) === 2) break;
      const tried = tryPlace(b, at, turn);
      if (!tried.ok) continue;
      const k = boardHash(tried.board);
      if (turn !== freeSide && path.has(k)) continue;
      path.add(k);
      const w = read(tried.board, other(turn), left - 1, false);
      path.delete(k);
      if (rank(w) > rank(best)) best = w;
    }
    memo.set(key, best);
    return best;
  };
  return read(board, toPlay, depth, false);
}

/**
 * 흑이 첫 수 `at`을 둔 뒤, 패와 상관없는 결과.
 * `win`: 백이 모든 패를 이겨도 흑이 먼저 백 무리를 따낸다. `lose`: 흑이 모든 패를 이겨도 백이 먼저 흑 무리를 따낸다
 */
export function raceKoSureAfter(
  board: Board,
  problem: RaceProblem,
  at: number,
  depth: number,
): { win: boolean; lose: boolean } | null {
  const placed = tryPlace(board, at, 1);
  if (!placed.ok) return null;
  const after = placed.board;
  const path = () => new Set([boardHash(board), boardHash(after)]);
  return {
    win: raceKoWinner(after, problem, 2, depth - 1, 2, path()) === 1,
    lose: raceKoWinner(after, problem, 2, depth - 1, 1, path()) === 2,
  };
}
