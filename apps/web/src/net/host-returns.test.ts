// @vitest-environment node
import { describe, expect, it } from "vitest";

import { firstUnmatched, sentInLog } from "./host-returns";

describe("sentInLog: 보낸 행동과 기록 속 내 행동", () => {
  const sent = ["a", "b", "c", "d"];
  /** 둘째와 셋째는 돌아온 방장에게 없을 수 있다 */
  const mayLack = (i: number) => i === 1 || i === 2;

  it.each([
    ["모두 있다", ["a", "b", "c", "d"], true],
    ["없을 수 있는 것이 모두 없다", ["a", "d"], true],
    ["없을 수 있는 것 하나만 없다", ["a", "c", "d"], true],
    ["남아 있어야 할 것이 없다", ["a", "b", "c"], false],
    ["보내지 않은 것이 있다", ["a", "x", "d"], false],
    ["차례가 다르다", ["a", "c", "b", "d"], false],
  ])("%s", (_name, logged, same) => {
    expect(sentInLog(sent, logged, mayLack)).toBe(same);
  });

  it("없을 수 있는 것과 같은 행동을 그 뒤에 다시 보냈으면 하나만 있어도 된다", () => {
    expect(sentInLog(["a", "a"], ["a"], (i) => i === 0)).toBe(true);
  });
});

describe("firstUnmatched: 받은 화면과 다시 돌린 화면", () => {
  it("차례대로 모두 있으면 null이다", () => {
    expect(firstUnmatched(["1", "3"], ["1", "2", "3"])).toBeNull();
  });

  it("차례가 바뀐 화면의 자리를 돌려준다", () => {
    expect(firstUnmatched(["1", "3", "2"], ["1", "2", "3"])).toBe(2);
  });

  // 1·2·3을 본 뒤 방장이 1로 돌아와 4로 나아갔다
  const back = { kept: 1, seen: 3 };

  it("돌아온 방장의 화면은 그대로 남은 화면부터 이어진다", () => {
    expect(firstUnmatched(["1", "2", "3", "4"], ["1", "4"], [back])).toBeNull();
  });

  it("돌아간 뒤에 전과 같은 화면을 지나도 그대로 남은 화면부터 찾는다", () => {
    const replayed = ["1", "4", "2", "3"];
    expect(firstUnmatched(["1", "2", "3", "4"], replayed, [back])).toBeNull();
  });

  it.each([
    ["그대로 남은 화면", ["0", "2", "3", "4"], 0],
    ["돌아온 뒤의 화면", ["1", "2", "3", "5"], 3],
  ])("%s이 기록에 없으면 그 자리를 돌려준다", (_name, seen, at) => {
    expect(firstUnmatched(seen, ["1", "4"], [back])).toBe(at);
  });

  it("거듭 돌아온 방장은 마지막으로 돌아온 화면부터 이어진다", () => {
    const seen = ["1", "2", "3", "4", "5"];
    const returns = [back, { kept: 1, seen: 4 }];
    expect(firstUnmatched(seen, ["1", "5"], returns)).toBeNull();
  });

  it("새 화면을 보이기 전에 거듭 돌아왔으면 나중에 돌아온 화면부터 이어진다", () => {
    const returns = [{ kept: 2, seen: 3 }, back];
    const replayed = ["1", "4", "2"];
    expect(firstUnmatched(["1", "2", "3", "4"], replayed, returns)).toBeNull();
  });
});
