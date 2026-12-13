/*
 * 전술 더하기 둘째 묶음(갇힌 기물·길 비우기): 문제마다 기물 값만 센 탐색(material-line.ts)으로 정답의 기물 이득과 주된 수순을 세고,
 * 그 수순에서 전술이 말하는 이득이 일어나는지 본다(tactic-gain.ts `lineProblems`). 문제 하나에 몇 초 걸려 단위 시험 밖에서
 * `pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/chess/tactics-material.strength.ts`로
 * 돈다. 단위 시험(tactics-suite.ts `material`)은 기록(tactics-material-checked.json)이 지금 소스 지문·문제 판에 맞는지와 그 값을 본다.
 *
 * 기록 새로 만들기: 탐색·판정·문제 판을 바꾸면 `UPDATE=1`을 주고 돌린다. 찍힌 「CHECKED」 JSON으로 기록 파일을 바꾼다.
 * 그냥 돌리면 다시 세어 기록과 같은지 본다.
 */
import { moveToSan } from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import { materialGain } from "./material-line";
import { CHESS_PUZZLE_SETS } from "./puzzles";
import { puzzleState, solutionMove } from "./study";
import { STATIC_TACTIC_SET_IDS } from "./study-order";
import { lineProblems } from "./tactic-gain";
import CHECKED from "./tactics-material-checked.json";
import { tacticsMaterialSourceHash } from "./tactics-material-hash-suite";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

const UPDATE = process.env.UPDATE === "1";

/** 기록 한 벌(지문, 문제마다 판·정답·기물 이득·자료 수순·주된 수순 문제) */
function record() {
  const cases = CHESS_PUZZLE_SETS.filter((s) =>
    STATIC_TACTIC_SET_IDS.includes(s.id),
  ).flatMap((s) =>
    s.puzzles.flatMap((p) => {
      if (p.kind !== "tactic") return [];
      const t = performance.now();
      const { position } = puzzleState(p);
      const move = solutionMove(p);
      const gain = materialGain(position, move);
      const problems = lineProblems(position, move, p.tactic, p.line);
      console.log(
        `${p.id} ${moveToSan(position, move)}: ${((performance.now() - t) / 1000).toFixed(1)}초 기물 ${gain} ${problems.join(" | ") || "주된 수순 맞음"}`,
      );
      return [
        {
          id: p.id,
          fen: p.fen,
          solution: p.solution,
          line: p.line ?? null,
          gain,
          problems,
        },
      ];
    }),
  );
  return { source: tacticsMaterialSourceHash(), cases };
}

describe("전술 더하기 둘째 묶음: 기물 셈과 주된 수순", () => {
  it(UPDATE ? "기록을 새로 만든다" : "다시 세면 기록과 같다", () => {
    const now = record();
    if (UPDATE) console.log(`CHECKED ${JSON.stringify(now)}`);
    else expect(now).toEqual(CHECKED);
  });
});
