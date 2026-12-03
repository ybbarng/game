import { applyMoves, parseMoves, solvedCube } from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";
import { describe, expect, it } from "vitest";
import { goalMet } from "./judge";
import { ZZ } from "./lessons-zz";
import {
  ZBLL_INTRO,
  ZBLL_LESSON_GROUPS,
  ZZ_ZBLL_LESSONS,
  zbllLessonId,
} from "./lessons-zz-zbll";
import {
  zbllCase,
  zbllHeldSetup,
  zbllLessonSteps,
  zbllPick,
  zbllPlan,
} from "./lessons-zz-zbll-steps";
import { zbllCatalog } from "./ll-cases";
import { llGroup } from "./ll-groups";
import { llCase, llShownState } from "./ll-sheets";
import { edgeById } from "./solve-map";
import { type LessonStep, SHEETS } from "./types";
import { tranRule } from "./zbll-recog";

const n = 3;
const play = (alg: string, s: PuzzleState = solvedCube(n)) =>
  alg.trim() === "" ? s : applyMoves(n, s, parseMoves(n, alg));
const same = (a: PuzzleState, b: PuzzleState) =>
  Array.from(a.perm).join() === Array.from(b.perm).join();
const setupAlg = (s: LessonStep) => (s.setup as { alg: string }).alg;
const { groups } = zbllCatalog();

