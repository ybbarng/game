// 단계 지도(stage-map.ts): 시연 수가 단계 끝마다 그 단계 목표가 되는지, 지도 단원·단계 단원이 과정과 맞는지 엔진으로 본다.
import { applyMoves, parseMoves, solvedCube } from "@game/cube-engine";
import { describe, expect, it } from "vitest";

import { METHOD_COURSES } from "./courses";
import { COURSES } from "./index";
import { goalMet } from "./judge";
import {
  lessonPlace,
  mapLessonId,
  STAGE_SPECS,
  stagesFor,
  TWO_LOOK_CROSS,
  TWO_LOOK_F2L,
  TWO_LOOK_SCRAMBLE,
} from "./stage-map";
import type { CubeSize } from "./types";

const courseOf = (id: string) => {
  const c = COURSES.find((x) => x.id === id);
  if (!c) throw new Error(id);
  return c;
};

describe("2단계 OLL·PLL 시연의 아래 두 층(docs/47 16-86)", () => {
  const play = (alg: string) =>
    applyMoves(3, solvedCube(3), parseMoves(3, alg));

  it("solveCfop가 낸 F2L의 「L' L'」를 L2로 줄여도 같은 상태가 된다", () => {
    const head = `${TWO_LOOK_SCRAMBLE} ${TWO_LOOK_CROSS}`;
    const solverText =
      "R' F U2 R F' L2 F2 L' F2 L' L' F' L2 F U' L U L U L' U2 B' U2 B";
    expect(play(`${head} ${TWO_LOOK_F2L}`)).toEqual(
      play(`${head} ${solverText}`),
    );
  });

  it("시연 F2L에는 같은 면을 잇달아 돌리는 수가 없다", () => {
    const faces = TWO_LOOK_F2L.split(" ").map((m) => m[0]);
    expect(faces.filter((f, i) => i > 0 && f === faces[i - 1])).toEqual([]);
  });
});

