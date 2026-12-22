// 시험 틀(시험 파일에서만 불러 쓴다): 끝내기 「남은 기물로 외통할 수 있나」 연습 판을 승패표로 확인한다.
// 시험 파일 endgame-practice-{a,a2,a3,b,c}.test.ts가 조합을 나눠 맡는다. 표는 만들지 않고 읽을 칸만 기록에서 가져온다
// (endgame-practice-tables-suite.ts. 진짜 표로 같은 시험을 돌리는 것은 bench endgame-practice.strength.ts).
import {
  endgameDistance,
  fastestMoves,
  materialKey,
  materialOf,
} from "@game/janggi-ai/endgame-table";
import {
  type JanggiState,
  legalMoves,
  positionKey,
  step,
} from "@game/janggi-engine";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  rejectUnrecordedTables,
  usePracticeTables,
} from "./endgame-practice-tables-suite";
import { JANGGI_PUZZLE_SETS, type JanggiPuzzle } from "./puzzles";
import {
  endgameBest,
  endgameDefense,
  judgeMove,
  keepsWin,
  parseMove,
  puzzleState,
} from "./study";

export type Endgame = Extract<JanggiPuzzle, { kind: "endgame" }>;

/** 묶음 `endgame`의 연습 모두 */
export const ENDGAME_PRACTICES: readonly Endgame[] = (
  JANGGI_PUZZLE_SETS.find((s) => s.id === "endgame")?.puzzles ?? []
).filter((p): p is Endgame => p.kind === "endgame");

/** 연습의 조합·규칙(「R+C/0 score」) */
export const practiceKey = (p: Endgame) => {
  const m = materialOf(puzzleState(p).board);
  return `${m ? materialKey(m) : "?"} ${p.rule}`;
};

/** 연습을 표대로 끝까지 둔다: 나는 가장 빠른 수, 한은 가장 오래 버티는 수 */
function playOut(p: Endgame): { plies: number; solved: boolean } {
  let state: JanggiState = puzzleState(p);
  for (let mine = 0; mine < 120; mine++) {
    const move = fastestMoves(state.board, p.rule)[0];
    if (!move) return { plies: state.played.length, solved: false };
    const verdict = judgeMove(p, state, move, mine);
    const done = step(state, 0, { type: "move", ...move });
    if (!done.ok || verdict === "wrong") return { plies: -1, solved: false };
    state = done.state;
    if (verdict === "solved")
      return { plies: state.played.length, solved: true };
    const reply = step(state, 1, endgameDefense(state, p.rule));
    if (!reply.ok) return { plies: -1, solved: false };
    state = reply.state;
  }
  return { plies: state.played.length, solved: false };
}

/** 이 조합들의 연습을 확인하는 시험을 둔다. 부른 파일의 모든 시험이 기록의 표를 읽는다 */
export function practiceTests(keys: readonly string[]): void {
  beforeEach(usePracticeTables);
  afterEach(rejectUnrecordedTables);
  const practices = ENDGAME_PRACTICES.filter((p) =>
    keys.includes(practiceKey(p)),
  );
  describe(`끝내기 연습 ${keys.join(", ")}`, () => {
    it("조합마다 연습이 셋이다", () => {
      expect(
        keys.map((k) => practices.filter((p) => practiceKey(p) === k).length),
      ).toEqual(keys.map(() => 3));
    });

    it.each(practices.map((p) => [p.id, p] as const))(
      "%s: 표가 외통하는 판이고, 처음 판의 수 보기(endgameBest)는 데이터의 solution이자 표의 가장 빠른 수 첫째이며, 표대로 두면 남은 수만큼 두어 외통된다(200수 안)",
      (_, p) => {
        const state = puzzleState(p);
        const plies = endgameDistance(state.board, "c", p.rule);
        expect(plies).not.toBeNull();
        // 틀린 뒤 수 보기는 처음 판의 endgameBest를 보이므로, 데이터의 solution(해설·문서가 쓰는 첫 수)과 같아야 한다
        expect(endgameBest(state, p.rule)).toEqual(parseMove(p.solution));
        expect(fastestMoves(state.board, p.rule)[0]).toEqual(
          parseMove(p.solution),
        );
        const out = playOut(p);
        expect(out).toEqual({ plies, solved: true });
        expect(out.plies).toBeLessThanOrEqual(200);
      },
    );

    it.each(practices.map((p) => [p.id, p] as const))(
      "%s: 첫 수에 외통할 길을 놓치는 수는 틀리고, 지키는 수는 가장 빠르지 않아도 맞다",
      (_, p) => {
        const state = puzzleState(p);
        const moves = legalMoves(state.board, "c", p.rule === "forbidden");
        const losing = moves.filter((m) => !keepsWin(state.board, m, p.rule));
        const keeping = moves.filter((m) => keepsWin(state.board, m, p.rule));
        expect(losing.length).toBeGreaterThan(0);
        expect(keeping.length).toBeGreaterThan(0);
        for (const m of losing) expect(judgeMove(p, state, m, 0)).toBe("wrong");
        for (const m of keeping)
          expect(["next", "solved"]).toContain(judgeMove(p, state, m, 0));
      },
    );

    it.each(practices.map((p) => [p.id, p] as const))(
      "%s: 외통하는 길을 지키는 수라도 같은 판을 세 번 만들면 틀린 수다",
      (_, p) => {
        const state = puzzleState(p);
        const move = parseMove(p.solution);
        const done = step(state, 0, { type: "move", ...move });
        if (!done.ok) throw new Error("수 보기 수를 둘 수 없다");
        // 그 수 뒤의 판이 이미 두 번 나왔던 것으로 둔다
        const key = positionKey(done.state);
        const repeated = {
          ...state,
          positions: [...state.positions, key, key],
        };
        expect(judgeMove(p, state, move, 0)).not.toBe("wrong");
        expect(judgeMove(p, repeated, move, 0)).toBe("wrong");
      },
    );
  });
}
