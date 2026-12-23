// @vitest-environment node
import { describe, expect, it } from "vitest";

import { cardHeight, HWATU_SHAPE } from "@/components/card-fx/kind";
import { fanSlot, type Rect, rectsOverlap } from "@/layout/compute-layout";

import {
  endBoxRect,
  handStepFor,
  hwatuLayout,
  pilesBeside,
  rowStep,
} from "./table-layout";

describe("나이롱뽕 자리 판의 카드 줄", () => {
  // 안쪽 폭과 카드 폭: 넷이 하는 320px·390px·412px 휴대폰
  it.each([
    [82, 16],
    [105, 24],
    [112, 26],
  ])("%ipx 안에 손패 여섯 장, 손패 셋과 뽕, 뽕 둘이 들어간다", (fit, width) => {
    for (const sizes of [[6], [3, 3], [0, 3, 3]]) {
      const groups = sizes.filter((n) => n > 0);
      const cards = groups.reduce((a, b) => a + b, 0);
      const used =
        groups.length * width +
        (groups.length - 1) * 4 +
        (cards - groups.length) * rowStep(fit, width, 4, sizes);
      expect(used, sizes.join("+")).toBeLessThanOrEqual(fit);
    }
  });

  it("넉넉하면 8px씩만 겹친다", () => {
    expect(rowStep(280, 20, 6, [3, 3])).toBe(12);
  });
});

describe("작은 휴대폰의 판 끝 결과 상자", () => {
  // 나이롱뽕 넷(320×568 판 높이 157px), 맞고(740×360 판 높이 113px)
  const nyrong = hwatuLayout(320, 568, 4, 6, { compact: true });
  const matgo = hwatuLayout(740, 360, 2, 10, { compact: false });

  it("판이 결과와 단추를 담지 못할 만큼 낮으면 내 자리 판을 덮고, 손패는 남긴다", () => {
    for (const [layout, height, needs] of [
      [nyrong, 568, 160],
      [matgo, 360, 110],
    ] as const) {
      const box = endBoxRect(layout, height);
      const handTop = Math.min(
        ...layout.hand.slots.map((s) => s.y - layout.hand.card.h / 2),
      );
      expect(box.h).toBeGreaterThanOrEqual(needs);
      expect(box.y + box.h).toBeLessThanOrEqual(handTop);
    }
  });

  it("중간에 끝낸 판은 손패까지 덮는다", () => {
    const box = endBoxRect(nyrong, 568, true);
    expect(box.y).toBe(nyrong.center.y);
    expect(box.y + box.h).toBe(568 - nyrong.gutter);
  });
});

/** 화면 시험 세 크기(PC 1280×720, Pixel 7 세로·가로)와 큰 PC, 작은 휴대폰 */
const SCREENS = [
  [1280, 720],
  [1920, 1080],
  [412, 839],
  [360, 740],
  [863, 360],
  [915, 412],
] as const;

/**
 * 고스톱 맞고 10장·셋이서 7장, 민화투 둘 10장·셋 7장·넷 5장, 나이롱뽕 2~5명 5장(가져오면 6장)
 */
