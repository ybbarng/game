import { describe, expect, test } from "vitest";

import { courseSizes, METHOD_COURSES } from "./courses";
import { F2L_GROUP_LESSONS } from "./lessons-f2l";
import { ZZ_COLL_LESSONS } from "./lessons-zz-coll";

/** 「F2L 짝」 뒤 F2L 갈래 강 넷(docs/47 16-87) */
const F2L_GROUP_IDS = F2L_GROUP_LESSONS.map((l) => l.id);

import {
  COURSE_CARD_BEFORE,
  courseCardsFor,
  courseOwner,
  lessonNo,
  lessonNumber,
  methodLessons,
} from "./method-lessons";
import {
  edgeById,
  MAP_METHODS,
  type MapMethodId,
  methodSize,
} from "./solve-map";

const method = (id: MapMethodId) =>
  MAP_METHODS.find((m) => m.id === id) as (typeof MAP_METHODS)[number];
/** 묶음마다 [단계 id들, 강 id들] */
const shape = (id: MapMethodId) =>
  methodLessons(method(id)).groups.map((g) => [
    g.edges.map((e) => e.id),
    g.lessons,
  ]);

describe("해법 화면 강 번호(2026-11-29 HQ)", () => {
  /** 화면 차례대로 강 줄마다 번호(가져온 강은 undefined) */
  const numbers = (m: (typeof MAP_METHODS)[number]) => {
    const r = methodLessons(m);
    return [...r.front, ...r.groups.flatMap((g) => g.lessons), ...r.tail].map(
      (id) => [id, lessonNumber(m, id)] as const,
    );
  };

  test("해법 화면 강 번호가 겹치지 않는다: 번호는 이 해법 강의의 강에만, 다른 강의에서 가져온 강은 번호 없음", () => {
    for (const m of MAP_METHODS) {
      const ns = numbers(m).flatMap(([, n]) => (n === undefined ? [] : [n]));
      expect(new Set(ns).size, m.id).toBe(ns.length);
    }
    // 2단계 OLL·PLL: 십자·F2L 강(3×3 십자와 F2L 강의)은 번호 없음, 이 강의 강은 1~7
    expect(numbers(method("two-look"))).toEqual([
      ["333-2look-intro", 1],
      ["333-2look-map", 2],
      ["cfop-cross", undefined],
      ["333-cross-last", undefined],
      ["333-cross-order", undefined],
      ["333-cross-eight", undefined],
      ["cfop-f2l-pair", undefined],
      ...F2L_GROUP_IDS.map((id) => [id, undefined]),
      ["333-2look-cross", 3],
      ["333-2look-face", 4],
      ["333-2look-corners", 5],
      ["333-2look-edges", 6],
      ["333-2look-finale", 7],
    ]);
  });

  test("강의의 주인 해법 화면은 강 번호가 1부터 빠짐없이 차례로 이어진다(CFOP 마지막 강이 21 대신 73으로 뛰던 것, 2026-12-05 점검)", () => {
    const broken = MAP_METHODS.flatMap((m) => {
      if (!m.course || courseOwner(m.course) !== m) return [];
      const ns = numbers(m).flatMap(([, n]) => (n === undefined ? [] : [n]));
      return ns.every((n, i) => n === i + 1)
        ? []
        : [`${m.id}: ${ns.join(",")}`];
    });
    expect(broken).toEqual([]);
    // 다른 카드에만 보이는 강은 주인 화면 번호 뒤로 잇는다
    // 십자·F2L 강 둘을 「3×3 십자와 F2L」 강의로 옮겨 21에서 19(docs/60 3절)
    expect(lessonNo("cfop-finale")).toBe(19);
    // 해법 카드가 없는 강의도 강의 차례로 1부터
    expect(lessonNo("cfop-cross")).toBe(1);
    expect(lessonNo("cfop-f2l-pair")).toBe(5);
    expect(lessonNo("222-beginner-finale")).toBe(6);
    expect(lessonNo("333-start")).toBeUndefined();
  });
});

