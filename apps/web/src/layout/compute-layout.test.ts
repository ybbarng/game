// @vitest-environment node
import { describe, expect, it } from "vitest";

import {
  computeLayout,
  fanCardSize,
  fanSlot,
  MY_PLATE_MIN_W,
  type Rect,
  rectsOverlap,
} from "./compute-layout";

const SCREENS = [
  [1920, 1080],
  [1280, 720],
  [1024, 768],
  [844, 390],
  [390, 844],
  [360, 740],
  [915, 412],
  [412, 915],
] as const;

const cases = SCREENS.flatMap(([width, height]) =>
  [2, 3, 4, 5, 6, 7].flatMap((playerCount) =>
    [10, 13].map((handCount) => ({ width, height, playerCount, handCount })),
  ),
);

function inside(inner: Rect, outer: Rect): boolean {
  const e = 0.5;
  return (
    inner.x >= outer.x - e &&
    inner.y >= outer.y - e &&
    inner.x + inner.w <= outer.x + outer.w + e &&
    inner.y + inner.h <= outer.y + outer.h + e
  );
}

describe.each(cases)(
  "$width×$height / 인원 $playerCount / 손패 $handCount",
  (input) => {
    const layout = computeLayout(input);
    const plates = layout.seats.slice(1).map((s) => s.plate);
    const handRect: Rect = {
      x: 0,
      y: layout.hand.top,
      w: input.width,
      h: input.height - layout.hand.top,
    };

    it("자리 판끼리 겹치지 않는다", () => {
      for (const [i, a] of plates.entries()) {
        for (const b of plates.slice(i + 1))
          expect(rectsOverlap(a, b)).toBe(false);
      }
    });

    it("자리 판은 손패·HUD와 겹치지 않는다", () => {
      for (const plate of plates) {
        expect(rectsOverlap(plate, handRect)).toBe(false);
        expect(rectsOverlap(plate, layout.hud)).toBe(false);
      }
    });

    it("손패는 화면 밖으로 나가지 않는다", () => {
      const { card, slots } = layout.hand;
      for (const slot of slots) {
        expect(slot.x - card.w / 2).toBeGreaterThanOrEqual(0);
        expect(slot.x + card.w / 2).toBeLessThanOrEqual(input.width);
        expect(slot.y + card.h / 2).toBeLessThanOrEqual(input.height);
      }
      expect(slots).toHaveLength(input.handCount);
    });

    it("세로 화면에서 손패 간격이 누를 수 있을 만큼 넓다", () => {
      if (layout.orientation !== "portrait") return;
      const xs = layout.hand.slots.map((s) => s.x);
      const rowSize =
        layout.hand.rows === 1 ? xs.length : Math.ceil(xs.length / 2);
      const step = (xs[1] ?? 0) - (xs[0] ?? 0);
      if (rowSize > 1) expect(step).toBeGreaterThanOrEqual(30);
    });

    it("바닥 칸은 바닥 안에 있고, 내 칸이 가장 아래다", () => {
      const { card, slots } = layout.trick;
      for (const slot of slots.slice(0, input.playerCount)) {
        expect(
          inside(
            {
              x: slot.x - card.w / 2,
              y: slot.y - card.h / 2,
              w: card.w,
              h: card.h,
            },
            layout.center,
          ),
        ).toBe(true);
      }
      const mine = slots[0]?.y ?? 0;
      for (const slot of slots.slice(1))
        expect(mine).toBeGreaterThanOrEqual(slot.y);
    });
  },
);

it("가로·세로를 화면 비율로 고른다", () => {
  expect(
    computeLayout({ width: 1280, height: 720, playerCount: 5, handCount: 10 })
      .orientation,
  ).toBe("landscape");
  expect(
    computeLayout({ width: 390, height: 844, playerCount: 5, handCount: 10 })
      .orientation,
  ).toBe("portrait");
});

it("세로 폰에서 13장이면 두 줄로 놓는다", () => {
  expect(
    computeLayout({ width: 390, height: 844, playerCount: 5, handCount: 13 })
      .hand.rows,
  ).toBe(2);
  expect(
    computeLayout({ width: 390, height: 844, playerCount: 5, handCount: 10 })
      .hand.rows,
  ).toBe(1);
});

