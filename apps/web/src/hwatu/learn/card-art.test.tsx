// 화투패 익히기 글이 말하는 그림 단서(잎 색, 번개, 「光」·「쌍」 표시, 띠 글씨·색, 그려진 동물)가 실제 카드 그림과 같은지 본다.
import { cardOf, HWATU_DECK } from "@game/hwatu";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { HwatuCardView } from "@/hwatu/components/HwatuCard";

import { hwatuCardLessons } from "./card-lessons";
import { inSet, PICTURED } from "./card-quiz";
import { HwatuPictureView } from "./kit";

/** 카드 한 장 그림(설명 그림 크기). 달 숫자는 가려 숫자 색과 섞이지 않게 한다 */
const art = (id: string, hideMonth = true) =>
  renderToStaticMarkup(
    <HwatuCardView id={id} width={56} hideMonth={hideMonth} />,
  );
/** 그림 속 글자 */
const texts = (html: string) =>
  [...html.matchAll(/<text[^>]*>([^<]+)<\/text>/g)].map((m) => m[1]);

const allText = hwatuCardLessons()
  .flatMap((l) =>
    l.steps.flatMap((s) =>
      s.kind === "explain" ? s.body : s.kind === "quiz" ? [s.explain] : [],
    ),
  )
  .join("\n");

/** 흑싸리 잎(검정에 가까운 색)과 홍싸리 잎(붉은색) */
const BLACK_LEAF = "#1f1a22";
const RED_LEAF = "#c8213a";
/** 오동잎: 보통은 검정, 쌍피는 붉은색 */
const PAULOWNIA_BLACK = "#1e1c18";
const RED = "#c3242b";
/** 번개(12월 쌍피) */
const LIGHTNING = "M26 8L38 28";
const BLUE = "#1f4b9e";

describe("글이 말하는 그림 단서는 카드 그림에 있다", () => {
  it("흑싸리는 검은 잎, 홍싸리는 붉은 잎이다", () => {
    expect(allText).toContain("검은 잎이 위에서 늘어지면 흑싸리");
    expect(allText).toContain("붉은 잎이 휘어진 가지에 붙으면 홍싸리");
    for (const card of HWATU_DECK.filter((c) => c.month === 4)) {
      expect(art(card.id)).toContain(`fill="${BLACK_LEAF}"`);
      expect(art(card.id)).not.toContain(`fill="${RED_LEAF}"`);
    }
    for (const card of HWATU_DECK.filter((c) => c.month === 7)) {
      expect(art(card.id)).toContain(`fill="${RED_LEAF}"`);
      expect(art(card.id)).not.toContain(`fill="${BLACK_LEAF}"`);
    }
  });

  it("11월 오동 가운데 쌍피만 오동잎이 붉고, 12월 비 가운데 쌍피만 번개를 그린다", () => {
    for (const card of HWATU_DECK.filter((c) => c.month === 11)) {
      const html = art(card.id);
      const odd = card.id === "11d";
      expect(html.includes(`fill="${PAULOWNIA_BLACK}"`)).toBe(!odd);
      if (odd) expect(html).toContain(`fill="${RED}"`);
    }
    for (const card of HWATU_DECK.filter((c) => c.month === 12))
      expect(art(card.id).includes(LIGHTNING)).toBe(card.id === "12d");
  });

  it("「光」 표시는 광에만, 「쌍」 도장은 쌍피에만 있다", () => {
    for (const card of HWATU_DECK) {
      const marks = texts(art(card.id));
      expect(marks.includes("光"), card.id).toBe(card.kind === "gwang");
      expect(marks.includes("쌍"), card.id).toBe(inSet(card, "ssangpi"));
    }
  });

  it("「홍단」·「청단」 글씨는 그 띠에만, 푸른 끈은 청단에만 있다(초단·비띠는 글씨 없는 붉은 끈)", () => {
    for (const card of HWATU_DECK.filter((c) => c.kind === "ribbon")) {
      const html = art(card.id);
      // 띠 글씨는 한 글자씩 세로로 그린다
      const words = [texts(html).join("")];
      expect(words, card.id).toEqual([
        inSet(card, "hongdan")
          ? "홍단"
          : inSet(card, "cheongdan")
            ? "청단"
            : "",
      ]);
      expect(html.includes(`fill="${BLUE}"`), card.id).toBe(
        inSet(card, "cheongdan"),
      );
    }
  });

  it("그려진 동물·물건 표는 광·열끗 모두를 적고, 열끗 이름은 카드 자료 이름과 같다", () => {
    expect(Object.keys(PICTURED).sort()).toEqual(
      HWATU_DECK.filter((c) => c.kind === "gwang" || c.kind === "animal")
        .map((c) => c.id)
        .sort(),
    );
    for (const [id, { what }] of Object.entries(PICTURED)) {
      const card = cardOf(id);
      if (card.kind === "animal" && card.special !== "cup")
        expect(card.name.endsWith(what), id).toBe(true);
    }
  });
});

describe("퀴즈 그림", () => {
  it("숫자를 가린 카드는 달 숫자를 그리지 않는다", () => {
    expect(texts(art("10p", false))).toEqual(["10"]);
    expect(texts(art("10p", true))).toEqual([]);
  });

  it("답을 숨긴 그림은 화면 읽기 이름에 카드 이름 대신 보기 글자만 준다", () => {
    const html = renderToStaticMarkup(
      <HwatuPictureView
        scenario={{
          secret: true,
          rows: [{ cards: [{ id: "12g", tag: "가", hideMonth: true }] }],
        }}
      />,
    );
    expect(html).toContain('aria-label="카드 가"');
    expect(html).not.toContain(cardOf("12g").name);
  });
});
