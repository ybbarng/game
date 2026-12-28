/*
 * 수 배우기 문제를 더했을 때, 내보낸 번호의 고정 목록(issued-puzzles.txt)에 새 번호의 줄을 더한다:
 * `pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/study/issued-puzzles.strength.ts`
 * 이미 있는 줄은 바꾸거나 지우지 않는다. 있는 번호의 문제가 달라졌으면 더하지 않고 실패한다. 번호가 묶음 안 차례(`${i + 1}`)인
 * 묶음에서 문제를 바꾸거나 빼려면, 먼저 그 게임 자료에 문제마다 고정 번호를 두어야 한다(체스 전술의 `chess/puzzles.ts` `no`처럼). 그다음 바꾼
 * 문제에 새 번호를 주고, 옛 번호를 `RETIRED`(issued-puzzles.test.ts)에 넣은 뒤 돌린다.
 */
import { appendFileSync } from "node:fs";
import { expect, it } from "vitest";

import {
  ISSUED_ROWS,
  issuedRow,
  nameOf,
  puzzlesNow,
} from "./issued-puzzles-suite";

declare const console: { log(...args: unknown[]): void };

it("새 번호의 줄을 더한다", () => {
  const issued = new Map(ISSUED_ROWS.map((row) => [nameOf(row), row]));
  const now = puzzlesNow().map(issuedRow);
  expect(
    now.filter((row) => (issued.get(nameOf(row)) ?? row) !== row).map(nameOf),
  ).toEqual([]);
  const fresh = now.filter((row) => !issued.has(nameOf(row)));
  if (fresh.length > 0)
    appendFileSync(
      new URL("./issued-puzzles.txt", import.meta.url),
      `${fresh.join("\n")}\n`,
    );
  console.log(`더한 줄 ${fresh.length}: ${fresh.map(nameOf).join(", ")}`);
});