describe("해법 화면: 단계 줄 아래 강(docs/47 16-42)", () => {
  test("CFOP(1LLL)의 1LLL 단계 줄 아래는 소개 → OLL 강 50 → 알아보기(docs/47 16-73)", () => {
    const g = methodLessons(method("cfop-1lll")).groups.find((x) =>
      x.edges.some((e) => e.id === "1lll"),
    );
    expect(g?.lessons).toEqual(edgeById("1lll")?.lessons);
    expect(g?.lessons.length).toBe(52);
    expect(g?.lessons.slice(0, 2)).toEqual(["cfop-1lll-intro", "cfop-1lll-o2"]);
  });

  test("단계 하나에 강 하나: 처음 맞추기는 일곱 단계마다 그 단계 강, 「안전한 회전」은 맨 앞", () => {
    const r = methodLessons(method("beginner"));
    expect(r.front).toEqual(["333-beginner-map", "333-safe-turns"]);
    expect(shape("beginner")).toEqual([
      [["cross"], ["333-white-cross"]],
      [["first-corners"], ["333-first-corners-up"]],
      [["second-layer"], ["333-second-layer"]],
      [["beginner-yellow-cross"], ["333-ll-cross"]],
      [["beginner-edges"], ["333-ll-edges"]],
      [["beginner-corner-place"], ["333-ll-corner-place"]],
      [["beginner-corner-twist"], ["333-ll-corner-twist"]],
    ]);
    expect(r.tail).toEqual(["333-beginner-finale"]);
  });

  test("강 하나가 단계 여럿: CFOP OLL·PLL과 루 CMLL 둘·LSE 셋은 묶어 그 아래 강 하나", () => {
    const cfop = methodLessons(method("cfop"));
    expect(cfop.front).toEqual(["cfop-overview", "cfop-map"]);
    expect(shape("cfop")).toEqual([
      // 십자·F2L은 「3×3 십자와 F2L」 강의의 강(docs/60 3절)
      [
        ["cross"],
        ["cfop-cross", "333-cross-last", "333-cross-order", "333-cross-eight"],
      ],
      [["f2l"], ["cfop-f2l-pair", ...F2L_GROUP_IDS]],
      [
        ["oll", "pll"],
        [
          "cfop-full",
          "cfop-pll-edges",
          "cfop-pll-corners",
          "cfop-pll-adjacent",
          "cfop-pll-diagonal",
          "cfop-pll-g",
          "cfop-pll-recognize",
          "cfop-oll-ocll",
          "cfop-oll-tscw",
          "cfop-oll-ccp",
          "cfop-oll-ifish",
          "cfop-oll-knight",
          "cfop-oll-l",
          "cfop-oll-bolt",
          "cfop-oll-dot",
          "cfop-oll-recognize",
        ],
      ],
    ]);
    expect(cfop.tail).toEqual(["cfop-finale"]);
    expect(shape("roux")).toEqual([
      [["roux-fb"], ["roux-fb"]],
      [["roux-sb"], ["roux-sb"]],
      [["roux-co", "roux-cp"], ["roux-cmll"]],
      [["lse-eo", "lse-ulur", "lse-ep"], ["roux-lse"]],
    ]);
    expect(methodLessons(method("roux")).front).toEqual([
      "roux-intro",
      "roux-map",
    ]);
  });

  test("단계 하나를 강 여럿: ZZ EO라인과 5×5 엣지는 그 단계 아래 강 차례대로 모두", () => {
    expect(shape("zz")[0]).toEqual([["eoline"], ["zz-eo", "zz-eoline"]]);
    expect(shape("555-reduction")[1]).toEqual([
      ["555-edges"],
      ["555-edges", "555-last-two-edges"],
    ]);
  });

  test("강의에 없는 단계는 그 단계를 가르치는 앞 강의의 강(진도 밝기와 같은 판정)", () => {
    // 아래 두 층은 「3×3 십자와 F2L」 강의의 강(docs/60 3절 2번)
    expect(shape("two-look").slice(0, 2)).toEqual([
      [
        ["cross"],
        ["cfop-cross", "333-cross-last", "333-cross-order", "333-cross-eight"],
      ],
      [["f2l"], ["cfop-f2l-pair", ...F2L_GROUP_IDS]],
    ]);
    // 마지막 층 네 걸음은 걸음마다 강 하나(docs/47 16-41)
    expect(shape("two-look").slice(2)).toEqual([
      [["two-look-cross"], ["333-2look-cross"]],
      [["two-look-face"], ["333-2look-face"]],
      [["two-look-corners"], ["333-2look-corners"]],
      [["two-look-edges"], ["333-2look-edges"]],
    ]);
    // 페트루스 F2L 마무리와 ZZ(COLL·EPLL)의 COLL은 2026-12-02부터 강이 있다(COLL은 docs/47 16-60)
    expect(shape("zz-coll")).toContainEqual([
      ["coll"],
      ZZ_COLL_LESSONS.map((l) => l.id),
    ]);
    expect(shape("petrus")).toContainEqual([
      ["petrus-f2l"],
      ["petrus-f2l-finish"],
    ]);
  });

  test("같은 강의를 쓰는 두 카드: 오르테가 화면은 「오르테가 소개」만, 2×2 처음 맞추기 화면에는 그 강이 없다", () => {
    const r = methodLessons(method("ortega"));
    expect(r.front).toEqual([]);
    expect(r.tail).toEqual([]);
    expect(shape("ortega")).toEqual([
      [["ortega-face", "ortega-oll", "ortega-pbl"], ["222-ortega"]],
    ]);
    const beginner = methodLessons(method("222-beginner"));
    expect(beginner.front).toEqual(["222-intro", "222-beginner-map"]);
    expect(beginner.tail).toEqual(["222-beginner-finale"]);
    expect(beginner.own).toEqual([
      "222-intro",
      "222-beginner-map",
      "222-first-layer-up",
      "222-top-face",
      "222-top-layer",
      "222-beginner-finale",
    ]);
  });

  test("강의의 강은 그 강의를 쓰는 기본 카드 화면들에 빠짐없이 한 번씩, 주인 화면에서는 강의 차례 그대로 보인다", () => {
    for (const c of METHOD_COURSES) {
      const owner = courseOwner(c.id);
      if (!owner) continue;
      const mine = new Set(c.lessons.map((l) => l.id));
      const shown = (m: (typeof MAP_METHODS)[number]) => {
        const r = methodLessons(m);
        return [
          ...r.front,
          ...r.groups.flatMap((g) => g.lessons),
          ...r.tail,
        ].filter((l) => mine.has(l));
      };
      const ownerSeen = shown(owner);
      expect(ownerSeen, c.id).toEqual(
        c.lessons.map((l) => l.id).filter((l) => ownerSeen.includes(l)),
      );
      // 기본 카드들, 기본 카드가 없으면 주인인 접힌 카드
      const base = MAP_METHODS.filter((m) => m.course === c.id && !m.extra);
      const cards = base.length > 0 ? base : [owner];
      // 같은 강의의 갈래 카드(ZZ와 ZZ(COLL·EPLL))는 주인과 같은 단계(EO라인·블록)를 지나 그 강을 함께 보인다. 그 강을
      // 빼면 카드끼리 강이 겹치지 않는다
      const sharedLessons = (m: (typeof MAP_METHODS)[number]) =>
        methodLessons(owner)
          .groups.filter((g) => g.edges.some((e) => m.edges.includes(e.id)))
          .flatMap((g) => g.lessons);
      const all = cards.flatMap((m) =>
        m === owner
          ? shown(m)
          : shown(m).filter((l) => !sharedLessons(m).includes(l)),
      );
      expect([...all].sort(), c.id).toEqual(c.lessons.map((l) => l.id).sort());
    }
  });
});

