// @vitest-environment node
import { describe, expect, it } from "vitest";

import { cardHeight, HWATU_SHAPE } from "@/components/card-fx/kind";
import { fanSlot, type Rect, rectsOverlap } from "@/layout/compute-layout";

import {
  endBoxRect,
  handStepFor,
  hwatuLayout,
  PILE_MIN_W,
  PPUK_ROOM,
  pileSize,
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
  // 나이롱뽕 넷(320×568 판 높이 157px)
  const nyrong = hwatuLayout(320, 568, 4, 6, { compact: true });

  it("판이 결과와 단추를 담지 못할 만큼 낮으면 내 자리 판을 덮고, 손패는 남긴다", () => {
    const box = endBoxRect(nyrong, 568);
    const handTop = Math.min(
      ...nyrong.hand.slots.map((s) => s.y - nyrong.hand.card.h / 2),
    );
    expect(box.h).toBeGreaterThanOrEqual(160);
    expect(box.y + box.h).toBeLessThanOrEqual(handTop);
  });

  it("눕힌 568×320 맞고는 판(80px)에 들지 않아, 자리 판과 단추 칸 사이로 손패 줄까지 넓힌다", () => {
    const matgo = hwatuLayout(568, 320, 2, 10);
    const box = endBoxRect(matgo, 320);
    expect(matgo.center.h).toBeLessThan(110);
    expect(box.h).toBeGreaterThanOrEqual(160);
    for (const r of [matgo.myPlate, matgo.actions as Rect])
      expect(rectsOverlap(box, r)).toBe(false);
  });

  it("중간에 끝낸 판은 손패까지 덮는다", () => {
    const box = endBoxRect(nyrong, 568, true);
    expect(box.y).toBe(nyrong.center.y);
    expect(box.y + box.h).toBe(568 - nyrong.gutter);
  });

  it("방장이 나가 중간에 끝난 판은 판이 높아도 알림과 합계표가 다 들게 손패까지 덮는다", () => {
    const matgo = hwatuLayout(320, 640, 2, 10);
    expect(endBoxRect(matgo, 640, true)).toEqual(matgo.center);
    const box = endBoxRect(matgo, 640, true, true);
    expect(box.y + box.h).toBe(640 - matgo.gutter);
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
      expect(layout.notes).toBe("under");
      expect(layout.cardRoom + 4).toBeGreaterThanOrEqual(
        cardHeight(HWATU_SHAPE, layout.floor),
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
    expect(pilesBeside(hwatuLayout(w, h, 3, 7), PPUK_ROOM)).toBe(beside);
  });

  // 뻑 글이 없는 민화투는 그 몫을 빼지 않는다
  it.each([
    [412, 839, 4, 5],
    [360, 640, 2, 10],
    [360, 640, 3, 7],
    [375, 667, 2, 10],
    [375, 667, 3, 7],
  ])(
    "민화투 %i×%i %i명(손패 %i장): 더미 아래에 쌓는다",
    (w, h, players, hand) => {
      expect(pilesBeside(hwatuLayout(w, h, players, hand))).toBe(false);
    },
  );
});

describe("바닥 묶음 사이", () => {
  it.each([
    [667, 375, 4],
    [844, 390, 4.7],
    [320, 568, 4],
    // 8px씩 띄우면 다섯 묶음씩 세 줄이 되어 글을 덮는다
    [375, 667, 4.2],
    [390, 844, 8],
    [1280, 720, 8],
  ])("맞고 %i×%i: %fpx", (w, h, gap) => {
    expect(hwatuLayout(w, h, 2, 10).floorGap).toBeCloseTo(gap, 1);
  });
});

describe("눕힌 휴대폰의 배우기 미션 판", () => {
  it.each([
    [568, 320],
    [667, 375],
    [740, 360],
  ])("%i×%i: 막대에 띠를 두어도 바닥 카드 한 줄과 글이 든다", (w, h) => {
    for (const [players, hand] of [
      [2, 10],
      [3, 7],
    ] as const) {
      const layout = hwatuLayout(w, h, players, hand, { missionBar: true });
      expect(layout.hud.h).toBe(42);
      expect(layout.cardRoom + 4).toBeGreaterThanOrEqual(
        cardHeight(HWATU_SHAPE, layout.floor),
      );
    }
  });
});

