/*
 * 전술 더하기 둘째 묶음(갇힌 기물·길 비우기) 문제가 지금 고르기 도구(`tactics-select-suite.ts` `candidateOf`, 깔끔한 판 기준은 끈
 * 채로)에서도 같은 정답·주된 수순의 후보가 되는지 본다. 이 PR이 고르기 도구에 넓힌 기준·승급 길 거름을 더해, 둘째 묶음을 처음 고른
 * 결과(문제 자료)와 지금 도구가 어긋나는지 확인하려는 것이다. 처음 고른 bench(`tactics-select.strength.ts`)를 그대로 다시 돌리는 것은
 * 길 비우기만 55분쯤 걸려 이 확인으로 대신한다. 단위 시험 밖에서
 * `pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/chess/tactics-select-check.strength.ts`로 돈다.
 */
import { describe, expect, it } from "vitest";

import { CHESS_PUZZLE_SETS } from "./puzzles";
import { puzzleState } from "./study";
import { STATIC_TACTIC_SET_IDS } from "./study-order";
import { candidateOf } from "./tactics-select-suite";

declare const console: { log(...args: unknown[]): void };

describe("전술 더하기 둘째 묶음: 지금 고르기 도구와 문제 자료", () => {
  it("문제 판마다 같은 정답·주된 수순의 후보가 된다", () => {
    const rows = CHESS_PUZZLE_SETS.filter((s) =>
      STATIC_TACTIC_SET_IDS.includes(s.id),
    ).flatMap((s) =>
      s.puzzles.flatMap((p) => {
        if (p.kind !== "tactic") return [];
        const stats: Record<string, number> = {};
        const c = candidateOf(p.tactic, puzzleState(p).position, stats);
        const got = c ? `${c.solution} ${c.line.join(" ")}` : "후보 아님";
        const want = `${p.solution} ${p.line.join(" ")}`;
        if (got !== want)
          console.log(
            `${p.id}: 자료 ${want} · 도구 ${got} · 지난 단계 ${Object.keys(stats).sort().at(-1) ?? "없음"}`,
          );
        return [[p.id, got] as const];
      }),
    );
    const want = CHESS_PUZZLE_SETS.filter((s) =>
      STATIC_TACTIC_SET_IDS.includes(s.id),
    ).flatMap((s) =>
      s.puzzles.flatMap((p) =>
        p.kind === "tactic"
          ? [[p.id, `${p.solution} ${p.line.join(" ")}`] as const]
          : [],
      ),
    );
    expect(rows).toEqual(want);
  });
});
