// @vitest-environment node
import { describe, expect, it } from "vitest";

import { type Rect, rectsOverlap } from "./compute-layout";
import { openHandsLayout } from "./open-hands";

/** 위쪽 다시 보기 막대를 뺀 판의 크기. 막대는 좁은 세로 화면에서 두 줄(약 98px), 그 밖은 한 줄(약 62px)이다 */
const STAGES = [
  [320, 470],
  [320, 542],
  [360, 642],
  [390, 746],
  [430, 834],
  [568, 258],
  [667, 313],
  [740, 298],
  [844, 328],
  [768, 962],
  [1024, 706],
  [1280, 658],
  [1440, 838],
] as const;

interface Table {
  playerCount: number;
  full: number;
  /** 바닥 카드 석 장까지 든 주공의 `offset` */
  declarer?: number;
}

/** 마이티 인원마다 나눠 주는 장수, 주공이 바닥 카드를 받은 걸음, 하트(넷이 13장) */
const TABLES: Table[] = [
  { playerCount: 5, full: 10, declarer: 1 },
  { playerCount: 5, full: 10, declarer: 2 },
  { playerCount: 5, full: 10, declarer: 4 },
  { playerCount: 2, full: 13 },
  { playerCount: 3, full: 10 },
  { playerCount: 4, full: 10 },
  { playerCount: 5, full: 10 },
  { playerCount: 6, full: 10 },
  { playerCount: 7, full: 10 },
  { playerCount: 4, full: 13 },
];

const inputOf = (
  [width, height]: readonly [number, number],
  { playerCount, full, declarer }: Table,
  handCount = full,
) => ({
  width,
  height,
  playerCount,
  handCount,
  fullHand: full,
  counts: Array.from({ length: playerCount }, (_, offset) =>
    offset === declarer ? full + 3 : full,
  ),
  chip: { w: 28, h: 19 },
  played: true,
});

/** 화면에 보이는 것마다 이름과 자리. 내 손패는 가장 높은 카드부터 아래 전부로 본다 */
function shown(input: ReturnType<typeof inputOf>): [string, Rect][] {
  const { layout, boxes } = openHandsLayout(input);
  const { card, slots } = layout.trick;
  const hand = layout.hand;
  const xs = hand.slots.map((s) => s.x);
  const left = Math.min(...xs) - hand.card.w / 2;
  // `hand.top`은 카드를 들어 올릴 자리까지 센다. 다시 보기에서는 들어 올리지 않는다
  const top = Math.min(...hand.slots.map((s) => s.y)) - hand.card.h / 2;
  return [
    ...layout.seats
      .slice(1)
      .map((s): [string, Rect] => [`자리 판 ${s.offset}`, s.plate]),
    ["내 자리 판", layout.myPlate],
    ...boxes.flatMap((b, i): [string, Rect][] =>
      b ? [[`펼친 패 ${i}`, b]] : [],
    ),
    ...slots.map((s, i): [string, Rect] => [
      `낸 카드 ${i}`,
      { x: s.x - card.w / 2, y: s.y - card.h / 2, ...card },
    ]),
    [
      "내 손패",
      {
        x: left,
        y: top,
        w: Math.max(...xs) + hand.card.w / 2 - left,
        h: input.height - top,
      },
    ],
  ];
}

