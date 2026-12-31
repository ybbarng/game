/*
 * 끝내기 문제 모두: 숨은 선수·처음부터 잡히는 돌을 찾고, 판 전체를 읽을 수 있는 문제는 끝까지 읽는다(단위 시험 밖).
 * `pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/baduk/endgame-checked.strength.ts`
 * 그냥 돌리면 다시 읽어 기록과 같은지 보고, 문제나 엔진을 바꾸면 `UPDATE=1`을 주어 기록(endgame-checked.json)을 새로 쓴다.
 */
import { writeFileSync } from "node:fs";
import { expect, it } from "vitest";

import CHECKED from "./endgame-checked.json";
import { ENDGAMES, endgameSourceHash, RETIRED } from "./endgame-checked-suite";
import { checkEndgame } from "./endgame-settle-suite";

declare const process: { env: Record<string, string | undefined> };

it("문제마다 다시 읽은 결과가 기록과 같다", () => {
  const now = {
    source: endgameSourceHash(),
    puzzles: ENDGAMES.map(checkEndgame),
    retired: RETIRED.map(checkEndgame),
  };
  if (process.env.UPDATE === "1")
    writeFileSync(
      new URL("./endgame-checked.json", import.meta.url),
      `${JSON.stringify(now, null, 2)}\n`,
    );
  else expect(CHECKED).toEqual(now);
});
