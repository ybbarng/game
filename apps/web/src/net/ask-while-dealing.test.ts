import { KEY_ASK_MS, ManualClock } from "@game/fair-play";
import { expect, it } from "vitest";

import { AskWhileDealing } from "./ask-while-dealing";

function setup() {
  const clock = new ManualClock();
  let asked = 0;
  const wait = new AskWhileDealing(clock, () => asked++);
  return { clock, wait, asked: () => asked };
}

it("섞고 나누는 일이 끝나지 않으면 사이를 두 배씩 늘리며 다시 청한다", () => {
  const { clock, wait, asked } = setup();
  wait.dealing(true);
  const counts = [1, 2, 4].map((times) => {
    clock.advance(KEY_ASK_MS * times);
    return asked();
  });
  expect(counts).toEqual([1, 2, 3]);
});

it("끝나면 더 청하지 않고, 다음 판은 처음부터 다시 잰다", () => {
  const { clock, wait, asked } = setup();
  wait.dealing(true);
  clock.advance(KEY_ASK_MS);
  wait.dealing(false);
  clock.advance(KEY_ASK_MS * 10);
  expect(asked()).toBe(1);
  wait.dealing(true);
  clock.advance(KEY_ASK_MS);
  expect(asked()).toBe(2);
});
