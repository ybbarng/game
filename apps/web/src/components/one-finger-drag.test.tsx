// @vitest-environment jsdom
/** 끌기는 짚은 손가락만 따른다: 다른 손가락이 화면을 짚거나 움직여도 끌던 것이 나가거나 끊기지 않는다 */
import { cleanup, fireEvent, render } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ChessBoard } from "@/chess/components/ChessBoard";
import { useSwipeAway } from "@/stardraw/components/swipe-away";
import { useSwipeUp } from "@/stardraw/components/swipe-up";
import { ThrowPad } from "@/yut/components/ThrowPad";
import { useHandControls } from "./hand-controls";

const act = vi.fn();

function Hand() {
  const controls = useHandControls<string>();
  controls.update({
    stage: null,
    hand: ["H3", "H10"],
    playable: new Set(["H3", "H10"]),
    selected: null,
    setSelected: () => {},
    canPlay: true,
    handTop: 200,
    cardHeight: 100,
    play: act,
    cancel: () => {},
  });
  return (
    <div data-pad {...controls.handlers} data-armed={controls.dragArmed}>
      <i data-card="H3" />
    </div>
  );
}

function SwipeUp() {
  const { drag, handlers } = useSwipeUp(true, act);
  return <div data-pad data-drag={drag} {...handlers} />;
}

function SwipeAway() {
  const { drag, handlers } = useSwipeAway(act);
  return <div data-pad data-drag={JSON.stringify(drag)} {...handlers} />;
}

/** 끌 것 → [부품, 처음 짚는 자리, 끌어 놓으면 움직이는 자리(차례대로)] */
type Spot = [x: number, y: number];
const DRAGS: Record<string, [ReactElement, Spot, Spot[]]> = {
  "카드 게임의 손패": [<Hand key="hand" />, [50, 250], [[50, 60]]],
  "윷 던지기": [
    <ThrowPad key="yut" onThrow={act} onTooLow={() => {}} />,
    [50, 100],
    [
      [50, 250],
      [50, 60],
    ],
  ],
  "밀어 올려 내는 종이": [<SwipeUp key="up" />, [50, 500], [[50, 200]]],
  "옆으로 미는 방송": [<SwipeAway key="away" />, [50, 50], [[250, 50]]],
  // 판은 80px 네모라 칸 하나가 10px다. a2 폰을 a4로 옮긴다
  "체스 기물": [
    <ChessBoard
      key="chess"
      board={Array.from({ length: 64 }, (_, i) => (i === 48 ? "wP" : ""))}
      flipped={false}
      legal={[{ from: 48, to: 32 }]}
      selected={48}
      onSelect={() => {}}
      onMove={act}
      lastMove={null}
      checkedKing={null}
      coordinates={false}
    />,
    [5, 65],
    [[5, 45]],
  ],
};

/** 손가락 하나. 브라우저는 다른 손가락이 없을 때 짚은 것만 `isPrimary`로 알린다 */
const finger = (target: Element, pointerId: number, isPrimary: boolean) => {
  const at = ([clientX, clientY]: Spot) => ({
    pointerId,
    isPrimary,
    pointerType: "touch",
    button: 0,
    clientX,
    clientY,
  });
  return {
    down: (spot: Spot) => fireEvent.pointerDown(target, at(spot)),
    move: (spot: Spot) => fireEvent.pointerMove(target, at(spot)),
    up: (spot: Spot) => fireEvent.pointerUp(target, at(spot)),
    cancel: (spot: Spot) => fireEvent.pointerCancel(target, at(spot)),
  };
};

beforeEach(() => {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 0, 80, 80),
  );
  // jsdom에는 자리로 요소를 찾는 것과 포인터 묶기가 없다
  document.elementFromPoint = () => document.querySelector("[data-card]");
  Element.prototype.setPointerCapture = () => {};
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  act.mockClear();
});

it("체스 기물을 짚고만 있으면 다른 손가락으로 갈 칸을 눌러 둘 수 있다", () => {
  const [piece, start, [target]] = DRAGS["체스 기물"] as [
    ReactElement,
    Spot,
    [Spot],
  ];
  const { container } = render(piece);
  const board = container.querySelector("svg") as Element;
  finger(board, 1, true).down(start);
  const second = finger(board, 2, false);
  second.down(target);
  second.up(target);
  expect(act).toHaveBeenCalledTimes(1);
});

describe.each(Object.entries(DRAGS))("%s", (_name, [piece, start, path]) => {
  const end = path.at(-1) as Spot;
  const show = () => {
    const { container } = render(piece);
    const target = container.querySelector(
      "[data-pad], button, svg",
    ) as Element;
    return [finger(target, 1, true), finger(target, 2, false)] as const;
  };

  it("짚은 손가락으로 끌어 놓으면 움직인다", () => {
    const [first] = show();
    first.down(start);
    for (const spot of path) first.move(spot);
    first.up(end);
    expect(act).toHaveBeenCalledTimes(1);
  });

  it("다른 손가락이 움직이고 떼어도 움직이지 않는다", () => {
    const [first, second] = show();
    first.down(start);
    const held = document.body.innerHTML;
    for (const spot of path) second.move(spot);
    expect(document.body.innerHTML).toBe(held);
    second.up(end);
    expect(act).not.toHaveBeenCalled();
  });

  it("끄는 동안 다른 손가락이 짚었다 떼거나 끊겨도 끌던 것을 놓은 자리에서 움직인다", () => {
    const [first, second] = show();
    first.down(start);
    for (const spot of path) first.move(spot);
    const dragged = document.body.innerHTML;
    second.down(start);
    second.move(start);
    second.cancel(start);
    second.down(start);
    second.up(start);
    expect(document.body.innerHTML).toBe(dragged);
    expect(act).not.toHaveBeenCalled();
    first.up(end);
    expect(act).toHaveBeenCalledTimes(1);
  });

  it("뗀 것을 받지 못했어도 새로 짚으면 다시 끌 수 있다", () => {
    const [lost] = show();
    lost.down(start);
    const again = finger(
      document.querySelector("[data-pad], button, svg") as Element,
      3,
      true,
    );
    again.down(start);
    for (const spot of path) again.move(spot);
    again.up(end);
    expect(act).toHaveBeenCalledTimes(1);
  });
});
