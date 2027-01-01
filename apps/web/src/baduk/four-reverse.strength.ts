/*
 * 「네 곳의 역끝내기」: 판마다 네 곳을 엔진으로 끝까지 읽어 첫 수마다 점수 차를 확인한다(단위 시험 밖).
 * `NODE_OPTIONS=--max-old-space-size=5500 pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false --maxWorkers=1 src/baduk/four-reverse.strength.ts`
 * 6번이 힙을 3.5GB 넘게 써서(2026-12-31에 잼) 노드 기본 한도(약 4.5GB)에 가까우니 힙을 넉넉히 준다.
 * 그냥 돌리면 다시 읽어 기록과 같은지 보고, 문제나 엔진을 바꾸면 `UPDATE=1`을 주어 기록(four-reverse-checked.json)을 새로 쓴다.
 */
import { writeFileSync } from "node:fs";
import { expect, it } from "vitest";

import { checkFourReverse, FOUR_REVERSE } from "./four-reverse-check-suite";
import CHECKED from "./four-reverse-checked.json";
import { fourReverseSourceHash } from "./four-reverse-checked-suite";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

it("판마다 끝까지 읽은 값이 기록과 같다", () => {
  const puzzles = FOUR_REVERSE.map((p) => {
    const started = performance.now();
    const check = checkFourReverse(p);
    console.log(
      `${p.id}: ${Math.round(performance.now() - started)}ms ${check.best} ${check.scores}`,
    );
    return check;
  });
  const now = { source: fourReverseSourceHash(), puzzles };
  if (process.env.UPDATE === "1")
    writeFileSync(
      new URL("./four-reverse-checked.json", import.meta.url),
      `${JSON.stringify(now, null, 2)}\n`,
    );
  else expect(CHECKED).toEqual(now);
});
