/*
 * 기물을 얻거나 지키는 문제의 틀린 수 모두에서, 화면이 고른 까닭이 두 걸음 더 읽어도 참인지 본다.
 * 수가 천 개를 넘어 단위 시험 밖에서
 * `pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/janggi/wrong-reason.strength.ts`
 * 로 돈다. 단위 시험(wrong-reason.test.ts)은 까닭마다 몇 수만 본다.
 */
import { legalMoves, pointName } from "@game/janggi-engine";
import { expect, it } from "vitest";

import { BY_SCORE } from "./material-read";
import { JANGGI_PUZZLE_SETS, type JanggiPuzzle } from "./puzzles";
import { puzzleState } from "./study";
import { lostBy, materialWrong, REGAINED } from "./wrong-reason";

const DEEPER = 5;
const KINDS = ["defend", "block", "escape"];

const PUZZLES = JANGGI_PUZZLE_SETS.flatMap(
  (s): readonly JanggiPuzzle[] => s.puzzles,
).filter((p) => KINDS.includes(p.kind));

it.each(PUZZLES.map((p) => [p.id, p] as const))(
  "%s: 기물을 잃는다고 한 수는 두 걸음 더 읽어도 잃고, 진다고 한 수는 더 읽어도 진다",
  (_, puzzle) => {
    const { board } = puzzleState(puzzle);
    const wrong = legalMoves(board, "c")
      .map((move) => ({
        move,
        name: `${pointName(move.from)}-${pointName(move.to)}`,
      }))
      .filter(({ name }) => name !== puzzle.solution);
    const untrue = wrong.filter(({ move }) => {
      const text = materialWrong(puzzle, board, move)?.wrong;
      const lost = lostBy(board, move, DEEPER);
      if (text === undefined) return lost <= 0;
      return /외통을 당해요|점수로 졌어요|점수로 이겨요/.test(text)
        ? lost < BY_SCORE / 2
        : false;
    });
    expect(untrue.map(({ name }) => name)).toEqual([]);
    // 적어 둔 되찾는 수에 낡은 것이 없다
    for (const move of REGAINED[puzzle.id] ?? []) {
      expect(lostBy(board, move)).toBeGreaterThan(0);
      expect(lostBy(board, move, DEEPER)).toBeLessThanOrEqual(0);
    }
  },
);
