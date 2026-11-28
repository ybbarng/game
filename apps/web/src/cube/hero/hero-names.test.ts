// 첫 화면 시연 꼬리표와 공식 연습 묶음 이름은 해법 카드 이름을 쓴다(2026-11-29 HQ, docs/47 16-41).
import { describe, expect, it } from "vitest";
import { MAP_METHODS, type MapMethodId } from "../learn/solve-map";
import { METHOD_TITLE, PRACTICE_METHODS } from "../practice/stages";
import { HERO_METHODS } from "./methods";

const card = (id: MapMethodId) => {
  const m = MAP_METHODS.find((x) => x.id === id);
  if (!m) throw new Error(id);
  return m.title;
};

/**
 * 시연 해법마다 걷는 단계가 같은 해법 카드. 2×2 배우는 방식(`2-beginner`)은 첫 층 → 코너 자리 → 코너 방향이라
 * 「3×3을 아는 사람」, 공식으로 맞추는 `2-algs`는 첫 층 → 윗면 → 위 층 자리라 「처음 맞추기」다
 */
const HERO_CARD: Record<string, MapMethodId> = {
  "2-beginner": "222-from333",
  "2-algs": "222-beginner",
  "3-beginner": "beginner",
  "3-cfop": "cfop",
  "3-roux": "roux",
  "3-zz": "zz",
  "4-yau": "444-yau",
};

describe("첫 화면 시연 꼬리표의 해법 이름", () => {
  it("해법 공식 이름 「<해법 카드 이름> 해법」이고 별칭은 쓰지 않는다", () => {
    const reduction = card("444-reduction");
    const want = (id: string): string => {
      const fixed = HERO_CARD[id];
      if (fixed) return `${card(fixed)} 해법`;
      // 4×4~7×7 축소법 둘: 괄호는 「3×3처럼」 뒤에 쓰는 3×3 해법
      const finish = id.endsWith("-cfop") ? "cfop" : "beginner";
      return `${reduction}(${card(finish)}) 해법`;
    };
    expect(HERO_METHODS.map((m) => [m.id, m.label])).toEqual(
      HERO_METHODS.map((m) => [m.id, want(m.id)]),
    );
    const aliases = MAP_METHODS.flatMap((m) => (m.alias ? [m.alias] : []));
    for (const m of HERO_METHODS)
      for (const a of aliases)
        expect(m.label).not.toContain(a.replace(/ 해법$/, ""));
  });

  it("공식 연습 묶음 이름은 해법 카드 이름이다", () => {
    expect(PRACTICE_METHODS.map((m) => METHOD_TITLE[m])).toEqual([
      card("beginner"),
      card("cfop"),
      card("zz"),
    ]);
    expect(METHOD_TITLE.beginner).toBe("처음 맞추기");
  });
});
