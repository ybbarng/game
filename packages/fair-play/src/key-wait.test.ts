import { describe, expect, it } from "vitest";

import { ManualClock } from "./clock";
import { KEY_ASK_MS, KeyWait } from "./key-wait";

function setup(asks: boolean) {
  const clock = new ManualClock();
  const state = { missing: [] as number[], asked: 0 };
  const shown: number[][] = [];
  const wait = new KeyWait({
    clock,
    missing: () => state.missing,
    ask: asks ? () => state.asked++ : undefined,
  });
  wait.onChange((devices) => shown.push(devices));
  return { clock, state, shown, wait };
}

describe("덜 온 열쇠 기다리기", () => {
  it("참가자는 5초마다 세 번 다시 청하고, 그래도 없으면 누구를 기다리는지 알린다", () => {
    const { clock, state, shown, wait } = setup(true);
    state.missing = [2];
    wait.check();
    clock.advance(KEY_ASK_MS * 3);
    expect(state.asked).toBe(3);
    expect(shown).toEqual([]);
    clock.advance(KEY_ASK_MS);
    expect(state.asked).toBe(3);
    expect(shown).toEqual([[2]]);
  });

  it("그사이 열쇠가 오면 청하지도 알리지도 않는다", () => {
    const { clock, state, shown, wait } = setup(true);
    state.missing = [2];
    wait.check();
    state.missing = [];
    wait.check();
    clock.advance(KEY_ASK_MS * 5);
    expect(state.asked).toBe(0);
    expect(shown).toEqual([]);
  });

  it("알린 뒤 열쇠가 하나씩 오면 남은 사람만 보이고, 다 오면 지운다", () => {
    const { clock, state, shown, wait } = setup(false);
    state.missing = [1, 2];
    wait.check();
    clock.advance(KEY_ASK_MS);
    state.missing = [2];
    wait.check();
    state.missing = [];
    wait.check();
    expect(shown).toEqual([[1, 2], [2], []]);
  });
});