describe("해법 배우기 첫 화면: 모든 강의에 카드가 있다", () => {
  test("강의마다 그 크기 탭마다 주인 해법 카드나 강의 카드가 있다", () => {
    for (const c of METHOD_COURSES)
      for (const size of courseSizes(c)) {
        const owner = courseOwner(c.id);
        const byMethod = owner !== undefined && methodSize(owner) === size;
        const byCourse = courseCardsFor(size).includes(c);
        expect([c.id, size, byMethod || byCourse]).toEqual([c.id, size, true]);
      }
  });

  test("지도 자료가 없는 강의는 3×3 십자와 F2L·블라인드(3×3)와 6×6·7×7 축소법(6×6·7×7)뿐이다", () => {
    expect(courseCardsFor(3).map((c) => c.id)).toEqual([
      "333-cross-f2l",
      "bld-op",
    ]);
    // 3×3 십자와 F2L 카드는 3×3 큰 길 차례대로 2단계 OLL·PLL 카드 바로 앞(docs/60 3절)
    expect(COURSE_CARD_BEFORE).toEqual({ "333-cross-f2l": "two-look" });
    expect(courseCardsFor(6).map((c) => c.id)).toEqual(["big-666-777"]);
    expect(courseCardsFor(7).map((c) => c.id)).toEqual(["big-666-777"]);
    for (const n of [2, 4, 5]) expect(courseCardsFor(n)).toEqual([]);
  });
});
