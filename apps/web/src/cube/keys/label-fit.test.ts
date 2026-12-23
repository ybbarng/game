import { describe, expect, it } from "vitest";

import { fitFontSize, widestWord } from "./label-fit";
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
      "clamp(8px, 25.0cqw, 10px)",
    );
  });
});
