// 용어 순서 공통 틀(term-order.ts)이 「이름을 굵게 낸 문장 + 다음 문장에서 풀이」만 이어 보아 뜻을 알린 자리로 치는지 본다.
import { describe, expect, it } from "vitest";

import { earlyUses, type OrderedTerm, type TextPlace } from "./term-order";

/** 한 단계의 문장들 */
const sentences = (...texts: string[]): TextPlace[] =>
  texts.map((text, i) => ({
    where: `${i + 1}째 문장`,
    group: 0,
    text,
    step: "1번",
  }));

describe("뜻을 알린 자리는 다음 문장까지 이어 볼 때가 있다", () => {
  it("굵게 이름을 낸 문장 바로 다음 문장에서 풀면, 이름을 낸 문장이 뜻을 알린 자리다", () => {
    const term: OrderedTerm = {
      term: "봉인",
      use: /봉인/,
      define: /\*\*봉인\*\*해 보내요\. 봉인은 봉투에/,
    };
    const places = sentences(
      "답을 **봉인**해 보내요.",
      "봉인은 봉투에 넣고 붙이는 일이에요.",
    );
    expect(earlyUses(places, [term])).toEqual([]);
  });

  it("앞 문장에 굵은 이름이 없으면 이어 보지 않는다: 다음 문장만으로 뜻을 알리면 앞 문장의 쓰임은 먼저 쓴 것이다", () => {
    const term: OrderedTerm = {
      term: "약",
      use: /(^|[^가-힣])약/,
      define: /\*\*약\*\*이에요/,
    };
    const places = sentences(
      "카드 무늬는 약과 상관없어요.",
      "정해진 모양이면 **약**이에요.",
    );
    expect(earlyUses(places, [term])).toEqual([
      "약: 1째 문장에서 먼저 씀(뜻은 2째 문장)",
    ]);
  });

  it("앞 문장에 굵은 글씨가 있어도 다음 문장만으로 뜻을 알리면 이어 보지 않는다", () => {
    const term: OrderedTerm = {
      term: "약",
      use: /(^|[^가-힣])약/,
      define: /\*\*약\*\*이에요/,
    };
    const places = sentences(
      "**손패**의 무늬는 약과 상관없어요.",
      "정해진 모양이면 **약**이에요.",
    );
    expect(earlyUses(places, [term])).toEqual([
      "약: 1째 문장에서 먼저 씀(뜻은 2째 문장)",
    ]);
  });
});
