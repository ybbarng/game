// @vitest-environment jsdom
/** 끌기는 짚은 손가락만 따른다: 다른 손가락이 화면을 짚거나 움직여도 끌던 것이 나가거나 끊기지 않는다 */
import { cleanup, fireEvent, render } from "@testing-library/react";
import { type ReactElement, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ChessBoard } from "@/chess/components/ChessBoard";
import { pressWithKey } from "@/lib/space-for-focused";
import { useSwipeAway } from "@/stardraw/components/swipe-away";
import { useSwipeUp } from "@/stardraw/components/swipe-up";
import { ThrowPad } from "@/yut/components/ThrowPad";
import { useHandControls } from "./hand-controls";
import { PlayingCard } from "./PlayingCard";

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

/**
 * 골라 둔 카드를 다시 누르면 나가는 손패. 서양 카드(마이티·하트)는 떼기로, 화투·원카드는 클릭으로 누른다. Chrome은 두 손가락으로
 * 두 카드를 짚었다 함께 떼면 클릭을 내지 않아(고스톱에서 봄, 2026-12-27), 클릭은 `tap`에서만 보낸다
 */
function CardsOnTable({ by }: { by: "떼기" | "클릭" }) {
  const controls = useHandControls<string>();
  const [selected, setSelected] = useState<string | null>("H10");
  const hand = ["H3", "H10"] as const;
  controls.update({
    stage: null,
    hand,
    playable: new Set(hand),
    selected,
    setSelected,
    canPlay: true,
    handTop: 200,
    cardHeight: 100,
    play: act,
    cancel: () => {},
  });
  const press = (card: string) => {
    if (controls.gestureMoved()) return;
    if (selected === card) act(card);
    else setSelected(card);
  };
  return (
    <div {...controls.handlers} data-selected={selected}>
      {hand.map((card, i) =>
        by === "떼기" ? (
          <PlayingCard
            key={card}
            card={card}
            at={{ x: i * 100, y: 200 }}
            width={60}
            height={84}
            z={i}
            interactive
            onActivate={() => press(card)}
          />
        ) : (
          <button
            key={card}
            type="button"
            data-card={card}
            onClick={() => press(card)}
            onKeyDown={(e) => pressWithKey(e, () => press(card))}
          />
        ),
      )}
    </div>
  );
}

