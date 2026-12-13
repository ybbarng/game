// 화투 카드 왼쪽 위 달 숫자는 그림(흑싸리 잎·버들 등)과 겹쳐도 읽히게, 열두 달 모두 같은 꼴의 밝은 바탕 위에 그린다.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { MonthIndex, monthIndexLayout, PAPER, RED } from "./HwatuArt";

/** WCAG 상대 밝기 */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 대비 비율 */
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [
    number,
    number,
  ];
  return (hi + 0.05) / (lo + 0.05);
}

const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);
const SIZES = [false, true];

describe("달 숫자의 밝은 바탕", () => {
  it("숫자 색과 바탕 색의 대비가 4.5 대 1 이상이다", () => {
    expect(contrast(RED, PAPER)).toBeGreaterThanOrEqual(4.5);
    // 시험이 잴 수 있는지: 바탕을 숫자와 비슷한 색으로 하면 걸린다
    expect(contrast(RED, "#d0473c")).toBeLessThan(4.5);
  });

  it.each(SIZES)(
    "작은 카드 %s: 열두 달 모두 숫자보다 먼저 바탕을 그리고, 바탕 색은 그 밝은 색이다",
    (lite) => {
      for (const month of MONTHS) {
        const html = renderToStaticMarkup(
          <svg aria-hidden="true">
            <MonthIndex month={month} lite={lite} />
          </svg>,
        );
        const rect = html.indexOf("<rect");
        const text = html.indexOf("<text");
        expect(rect, `${month}월`).toBeGreaterThanOrEqual(0);
        expect(rect, `${month}월`).toBeLessThan(text);
        expect(html).toContain(`fill="${PAPER}"`);
        expect(html).toContain(`fill="${RED}"`);
        expect(html).toContain(`>${month}</text>`);
      }
    },
  );

  it.each(SIZES)(
    "작은 카드 %s: 바탕은 열두 달 모두 같은 꼴이고(높이·모서리·윗선), 숫자 글자 자리를 덮는다",
    (lite) => {
      const layouts = MONTHS.map((m) => monthIndexLayout(m, lite));
      const shape = ({ backing: b }: (typeof layouts)[number]) => [
        b.y,
        b.height,
        b.rx,
      ];
      expect(new Set(layouts.map((l) => shape(l).join()))).toEqual(
        new Set([shape(layouts[0] as (typeof layouts)[number]).join()]),
      );
      for (const { text, glyphs, backing } of layouts) {
        // 가로: 글자 왼쪽 끝부터 글자 폭까지
        expect(backing.x).toBeLessThanOrEqual(text.x);
        expect(backing.x + backing.width).toBeGreaterThanOrEqual(
          text.x + glyphs,
        );
        // 세로: 숫자 윗선(약 0.72em)부터 바닥선까지
        expect(backing.y).toBeLessThanOrEqual(text.y - 0.72 * text.fontSize);
        expect(backing.y + backing.height).toBeGreaterThanOrEqual(text.y);
      }
    },
  );
});
