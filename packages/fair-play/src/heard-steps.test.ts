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

it("다시 알린 걸음이 전과 다르면 그 뒤로는 새 걸음도 처리하지 않는다", () => {
  const steps = heard();
  steps.past(past("first", "a"));
  expect(steps.repeats(["other"])).toBe(true);
  expect(steps.same).toBe(false);
  expect(steps.past(past("first", "a", "b", "c", "d"))).toEqual([]);
  expect(steps.repeats(["e"])).toBe(true);
  expect(steps.same).toBe(false);
});

it("견주지 않기로 한 칸만 다른 걸음은 같은 걸음이다", () => {
  const steps = new HeardSteps(
    (events) => (events as string[]).join()[0] ?? "",
  );
  steps.past(past("first", "a1"));
  steps.past(past("first", "a2"));
  expect(steps.same).toBe(true);
  steps.past(past("first", "b1"));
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

it("그 가운데 다시 이어지기 전에 이 기기가 들은 수를 따로 센다", () => {
  const steps = heard();
  steps.past(past("first", "a", "b", "c", "d"));
  expect([steps.standing, steps.confirmed]).toEqual([5, 4]);
  steps.past(past("first", "a"));
  expect([steps.standing, steps.confirmed]).toEqual([2, 2]);
  const reloaded = new HeardSteps();
  reloaded.past(past("first", "a"));
  expect([reloaded.standing, reloaded.confirmed]).toEqual([2, 0]);
});

it("다시 보낸 지난 걸음이 전과 다르면 하나도 처리하지 않는다", () => {
  const steps = heard();
  expect(steps.past(past("first", "a", "x", "y", "z"))).toEqual([]);
  expect(steps.same).toBe(false);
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

it.each([
  {
    name: "새로고침하기 전에 들은 걸음이 모두 그대로면 잃은 걸음이 없다",
    told: "abcd",
    lost: false,
  },
  {
    name: "그 가운데 마지막 걸음이 없으면 잃은 걸음이 있다",
    told: "ab",
    lost: true,
  },
  {
    name: "그 가운데 하나가 다르면 잃은 걸음이 있다",
    told: "abxd",
    lost: true,
  },
])("$name", ({ told, lost }) => {
  const steps = new HeardSteps();
  steps.restore(heard().printed, false);
  steps.past(past("first", ...told));
  expect(steps.lost).toBe(lost);
});

it("첫 걸음은 첫 화면에 다른 꼴로 실려 와 견주지 않는다", () => {
  const steps = heard();
  steps.past(past("dealt", "a", "b", "c"));
  expect(steps.same).toBe(true);
});

describe("방장이 한 연결에서 한 말끼리 어긋났다", () => {
  /** 한 연결에서 첫 화면과 a·b 걸음을 들은 뒤 */
  const linked = () => {
    const steps = new HeardSteps();
    for (const e of ["first", "a", "b"]) steps.repeats([e]);
    return steps;
  };

  it("알린 걸음을 빼거나 바꾸거나 차례를 바꿔 다시 보내면 어긋났다", () => {
    for (const again of [["b"], ["a", "x"], ["b", "a"]]) {
      const steps = linked();
      steps.past(past("first", ...again));
      expect(steps.rewritten).toBe(true);
    }
  });

  it("한 번 어긋났으면 그 뒤에 맞게 보내도 어긋났다", () => {
    const steps = linked();
    for (const again of ["x", "x"]) steps.past(past("first", again));
    expect(steps.rewritten).toBe(true);
  });

  it("내가 놓친 걸음이 더 있을 뿐이면 어긋나지 않았다", () => {
    const steps = linked();
    steps.past(past("first", "a", "missed", "b", "c"));
    expect(steps.rewritten).toBe(false);
  });

  it("다시 이어졌으면 그 앞에서 들은 것으로는 가르지 않는다", () => {
    const steps = linked();
    steps.relinked();
    steps.past(past("first", "x"));
    expect([steps.rewritten, steps.same]).toEqual([false, false]);
  });

  it("다시 받은 지난 걸음과 그 뒤에 들은 걸음도 다음에 견준다", () => {
    for (const again of [["b"], ["a"]]) {
      const steps = new HeardSteps();
      steps.past(past("first", "a"));
      steps.repeats(["b"]);
      steps.past(past("first", ...again));
      expect(steps.rewritten).toBe(true);
    }
  });
});
