// @vitest-environment node
// 고스톱 배우기 글과 규칙 화면 글이 엔진 동작(싹쓸이 예외, 폭탄 뒤 뒤집기, 3명 독박)과 같은 말을 하는지 본다.
import {
  type Action,
  createGostopScenario,
  decisionFor,
  type GameEvent,
  GOSTOP3_RULES,
  type GostopScenarioOptions,
  type GostopState,
  MATGO_RULES,
  settlementFor,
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

describe("폭탄: 더미만 뒤집는 차례를 두 번 쓸 수 있고, 언제 쓸지는 고른다", () => {
  function act(state: GostopState, seat: number, action: Action) {
    const r = step(state, seat, action);
    if (!r.ok) throw new Error(r.error);
    return r.state;
  }

  /** 0번이 2월로 폭탄을 하고, 1번이 한 장 낸 뒤 다시 0번 차례 */
  function afterBomb(): GostopState {
    const bombed = act(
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
    return act(bombed, 1, { type: "play", card: "10p" });
  }

  it("엔진: 폭탄 다음 차례에 카드를 내도 되고, 더미만 뒤집어도 된다", () => {
    const s = afterBomb();
    expect(s.turn).toBe(0);
    expect(decisionFor(s, 0)).toMatchObject({ kind: "play", flip: true });

    const played = act(s, 0, { type: "play", card: "05p" });
    expect(played.hands[0]).toEqual([]);
    expect(played.flipOwed[0]).toBe(2);

    const flipped = act(s, 0, { type: "flip" });
    expect(flipped.hands[0]).toEqual(["05p"]);
    expect(flipped.flipOwed[0]).toBe(1);
  });

  it.each([
    ["배우기 「흔들기·폭탄·총통」", () => lessonBody("흔들기·폭탄·총통")],
    ["규칙 화면 「흔들기·폭탄·총통」", () => ruleItem("흔들기·폭탄·총통")],
  ])("%s 글도 두 번 생기고 언제 쓸지만 고른다고 말한다", (_where, text) => {
    expect(text()).toContain("더미만 뒤집는 차례가 두 번 생겨요");
    expect(text()).toMatch(/그 두 번을 언제 쓸지는 (내가|그 사람이) 골라요\./);
    expect(text()).not.toContain("다음 두 차례");
    expect(text()).not.toContain("쓸 수 있어요");
  });
});

describe("3명 독박: 진 두 사람이 모두 고를 불렀으면 나중에 부른 사람이 낸다", () => {
  /** 0번이 광 셋으로 이기는 3명 판에서 `order` 차례대로 고를 부른 뒤 0번이 스톱한 정산의 내는 사람 */
  function payerAfterGos(order: number[]): number | null {
    let s = createGostopScenario({
      rules: { ...GOSTOP3_RULES, rounds: 1 },
      hands: [["05p"], ["06p"], ["07p"]],
      floor: [],
      deck: [],
      captured: [["01g", "03g", "08g"], ["01r"], []],
    });
    for (const seat of order) {
      const r = step({ ...s, turn: seat, stage: "goStop" }, seat, {
        type: "go",
      });
      if (!r.ok) throw new Error(r.error);
      s = r.state;
    }
    return settlementFor(s, 0).payer;
  }

  it("엔진: 이긴 사람이 마지막 고를 불러도 진 두 사람 가운데 나중에 부른 쪽이 낸다(자리 번호와 상관없다)", () => {
    expect(payerAfterGos([1, 2, 0])).toBe(2);
    expect(payerAfterGos([2, 1, 0])).toBe(1);
  });

  it.each([
    ["배우기 「피박·광박·멍박·고박」", () => lessonBody("피박·광박·멍박·고박")],
    ["규칙 화면 「박」", () => ruleItem("박")],
  ])("%s 글도 나중에 고를 부른 사람이 낸다고 말한다", (_where, text) => {
    expect(text()).toMatch(
      /진 두 사람이 모두 고를 불렀으면 [^.]*나중에 (고를 )?부른 사람이 내요\./,
    );
  });
});
