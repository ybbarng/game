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

describe("화면 읽기 도구에 들리는 옵션 이름", () => {
  const open = (preset: RulePresetId = "standard5") =>
    render(
      <RuleEditor
        initial={presetRules(preset)}
        onApply={() => {}}
        onClose={() => {}}
      />,
    );

  it("카드를 고르는 단추는 어느 옵션의 카드인지와 풀이를 함께 알린다", () => {
    open();
    const names = screen
      .getAllByRole("button", { expanded: false })
      .map((b) => b.getAttribute("aria-label"));
    expect(names).toEqual([
      "마이티: ♠A",
      "기루다가 마이티 무늬일 때: ◆A",
      "조커콜: ♣3",
      "기루다가 조커콜 무늬일 때: ♠3",
    ]);
    expect(
      screen.getByRole("button", {
        name: "기루다가 조커콜 무늬일 때: ♠3",
        description:
          "기루다가 조커콜 카드와 같은 무늬면 이 카드가 조커콜 카드가 돼요.",
      }),
    ).toBeTruthy();
  });

  it("카드를 고르는 칸이 펼쳐졌는지와, 지금 고른 무늬와 숫자를 알린다", () => {
    open();
    const mighty = () => screen.getByRole("button", { name: /^마이티: / });
    fireEvent.click(mighty());
    expect(mighty().getAttribute("aria-expanded")).toBe("true");
    const chosen = () =>
      screen
        .getAllByRole("button", { pressed: true })
        .map((b) => b.textContent);
    expect(chosen()).toEqual(["♠", "A"]);
    fireEvent.click(screen.getByRole("button", { name: "K" }));
    expect(chosen()).toEqual(["♠", "K"]);
    expect(mighty().getAttribute("aria-label")).toBe("마이티: ♠K");
    fireEvent.click(mighty());
    expect(mighty().getAttribute("aria-expanded")).toBe("false");
  });

  it("인원, 최소 공약, 하나만 고르는 묶음도 이름이 있다", () => {
    open("standard2");
    expect(screen.getByRole("combobox", { name: "인원" })).toBeTruthy();
    expect(screen.getByRole("spinbutton", { name: "최소 공약" })).toBeTruthy();
    const groups = screen.getAllByRole("radiogroup");
    expect(groups.map((g) => g.getAttribute("aria-label"))).toEqual(
      expect.arrayContaining([
        "여당이 이겼을 때 점수",
        "야당이 이겼을 때 점수",
      ]),
    );
    // 묶음마다 하나씩만 켜져 있다
    for (const group of groups)
      expect(
        within(group).getAllByRole("radio", { checked: true }),
      ).toHaveLength(1);
  });
});
