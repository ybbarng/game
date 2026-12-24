// @vitest-environment jsdom
/** 화면 키보드의 칸을 누르는 길: 포인터로도, 화면 읽기 도구의 click만으로도 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it } from "vitest";

import { useVirtualKeys } from "./VirtualKeys";

let sent: string[] = [];
const record = (e: KeyboardEvent) =>
  sent.push(`${e.type} ${e.shiftKey ? "Shift+" : ""}${e.code}`);

beforeEach(() => {
  sent = [];
  window.addEventListener("keydown", record);
  window.addEventListener("keyup", record);
});
afterEach(() => {
  window.removeEventListener("keydown", record);
  window.removeEventListener("keyup", record);
  cleanup();
});

function Keys() {
  const keys = useVirtualKeys();
  return (
    <>
      <button
        type="button"
        aria-pressed={keys.mods.shift}
        {...keys.modProps("shift")}
      >
        Shift
      </button>
      <button type="button" {...keys.keyProps("KeyI")}>
        I
      </button>
    </>
  );
}

const button = (name: string) => screen.getByRole("button", { name });
const clickOnly = (name: string) =>
  fireEvent.click(button(name), { detail: 0 });

it("click만 와도 키를 눌렀다 떼고, 켠 Shift는 그 키에 한 번만 쓴다", () => {
  render(<Keys />);
  clickOnly("Shift");
  expect(button("Shift").getAttribute("aria-pressed")).toBe("true");
  clickOnly("I");
  clickOnly("I");
  expect(sent).toEqual([
    "keydown Shift+KeyI",
    "keyup KeyI",
    "keydown KeyI",
    "keyup KeyI",
  ]);
});

it.each([
  ["오른쪽 단추", { button: 2 }],
  ["Control을 누른 클릭", { button: 0, ctrlKey: true }],
])("%s로 글자 칸을 눌러도 켜 둔 Shift는 꺼지지 않는다", (_how, press) => {
  render(<Keys />);
  clickOnly("Shift");
  fireEvent.pointerDown(button("I"), { pointerId: 1, ...press });
  fireEvent.pointerUp(button("I"), { pointerId: 1, ...press });
  expect(sent).toEqual([]);
  expect(button("Shift").getAttribute("aria-pressed")).toBe("true");
});

it("포인터로 누른 뒤 딸려 온 click은 또 누르지 않는다", () => {
  render(<Keys />);
  for (const name of ["Shift", "I"]) {
    fireEvent.pointerDown(button(name), { pointerId: 1 });
    fireEvent.pointerUp(button(name), { pointerId: 1 });
    clickOnly(name);
  }
  expect(sent).toEqual(["keydown Shift+KeyI", "keyup KeyI"]);
  expect(button("Shift").getAttribute("aria-pressed")).toBe("false");
});
