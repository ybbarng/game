import { describe, expect, it } from "vitest";

import { OLL_CASES } from "./algs-oll";
import { PLL_CASES } from "./algs-pll";
import { parseTrainTarget, targetLabel, trainHref } from "./train-target";

const pll = (search: string) => parseTrainTarget(search, PLL_CASES, "pll");

describe("공식 연습 주소 인자", () => {
  it("인자가 없으면 묶음 전부, 확인 아님", () => {
    expect(pll("?set=pll")).toEqual({ cases: null, groups: [], check: false });
  });

  it("case는 그 경우만(여럿은 쉼표, 자료 차례로)", () => {
    expect(pll("?set=pll&case=pll-t").cases).toEqual(["pll-t"]);
    expect(pll("?set=pll&case=pll-y,pll-t").cases).toEqual(["pll-t", "pll-y"]);
  });

  it("모르는 경우·다른 묶음의 경우는 버리고, 남는 것이 없으면 전부", () => {
    expect(pll("?set=pll&case=pll-t,pll-zz").cases).toEqual(["pll-t"]);
    expect(pll("?set=pll&case=oll-21").cases).toBeNull();
  });

  it("group은 전체 OLL·PLL 묶음 강 키(경우 차례는 자료 차례)", () => {
    expect(pll("?set=pll&group=pll-adjacent").cases).toEqual([
      "pll-t",
      "pll-f",
      "pll-ja",
      "pll-jb",
      "pll-ra",
      "pll-rb",
    ]);
    const tscw = parseTrainTarget(
      "?set=oll&group=oll-tscw",
      OLL_CASES,
      "oll",
    ).cases;
    expect(tscw).toHaveLength(8);
    expect(tscw).toContain("oll-33");
    expect(tscw).toContain("oll-5");
  });

  it("group은 자료의 모양 묶음 값도 받고, 쉼표로 여럿을 합친다", () => {
    expect(pll("?set=pll&group=corners").cases).toEqual([
      "pll-aa",
      "pll-ab",
      "pll-e",
    ]);
    expect(pll("?set=pll&group=corners,edges").cases).toHaveLength(7);
  });

  it("다른 묶음의 강 키·모르는 묶음은 버린다", () => {
    expect(pll("?set=pll&group=oll-dot")).toEqual({
      cases: null,
      groups: [],
      check: false,
    });
  });

  it("case와 group이 함께 오면 case가 먼저", () => {
    expect(pll("?set=pll&case=pll-e&group=pll-adjacent").cases).toEqual([
      "pll-e",
    ]);
  });

  it("mode=check는 다 익혔는지 확인", () => {
    expect(pll("?set=pll&group=pll-g&mode=check").check).toBe(true);
    expect(pll("?set=pll&mode=see").check).toBe(false);
  });

  it("이름표: 경우 하나는 그 이름, 묶음은 묶음 이름, 여럿은 수, 전부는 없음", () => {
    expect(targetLabel(pll("?set=pll&case=pll-t"), PLL_CASES, "pll")).toBe(
      "T 퍼뮤",
    );
    expect(
      targetLabel(pll("?set=pll&group=pll-corners"), PLL_CASES, "pll"),
    ).toBe("코너 블럭만 바꿈");
    expect(
      targetLabel(pll("?set=pll&case=pll-t,pll-y"), PLL_CASES, "pll"),
    ).toBe("경우 2개");
    expect(targetLabel(pll("?set=pll"), PLL_CASES, "pll")).toBeNull();
  });

  it("주소 만들기와 읽기가 맞물린다", () => {
    expect(trainHref({ set: "pll", cases: ["pll-t"] })).toBe(
      "/cube/train?set=pll&case=pll-t",
    );
    expect(trainHref({ set: "oll", group: "oll-dot", check: true })).toBe(
      "/cube/train?set=oll&group=oll-dot&mode=check",
    );
    expect(trainHref({ set: "pll", cases: ["pll-t", "pll-y"] })).toBe(
      "/cube/train?set=pll&case=pll-t,pll-y",
    );
    const href = trainHref({ set: "pll", group: "pll-g", check: true });
    const t = pll(href.slice(href.indexOf("?")));
    expect(t.check).toBe(true);
    expect(t.cases).toEqual(["pll-ga", "pll-gb", "pll-gc", "pll-gd"]);
  });
});
