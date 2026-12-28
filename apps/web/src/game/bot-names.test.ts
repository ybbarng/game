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

  it("다른 컴퓨터에 정해 둔 이름이 기본 이름과 같으면, 기본 이름 쪽이 아무도 쓰지 않는 「컴퓨터 n」이 된다", () => {
    const names = ["서연", "", "컴퓨터 2", "", "지호"];
    expect([1, 2, 3, 4, 5, 6, 7].map((n) => botName(names, n))).toEqual([
      "서연",
      "컴퓨터 3",
      "컴퓨터 2",
      "하린",
      "지호",
      "수아",
      "컴퓨터 7",
    ]);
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

  it("이미 알린 이름은 그대로 두고, 새로 빈 자리가 그 이름을 피한다", () => {
    const people = new Map([[0, "방장"]]);
    const kept = new Map([[2, "컴퓨터 2"]]);
    expect([...roomBotNames(["컴퓨터 2"], people, 3, kept)]).toEqual([
      [1, "컴퓨터 1"],
      [2, "컴퓨터 2"],
    ]);
  });

  it("두 컴퓨터에 같은 이름을 정해 두었으면 앞자리만 그 이름을 쓴다", () => {
    expect(room(["철수", "철수"], [[0, "방장"]], 3)).toEqual([
      [1, "철수"],
      [2, "컴퓨터 2"],
    ]);
  });
});
