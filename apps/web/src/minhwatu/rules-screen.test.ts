// @vitest-environment node
// 민화투 규칙 화면 글이 기본 규칙(초단·사오동을 처음에 켜 두는지)과 같은 말을 하는지 본다.
import { STANDARD_RULES } from "@game/minhwatu-engine";
import { describe, expect, it } from "vitest";

import { MINHWATU_RULE_ITEMS } from "./rules-screen";

function ruleItem(name: string): string {
  const item = MINHWATU_RULE_ITEMS.find(([term]) => term === name);
  if (!item) throw new Error(`규칙 항목 「${name}」이 없다`);
  return item[1];
}

describe("민화투 규칙 화면: 약", () => {
  it("초단은 처음에 켜져 있다고, 사오동은 옵션에서 켜면 센다고 말한다", () => {
    expect(STANDARD_RULES.chodan).toBe(true);
    expect(STANDARD_RULES.saodong).toBe(false);
    const text = ruleItem("약");
    expect(text).toMatch(/초단\([^)]*\) 30점은 처음에 켜져 있고/);
    expect(text).toMatch(/옵션에서 켜면 사오동/);
    expect(text).not.toMatch(/옵션에서 켜면 초단/);
  });

  it("모든 항목에 마침표가 두 번 이어 찍히지 않는다", () => {
    for (const [name, text] of MINHWATU_RULE_ITEMS)
      expect({ name, doubled: text.includes("..") }).toEqual({
        name,
        doubled: false,
      });
  });
});