describe("다시 보기의 펼친 패 자리", () => {
  it.each(TABLES)(
    "$playerCount 명, $full 장: 어느 화면에서도 자리 판·펼친 패·낸 카드·내 손패가 서로 가리지 않고 화면 안에 있다",
    (table) => {
      const problems: string[] = [];
      for (const stage of STAGES) {
        const items = shown(inputOf(stage, table));
        const at = `${stage[0]}×${stage[1]}`;
        items.forEach(([name, a], i) => {
          if (a.x < 0 || a.x + a.w > stage[0] || a.y < 0)
            problems.push(`${at} ${name} 화면 밖`);
          for (const [other, b] of items.slice(i + 1)) {
            // 평소 배치의 낸 카드끼리는 본디 조금 포개 놓는다
            if (name.startsWith("낸") && other.startsWith("낸")) continue;
            if (rectsOverlap(shrink(a), shrink(b)))
              problems.push(`${at} ${name} × ${other}`);
          }
        });
      }
      expect(problems).toEqual([]);
    },
  );

  it("카드를 낼 때마다 자리가 옮겨 다니지 않게, 손패가 줄어도 자리 판과 펼친 패는 그대로다", () => {
    for (const stage of STAGES)
      for (const table of TABLES) {
        const full = openHandsLayout(inputOf(stage, table));
        const few = openHandsLayout(inputOf(stage, table, 2));
        expect(few.boxes).toEqual(full.boxes);
        expect(few.layout.seats).toEqual(full.layout.seats);
        expect(few.layout.hand.slots).toHaveLength(2);
      }
  });

  it("넓은 화면은 평소 자리를 지키고, 좁은 휴대폰의 다섯 명은 한 사람을 한 칸으로 모은다", () => {
    const five = { playerCount: 5, full: 10 };
    expect(openHandsLayout(inputOf([1280, 658], five)).gathered).toBe(false);
    expect(openHandsLayout(inputOf([320, 542], five)).gathered).toBe(true);
  });

  it("효과 글자는 바닥이 한쪽으로 치우친 배치에서도 화면 가운데에 뜬다", () => {
    for (const stage of STAGES)
      for (const table of TABLES) {
        const { effectAt } = openHandsLayout(inputOf(stage, table));
        expect(
          effectAt.x,
          `${stage[0]}×${stage[1]} ${table.playerCount}명`,
        ).toBeCloseTo(stage[0] / 2);
      }
  });

  it("원카드: 펼친 패가 많아도 가운데 더미를 둘 자리(80px)가 남는다", () => {
    for (const [width, height] of STAGES)
      for (const playerCount of [2, 3, 4, 5]) {
        // 화면 높이가 320px인 휴대폰을 눕히면 다섯 명의 9장씩은 겹쳐도 들지 않는다
        if (playerCount === 5 && height === 258) continue;
        const { layout, boxes, chip } = openHandsLayout({
          width,
          height,
          playerCount,
          handCount: 7,
          fullHand: 7,
          counts: Array<number>(playerCount).fill(9),
          chip: { w: 22, h: 30 },
          tightChip: { w: 14, h: 30, over: 8 },
          played: false,
        });
        const at = `${width}×${height} ${playerCount}명`;
        expect(layout.center.h, at).toBeGreaterThanOrEqual(
          height < 400 ? 60 : 80,
        );
        for (const box of boxes)
          if (box) {
            expect(rectsOverlap(box, layout.center), at).toBe(false);
            expect(box.y + box.h, at).toBeLessThanOrEqual(layout.hand.top);
            // 겹쳐 놓은 줄의 마지막 카드는 상자보다 더 나온다
            const cards = { ...box, w: box.w + (chip.over ?? 0) };
            expect(cards.x + cards.w, at).toBeLessThanOrEqual(width);
            for (const { plate } of layout.seats.slice(1))
              expect(rectsOverlap(cards, plate), at).toBe(false);
          }
      }
  });

  it("부른 공약을 적을 셋째 줄이 들게, 자리 판 높이는 44px 이상이다", () => {
    for (const stage of STAGES)
      for (const table of TABLES)
        for (const { plate } of openHandsLayout(
          inputOf(stage, table),
        ).layout.seats.slice(1))
          expect(
            plate.h,
            `${stage[0]}×${stage[1]} ${table.playerCount}명`,
          ).toBeGreaterThanOrEqual(44);
  });
});

/** 맞닿은 것을 겹친 것으로 세지 않게 반 픽셀씩 줄인다 */
function shrink({ x, y, w, h }: Rect): Rect {
  return { x: x + 0.5, y: y + 0.5, w: w - 1, h: h - 1 };
}
