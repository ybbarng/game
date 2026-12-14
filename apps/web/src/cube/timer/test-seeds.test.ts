import { type ScrambleEvent, scramble } from "@game/cube-scramble";
import { SolveStopped } from "@game/cube-solver";
import { describe, expect, it } from "vitest";

import { TIMER_TEST_SEEDS } from "./test-seeds";

/**
 * 화면 시험 씨앗(`TIMER_TEST_SEEDS`)의 섞기가 짧게 끝나는지를 시간이 아니라 해 탐색량으로 본다(기기 속도와 무관).
 * 탐색량 단위는 해법기가 `shouldStop`을 부르는 횟수 = 탐색 마디 1024개 묶음.
 *
 * 2026-12-14 이 맥에서 잰 값: 씨앗 1~4는 3×3 2·26·24·50, 블라인드 4·10·101·36묶음(모두 20ms 안쪽).
 * 씨앗 0~399의 가운데 값은 27·28묶음, 가장 느린 것은 3×3 씨앗 23(6,844묶음, 1.2초)·블라인드 씨앗 325(3,927묶음, 0.7초).
 */
const SEARCH_BUDGET = 256;

/** 화면 시험이 기다리는 3×3 무작위 상태 섞기 종목(나머지 종목은 해 탐색을 하지 않는다) */
const SEARCHED_EVENTS: readonly ScrambleEvent[] = ["333", "333bf"];

/**
 * 섞기 하나의 탐색량(1024마디 묶음). 상한을 넘으면 그 자리에서 탐색을 멈추고 상한 + 1을 낸다
 * (느린 씨앗도 상한만큼만 돌아 시험이 빠르다).
 */
function searchBlocks(event: ScrambleEvent, seed: number): number {
  let blocks = 0;
  try {
    scramble(event, seed, {
      shouldStop: () => ++blocks > SEARCH_BUDGET,
    });
  } catch (e) {
    if (!(e instanceof SolveStopped)) throw e;
  }
  return blocks;
}

describe("타이머 화면 시험 씨앗", () => {
  for (const event of SEARCHED_EVENTS) {
    for (const seed of TIMER_TEST_SEEDS) {
      it(`${event} 씨앗 ${seed}의 해 탐색은 ${SEARCH_BUDGET}묶음(약 26만 마디) 안에 끝난다`, () => {
        expect(searchBlocks(event, seed)).toBeLessThanOrEqual(SEARCH_BUDGET);
      });
    }
  }

  // 재는 방법이 느린 씨앗을 실제로 가르는지(셈이 해법기까지 이어져 있는지): 위 상한은 느린 씨앗이면 넘는다.
  // 섞기 계산이 바뀌어 이 씨앗이 빨라지면 이 시험만 실패한다. 그때는 씨앗을 다시 재어 느린 것으로 바꾼다
  it.each([
    ["333", 23],
    ["333bf", 325],
  ] as const)("느린 %s 씨앗 %i번은 상한을 넘는다", (event, seed) => {
    expect(searchBlocks(event, seed)).toBe(SEARCH_BUDGET + 1);
  });
});
