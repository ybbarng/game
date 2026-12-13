// 학습 흐름 보충(docs/47 8-1 「학습 흐름 보충」, CFOP·큰 큐브·블라인드·과정 끝): 새 단계의 글이 말하는 모양과 고르기 문제의 답을 엔진으로 확인한다.
import {
  applyMoves,
  cubeTopology,
  faceColors,
  parseMoves,
  solvedCube,
} from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";
import { describe, expect, it } from "vitest";

import { LL1_OLLS } from "./algs-1lll";
import { TWO_LOOK_OLL, TWO_LOOK_PLL } from "./algs-2look";
import { PARITY_4X4 } from "./algs-big";
import { BLD_CORNER_TARGETS, BLD_EDGE_TARGETS } from "./bld";
import { BASICS, findLesson, METHOD_COURSES, nextLesson } from "./courses";
import { COURSES, courseById, nextCourses } from "./index";
import { goalMet } from "./judge";
import {
  CORNER_CASES,
  CROSS_CASES,
  EDGE_CASES,
  FACE_CASES,
  INTRO_LL,
  T_PERM,
  TWO_LOOK_LL,
  TWO_LOOK_STEP_LESSONS,
  Y_PERM,
  Z_PERM_AUF,
} from "./lessons-2look";
import {
  CENTER_LAST_TWO_SETUP,
  CENTER_YELLOW,
  CENTER_YELLOW_SETUP,
  CORNER_SWAP_444,
  CORNER_SWAP_444_SETUP,
} from "./lessons-big";
import {
  FLIPPED_EDGE,
  MEMO_CORNERS_2,
  MEMO_EDGES_2,
  MEMO_EDGES_4,
  sendCorners,
  sendEdges,
  TWISTED_CORNER,
} from "./lessons-bld";
import {
  CFOP_INTRO,
  CFOP21,
  CROSS_TOP_UP,
  FAKE_PAIR,
  JOIN_FRONT,
  JOIN_RIGHT,
  PAIR_FRONT,
  PAIR_RIGHT,
} from "./lessons-cfop";
import { llGroup } from "./ll-groups";
import { llCase, llGroupExtra, llShownState } from "./ll-sheets";
import { setupFor } from "./notation";
import { TWO_LOOK_GROUPS } from "./two-look-sheets";
import type { GoalName, Lesson, LessonStep, QuizSpec } from "./types";

const play = (n: number, alg: string, s: PuzzleState = solvedCube(n)) =>
  applyMoves(n, s, parseMoves(n, alg));
const held = (solution: string) => play(3, setupFor(solution, "z2"));
/** 맞춘 큐브와 색이 다른 칸 */
const diffColors = (n: number, s: PuzzleState) => {
  const now = faceColors(n, s);
  const base = faceColors(n, solvedCube(n));
  return [...now.keys()].filter((i) => now[i] !== base[i]);
};

// ── 3×3 스티커 이름(첫 글자가 그 칸의 면, 나머지는 같은 조각이 닿은 면) ──
const FACES = "URFDLB";
const AXIS: Record<string, [number, number]> = {
  U: [1, 1],
  D: [1, -1],
  R: [0, 1],
  L: [0, -1],
  F: [2, 1],
  B: [2, -1],
};
function sticker(name: string): number {
  const p: [number, number, number] = [0, 0, 0];
  for (const ch of name) {
    const [a, v] = AXIS[ch] as [number, number];
    p[a] = v;
  }
  return cubeTopology(3).stickerAt(p, FACES.indexOf(name[0] as string));
}
/** 그 칸의 색(맞춘 큐브에서 그 색이 있던 면 글자) */
const col = (s: PuzzleState, name: string) =>
  FACES[faceColors(3, s)[sticker(name)] as number] as string;
/** 칸 `name`과 같은 조각의 칸들 이름(첫 글자를 돌려 가며) */
const rotations = (name: string) =>
  [...name].map((c) => c + [...name].filter((x) => x !== c).join(""));

const step = (lesson: Lesson, kind: LessonStep["kind"], k = 0) =>
  lesson.steps.filter((s) => s.kind === kind)[k] as LessonStep;
const lessonOf = (id: string) =>
  COURSES.flatMap((c) => c.lessons).find((l) => l.id === id) as Lesson;
const stateOf = (st: LessonStep, n = 3) =>
  play(n, (st.setup as { alg: string }).alg);
const answer = (st: LessonStep) => {
  const q = st.quiz as QuizSpec;
  return q.choices[q.answer];
};

// ── CFOP ──────────────────────────────────────────────

/** 흰 면 아래로 쥐었을 때 앞-오른쪽 칸 짝(코너 흰-초록-주황, 엣지 초록-주황)이 어떤가 */
function pairState(s: PuzzleState): {
  corner: string;
  edge: string;
  kind: "붙음" | "가짜" | "떨어짐";
} {
  const sorted = (x: string) => [...x].sort().join("");
  const pieceAt = (pos: string) =>
    sorted(
      rotations(pos)
        .map((n) => col(s, n))
        .join(""),
    );
  const corner = ["UFR", "URB", "UBL", "ULF", "DFR", "DRB", "DBL", "DLF"].find(
    (p) => pieceAt(p) === sorted("UFL"),
  ) as string;
  const edge = ["UF", "UR", "UB", "UL", "FR", "RB", "BL", "LF"].find(
    (p) => pieceAt(p) === sorted("FL"),
  ) as string;
  if (![...edge].every((f) => corner.includes(f)))
    return { corner, edge, kind: "떨어짐" };
  const joined = [...edge].every((f) => {
    const cn = f + [...corner].filter((x) => x !== f).join("");
    const en = f + [...edge].filter((x) => x !== f).join("");
    return col(s, cn) === col(s, en);
  });
  return { corner, edge, kind: joined ? "붙음" : "가짜" };
}

