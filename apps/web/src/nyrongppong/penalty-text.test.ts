// @vitest-environment node
// 나이롱뽕 화면 글이 손패 벌점(handValue)을 「벌점」 한 낱말로 부르고, 숫자 뒤 「이라/라」를 받침대로 고르는지 본다.
import { describe, expect, it } from "vitest";

import { drawStatus, penaltyLabel } from "./penalty-text";

describe("나이롱뽕 벌점 글", () => {
  it("손패 벌점 꼬리표는 「벌점 n」이다", () => {
    expect(penaltyLabel(3)).toBe("벌점 3");
  });

  it("스톱할 수 있으면 벌점을 괄호에 보인다", () => {
    expect(drawStatus(true, 3)).toBe(
      "스톱할 수 있어요(벌점 3). 스톱하거나 한 장 가져오세요.",
    );
  });

  it.each([
    [2, "벌점 2라 스톱할 수 없어요. 한 장 가져오세요."],
    [3, "벌점 3이라 스톱할 수 없어요. 한 장 가져오세요."],
    [10, "벌점 10이라 스톱할 수 없어요. 한 장 가져오세요."],
    [15, "벌점 15라 스톱할 수 없어요. 한 장 가져오세요."],
    [17, "벌점 17이라 스톱할 수 없어요. 한 장 가져오세요."],
  ])("스톱할 수 없으면 벌점 %i 뒤 조사를 받침대로 고른다", (value, text) => {
    expect(drawStatus(false, value)).toBe(text);
  });
});
