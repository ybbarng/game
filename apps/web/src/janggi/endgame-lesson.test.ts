import { describe, expect, it } from "vitest";

import { ENDGAME_CLAIMS, verdictOf } from "./endgame-claims";
import { ENDGAME_PRACTICES, practiceKey } from "./endgame-practice-suite";
import CHECKED from "./endgame-table-checked.json";
import { JANGGI_PUZZLE_SETS } from "./puzzles";

/*
 * 끝내기 「남은 기물로 외통할 수 있나」(docs/60 2-4절). 소개 글이 말하는 승패를 승패표 기록과 견준다.
 * 표 값 자체가 맞는지는 bench(endgame-table.strength.ts)가 엔진 규칙으로 다시 세어 보고 기록에 남겼다.
 * 연습 판은 endgame-practice-{a,a2,a3,b,c}.test.ts가 본다.
 */

const set = JANGGI_PUZZLE_SETS.find((s) => s.id === "endgame");

/** 기록에서 조합·규칙의 요약 */
const recorded = (key: string, rule: string) =>
  Object.values(
    CHECKED.groups as Record<
      string,
      {
        key: string;
        rule: string;
        positions: number;
        wins: number;
        longest: number;
      }[]
    >,
  )
    .flat()
    .find((e) => e.key === key && e.rule === rule);

describe("끝내기 「남은 기물로 외통할 수 있나」 소개 글", () => {
  it.each(ENDGAME_CLAIMS.map((c) => [`${c.key} ${c.rule}`, c] as const))(
    "%s: 글이 말하는 승패가 승패표 기록과 같다",
    (_, claim) => {
      const r = recorded(claim.key, claim.rule);
      expect(r, "기록에 없는 조합").toBeDefined();
      if (!r) return;
      expect(
        verdictOf(r)(claim.verdict),
        `이김 ${r.wins}/${r.positions}, 가장 긴 ${r.longest}수`,
      ).toBe(true);
    },
  );

  it("소개 글에 근거 줄(ENDGAME_CLAIMS)마다 그 말이 있다", () => {
    for (const c of ENDGAME_CLAIMS)
      expect(set?.summary, c.phrase).toContain(c.phrase);
  });

  it("연습은 근거 줄이 연습을 둔다고 한 조합에만, 그 조합마다 있다", () => {
    const practiced = [
      ...new Set(
        ENDGAME_CLAIMS.filter((c) => c.practice).map(
          (c) => `${c.key} ${c.rule}`,
        ),
      ),
    ].sort();
    expect([...new Set(ENDGAME_PRACTICES.map(practiceKey))].sort()).toEqual(
      practiced,
    );
  });
});
