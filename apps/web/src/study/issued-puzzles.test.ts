// @vitest-environment node
// 수 배우기 문제(오목·장기·바둑, 체스의 전술 밖 문제)의 번호가 늘 처음 내보낸 판을 가리키는지. 푼 기록은 번호로 기기에 남는다.
// 문제를 더하면 `issued-puzzles.strength.ts`를 돌려 새 줄을 더한다. 있는 줄은 고치지 않는다
import { describe, expect, it } from "vitest";

import {
  ISSUED_ROWS,
  issuedRow,
  nameOf,
  puzzlesNow,
} from "./issued-puzzles-suite";

/** 바꾸거나 뺀 문제의 「게임 번호」. 옛 기록이 새 문제에 붙지 않게 다시 쓰지 않는다 */
const RETIRED: readonly string[] = [];

describe("수 배우기 문제의 번호", () => {
  const now = puzzlesNow().map(issuedRow);

  it("지금 문제는 모두 그 번호로 처음 내보낸 판과 정답 그대로다(새 문제면 issued-puzzles.strength.ts를 돌린다)", () => {
    const issued = new Set(ISSUED_ROWS);
    expect(now.filter((row) => !issued.has(row)).map(nameOf)).toEqual([]);
  });

  it("번호 하나는 한 문제만 가리킨다", () => {
    expect(new Set(now.map(nameOf)).size).toBe(now.length);
    expect(new Set(ISSUED_ROWS.map(nameOf)).size).toBe(ISSUED_ROWS.length);
  });

  it("내보낸 번호 가운데 지금 없는 것은 다시 쓰지 않는 목록에 있다", () => {
    const used = new Set(now.map(nameOf));
    expect(ISSUED_ROWS.map(nameOf).filter((name) => !used.has(name))).toEqual(
      RETIRED,
    );
  });

  it("네 게임의 문제를 모두 읽는다", () => {
    expect(new Set(now.map((row) => row.split(" ")[0]))).toEqual(
      new Set(["omok", "janggi", "baduk", "chess"]),
    );
  });
});
