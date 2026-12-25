// @vitest-environment jsdom
/** 포인터 이벤트로 바로 움직이는 카드·판·단추: 왼쪽 단추로 그 자리에서 누른 것만 받는다 */
import { cleanup, fireEvent, render } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BadukBoard } from "@/baduk/components/BadukBoard";
import { ChessBoard } from "@/chess/components/ChessBoard";
import { useVirtualKeys } from "@/cube/components/VirtualKeys";
import { JanggiBoard } from "@/janggi/components/JanggiBoard";
import { OmokBoard } from "@/omok/components/OmokBoard";
import { useSwipeUp } from "@/stardraw/components/swipe-up";
import { ThrowPad } from "@/yut/components/ThrowPad";
import { Dialog } from "./Dialog";
import { PlayingCard } from "./PlayingCard";

const act = vi.fn();
const empty = <T,>(n: number, cell: T): T[] =>
  Array.from({ length: n }, () => cell);

function ShiftKey() {
  const { mods, modProps } = useVirtualKeys();
  if (mods.shift) act();
  return <button type="button" data-press {...modProps("shift")} />;
}

function Swipe() {
  const { handlers } = useSwipeUp(true, act);
  return <div data-press {...handlers} />;
}

/** 이름 → 부품과, 누르는 자리. 판은 100px 네모로 보고 가운데를 누른다 */
const PIECES: Record<string, [ReactElement, selector: string]> = {
  "서양 카드": [
    <PlayingCard
      key="card"
      card="H3"
      at={{ x: 0, y: 0 }}
      width={60}
      height={84}
      z={1}
      interactive
      onActivate={act}
    />,
    "button",
  ],
  "오목 판": [
    <OmokBoard
      key="omok"
      board={empty(225, 0)}
      myStone={1}
      canPlay
      lastMove={null}
      winLine={null}
      forbidden={[]}
      aim={null}
      onAim={() => {}}
      onPlace={act}
    />,
    "svg",
  ],
  "바둑 판": [
    <BadukBoard
      key="baduk"
      board={empty(81, 0)}
      size={9}
      myStone={1}
      canPlay
      legal={[]}
      lastMove={null}
      aim={null}
      onAim={() => {}}
      onPlace={act}
    />,
    "svg",
  ],
  "장기 판": [
    <JanggiBoard
      key="janggi"
      board={empty(90, "")}
      flipped={false}
      legal={[]}
      selected={null}
      onSelect={() => {}}
      onMove={() => {}}
      lastMove={null}
      checkedKing={null}
      labels="hanja"
      onPoint={act}
    />,
    "svg",
  ],
  "체스 판": [
    <ChessBoard
      key="chess"
      board={empty(64, "")}
      flipped={false}
      legal={[]}
      selected={null}
      onSelect={() => {}}
      onMove={() => {}}
      lastMove={null}
      checkedKing={null}
      coordinates={false}
      onPick={act}
    />,
    "svg",
  ],
  "체스 기물": [
    <ChessBoard
      key="chess-piece"
      board={empty(64, "")}
      flipped={false}
      legal={Array.from({ length: 64 }, (_, from) => ({ from, to: 0 }))}
      selected={null}
      onSelect={act}
      onMove={() => {}}
      lastMove={null}
      checkedKing={null}
      coordinates={false}
    />,
    "svg",
  ],
  "화면 키보드의 Shift": [<ShiftKey key="shift" />, "[data-press]"],
  "밀어 올려 내는 종이": [<Swipe key="swipe" />, "[data-press]"],
};

const AT = { pointerId: 1, pointerType: "mouse", clientX: 50, clientY: 50 };

beforeEach(() => {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 0, 100, 100),
  );
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  act.mockClear();
});

function show([piece, selector]: [ReactElement, string]): Element {
  const { container } = render(piece);
  return container.querySelector(selector) as Element;
}

describe.each(Object.entries(PIECES))("%s", (_name, piece) => {
  it.each(["mouse", "touch", "pen"])(
    "%s로 그 자리에서 누르고 떼면 움직인다",
    (pointerType) => {
      // 손가락·펜으로 오목·바둑을 처음 누른 자리는 겨누기만 하므로 그 자리를 겨눈 채로 둔다
      const [el, selector] = piece;
      const props = el.props as { board?: unknown[]; aim?: unknown };
      const aimed =
        "aim" in props
          ? {
              ...el,
              props: { ...props, aim: ((props.board?.length ?? 1) - 1) / 2 },
            }
          : el;
      const target = show([aimed, selector]);
      const at = { ...AT, pointerType, button: 0 };
      fireEvent.pointerDown(target, at);
      fireEvent.pointerUp(target, at);
      expect(act).toHaveBeenCalled();
    },
  );

  it.each([
    ["오른쪽 단추", { button: 2 }],
    ["Control을 누른 클릭(맥의 오른쪽 클릭)", { button: 0, ctrlKey: true }],
  ])("%s는 받지 않는다", (_how, press) => {
    const target = show(piece);
    // 앞서 왼쪽 단추로 누른 적이 있어도 이번 누름으로 본다
    fireEvent.pointerDown(document.body, { ...AT, button: 0 });
    fireEvent.pointerDown(target, { ...AT, ...press });
    fireEvent.pointerUp(target, { ...AT, ...press });
    expect(act).not.toHaveBeenCalled();
  });

  it("다른 곳에서 누른 채 들어와 떼면 움직이지 않는다", () => {
    const target = show(piece);
    fireEvent.pointerDown(document.body, { ...AT, button: 0 });
    fireEvent.pointerUp(target, { ...AT, button: 0 });
    expect(act).not.toHaveBeenCalled();
  });
});

it("오목 판 안에서 누른 채 자리를 옮기면 뗀 자리에 둔다", () => {
  const target = show(PIECES["오목 판"] as [ReactElement, string]);
  fireEvent.pointerDown(target, { ...AT, button: 0, clientX: 10 });
  fireEvent.pointerUp(target, { ...AT, button: 0 });
  expect(act).toHaveBeenCalledExactlyOnceWith(112);
});

describe("윷", () => {
  const drag = (press: object) => {
    const pad = show([
      <ThrowPad key="yut" onThrow={act} onTooLow={act} />,
      "button",
    ]);
    fireEvent.pointerDown(pad, { ...AT, ...press });
    for (const clientY of [150, 250, 100])
      fireEvent.pointerMove(pad, { ...AT, ...press, clientY });
    fireEvent.pointerUp(pad, { ...AT, ...press, clientY: 20 });
  };

  it("왼쪽 단추로 끌면 던진다", () => {
    drag({ button: 0 });
    expect(act).toHaveBeenCalledTimes(1);
  });

  it("오른쪽 단추로 끌면 던지지 않는다", () => {
    drag({ button: 2 });
    expect(act).not.toHaveBeenCalled();
  });
});

it("대화 상자 바깥을 오른쪽 단추로 눌러도 닫히지 않는다", () => {
  const { getByRole } = render(
    <Dialog label="점수판" onClose={act}>
      <p>점수</p>
    </Dialog>,
  );
  const outside = getByRole("dialog").parentElement as HTMLElement;
  fireEvent.pointerDown(outside, { button: 2 });
  expect(act).not.toHaveBeenCalled();
  fireEvent.pointerDown(outside, { button: 0 });
  expect(act).toHaveBeenCalledTimes(1);
});