describe.each(cases)(
  "$width×$height / 인원 $playerCount / 손패 $handCount — 바닥",
  (input) => {
    it("자리 판은 바닥에 낸 카드와 겹치지 않는다", () => {
      const layout = computeLayout(input);
      const { card, slots } = layout.trick;
      const cards = slots.map((s) => ({
        x: s.x - card.w / 2,
        y: s.y - card.h / 2,
        w: card.w,
        h: card.h,
      }));
      for (const seat of layout.seats.slice(1)) {
        for (const c of cards) expect(rectsOverlap(seat.plate, c)).toBe(false);
      }
    });

    it("내 자리 판은 손패 위에 있고 다른 자리 판·바닥 카드와 겹치지 않는다", () => {
      const layout = computeLayout(input);
      const { myPlate } = layout;
      expect(myPlate.y + myPlate.h).toBeLessThanOrEqual(layout.hand.top);
      const { card, slots } = layout.trick;
      for (const s of slots)
        expect(
          rectsOverlap(myPlate, {
            x: s.x - card.w / 2,
            y: s.y - card.h / 2,
            w: card.w,
            h: card.h,
          }),
        ).toBe(false);
      for (const seat of layout.seats.slice(1))
        expect(rectsOverlap(myPlate, seat.plate)).toBe(false);
    });
  },
);

it.each([
  [320, 568],
  [320, 640],
  [320, 720],
  [360, 740],
  [390, 844],
  [568, 320],
  [740, 360],
])(
  "내 자리 판은 %i×%i에서 인원과 남은 손패 수가 바뀌어도 이름·표시와 점수·돈이 들어갈 폭을 지킨다",
  (width, height) => {
    const narrow = [2, 3, 4, 5, 6, 7].flatMap((playerCount) =>
      Array.from({ length: 13 }, (_, i) => i + 1)
        .filter(
          (handCount) =>
            computeLayout({ width, height, playerCount, handCount }).myPlate.w <
            MY_PLATE_MIN_W,
        )
        .map((handCount) => `${playerCount}명 ${handCount}장`),
    );
    expect(narrow).toEqual([]);
  },
);

it.each([
  [320, 568],
  [320, 640],
  [360, 640],
  [390, 844],
])(
  "남의 자리 판은 %i×%i에서 일곱 명까지 이름·장수·돈이 들어갈 폭(76px)을 지키고 서로 겹치지 않는다",
  (width, height) => {
    const bad = [2, 3, 4, 5, 6, 7].filter((playerCount) => {
      const plates = computeLayout({
        width,
        height,
        playerCount,
        handCount: 10,
      })
        .seats.slice(1)
        .map((s) => s.plate);
      return (
        plates.some((p) => p.w < 76) ||
        plates.some((a, i) =>
          plates.some((b, j) => i < j && rectsOverlap(a, b)),
        )
      );
    });
    expect(bad).toEqual([]);
  },
);

/**
 * 뒷면 부채 높이(`fanHeight`):위쪽 자리 판 아래로 나온 부채가 바닥과 겹치지 않는다. 낮은 가로 화면 2인
 * (원카드)에서 겹치던 것. 마이티·하트처럼 손패 13장·10장, 2~4인
 */
const fanCases = [
  [844, 390],
  [863, 360],
  [915, 412],
  [1280, 720],
  [390, 844],
].flatMap(([width, height]) =>
  [2, 3, 4].flatMap((playerCount) =>
    [7, 13].map((handCount) => ({
      width: width as number,
      height: height as number,
      playerCount,
      handCount,
    })),
  ),
);

describe.each(fanCases)(
  "뒷면 부채 $width×$height / 인원 $playerCount / 손패 $handCount",
  (input) => {
    const first = computeLayout(input);
    const fan = fanCardSize(first);
    const layout = computeLayout({ ...input, fanHeight: fan.h });

    it("자리 판 크기·자리는 그대로다", () => {
      expect(layout.seats).toEqual(first.seats);
    });

    it("위쪽 자리 판의 부채가 바닥과 겹치지 않는다", () => {
      for (const seat of layout.seats.slice(1)) {
        const p = seat.plate;
        if (p.y + p.h / 2 >= layout.center.y + layout.center.h / 2) continue;
        for (let i = 0; i < input.handCount; i++) {
          const at = fanSlot(layout, seat.offset, i, input.handCount, fan);
          const card: Rect = {
            x: at.x - fan.w / 2,
            y: at.y - fan.h / 2,
            ...fan,
          };
          expect(rectsOverlap(card, layout.center)).toBe(false);
        }
      }
    });
  },
);
