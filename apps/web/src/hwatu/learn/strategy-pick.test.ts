import { describe, expect, it } from "vitest";

import {
  type CardMove,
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

describe("같은 달 빼고 고르기(화투 공용 지름길)", () => {
  it("빼기는 「같은 달」 낱개 둘로 한 번만 하고, 가져오는 카드 셈을 넘기면 50가지다", () => {
    const names = sameMonthShortcuts<CardMove, Scene>(brought).map(
      (s) => s.name,
    );
    expect(names).toHaveLength(50);
    expect(new Set(names).size).toBe(50);
    for (const name of names) {
      expect(name.match(/뺀다/g)).toHaveLength(1);
      expect(name).toMatch(/뺀다 낼 카드 달이 다른 보기와 같은 (아닌 )?보기/);
    }
    // 가져오는 카드 셈이 없으면 먹는 카드 낱개가 빠져 26가지다
    expect(sameMonthShortcuts<CardMove, Scene>()).toHaveLength(26);
  });

  it("「달이 혼자 다른 보기를 빼고 띠를 고른다」는 같은 달 두 장 가운데 띠를 고른다", () => {
    const s = sameMonthShortcuts<CardMove, Scene>(brought).find(
      (x) =>
        x.name ===
        "같은 달 빼고 고르기: 뺀다 낼 카드 달이 다른 보기와 같은 아닌 보기 · 고른다 낼 카드 ribbon 보기",
    );
    expect(
      s?.pick([{ card: "11p" }, { card: "05a" }, { card: "05r" }]),
    ).toEqual([2]);
    // 같은 달이 없으면 빼기를 건너뛰고 띠 둘 가운데 아무거나
    expect(
      s?.pick([{ card: "04r" }, { card: "05r" }, { card: "11p" }]),
    ).toEqual([0, 1]);
  });

  it("먹는 카드 낱개는 낸 카드를 빼고 가져오는 카드로 본다", () => {
    const s = sameMonthShortcuts<CardMove, Scene>(brought).find(
      (x) =>
        x.name ===
        "같은 달 빼고 고르기: 뺀다 낼 카드 달이 다른 보기와 같은 보기 · 고른다 먹는 카드 gwang 보기",
    );
    const scene: Scene = { "03p": ["03p", "03g"], "08p": ["08p"] };
    // 같은 달인 보기(05a·05r)를 빼면 03p·08p가 남고, 그 가운데 광을 먹는 것은 03p
    expect(
      s?.pick(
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
    const name =
      "같은 달 빼고 고르기: 뺀다 낼 카드 달이 다른 보기와 같은 아닌 보기 · 고른다 낼 카드 ribbon 보기";
    expect(hits.get(name)).toBe(6);
    expect(shortcutOk(hits.get(name) ?? 0, problems.length)).toBe(false);
  });
});
