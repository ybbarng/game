// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { hwatuLayout } from "../table-layout";
import {
  HwatuCapturedButton,
  HwatuCapturedOpen,
  useOpenedSeat,
} from "./HwatuCapturedOpen";

afterEach(cleanup);

const NAMES = ["나", "하늘빛", "민준"];
const LAYOUT = hwatuLayout(390, 844, 3, 7);

/** 세 사람의 자리 판 단추와 펼친 상자만 둔 판 */
function Board({
  scene,
  started = false,
  captured,
}: {
  scene: number;
  started?: boolean;
  captured: string[][];
}) {
  const opened = useOpenedSeat(scene, started);
  return (
    <>
      {NAMES.map((name, seat) => (
        <HwatuCapturedButton
          key={name}
          seat={seat}
          name={name}
          opened={opened}
          mine={seat === 0}
        />
      ))}
      <HwatuCapturedOpen
        opened={opened}
        seats={[1, 2, 0]}
        captured={captured}
        name={(seat) => NAMES[seat] as string}
        layout={LAYOUT}
        piCount="cards"
      />
    </>
  );
}

const FIRST = [["01g"], ["02a", "02r"], []];
const button = (name: string) => screen.getByRole("button", { name });
const panel = () => screen.queryByRole("region", { name: "펼친 먹은 패" });
const cards = () =>
  [...(panel()?.querySelectorAll("[data-card]") ?? [])].map((c) =>
    c.getAttribute("data-card"),
  );
/** 손가락·마우스로 누르기(누른 횟수 1) */
const press = (name: string) => fireEvent.click(button(name), { detail: 1 });

describe("먹은 패 펼치기", () => {
  it("자리 판을 누르면 그 사람의 패를 펼치고, 다시 누르면 접는다", () => {
    render(<Board scene={1} captured={FIRST} />);
    press("하늘빛 먹은 패 펼치기");
    expect(cards()).toEqual(["02a", "02r"]);
    expect(button("하늘빛 먹은 패 펼치기").ariaExpanded).toBe("true");
    press("하늘빛 먹은 패 펼치기");
    expect(panel()).toBeNull();
  });

  it("상자의 이름을 누르면 그 사람의 패로 바뀌고, 먹은 패가 없으면 없다고 알린다", () => {
    render(<Board scene={1} captured={FIRST} />);
    press("내 먹은 패 펼치기");
    expect(cards()).toEqual(["01g"]);
    press("민준");
    expect(panel()?.textContent).toContain("아직 먹은 패가 없어요.");
    press("먹은 패 접기");
    expect(panel()).toBeNull();
  });

  it("판이 진행되면 열린 채 새로 먹은 패를 더하고, 새 판을 나눠 주면 접는다", () => {
    const { rerender } = render(<Board scene={1} started captured={FIRST} />);
    press("하늘빛 먹은 패 펼치기");
    rerender(
      <Board scene={2} captured={[["01g"], ["02a", "02r", "03r"], []]} />,
    );
    expect(cards()).toEqual(["02a", "02r", "03r"]);
    rerender(<Board scene={3} started captured={[[], [], []]} />);
    expect(panel()).toBeNull();
    rerender(<Board scene={4} captured={FIRST} />);
    expect(panel()).toBeNull();
  });

  it("Esc는 상자만 접고, 같은 키로 고른 카드를 내려놓는 판에는 이미 쓴 키로 넘어간다", () => {
    const used: boolean[] = [];
    const board = vi.fn((e: KeyboardEvent) => {
      used.push(e.defaultPrevented);
    });
    window.addEventListener("keydown", board);
    render(<Board scene={1} captured={FIRST} />);
    press("내 먹은 패 펼치기");
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(panel()).toBeNull();
    fireEvent.keyDown(document.body, { key: "Escape" });
    window.removeEventListener("keydown", board);
    expect(used).toEqual([true, false]);
  });

  it("키보드로 펼치면 초점이 상자의 이름으로 가고, 접으면 자리 판으로 돌아온다", () => {
    render(<Board scene={1} captured={FIRST} />);
    button("내 먹은 패 펼치기").focus();
    fireEvent.click(button("내 먹은 패 펼치기"), { detail: 0 });
    expect(document.activeElement).toBe(button("나"));
    fireEvent.keyDown(button("나"), { key: "Escape" });
    expect(document.activeElement).toBe(button("내 먹은 패 펼치기"));
  });

  it("손가락이나 마우스로 펼치면 초점을 옮기지 않는다", () => {
    render(<Board scene={1} captured={FIRST} />);
    // 브라우저는 mousedown을 막지 않으면 누른 단추에 초점을 준다(jsdom은 주지 않는다)
    expect(fireEvent.mouseDown(button("내 먹은 패 펼치기"))).toBe(false);
    press("내 먹은 패 펼치기");
    expect(document.activeElement).toBe(document.body);
    for (const name of ["하늘빛", "먹은 패 접기"])
      expect(fireEvent.mouseDown(button(name))).toBe(false);
    press("먹은 패 접기");
    expect(document.activeElement).toBe(document.body);
  });

  it("상자가 덮는 남의 자리 판은 펼친 동안 탭 차례에서 뺀다", () => {
    render(<Board scene={1} captured={FIRST} />);
    const order = () =>
      ["내", "하늘빛", "민준"].map(
        (n) => button(`${n} 먹은 패 펼치기`).tabIndex,
      );
    expect(order()).toEqual([0, 0, 0]);
    press("하늘빛 먹은 패 펼치기");
    expect(order()).toEqual([0, -1, -1]);
  });
});