describe.each(["떼기", "클릭"] as const)(
  "누르기를 %s에서 받는 손패를 두 손가락으로 짚을 때",
  (by) => {
    const H3: Spot = [50, 250];
    const H10: Spot = [150, 250];
    const open = () => {
      const { container } = render(<CardsOnTable by={by} />);
      const card = (id: string) =>
        container.querySelector(`[data-card="${id}"]`) as Element;
      document.elementFromPoint = (x) => card(x < 100 ? "H3" : "H10");
      const selected = () =>
        container
          .querySelector("[data-selected]")
          ?.getAttribute("data-selected");
      return {
        first: finger(card("H3"), 1, true),
        second: finger(card("H10"), 2, false),
        /** 손가락 하나로 누르기 */
        tap: (id: string, spot: Spot, pointerId = 3) => {
          const one = finger(card(id), pointerId, true);
          one.down(spot);
          one.up(spot);
          if (by === "클릭") fireEvent.click(card(id));
        },
        enter: (id: string) => fireEvent.keyDown(card(id), { key: "Enter" }),
        selected,
      };
    };

    it("다른 손가락으로 골라 둔 카드를 아래로 끌었다 떼면 나가지 않는다", () => {
      const { first, second } = open();
      first.down(H3);
      second.down(H10);
      second.move([150, 290]);
      second.up([150, 290]);
      expect(act).not.toHaveBeenCalled();
    });

    it("다른 손가락으로 골라 둔 카드를 위로 끌어 놓으면 나간다", () => {
      const { first, second } = open();
      first.down(H3);
      second.down(H10);
      second.move([150, 60]);
      second.up([150, 60]);
      expect(act.mock.calls).toEqual([["H10"]]);
    });

    it("다른 손가락이 끌기를 이어받으면, 짚고 있던 손가락을 떼어도 그 카드를 누른 것이 아니다", () => {
      const { first, second, tap, selected } = open();
      tap("H3", H3);
      expect(selected()).toBe("H3");
      first.down(H3);
      second.down(H10);
      second.move([150, 290]);
      second.up([150, 290]);
      const before = selected();
      first.up(H3);
      expect(act).not.toHaveBeenCalled();
      expect(selected()).toBe(before);
      // 그 뒤 손가락 하나로 누르는 것은 그대로 받는다
      tap(before as string, before === "H3" ? H3 : H10);
      expect(act.mock.calls).toEqual([[before]]);
    });

    it("끌기를 넘긴 손가락을 뗀 바로 뒤에도 키보드로 고른 카드를 낼 수 있다", () => {
      const { first, second, enter } = open();
      first.down(H3);
      second.down(H10);
      second.up(H10);
      act.mockClear();
      first.up(H3);
      enter("H10");
      expect(act.mock.calls).toEqual([["H10"]]);
    });

    it("끌기를 넘긴 손가락의 뗀 것을 받지 못했어도, 그 번호로 새로 누르면 받는다", () => {
      const { first, second, tap, selected } = open();
      first.down(H3);
      second.down(H10);
      second.move([150, 290]);
      second.up([150, 290]);
      expect(selected()).toBe("H10");
      tap("H3", H3, 1);
      expect(selected()).toBe("H3");
    });

    it("끄는 동안 더해진 손가락은 끌기가 끝난 뒤 떼어도 카드를 누른 것이 아니다", () => {
      const { first, second, selected } = open();
      first.down(H3);
      first.move([50, 290]);
      second.down(H10);
      first.up([50, 290]);
      expect(selected()).toBe("H3");
      second.up(H10);
      expect(selected()).toBe("H3");
      expect(act).not.toHaveBeenCalled();
    });
  },
);

/** a2 폰과 b1 나이트가 모두 c3으로 갈 수 있는 판. 고르기까지 이어지게 상태를 든다 */
function PawnAndKnight() {
  const [selected, setSelected] = useState<number | null>(null);
  return (
    <ChessBoard
      board={Array.from({ length: 64 }, (_, i) =>
        i === A2 ? "wP" : i === B1 ? "wN" : i === C3 ? "bR" : "",
      )}
      flipped={false}
      legal={[
        { from: A2, to: C3 },
        { from: B1, to: C3 },
        { from: A2, to: B1 },
      ]}
      selected={selected}
      onSelect={setSelected}
      onMove={act}
      lastMove={null}
      checkedKing={null}
      coordinates={false}
    />
  );
}
const [A2, B1, C3] = [48, 57, 42];
const a2: Spot = [5, 65];
const b1: Spot = [15, 75];
const c3: Spot = [25, 55];
const e5: Spot = [45, 35];