const cases = SCREENS.flatMap(([width, height]) =>
  [
    { players: 2, handMax: 10 },
    { players: 3, handMax: 7 },
    { players: 4, handMax: 6 },
    { players: 5, handMax: 6 },
  ]
    .flatMap((p) => [
      { ...p, compact: false },
      // 나이롱뽕은 낮은 자리 판
      ...(p.handMax === 6 || p.players === 2 || p.players === 3
        ? [{ ...p, handMax: 6, compact: true }]
        : []),
    ])
    .map((p) => ({ width, height, ...p })),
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

describe("작은 휴대폰의 민화투 네 명 판", () => {
  it.each([
    [320, 568, 150],
    [360, 640, 180],
  ])(
    "%i×%i: 양옆 자리를 올려 바닥이 %ipx 이상이고 자리끼리 겹치지 않는다",
    (w, h, floorH) => {
      const layout = hwatuLayout(w, h, 4, 5);
      expect(layout.center.h).toBeGreaterThanOrEqual(floorH);
      const plates = layout.seats.slice(1).map((s) => s.plate);
      for (const [i, a] of plates.entries())
        for (const b of [...plates.slice(i + 1), layout.center, layout.hud])
          expect(rectsOverlap(a, b)).toBe(false);
    },
  );

  it("바닥이 넉넉한 휴대폰에서는 양옆 자리를 올리지 않는다", () => {
    const layout = hwatuLayout(390, 844, 4, 5);
    expect(layout.seats[1]?.plate.y).toBeGreaterThan(layout.table.y + 50);
  });
});

describe("눕힌 휴대폰의 고스톱·민화투 판", () => {
  it.each(
    [
      [667, 375],
      [740, 360],
      [844, 390],
    ].flatMap(([w, h]) =>
      [
        [2, 10],
        [3, 7],
        [4, 5],
      ].map(([players, hand]) => [w, h, players, hand] as number[]),
    ) as [number, number, number, number][],
  )(
    "%i×%i %i명(손패 %i장): 바닥이 화면 폭을 다 쓰고 카드 한 줄과 글 두 줄이 든다",
    (w, h, players, hand) => {
      const layout = hwatuLayout(w, h, players, hand);
      expect(layout.center.w).toBe(layout.table.w);
      // 아래 52px는 글 두 줄 자리(`hwatuLayout`의 바닥 카드 크기 셈과 같다)
      expect(layout.center.h).toBeGreaterThanOrEqual(
        cardHeight(HWATU_SHAPE, layout.floor) + 52,
      );
      const plates = layout.seats.slice(1).map((s) => s.plate);
      for (const [i, a] of plates.entries())
        for (const b of [
          ...plates.slice(i + 1),
          layout.center,
          layout.myPlate,
          layout.actions as Rect,
        ])
          expect(rectsOverlap(a, b)).toBe(false);
    },
  );
});

describe("더미와 고를 카드", () => {
  it.each([
    [320, 568, true],
    [360, 640, true],
    [390, 844, false],
    [1280, 720, false],
  ])("고스톱 세 명 %i×%i: 나란히 놓기 %s", (w, h, beside) => {
    expect(pilesBeside(hwatuLayout(w, h, 3, 7))).toBe(beside);
  });
});

describe("가장 작은 휴대폰의 두 명 판", () => {
  it("320×568: 손패 열 장을 한 줄로 잡아 바닥이 180px 이상이다", () => {
    const layout = hwatuLayout(320, 568, 2, 10);
    expect(layout.hand.rows).toBe(1);
    expect(layout.center.h).toBeGreaterThanOrEqual(180);
  });
});

describe.each(cases)(
  "$width×$height / 인원 $players / 낮은 판 $compact",
  ({ width, height, players, handMax, compact }) => {
    const layout = hwatuLayout(width, height, players, handMax, { compact });
    const plates = layout.seats.slice(1).map((s) => s.plate);
    const actions = layout.actions as Rect;
    const screen: Rect = { x: 0, y: 0, w: width, h: height };
    const handCards = layout.hand.slots.map((s) => ({
      x: s.x - layout.hand.card.w / 2,
      y: s.y - layout.hand.card.h / 2,
      ...layout.hand.card,
    }));

    it("상대는 맞은편(2인)·위 양옆(3인)에 판 위 끝에 붙어 앉는다", () => {
      expect(plates).toHaveLength(players - 1);
      if (players <= 3)
        for (const p of plates) expect(p.y).toBe(layout.table.y);
      if (players === 3) {
        const [left, right] = plates as [Rect, Rect];
        expect(left.x + left.w / 2).toBeLessThan(width / 2);
        expect(right.x + right.w / 2).toBeGreaterThan(width / 2);
      }
    });

    it("바닥·자리 판·내 자리 판·단추 칸·손패·위 막대가 서로 겹치지 않는다", () => {
      const all = [
        layout.hud,
        layout.center,
        layout.myPlate,
        actions,
        ...plates,
      ];
      for (const [i, a] of all.entries())
        for (const b of all.slice(i + 1))
          expect(rectsOverlap(a, b)).toBe(false);
      for (const card of handCards)
        for (const r of [layout.center, layout.myPlate, actions, ...plates])
          expect(rectsOverlap(card, r)).toBe(false);
      for (const r of all) expect(inside(r, screen)).toBe(true);
    });

    it("판 끝 결과 상자는 판을 품고, 자리 판·내 자리 판·단추 칸을 가리지 않는다", () => {
      const box = endBoxRect(layout, height);
      expect(
        inside(layout.center, { ...box, h: Math.max(box.h, layout.center.h) }),
      ).toBe(true);
      expect(inside(box, screen)).toBe(true);
      for (const r of [layout.myPlate, actions, ...plates, layout.hud])
        expect(rectsOverlap(box, r)).toBe(false);
      expect(box.h).toBeGreaterThanOrEqual(Math.min(layout.center.h, 220));
    });

    it("바닥은 화면을 넓게 쓴다", () => {
      expect(layout.center.w).toBeGreaterThanOrEqual(width * 0.5);
      expect(layout.center.h).toBeGreaterThanOrEqual(height * 0.25);
    });

    it("손패 뒷면 부채는 바닥·다른 자리 판·내 자리 판·단추 칸·손패와 겹치지 않는다", () => {
      for (const seat of layout.seats.slice(1)) {
        const count = handMax;
        for (let i = 0; i < count; i++) {
          const at = fanSlot(layout, seat.offset, i, count, layout.fan);
          // 기울기(최대 몇 도)만큼 넉넉히 1px 줄여 본다
          const card: Rect = {
            x: at.x - layout.fan.w / 2 + 1,
            y: at.y - layout.fan.h / 2 + 1,
            w: layout.fan.w - 2,
            h: layout.fan.h - 2,
          };
          const rest = plates.filter((p) => p !== seat.plate);
          for (const r of [
            layout.center,
            layout.myPlate,
            actions,
            layout.hud,
            ...rest,
          ])
            expect(rectsOverlap(card, r)).toBe(false);
          for (const c of handCards) expect(rectsOverlap(card, c)).toBe(false);
          expect(inside(card, screen)).toBe(true);
        }
      }
    });

    it.skipIf(compact)("먹은 패 네 묶음이 자리 판 안에 들어갈 크기다", () => {
      for (const p of [...plates, layout.myPlate]) {
        expect(4 * layout.captured + 3 * 8 + 16).toBeLessThanOrEqual(p.w);
        expect(
          cardHeight(HWATU_SHAPE, layout.captured) + 54,
        ).toBeLessThanOrEqual(p.h);
      }
    });

    it("손패는 남는 폭만큼 벌려도 내 자리 판·단추 칸과 겹치지 않는다", () => {
      for (let count = 1; count <= handMax; count++) {
        const step = handStepFor(layout, count);
        const w = layout.hand.card.w + step * (count - 1);
        const row: Rect = {
          x: width / 2 - w / 2,
          y: layout.hand.top,
          w,
          h: height - layout.hand.top,
        };
        expect(step).toBeLessThanOrEqual(layout.hand.card.w * 1.06);
        expect(inside(row, screen)).toBe(true);
        for (const r of [layout.myPlate, actions])
          expect(rectsOverlap(row, r)).toBe(false);
      }
    });
  },
);
