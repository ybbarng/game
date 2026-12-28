// @vitest-environment node
import { describe, expect, it } from "vitest";

import { botName, roomBotNames } from "./bot-names";

describe("컴퓨터 이름", () => {
  it("정해 둔 이름이 없으면 기본 이름을 쓴다", () => {
    expect(botName([], 1)).toBe("민준");
    expect(botName(["", "  "], 2)).toBe("서연");
  });

  it("정해 둔 이름이 있으면 그 이름", () => {
    expect(botName(["철수"], 1)).toBe("철수");
  });

  it("기본 이름보다 자리가 많으면 컴퓨터 n", () => {
    expect(botName([], 7)).toBe("컴퓨터 7");
  });
});

describe("사람과 함께 앉은 방의 컴퓨터 이름", () => {
  const room = (names: string[], people: [number, string][], seats = 5) => [
    ...roomBotNames(names, new Map(people), seats),
  ];

  it("사람과 겹치지 않으면 제 이름을 쓴다", () => {
    expect(
      room(
        [],
        [
          [0, "방장"],
          [1, "철수"],
        ],
      ),
    ).toEqual([
      [2, "서연"],
      [3, "지호"],
      [4, "하린"],
    ]);
  });

  it("방장이나 참가자와 겹치는 컴퓨터만 이름을 바꾼다", () => {
    expect(
      room(
        [],
        [
          [0, "지호"],
          [1, " 하린 "],
        ],
      ),
    ).toEqual([
      [2, "서연"],
      [3, "컴퓨터 3"],
      [4, "컴퓨터 4"],
    ]);
  });

  it("바꾼 이름은 다른 사람이나 컴퓨터가 쓰는 이름을 피한다", () => {
    expect(
      room(
        ["", "", "", "컴퓨터 4"],
        [
          [0, "서연"],
          [1, "컴퓨터 2"],
          [5, "지호"],
        ],
        6,
      ),
    ).toEqual([
      [2, "컴퓨터 3"],
      [3, "컴퓨터 5"],
      [4, "컴퓨터 4"],
    ]);
  });
});