describe("CFOP 십자", () => {
  const lesson = lessonOf("cfop-cross");
  it("흰색이 위인 엣지 문제: 답의 수만 십자를 만든다", () => {
    const st = step(lesson, "quiz");
    const s = stateOf(st);
    expect(s).toEqual(held(CROSS_TOP_UP));
    const algs = ["F2", "U' F2", "U' F"];
    const ok = algs.map((a) => goalMet(3, play(3, a, s), "cross"));
    expect(ok).toEqual([false, true, false]);
    expect(st.quiz?.answer).toBe(1);
    // 흰-초록 엣지 블럭이 위층에서 흰색이 위
    expect(col(s, "UL")).toBe("U");
    expect(col(s, "LU")).toBe("F");
  });

  it("가운데 줄(짝 색이 앞면·흰색이 앞면)·흰색이 옆인 엣지 해 보기는 그 모양에서 시작한다", () => {
    const tries = lesson.steps.filter((s) => s.kind === "try");
    const middle = stateOf(tries[1] as LessonStep);
    expect([col(middle, "FR"), col(middle, "RF")]).toEqual(["F", "U"]);
    // 흰색이 제자리 면(앞면) 쪽을 보는 가운데 줄(docs/47 16-86)
    const flipped = stateOf(tries[2] as LessonStep);
    expect([col(flipped, "FR"), col(flipped, "RF")]).toEqual(["U", "F"]);
    const side = stateOf(tries[3] as LessonStep);
    expect([col(side, "UF"), col(side, "FU")]).toEqual(["F", "U"]);
  });
});

describe("CFOP F2L 짝", () => {
  const lesson = lessonOf("cfop-f2l-pair");
  const CHOICE = { 붙음: 0, 가짜: 1, 떨어짐: 2 } as const;

  it("진짜 짝·가짜 짝 문제의 답을 엔진으로 센다", () => {
    for (const k of [0, 1]) {
      const st = step(lesson, "quiz", k);
      const p = pairState(stateOf(st));
      expect(st.quiz?.answer, st.body).toBe(CHOICE[p.kind]);
    }
    expect(pairState(held(PAIR_RIGHT))).toMatchObject({
      corner: "UFR",
      edge: "UR",
      kind: "붙음",
    });
    expect(pairState(held(FAKE_PAIR))).toMatchObject({
      corner: "UFR",
      edge: "UF",
      kind: "가짜",
    });
  });

  it("붙은 짝은 엣지 쪽에서 넣는다(오른쪽 R, 앞 F')", () => {
    expect(pairState(held(PAIR_FRONT))).toMatchObject({
      edge: "UF",
      kind: "붙음",
    });
    const st = step(lesson, "quiz", 2);
    const s = stateOf(st);
    const ok = ["U R U' R'", "U' F' U F"].map((a) =>
      goalMet(3, play(3, a, s), "f2l-pair:FR"),
    );
    expect(ok.indexOf(true)).toBe(st.quiz?.answer);
  });

  it("떨어졌지만 바로 들어가는 자리: 흰색 오른쪽+엣지 뒤, 흰색 앞+엣지 왼쪽", () => {
    const r = held(JOIN_RIGHT);
    expect(pairState(r)).toMatchObject({ edge: "UB", kind: "떨어짐" });
    expect(col(r, "RUF")).toBe("U");
    const f = held(JOIN_FRONT);
    expect(pairState(f)).toMatchObject({ edge: "UL", kind: "떨어짐" });
    expect(col(f, "FUR")).toBe("U");
  });

  it("붙이며 넣기 쪽 글: R로 올리고 U로 엣지 블럭을 위-오른쪽으로 옮기면 R'로 내릴 때 짝이 들어간다", () => {
    const afterRU = play(3, "R U", held(JOIN_RIGHT));
    expect(pairState(afterRU).edge).toBe("UR");
    expect(goalMet(3, play(3, "R'", afterRU), "f2l-pair:FR")).toBe(true);
  });
  it("자리 올렸다 내리기 쪽: R U R'는 넣을 자리의 두 블럭을 위 층으로 꺼내고 다른 세 자리와 십자는 그대로 둔다", () => {
    const st = lesson.steps.find(
      (s) =>
        s.kind === "turn" &&
        s.alg === "R U R'" &&
        s.body.includes("「자리 올렸다 내리기」"),
    ) as LessonStep;
    const s = play(3, st.alg as string, stateOf(st));
    const p = pairState(s);
    expect([p.corner[0], p.edge[0]]).toEqual(["U", "U"]);
    for (const g of ["f2l-pair:FL", "f2l-pair:BR", "f2l-pair:BL"] as const)
      expect(goalMet(3, s, g), g).toBe(true);
  });

  it("다른 자리 쪽: y'로 돌리면 둘러보기 목표(왼쪽 면이 앞으로)가 되고, 그때 앞-왼쪽 자리가 앞-오른쪽에 온다", () => {
    const st = step(lesson, "look");
    expect(st.look).toEqual({ color: "R", on: "F" });
    const s = play(3, "y'", stateOf(st));
    // 앞면 센터가 맞춘 큐브의 R 색, 곧 처음의 왼쪽 면이 앞에 왔다
    expect(col(s, "F")).toBe("R");
  });

  it("다른 자리 쪽 글의 세 자리(앞-왼쪽 y'·뒤-오른쪽 y·뒤-왼쪽 y2)는 그 돌리기 뒤 정말 앞-오른쪽에 온다", () => {
    const st = step(lesson, "look");
    // 흰 면 아래로 쥔 처음 모습에서 자리마다 닿은 두 옆면의 센터 색(앞 초록 F, 오른쪽 주황 L, 왼쪽 빨강 R, 뒤 파랑 B)
    const slots = [
      { name: "앞-왼쪽", turn: "y'", faces: ["F", "R"] },
      { name: "뒤-오른쪽", turn: "y", faces: ["B", "L"] },
      { name: "뒤-왼쪽", turn: "y2", faces: ["B", "R"] },
    ];
    for (const sl of slots) {
      expect(st.body, sl.name).toContain(`${sl.name} 자리는 ${sl.turn}`);
      const s = play(3, sl.turn, stateOf(st));
      expect([col(s, "F"), col(s, "R")].sort(), sl.name).toEqual(
        [...sl.faces].sort(),
      );
    }
  });
  // 나머지 37가지와 갈래 강 글의 주장은 f2l-teach.test.ts가 본다
});

