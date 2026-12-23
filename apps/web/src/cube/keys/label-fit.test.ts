import { describe, expect, it } from "vitest";

import {
  fitFontSize,
  fitWordSize,
  widestWord,
  wordCellWidth,
} from "./label-fit";
import { shortLabel } from "./layout";

describe("키 그림 칸 글의 크기", () => {
  it("빈칸에서 줄을 바꾸므로 가장 긴 낱말의 너비로 정한다", () => {
    expect(shortLabel("depth:2")).toBe("2번째 층");
    expect(widestWord(shortLabel("depth:2"))).toBe(widestWord("2번째"));
  });

  it("줄바꿈 없는 빈칸으로 붙인 「층 +1」은 한 낱말로 잰다", () => {
    const label = shortLabel("layers:R+");
    expect(label).toBe("오른손 층\u00a0+1");
    expect(widestWord(label)).toBe(widestWord("층\u00a0+1"));
    expect(widestWord(label)).toBeGreaterThan(widestWord("오른손"));
  });

  it("긴 이름일수록 칸 너비에서 더 작게 시작하고, 상한과 8px 하한을 둔다", () => {
    const cqw = (label: string) =>
      Number(/ ([\d.]+)cqw/.exec(fitFontSize(label, 14))?.[1]);
    expect(cqw("R")).toBeGreaterThan(cqw("Rw"));
    expect(cqw("Rw")).toBeGreaterThan(cqw("Rw'"));
    expect(fitFontSize(shortLabel("undo"), 10)).toBe(
      "clamp(8px, 22.5cqw, 10px)",
    );
  });

  it("「되돌리기」 칸은 8px 네 글자와 테두리가 들어갈 만큼 넓힌다", () => {
    expect(wordCellWidth(shortLabel("undo"))).toBe("36px");
    expect(wordCellWidth(shortLabel("depth:2"))).toBe("25px");
  });

  it("키보드 그림의 낱말은 가장 좁은 그림(720px, 바탕 글자 9px)에서도 칸 안쪽 너비의 90%에 들어가고, 넓은 칸에서는 정한 배수까지 커진다", () => {
    const px = (label: string, tracks: number, em: number) => {
      const [, max, cqw, less] =
        /^min\(([\d.]+)em, calc\(([\d.]+)cqw - ([\d.]+)px\)\)$/.exec(
          fitWordSize(label, tracks, em),
        ) ?? [];
      return Math.min(Number(max) * 9, Number(cqw) * 7.2 - Number(less));
    };
    const undo = shortLabel("undo");
    // 글자 키 한 칸은 폭 (720 − 59 × 2.52) ÷ 60 × 4 + 3 × 2.52 = 45.6px, 여백과 테두리를 빼면 37.9px
    const inner = 45.6 - 2 * 2.88 - 2;
    // 0.5px는 cqw를 소수 둘째 자리로 반올림한 몫
    expect(px(undo, 4, 1.1) * widestWord(undo)).toBeLessThanOrEqual(
      inner * 0.9 + 0.5,
    );
    expect(px(undo, 4, 1.1)).toBeGreaterThan(8);
    expect(px(undo, 8, 1.1)).toBeCloseTo(9.9);
    expect(px(undo, 8, 1)).toBeCloseTo(9);
  });
});