describe("체스 기물을 짚고 있을 때", () => {
  const open = () => {
    const { container } = render(<PawnAndKnight />);
    const board = container.querySelector("svg") as Element;
    return {
      first: finger(board, 1, true),
      second: finger(board, 2, false),
      third: finger(board, 3, true),
      dragging: () =>
        container
          .querySelector("[data-dragging]")
          ?.getAttribute("data-dragging"),
    };
  };

  it("다른 손가락으로 갈 칸을 누르면 짚은 기물이 간다", () => {
    const { first, second } = open();
    first.down(a2);
    second.down(c3);
    second.up(c3);
    expect(act.mock.calls).toEqual([[{ from: A2, to: C3 }]]);
  });

  it("다른 손가락으로 빈 칸을 짚어도 짚은 기물을 이어서 끌 수 있다", () => {
    const { first, second, dragging } = open();
    first.down(a2);
    second.down(e5);
    first.move(c3);
    second.up(e5);
    expect(dragging()).toBe("a2");
    first.up(c3);
    expect(act.mock.calls).toEqual([[{ from: A2, to: C3 }]]);
  });

  it("다른 손가락이 갈 칸을 눌러 수를 둔 뒤에는, 짚고 있던 손가락이 밀려도 다른 손가락으로 다음 수를 둘 수 있다", () => {
    const { first, second, dragging } = open();
    first.down(a2);
    second.down(c3);
    second.up(c3);
    act.mockClear();
    first.move(e5);
    expect(dragging()).toBeUndefined();
    second.down(b1);
    second.move(c3);
    second.up(c3);
    first.up(e5);
    expect(act.mock.calls).toEqual([[{ from: B1, to: C3 }]]);
  });

  it.each([
    ["다른 기물을 고르면", false],
    ["수를 둔 뒤 다른 기물을 고르면", true],
  ])(
    "다른 손가락이 %s, 짚고 있던 손가락을 떼어도 그 기물이 고른 채로 남는다",
    (_name, moved) => {
      const { first, second } = open();
      const tap = (spot: Spot) => {
        second.down(spot);
        second.up(spot);
      };
      first.down(a2);
      if (moved) tap(c3);
      act.mockClear();
      tap(b1);
      first.up(a2);
      tap(c3);
      expect(act.mock.calls).toEqual([[{ from: B1, to: C3 }]]);
    },
  );

  it("다른 손가락이 빈 칸을 눌러 고르기가 풀려도, 짚은 기물을 끌어 놓으면 간다", () => {
    const { first, second } = open();
    first.down(a2);
    second.down(e5);
    second.up(e5);
    first.move(c3);
    first.up(c3);
    expect(act.mock.calls).toEqual([[{ from: A2, to: C3 }]]);
  });

  it("다른 손가락으로 다른 기물을 끌어 놓으면 끈 기물이 간다", () => {
    const { first, second } = open();
    first.down(a2);
    second.down(b1);
    second.move(c3);
    second.up(c3);
    first.up(a2);
    expect(act.mock.calls).toEqual([[{ from: B1, to: C3 }]]);
  });

  it("다른 손가락이 다른 기물을 짚은 뒤 처음 손가락을 먼저 떼어도, 끌어 놓은 기물이 간다", () => {
    const { first, second } = open();
    first.down(a2);
    second.down(b1);
    first.up(a2);
    second.move(c3);
    second.up(c3);
    expect(act.mock.calls).toEqual([[{ from: B1, to: C3 }]]);
  });

  it("끄는 동안 갈 칸을 짚은 손가락은 끌기가 끝난 뒤 떼어도 그 칸을 누른 것이 아니다", () => {
    const { first, second } = open();
    first.down(a2);
    first.move(e5);
    second.down(c3);
    first.up(e5);
    second.up(c3);
    expect(act).not.toHaveBeenCalled();
  });

  it("끌던 중에 뗀 것을 받지 못했으면, 새로 짚을 때 끌던 기물을 내려놓는다", () => {
    const { first, third, dragging } = open();
    first.down(a2);
    first.move(e5);
    expect(dragging()).toBe("a2");
    third.down(e5);
    expect(dragging()).toBeUndefined();
    third.up(e5);
    expect(act).not.toHaveBeenCalled();
  });

  it("손가락으로 끄는 중에 마우스로 다른 기물을 끌면, 손가락을 떼어도 마우스로 끈 기물만 간다", () => {
    const { first, third: mouse, dragging } = open();
    first.down(a2);
    first.move(e5);
    mouse.down(b1);
    mouse.move(e5);
    first.up(c3);
    expect(dragging()).toBe("b1");
    mouse.move(c3);
    mouse.up(c3);
    expect(act.mock.calls).toEqual([[{ from: B1, to: C3 }]]);
  });

  it("마우스를 뗀 것을 받지 못했어도, 다시 눌러 갈 칸에 놓을 수 있다", () => {
    const { first: mouse } = open();
    mouse.down(a2);
    mouse.down(a2);
    mouse.move(c3);
    mouse.up(c3);
    expect(act.mock.calls).toEqual([[{ from: A2, to: C3 }]]);
  });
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