describe("2단계 OLL·PLL: 첫 강 그림", () => {
  it("아래 두 층은 맞고 위 층은 흐트러졌으며, 가로줄 → 수네 → T퍼뮤 → Ua퍼뮤로 걸음마다 그 걸음의 목표가 된다", () => {
    const intro = lessonOf("333-2look-intro");
    let s = stateOf(step(intro, "quiz", 0));
    expect(goalMet(3, s, "f2l")).toBe(true);
    const goals = ["yellow-cross", "oll", "yellow-corners", "solved"] as const;
    for (const g of goals) expect(goalMet(3, s, g), g).toBe(false);
    INTRO_LL.forEach((alg, i) => {
      s = play(3, alg, s);
      expect(goalMet(3, s, goals[i] as (typeof goals)[number])).toBe(true);
    });
  });
});

describe("2단계 OLL·PLL: 모양 16가지 개괄", () => {
  it("걸음마다 3·7·2·4가지, 모두 그 걸음 전 모양이고 그 공식을 치면 그 걸음의 목표가 된다", () => {
    const goals = ["yellow-cross", "oll", "yellow-corners", "solved"] as const;
    expect(TWO_LOOK_GROUPS.map((g) => g.cases.length)).toEqual([3, 7, 2, 4]);
    TWO_LOOK_GROUPS.forEach((g, i) => {
      const goal = goals[i] as (typeof goals)[number];
      for (const c of g.cases) {
        const s = held(c.alg);
        expect(goalMet(3, s, goal), c.id).toBe(false);
        expect(goalMet(3, play(3, c.alg, s), goal), c.id).toBe(true);
        // 앞 걸음까지는 끝난 모양이다
        if (i > 0)
          expect(goalMet(3, s, goals[i - 1] as (typeof goals)[number])).toBe(
            true,
          );
      }
    });
  });
});

describe("CFOP 2단계 OLL", () => {
  /** 위 코너마다 노랑(D)이 보는 면 */
  const yellowAt = (s: PuzzleState) =>
    Object.fromEntries(
      ["UFL", "UFR", "UBR", "UBL"].map((p) => [
        p,
        (rotations(p).find((n) => col(s, n) === "D") as string)[0],
      ]),
    );
  const LOOK: Record<string, Record<string, string>> = {
    "2look-oll-21": { UFL: "F", UFR: "F", UBR: "B", UBL: "B" },
    "2look-oll-22": { UFL: "L", UFR: "F", UBR: "B", UBL: "L" },
    "2look-oll-23": { UFL: "U", UFR: "U", UBR: "B", UBL: "B" },
    "2look-oll-24": { UFL: "F", UFR: "U", UBR: "U", UBL: "B" },
    "2look-oll-25": { UFL: "U", UFR: "F", UBR: "U", UBL: "L" },
    "2look-oll-26": { UFL: "F", UFR: "R", UBR: "U", UBL: "L" },
    "2look-oll-27": { UFL: "U", UFR: "F", UBR: "R", UBL: "B" },
  };
  it("코너 일곱 모양: 알아보는 법(note)이 상황과 맞는다", () => {
    for (const c of TWO_LOOK_OLL.filter((x) => x.group === "corners"))
      expect(yellowAt(held(c.algs[0] as string)), c.id).toEqual(LOOK[c.id]);
  });

  it("수네·안티수네 가르기: 위를 보는 코너 블럭을 앞-왼쪽에 두면 수네 모양은 앞-오른쪽 노랑이 앞, 안티수네 모양은 오른쪽(U2 뒤)", () => {
    const of = (id: string) =>
      held(TWO_LOOK_OLL.find((c) => c.id === id)?.algs[0] ?? "");
    expect(yellowAt(of("2look-oll-27"))).toMatchObject({ UFL: "U", UFR: "F" });
    const anti = of("2look-oll-26");
    expect(yellowAt(anti)).toMatchObject({ UBR: "U" });
    expect(yellowAt(play(3, "U2", anti))).toMatchObject({
      UFL: "U",
      UFR: "R",
    });
  });

  it("모양 이름 문제: 답의 공식만 윗면을 노랗게 한다", () => {
    const st = step(lessonOf(TWO_LOOK_STEP_LESSONS.face), "quiz", 1);
    const s = stateOf(st);
    const byName = (name: string) =>
      TWO_LOOK_OLL.find((c) => c.name.replace(/^코너: /, "").startsWith(name))
        ?.algs[0] as string;
    const ok = (st.quiz as QuizSpec).choices.map((n) =>
      goalMet(3, play(3, byName(n), s), "oll"),
    );
    expect(ok.indexOf(true)).toBe(st.quiz?.answer);
    expect(ok.filter(Boolean)).toHaveLength(1);
  });

  it("노란 십자 강에 엣지 공식 셋, 노란 면 강에 코너 공식 일곱이 시연과 해 보기로 하나씩 있다", () => {
    const of = (id: string, kind: LessonStep["kind"]) =>
      lessonOf(id)
        .steps.filter((s) => s.kind === kind)
        .map((s) => s.alg);
    for (const [lesson, group] of [
      [TWO_LOOK_STEP_LESSONS.cross, "edges"],
      [TWO_LOOK_STEP_LESSONS.face, "corners"],
    ] as const) {
      const algs = TWO_LOOK_OLL.filter((c) => c.group === group).map(
        (c) => c.algs[0],
      );
      expect(new Set(of(lesson, "demo")), lesson).toEqual(new Set(algs));
      expect(of(lesson, "demo"), lesson).toHaveLength(algs.length);
      // 해 보기는 모양마다 하나 + 끝의 섞인 해 보기(공식 없음)
      expect(of(lesson, "try")).toEqual([...of(lesson, "demo"), undefined]);
    }
  });

  it("점 모양: 가로줄 공식 한 번이면 아래 두 층은 그대로이고 앞·오른쪽 ㄱ자가 된다", () => {
    const dot = held(
      TWO_LOOK_OLL.find((c) => c.id === "2look-oll-dot")?.algs[0] as string,
    );
    const s = play(3, "F R U R' U' F'", dot);
    expect(goalMet(3, s, "f2l")).toBe(true);
    const up = ["UF", "UR", "UB", "UL"].filter((e) => col(s, e) === "D");
    expect(up).toEqual(["UF", "UR"]);
  });
});

