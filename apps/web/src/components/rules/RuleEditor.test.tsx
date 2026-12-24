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
import { BOOL_GROUPS } from "./rule-fields";

afterEach(cleanup);

/** `from`에서 인원을 차례로 고르고 적용한 규칙 */
function applyAfter(
  from: RulePresetId | RuleSet,
  ...players: number[]
): RuleSet {
  const onApply = vi.fn<(rules: RuleSet) => void>();
  render(
    <RuleEditor
      initial={typeof from === "string" ? presetRules(from) : from}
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
  it("둘로 바꾸면 최소 공약이 이길 턴 수(7)가 되고, 프렌드 제도와 묻은 점수 카드가 꺼진다", () => {
    // 신촌 5마는 둘 다 켜져 있다
    expect(applyAfter("sinchon5", 2)).toEqual({
      ...presetRules("sinchon5"),
      playerCount: 2,
      minGoal: 7,
      friend: false,
      discardedPointsToOpposition: false,
    });
  });

  it("둘에서 바꾸면 최소 공약과 프렌드 제도가 그 인원 표준 규칙과 같아진다", () => {
    expect(applyAfter("standard2", 4)).toEqual({
      ...presetRules("standard2"),
      playerCount: 4,
      minGoal: 14,
      friend: true,
    });
    cleanup();
    expect(applyAfter("standard2", 3).friend).toBe(false);
  });

  it("둘로 바꿨다가 되돌리면 앞서 고른 값이 그대로 남는다", () => {
    // 신촌 5마는 묻은 점수 카드를, 고친 규칙은 프렌드 제도와 최소 공약을 표준과 다르게 골랐다
    const chosen = { ...presetRules("sinchon5"), friend: false, minGoal: 16 };
    expect(applyAfter(chosen, 2, 5)).toEqual(chosen);
    cleanup();
    expect(applyAfter(chosen, 2, 4)).toEqual({ ...chosen, playerCount: 4 });
    cleanup();
    const two = { ...presetRules("standard2"), minGoal: 9 };
    expect(applyAfter(two, 5, 6, 2)).toEqual(two);
  });

  it("세 명부터는 고른 최소 공약을 그대로 둔다", () => {
    expect(applyAfter("standard4", 3, 6).minGoal).toBe(14);
  });
});

describe("둘이 할 때 뜻이 없는 옵션", () => {
  /** 화면에 보이는 켜고 끄는 옵션의 이름 */
  const shown = () => {
    const texts = screen.getAllByRole("switch").map((s) => s.textContent ?? "");
    return BOOL_GROUPS.flatMap((g) => g.fields.map((f) => f.label)).filter(
      (label) => texts.some((text) => text.startsWith(label)),
    );
  };
  const open = (rules: RuleSet) =>
    render(
      <RuleEditor initial={rules} onApply={() => {}} onClose={() => {}} />,
    );
  const FRIEND_ONLY = [
    "조커 프렌드 허용",
    "프렌드가 득점하면 바로 공개",
    "다음 판 딜러는 프렌드",
    "노프렌드 승리 2배",
  ];

  it("프렌드, 묻은 점수 카드, 자리 섞기, 25까지 부르기를 숨기고, 인원을 늘리면 다시 보인다", () => {
    open(presetRules("standard5"));
    const five = shown();
    const players = screen.getByRole("combobox", { name: "인원" });
    fireEvent.change(players, { target: { value: "2" } });
    const two = shown();
    expect(five.filter((name) => !two.includes(name))).toEqual(
      expect.arrayContaining([
        "프렌드 제도",
        "묻은 점수 카드는 야당 몫",
        "판마다 자리 섞기",
        "25까지 부르기",
        ...FRIEND_ONLY,
      ]),
    );
    fireEvent.change(players, { target: { value: "3" } });
    expect(shown()).toEqual(five);
  });

  it("규칙 문자열로 켜 둔 채 열면 끌 수 있게 보이고, 꺼도 사라지지 않는다", () => {
    open({
      ...presetRules("standard2"),
      friend: true,
      discardedPointsToOpposition: true,
    });
    expect(shown()).toEqual(
      expect.arrayContaining([
        "프렌드 제도",
        "묻은 점수 카드는 야당 몫",
        ...FRIEND_ONLY,
      ]),
    );
    fireEvent.click(screen.getByRole("switch", { name: /^프렌드 제도/ }));
    expect(shown()).toContain("프렌드 제도");
    expect(shown()).not.toContain("노프렌드 승리 2배");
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
    open();
    expect(screen.getByRole("combobox", { name: "인원" })).toBeTruthy();
    expect(screen.getByRole("spinbutton", { name: "최소 공약" })).toBeTruthy();
    // 백런 2배를 켜면 바로 아래에 조건이 나온다
    fireEvent.click(screen.getByRole("switch", { name: /^백런 2배/ }));
    const groups = screen.getAllByRole("radiogroup");
    expect(groups.map((g) => g.getAttribute("aria-label"))).toEqual([
      "백런 조건",
      "여당이 이겼을 때 점수",
      "야당이 이겼을 때 점수",
    ]);
    // 묶음마다 하나씩만 켜져 있다
    for (const group of groups)
      expect(
        within(group).getAllByRole("radio", { checked: true }),
      ).toHaveLength(1);
  });

  it("하나만 고르는 단추는 묶음 안에서 `name`이 같고 묶음끼리 달라, 화살표 키가 묶음 안에서만 옮겨 간다", () => {
    open();
    fireEvent.click(screen.getByRole("switch", { name: /^백런 2배/ }));
    const names = screen.getAllByRole("radiogroup").map((g) => [
      ...new Set(
        within(g)
          .getAllByRole<HTMLInputElement>("radio")
          .map((r) => r.name),
      ),
    ]);
    expect(names.map((n) => n.length)).toEqual([1, 1, 1]);
    expect(new Set(names.flat()).size).toBe(3);
    expect(names.flat()).not.toContain("");
  });
});
