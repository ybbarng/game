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
  bhRelation,
  zbllCase,
  zbllHeldSetup,
  zbllLessonSteps,
  zbllPick,
  zbllPlan,
} from "./lessons-zz-zbll-steps";
import { mirrorAlg, zbllCatalog } from "./ll-cases";
import { llGroup } from "./ll-groups";
import { llCase, llShownState } from "./ll-sheets";
import { invertAlg } from "./notation";
import { edgeById } from "./solve-map";
import { type LessonStep, SHEETS } from "./types";
import { compareRecog, tranRule } from "./zbll-recog";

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
  it("ZZ 강의에 COLL 강 뒤로 「ZBLL 소개」, 묶음 강 40(모양 차례), 「ZBLL 472 한 번에 알아보기」가 들고, 지도 ZBLL 길이 그 강을 잇는다", () => {
    const ids = ZZ.lessons.map((l) => l.id);
    expect(ids.slice(-(ZBLL_LESSON_GROUPS.length + 2))).toEqual([
      "zz-zbll-intro",
      ...ZBLL_LESSON_GROUPS.map(zbllLessonId),
      "zz-zbll-recognize",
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

  it("새 모양의 첫 묶음 강은 그 모양에서 먼저 익히는 까닭을 대고, 앞 강을 마쳤다고 하지 않는다(바로 온 사람, docs/47 16-82)", () => {
    const body = zbllLessonSteps("zz-zbll-u4")[0]?.body ?? "";
    expect(
      body.startsWith("U 모양의 첫 묶음인 U 모양 4의 12가지를 익혀요."),
    ).toBe(true);
    expect(body).toContain(
      "코너 블럭이 이미 서로 제자리인 묶음이라 U 모양 가운데 먼저 익혀요.",
    );
    for (const key of ZBLL_LESSON_GROUPS) {
      const first = zbllLessonSteps(zbllLessonId(key))[0]?.body ?? "";
      expect(first, key).not.toMatch(/익혔어요|봤어요/);
    }
  });

  it("묶음 강 첫 쪽은 ZBLL·그 묶음의 COLL·엣지 꼴을 문단마다 한 가지씩 짧게 푼다(바로 온 사람, docs/47 16-82)", () => {
    for (const key of ZBLL_LESSON_GROUPS) {
      const paras = (zbllLessonSteps(zbllLessonId(key))[0]?.body ?? "").split(
        "\n",
      );
      const coll = key.replace(/^zbll-/, "");
      expect(paras, key).toHaveLength(4);
      expect(paras[1], key).toMatch(/^ZBLL은 엣지 블럭이 다 위를 볼 때/);
      expect(paras[1], key).toContain("COLL 「");
      expect(paras[3], key).toMatch(/^표의 경우 이름은 「엣지 꼴」로 붙여요\./);
      // 휴대폰에서 읽기 힘들지 않게 문단 하나 200자 안(#542)
      for (const p of paras)
        expect(p.length, `${key} ${coll} ${p}`).toBeLessThanOrEqual(200);
    }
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

  describe("「ZBLL 472 한 번에 알아보기」", () => {
    const steps = zbllLessonSteps("zz-zbll-recognize");

    it("두 걸음(코너 블럭으로 묶음 → 기준 스티커로 엣지 꼴)을 40묶음 표와 함께 보이고, 끝 쪽은 472가지 모두를 섞는 해 보기 하나다", () => {
      expect(steps[0]?.sheet).toBe("ll-zbll-all");
      expect(steps[0]?.body).toContain("① 윗면과 옆면의 노란 스티커로");
      expect(steps[0]?.body).toContain("② 기준 스티커로 엣지 꼴을");
      const tries = steps.filter((s) => s.kind === "try");
      expect(tries).toHaveLength(1);
      expect(tries[0]?.cases?.set).toBe("zbll");
      expect(new Set(tries[0]?.cases?.ids).size).toBe(472);
      expect(ZZ_ZBLL_LESSONS.at(-1)?.tries).toBe(1);
    });

    it("BH 꼴 소개의 「세 갈래만으로 갈리는 묶음 수」는 엔진으로 잰 수와 같다", () => {
      const { closedGroups } = compareRecog().bh;
      expect(steps[1]?.body).toContain(
        `40묶음 가운데 ${closedGroups}묶음이고, 나머지 ${40 - closedGroups}묶음은`,
      );
    });

    it("BH 꼴 예(T 모양 2 + H퍼뮤)의 문제 답은 오른쪽 면 가운데 스티커와 같은 색인 끝 스티커이고, 두 가운데 스티커의 관계는 그 묶음에서 이 경우뿐이다", () => {
      const quiz = steps.find((s) => s.kind === "quiz")?.quiz;
      const id = "zbll-t2-h";
      const r = bhRelation(zbllCase(id).held, "r");
      expect(r.same).toEqual(["앞오"]);
      expect(quiz?.choices[quiz.answer]).toBe("앞면 오른쪽 끝");
      const key = (x: string) =>
        JSON.stringify([
          bhRelation(zbllCase(x).held, "f"),
          bhRelation(zbllCase(x).held, "r"),
        ]);
      const same = (llGroup("zbll-t2")?.caseIds ?? []).filter(
        (x) => key(x) === key(id),
      );
      expect(same).toEqual([id]);
      expect(quiz?.why).toContain("T 모양 2 묶음 12가지 가운데");
    });
  });

  describe("시연 덩어리와 글(둘째 독자 검토)", () => {
    const demoOf = (id: string) => {
      const l = ZZ_ZBLL_LESSONS.find(
        (x) => x.id === zbllLessonId(zbllCase(id).group),
      );
      return l?.steps.find(
        (s) => s.kind === "demo" && s.body.startsWith(`${zbllCase(id).name}:`),
      ) as LessonStep;
    };
    const allIds = groups.flatMap((g) => g.caseIds);
    const pairIds = allIds.filter((id) =>
      zbllPlan(id).startsWith("앞에서 익힌"),
    );

    it("짝의 시연 덩어리는 원 공식 덩어리를 하나씩 거꾸로·거울로 바꾼 것이고(거꾸로는 차례도 뒤집힘), 새로 외우는 덩어리가 없다", () => {
      expect(pairIds.length).toBeGreaterThan(100);
      for (const id of pairIds) {
        const p = zbllPick(id);
        const [src, rel] = p.from as [string, string];
        const body = (s: LessonStep) =>
          (s.chunks ?? []).filter(
            (c) =>
              !c.says.startsWith("공식 앞에") &&
              !c.says.startsWith("끝으로") &&
              // 끝 윗면 돌리기(까닭을 붙인 말, chunk-words.ts endTurnSays)
              !c.says.endsWith("윗면을 돌려 제자리에 맞춰요."),
          );
        const mine = body(demoOf(id));
        const theirs = body(demoOf(src));
        const turn = (m: string) =>
          rel === "inverse"
            ? invertAlg(m)
            : rel === "mirror"
              ? mirrorAlg(m)
              : invertAlg(mirrorAlg(m));
        const expected = theirs.map((c) => turn(c.moves));
        if (rel !== "mirror") expected.reverse();
        expect(
          mine.map((c) => c.moves),
          id,
        ).toEqual(expected);
        for (const c of mine) {
          expect(c.says, id).toContain(`${zbllCase(src).name} 공식의 「`);
          expect(c.says, id).not.toContain("새로 외우는");
        }
      }
    });

    // 공식 쌍은 「짝」(F2L 짝과 겹친다) 대신 「거꾸로·거울로 친 공식」으로 부른다(docs/47 16-81)
    it("강 요약의 갈래 수(이어 치기·새 공식·거꾸로·거울 공식)는 시연이 말하는 공식 근거 수와 같다", () => {
      for (const key of ZBLL_LESSON_GROUPS) {
        const l = ZZ_ZBLL_LESSONS.find((x) => x.id === zbllLessonId(key));
        const ids = llGroup(key)?.caseIds ?? [];
        const pairs = ids.filter((id) => pairIds.includes(id)).length;
        const combos = ids.filter((id) =>
          zbllPlan(id).startsWith("앞에서 배운 공식으로"),
        ).length;
        const news = ids.length - pairs - combos;
        expect(l?.summary, key).toContain(`${combos}가지는 앞에서 배운 공식`);
        if (pairs > 0)
          expect(l?.summary, key).toContain(
            `거꾸로·거울로 친 공식 ${pairs}가지`,
          );
        else expect(l?.summary, key).not.toContain("거꾸로·거울로 친");
        expect(l?.summary, key).not.toContain("짝");
        if (news > 0)
          expect(l?.summary, key).toContain(`새로 외우는 공식 ${news}가지`);
        else expect(l?.summary, key).not.toContain("새로 외우는 공식");
      }
    });

    // 덩어리 나누기·하는 일 말이 엔진 상태와 맞는지는 chunk-words.test.ts가 본다(docs/47 16-76)
    it("시연 덩어리는 다른 공식의 「가운데 부분」으로 부르지 않고, 「새로 외우는 덩어리」가 둘 이어지지 않는다", () => {
      for (const id of allIds) {
        const says = (demoOf(id).chunks ?? []).map((c) => c.says);
        for (let i = 1; i < says.length; i++)
          expect(
            says[i] === "새로 외우는 덩어리예요." &&
              says[i - 1] === "새로 외우는 덩어리예요.",
            id,
          ).toBe(false);
        expect(says.join(" "), id).not.toContain("가운데 부분");
      }
    });

    it("해 보기에서 윗면을 맞추는 규칙(코너 블럭이 표 그림 모양이 될 때까지 윗면을 돌림)은 강의 첫 해 보기에만 길게 쓴다", () => {
      for (const key of ZBLL_LESSON_GROUPS) {
        const l = ZZ_ZBLL_LESSONS.find((x) => x.id === zbllLessonId(key));
        const tries = (l?.steps ?? []).filter(
          (s) => s.kind === "try" && s.setup,
        );
        const rule =
          "코너 블럭이 표 그림과 같은 모양이 될 때까지 윗면을 돌려요";
        expect(tries[0]?.body, key).toContain(rule);
        for (const s of tries.slice(1))
          expect(s.body.startsWith("U'로 윗면을 되돌려"), key).toBe(true);
      }
    });

    it("H 모양 1·2(8가지) 묶음 강 첫머리는 8가지인 까닭과 어느 쪽으로 쥐어도 된다는 것을 말한다", () => {
      for (const key of ["zbll-h1", "zbll-h2"]) {
        const body = zbllLessonSteps(zbllLessonId(key))[0]?.body ?? "";
        expect(body).toContain("반 바퀴 돌려 쥐어도 같은 모양이라");
        expect(body).toContain("8가지예요.");
      }
      expect(zbllLessonSteps("zz-zbll-h3")[0]?.body).not.toContain(
        "반 바퀴 돌려 쥐어도",
      );
    });
  });
});