/** 공식 짜임 덩어리 글의 「아래 두 층이 흐트러져요·돌아와요」가 엔진으로 잰 것과 같다(docs/47 16-41) */
describe("2단계 OLL·PLL 걸음마다의 강: 모양마다 시연(덩어리)과 해 보기", () => {
  const ALL = [...CROSS_CASES, ...FACE_CASES, ...CORNER_CASES, ...EDGE_CASES];

  it("덩어리를 이으면 시연 공식이고, 시연과 해 보기는 같은 상황이며 그 걸음의 목표가 된다", () => {
    const lessons = Object.values(TWO_LOOK_STEP_LESSONS).map(lessonOf);
    for (const c of ALL) {
      const demo = lessons
        .flatMap((l) => l.steps)
        .find((s) => s.kind === "demo" && s.body === c.demo) as LessonStep;
      expect(demo, c.id).toBeDefined();
      expect(demo.chunks?.map((k) => k.moves).join(" "), c.id).toBe(demo.alg);
      const all = lessons.flatMap((l) => l.steps);
      const t = all[all.indexOf(demo) + 1] as LessonStep;
      expect([t.kind, t.alg, t.setup], c.id).toEqual([
        "try",
        demo.alg,
        demo.setup,
      ]);
      expect(
        goalMet(
          3,
          play(3, demo.alg as string, stateOf(demo)),
          t.goal as GoalName,
        ),
        c.id,
      ).toBe(true);
    }
  });

  it("덩어리 글이 「흐트러져요」면 그 뒤 아래 두 층이 흐트러졌고, 「아래 두 층이 돌아와요」면 맞아 있다", () => {
    for (const c of ALL) {
      const alg =
        c.alg ??
        ([...TWO_LOOK_OLL, ...TWO_LOOK_PLL].find((x) => x.id === c.id)
          ?.algs[0] as string);
      let s = held(alg);
      for (const k of c.chunks) {
        s = play(3, k.moves, s);
        const f2l = goalMet(3, s, "f2l");
        if (/아래 두 층(이|은)? ?(흐트러져|흐트러진)/.test(k.says))
          expect(f2l, `${c.id} ${k.moves}`).toBe(false);
        if (/아래 두 층(이|은)? 돌아와/.test(k.says))
          expect(f2l, `${c.id} ${k.moves}`).toBe(true);
      }
    }
  });

  it("Y퍼뮤는 헤드라이트가 없으면 어느 쪽으로 쥐어도 코너 자리를 맞춘다", () => {
    for (const u of ["", "U", "U2", "U'"])
      expect(
        goalMet(3, play(3, Y_PERM, play(3, u, held(Y_PERM))), "yellow-corners"),
        u,
      ).toBe(true);
  });

  it("걸음마다의 첫머리 열람 표는 그 걸음의 모든 모양(끝난 모양 포함)이고, 칸마다 그림 그대로 공식을 치면 그 걸음이 끝난다", () => {
    // 걸음 강 키(ll-groups.ts)와 그 걸음 앞뒤의 목표
    const steps = [
      ["2look-oll-edges", "f2l", "yellow-cross", 3],
      ["2look-oll-corners", "yellow-cross", "oll", 7],
      ["2look-pll-corners", "oll", "yellow-corners", 2],
      ["2look-pll-edges", "yellow-corners", "solved", 4],
    ] as const;
    for (const [key, prev, goal, count] of steps) {
      const group = llGroup(key);
      expect(group?.caseIds, key).toHaveLength(count);
      for (const id of group?.caseIds ?? []) {
        const c = llCase(id);
        const s = llShownState(c);
        expect(goalMet(3, s, prev), id).toBe(true);
        expect(goalMet(3, s, goal), id).toBe(false);
        expect(goalMet(3, play(3, c.alg, s), goal), id).toBe(true);
        // 덩어리를 이으면 공식이다
        expect(c.chunks.map((k) => k.moves).join(" "), id).toBe(c.alg);
      }
      // 끝에 그 걸음을 건너뛰는 모양 한 칸
      const done = llGroupExtra(key).done;
      expect(done, key).toBeDefined();
      // 건너뛰는 칸 이름은 표 제목(걸음 이름)과 달라야 끝난 모양인 줄 안다
      expect(done?.name, key).not.toBe(group?.label);
      expect(done?.name, key).not.toBe(group?.label.replace(/^노란 /, ""));
      const s = llShownState({ picture: done?.picture ?? "", auf: "" });
      expect(goalMet(3, s, prev), `${key} done`).toBe(true);
      expect(goalMet(3, s, goal), `${key} done`).toBe(true);
    }
    // 강 첫 쪽이 그 표를 보이고, 글은 맥락 몇 문장뿐이다(자세한 설명은 다음 쪽, standing-rules 1절 첫머리)
    const firsts = Object.values(TWO_LOOK_STEP_LESSONS).map(
      (id) => lessonOf(id).steps[0] as LessonStep,
    );
    expect(firsts.map((s) => s.sheet)).toEqual(
      steps.map(([key]) => `ll-${key}`),
    );
    // 강 끝은 그 걸음 연습과 다 익혔는지 확인으로 잇는다
    expect(
      Object.values(TWO_LOOK_STEP_LESSONS).map((id) => lessonOf(id).drillGroup),
    ).toEqual(steps.map(([key]) => key));
    for (const s of firsts)
      expect(s.body.split(/(?<=요\.)\s/).length, s.body).toBeLessThanOrEqual(4);
  });
});

