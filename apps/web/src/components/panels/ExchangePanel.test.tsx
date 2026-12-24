// @vitest-environment jsdom
// 공약 바꾸기 안내가 엔진이 허락하는 공약(단추)과 같은 말을 하는지 본다. 규칙 묶음마다 올려야 하는 만큼과 가장 높은 공약이 다르다.
import {
  createScenario,
  decisionFor,
  type Goal,
  isValidGoalChange,
  type Kiruda,
  presetRules,
  RULE_PRESETS,
  type RulePresetId,
} from "@game/mighty-engine";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { goalChangeHint } from "@/game/goal-change-hint";

import { ExchangePanel } from "./ExchangePanel";

afterEach(cleanup);

/** 그 공약으로 당선된 주공이 바닥 카드를 받은 뒤의 결정 */
function exchangeAt(id: RulePresetId, goal: Goal) {
  const rules = presetRules(id);
  const decision = decisionFor(
    createScenario({
      rules,
      phase: "exchange",
      declarer: 0,
      goal,
      hands: Array.from({ length: rules.playerCount }, () => []),
    }),
    0,
  );
  if (decision?.kind !== "exchange") throw new Error("교환 차례가 아니다");
  return decision;
}
const hintAt = (id: RulePresetId, kiruda: Kiruda, score: number) => {
  const { electedGoal, goals } = exchangeAt(id, { kiruda, score });
  return goalChangeHint(electedGoal, goals);
};

describe("공약 바꾸기 안내", () => {
  it.each<[RulePresetId, Kiruda, number, string]>([
    [
      "standard5",
      "S",
      15,
      "기루다를 바꾸려면 공약을 17 이상으로 올려야 해요. 같은 기루다면 그대로 두거나 올릴 수 있어요.",
    ],
    [
      "standard5",
      "NT",
      19,
      "기루다를 바꾸려면 공약을 20으로 올려야 해요. 같은 기루다면 그대로 두거나 올릴 수 있어요.",
    ],
    [
      "standard5",
      "H",
      20,
      "가장 높은 20 공약이라 숫자는 그대로 두고 기루다만 바꿀 수 있어요.",
    ],
    // 노기루다로 바꿀 때 1 덜 올리고, 25까지 부를 수 있는 규칙
    [
      "daegu5",
      "S",
      15,
      "기루다를 바꾸려면 공약을 17 이상으로 올려야 해요. 노기루다로는 16부터 바꿀 수 있어요. 같은 기루다면 그대로 두거나 올릴 수 있어요.",
    ],
  ])("%s %s%i", (id, kiruda, score, text) => {
    expect(hintAt(id, kiruda, score)).toBe(text);
  });

  it("어느 규칙·공약에서도 말한 수가 엔진이 허락하는 가장 낮은 공약이다", () => {
    let checked = 0;
    for (const { id, rules } of RULE_PRESETS)
      for (const kiruda of ["H", "NT"] as const)
        for (let score = rules.minGoal; score <= 25; score++) {
          const now: Goal = { kiruda, score };
          const lowest = (to: Kiruda) =>
            Array.from({ length: 26 }, (_, n) => n).find((n) =>
              isValidGoalChange(rules, now, { kiruda: to, score: n }),
            );
          const suit = lowest("S");
          // 이 규칙에서 부를 수 없는 공약
          if (suit === undefined || lowest(kiruda) === undefined) continue;
          const text = hintAt(id as RulePresetId, kiruda, score);
          checked++;
          if (suit === score) {
            expect(text, `${id} ${score}`).toContain(`가장 높은 ${score} 공약`);
            continue;
          }
          expect(text, `${id} ${score}`).toMatch(
            new RegExp(`공약을 ${suit}( 이상으로|으로|로) 올려야`),
          );
          const noKiruda = kiruda === "NT" ? suit : lowest("NT");
          if (noKiruda === suit) expect(text).not.toContain("노기루다로는");
          else expect(text).toContain(`노기루다로는 ${noKiruda}부터`);
        }
    expect(checked).toBeGreaterThan(RULE_PRESETS.length);
  });

  it("공약이 20이면 숫자를 올리지 않고 다른 기루다 단추를 누를 수 있다", () => {
    const { container } = render(
      <ExchangePanel
        playerCount={5}
        decision={exchangeAt("standard5", { kiruda: "S", score: 20 })}
        discards={[]}
        onSubmit={() => {}}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /^공약 바꾸기/ }));
    expect(container.textContent).toContain(
      "숫자는 그대로 두고 기루다만 바꿀 수 있어요.",
    );
    const heart = container.querySelectorAll<HTMLButtonElement>(
      "button[data-choice]:not([disabled])",
    );
    expect(heart).toHaveLength(5);
    fireEvent.click(screen.getByTitle("하트"));
    expect(container.querySelector(".panel-number")?.textContent).toBe("20");
    expect(screen.getByRole("button", { name: /확정$/ }).textContent).toContain(
      "♥20",
    );
  });
});
