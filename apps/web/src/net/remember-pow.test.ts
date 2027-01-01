import { prepareGroup } from "@game/fair-play";
import { afterEach, describe, expect, it } from "vitest";
import { forgetPow, rememberedPows, rememberPow } from "./remember-pow-fixture";

const r255 = await prepareGroup("r255");

/** 부른 밑·지수를 적는 군. 답은 진짜 군의 것에 `shift`를 더한 값이라 군마다 다르다 */
function countingGroup(shift: bigint) {
  const calls: [bigint, bigint][] = [];
  const group = {
    ...r255,
    pow: (x: bigint, e: bigint) => {
      calls.push([x, e]);
      return r255.pow(x, e) + shift;
    },
  };
  return { group, calls };
}

describe("거듭제곱 기억(시험 틀)", () => {
  afterEach(forgetPow);

  const g = r255.generator;
  const h = r255.encodeIndex(3);

  it("밑과 지수가 모두 같을 때만 기억한 답을 주고, 답은 진짜 계산과 같다", () => {
    const { group, calls } = countingGroup(0n);
    rememberPow(group);
    const pairs: [bigint, bigint][] = [
      [g, 5n],
      [g, 6n],
      [h, 5n],
      [h, 6n],
      // 밑과 지수를 이어 적으면 같은 글자가 되는 짝
      [h, 65n],
    ];
    for (let again = 0; again < 2; again++)
      for (const [x, e] of pairs) expect(group.pow(x, e)).toBe(r255.pow(x, e));
    expect(calls).toEqual(pairs);
    expect(rememberedPows()).toBe(pairs.length);
  });

  it("군이 다르면 따로 기억한다", () => {
    const one = countingGroup(0n);
    const two = countingGroup(1n);
    rememberPow(one.group);
    rememberPow(two.group);
    expect(one.group.pow(h, 5n)).toBe(r255.pow(h, 5n));
    expect(two.group.pow(h, 5n)).toBe(r255.pow(h, 5n) + 1n);
    expect(two.calls).toHaveLength(1);
  });

  it("두 번 걸어도 한 겹이고, 되돌리면 진짜 계산을 다시 부른다", () => {
    const { group, calls } = countingGroup(0n);
    const real = group.pow;
    rememberPow(group);
    rememberPow(group);
    group.pow(h, 5n);
    group.pow(h, 5n);
    expect(calls).toHaveLength(1);
    forgetPow();
    expect(group.pow).toBe(real);
    expect(rememberedPows()).toBe(0);
  });
});