describe("CFOP 2단계 PLL", () => {
  /** 옆면마다 위 줄 양 끝 코너 칸이 같은 색인가(헤드라이트) */
  const ROW: Record<string, [string, string, string]> = {
    F: ["FUL", "FU", "FUR"],
    R: ["RUF", "RU", "RUB"],
    B: ["BUR", "BU", "BUL"],
    L: ["LUB", "LU", "LUF"],
  };
  const headlights = (s: PuzzleState) =>
    Object.keys(ROW).filter((f) => {
      const [a, , b] = ROW[f] as [string, string, string];
      return col(s, a) === col(s, b);
    });

  it("T는 헤드라이트가 왼쪽 하나, Y는 없음, 엣지 공식은 네 면 모두", () => {
    expect(headlights(held(T_PERM))).toEqual(["L"]);
    expect(headlights(held(Y_PERM))).toEqual([]);
    for (const id of ["2look-pll-ua", "2look-pll-ub", "2look-pll-h"])
      expect(
        headlights(held(TWO_LOOK_PLL.find((c) => c.id === id)?.algs[0] ?? "")),
      ).toHaveLength(4);
    expect(headlights(held(Z_PERM_AUF))).toHaveLength(4);
  });

  it("Z퍼뮤는 U'를 붙인 상황에서 코너가 옆 센터와 맞는다", () => {
    const centre = (s: PuzzleState, f: string) =>
      FACES[
        faceColors(3, s)[
          cubeTopology(3).stickerAt(
            [
              f === "R" ? 1 : f === "L" ? -1 : 0,
              0,
              f === "F" ? 1 : f === "B" ? -1 : 0,
            ],
            FACES.indexOf(f),
          )
        ] as number
      ];
    const s = held(Z_PERM_AUF);
    for (const f of Object.keys(ROW))
      expect(col(s, (ROW[f] as string[])[0] as string), f).toBe(centre(s, f));
  });

  it("T퍼뮤가 바꾸는 코너는 노랑-주황이 붙은 오른쪽 둘이다", () => {
    const moved = ["UFR", "URB", "UBL", "ULF"].filter((p) =>
      rotations(p).some((n) => col(held(T_PERM), n) !== col(held(""), n)),
    );
    expect(moved.sort()).toEqual(["UFR", "URB"]);
    // 맞춘 큐브를 흰 면 아래로 쥐면 오른쪽은 주황(L)
    expect(col(held(""), "RU")).toBe("L");
  });

  it("Ua는 앞 엣지가 오른쪽 면 색, Ub는 왼쪽 면 색(뒤가 다 맞음)", () => {
    const of = (id: string) =>
      held(TWO_LOOK_PLL.find((c) => c.id === id)?.algs[0] ?? "");
    for (const [id, side] of [
      ["2look-pll-ua", "RUF"],
      ["2look-pll-ub", "LUF"],
    ] as const) {
      const s = of(id);
      expect(col(s, "FU"), id).toBe(col(s, side));
      expect(col(s, "BU")).toBe(col(s, "BUR"));
    }
  });

  it("고르기 문제: 헤드라이트 없음 → Y퍼뮤, 엣지 모양 → 답의 공식만 맞춘다", () => {
    const lesson = lessonOf(TWO_LOOK_STEP_LESSONS.corners);
    // 첫 쪽(몇 면인가)은 한 면, 둘째 쪽은 어디에 둘까
    expect(headlights(stateOf(step(lesson, "quiz", 0)))).toEqual(["L"]);
    expect(answer(step(lesson, "quiz", 0))).toBe("한 면");
    const noLights = step(lesson, "quiz", 2);
    expect(headlights(stateOf(noLights))).toEqual([]);
    expect(answer(noLights)).toBe("Y퍼뮤 한 번");
    const all = step(lesson, "quiz", 3);
    expect(headlights(stateOf(all))).toHaveLength(4);
    const edges = step(lessonOf(TWO_LOOK_STEP_LESSONS.edges), "quiz", 0);
    const s = stateOf(edges);
    const algs = [
      ["2look-pll-ua", "2look-pll-ub"],
      ["2look-pll-h"],
      ["2look-pll-z"],
    ].map((ids) =>
      ids.some((id) =>
        ["", "U", "U'", "U2"].some((u) =>
          goalMet(
            3,
            play(
              3,
              `${TWO_LOOK_PLL.find((c) => c.id === id)?.algs[0]} ${u}`,
              s,
            ),
            "solved",
          ),
        ),
      ),
    );
    expect(algs.indexOf(true)).toBe(edges.quiz?.answer);
    expect(algs.filter(Boolean)).toHaveLength(1);
  });
});

