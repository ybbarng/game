import { applyMoves, parseMoves, solvedCube } from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";
import { describe, expect, it } from "vitest";
import { LL1_IDS, LL1_OLLS, ll1Name, ll1Role } from "./algs-1lll";
import { goalMet } from "./judge";
import { CFOP_INTRO } from "./lessons-cfop";
import {
  CFOP_1LLL_LESSONS,
  ll1BundleTitle,
  ll1LessonId,
} from "./lessons-cfop-1lll";
import {
  INTRO_CASE,
  ll1HeldSetup,
  ll1LessonSteps,
  previewOf,
} from "./lessons-cfop-1lll-steps";
import { LL_SOLVED, type Ll, llMul, llOfAlg } from "./ll-cases";
import type { LlGroup } from "./ll-groups";
import {
  type LlSheetName,
  ll1SheetFormsOf,
  llCase,
  llSheetGroups,
  llShownState,
} from "./ll-sheets";
import { facelets, identify, ll1Held, ll1OllLook } from "./ll1-recog";
import { edgeById } from "./solve-map";
import type { LessonStep } from "./types";

const n = 3;
const play = (alg: string, s: PuzzleState = solvedCube(n)) =>
  alg.trim() === "" ? s : applyMoves(n, s, parseMoves(n, alg));
const same = (a: PuzzleState, b: PuzzleState) =>
  Array.from(a.perm).join() === Array.from(b.perm).join();
const setupAlg = (s: LessonStep) => (s.setup as { alg: string }).alg;
const U = llOfAlg("U");
const UP: Record<string, Ll> = {
  "": LL_SOLVED,
  U,
  U2: llMul(U, U),
  "U'": llMul(llMul(U, U), U),
};
const lessonOf = (oll: string) =>
  CFOP_1LLL_LESSONS.find((l) => l.id === ll1LessonId(oll)) as {
    steps: LessonStep[];
    tries?: number;
  };
/** 시연 첫 줄 「OLL 33 + U' + Ua퍼뮤: …」에서 경우 이름 */
const demoName = (s: LessonStep) => s.body.split(": ")[0] as string;

