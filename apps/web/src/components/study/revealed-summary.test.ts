import { describe, expect, it } from "vitest";

import { revealedSummary } from "./PuzzleScreen";

describe("정답 보기 뒤 푼 요약 글", () => {
  it("「정답 보기」 단추 화면은 정답을 본 뒤라고 말한다", () => {
    expect(revealedSummary("정답 보기")).toBe(
      "정답을 본 뒤 풀었어요. 다음에 다시 풀어 보세요.",
    );
  });

  it("「수 보기」 단추 화면(끝내기 연습)은 수를 본 뒤라고 말한다", () => {
    expect(revealedSummary("수 보기")).toBe(
      "수를 본 뒤 풀었어요. 다음에 다시 풀어 보세요.",
    );
  });
});