describe("CFOP 한눈에 시연", () => {
  it("단계별 수가 섞인 큐브를 다 맞춘다(십자 → F2L 넷 → OLL → PLL)", () => {
    const demo = step(lessonOf("cfop-overview"), "demo");
    const s0 = stateOf(demo);
    let s = play(3, CFOP21.cross, s0);
    expect(goalMet(3, s, "cross")).toBe(true);
    for (const f of CFOP21.f2l) s = play(3, f, s);
    expect(goalMet(3, s, "f2l")).toBe(true);
    s = play(3, CFOP21.oll, s);
    expect(goalMet(3, s, "oll")).toBe(true);
    expect(goalMet(3, play(3, CFOP21.pll, s), "solved")).toBe(true);
    expect(goalMet(3, play(3, demo.alg as string, s0), "solved")).toBe(true);
  });
});

// ── 큰 큐브 ──────────────────────────────────────────────

describe("4×4·5×5", () => {
  const nn = (n: number) => n * n;
  /** 면 f의 센터(바깥 줄이 아닌) 칸 색들 */
  const centerColors = (n: number, s: PuzzleState, f: number) => {
    const out: number[] = [];
    const colors = faceColors(n, s);
    for (let r = 1; r < n - 1; r++)
      for (let c = 1; c < n - 1; c++)
        out.push(colors[f * nn(n) + r * n + c] as number);
    return out;
  };

  it("노랑 모으기 상황은 노란 면을 위로 쥐었고 흰 센터(아래)가 다 맞은 채 시작한다", () => {
    const s = play(4, CENTER_YELLOW_SETUP);
    expect(centerColors(4, s, 3).every((c) => c === 0)).toBe(true);
    expect(centerColors(4, s, 0).every((c) => c === 3)).toBe(false);
    expect(goalMet(4, play(4, CENTER_YELLOW, s), "centers")).toBe(true);
  });

  it("마지막 두 면 상황은 파란 면을 위로 쥐었고 위·앞 두 면만 섞여 있다", () => {
    const s = play(4, CENTER_LAST_TWO_SETUP);
    expect(centerColors(4, s, 0)).toContain(5);
    const mixed = [0, 1, 2, 3, 4, 5].filter(
      (f) => new Set(centerColors(4, s, f)).size > 1,
    );
    expect(mixed).toEqual([0, 2]);
  });

  it("코너 둘만 바뀐 4×4: PLL 패리티 뒤 3×3 처음 맞추기의 마지막 층 차례(옆면 → 코너 자리 → 코너 방향)로 맞는다", () => {
    const s = play(4, CORNER_SWAP_444_SETUP);
    expect(goalMet(4, play(4, CORNER_SWAP_444, s), "solved")).toBe(true);
    // 모범 답은 PLL 패리티 + 3×3 처음 맞추기 규칙이 낸 수이고, 옆면 맞추기 공식이 들어 있다(T퍼뮤가 아니다)
    expect(CORNER_SWAP_444.startsWith(PARITY_4X4[1]?.algs[0] ?? "-")).toBe(
      true,
    );
    expect(CORNER_SWAP_444).toContain("R U R' U R U2 R' U");
    expect(CORNER_SWAP_444).not.toContain(
      "R U R' U' R' F R2 U' R' U' R U R' F'",
    );
  });

  it("코너 둘만 바뀐 4×4: 처음엔 엣지·센터가 다 맞고 코너 칸만 다르다", () => {
    // 상황은 흰 면 아래로 쥔(z2) 것이라, 다시 z2로 되돌려 맞춘 큐브와 칸을 견준다
    const s = play(4, `${CORNER_SWAP_444_SETUP} z2`);
    const topo = cubeTopology(4);
    const diff = diffColors(4, s);
    expect(diff.length).toBeGreaterThan(0);
    expect(
      diff.every(
        (i) => topo.pieces[topo.stickers[i]?.piece ?? 0]?.kind === "corner",
      ),
    ).toBe(true);
  });

  it("5×5 센터: 대각선 조각은 대각선 자리끼리만 오간다(문제 답)", () => {
    const topo = cubeTopology(5);
    const diagonal = (i: number) => {
      const p = topo.pieces[topo.stickers[i]?.piece ?? 0];
      if (p?.kind !== "innerCenter") return null;
      return p.position.filter((v) => v === 0).length === 0;
    };
    const s = play(5, "R 2U F' 2R B 2D L2 2F U' 2L D 2B'");
    for (let i = 0; i < s.perm.length; i++) {
      const here = diagonal(i);
      if (here === null) continue;
      expect(diagonal(s.perm[i] as number)).toBe(here);
    }
    const q = step(lessonOf("555-centers"), "quiz");
    expect(answer(q)).toMatch(/^아니요/);
  });

  it("4×4 엣지 찾기: 빨강-초록 날개 둘이 앞-오른쪽 위와 앞-왼쪽 아래에 있다", () => {
    const s = play(4, "Dw'");
    const topo = cubeTopology(4);
    const colors = faceColors(4, s);
    const at = topo.pieces
      .filter((p) => p.kind === "wing")
      .filter(
        (p) =>
          p.stickers
            .map((i) => colors[i] as number)
            .sort()
            .join() === "1,2",
      )
      .map((p) => p.position.join());
    expect(at.sort()).toEqual(["-1.5,-0.5,1.5", "1.5,0.5,1.5"].sort());
  });
});

// ── 블라인드 ──────────────────────────────────────────────

const EDGE_STICKERS =
  "UB UR UF UL LU LF LD LB FU FR FD FL RU RB RD RF BU BL BD BR DF DR DB DL".split(
    " ",
  );
