import { expect, it } from "vitest";

import { HeardSteps } from "./heard-steps";

const past = (...events: string[]) => events.map((e) => ({ events: [e] }));

/** 첫 화면(0번 걸음)과 a·b·c 걸음을 들은 뒤 */
function heard(): HeardSteps {
  const steps = new HeardSteps();
  for (const e of ["first", "a", "b", "c"]) steps.repeats([e]);
  return steps;
}

it("처음 듣는 걸음은 모두 처리한다", () => {
  const steps = new HeardSteps();
  expect([steps.repeats(["first"]), steps.repeats(["a"])]).toEqual([
    false,
    false,
  ]);
});

it("새로고침한 기기는 지난 걸음을 처음부터 처리하고 이어 듣는다", () => {
  const steps = new HeardSteps();
  expect(steps.past(past("first", "a"))).toEqual(past("first", "a"));
  expect(steps.repeats(["b"])).toBe(false);
  expect(steps.at).toBe(2);
});

it("다시 이어지면 아직 처리하지 않은 걸음만 처리한다", () => {
  expect(heard().past(past("first", "a", "b", "c", "d", "e"))).toEqual(
    past("d", "e"),
  );
});

it("앞으로 돌아간 방장이 같은 걸음을 다시 알리면 처리하지 않고, 그다음 새 걸음부터 처리한다", () => {
  const steps = heard();
  expect(steps.past(past("first", "a"))).toEqual([]);
  expect(steps.at).toBe(1);
  expect(steps.repeats(["b"])).toBe(true);
  expect(steps.repeats(["c"])).toBe(true);
  expect(steps.repeats(["d"])).toBe(false);
  expect(steps.same).toBe(true);
});

it("다시 알린 걸음이 전과 다르면 그 게임에서는 같은 걸음도 건너뛰지 않는다", () => {
  const steps = heard();
  steps.past(past("first", "a"));
  expect(steps.repeats(["other"])).toBe(false);
  expect(steps.same).toBe(false);
  steps.past(past("first", "a"));
  expect(steps.repeats(["b"])).toBe(false);
  expect(steps.same).toBe(false);
});

it("다시 보낸 지난 걸음이 전과 달라도 다른 것으로 남는다", () => {
  const steps = heard();
  steps.past(past("first", "other"));
  expect(steps.repeats(["b"])).toBe(false);
  expect(steps.same).toBe(false);
});

it("첫 걸음은 첫 화면에 다른 꼴로 실려 와 견주지 않는다", () => {
  const steps = heard();
  steps.past(past("dealt", "a", "b", "c"));
  expect(steps.same).toBe(true);
});
