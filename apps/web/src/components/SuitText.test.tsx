// 카드 무늬와 뒤에 붙은 끗수·조사가 다른 줄로 갈리지 않게 묶는지 본다(「◆ / A예요」, 2026-12-22 마이티 「남은 카드 세기」).
// 실제 줄바꿈은 화면 시험 `tutorial-lessons.spec.ts` 「남은 카드 세기」가 잰다.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SUIT_STYLES } from "@/game/suit-style";
import { keepBids, suitRanges } from "@/lib/bracket-josa";

import { SuitText } from "./SuitText";
import { RichText } from "./tutorial/RichText";

/** 줄바꿈 없는 묶음의 여는 태그 */
const GROUP = '<span class="whitespace-nowrap" data-keep-josa="true">';

const textOf = (html: string) => html.replace(/<[^>]+>/g, "");

/** 묶은 자리의 글 */
const glued = (text: string) =>
  suitRanges(text).map(([s, e]) => text.slice(s, e));

describe("suitRanges: 무늬와 뒤에 붙은 글을 한 묶음으로 찾는다", () => {
  it("끗수와 조사를 빈칸 앞까지 묶는다", () => {
    expect(glued("기루다가 ♠이면 ◆A예요. 공약은 ♥13, 끝.")).toEqual([
      "♠이면",
      "◆A예요.",
      "♥13,",
    ]);
  });

  it("「·」로 이은 카드는 카드마다 묶어 「·」 뒤에서 줄을 바꿀 수 있다", () => {
    expect(glued("나온 것(◆A·♣K·♠10)을 빼요.")).toEqual([
      "(◆A·",
      "♣K·",
      "♠10)을",
    ]);
  });

  it("12자를 넘으면 무늬와 끗수만 묶는다(좁은 상자에서 넘치지 않게)", () => {
    expect(glued("♠10처럼아주길게이어지는낱말은")).toEqual(["♠10"]);
    expect(glued("♠처럼아주길게이어지는낱말은요")).toEqual([]);
  });

  it("바로 앞의 여는 괄호·낫표부터 묶는다. 뒤에 붙은 글이 없거나 12자를 넘어도 여는 것과 무늬는 붙는다", () => {
    expect(glued("뒤의 「♥A의 무게」에서")).toEqual(["「♥A의"]);
    expect(glued("「♠ 없음」을 골라요")).toEqual(["「♠"]);
    expect(glued("(「♣3」을 내며)")).toEqual(["(「♣3」을"]);
    expect(glued("「♠10처럼아주길게이어지는낱말은」")).toEqual(["「♠10"]);
    // 여는 것이 무늬 바로 앞이 아니면 그대로다
    expect(glued("(기루다 ♠)를")).toEqual(["♠)를"]);
  });

  it("뒤에 붙은 글이 없으면 묶지 않는다", () => {
    expect(glued("♣ 10장과 A♠")).toEqual([]);
  });

  it("줄바꿈 없는 빈칸으로 띄운 공약은 무늬와 수를 묶는다", () => {
    expect(glued(keepBids("상대가 ♥ 9를 불렀어요."))).toEqual(["♥\u00a09를"]);
  });

  it("배우기 글은 무늬만 굵게 쓴 「**♣**예요」도 한 묶음으로 그린다", () => {
    const html = renderToStaticMarkup(
      <RichText text="기루다는 **♣**예요. 끝" />,
    );
    const group = html.split(GROUP)[1] ?? "";
    expect(textOf(group)).toBe("♣예요. 끝");
    expect(group).toMatch(/예요\.<\/span> 끝$/);
  });
});

describe("SuitText: 어느 무늬 표기 방식에서도 묶음을 감싸고 보이는 글은 그대로다", () => {
  const text = "기루다가 ♠이면 ◆A예요.";
  const shown: Record<string, [string, string]> = {
    outline: ["♠이면", "◆A예요."],
    filled: ["♠이면", "◆A예요."],
    symbol: ["♠이면", "♢A예요."],
    name: ["스페이드이면", "다이아몬드 A예요."],
    initial: ["스이면", "다A예요."],
  };

  for (const { value } of SUIT_STYLES)
    it(value, () => {
      const html = renderToStaticMarkup(<SuitText text={text} style={value} />);
      const [first, second] = shown[value] as [string, string];
      expect(textOf(html)).toBe(`기루다가 ${first} ${second}`);
      const groups = html.split(GROUP).slice(1).map(textOf);
      expect(groups).toEqual([`${first} `, second]);
    });
});
