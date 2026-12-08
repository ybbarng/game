// @vitest-environment node
// 나이롱뽕 규칙 화면·옵션 화면 글(자연뽕·스톱)이 엔진 규칙(handValue·canStop)과 같은 말을 하는지 본다.
import {
  canStop,
  createNyrongppongScenario,
  handSum,
  handValue,
  STANDARD_RULES,
  STOP_OPTIONS,
} from "@game/nyrongppong-engine";
import { describe, expect, it } from "vitest";

import {
  NYRONGPPONG_DECK_END_NOTE,
  NYRONGPPONG_RULE_ITEMS,
  NYRONGPPONG_STOP_OPTION_NOTE,
  NYRONGPPONG_YAK_NOTE,
  nyrongppongRulesSummary,
  stopLimitLabel,
} from "./rules-screen";

function ruleItem(name: string): string {
  const item = NYRONGPPONG_RULE_ITEMS.find(([term]) => term === name);
  if (!item) throw new Error(`규칙 항목 「${name}」이 없다`);
  return item[1];
}

/** 숫자 합(39)은 한도를 넘지만 자연뽕(12월 석 장)을 뺀 벌점(3)은 한도 이하인 손으로 뽕을 한 번 한 장면 */
const HAND = ["12g", "12a", "12r", "03p"];
const STOPPABLE = createNyrongppongScenario({
  rules: STANDARD_RULES,
  hands: [HAND, ["04a", "06a", "08g", "10r", "11g"]],
  melds: [[["07a", "07r", "07p"]], []],
  deck: ["05a", "05r", "06r"],
});

describe("엔진: 스톱은 숫자 합이 아니라 자연뽕을 뺀 벌점으로 가린다", () => {
  it("숫자 합이 한도를 넘어도 벌점이 한도 이하면 스톱할 수 있다", () => {
    expect(handSum(HAND)).toBeGreaterThan(STANDARD_RULES.stopLimit);
    expect(handValue(HAND)).toBe(3);
    expect(canStop(STOPPABLE, 0)).toBe(true);
  });
});

describe("나이롱뽕 규칙 화면", () => {
  it("자연뽕: 석 장도 넉 장도 벌점에 세지 않으니 「석 장 이상」이라 한다", () => {
    expect(handValue(["01g", "01r", "01p", "05a"])).toBe(5);
    expect(handValue(["01g", "01r", "01p", "01q", "05a"])).toBe(5);
    expect(ruleItem("자연뽕")).toContain("같은 달 석 장 이상");
  });

  it("약·더미 끝: 나머지 사람은 손에 남은 「벌점」을 받는다고 한다", () => {
    expect(NYRONGPPONG_YAK_NOTE).toContain("나머지는 손에 남은 벌점을 받아요.");
    expect(NYRONGPPONG_DECK_END_NOTE).toBe(
      "더미가 다 떨어지면 판이 끝나고, 모두 손에 남은 벌점을 받아요.",
    );
  });

  it("스톱: 「숫자 합」이 아니라 「벌점」이 한도 이하라고 한다", () => {
    const text = ruleItem("스톱");
    expect(text).toContain("남은 벌점이 옵션에서 정한 값 이하");
    expect(text).not.toContain("숫자 합");
  });
});

describe("나이롱뽕 옵션 화면·방 규칙 요약", () => {
  it("스톱 칸 설명은 「벌점」이 한도 이하라고 한다", () => {
    expect(NYRONGPPONG_STOP_OPTION_NOTE).toContain("남은 벌점이 이 값 이하");
    expect(NYRONGPPONG_STOP_OPTION_NOTE).not.toContain("합");
  });

  it("스톱 칩 이름은 한도마다 「벌점 n 이하」, 0이면 「스톱 없음」이다", () => {
    expect(STOP_OPTIONS.map(stopLimitLabel)).toEqual([
      "벌점 10 이하",
      "벌점 5 이하",
      "스톱 없음",
    ]);
  });

  it("방 규칙 요약도 같은 이름을 쓴다", () => {
    expect(nyrongppongRulesSummary(STANDARD_RULES)).toBe(
      `${STANDARD_RULES.players}명 · ${STANDARD_RULES.rounds}판 · 스톱 벌점 ${STANDARD_RULES.stopLimit} 이하 · 바가지 +${STANDARD_RULES.bagaji}`,
    );
    expect(
      nyrongppongRulesSummary({ ...STANDARD_RULES, stopLimit: 0 }),
    ).toContain("· 스톱 없음 ·");
  });
});
