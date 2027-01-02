/*
 * 기물을 얻는 전술 문제 모두를 깊게 읽어(`tactic-deep-suite.ts`) 문제로 둘 수 없는 까닭이 없는지, 해설이 보이는 백의 수를 그대로
 * 두면 손해가 아닌지 센다. 문제 하나에 15초에서 10분이 걸려(모두 다섯 시간쯤) 단위 시험 밖에서
 * `pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/chess/tactics-deep.strength.ts`로 돈다.
 * 단위 시험(`tactics-deep.test.ts`)은 기록(`tactics-deep-checked.json`)이 지금 소스와 문제 판·정답의 것인지와 그 값만 본다.
 *
 * `UPDATE=1`이면 기록에 없는 문제(판이나 정답이 바뀐 문제)만 읽어 기록 파일을 고친다. 하나 읽을 때마다 적어 끊겨도 이어서 돈다.
 * 소스 지문이 기록과 다르면 옛 기록을 버리니, 그때는 `ONLY` 없이 모두 읽는다. 끊긴 뒤 `UPDATE=1`로 다시 돌리면 남은 문제부터 읽는다.
 * `FRESH=1`을 함께 주면 처음부터 모두 읽는다. 그냥 돌리면 모두 다시 읽어 기록과 같은지 본다. `ONLY`에 문제 번호를 주면 그것만 읽는다.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { CHESS_PUZZLE_SETS } from "./puzzles";
import {
  DEEP_SELECTED,
  type DeepRead,
  deepCheck,
  deepProblems,
  deepWrong,
  readText,
  shownCheck,
  shownMoves,
  shownProblems,
} from "./tactic-deep-suite";
import { tacticsDeepSourceHash } from "./tactics-deep-hash-suite";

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

interface DeepRecord {
  source: string;
  puzzles: DeepCase[];
}

const only = process.env.ONLY?.split(",");
const puzzles = CHESS_PUZZLE_SETS.flatMap((s) => s.puzzles).flatMap((p) =>
  p.kind === "tactic"
    ? [
        {
          id: p.id,
          fen: p.fen,
          solution: p.solution,
          line: p.line,
          more: p.more,
        },
      ]
    : [],
);

describe("기물을 얻는 전술 문제: 깊은 읽기", () => {
  it("문제마다 정답과 가장 좋은 다른 수를 읽는다", () => {
    const old = JSON.parse(readFileSync(FILE, "utf8")) as DeepRecord;
    const source = tacticsDeepSourceHash();
    const update = process.env.UPDATE === "1";
    if (!update) expect(old.source).toBe(source);
    const fresh = old.source !== source || process.env.FRESH === "1";
    const kept = new Map(
      (update && fresh ? [] : old.puzzles).map((c) => [
        `${c.id} ${c.fen} ${c.solution}`,
        c,
      ]),
    );
    const save = () => {
      const record: DeepRecord = {
        source,
        puzzles: puzzles.flatMap(
          (p) => kept.get(`${p.id} ${p.fen} ${p.solution}`) ?? [],
        ),
      };
      writeFileSync(FILE, `${JSON.stringify(record, null, 2)}\n`);
    };
    for (const p of puzzles) {
      if (only && !only.includes(p.id)) continue;
      const key = `${p.id} ${p.fen} ${p.solution}`;
      const selected = DEEP_SELECTED.includes(p.id);
      const was = update ? kept.get(key) : undefined;
      const lines = shownMoves(p);
      const wasShown = new Map(
        was?.shown?.map((s) => [s.line.join(" "), s]) ?? [],
      );
      if (
        was?.shown?.length === lines.length &&
        lines.every((l, i) => was.shown?.[i]?.line.join(" ") === l.join(" "))
      )
        continue;
      const { line: _, more: __, ...ids } = p;
      const read: DeepCase = {
        ...(was ?? {
          ...ids,
          ...deepCheck(p, selected ? () => true : undefined),
        }),
        // 해설 수순만 바뀌었으면 첫 수와 그대로인 수순은 다시 읽지 않는다
        shown: lines.map(
          (l) => wasShown.get(l.join(" ")) ?? shownCheck(p, l, selected),
        ),
      };
      const why = selected
        ? deepProblems(read)
        : [...deepWrong(read), ...(read.shown ?? []).flatMap(shownProblems)];
      console.log(`${p.id} ${p.solution} ${readText(read)} ${why.join(" | ")}`);
      if (update) {
        kept.set(key, read);
        save();
      } else expect(read).toEqual(kept.get(key));
    }
    if (update) save();
  }, 14_400_000);
});
