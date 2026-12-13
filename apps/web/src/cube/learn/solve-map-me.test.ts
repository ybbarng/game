// 해법 지도의 내 기록(solve-map-me.ts): 진행 기록·공식 연습 기록·혼자 맞추기 구간을 지도 길에 겹치는지 본다.
import { describe, expect, it } from "vitest";

import type { SolveRecord } from "../records";
import { COURSES } from "./courses";
import { F2L_TEACH_GROUPS } from "./f2l-teach";
import { CROSS_LESSONS } from "./lessons-cross-f2l";
import { ZZ_COLL_LESSONS } from "./lessons-zz-coll";
import type { LearnProgress } from "./progress";
import { edgeById, MAP_METHODS, type MapEdge, methodStages } from "./solve-map";
import { DEMO_PROGRESS, DEMO_RECORDS, DEMO_TRAIN } from "./solve-map-demo";
import {
  arrowLit,
  cellLit,
  edgeProgress,
  edgeTrain,
  methodSolo,
  stageProgress,
  teachingLessons,
} from "./solve-map-me";

const method = (id: string) =>
  MAP_METHODS.find((m) => m.id === id) as (typeof MAP_METHODS)[number];
const edge = (id: string) => edgeById(id) as MapEdge;
const courseOf = (id: string) =>
  COURSES.find((c) => c.lessons.some((l) => l.id === id))?.id;
const done = { passed: [], done: true };

describe("진도 밝기", () => {
  it("걸음을 가르치는 강은 해법 과정의 강, 과정에 없으면 걸음의 첫 강이 든 과정의 강이다", () => {
    expect([
      teachingLessons(edge("cross"), method("cfop"), courseOf),
      teachingLessons(edge("cross"), method("beginner"), courseOf),
      // 2단계 과정엔 십자 강이 없어 걸음의 첫 강이 든 강의(3×3 십자와 F2L)의 강
      teachingLessons(edge("cross"), method("two-look"), courseOf),
      // 코너 방향 먼저: 옆면 맞추기는 초보자 강, 코너 방향은 코너 방향 먼저 강
      teachingLessons(
        edge("beginner-edges"),
        method("beginner-twist-first"),
        courseOf,
      ),
      teachingLessons(
        edge("twist-first"),
        method("beginner-twist-first"),
        courseOf,
      ),
      teachingLessons(edge("petrus-f2l"), method("petrus"), courseOf),
      teachingLessons(edge("coll"), method("zz-coll"), courseOf),
    ]).toEqual([
      // CFOP 강의에도 십자 강이 없다(3×3 십자와 F2L 강의로 옮김, docs/60 3절)
      CROSS_LESSONS,
      ["333-safe-turns", "333-white-cross"],
      CROSS_LESSONS,
      ["333-ll-edges"],
      ["333-tf-twist"],
      ["petrus-f2l-finish"],
      // ZZ(COLL·EPLL)의 COLL은 2026-12-02부터 강이 있다(docs/47 16-60)
      ZZ_COLL_LESSONS.map((l) => l.id),
    ]);
  });

  it("강을 모두 마치면 완료, 하나라도 시작했으면 배우는 중, 강이 없는 걸음은 늘 아직이다", () => {
    const half: LearnProgress = { lessons: { "333-white-cross": done } };
    const all: LearnProgress = {
      lessons: Object.fromEntries(
        COURSES.flatMap((c) => c.lessons).map((l) => [l.id, done]),
      ),
    };
    const p = (e: string, m: string, pr: LearnProgress) =>
      edgeProgress(edge(e), method(m), pr, courseOf);
    expect([
      p("cross", "beginner", DEMO_PROGRESS),
      p("beginner-yellow-cross", "beginner", DEMO_PROGRESS),
      p("beginner-edges", "beginner", DEMO_PROGRESS),
      p("cross", "beginner", half),
      p("cross", "cfop", half),
      p("1lll", "cfop-1lll", all),
      p("twist-first-place", "beginner-twist-first", all),
      p("petrus-f2l", "petrus", all),
      p("coll", "zz-coll", all),
    ]).toEqual([
      "done",
      "learning",
      "none",
      "learning",
      "none",
      // CFOP(1LLL)의 1LLL도 강이 생겨(2026-12-03, docs/47 16-73) 모두 마치면 완료다. 강이 없는 걸음은 이제 없다
      "done",
      "done",
      "done",
      "done",
    ]);
  });

  it("카드 칸(큰 단계)은 강이 있는 걸음을 모두 마쳐야 완료다(2단계: 십자·F2L 완료, 노란 십자 완료, 노란 면 배우는 중)", () => {
    const m = method("two-look");
    const pr: LearnProgress = {
      lessons: {
        ...Object.fromEntries(CROSS_LESSONS.map((id) => [id, done])),
        // F2L 걸음은 「F2L 짝」과 갈래 강 넷(docs/47 16-87)
        ...Object.fromEntries(F2L_TEACH_GROUPS.map((g) => [g.lesson, done])),
        // 걸음마다 강 하나(docs/47 16-41)
        "333-2look-cross": done,
        "333-2look-face": { passed: [3], done: false },
      },
    };
    expect(
      methodStages(m).map(
        (s) => `${s.to}:${stageProgress(s.edges, m, pr, courseOf)}`,
      ),
    ).toEqual([
      "cross:done",
      "f2l:done",
      "yellow-cross:done",
      "oll:learning",
      "pll-corners:none",
      "solved:none",
    ]);
  });

  it("다 섞임 칸은 늘 밝고, 그 밖의 칸은 완료일 때만, 들어오는 화살표는 배우는 중부터 밝다", () => {
    expect(
      (["none", "learning", "done"] as const).map((p) => [
        cellLit(true, p),
        cellLit(false, p),
        arrowLit(p),
      ]),
    ).toEqual([
      [true, false, false],
      [true, false, true],
      [true, true, true],
    ]);
  });
});

