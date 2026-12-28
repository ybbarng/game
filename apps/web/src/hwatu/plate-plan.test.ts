// @vitest-environment node
import { describe, expect, it } from "vitest";

import {
  type CapturedGroup,
  capturedFit,
  type PlateText,
  platePlan,
  textWidth,
} from "./plate-plan";

/** 광·열끗·띠·피 장수를 먹은 패 묶음으로 */
const groupsOf = (sizes: readonly number[]): CapturedGroup[] =>
  ["광", "열끗", "띠", "피"].map((key, i) => ({
    cards: sizes[i] ?? 0,
    label: `${key} ${sizes[i] ?? 0}`,
  }));

/** `capturedFit`대로 놓았을 때의 폭. 빈 묶음은 카드 한 장 자리를 쓰고, 글이 카드보다 넓으면 글만큼 넓다 */
function usedWidth(fit: number, width: number, sizes: readonly number[]) {
  const c = capturedFit(fit, width, groupsOf(sizes));
  return groupsOf(sizes).reduce(
    (sum, g, i) =>
      sum +
      Math.max(
        textWidth(
          c.tight ? g.label.replace(" ", "") : g.label,
          c.tight ? 9 : 10,
        ),
        c.width + Math.max(0, g.cards - 1) * (c.steps[i] as number),
      ),
    3 * c.gap,
  );
}

describe("먹은 패 네 묶음", () => {
  // 안쪽 폭: 넷이 하는 320px 휴대폰 82, 셋이 하는 320px 112, 둘이 하는 휴대폰 286
  it.each([82, 105, 112, 147, 286])(
    "%ipx 안에 어느 묶음이 비어도 들어간다",
    (fit) => {
      for (const sizes of [
        [0, 0, 0, 0],
        [0, 1, 1, 3],
        [0, 0, 0, 4],
        [2, 0, 0, 9],
        [1, 3, 3, 5],
        [3, 5, 5, 11],
      ])
        expect(usedWidth(fit, 20, sizes), sizes.join("·")).toBeLessThanOrEqual(
          fit,
        );
    },
  );

  it("넉넉하면 카드를 줄이지 않고 겹치지 않게 놓는다", () => {
    const { steps, ...rest } = capturedFit(286, 20, groupsOf([1, 2, 2, 3]));
    expect(rest).toEqual({ tight: false, gap: 8, width: 20 });
    for (const step of steps) expect(step).toBeGreaterThan(20);
  });

  it("이름 아래 폭이 아무리 남아도 카드를 떼어 놓지는 않는다", () => {
    // 가장 좁은 칸은 카드가 10px이라 「열끗2」의 글이 두 장보다 넓다
    const { steps, width } = capturedFit(82, 20, groupsOf([3, 2, 6, 9]));
    expect(width).toBe(10);
    expect(steps[1]).toBe(11);
  });

  it("모자라면 겹치되, 이름이 카드보다 넓은 묶음은 이름 아래 남는 폭까지 벌린다", () => {
    // 피가 많아 고르게 벌리면 3px뿐이라 더 벌릴 폭이 없지만 「열끗2」는 글이 카드보다 넓다
    const c = capturedFit(129, 20, groupsOf([1, 2, 1, 12]));
    expect(c.tight).toBe(true);
    expect(c.steps[3]).toBe(3);
    expect(c.width + (c.steps[1] as number)).toBeCloseTo(textWidth("열끗2", 9));
  });
});

describe("자리 판 글을 몇 줄로 나누나", () => {
  const gostop = (over: Partial<PlateText> = {}): PlateText => ({
    name: "하늘빛",
    dealer: true,
    marks: ["3고", "흔들 1", "뻑 1"],
    count: 10,
    lead: "30점",
    score: "합 −99",
    revealed: 3,
    ...over,
  });

  it("PC의 셋이 하는 고스톱(384px)은 표시가 가장 많아도 흔든 패까지 한 줄이다", () => {
    expect(platePlan(384, gostop())).toMatchObject({ rows: 1, hang: false });
  });

  it("눕힌 휴대폰(251px)은 표시가 적으면 한 줄이고, 들지 않을 때만 두 줄이다", () => {
    expect(platePlan(251, gostop({ marks: [], revealed: 0 })).rows).toBe(1);
    expect(platePlan(251, gostop()).rows).toBe(2);
  });

  it("글은 드는데 흔든 패만 넘치면 한 줄을 지키고 흔든 패를 판 아래에 놓는다", () => {
    expect(platePlan(251, gostop({ marks: ["흔들 1"] }))).toMatchObject({
      rows: 1,
      hang: true,
    });
  });

  it("민화투 내 판은 약 셋이 한 줄에 들면 나누지 않는다", () => {
    const mine = { name: "나", dealer: false, score: "65점" };
    const marks = ["초약", "풍약", "비약"];
    expect(platePlan(208, { ...mine, marks })).toMatchObject({
      rows: 1,
      first: marks,
    });
  });

  it("두 줄이면 표시를 한 줄에 모은다", () => {
    const text = { name: "하늘빛", dealer: true, count: 10, score: "65점" };
    const marks = ["초약", "풍약"];
    expect(platePlan(148, { ...text, marks })).toMatchObject({
      rows: 2,
      first: marks,
      second: [],
    });
  });

  // 자리 판 폭: 320px에 넷 97, 셋 126, 390px에 넷 119, 셋 155
  it.each([
    [97, { name: "하늘빛", dealer: true, count: 10, score: "240점" }],
    [97, { name: "하늘빛", dealer: true, count: 6, score: "900점" }],
    [126, { ...gostop({ marks: [] }), score: "합 −999" }],
  ])(
    "%ipx 판에도 세 글자 이름과 「선」, 가장 긴 점수가 두 줄에 든다",
    (width, text) => {
      expect(platePlan(width, { marks: [], ...text }).rows).toBe(2);
    },
  );

  it("가장 좁은 판에서 두 줄에 들지 않으면 표시를 셋째 줄에 둔다", () => {
    expect(platePlan(126, gostop())).toMatchObject({
      rows: 3,
      third: ["3고", "흔들 1", "뻑 1"],
      hang: true,
    });
  });

  it("끊긴 자리의 표시가 셋째 줄을 넘치면 「연결 끊김」을 「끊김」으로 줄인다", () => {
    const marks = ["연결 끊김", "3고", "흔들 1", "뻑 1"];
    expect(platePlan(126, gostop({ marks })).third).toEqual([
      "끊김",
      "3고",
      "흔들 1",
      "뻑 1",
    ]);
  });

  it("줄여도 넘치면 「끊김」을 장수 옆에 둔다", () => {
    const text = { name: "하늘빛", dealer: true, count: 3, score: "65점" };
    const marks = ["연결 끊김", "초약", "풍약", "비약"];
    expect(platePlan(97, { ...text, marks })).toMatchObject({
      rows: 3,
      second: ["끊김"],
      third: ["초약", "풍약", "비약"],
    });
  });
});
