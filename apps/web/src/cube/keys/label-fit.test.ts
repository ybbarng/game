import { describe, expect, it } from "vitest";

import { fitFontSize, widestWord } from "./label-fit";

describe("키 그림 칸 글의 크기", () => {
  it("빈칸에서 줄을 바꾸므로 가장 긴 낱말의 너비로 정한다", () => {
    expect(widestWord("바깥 2층")).toBe(widestWord("바깥"));
    expect(widestWord("오른손 층 +1")).toBe(3);
  });

  it("긴 이름일수록 칸 너비에서 더 작게 시작하고, 상한과 8px 하한을 둔다", () => {
    const cqw = (label: string) =>
      Number(/ ([\d.]+)cqw/.exec(fitFontSize(label, 14))?.[1]);
    expect(cqw("R")).toBeGreaterThan(cqw("Rw"));
    expect(cqw("Rw")).toBeGreaterThan(cqw("Rw'"));
    expect(fitFontSize("오른손", 10)).toBe("clamp(8px, 33.3cqw, 10px)");
  });
});
