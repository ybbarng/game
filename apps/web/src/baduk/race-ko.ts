import {
  type Board,
  boardHash,
  type RaceProblem,
  type RaceWinner,
  ReadingPath,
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
): RaceWinner {
  const path = new ReadingPath<RaceWinner>([boardHash(board)]);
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
    const known = path.recall(key);
    if (known !== undefined) return known;
    const outer = path.open();
    const free = turn === freeSide;
    const rank = (w: RaceWinner) => (w === turn ? 2 : w === 0 ? 1 : 0);
    let best: RaceWinner = passed ? 0 : read(b, other(turn), left - 1, true);
    for (const at of problem.area) {
      if (rank(best) === 2) break;
      const tried = tryPlace(b, at, turn);
      if (!tried.ok) continue;
      const k = boardHash(tried.board);
      if (!free && path.blocks(k)) continue;
      path.add(k, tried.board, free);
      const w = read(tried.board, other(turn), left - 1, false);
      path.delete();
      if (rank(w) > rank(best)) best = w;
    }
    return path.close(outer, key, best);
  };
  return read(board, toPlay, depth, false);
}
