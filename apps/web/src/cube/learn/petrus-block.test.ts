// 페트루스 블록 짝 넣기(petrus-path.ts nextBlockPair, docs/47 16-48): 2×2×2 ③ 뒤-왼쪽 자리와 2×2×3 ② 앞-왼쪽 자리.
// 엣지 방향을 고치기 전이라 위 층 짝 엣지 블럭은 앞뒤 색이 위일 때(왼쪽 면 L로)와 빨강이 위일 때(그 자리의 앞뒤 면으로
// 거울) 둘 다 있다. 경우 스물넷마다 규칙이 그 경우로 알아보고 넣는지, 블록을 지키는지, 무작위 섞기를 규칙만으로 끝내며
// 모든 경우를 만나는지 본다.
import { randomCubeState, solvedCube } from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";
import { describe, expect, it } from "vitest";

import { goalMet } from "./judge";
import { methodGoalMet } from "./judge-methods";
import {
  PETRUS,
  PT_BL_FOUR,
  PT_BL_MAKE,
  PT_BL_MAKE_RED,
  PT_BL_SPLIT,
  PT_BL_STUCK,
  PT_FL_FOUR,
  PT_FL_LIFT,
} from "./lessons-zz";
import {
  blockBasics,
  blockCaseAlg,
  blockCaseId,
  blockCaseSetup,
  PETRUS_BLOCK_CASES as CASES,
  nextBlockPair,
  nextPetrusBlock,
  PETRUS_HOLD,
  type PetrusBlockCase,
  type PetrusBlockSlot,
  runPetrusBlock,
  stepMovesPetrusBlock,
} from "./petrus-path";
import type { Lesson } from "./types";
import { pieceSolved, play3 } from "./zz-path";

/** 블록 조각(엔진 색 번호: 0 흰 1 빨강 2 초록 5 파랑) */
const P222 = [
  [0, 1],
  [0, 5],
  [0, 5, 1],
  [5, 1],
];
const P223 = [...P222, [0, 2], [0, 2, 1], [2, 1]];
const kept = (s: PuzzleState, pieces: number[][]) =>
  pieces.every((p) => pieceSolved(s, p));
const SLOT_PIECES: Record<PetrusBlockSlot, number[][]> = {
  BL: P222,
  FL: P223,
};

const caseState = (c: PetrusBlockCase, slot: PetrusBlockSlot) =>
  play3(solvedCube(3), blockCaseSetup(c, slot));

describe("블록 짝: 경우 스물넷", () => {
  for (const slot of ["BL", "FL"] as const) {
    it(`${slot}: 경우마다 규칙이 그 경우로 알아보고, 기본 넣기·만들기·떼기만으로 넣으며 블록을 지킨다`, () => {
      for (const c of CASES) {
        const s = caseState(c, slot);
        const st = nextBlockPair(s, slot);
        expect(st?.caseId, JSON.stringify(c)).toBe(blockCaseId(c));
        expect(st?.hold).toBe("");
        let t = s;
        for (let i = 0; i < 3; i++) {
          const x = nextBlockPair(t, slot);
          if (!x) break;
          t = play3(t, stepMovesPetrusBlock(x));
        }
        expect(nextBlockPair(t, slot), JSON.stringify(c)).toBeNull();
        expect(kept(t, SLOT_PIECES[slot]), JSON.stringify(c)).toBe(true);
      }
    });
  }

  it("기본 넣기 넷: 뒤-왼쪽은 U L U' L' · L U L' · U' B' U B · B' U' B, 앞-왼쪽은 U' L' U L · L' U' L · U F U' F' · F U F'", () => {
    expect(blockBasics("BL")).toEqual({
      one: "U L U' L'",
      two: "L U L'",
      three: "U' B' U B",
      four: "B' U' B",
    });
    expect(blockBasics("FL")).toEqual({
      one: "U' L' U L",
      two: "L' U' L",
      three: "U F U' F'",
      four: "F U F'",
    });
  });

  it("빨강이 위인 경우는 앞뒤 색이 위인 경우를 대각선 거울에 비춘 것이라 왼쪽 면을 쓰지 않는다", () => {
    for (const slot of ["BL", "FL"] as const)
      for (const c of CASES.filter((x) => !x.fbUp))
        expect(blockCaseAlg(c, slot)).not.toMatch(/L/);
  });
});

describe("무작위 섞기를 규칙만으로", () => {
  it("무작위 400개: 2×2×2 → 2×2×3을 규칙만으로 끝내고, 짝을 넣은 뒤로는 블록을 지키며, 모든 경우를 만난다", () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 400; seed++) {
      let s = play3(randomCubeState(3, seed), PETRUS_HOLD);
      let done222 = false;
      for (let i = 0; ; i++) {
        const st = nextPetrusBlock(s);
        if (!st) break;
        expect(i, `씨앗 ${seed}`).toBeLessThan(16);
        seen.add(`${st.part}:${st.caseId}`);
        s = play3(s, stepMovesPetrusBlock(st));
        if (kept(s, P222)) done222 = true;
        if (done222) expect(kept(s, P222), `씨앗 ${seed}`).toBe(true);
      }
      expect(methodGoalMet(3, s, "petrus-223"), `씨앗 ${seed}`).toBe(true);
      expect(kept(s, P223), `씨앗 ${seed}`).toBe(true);
      expect(
        runPetrusBlock(play3(randomCubeState(3, seed), PETRUS_HOLD)).state.perm,
      ).toEqual(s.perm);
    }
    const pairs = (slot: string) =>
      CASES.map((c) => `${slot}:${blockCaseId(c)}`);
    expect([...seen].filter((k) => !k.endsWith(":edge")).sort()).toEqual(
      [
        ...pairs("BL"),
        ...pairs("FL"),
        "BL:out-own",
        "BL:lift-r",
        "BL:lift-f",
        "FL:out-own",
        "FL:lift-r",
      ].sort(),
    );
  });

  it("2×2×2까지만: 앞쪽 엣지 블럭과 앞-왼쪽 짝은 보지 않는다", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const r = runPetrusBlock(
        play3(randomCubeState(3, seed), PETRUS_HOLD),
        "222",
      );
      expect(r.steps.every((st) => ["dl", "db", "BL"].includes(st.part))).toBe(
        true,
      );
      expect(kept(r.state, P222), `씨앗 ${seed}`).toBe(true);
    }
  });
});