const CORNER_STICKERS =
  "UBL UBR UFR UFL LUB LUF LDF LDB FUL FUR FDR FDL RUF RUB RDB RDF BUR BUL BDL BDR DFL DFR DBR DBL".split(
    " ",
  );
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWX";
const sameSticker = (a: string, b: string) =>
  a.length === b.length && a[0] === b[0] && [...a].every((c) => b.includes(c));

/** 버퍼에서 시작해 글자 줄을 따라간다(버퍼 조각이 나오면 끝) */
function memo(s: PuzzleState, list: string[], buffer: string): string {
  const out: string[] = [];
  let at = buffer;
  for (let i = 0; i < 24; i++) {
    // 이 자리 칸들의 색 = 그 조각의 제자리 칸 이름
    const home = rotations(at)
      .map((n) => col(s, n))
      .join("");
    if ([...home].sort().join("") === [...buffer].sort().join("")) break;
    const k = list.findIndex((x) => sameSticker(x, home));
    out.push(LETTERS[k] as string);
    at = home;
  }
  return out.join(" ");
}

describe("블라인드 외우기", () => {
  it("글자 이름표가 bld.ts의 자리와 같다", () => {
    for (const t of BLD_EDGE_TARGETS)
      expect(
        sameSticker(
          EDGE_STICKERS[LETTERS.indexOf(t.letter)] as string,
          t.sticker,
        ),
        t.letter,
      ).toBe(true);
    for (const t of BLD_CORNER_TARGETS)
      expect(
        sameSticker(
          CORNER_STICKERS[LETTERS.indexOf(t.letter)] as string,
          t.sticker,
        ),
        t.letter,
      ).toBe(true);
  });

  it("외우기 문제의 답은 버퍼에서 따라간 글자 줄이다", () => {
    const solveE = (letters: string) => play(3, setupFor(sendEdges(letters)));
    const solveC = (letters: string) => play(3, setupFor(sendCorners(letters)));
    expect(memo(solveE(MEMO_EDGES_2), EDGE_STICKERS, "UR")).toBe(MEMO_EDGES_2);
    expect(memo(solveE(MEMO_EDGES_4), EDGE_STICKERS, "UR")).toBe(MEMO_EDGES_4);
    expect(memo(solveC(MEMO_CORNERS_2), CORNER_STICKERS, "UBL")).toBe(
      MEMO_CORNERS_2,
    );
    const edges = lessonOf("bld-edges");
    const corners = lessonOf("bld-corners");
    expect(answer(step(edges, "quiz", 2))).toBe(MEMO_EDGES_2);
    expect(memo(stateOf(step(edges, "quiz", 2)), EDGE_STICKERS, "UR")).toBe(
      MEMO_EDGES_2,
    );
    expect(memo(stateOf(step(edges, "quiz", 3)), EDGE_STICKERS, "UR")).toBe(
      answer(step(edges, "quiz", 3)),
    );
    expect(
      memo(stateOf(step(corners, "quiz", 1)), CORNER_STICKERS, "UBL"),
    ).toBe(answer(step(corners, "quiz", 1)));
  });

  it("준비 수 문제와 코너 글자 문제의 답이 자료와 같다", () => {
    const j = step(lessonOf("bld-edges"), "quiz", 1);
    expect(answer(j)).toBe(
      BLD_EDGE_TARGETS.find((t) => t.letter === "J")?.setup,
    );
    const letters = lessonOf("bld-letters");
    const q = step(letters, "quiz", 1);
    expect(answer(q)).toBe("J");
    expect(
      sameSticker(
        BLD_CORNER_TARGETS.find((t) => t.letter === "J")?.sticker ?? "",
        "FUR",
      ),
    ).toBe(true);
  });

  it("제자리에서 뒤집힌 엣지: 버퍼와 위-앞 엣지 칸만 다르고, C I로 맞는다", () => {
    const s = play(3, setupFor(sendEdges(FLIPPED_EDGE)));
    expect(diffColors(3, s).sort()).toEqual(
      [sticker("UF"), sticker("FU"), sticker("UR"), sticker("RU")].sort(),
    );
    expect(goalMet(3, play(3, sendEdges(FLIPPED_EDGE), s), "solved")).toBe(
      true,
    );
  });

  it("제자리에서 돌아간 코너: 버퍼와 위-앞-오른쪽 코너 칸만 다르고, C 칸의 스티커 제자리가 J, C J로 맞는다", () => {
    const s = play(3, setupFor(sendCorners(TWISTED_CORNER)));
    expect(diffColors(3, s).sort()).toEqual(
      ["UFR", "FUR", "RUF", "UBL", "LUB", "BUL"].map(sticker).sort(),
    );
    // 윗면 칸 C에 초록(맞춘 큐브의 앞면 색) 스티커가 와 있어, 그 스티커가 제자리에서 놓일 칸은 앞면 칸 J다
    expect(col(s, "UFR")).toBe("F");
    expect(goalMet(3, play(3, sendCorners(TWISTED_CORNER), s), "solved")).toBe(
      true,
    );
    const q = step(lessonOf("bld-corners"), "quiz", 2);
    expect(answer(q)).toBe(TWISTED_CORNER);
  });
});

// ── 과정 끝 ──────────────────────────────────────────────

