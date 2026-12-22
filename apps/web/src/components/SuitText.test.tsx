// 무늬 그림과 바로 뒤 끗수가 다른 줄로 갈리지 않게 묶는지 본다(「◆ / A」, 2026-12-22 마이티 「남은 카드 세기」 휴대폰 화면).
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SuitText } from "./SuitText";
import { RichText } from "./tutorial/RichText";

const textOf = (html: string) => html.replace(/<[^>]+>/g, "");

/** 줄바꿈 없는 묶음마다 그 안의 글 */
const kept = (html: string) =>
  [
    ...html.matchAll(
      /<span class="whitespace-nowrap">(.*?<\/svg><span style="font-size:0">.<\/span>[^<]*)<\/span>/g,
    ),
  ].map((m) => textOf(m[1] ?? ""));

describe("SuitText: 무늬 그림과 끗수를 한 줄에 묶는다", () => {
  it("끗수와 공약 숫자는 무늬와 묶고, 뒤에 이어지는 글은 묶지 않는다", () => {
    const text = "기루다가 ♠이면 ◆A예요. 공약은 ♥13, 조커콜은 ♣3이에요.";
    const html = renderToStaticMarkup(<SuitText text={text} style="outline" />);
    expect(kept(html)).toEqual(["◆A", "♥13", "♣3"]);
    expect(textOf(html)).toBe(text);
  });

  it("무늬만 있거나 뒤가 끗수가 아니면 묶지 않는다", () => {
    for (const text of ["♣", "♣예요", "♥ 10장", "A♠", "♠Ace"]) {
      const html = renderToStaticMarkup(
        <SuitText text={text} style="filled" />,
      );
      expect(kept(html), text).toEqual([]);
      expect(textOf(html)).toBe(text);
    }
  });

  it("카드를 가운뎃점으로 이은 배우기 글에서도 카드마다 묶는다", () => {
    const html = renderToStaticMarkup(
      <RichText text="나온 것 3장(◆A·♣K·♠10)을 빼요." />,
    );
    expect(kept(html)).toEqual(["◆A", "♣K", "♠10"]);
  });
});
