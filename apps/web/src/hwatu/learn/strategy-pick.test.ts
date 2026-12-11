import { cardOf, HWATU_DECK } from "@game/hwatu";
import { describe, expect, it } from "vitest";

import {
  type CardMove,
  SAME_MONTH_PREFIX,
  sameMonthShortcuts,
  shortcutHits,
  shortcutOk,
} from "./strategy-pick";

/** 시험 장면: 낼 카드마다 가져오는 카드(낸 카드 포함) */
type Scene = Record<string, string[]>;
const brought = (scene: Scene, m: CardMove) => scene[m.card] ?? [m.card];

/** 민화투 복기 리뷰에서 드러난 꼴: 정답은 다른 보기와 달이 같은 두 장 가운데 띠, 나머지 하나는 달이 혼자 다르다 */
const sameMonthRibbon = (month: string, other: string) => ({
  options: [{ card: `${month}r` }, { card: `${month}a` }, { card: other }],
  at: 0,
});

const named = (name: string) => {
  const s = sameMonthShortcuts<CardMove, Scene>(brought).find(
    (x) => x.name === `${SAME_MONTH_PREFIX}: ${name}`,
  );
  if (!s) throw new Error(`없는 지름길: ${name}`);
  return s;
};

describe("같은 달 빼고 고르기(화투 공용 지름길)", () => {
  it("빼기 둘 × (아무거나 + 고르는 겉모습 스물하나)으로, 가져오는 카드 셈을 넘기면 44가지다", () => {
    const names = sameMonthShortcuts<CardMove, Scene>(brought).map(
      (s) => s.name,
    );
    expect(names).toHaveLength(44);
    expect(new Set(names).size).toBe(44);
    for (const name of names)
      expect(name).toMatch(
        /^같은 달 빼고 고르기: (같은 달인 보기를|달이 혼자 다른 보기를) 빼고 .+ 고른다$/,
      );
    // 가져오는 카드 셈이 없으면 먹는 보기·먹는 카드 종류·먹지 않는 종류가 빠져 2 × 11 = 22가지다
    expect(sameMonthShortcuts<CardMove, Scene>()).toHaveLength(22);
  });

  it("단독 지름길로 쓰는 단서(피를 아끼기, 그 종류를 먹지 않기)는 남기고, 바닥 카드를 먹지 않는 보기와 빼고 나서 다시 같은 달인지로 고르기는 없다", () => {
    const names = sameMonthShortcuts<CardMove, Scene>(brought).map(
      (s) => s.name,
    );
    for (const name of names) {
      expect(name).not.toContain("바닥 카드를 먹지 않는");
      expect(name.match(/같은 달|달이 혼자/g)).toHaveLength(2);
    }
    expect(names).toContain(
      `${SAME_MONTH_PREFIX}: 달이 혼자 다른 보기를 빼고 피가 아닌 보기를 고른다`,
    );
    expect(names).toContain(
      `${SAME_MONTH_PREFIX}: 같은 달인 보기를 빼고 피를 먹지 않는 보기를 고른다`,
    );
  });

  it("지운 넷(같은 달로 뺀 뒤 다시 같은 달인지로 고르기)은 모든 보기 꼴에서 빼기만과 같은 보기를 고른다", () => {
    const sameMonthAs = (m: CardMove, shown: readonly CardMove[]) =>
      shown.some(
        (o) => o !== m && cardOf(o.card).month === cardOf(m.card).month,
      );
    // 예전 셈: 빼고(남는 것이 없으면 건너뛰고) 고른다(남는 것이 없으면 건너뛴다)
    const old = (
      shown: readonly CardMove[],
      dropSame: boolean,
      pickSame: boolean,
    ) => {
      let left = shown.map((_, k) => k);
      const keep = (ok: (k: number) => boolean) => {
        const next = left.filter(ok);
        if (next.length > 0) left = next;
      };
      keep((k) => sameMonthAs(shown[k] as CardMove, shown) !== dropSame);
      keep((k) => sameMonthAs(shown[k] as CardMove, shown) === pickSame);
      return left;
    };
    const dropOnly = {
      true: named("같은 달인 보기를 빼고 남은 보기 가운데 아무거나 고른다"),
      false: named(
        "달이 혼자 다른 보기를 빼고 남은 보기 가운데 아무거나 고른다",
      ),
    };
    // 보기 둘·셋의 달 꼴을 모두: 첫 카드부터 차례로 달마다 한 장씩 골라 만든 보기
    const ids = HWATU_DECK.map((c) => c.id);
    const byMonth = (m: number) =>
      ids.find((id) => cardOf(id).month === m) as string;
    const second = (m: number) =>
      ids.filter((id) => cardOf(id).month === m)[1] as string;
    const shapes: CardMove[][] = [];
    for (const a of [1, 2])
      for (const b of [1, 2, 3])
        for (const c of [null, 1, 2, 3, 4]) {
          const months = c === null ? [a, b] : [a, b, c];
          const used = new Set<number>();
          shapes.push(
            months.map((m) => {
              const card = used.has(m) ? second(m) : byMonth(m);
              used.add(m);
              return { card };
            }),
          );
        }
    let checked = 0;
    for (const shown of shapes)
      for (const dropSame of [true, false])
        for (const pickSame of [true, false]) {
          expect(old(shown, dropSame, pickSame)).toEqual(
            dropOnly[`${dropSame}`].pick(shown),
          );
          checked++;
        }
    expect(checked).toBe(shapes.length * 4);
  });

  it("「달이 혼자 다른 보기를 빼고 띠를 고른다」는 같은 달 두 장 가운데 띠를 고른다", () => {
    const s = named("달이 혼자 다른 보기를 빼고 띠를 고른다");
    expect(s.pick([{ card: "11p" }, { card: "05a" }, { card: "05r" }])).toEqual(
      [2],
    );
    // 같은 달이 없으면 빼기를 건너뛰고 띠 둘 가운데 아무거나
    expect(s.pick([{ card: "04r" }, { card: "05r" }, { card: "11p" }])).toEqual(
      [0, 1],
    );
  });

  it("「광을 먹는 보기를 고른다」는 낸 카드를 빼고 가져오는 카드로 본다", () => {
    const s = named("같은 달인 보기를 빼고 광을 먹는 보기를 고른다");
    const scene: Scene = { "03p": ["03p", "03g"], "08p": ["08p"] };
    // 같은 달인 보기(05a·05r)를 빼면 03p·08p가 남고, 그 가운데 광을 먹는 것은 03p
    expect(
      s.pick(
        [{ card: "05a" }, { card: "05r" }, { card: "03p" }, { card: "08p" }],
        scene,
      ),
    ).toEqual([2]);
  });

  it("공용 지름길 셈(shortcutHits)이 같은 달 꼴로 몰린 묶음을 잡는다", () => {
    const problems = [
      sameMonthRibbon("04", "11p"),
      sameMonthRibbon("05", "01g"),
      sameMonthRibbon("06", "08a"),
      sameMonthRibbon("07", "12d"),
      sameMonthRibbon("09", "02r"),
      sameMonthRibbon("10", "03p"),
    ];
    const hits = shortcutHits<CardMove, Scene>(problems, () => [], brought);
    const name = `${SAME_MONTH_PREFIX}: 달이 혼자 다른 보기를 빼고 띠를 고른다`;
    expect(hits.get(name)).toBe(6);
    expect(shortcutOk(hits.get(name) ?? 0, problems.length)).toBe(false);
  });
});