describe("ZBLL 강(lessons-zz-zbll.ts)", () => {
  it("ZZ 강의에 COLL 강 뒤로 「ZBLL 소개」와 T 모양 묶음 강 여섯이 들고, 지도 ZBLL 길이 그 강을 잇는다", () => {
    const ids = ZZ.lessons.map((l) => l.id);
    expect(ids.slice(-7)).toEqual([
      "zz-zbll-intro",
      ...ZBLL_LESSON_GROUPS.map(zbllLessonId),
    ]);
    expect(ZBLL_LESSON_GROUPS).toEqual([
      "zbll-t2",
      "zbll-t4",
      "zbll-t1",
      "zbll-t3",
      "zbll-t5",
      "zbll-t6",
    ]);
    expect(edgeById("zbll")?.lessons).toEqual(ZZ_ZBLL_LESSONS.map((l) => l.id));
  });

  it("시연은 열람 표와 같은 쥔 모양에서 시작해 공식(앞뒤 윗면 돌리기 포함)으로 마지막 층을 다 맞춘다", () => {
    for (const l of ZZ_ZBLL_LESSONS)
      for (const s of l.steps.filter((x) => x.kind === "demo")) {
        const start = play(setupAlg(s));
        expect(goalMet(n, start, "ll"), `${l.id} ${s.alg}`).toBe(false);
        expect(
          goalMet(n, play(s.alg as string, start), "ll"),
          `${l.id} ${s.alg}`,
        ).toBe(true);
        // 시연 덩어리를 이으면 시연 공식
        expect(s.chunks?.map((c) => c.moves).join(" "), l.id).toBe(s.alg);
      }
  });

  it("해 보기는 윗면을 한 번 돌려 둔 상황이고, 모범 답(U'와 공식 앞 윗면 돌리기를 합친 것)으로 다 맞는다", () => {
    for (const l of ZZ_ZBLL_LESSONS)
      for (const s of l.steps.filter((x) => x.kind === "try" && x.setup)) {
        const start = play(setupAlg(s));
        expect(
          goalMet(n, play(s.alg as string, start), s.goal ?? "ll"),
          l.id,
        ).toBe(true);
        expect(setupAlg(s).endsWith(" U"), l.id).toBe(true);
      }
  });

  it("묶음 강은 그 묶음 경우를 묶음 차례대로 한 번씩 시연하고, 시연 그림은 열람 표 그림과 같다", () => {
    for (const key of ZBLL_LESSON_GROUPS) {
      const l = ZZ_ZBLL_LESSONS.find((x) => x.id === zbllLessonId(key));
      const g = llGroup(key);
      const demos = (l?.steps ?? []).filter((s) => s.kind === "demo");
      const named = demos.map((s) => s.body.split(":")[0]);
      expect(named, key).toEqual(g?.caseIds.map((id) => zbllCase(id).name));
      for (const id of g?.caseIds ?? [])
        expect(
          same(play(zbllHeldSetup(id)), llShownState(llCase(id))),
          id,
        ).toBe(true);
      expect(l?.drill).toBe("zbll");
      expect(l?.drillGroup).toBe(key);
      expect(l?.section).toBe("T 모양");
      expect(Object.keys(SHEETS)).toContain(`ll-${key}`);
    }
  });

  it("시연 글은 그 경우의 Tran 꼴 알아보는 글과 공식 근거를 담는다", () => {
    for (const key of ZBLL_LESSON_GROUPS)
      for (const id of llGroup(key)?.caseIds ?? []) {
        const l = ZZ_ZBLL_LESSONS.find((x) => x.id === zbllLessonId(key));
        const demo = l?.steps.find(
          (s) =>
            s.kind === "demo" && s.body.startsWith(`${zbllCase(id).name}:`),
        );
        expect(demo?.body, id).toContain(tranRule(zbllCase(id).held).say);
        expect(demo?.body, id).toContain(zbllPlan(id));
      }
  });

  it("「앞에서 익힌 ○○의 공식」이라 부른 짝은 정말 배우는 차례에서 앞선 경우다", () => {
    const order = groups.flatMap((g) => g.caseIds);
    for (const key of ZBLL_LESSON_GROUPS)
      for (const id of llGroup(key)?.caseIds ?? []) {
        const p = zbllPick(id);
        if (!zbllPlan(id).startsWith("앞에서 익힌")) continue;
        const src = p.from?.[0] as string;
        expect(order.indexOf(src), id).toBeLessThan(order.indexOf(id));
        expect(zbllPlan(id)).toContain(zbllCase(src).name);
      }
  });

  it("알아보는 쪽: 표는 묶음 경우마다 같은 색·맞은편 색 엣지 블럭 자리이고, 문제 보기는 답과 헷갈리기 쉬운 것 셋(같은 색이나 맞은편 색 자리가 답과 같음), 답은 쥔 모양 그림의 경우다", () => {
    const SIDE = { f: "앞", r: "오른쪽", b: "뒤", l: "왼쪽" } as const;
    for (const key of ZBLL_LESSON_GROUPS) {
      const l = ZZ_ZBLL_LESSONS.find((x) => x.id === zbllLessonId(key));
      const spot = l?.steps[1] as LessonStep;
      const ids = llGroup(key)?.caseIds ?? [];
      expect(spot.table?.rows, key).toEqual(
        ids.map((id) => {
          const r = tranRule(zbllCase(id).held);
          return [zbllCase(id).name, SIDE[r.same], SIDE[r.opp]];
        }),
      );
      const choices = spot.quiz?.choices ?? [];
      expect(choices, key).toHaveLength(4);
      const idOf = (name: string) =>
        ids.find((id) => zbllCase(id).name === name) as string;
      const answerId = idOf(choices[spot.quiz?.answer ?? -1] as string);
      expect(setupAlg(spot), key).toBe(zbllHeldSetup(answerId));
      const a = tranRule(zbllCase(answerId).held);
      for (const name of choices) {
        const r = tranRule(zbllCase(idOf(name)).held);
        expect(r.same === a.same || r.opp === a.opp, `${key} ${name}`).toBe(
          true,
        );
      }
    }
  });

  it("해법 화면이 쓰는 해 보기 수는 만든 쪽의 해 보기 수와 같고, 사이트가 강을 열 때 불러오는 쪽(load)도 같은 쪽이다", async () => {
    for (const l of ZZ_ZBLL_LESSONS) {
      expect(l.tries, l.id).toBe(
        l.steps.filter((s) => s.kind === "try").length,
      );
      expect((await l.load?.())?.length, l.id).toBe(
        zbllLessonSteps(l.id).length,
      );
    }
  });

  it("소개 강의 알아보는 문제 답은 그림 경우의 맞은편 색 엣지 블럭 자리다", () => {
    const step = ZBLL_INTRO.steps.find((s) =>
      s.quiz?.question.includes("맞은편 색"),
    );
    const id = "zbll-t2-ua-f";
    const sides = ["f", "r", "b", "l"];
    expect(sides[step?.quiz?.answer ?? -1]).toBe(
      tranRule(zbllCase(id).held).opp,
    );
    expect(setupAlg(step as LessonStep)).toBe(zbllHeldSetup(id));
  });
});
