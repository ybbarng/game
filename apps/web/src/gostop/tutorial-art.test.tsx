// 고스톱 배우기 글이 말하는 카드 표시(광의 「光」, 쌍피의 「쌍」 도장)가 카드 그림과 같은지 본다.
import { HWATU_DECK } from "@game/hwatu";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { GwangMark, SsangpiMark } from "@/hwatu/components/HwatuArt";

import { GOSTOP_LESSONS } from "./tutorial";

function explainBody(title: string): string {
  for (const lesson of GOSTOP_LESSONS)
    for (const step of lesson.steps)
      if (step.kind === "explain" && step.title === title)
        return step.body.join("\n");
  throw new Error(`설명 쪽 「${title}」이 없다`);
}

/** 표시 그림 속 글자(<text>…</text>) */
function markText(mark: ReactNode): string[] {
  const html = renderToStaticMarkup(<g>{mark}</g>);
  return [...html.matchAll(/<text[^>]*>([^<]+)<\/text>/g)].map(
    (m) => m[1] as string,
  );
}

describe("고스톱 배우기 글의 카드 표시", () => {
  it("쌍피 설명은 그림 도장 글자와 쌍피가 있는 달(11·12월)을 말한다", () => {
    const body = explainBody("열끗·띠·피");
    const months = HWATU_DECK.filter(
      (c) => c.kind === "pi" && c.piValue === 2,
    ).map((c) => c.month);
    expect(months).toEqual([11, 12]);
    expect(body).toContain(`${months.map((m) => `${m}월`).join("과 ")}에는`);
    const glyph = body.match(/「(.)」 도장/)?.[1];
    expect(glyph).toBe("쌍");
    expect(markText(<SsangpiMark lite={false} />)).toEqual([glyph]);
    expect(body).not.toMatch(/×\s*2/);
  });

  it("광 설명은 그림 표시 글자와 광이 있는 달을 말한다", () => {
    const body = explainBody("광");
    const months = HWATU_DECK.filter((c) => c.kind === "gwang").map(
      (c) => c.month,
    );
    expect(body).toContain(`${months.join("·")}월`);
    const glyph = body.match(/붉은 (.) 표시/)?.[1];
    expect(glyph).toBe("光");
    expect(markText(<GwangMark />)).toEqual([glyph]);
  });
});
