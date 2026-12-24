// @vitest-environment node
import { presetRules } from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { mightyRuleDiffs } from "./mighty-rule-diffs";
import {
  BOOL_GROUPS,
  DEAL_MISS_FIELDS,
  fieldText,
  reverseRunOptions,
  scoringTerms,
} from "./rule-fields";

describe("규칙 설정 화면", () => {
  it("켜고 끄는 옵션을 빠짐없이 보여 준다", () => {
    const rules = presetRules("standard5");
    const booleanKeys = Object.entries(rules)
      .filter(([, v]) => typeof v === "boolean")
      .map(([k]) => k);
    const shown = BOOL_GROUPS.flatMap((g) => g.fields.map((f) => f.key));
    expect(new Set(shown)).toEqual(new Set(booleanKeys));
    expect(shown).toHaveLength(new Set(shown).size);
  });

  it("딜미스 옵션 8개를 모두 보여 준다", () => {
    const keys = Object.keys(presetRules("standard5").dealMiss);
    expect(new Set(DEAL_MISS_FIELDS.map((f) => f.key))).toEqual(new Set(keys));
  });

  it("둘이 하는 규칙에서는 득점을 점수 카드 장수로 말하지 않는다", () => {
    const read = (playerCount: number) =>
      [
        ...BOOL_GROUPS.flatMap((g) => g.fields)
          // 둘은 카드 자체를 말한다. 둘이 하면 프렌드는 없다
          .filter(
            (f) =>
              f.key !== "discardedPointsToOpposition" &&
              f.key !== "revealFriendOnScore",
          )
          .flatMap((f) => {
            const { label, hint } = fieldText(f, playerCount);
            return [label, hint ?? ""];
          }),
        ...reverseRunOptions(playerCount).map((o) => o.label),
        scoringTerms(playerCount),
      ].filter((t) => /점수 카드|장수|\d장/.test(t));
    expect(read(5).length).toBeGreaterThan(0);
    expect(read(2)).toEqual([]);
  });

  it("바뀐 규칙 목록의 백런 조건도 둘이 하면 턴 수로 적는다", () => {
    const value = (preset: "standard2" | "standard5") =>
      mightyRuleDiffs({
        ...presetRules(preset),
        doubleForReverseRun: true,
        reverseRunCondition: "eleven",
      }).at(-1)?.value;
    expect(value("standard5")).toBe("야당이 11장 이상");
    expect(value("standard2")).toBe("상대가 11턴 이상");
  });
});
