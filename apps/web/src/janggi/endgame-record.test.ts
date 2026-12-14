import { describe, expect, it } from "vitest";

import { ENDGAME_GROUPS } from "./endgame-groups";
import { endgameSourceCount, endgameSourceHash } from "./endgame-hash-suite";
import CHECKED from "./endgame-table-checked.json";

/*
 * 장기 끝내기 승패표 기록(bench endgame-table.strength.ts가 만듦)이 지금 소스로 만든 것인지 본다.
 * 표·확인 도구·묶음을 바꾸면 이 시험이 실패하니 bench를 `UPDATE=1`로 묶음마다 다시 돌려 기록을 바꾼다.
 */
describe("장기 끝내기 승패표 기록", () => {
  it("지문이 소스 다섯 파일을 모두 읽는다", () => {
    expect(endgameSourceCount()).toBe(5);
  });

  it("기록은 지금 소스 지문으로 만든 것이다", () => {
    expect(CHECKED.source).toBe(endgameSourceHash());
  });

  it("모든 묶음의 모든 표가 기록에 있고, 엔진으로 다시 센 판과 어긋난 판이 없다", () => {
    const groups = CHECKED.groups as Record<
      string,
      { key: string; rule: string; mismatches: number; checked: number }[]
    >;
    expect(Object.keys(groups).sort()).toEqual(
      Object.keys(ENDGAME_GROUPS).sort(),
    );
    for (const [name, entries] of Object.entries(ENDGAME_GROUPS)) {
      expect(groups[name]?.length, name).toBe(entries.length);
      for (const e of groups[name] ?? []) {
        expect(e.mismatches, `${e.key} ${e.rule}`).toBe(0);
        expect(e.checked, `${e.key} ${e.rule}`).toBeGreaterThan(0);
      }
    }
  });
});
