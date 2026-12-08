/*
 * 수상전 응용: 정한 자리를 넓혀 읽어도 결과가 같은지(race-apply-widen-suite.ts). 판마다 수십 초가 걸려
 * `pnpm --filter @game/web bench`로 돈다(단위 시험 밖). 단위 시험 race-apply.test.ts는 기록(race-apply-widened.json)이
 * 지금 판 모두에 있고 모두 「같다」(problems 없음)인지만 본다.
 *
 * 기록 새로 만들기: 문제를 바꾸면 `UPDATE=1`을 주고 돌린다. 판마다 확인해 새 기록 JSON을 찍으니 그것으로 기록 파일을 바꾼다.
 * 그냥 돌리면 판마다 다시 확인해 기록과 같은지 본다.
 */
import { describe, expect, it } from "vitest";
import { BADUK_PUZZLE_SETS } from "./puzzles";
import { isRaceApply } from "./race-apply";
import { checkWidened, type WidenResult } from "./race-apply-widen-suite";
import WIDENED from "./race-apply-widened.json";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

const applies = (
  BADUK_PUZZLE_SETS.find((s) => s.id === "race-apply")?.puzzles ?? []
).filter(isRaceApply);
const UPDATE = process.env.UPDATE === "1";

describe.runIf(!UPDATE)("수상전 응용: 넓혀 읽기 확인", () => {
  it.each(applies.map((p) => [p.id, p] as const))(
    "%s: 정한 자리를 두 칸 넓혀 읽어도 이기는 수와 가르치는 수가 같고, 기록과 같다",
    (_id, p) => {
      const started = performance.now();
      const result = checkWidened(p);
      console.log(
        `${p.id}: 넓힌 자리 ${result.widened.length}곳, ${Math.round(performance.now() - started)}ms`,
      );
      expect(result.problems).toEqual([]);
      expect(WIDENED.find((r) => r.key === result.key)).toEqual(result);
    },
  );
});

describe.runIf(UPDATE)("수상전 응용: 넓혀 읽기 기록 만들기", () => {
  it("판마다 확인해 기록 JSON을 찍는다", () => {
    const records: WidenResult[] = applies.map((p) => checkWidened(p));
    console.log(JSON.stringify(records, null, 2));
    expect(records.every((r) => r.problems.length === 0)).toBe(true);
  });
});