describe("페트루스 한눈에 강의 블록 짝 쪽(lessons-zz.ts)", () => {
  const intro = PETRUS.lessons[0] as Lesson;
  const at = (s: string) => play3(solvedCube(3), s);
  const steps = (s: string, slot: PetrusBlockSlot) => {
    const out: NonNullable<ReturnType<typeof nextBlockPair>>[] = [];
    let t = at(s);
    for (let st = nextBlockPair(t, slot); st; st = nextBlockPair(t, slot)) {
      out.push(st);
      t = play3(t, stepMovesPetrusBlock(st));
    }
    return out;
  };

  it("짝 경우 그림 넷(뒤-왼쪽·앞-왼쪽 짝과 꺼내기)을 보이고, 무작위 해 보기가 2×2×2·2×2×3 둘 다 있다", () => {
    const sheets = intro.steps.flatMap((s) => (s.sheet ? [s.sheet] : []));
    expect(sheets).toEqual([
      "beginner-pt-bl-pair",
      "beginner-pt-bl-out",
      "beginner-pt-fl-pair",
      "beginner-pt-fl-out",
    ]);
    const randoms = intro.steps.flatMap((s) =>
      s.kind === "try" && s.setup && "rule" in s.setup
        ? [[s.setup.rule, s.goal]]
        : [],
    );
    expect(randoms).toEqual([
      ["petrus-random", "petrus-222"],
      ["petrus-222-solved", "petrus-223"],
    ]);
  });

  it("짝 넣기 고정 상황 해 보기의 모범 답은 블록 규칙이 낸 수이고, 치면 그 목표가 된다", () => {
    // 짝 쪽(그림 가리기 petrus-222·petrus-223)만: 첫 해 보기 「세 수만 섞인 2×2×2」는 섞은 수를 되돌리는 답이다
    const pairTries = intro.steps.filter(
      (s) =>
        s.kind === "try" &&
        (s.mask === "petrus-222" || s.mask === "petrus-223"),
    );
    expect(pairTries.length).toBe(7);
    for (const s of pairTries) {
      if (!s.setup || !("alg" in s.setup)) continue;
      if (s.goal !== "petrus-222" && s.goal !== "petrus-223") continue;
      const until = s.goal === "petrus-222" ? "222" : "223";
      const rule = runPetrusBlock(at(s.setup.alg), until)
        .steps.map(stepMovesPetrusBlock)
        .join(" ");
      expect(s.alg, s.body).toBe(rule);
      expect(goalMet(3, at(`${s.setup.alg} ${s.alg}`), s.goal), s.body).toBe(
        true,
      );
    }
  });

  it("글이 말하는 수: 떼기 뒤 U'·흰색 위·위-오른쪽, 꺼내기 L U L' 뒤 U'·흰색 위·위-앞, 앞-왼쪽 꺼내기 R' 뒤 U2·①", () => {
    expect(
      steps(PT_BL_SPLIT, "BL").map((st) => [st.caseId, st.hold, st.alg]),
    ).toEqual([
      ["pair-fb-near-fb", "", "L U2 L'"],
      ["pair-up-across-fb", "U'", "L U' L' U2 L U L'"],
    ]);
    expect(
      steps(PT_BL_STUCK, "BL").map((st) => [st.caseId, st.hold, st.alg]),
    ).toEqual([
      ["out-own", "", "L U L'"],
      ["pair-up-far-fb", "U'", "U L U2 L' U L U' L'"],
    ]);
    expect(
      steps(PT_FL_LIFT, "FL").map((st) => [st.caseId, st.hold, st.alg]),
    ).toEqual([
      ["lift-r", "", "R'"],
      ["pair-fb-side-fb", "U2", "U' L' U L"],
    ]);
  });

  it("문제의 답 = 규칙이 고르는 수", () => {
    expect(nextBlockPair(at(PT_BL_MAKE), "BL")?.alg).toBe("L U' L' U2 L U L'");
    expect(nextBlockPair(at(PT_BL_STUCK), "BL")?.alg).toBe("L U L'");
    expect(nextBlockPair(at(PT_FL_FOUR), "FL")?.alg).toBe("F U F'");
    expect(nextBlockPair(at(PT_FL_LIFT), "FL")?.alg).toBe("R'");
    expect(nextBlockPair(at(PT_BL_FOUR), "BL")?.alg).toBe("B' U' B");
    expect(nextBlockPair(at(PT_BL_MAKE_RED), "BL")?.alg).toBe(
      "B' U B U2 B' U' B",
    );
  });
});
