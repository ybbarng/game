// @vitest-environment node
// 고스톱 배우기 글과 규칙 화면 글이 엔진 동작(싹쓸이 예외, 폭탄 뒤 뒤집기)과 같은 말을 하는지 본다.
import {
  createGostopScenario,
  type GameEvent,
  type GostopScenarioOptions,
  type GostopState,
  MATGO_RULES,
  step,
} from "@game/gostop-engine";
import { describe, expect, it } from "vitest";

import { GOSTOP_RULE_ITEMS } from "./rules-screen";
import { GOSTOP_LESSONS } from "./tutorial";

function lessonBody(title: string): string {
  for (const lesson of GOSTOP_LESSONS)
    for (const s of lesson.steps)
      if (s.kind === "explain" && s.title === title) return s.body.join("\n");
  throw new Error(`설명 쪽 「${title}」이 없다`);
}

function ruleItem(name: string): string {
  const item = GOSTOP_RULE_ITEMS.find(([term]) => term === name);
  if (!item) throw new Error(`규칙 항목 「${name}」이 없다`);
  return item[1];
}

function scene(o: Omit<GostopScenarioOptions, "rules">): GostopState {
  return createGostopScenario({ rules: { ...MATGO_RULES, rounds: 1 }, ...o });
}

function play(state: GostopState, card: string) {
  const r = step(state, 0, { type: "play", card });
  if (!r.ok) throw new Error(r.error);
  return r;
}

const specials = (events: GameEvent[]) =>
  events.flatMap((e) => (e.type === "special" ? [e.kind] : []));

describe("싹쓸이: 판의 마지막 차례에 쓸면 피를 받지 않는다", () => {
  it("엔진: 판 중간에 쓸면 피를 받고, 마지막 차례에 쓸면 받지 않는다", () => {
    const middle = play(
      scene({
        hands: [
          ["01g", "06p"],
          ["10p", "11p"],
        ],
        floor: ["01p", "03q"],
        deck: ["03p", "12r", "12a", "09p"],
        captured: [[], ["08p"]],
      }),
      "01g",
    );
    expect(specials(middle.events)).toEqual(["sweep"]);
    expect(middle.state.captured[1]).toEqual([]);

    const last = play(
      scene({
        hands: [["01g"], []],
        floor: ["01p", "03q"],
        deck: ["03p"],
        captured: [[], ["08p"]],
      }),
      "01g",
    );
    expect(last.state.floor).toEqual([]);
    expect(specials(last.events)).toEqual([]);
    expect(last.state.captured[1]).toEqual(["08p"]);
  });

  it.each([
    ["배우기 「따닥과 싹쓸이」", () => lessonBody("따닥과 싹쓸이")],
    ["규칙 화면 「상대 피 가져오기」", () => ruleItem("상대 피 가져오기")],
  ])("%s 글도 이 예외를 말한다", (_where, text) => {
    expect(text()).toMatch(/싹쓸이[^\n]*판의 마지막 차례에 쓸면 [^.]*않아요\./);
  });
});

describe("폭탄: 다음 두 차례는 더미만 뒤집는다", () => {
  it("엔진: 폭탄 뒤 그 자리가 내지 않고 뒤집을 차례가 둘 남는다", () => {
    const r = step(
      scene({
        hands: [
          ["02p", "02q", "02r", "05p"],
          ["10p", "10q", "11p", "11q"],
        ],
        floor: ["02a", "07p"],
        deck: ["09p", "12r", "12a", "09q", "06p", "06q"],
      }),
      0,
      { type: "bomb", month: 2 },
    );
    if (!r.ok) throw new Error(r.error);
    expect(r.state.flipOwed[0]).toBe(2);
  });

  it.each([
    ["배우기 「흔들기·폭탄·총통」", () => lessonBody("흔들기·폭탄·총통")],
    ["규칙 화면 「흔들기·폭탄·총통」", () => ruleItem("흔들기·폭탄·총통")],
  ])("%s 글도 다음 두 차례를 말한다", (_where, text) => {
    expect(text()).toContain("다음 두 차례");
  });
});
