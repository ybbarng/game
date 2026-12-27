// @vitest-environment jsdom
// 손가락으로 끄는 것을 포인터 이벤트로 받는 곳은 `touch-action`을 함께 정한다. 정하지 않으면 브라우저가 끄는 손가락을 화면
// 밀기로 가져가 끌기가 끊긴다(`pointercancel`). 마우스로는 드러나지 않아 휴대폰에서만 되지 않는다
import { render } from "@testing-library/react";
import { createElement } from "react";
import { describe, expect, it } from "vitest";

import { PlayingCard } from "@/components/PlayingCard";
import { HAND_DRAG } from "@/hwatu/components/HwatuLayout";

const sources: Record<string, string> = import.meta.glob(
  ["./**/*.{ts,tsx}", "!./**/*.test.{ts,tsx}", "!./lab/**"],
  { query: "?raw", import: "default", eager: true },
);

/** `touch-action`을 스스로 정하지 않아도 되는 곳과 까닭 */
const ELSEWHERE: Record<string, string> = {
  "./components/hand-controls.ts": "쓰는 화면의 손패가 정한다",
  "./stardraw/components/swipe-up.ts": "쓰는 화면의 종이가 정한다",
  "./stardraw/components/swipe-away.ts": "쓰는 화면의 방송 상자가 정한다",
  "./stardraw/astronaut/AstronautCard.tsx":
    "stardraw.css의 sd-idcard-stage가 정한다",
  "./stardraw/components/MyRecords.tsx":
    "메달을 기울여 볼 뿐이라 화면 밀기가 먼저다",
};

/** 끌기를 받는 코드. 손패와 밀어 올리기는 공용 갈고리로 받는다 */
const takesDrag = (src: string) =>
  /onPointerMove(?:Capture)?(?:=\{|: )|setPointerCapture|"pointermove"|(?<!function )\buse(?:HandControls|SwipeUp|SwipeAway)(?:<\w+>)?\(/.test(
    src,
  );
/** 서양 카드는 `PlayingCard`가, 화투 손패는 `HwatuHand`의 `draggable`이나 `HAND_DRAG`가 정한다 */
const setsTouchAction = (src: string) =>
  /touch-none|touch-pan|touchAction|<PlayingCard\b|\bdraggable=\{|className=\{[^}]*\bHAND_DRAG\b/.test(
    src,
  );

const takers = Object.keys(sources).filter((path) =>
  takesDrag(sources[path] ?? ""),
);

describe("손가락으로 끌기", () => {
  it("받는 곳은 touch-action을 정하거나 까닭이 적혀 있다", () => {
    expect(
      takers.filter(
        (path) => !setsTouchAction(sources[path] ?? "") && !(path in ELSEWHERE),
      ),
    ).toEqual([]);
  });

  it("까닭을 적은 곳은 지금도 끌기를 받는다", () => {
    expect(
      Object.keys(ELSEWHERE).filter((path) => !takers.includes(path)),
    ).toEqual([]);
  });

  it("손패가 믿고 쓰는 서양 카드와 화투 손패는 정말 touch-action을 정한다", () => {
    const { container } = render(
      createElement(PlayingCard, {
        card: "H3",
        at: { x: 0, y: 0 },
        width: 60,
        height: 84,
        z: 1,
        interactive: true,
        onActivate: () => {},
      }),
    );
    expect(container.querySelector("button")?.style.touchAction).toBe("none");
    expect(HAND_DRAG).toBe("touch-none");
  });

  it("끌기를 받는 꼴을 알아본다", () => {
    expect(takesDrag("onPointerMove={move}")).toBe(true);
    expect(takesDrag('c.addEventListener("pointermove", move)')).toBe(true);
    expect(takesDrag("const controls = useHandControls<string>();")).toBe(true);
    expect(takesDrag("export function useHandControls() {")).toBe(false);
  });

  it("여섯 카드 게임의 손패가 모두 들어 있다", () => {
    expect(
      takers.filter(
        (path) =>
          /useHandControls/.test(sources[path] ?? "") && !(path in ELSEWHERE),
      ).length,
    ).toBeGreaterThanOrEqual(6);
  });
});
