// @vitest-environment jsdom
import {
  presetRules,
  type RulePresetId,
  type RuleSet,
} from "@game/mighty-engine";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { RuleEditor } from "./RuleEditor";

afterEach(cleanup);

/** `preset`에서 인원을 차례로 고르고 적용한 규칙 */
function applyAfter(preset: RulePresetId, ...players: number[]): RuleSet {
  const onApply = vi.fn<(rules: RuleSet) => void>();
  render(
    <RuleEditor
      initial={presetRules(preset)}
      onApply={onApply}
      onClose={() => {}}
    />,
  );
  const select = screen
    .getAllByRole("combobox")
    .find((box) => within(box).queryByRole("option", { name: "2명" }));
  if (!select) throw new Error("인원 칸이 없다");
  for (const n of players)
    fireEvent.change(select, { target: { value: `${n}` } });
  fireEvent.click(screen.getByRole("button", { name: "이 규칙으로" }));
  const applied = onApply.mock.calls[0]?.[0];
  if (!applied) throw new Error("적용하지 않았다");
  return applied;
}

describe("옵션 화면에서 인원 바꾸기", () => {
  it("둘로 바꾸면 최소 공약이 이길 턴 수(7)가 된다", () => {
    expect(applyAfter("standard5", 2)).toEqual({
      ...presetRules("standard5"),
      playerCount: 2,
      minGoal: 7,
    });
  });

  it("둘에서 바꾸면 그 인원 표준 규칙의 최소 공약이 된다", () => {
    expect(applyAfter("standard2", 4)).toEqual({
      ...presetRules("standard2"),
      playerCount: 4,
      minGoal: 14,
    });
  });

  it("세 명부터는 고른 최소 공약을 그대로 둔다", () => {
    expect(applyAfter("standard4", 3, 6).minGoal).toBe(14);
  });
});
