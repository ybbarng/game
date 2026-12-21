import { describe, expect, it } from "vitest";

import { checkTable } from "./endgame-check";
import { place } from "./endgame-place";
import { indexOfBoard, materialKey } from "./endgame-table";

describe("장기 끝내기 승패표", () => {
  it("조합 이름은 공격 기물 차례와 상관없이 같다", () => {
    expect(materialKey({ attack: ["A", "R"], guards: 1 })).toBe("R+A/1");
    expect(materialKey({ attack: ["R", "A"], guards: 1 })).toBe("R+A/1");
  });

  it("같은 종류 둘은 어느 차례로 놓아도 같은 판 번호다", () => {
    const m = { attack: ["R", "R"] as const, guards: 2 as const };
    const a = place({
      "95": "cK",
      "25": "hK",
      "14": "hA",
      "16": "hA",
      "41": "cR",
      "59": "cR",
    });
    const b = place({
      "95": "cK",
      "25": "hK",
      "16": "hA",
      "14": "hA",
      "59": "cR",
      "41": "cR",
    });
    expect(indexOfBoard(m, a, "c")).toBe(indexOfBoard(m, b, "c"));
  });

  for (const rule of ["score", "forbidden"] as const)
    for (const m of [
      { attack: ["R"] as const, guards: 0 as const },
      { attack: ["N"] as const, guards: 1 as const },
      { attack: ["C", "A"] as const, guards: 0 as const },
      { attack: ["P", "P"] as const, guards: 0 as const },
    ])
      it(`${materialKey(m)} ${rule}: 고른 판마다 표 값이 엔진 규칙으로 다시 센 값과 같다`, () => {
        // 판 번호를 듬성듬성 골라(겹치지 않는 간격) 엔진으로 다시 센다. bench는 모든 판을 본다
        const r = checkTable(m, rule, 97, 13);
        expect(r.checked).toBeGreaterThan(50);
        expect(r.first).toBeNull();
        expect(r.mismatches).toBe(0);
      });
});
