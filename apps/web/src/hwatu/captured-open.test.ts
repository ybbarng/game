// @vitest-environment node
import { HWATU_DECK, splitCaptured } from "@game/hwatu";
import { describe, expect, it } from "vitest";

import { cardHeight, HWATU_SHAPE } from "@/components/card-fx/kind";

import {
  OPEN_HEAD_GAP,
  OPEN_HEAD_H,
  OPEN_INSET,
  type OpenLayout,
  openRect,
  spreadCaptured,
} from "./captured-open";
import { hwatuLayout } from "./table-layout";

const SIZES = [
  [320, 568],
  [320, 640],
  [390, 844],
  [568, 320],
  [1280, 800],
] as const;
const HAND = { 2: 10, 3: 7, 4: 5 } as const;
const CASES = SIZES.flatMap(([w, h]) =>
  ([2, 3, 4] as const).map((players) => [w, h, players] as const),
);

const groupsOf = (ids: readonly string[]) => {
  const { gwang, animal, ribbon, pi } = splitCaptured(ids);
  return Object.entries({ 광: gwang, 열끗: animal, 띠: ribbon, 피: pi }).map(
    ([key, cards]) => ({ key, cards, count: cards.length }),
  );
};
/** 네 종류가 고르게 섞이게 `n`장을 고른다 */
const taken = (n: number) =>
  HWATU_DECK.map((c) => c.id).filter(
    (_, i) => Math.floor(((i + 1) * n) / 48) > Math.floor((i * n) / 48),
  );

/** 뒤에 놓인 카드에 가려지지 않고 보이는 가장 좁은 폭 */
const leastSeen = ({ cards, card }: OpenLayout) =>
  Math.min(
    ...cards.map((c, i) => {
      const next = cards[i + 1];
      return next && next.y === c.y ? Math.min(card, next.x - c.x) : card;
    }),
  );

function spread(w: number, h: number, players: 2 | 3 | 4, count: number) {
  const layout = hwatuLayout(w, h, players, HAND[players]);
  const rect = openRect(layout);
  const width = rect.w - 2 * OPEN_INSET;
  const height = rect.h - 2 * OPEN_INSET - OPEN_HEAD_H - OPEN_HEAD_GAP;
  const open = spreadCaptured(width, height, groupsOf(taken(count)));
  return { layout, rect, width, height, open };
}

describe("먹은 패 펼치기", () => {
  it.each(CASES)(
    "%i×%i %i명: 상자가 위 막대와 가운데 판 사이에 들어 바닥을 가리지 않는다",
    (w, h, players) => {
      const { layout, rect } = spread(w, h, players, 0);
      expect(rect.y).toBeGreaterThanOrEqual(layout.hud.y + layout.hud.h);
      expect(rect.y + rect.h).toBeLessThanOrEqual(layout.center.y);
      expect(rect.x).toBeGreaterThanOrEqual(0);
      expect(rect.x + rect.w).toBeLessThanOrEqual(w);
    },
  );

  it.each(CASES)(
    "%i×%i %i명: 몇 장이든 모두 상자 안에 놓고, 스무 장까지는 하나도 겹치지 않는다",
    (w, h, players) => {
      for (const count of [1, 8, 20, 30, 48]) {
        const { width, height, open } = spread(w, h, players, count);
        expect(open.cards.map((c) => c.id).sort()).toEqual(
          taken(count).toSorted(),
        );
        expect(open.height, `${count}장`).toBeLessThanOrEqual(height);
        for (const c of open.cards) {
          expect(c.x + open.card).toBeLessThanOrEqual(width);
          expect(c.y + cardHeight(HWATU_SHAPE, open.card)).toBeLessThanOrEqual(
            open.height,
          );
        }
        expect(leastSeen(open), `${count}장`).toBeGreaterThanOrEqual(
          count <= 20 ? open.card : 9,
        );
      }
    },
  );

  it("먹은 카드가 없는 묶음은 이름도 두지 않는다", () => {
    const { labels } = spreadCaptured(300, 80, groupsOf(["01g", "02p"]));
    expect(labels.map((l) => l.key)).toEqual(["광", "피"]);
  });

  it("묶음 이름은 그 묶음 첫 카드 바로 앞에 있고 앞 카드와 겹치지 않는다", () => {
    const { open } = spread(320, 640, 3, 20);
    expect(open.labels.map((l) => l.key)).toEqual(["광", "열끗", "띠", "피"]);
    const firsts = groupsOf(taken(20)).map((g) => g.cards[0]);
    for (const [i, label] of open.labels.entries()) {
      const at = open.cards.findIndex((c) => c.id === firsts[i]);
      const first = open.cards[at];
      const before = open.cards[at - 1];
      expect(first?.y).toBe(label.y);
      expect(first?.x).toBeGreaterThan(label.x + label.w);
      if (before?.y === label.y)
        expect(before.x + open.card).toBeLessThan(label.x);
    }
  });
});