describe("눕힌 휴대폰의 나이롱뽕 판", () => {
  it.each([
    [568, 320, 4, 101],
    [640, 360, 2, 134],
    [640, 360, 4, 134],
    [667, 375, 2, 143],
  ])("%i×%i %i명: 바닥 높이 %ipx", (w, h, players, floorH) => {
    const layout = hwatuLayout(w, h, players, 6, { compact: true });
    expect(Math.round(layout.center.h)).toBe(floorH);
    // 버린 패 한 장이 가장 작은 폭으로 든다
    expect(layout.cardRoom).toBeGreaterThanOrEqual(
      cardHeight(HWATU_SHAPE, PILE_MIN_W),
    );
  });
});

describe("나이롱뽕의 긴 상태 글 자리", () => {
  it.each([
    [1280, 720, 4, "under"],
    [667, 375, 2, "under"],
    [568, 320, 2, "line"],
    [390, 844, 4, "tall"],
    [320, 568, 2, "tall"],
    [320, 568, 5, "beside"],
    [640, 360, 4, "under"],
    [568, 320, 4, "line"],
  ] as const)("%i×%i %i명: %s", (w, h, players, notes) => {
    const layout = hwatuLayout(w, h, players, 6, { compact: true });
    expect(layout.notes).toBe(notes);
    expect(layout.cardRoom).toBeGreaterThanOrEqual(
      cardHeight(HWATU_SHAPE, PILE_MIN_W),
    );
  });
});

describe("나이롱뽕의 버린 패", () => {
  it.each([
    [320, 568, 4, 64, false],
    [320, 568, 5, 64, true],
    [360, 640, 4, 72, false],
    [360, 640, 5, 60, true],
    [375, 667, 5, 74, true],
    [390, 664, 4, 78, false],
    [390, 664, 5, 68, true],
    [390, 844, 5, 78, false],
  ])(
    "세운 휴대폰 %i×%i %i명: 폭 %ipx, 장수를 카드 위에 %s",
    (w, h, players, card, onCard) => {
      const layout = hwatuLayout(w, h, players, 6, { compact: true });
      expect(pileSize(layout)).toEqual({ width: card, countOnCard: onCard });
    },
  );
});

describe("눕힌 휴대폰의 다섯 명 판", () => {
  it.each([
    [568, 320],
    [600, 320],
    [640, 360],
    [667, 375],
    [844, 390],
  ])(
    "%i×%i: 자리 판 넷이 차례 순서로 위 한 줄에 서고 바닥이 화면 폭을 쓴다",
    (w, h) => {
      const layout = hwatuLayout(w, h, 5, 6, { compact: true });
      const plates = layout.seats.slice(1).map((s) => s.plate);
      for (const p of plates) expect(p.y).toBe(layout.table.y);
      for (const [i, p] of plates.slice(1).entries())
        expect(p.x).toBeGreaterThanOrEqual(
          (plates[i] as Rect).x + (plates[i] as Rect).w,
        );
      expect(layout.center.w).toBe(layout.table.w);
    },
  );
});

describe("단추 칸", () => {
  it("눕힌 휴대폰은 칸 폭과 상관없이 두 줄로 채운다", () => {
    for (const [w, h] of [
      [568, 320],
      [667, 375],
      [844, 390],
      [932, 430],
    ] as const)
      for (const players of [2, 3, 4, 5])
        expect(
          hwatuLayout(w, h, players, 6, { compact: true }).packedActions,
          `${w}×${h} ${players}명`,
        ).toBe(true);
    expect(hwatuLayout(1280, 800, 4, 6, { compact: true }).packedActions).toBe(
      false,
    );
  });

  it("모든 휴대폰에서 40px 단추 두 줄이 든다", () => {
    for (const [w, h] of [
      [320, 568],
      [360, 640],
      [568, 320],
      [667, 375],
    ] as const)
      for (const compact of [false, true]) {
        const layout = hwatuLayout(w, h, 2, compact ? 6 : 10, { compact });
        expect(layout.actions?.h, `${w}×${h}`).toBeGreaterThanOrEqual(84);
      }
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
