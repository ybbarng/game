import {
  encodeRuleString,
  presetRules,
  RULE_PRESETS,
  type RuleSet,
} from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { migrateSettings, SETTINGS_VERSION } from "./settings-migrate";

const code = (over: Partial<RuleSet>) =>
  encodeRuleString({ ...presetRules("standard5"), ...over });

/** 예전 옵션 화면에서 표준 5마의 인원만 둘로 바꾼 규칙 */
const LEFTOVER = {
  playerCount: 2,
  minGoal: 7,
  friend: true,
  discardedPointsToOpposition: true,
};
const CLEANED = {
  ...LEFTOVER,
  friend: false,
  discardedPointsToOpposition: false,
};

describe("저장해 둔 설정을 지금 판에 맞추기", () => {
  it("둘이 하는 규칙에 남은 프렌드 제도와 묻은 점수 카드 옵션만 끈다", () => {
    expect(
      migrateSettings(
        {
          ruleCode: code(LEFTOVER),
          customRules: [
            { name: "우리 둘", code: code(LEFTOVER) },
            { name: "다섯", code: code({ minGoal: 15 }) },
          ],
        },
        1,
      ),
    ).toEqual({
      ruleCode: code(CLEANED),
      customRules: [
        { name: "우리 둘", code: code(CLEANED) },
        { name: "다섯", code: code({ minGoal: 15 }) },
      ],
    });
  });

  it("기본 제공 규칙은 모두 글자까지 그대로다", () => {
    for (const { code: ruleCode, name } of RULE_PRESETS)
      expect(migrateSettings({ ruleCode }, 1).ruleCode, name).toBe(ruleCode);
  });

  it("깨진 규칙 문자열은 그대로 둔다", () => {
    expect(migrateSettings({ ruleCode: "abc" }, 1).ruleCode).toBe("abc");
  });

  it("은어 보기는 첫 판의 설정에서만 켠다", () => {
    const saved = { slangTerms: false };
    expect(migrateSettings(saved, 0).slangTerms).toBe(true);
    expect(migrateSettings(saved, 1).slangTerms).toBe(false);
  });

  it("지금 판의 설정은 고치지 않는다", () => {
    const saved = { ruleCode: code(LEFTOVER), slangTerms: false };
    expect(migrateSettings(saved, SETTINGS_VERSION)).toEqual(saved);
  });
});
