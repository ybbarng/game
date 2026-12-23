import { describe, expect, it } from "vitest";

import { hideUnopenedHands, QuitViews } from "./quit-views";
import { tokenOf } from "./slot-token";

const T = tokenOf(3);

describe("hideUnopenedHands: 그만둔 게임 화면에서 못 연 카드 빼기", () => {
  it("내 손패는 결과 손패에서도 못 연 카드만 빼고, 방금 먹은 카드는 비우고, 남의 결과 손패는 통째로 가린다", () => {
    const view = {
      hand: ["H3", T, "D5"],
      drawn: T,
      handCounts: [2, 3],
      result: {
        hands: [
          ["C4", T],
          ["H3", T, "D5"],
        ],
      },
    };
    expect(hideUnopenedHands(view, 1)).toEqual({
      hand: ["H3", "D5"],
      drawn: null,
      handCounts: [2, 3],
      result: { hands: [null, ["H3", "D5"]] },
    });
  });

  it("손패가 아닌 곳에 못 연 카드가 남으면 그 화면은 넘기지 않는다", () => {
    expect(hideUnopenedHands({ hand: [], floor: [T] }, 0)).toBeNull();
  });
});

describe("QuitViews: 못 연 카드를 빼도 되는 때", () => {
  function setup(revealed: number[]) {
    let finish: (opened: boolean) => void = () => {};
    let flushed = 0;
    const quit = new QuitViews({
      revealed: (round) => revealed.includes(round),
      whenOpened: () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
      flush: () => flushed++,
    });
    return {
      quit,
      flushed: () => flushed,
      finish: async (opened: boolean) => {
        finish(opened);
        await Promise.resolve();
      },
    };
  }

  it("게임이 끝나기 전에는 기다리고, 열쇠를 공개하지 않은 판에서 끝나면 바로 뺀다", () => {
    const { quit } = setup([]);
    expect(quit.mayHide(1)).toBe(false);
    quit.end(1);
    expect(quit.mayHide(1)).toBe(true);
  });

  it("열쇠를 모두 공개한 판은 열리길 기다렸다가 빼지 않고 다시 넘긴다(먼저 빼면 판 끝 검증이 받은 화면과 어긋난다)", async () => {
    const { quit, finish, flushed } = setup([1]);
    quit.end(1);
    expect(quit.mayHide(1)).toBe(false);
    expect(flushed()).toBe(0);
    await finish(true);
    expect(quit.mayHide(1)).toBe(false);
    expect(flushed()).toBe(1);
  });

  it("공개한 열쇠가 제한 시간까지 다 오지 않으면 그때 빼고 화면을 다시 넘긴다", async () => {
    const { quit, finish, flushed } = setup([1]);
    quit.end(1);
    await finish(false);
    expect(quit.mayHide(1)).toBe(true);
    expect(flushed()).toBe(1);
  });
});