describe("공식 연습", () => {
  it("초보자 둘째 층: 상황 셋 가운데 익숙한 것 둘, 평균은 기록 있는 상황 평균들의 평균", () => {
    const t = edgeTrain(edge("second-layer"), DEMO_TRAIN);
    expect({ familiar: t?.familiar, total: t?.total }).toEqual({
      familiar: 2,
      total: 3,
    });
    // (2260 + 2520 + 6120) / 3
    expect(Math.round(t?.avgMs ?? 0)).toBe(3633);
  });

  it("공식 연습에 없는 걸음이나 기록이 없는 걸음은 비운다", () => {
    expect([
      edgeTrain(edge("first-corners"), DEMO_TRAIN),
      edgeTrain(edge("pll"), DEMO_TRAIN),
    ]).toEqual([null, null]);
  });
});

describe("혼자 맞추기 구간", () => {
  it("층별 기록: 십자는 잘하는 걸음, 둘째 층은 약한 걸음(잰 수의 몫과 견줌)", () => {
    const solo = methodSolo(method("beginner"), DEMO_RECORDS);
    expect(
      ["cross", "first-corners", "second-layer"].map(
        (id) => solo.get(id)?.skill,
      ),
    ).toEqual(["strong", "even", "weak"]);
    expect(solo.get("cross")?.count).toBe(10);
  });

  it("한 구간이 여러 걸음을 덮는 길(초보자 마지막 층)과 구간 기록이 없는 판은 넣지 않는다", () => {
    const noSplits: SolveRecord[] = DEMO_RECORDS.map(
      ({ splits: _, ...r }) => r,
    );
    expect([
      methodSolo(method("beginner"), DEMO_RECORDS).has("beginner-edges"),
      methodSolo(method("beginner"), noSplits).size,
    ]).toEqual([false, 0]);
  });
});
