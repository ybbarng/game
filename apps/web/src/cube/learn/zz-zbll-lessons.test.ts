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
// 묶음 키 글자 → 해법 화면 소제목
const SECTION: Record<string, string> = {
  t: "T 모양",
  u: "U 모양",
  l: "나비넥타이 모양",
  h: "H 모양",
  p: "파이 모양",
  s: "수네 모양",
  a: "안티수네 모양",
};

describe("ZBLL 강(lessons-zz-zbll.ts)", () => {
  it("ZZ 강의에 COLL 강 뒤로 「ZBLL 소개」와 묶음 강이 모양 차례(T·U)대로 들고, 지도 ZBLL 길이 그 강을 잇는다", () => {
    const ids = ZZ.lessons.map((l) => l.id);
    expect(ids.slice(-(ZBLL_LESSON_GROUPS.length + 1))).toEqual([
      "zz-zbll-intro",
      ...ZBLL_LESSON_GROUPS.map(zbllLessonId),
    ]);
    expect(ZBLL_LESSON_GROUPS).toEqual([
      ...["zbll-t2", "zbll-t4", "zbll-t1", "zbll-t3", "zbll-t5", "zbll-t6"],
      ...["zbll-u4", "zbll-u3", "zbll-u1", "zbll-u2", "zbll-u5", "zbll-u6"],
      ...["zbll-l5", "zbll-l6", "zbll-l1", "zbll-l2", "zbll-l3", "zbll-l4"],
      ...["zbll-h1", "zbll-h2", "zbll-h3", "zbll-h4"],
      ...["zbll-p1", "zbll-p3", "zbll-p2", "zbll-p4", "zbll-p5", "zbll-p6"],
      ...["zbll-s1", "zbll-s4", "zbll-s2", "zbll-s3", "zbll-s5", "zbll-s6"],
      ...["zbll-a1", "zbll-a5", "zbll-a2", "zbll-a3", "zbll-a4", "zbll-a6"],
    ]);
    // 40묶음 472가지를 모두 다룬다
    expect(ZBLL_LESSON_GROUPS).toHaveLength(40);
    expect(
      ZBLL_LESSON_GROUPS.reduce(
        (sum, key) => sum + (llGroup(key)?.caseIds.length ?? 0),
        0,
      ),
    ).toBe(472);
    expect(edgeById("zbll")?.lessons).toEqual(ZZ_ZBLL_LESSONS.map((l) => l.id));
  });

  it("묶음 강 첫 문제의 답(엣지 맞음) 자리는 묶음마다 돌아가며 첫째·둘째·셋째에 온다", () => {
    const at = ZBLL_LESSON_GROUPS.map(
      (key) => zbllLessonSteps(zbllLessonId(key))[0]?.quiz?.answer,
    );
    expect(at.slice(0, 3)).toEqual([0, 1, 2]);
    expect(new Set(at)).toEqual(new Set([0, 1, 2]));
  });

  it("새 모양의 첫 묶음 강은 앞 모양을 다 익혔다고 말하고, 그 모양에서 먼저 익히는 까닭을 댄다", () => {
    const body = zbllLessonSteps("zz-zbll-u4")[0]?.body ?? "";
    expect(body).toContain("T 모양 묶음을 모두 익혔어요.");
    expect(body).toContain(
      "코너 블럭이 이미 서로 제자리인 묶음이라 U 모양 가운데 먼저 익혀요.",
    );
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
      expect(l?.section).toBe(SECTION[key.charAt(5)]);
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
