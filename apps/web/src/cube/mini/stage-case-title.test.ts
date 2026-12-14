import { describe, expect, it } from "vitest";

import { DrillSession } from "../practice/drill";
import { CUBIE_STAGES } from "../practice/size-stages";
import { drillTitle } from "./practice";
import { stageCaseTitle } from "./stage-case-title";

/** 글 안에 낱말이 나온 횟수 */
const count = (text: string, word: string): number =>
  text.split(word).length - 1;

describe("공식 연습 머리 「단계 · 상황」", () => {
  it("모든 단계·상황에서 머리에 단계 이름이 한 번만 나온다(「F2L · F2L 35 …」 같은 되풀이가 없다)", () => {
    const twice = CUBIE_STAGES.flatMap((s) =>
      s.cases
        .map((c) => stageCaseTitle(s.title, c.name))
        .filter((t) => count(t, s.title) !== 1),
    );
    expect(twice).toEqual([]);
  });

  it("상황 이름이 단계 이름으로 시작하는 F2L·OLL은 상황 이름만 쓴다", () => {
    const d = DrillSession.open("f2l", "f2l-1", 5) as DrillSession;
    expect(d.case.name.startsWith("F2L ")).toBe(true);
    expect(drillTitle(d)).toBe(d.case.name);
    expect(stageCaseTitle("OLL", "OLL 1 점·옆줄 둘")).toBe("OLL 1 점·옆줄 둘");
  });

  it("상황 이름 괄호 풀이에 단계 이름이 있으면(패리티) 상황 이름만 쓴다", () => {
    expect(
      stageCaseTitle("패리티", "토끼이빨(OLL 패리티, 엣지 하나 뒤집기)"),
    ).toBe("토끼이빨(OLL 패리티, 엣지 하나 뒤집기)");
  });

  it("상황 이름에 단계 이름이 없으면 「단계 · 상황」(「·」 앞은 줄바꿈 없는 빈칸)", () => {
    expect(stageCaseTitle("PLL", "T 퍼뮤")).toBe("PLL\xa0· T 퍼뮤");
    expect(stageCaseTitle("2단계 OLL", "엣지: 가로줄")).toBe(
      "2단계 OLL\xa0· 엣지: 가로줄",
    );
  });

  it("단계 이름이 상황 이름 낱말의 일부일 뿐이면(빈칸 없이 이어짐) 그대로 「단계 · 상황」", () => {
    expect(stageCaseTitle("OLL", "OLLCP 1")).toBe("OLL\xa0· OLLCP 1");
    expect(stageCaseTitle("십자", "노란십자 만들기")).toBe(
      "십자\xa0· 노란십자 만들기",
    );
  });
});
