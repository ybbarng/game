// @vitest-environment node
// 나이롱뽕 규칙 화면 글(자연뽕·스톱)이 엔진 규칙(handValue·canStop)과 같은 말을 하는지 본다.
import {
  canStop,
  createNyrongppongScenario,
  handValue,
  STANDARD_RULES,
} from "@game/nyrongppong-engine";
import { describe, expect, it } from "vitest";

import { NYRONGPPONG_RULE_ITEMS } from "./rules-screen";

function ruleItem(name: string): string {
  const item = NYRONGPPONG_RULE_ITEMS.find(([term]) => term === name);
  if (!item) throw new Error(`규칙 항목 「${name}」이 없다`);
  return item[1];
}

describe("나이롱뽕 규칙 화면: 자연뽕", () => {
  it("같은 달 석 장도 넉 장도 벌점에 세지 않으니 글은 「석 장 이상」이라 한다", () => {
    expect(handValue(["01g", "01r", "01p", "05a"])).toBe(5);
    expect(handValue(["01g", "01r", "01p", "01q", "05a"])).toBe(5);
    expect(ruleItem("자연뽕")).toContain("같은 달 석 장 이상");
  });
});

describe("나이롱뽕 규칙 화면: 스톱", () => {
  it("숫자 합이 한도를 넘어도 자연뽕을 뺀 벌점이 한도 이하면 스톱할 수 있으니 글은 「벌점」이라 한다", () => {
    const hand = ["12g", "12a", "12r", "03p"];
    const state = createNyrongppongScenario({
      rules: STANDARD_RULES,
      hands: [hand, ["04a", "06a", "08g", "10r", "11g"]],
      melds: [[["07a", "07r", "07p"]], []],
      deck: ["05a", "05r", "06r"],
    });
    expect(handValue(hand)).toBe(3);
    expect(canStop(state, 0)).toBe(true);
    const text = ruleItem("스톱");
    expect(text).toContain("남은 벌점이 옵션에서 정한 값 이하");
    expect(text).not.toContain("숫자 합");
  });
});
