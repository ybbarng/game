/*
 * 기물을 얻는 전술 문제 모두를 깊게 읽어(`tactic-deep-suite.ts`) 문제로 둘 수 없는 까닭이 없는지 센다. 문제 하나에 15초에서 2분이
 * 걸려(모두 1시간 반쯤) 단위 시험 밖에서
 * `pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/chess/tactics-deep.strength.ts`로 돈다.
 * 단위 시험(`tactics-deep.test.ts`)은 기록(`tactics-deep-checked.json`)이 지금 문제 판·정답의 것인지와 그 값만 본다.
 *
 * `UPDATE=1`이면 기록에 없는 문제(판이나 정답이 바뀐 문제)만 읽어 기록 파일을 고친다. 하나 읽을 때마다 적어 끊겨도 이어서 돈다.
 * `FRESH=1`을 함께 주면 처음부터 모두 읽는다. 그냥 돌리면 모두 다시 읽어 기록과 같은지 본다. `ONLY`에 문제 번호를 주면 그것만 읽는다.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { CHESS_PUZZLE_SETS } from "./puzzles";
import {
  DEEP_NODES,
  DEEP_SELECTED,
  type DeepRead,
  deepCheck,
  deepProblems,
  deepWrong,
  readAfter,
  readText,
} from "./tactic-deep-suite";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

const FILE = fileURLToPath(
  new URL("./tactics-deep-checked.json", import.meta.url),
);

export interface DeepCase extends DeepRead {
  id: string;
  fen: string;
  solution: string;
}

const only = process.env.ONLY?.split(",");
const puzzles = CHESS_PUZZLE_SETS.flatMap((s) => s.puzzles).flatMap((p) =>
  p.kind === "tactic"
    ? [{ id: p.id, fen: p.fen, solution: p.solution, line: p.line }]
    : [],
);

describe("기물을 얻는 전술 문제: 깊은 읽기", () => {
  it("문제마다 정답과 가장 좋은 다른 수를 읽는다", () => {
    const old = JSON.parse(readFileSync(FILE, "utf8")) as DeepCase[];
    const update = process.env.UPDATE === "1";
    const kept = new Map(
      (update && process.env.FRESH === "1" ? [] : old).map((c) => [
        `${c.id} ${c.fen} ${c.solution}`,
        c,
      ]),
    );
    const save = () =>
      writeFileSync(
        FILE,
        `${JSON.stringify(
          puzzles.flatMap(
            (p) => kept.get(`${p.id} ${p.fen} ${p.solution}`) ?? [],
          ),
          null,
          2,
        )}\n`,
      );
    for (const p of puzzles) {
      if (only && !only.includes(p.id)) continue;
      const key = `${p.id} ${p.fen} ${p.solution}`;
      const selected = DEEP_SELECTED.includes(p.id);
      const was = update ? kept.get(key) : undefined;
      const lineRead =
        was?.after?.line.join(" ") === `${p.line[0]} ${p.line[1]}`;
      if (was && (!selected || lineRead)) continue;
      const { line: _, ...ids } = p;
      const read: DeepCase = {
        ...(was ?? {
          ...ids,
          ...deepCheck(p, selected ? () => true : undefined),
        }),
        // 해설 수순만 바뀌었으면 첫 수는 다시 읽지 않는다
        ...(selected && { after: readAfter(p, DEEP_NODES.again) }),
      };
      console.log(
        `${p.id} ${p.solution} ${readText(read)} ${(selected ? deepProblems : deepWrong)(read).join(" | ")}`,
      );
      if (update) {
        kept.set(key, read);
        save();
      } else expect(read).toEqual(kept.get(key));
    }
    if (update) save();
  }, 14_400_000);
});