describe("1LLL 강(lessons-cfop-1lll.ts)", () => {
  it("CFOP 강의 OLL 강 뒤로 「1LLL 소개」, OLL 강 50(묶음 차례), 「1LLL 한 번에 알아보기」가 들고, 지도 1LLL 길은 ZBLL 강까지 잇는다", () => {
    const ids = CFOP_INTRO.lessons.map((l) => l.id);
    expect(ids.slice(-52)).toEqual([
      "cfop-1lll-intro",
      ...LL1_OLLS.map((o) => ll1LessonId(o.oll)),
      "cfop-1lll-recognize",
    ]);
    expect(LL1_OLLS.slice(0, 9).map((o) => o.num)).toEqual([
      "2",
      "1",
      "3",
      "4",
      "17",
      "18",
      "19",
      "20",
      "45",
    ]);
    // 해법 화면 소제목은 OLL 강 묶음 이름
    expect([
      ...new Set(CFOP_1LLL_LESSONS.slice(1, -1).map((l) => l.section)),
    ]).toEqual(
      [
        "oll-dot",
        "oll-tscw",
        "oll-ccp",
        "oll-ifish",
        "oll-knight",
        "oll-l",
        "oll-bolt",
      ].map(ll1BundleTitle),
    );
    const edge = edgeById("1lll");
    expect(edge?.lessons[0]).toBe("cfop-1lll-intro");
    expect(edge?.lessons.at(-1)).toBe("cfop-1lll-recognize");
    expect(edge?.lessons.length).toBe(52);
    // 공식 수: ZBLL 472 + 1LLL 3,422
    expect(edge?.formulas?.length).toBe(3894);
  });

  it("OLL 강을 합치면 3,422가지가 한 번씩 나온다: 이어 치기는 이어 치기 표 한 줄, 외우는 공식·짝은 시연 하나", () => {
    const seen: string[] = [];
    for (const o of LL1_OLLS) {
      const steps = lessonOf(o.oll).steps;
      const table = steps.find((s) => s.table?.head[2] === "이어 칠 공식");
      const comboNames = (table?.table?.rows ?? []).map((r) => r[0]);
      const combos = o.caseIds.filter((id) => ll1Role(id).role === "combo");
      expect(comboNames, o.oll).toEqual(combos.map(ll1Name));
      // 이어 치기 시연 하나(이어 치기 표 다음)를 빼면 시연은 외우는 공식·짝마다 하나
      const demos = steps.filter((s) => s.kind === "demo").map(demoName);
      const taught = o.caseIds.filter((id) => ll1Role(id).role !== "combo");
      expect(demos.slice(1), o.oll).toEqual(taught.map(ll1Name));
      expect(combos.map(ll1Name), o.oll).toContain(demos[0]);
      seen.push(...combos, ...taught);
    }
    expect(seen.length).toBe(3422);
    expect(new Set(seen)).toEqual(new Set(LL1_IDS));
  });

  it("시연은 열람 표와 같은 그림에서 시작해 공식으로 마지막 층을 다 맞추고, 덩어리를 이으면 시연 공식이다", () => {
    for (const l of CFOP_1LLL_LESSONS)
      for (const s of l.steps.filter((x) => x.kind === "demo")) {
        const start = play(setupAlg(s));
        expect(goalMet(n, start, "ll"), `${l.id} ${s.alg}`).toBe(false);
        expect(
          goalMet(n, play(s.alg as string, start), "solved"),
          `${l.id} ${s.alg}`,
        ).toBe(true);
        expect(s.chunks?.map((c) => c.moves).join(" "), l.id).toBe(s.alg);
      }
  });

  it("시연 그림은 열람 표 그림과 같다(3,422가지 모두)", () => {
    for (const id of LL1_IDS)
      expect(same(play(ll1HeldSetup(id)), llShownState(llCase(id))), id).toBe(
        true,
      );
  });

  it("해 보기는 윗면을 한 번 돌려 둔 상황이고 모범 답으로 다 맞는다, 섞기 해 보기는 그 OLL 경우 모두에서 고른다", () => {
    for (const l of CFOP_1LLL_LESSONS)
      for (const s of l.steps.filter((x) => x.kind === "try")) {
        if (s.cases) {
          expect(s.cases.set, l.id).toBe("1lll");
          continue;
        }
        const start = play(setupAlg(s));
        expect(goalMet(n, start, "ll"), l.id).toBe(false);
        expect(goalMet(n, play(s.alg as string, start), "ll"), l.id).toBe(true);
      }
    for (const o of LL1_OLLS) {
      const steps = lessonOf(o.oll).steps;
      expect(steps.at(-1)?.cases?.ids, o.oll).toEqual(o.caseIds);
      // 해법 화면 「해보기 0/n」의 n = 해 보기 쪽 수
      expect(lessonOf(o.oll).tries, o.oll).toBe(
        steps.filter((s) => s.kind === "try").length,
      );
    }
  });

  it("알아보는 쪽: 코너 꼴 표 여섯 줄과 코너 꼴마다 열두 줄, 합쳐 72줄이고 문제 그림을 두 걸음으로 읽으면 답이다", () => {
    for (const o of LL1_OLLS) {
      const look = ll1OllLook(o.oll);
      const steps = lessonOf(o.oll).steps;
      const corner = steps.find((s) => s.table?.head[0] === "코너 꼴");
      expect(corner?.table?.rows.length, o.oll).toBe(6);
      const edges = steps.filter(
        (s) => s.table?.head[1] === "같은 색 엣지 블럭",
      );
      expect(
        edges.map((s) => s.table?.rows.length),
        o.oll,
      ).toEqual([12, 12, 12, 12, 12, 12]);
      for (const s of [corner, ...edges] as LessonStep[]) {
        const quiz = s.quiz as NonNullable<LessonStep["quiz"]>;
        // 문제 그림: 흰 면 아래 + 공식 거꾸로 + 쥔 쪽 윗면 돌리기 → 위 층 상태
        const shown = look.units.find(
          (u) => ll1HeldSetup(u.id, u.view) === setupAlg(s),
        );
        expect(shown, `${o.oll} ${setupAlg(s)}`).toBeDefined();
        const id = shown?.id as string;
        const v = llMul(ll1Held(id), UP[shown?.view ?? ""] as Ll);
        const unit = identify(look, facelets(v));
        expect(unit?.id, o.oll).toBe(id);
        if (s === corner) expect(quiz.answer, o.oll).toBe(unit?.form);
        else
          expect(quiz.choices[quiz.answer], o.oll).toContain(
            ll1Name(id as string),
          );
      }
    }
  });

  it("코너 꼴마다 열두 줄 쪽 글: 첫 쪽만 표 보는 법을 문단 넷 안(문단 하나 120자 안)으로 풀고, 다음 꼴 쪽은 한 문단 90자 안, 돌려 둔 모습 설명은 대칭인 OLL 강에만", () => {
    for (const o of LL1_OLLS) {
      const look = ll1OllLook(o.oll);
      const edges = lessonOf(o.oll).steps.filter(
        (s) => s.table?.head[1] === "같은 색 엣지 블럭",
      );
      const [first, ...rest] = edges.map((s) => s.body.split("\n"));
      expect(first?.length, o.oll).toBe(look.views > 1 ? 4 : 3);
      for (const p of first ?? [])
        expect(p.length, `${o.oll}: ${p}`).toBeLessThanOrEqual(120);
      for (const ps of rest) {
        expect(ps.length, o.oll).toBe(1);
        expect(ps[0]?.length, `${o.oll}: ${ps[0]}`).toBeLessThanOrEqual(90);
      }
      const all = edges.map((s) => s.body).join("\n");
      expect(all.includes("돌려 둔 모습"), o.oll).toBe(look.views > 1);
      // 표 보는 법(마지막 열·미리 읽기)은 첫 표 쪽에서 한 번만
      expect(all.split("마지막 열").length - 1, o.oll).toBe(2);
    }
  });

  it("OLL 열람 표는 코너 꼴 칸으로 나뉘고(대칭이 아니면 여섯 칸에 열둘씩), 칸을 합치면 그 OLL 경우 목록 그대로다", () => {
    for (const o of LL1_OLLS) {
      const forms = ll1SheetFormsOf(
        llSheetGroups(`ll-1lll-o${o.num}` as LlSheetName).groups[0] as LlGroup,
      );
      const look = ll1OllLook(o.oll);
      expect(
        forms.map((f) => f.name),
        o.oll,
      ).toEqual(
        look.forms
          .map((f) => f.name)
          .filter((name) => forms.some((x) => x.name === name)),
      );
      if (look.views === 1)
        expect(
          forms.map((f) => f.ids.length),
          o.oll,
        ).toEqual([12, 12, 12, 12, 12, 12]);
      expect(forms.flatMap((f) => f.ids).sort(), o.oll).toEqual(
        [...o.caseIds].sort(),
      );
      for (const f of forms)
        for (const id of f.ids)
          expect(llCase(id).look, id).toContain(`「${f.name}」`);
    }
  });

  it("첫 쪽 문제: 「PLL 없음」이 있으면 그 경우가 답이고, 답 자리는 강마다 돌아간다", () => {
    const answers: number[] = [];
    for (const o of LL1_OLLS) {
      const q = lessonOf(o.oll).steps[0]?.quiz;
      const skip = o.caseIds.find((id) => id.endsWith("-skip"));
      if (skip) {
        expect(q?.choices[q.answer], o.oll).toBe(ll1Name(skip));
        answers.push(q?.answer as number);
      } else expect(q?.choices[q.answer], o.oll).toBe(String(o.caseIds.length));
    }
    expect(new Set(answers)).toEqual(new Set([0, 1, 2]));
  });

  it("소개 강: 미리 읽기(OLL 공식 → 윗면 돌리기 → PLL 공식) 시연·해 보기가 그 경우를 다 맞추고, 공식 하나보다 길다", () => {
    const steps = ll1LessonSteps("cfop-1lll-intro");
    const pv = previewOf(INTRO_CASE);
    expect(pv.chunks.slice(0, 3).map((c) => c.says)).toEqual([
      "앞에서 배운 OLL 45 공식을 쳐요.",
      "남은 PLL에 맞게 윗면을 돌려요.",
      "미리 읽어 둔 Ua퍼뮤를 쳐요.",
    ]);
    const demo = steps.find((s) => s.kind === "demo" && s.alg === pv.alg);
    expect(demo).toBeDefined();
    expect(
      goalMet(n, play(pv.alg, play(ll1HeldSetup(INTRO_CASE))), "solved"),
    ).toBe(true);
    const quiz = steps[1]?.quiz;
    expect(quiz?.choices[quiz.answer]).toBe("U2");
    expect(steps.at(-1)?.sheet).toBe("ll-1lll-all");
  });

  it("알아보기 강: 마지막 해 보기는 3,422가지 모두에서 고른다", () => {
    const steps = ll1LessonSteps("cfop-1lll-recognize");
    expect(steps.at(-1)?.cases).toEqual({ set: "1lll", ids: LL1_IDS });
    expect(steps.filter((s) => s.quiz).length).toBe(3);
  });
});
