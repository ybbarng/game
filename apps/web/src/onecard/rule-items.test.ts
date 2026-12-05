import { describe, expect, it } from "vitest";

import { ONECARD_RULE_ITEMS } from "./rule-items";
import { HOLD_MS } from "./shout-press";

const terms = ONECARD_RULE_ITEMS.map(([term]) => term);
const text = (term: string) =>
  ONECARD_RULE_ITEMS.find(([t]) => t === term)?.[1] ?? "";
const all = ONECARD_RULE_ITEMS.map(([, meaning]) => meaning).join(" ");

describe("원카드 규칙 한눈에", () => {
  it("판을 하는 규칙을 먼저 두고, 「원카드!」 겨루기와 재는 법·한계는 끝에 둔다", () => {
    expect(terms).toEqual([
      "목표",
      "카드 내기",
      "공격",
      "7",
      "J·Q·K",
      "끝낼 수 없는 카드",
      "다시 섞기",
      "파산",
      "원카드!",
      "누가 빨랐나",
      "한계",
    ]);
  });

  it("더미 치기는 잠깐 누르고 있어야 쳐진다고 알린다(스치듯 치면 아무 일도 없다)", () => {
    // 누르고 있기 확인이 있는 동안만 이 문장이 맞다
    expect(HOLD_MS).toBeGreaterThan(0);
    expect(text("원카드!")).toContain(
      "더미는 손을 떼기 전에 잠깐 누르고 있어야 쳐져요.",
    );
  });

  it("두 더미를 배우기와 같은 이름(가져올 더미·버린 더미)으로만 부른다", () => {
    expect(all).toContain("가져올 더미");
    expect(all).toContain("버린 더미");
    expect(all).not.toMatch(/엎어 (쌓아 )?둔 더미에서|엎어 둔 더미/);
  });

  it("무늬 기호와 이름 사이는 줄이 바뀌지 않는 띄어쓰기로 묶는다", () => {
    for (const name of ["♠ 스페이드", "◆ 다이아몬드", "♥ 하트", "♣ 클로버"])
      expect(text("카드 내기")).toContain(name);
  });

  it("「장 수」를 띄어 쓰고, 따옴표는 낫표로 쓴다", () => {
    expect(all).not.toMatch(/장수/);
    expect(all).not.toMatch(/['"]/);
  });

  it("괄호 바로 뒤에 조사를 붙이지 않는다(좁은 화면에서 「조커)/이에요」처럼 괄호 뒤에서 줄이 바뀐다)", () => {
    expect(all.match(/\)[가-힣]+/g) ?? []).toEqual([]);
  });
  it("판에 둘만 남으면 J·Q도 다시 내 차례라고 알린다", () => {
    expect(text("J·Q·K")).toContain(
      "판에 남은 사람이 둘이면 J나 Q를 내도 다시 내 차례예요.",
    );
  });

  it("「원카드!」는 치는 법(누르고 있기)을 판정보다 먼저, 늦은 누름 한 번 봐주기까지 알린다", () => {
    const shout = text("원카드!");
    expect(shout.indexOf("잠깐 누르고 있어야")).toBeLessThan(
      shout.indexOf("가장 빨리 친 사람이 이기고"),
    );
    expect(shout).toContain(
      "남이 먼저 쳐서 겨루기가 끝난 바로 뒤에 친 것은 한 번 봐줘요.",
    );
  });
});
