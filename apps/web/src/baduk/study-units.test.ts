// 바둑 수 배우기 단원 짜임(study-units.ts, docs/25 7절): 배우는 차례, 모든 묶음·읽는 단원이 꼭 한 번씩, 단원 안은 쉬운 것부터.
import { describe, expect, it } from "vitest";
import { BADUK_FUSEKI_SET } from "./fuseki";
import { BADUK_JOSEKI_SET } from "./joseki";
import { BADUK_PUZZLE_SETS } from "./puzzles";
import { BADUK_STUDY_LESSONS } from "./study-lessons";
import {
  BADUK_STUDY_UNITS,
  unitItemIds,
  unitOf,
  unitSets,
} from "./study-units";

describe("바둑 수 배우기 단원 짜임", () => {
  it("배우는 차례는 기초 → 수읽기와 맥 → 포석 → 정석 → 중반 → 끝내기다", () => {
    expect(BADUK_STUDY_UNITS.map((u) => u.id)).toEqual([
      "basics",
      "tactics",
      "fuseki",
      "joseki",
      "middle",
      "endgame",
    ]);
  });

  it("문제 묶음·읽는 단원·따라 두기 묶음이 모두 꼭 한 단원에 한 번씩 들어 있다", () => {
    const items = BADUK_STUDY_UNITS.flatMap((u) => u.items);
    expect(new Set(items).size).toBe(items.length);
    expect([...items].sort()).toEqual(
      [
        ...BADUK_PUZZLE_SETS.map((s) => s.id),
        ...BADUK_STUDY_LESSONS.map((l) => l.id),
        BADUK_JOSEKI_SET.id,
        BADUK_FUSEKI_SET.id,
      ].sort(),
    );
  });

  it("단원마다 문제나 따라 두기가 있고, 읽는 단원은 그것을 익히는 묶음보다 앞에 있다", () => {
    for (const unit of BADUK_STUDY_UNITS) {
      expect(unit.items.some((i) => !i.startsWith("lesson-"))).toBe(true);
      expect(unitItemIds(unit).length).toBeGreaterThan(5);
    }
    const order = (unit: string, item: string) =>
      BADUK_STUDY_UNITS.find((u) => u.id === unit)?.items.indexOf(item) ?? -1;
    // 단원 글이 그 묶음 이름을 처음 알린다(긴 축, 수상전, 팻감, 끝내기 크기)
    expect(order("tactics", "lesson-ladder")).toBeLessThan(
      order("tactics", "long-ladder"),
    );
    expect(order("middle", "lesson-middle")).toBeLessThan(
      order("middle", "race"),
    );
    // 수상전 응용(끝까지 두어 따내기)은 첫 수 하나로 푸는 수상전 다음
    expect(order("middle", "race")).toBeLessThan(order("middle", "race-apply"));
    expect(order("middle", "lesson-ko-fight")).toBeLessThan(
      order("middle", "ko-threat"),
    );
    expect(order("endgame", "lesson-endgame")).toBe(0);
  });

  it("단원 화면의 묶음 이름은 단원 안에서 겹치지 않는다(이어진 읽는 단원은 「단원 읽기」 하나로 묶인다)", () => {
    for (const unit of BADUK_STUDY_UNITS) {
      const titles = unitSets(unit).map((s) => s.title);
      expect(new Set(titles).size).toBe(titles.length);
    }
    expect(
      unitSets(BADUK_STUDY_UNITS[4] as (typeof BADUK_STUDY_UNITS)[number])[0]
        ?.labels,
    ).toEqual([
      "중반: 수상전과 행마",
      "패로 버티기",
      "수상전: 유가무가와 큰 눈",
    ]);
  });

  it("문제·수순·읽는 단원 id로 그것이 든 단원을 찾는다", () => {
    expect(unitOf("race-1")?.id).toBe("middle");
    expect(unitOf("lesson-joseki")?.id).toBe("joseki");
    expect(unitOf(BADUK_FUSEKI_SET.lines[0]?.id ?? "")?.id).toBe("fuseki");
    expect(unitOf("endgame-four-12")?.id).toBe("endgame");
  });
});