describe("단계 지도", () => {
  const withDemo = Object.entries(STAGE_SPECS).filter(([, s]) => s.demo);

  it.each(withDemo)(
    "%s 시연: 단계 끝마다 그 목표, 시작 전에는 아님",
    (id, spec) => {
      const n = courseOf(id).size as CubeSize;
      const demo = spec.demo;
      if (!demo) throw new Error(id);
      expect(demo.moves).toHaveLength(spec.stages.length);
      let s = applyMoves(n, solvedCube(n), parseMoves(n, demo.scramble));
      spec.stages.forEach((stage, i) => {
        const goal = stage.goal;
        if (!goal) throw new Error(`${id} ${stage.title} 목표 없음`);
        expect(goalMet(n, s, goal), `${stage.title} 전`).toBe(false);
        s = applyMoves(n, s, parseMoves(n, demo.moves[i] as string));
        expect(goalMet(n, s, goal), `${stage.title} 끝`).toBe(true);
      });
      expect(goalMet(n, s, "solved")).toBe(true);
    },
  );

  it.each(Object.keys(STAGE_SPECS))(
    "%s: 단계 단원이 과정에 있고, 지도는 첫 단계 바로 앞",
    (id) => {
      const course = courseOf(id);
      const ids = course.lessons.map((l) => l.id);
      for (const st of course.stages ?? [])
        for (const l of st.lessons) expect(ids, l).toContain(l);
      const map = ids.indexOf(mapLessonId(id));
      expect(map).toBeGreaterThanOrEqual(0);
      const first = course.stages?.find((s) => s.lessons.length > 0)
        ?.lessons[0];
      expect(ids[map + 1]).toBe(first);
      // 지도 단원에 글만 있는 단계가 없다(시연 또는 고르기)
      const lesson = course.lessons[map];
      expect(lesson?.steps.every((s) => s.kind !== "text")).toBe(true);
      expect(lesson?.steps.some((s) => s.kind === "quiz")).toBe(true);
    },
  );

  it("단계 띠 밖에 덧붙은 강은 「마무리」가 아니다: 마무리는 강의 끝 「처음부터 끝까지」 하나뿐", () => {
    // 2026-12-05 2×2 처음 온 사람 점검: 오르테가 카드에서 연 「오르테가 소개」 머리에 「마무리」와 2×2 처음 맞추기 띠가 보였다
    // 띠가 없는 강의(페트루스·6×6·7×7)는 강 머리에 띠가 없어 보지 않는다
    const staged = METHOD_COURSES.filter((x) => x.stages?.length);
    const places = staged.flatMap((c) =>
      c.lessons.map((l) => [c.id, l.id, lessonPlace(c, l.id).kind] as const),
    );
    expect(
      places.filter(([, , k]) => k === "extra").map(([, id]) => id),
    ).toEqual(["222-ortega"]);
    // 「마무리」로 보이는 강은 강의마다 끝의 「처음부터 끝까지」뿐(없는 강의도 있다)
    expect(
      places.filter(([cid, id, k]) => k === "after" && id !== `${cid}-finale`),
    ).toEqual([]);
  });

  it("3×3 초보자: 지도 → 일곱 단계 → 마무리(준비인 조각·표기는 큐브의 기초로 옮겼다)", () => {
    const c = courseOf("333-beginner");
    expect(c.stages?.map((s) => s.title)).toEqual([
      "흰 십자",
      "첫 층 코너",
      "둘째 층 엣지",
      "노란 십자",
      "옆면 맞추기",
      "코너 자리",
      "코너 방향",
    ]);
    const ids = c.lessons.map((l) => l.id);
    expect(ids.slice(0, 2)).toEqual(["333-beginner-map", "333-safe-turns"]);
    for (const id of ["333-start", "333-piece-moves", "333-notation"])
      expect(ids).not.toContain(id);
    expect(lessonPlace(c, "333-safe-turns")).toEqual({
      kind: "stage",
      index: 0,
    });
    expect(lessonPlace(c, "333-beginner-map")).toEqual({ kind: "map" });
    expect(lessonPlace(c, "333-ll-edges")).toEqual({ kind: "stage", index: 4 });
    expect(lessonPlace(c, "333-beginner-finale")).toEqual({ kind: "after" });
    // 단계의 본 단원(마지막) 제목과 단계 이름이 같다(흰 십자 앞에는 「안전한 회전」이 붙는다)
    for (const st of c.stages ?? [])
      expect(c.lessons.find((l) => l.id === st.lessons.at(-1))?.title).toBe(
        st.title,
      );
  });

  it("CFOP 강의의 1LLL 강 머리 띠는 CFOP(1LLL) 카드 단계(십자 → F2L → 1LLL)의 셋째 칸이고, 다른 CFOP 강은 그대로 네 칸이다(docs/47 16-73)", () => {
    const c = COURSES.find((x) => x.id === "cfop");
    if (!c) throw new Error("CFOP 과정 없음");
    const titles = (id: string) => stagesFor(c, id)?.map((s) => s.title);
    for (const id of [
      "cfop-1lll-intro",
      "cfop-1lll-o33",
      "cfop-1lll-recognize",
    ]) {
      expect(titles(id), id).toEqual(["십자", "F2L", "1LLL"]);
      expect(lessonPlace(c, id), id).toEqual({ kind: "stage", index: 2 });
    }
    expect(titles("cfop-oll-dot")).toEqual([
      "십자",
      "F2L(짝 넷)",
      "OLL",
      "PLL",
    ]);
    // 십자·F2L 강은 「3×3 십자와 F2L」 강의로 옮겨 CFOP 띠의 칸에 들지 않는다(docs/60 3절)
    expect(c.lessons.map((l) => l.id)).not.toContain("cfop-f2l-pair");
    expect(c.lessons.map((l) => l.id)).not.toContain("cfop-cross");
    expect(lessonPlace(c, "cfop-pll-g")).toEqual({ kind: "stage", index: 3 });
    // 1LLL 강은 CFOP 띠(PLL 칸)에 들지 않는다
    expect(
      (c.stages ?? []).some((s) => s.lessons.includes("cfop-1lll-o33")),
    ).toBe(false);
  });

  it("고르기 답: 흰 십자 다음은 첫 층 코너, 마지막 단계 공식은 2단계에서", () => {
    const map = courseOf("333-beginner").lessons.find(
      (l) => l.id === "333-beginner-map",
    );
    const quizzes = (map?.steps ?? []).filter((s) => s.kind === "quiz");
    const answer = (i: number) => {
      const q = quizzes[i]?.quiz;
      return q?.choices[q.answer];
    };
    expect(answer(0)).toBe("첫 층 코너");
    expect(answer(1)).toBe("2단계(첫 층 코너)");
    expect(answer(2)).toBe("여섯 개");
    // 첫 층 코너와 코너 방향 단원이 같은 공식을 쓴다
    const lessons = courseOf("333-beginner").lessons;
    for (const id of ["333-first-corners-up", "333-ll-corner-twist"])
      expect(
        lessons
          .find((l) => l.id === id)
          ?.steps.some((s) => s.alg?.includes("R' D' R D")),
        id,
      ).toBe(true);
  });
});
