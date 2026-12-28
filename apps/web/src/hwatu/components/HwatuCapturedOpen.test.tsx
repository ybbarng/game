// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { type HwatuLayout, hwatuLayout } from "../table-layout";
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
  asking = false,
  captured,
  layout = LAYOUT,
}: {
  scene: number;
  started?: boolean;
  asking?: boolean;
  captured: string[][];
  layout?: HwatuLayout;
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
        layout={layout}
        piCount="cards"
        asking={asking}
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

describe("끊긴 사람을 기다리는 알림이 떠 있을 때", () => {
  let resized: () => void = () => {};
  /** 알림의 높이를 정한다(jsdom은 크기를 재지 않는다) */
  const setHeight = (height: number) => {
    const el = document.querySelector("[data-hwatu-notes]") as HTMLElement;
    Object.defineProperty(el, "offsetHeight", {
      value: height,
      configurable: true,
    });
  };
  /** 알림의 높이가 바뀌었다고 알린다 */
  const notice = (height: number) => {
    setHeight(height);
    act(() => resized());
  };
  const top = () => Number.parseFloat(panel()?.style.top ?? "NaN");

  const draw = (asking: boolean, layout = LAYOUT) => (
    <>
      <Board scene={1} captured={FIRST} asking={asking} layout={layout} />
      <div data-hwatu-notes />
    </>
  );

  beforeEach(() => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(changed: () => void) {
          resized = changed;
        }
        observe() {}
        disconnect() {}
      },
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it("알림이 사라져도 접을 때까지 제자리에 두고, 다시 펼치면 위로 돌아간다", () => {
    render(draw(false));
    press("내 먹은 패 펼치기");
    const plain = top();
    notice(124);
    const lowered = top();
    expect(lowered).toBeGreaterThan(plain + 100);
    notice(0);
    expect(top()).toBe(lowered);
    press("먹은 패 접기");
    press("내 먹은 패 펼치기");
    expect(top()).toBe(plain);
  });

  it("펼친 채 화면을 돌리면 돌린 화면의 알림 높이로 다시 잰다", () => {
    const turned = hwatuLayout(844, 390, 3, 7);
    const { rerender } = render(draw(false));
    rerender(draw(false, turned));
    press("내 먹은 패 펼치기");
    notice(46);
    const low = top();
    press("먹은 패 접기");

    rerender(draw(false));
    notice(124);
    press("내 먹은 패 펼치기");
    expect(top()).toBeGreaterThan(low);
    // 눕히면 알림이 한 줄로 줄어든다. 크기가 바뀐 알림(`resized`)은 화면을 새로 놓은 뒤에 온다
    setHeight(46);
    rerender(draw(false, turned));
    expect(top()).toBe(low);
  });

  it("판에 걸친 채로 판에서 답을 정할 때가 오면 접고, 다시 펼치면 이름을 바꿔 봐도 그대로 둔다", () => {
    const { rerender } = render(draw(false));
    notice(124);
    press("내 먹은 패 펼치기");
    expect(panel()).not.toBeNull();
    rerender(draw(true));
    expect(panel()).toBeNull();
    press("내 먹은 패 펼치기");
    press("하늘빛");
    expect(cards()).toEqual(["02a", "02r"]);
  });

  it("답을 정하다가 화면을 돌려도, 다시 잰 알림 아래에서 판에 걸치지 않으면 펼친 채로 둔다", () => {
    const { rerender } = render(draw(true));
    notice(40);
    press("내 먹은 패 펼치기");
    // 눕힌 화면에서는 40이면 판에 걸치고 28이면 걸치지 않는다
    setHeight(28);
    rerender(draw(true, hwatuLayout(844, 390, 3, 7)));
    expect(panel()).not.toBeNull();
  });

  it("답을 정하는 동안에는 물음 창(z-[240])보다 위에 있어, 다시 펼쳐도 이름과 ✕가 가리지 않는다", () => {
    const { rerender } = render(draw(false));
    press("내 먹은 패 펼치기");
    const layer = () =>
      Number(panel()?.className.match(/\bz-\[?(\d+)/)?.[1] ?? 0);
    expect(layer()).toBeLessThan(240);
    rerender(draw(true));
    expect(layer()).toBeGreaterThan(240);
  });

  it("답을 정하는 도중에 알림이 떠 판에 걸치게 돼도 접는다", () => {
    render(draw(true));
    press("내 먹은 패 펼치기");
    expect(panel()).not.toBeNull();
    notice(124);
    expect(panel()).toBeNull();
  });

  it("판에 걸치지 않았으면 답을 정할 때가 와도 펼친 채로 둔다", () => {
    const { rerender } = render(draw(false));
    press("하늘빛 먹은 패 펼치기");
    rerender(draw(true));
    expect(cards()).toEqual(["02a", "02r"]);
  });
});
