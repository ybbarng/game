import { describe, expect, it } from "vitest";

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

it("방장의 지난 걸음 가운데 전에 들은 것과 어긋나지 않는 수를 센다", () => {
  const steps = heard();
  const standing = (...events: string[]) => {
    steps.past(past(...events));
    return steps.standing;
  };
  expect(standing("first", "a", "b", "c", "d")).toBe(5);
  expect(standing("first", "a")).toBe(2);
  expect(standing("first", "a", "other", "c")).toBe(2);
});

it("화면으로 안 돌아간 자리도 남은 걸음 수로 센다", () => {
  const steps = heard();
  steps.past(past("first", "a", "b", "c", "d"));
  steps.returnedTo(3);
  expect([steps.kept, steps.standing]).toEqual([3, 3]);
});

it("다시 보낸 지난 걸음이 전과 달라도 다른 것으로 남는다", () => {
  const steps = heard();
  steps.past(past("first", "other"));
  expect(steps.repeats(["b"])).toBe(false);
  expect(steps.same).toBe(false);
});

it("걸음이 달라진 뒤에 놓친 걸음도 빠짐없이 처리한다", () => {
  const steps = heard();
  steps.past(past("first", "a"));
  for (const e of ["x", "y", "z"]) steps.repeats([e]);
  const all = past("first", "a", "x", "y", "z", "p", "q");
  expect(steps.past(all)).toEqual(past("p", "q"));
  expect(steps.past(all)).toEqual([]);
});

it("끊긴 사이 달라진 걸음은 달라진 데부터 한 번 처리한다", () => {
  const steps = heard();
  const all = past("first", "a", "x", "y", "z");
  expect(steps.past(all)).toEqual(past("x", "y", "z"));
  expect(steps.past(all)).toEqual([]);
});

it("달라진 뒤에 또 앞으로 돌아가면 그 뒤로 이어진 걸음은 놓친 것도 다시 처리한다", () => {
  const steps = heard();
  steps.past(past("first", "x", "y", "z"));
  steps.past(past("first", "x"));
  expect(steps.past(past("first", "x", "y", "z"))).toEqual(past("y", "z"));
});

describe("앞으로 돌아갔다", () => {
  it("이어 들은 걸음이 같으면 돌아가지 않았다", () => {
    const steps = heard();
    steps.past(past("first", "a", "b", "c", "d"));
    expect(steps.kept).toBeNull();
  });

  it("지난 걸음이 들은 것보다 적으면 거기까지가 그대로다", () => {
    const steps = heard();
    steps.past(past("first", "a", "b"));
    expect(steps.kept).toBe(3);
  });

  it("걸음 수가 같거나 많아도 달라진 걸음이 있으면 그 앞까지가 그대로다", () => {
    const steps = heard();
    steps.past(past("first", "x", "b", "c", "d"));
    expect(steps.kept).toBe(1);
  });

  it("여러 번 돌아갔으면 가장 앞자리로 남는다", () => {
    const steps = heard();
    steps.past(past("first", "a"));
    steps.repeats(["b"]);
    steps.repeats(["c"]);
    steps.past(past("first", "a", "b"));
    expect(steps.kept).toBe(2);
  });
});

it("첫 걸음은 첫 화면에 다른 꼴로 실려 와 견주지 않는다", () => {
  const steps = heard();
  steps.past(past("dealt", "a", "b", "c"));
  expect(steps.same).toBe(true);
});
