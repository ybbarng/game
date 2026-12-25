// @vitest-environment jsdom
/** 초점이 있는 카드와 윷에서 누른 Enter·Space. 낸 카드와 던진 윷은 되돌릴 수 없다 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { HwatuCardView } from "@/hwatu/components/HwatuCard";
import { ThrowPad } from "@/yut/components/ThrowPad";

import { PlayingCard } from "./PlayingCard";

const act = vi.fn();
const PIECES = {
  "서양 카드": (
    <PlayingCard
      card="H3"
      at={{ x: 0, y: 0 }}
      width={60}
      height={84}
      z={1}
      interactive
      onActivate={act}
    />
  ),
  "화투 카드": <HwatuCardView id="01g" width={60} onClick={act} />,
  윷: <ThrowPad onThrow={act} onTooLow={() => {}} />,
};

afterEach(() => {
  cleanup();
  act.mockClear();
});

describe.each(Object.entries(PIECES))("%s", (_name, piece) => {
  it.each(["Enter", " "])(
    "처음 누른 %j에 한 번만 움직이고, 누른 채 있으면 다시 움직이지 않는다",
    (key) => {
      render(piece);
      const button = screen.getByRole("button");
      // 막지 않으면 브라우저가 그 키로 단추를 또 누른다
      expect(fireEvent.keyDown(button, { key })).toBe(false);
      expect(act).toHaveBeenCalledTimes(1);
      expect(fireEvent.keyDown(button, { key, repeat: true })).toBe(false);
      expect(act).toHaveBeenCalledTimes(1);
    },
  );

  it("화면 읽기 도구가 click만 보내도 한 번 움직인다", () => {
    render(piece);
    fireEvent.click(screen.getByRole("button"), { detail: 0 });
    expect(act).toHaveBeenCalledTimes(1);
  });
});

/** 화투 카드는 처음부터 `onClick`으로만 눌린다 */
describe.each(Object.entries(PIECES).filter(([name]) => name !== "화투 카드"))(
  "%s의 click",
  (_name, piece) => {
    it("Space를 뗄 때 브라우저가 낸 click은 다시 움직이지 않는다", () => {
      render(piece);
      const button = screen.getByRole("button");
      fireEvent.keyDown(button, { key: " " });
      fireEvent.keyUp(button, { key: " " });
      fireEvent.click(button, { detail: 0 });
      expect(act).toHaveBeenCalledTimes(1);
    });

    it("마우스·손가락의 click은 누르기로 치지 않는다", () => {
      render(piece);
      fireEvent.click(screen.getByRole("button"), { detail: 1 });
      expect(act).not.toHaveBeenCalled();
    });
  },
);

it("카드를 누른 포인터에 딸려 온 click은 카드를 또 내지 않는다", () => {
  render(PIECES["서양 카드"]);
  const button = screen.getByRole("button");
  fireEvent.pointerDown(button);
  fireEvent.pointerUp(button);
  expect(act).toHaveBeenCalledTimes(1);
  fireEvent.click(button, { detail: 0 });
  expect(act).toHaveBeenCalledTimes(1);
});
