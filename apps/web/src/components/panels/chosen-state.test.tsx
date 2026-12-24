// @vitest-environment jsdom
// 고른 것을 색으로만 보이지 않고 화면 읽기 도구에도 「눌림」으로 알리는지 본다
import { createScenario, decisionFor, presetRules } from "@game/mighty-engine";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { KirudaPicker } from "./common";
import { FriendPanel } from "./FriendPanel";

afterEach(cleanup);

const NAMES = ["나", "민준", "서연", "지호", "하린"];

function openFriend() {
  const rules = presetRules("standard5");
  const decision = decisionFor(
    createScenario({
      rules,
      phase: "friend",
      declarer: 0,
      goal: { kiruda: "H", score: 14 },
      hands: Array.from({ length: 5 }, () => []),
    }),
    0,
  );
  if (decision?.kind !== "friend") throw new Error("프렌드 차례가 아니다");
  render(
    <FriendPanel
      rules={rules}
      kiruda="H"
      decision={decision}
      seatName={(seat) => NAMES[seat] ?? ""}
      onSubmit={() => {}}
    />,
  );
}
const pressed = () =>
  screen
    .queryAllByRole("button", { pressed: true, hidden: true })
    .map((b) => b.textContent);
const press = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name, hidden: true }));

describe("프렌드 정하기에서 들리는 고른 것", () => {
  it("카드가 아닌 것을 고르면 그 단추만 눌림이고, 카드 고르기의 ♠는 눌림이 아니다", () => {
    openFriend();
    press("노프");
    expect(pressed()).toEqual(["노프"]);
  });

  it("무늬를 누르면 바로 그 무늬의 카드가 골라져 무늬와 숫자가 함께 눌림이 된다", () => {
    openFriend();
    press("노프");
    press("♣");
    expect(pressed()).toEqual(["♣", "A"]);
    expect(
      screen.getByRole("group", { name: "클로버 카드", hidden: true }),
    ).toBeTruthy();
  });

  it("사람을 지목하면 그 사람의 단추만 눌림이다", () => {
    openFriend();
    press("서연 지목");
    expect(pressed()).toEqual(["서연 지목"]);
  });
});

it("기루다 고르기는 고른 기루다 하나만 눌림이다", () => {
  render(<KirudaPicker value="NT" enabled={() => true} onChange={() => {}} />);
  expect(pressed()).toHaveLength(1);
  expect(screen.getByTitle("노기루다").getAttribute("aria-pressed")).toBe(
    "true",
  );
});