describe("과정 끝과 먼저 배울 과정", () => {
  it("3×3·2×2·2단계 OLL·PLL·CFOP·4×4 과정 끝에 섞인 큐브를 처음부터 맞추는 마무리가 있다", () => {
    for (const id of [
      "333-beginner",
      "222-beginner",
      "333-2look",
      "cfop",
      "444-reduction",
    ]) {
      const c = courseById(id);
      const last = c?.lessons.at(-1);
      expect(last?.id).toBe(`${id}-finale`);
      const t = last?.steps.find((s) => s.kind === "try");
      expect(t?.goal).toBe("solved");
      expect(t?.setup && "rule" in t.setup).toBe(true);
    }
  });

  it("먼저 배울 과정이 모두 있는 과정이고, 과정 끝 「다음 과정」은 그 거꾸로다", () => {
    for (const c of COURSES)
      for (const r of c.requires ?? [])
        expect(courseById(r), c.id).toBeDefined();
    const base = courseById("333-beginner");
    expect(base && nextCourses(base).map((c) => c.id)).toEqual([
      // 노란 십자까지 같은 강을 쓰고 그 뒤를 코너 방향부터(docs/47 16-33)
      "333-twist-first",
      // 흰 십자를 3×3 처음 맞추기 강으로 잇는다(docs/56 3-2)
      "333-one-alg",
      "222-from333",
      // 3×3 큰 길: 처음 맞추기 → 십자와 F2L → 2단계 OLL·PLL → CFOP(docs/60 3절)
      "333-cross-f2l",
      // 코너 여덟을 3×3 처음 맞추기 공식 그대로 맞춘다(docs/47 16-59)
      "333-corners-first",
      "444-reduction",
    ]);
  });

  it("큐브의 기초는 해법 목록 밖이고, 마지막 단원 다음은 초보자 과정 첫 단원이다", () => {
    expect(BASICS.lessons.map((l) => l.id)).toEqual([
      "333-start",
      "333-piece-moves",
      "333-notation",
    ]);
    expect(METHOD_COURSES.map((c) => c.id)).not.toContain(BASICS.id);
    expect(COURSES[0]?.id).toBe(BASICS.id);
    const beginner = courseById("333-beginner");
    expect(nextLesson(BASICS, "333-start")?.id).toBe("333-piece-moves");
    expect(nextLesson(BASICS, "333-notation")?.id).toBe(
      beginner?.lessons[0]?.id,
    );
    expect(findLesson("333-notation")?.course.id).toBe(BASICS.id);
    // 이어 읽는 과정이 없는 과정의 마지막 단원은 다음 단원이 없다(과정 끝 「다음에 할 것」)
    const last = beginner?.lessons.at(-1);
    expect(beginner && last && nextLesson(beginner, last.id)).toBeNull();
  });

  it("초보자 → 십자와 F2L → 2단계 OLL·PLL → CFOP 차례이고, 걸음마다의 강 넷은 다리 강의에만 있다", () => {
    expect(courseById("333-cross-f2l")?.requires).toEqual(["333-beginner"]);
    expect(courseById("333-2look")?.requires).toEqual(["333-cross-f2l"]);
    expect(courseById("cfop")?.requires).toEqual(["333-2look"]);
    const where = (id: string) =>
      COURSES.filter((c) => c.lessons.some((l) => l.id === id)).map(
        (c) => c.id,
      );
    for (const id of Object.values(TWO_LOOK_STEP_LESSONS))
      expect(where(id), id).toEqual(["333-2look"]);
    // 옛 강 둘은 없어지고 나눈 강으로 옮긴다(progress.ts LESSON_SPLITS)
    expect(where("cfop-2look-oll")).toEqual([]);
    expect(where("cfop-2look-pll")).toEqual([]);
    // 십자·F2L 강은 id 그대로 「3×3 십자와 F2L」 강의 한 곳에만(docs/60 3절)
    expect(where("cfop-cross")).toEqual(["333-cross-f2l"]);
    expect(where("cfop-f2l-pair")).toEqual(["333-cross-f2l"]);
  });

  it("CFOP·다리 강의 강은 훈련 묶음으로 이어진다", () => {
    // 전체 OLL·PLL 첫 강과 PLL 강 여섯(묶음 다섯·한 번에 알아보기)은 PLL로, OLL 강 아홉은 OLL로, 묶음 강은 그 묶음으로
    // 좁힌다(docs/57)
    // 십자 강 넷은 묶음이 없고 F2L 짝 강과 갈래 강 넷은 F2L 그 갈래로(docs/47 16-87)
    const crossF2l = courseById("333-cross-f2l")?.lessons ?? [];
    expect(crossF2l.map((l) => l.drill)).toEqual([
      ...Array(4).fill(undefined),
      ...Array(5).fill("f2l"),
    ]);
    expect(crossF2l.slice(4).map((l) => l.drillGroup)).toEqual([
      "f2l-basic",
      "f2l-side",
      "f2l-slot-one",
      "f2l-up",
      "f2l-slot-both",
    ]);
    expect(CFOP_INTRO.lessons.map((l) => l.drill)).toEqual([
      undefined,
      ...Array(7).fill("pll"),
      ...Array(9).fill("oll"),
      // 1LLL 강 52(소개·OLL 강 50·한 번에 알아보기)는 1LLL로(docs/47 16-73)
      ...Array(52).fill("1lll"),
    ]);
    expect(CFOP_INTRO.lessons.map((l) => l.drillGroup)).toEqual([
      undefined,
      undefined,
      "pll-edges",
      "pll-corners",
      "pll-adjacent",
      "pll-diagonal",
      "pll-g",
      "all",
      "oll-ocll",
      "oll-tscw",
      "oll-ccp",
      "oll-ifish",
      "oll-knight",
      "oll-l",
      "oll-bolt",
      "oll-dot",
      "all",
      // 1LLL 소개는 OLL 45 묶음, OLL 강은 그 OLL 묶음, 한 번에 알아보기는 1LLL 전부
      "1lll-o45",
      ...LL1_OLLS.map((o) => `1lll-o${o.num}`),
      undefined,
    ]);
    expect(TWO_LOOK_LL.lessons.map((l) => l.drill)).toEqual([
      undefined,
      "2look-oll",
      "2look-oll",
      "2look-pll",
      "2look-pll",
    ]);
  });
});
