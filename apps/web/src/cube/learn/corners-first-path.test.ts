// 「코너 먼저」의 경우별 정해진 길(corners-first-path.ts)을 엔진으로 확인한다(docs/47 16-59).
// 1. 공식마다 조각을 어떻게 옮기는지(강 글이 말할 것): 키홀 공식은 왼쪽 층 두 자리와 가운데 층만, 노란 엣지 공식은
//    셋만, 가운데 층 공식은 가운데 층만 바꾸고, 엣지 열둘의 공식은 모두 코너 블럭을 제자리로 되돌린다.
// 2. 무작위로 섞은 큐브를 단원 규칙만으로 처음부터 끝까지 맞추고, 단계마다 목표(판정)를 지나며 모든 경우를 만나는지.
// 3. 단계마다 나올 수 있는 모양을 모두 만들어 규칙이 적은 걸음 안에 끝나는지(흰·노란 엣지의 가운데 층 여덟 모양,
//    위 코너 자리 스물넷, 가운데 층 자리·방향).
import { faceColors, isSolved, solvedCube } from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";
import { describe, expect, it } from "vitest";

import { play } from "./beginner-path";
import {
  CORNERS_FIRST_ORDER,
  CORNERS_FIRST_STAGES,
  type CornersFirstStageId,
  cornersFirstStage,
  cornersSolved,
  EDGE_AT,
  edgeOk,
  edgePlace,
  edgeWanted,
  KEYHOLE_BACK,
  KEYHOLE_FRONT,
  LAST_SLOT,
  MID_CROSS,
  MID_CYCLE,
  MID_CYCLE_BACK,
  MID_FLIP,
  MID_SWAP,
  nextCornersFirstStep,
  runCornersFirstStage,
  solveCornersFirst,
  stepMovesCf,
} from "./corners-first-path";
import { goalMet, stateForRule } from "./judge";
import { setupFor } from "./notation";

const FACE = "URFDLB";
/** 맞춘 큐브에서 그 수를 친 뒤 자리를 바꾼 엣지 블럭: 자리 ← 지금 든 조각의 스티커 색(자리 면 차례) */
function movedEdges(alg: string): Record<string, string> {
  const s = faceColors(3, play(solvedCube(3), alg));
  const s0 = faceColors(3, solvedCube(3));
  const out: Record<string, string> = {};
  for (const [slot, ix] of Object.entries(EDGE_AT)) {
    const got = ix.map((i) => s[i] as number);
    if (got.join() !== ix.map((i) => s0[i] as number).join())
      out[slot] = got.map((c) => FACE[c]).join("");
  }
  return out;
}
const turns = (moves: string) =>
  moves.split(/\s+/).filter((m) => m && !/^[xyz]/.test(m)).length;

describe("공식이 조각을 옮기는 법", () => {
  it("엣지 열둘의 공식은 모두 코너 블럭 여덟을 제자리·바른 방향으로 되돌린다(가운데 층 센터는 움직여도)", () => {
    const corners = (s: PuzzleState) => {
      const c = faceColors(3, s);
      return [0, 2, 6, 8].flatMap((k) =>
        [0, 1, 2, 3, 4, 5].map((f) => c[f * 9 + k]),
      );
    };
    const solved = corners(solvedCube(3));
    for (const alg of [
      KEYHOLE_FRONT,
      KEYHOLE_BACK,
      LAST_SLOT,
      MID_CYCLE,
      MID_CYCLE_BACK,
      MID_SWAP,
      MID_CROSS,
      MID_FLIP,
      `F2 ${MID_FLIP} F2`,
    ])
      expect(corners(play(solvedCube(3), alg)), alg).toEqual(solved);
  });

  it("키홀 공식 L E' L'은 앞-오른쪽 엣지 블럭을 위-왼쪽에(오른쪽을 보던 스티커가 위로), 위-왼쪽에 있던 것은 아래-왼쪽으로 보낸다", () => {
    expect(movedEdges(KEYHOLE_FRONT)).toEqual({
      UL: "RF",
      DL: "LU",
      FR: "RB",
      BR: "LD",
    });
  });

  it("키홀 공식 L' E L은 뒤-오른쪽 엣지 블럭을 위-왼쪽에 올린다(오른쪽을 보던 스티커가 위로)", () => {
    expect(movedEdges(KEYHOLE_BACK)).toEqual({
      UL: "RB",
      DL: "LU",
      FR: "LD",
      BR: "RF",
    });
  });

  it("노란 엣지 공식 R' E' R2 E' R'은 앞-왼쪽 → 위-오른쪽 → 뒤-왼쪽 → 앞-왼쪽 셋만 돌린다(앞을 보던 스티커가 위로)", () => {
    expect(movedEdges(LAST_SLOT)).toEqual({
      UR: "FL",
      FL: "BL",
      BL: "UR",
    });
  });

  it("가운데 층 공식은 가운데 층(위-앞·위-뒤·아래-앞·아래-뒤)만 바꾸고 센터는 그대로 둔다", () => {
    expect(movedEdges(MID_CYCLE)).toEqual({ UF: "UB", UB: "DF", DF: "UF" });
    expect(movedEdges(MID_CYCLE_BACK)).toEqual({
      UF: "DF",
      UB: "UF",
      DF: "UB",
    });
    expect(movedEdges(MID_SWAP)).toEqual({
      UF: "UB",
      UB: "UF",
      DF: "DB",
      DB: "DF",
    });
    expect(movedEdges(MID_CROSS)).toEqual({
      UF: "DB",
      UB: "DF",
      DF: "UB",
      DB: "UF",
    });
    expect(movedEdges(MID_FLIP)).toEqual({ UF: "FU", UB: "BU" });
    for (const alg of [MID_CYCLE, MID_SWAP, MID_CROSS, MID_FLIP])
      expect(
        [4, 13, 22, 31, 40, 49]
          .map(
            (i) => FACE[faceColors(3, play(solvedCube(3), alg))[i] as number],
          )
          .join(""),
        alg,
      ).toBe(FACE);
  });
});

/** 흰 면 위로 쥔 섞인 큐브를 단계마다 쥐기 수를 치며 규칙대로 끝까지. 걸음·끝 모양을 단계마다 남긴다 */
function solveByRules(s0: PuzzleState) {
  let s = s0;
  const runs = {} as Record<
    CornersFirstStageId,
    { end: PuzzleState; cases: string[] }
  >;
  for (const id of CORNERS_FIRST_ORDER) {
    s = play(s, cornersFirstStage(id).grip);
    const run = runCornersFirstStage(id, s);
    s = run.state;
    runs[id] = { end: s, cases: run.steps.map((st) => st.caseId) };
  }
  return { end: s, runs };
}

describe("단원 규칙만으로 처음부터 끝까지", () => {
  it("무작위 섞기 200개를 모두 맞추고, 단계마다 그 단계 목표를 지나며 모든 경우를 만난다", () => {
    const met = new Set<string>();
    for (let seed = 1; seed <= 200; seed++) {
      const { end, runs } = solveByRules(stateForRule("random-cross", seed));
      expect(isSolved(3, end), `씨앗 ${seed}`).toBe(true);
      for (const st of CORNERS_FIRST_STAGES) {
        const run = runs[st.id];
        if (st.goal)
          expect(goalMet(3, run.end, st.goal), `${seed} ${st.id}`).toBe(true);
        for (const c of run.cases) met.add(`${st.id}/${c}`);
      }
    }
    const all = CORNERS_FIRST_STAGES.flatMap((st) =>
      st.cases.map((c) => `${st.id}/${c.id}`),
    );
    expect(all.filter((k) => !met.has(k))).toEqual([]);
  });

  it("코너 여덟 걸음이 끝나면 코너 블럭만 맞고(지도 「코너 여덟」), 엣지 열둘은 그 다음 걸음이다", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { runs } = solveByRules(stateForRule("random-cross", seed));
      expect(cornersSolved(runs.twist.end)).toBe(true);
      expect(goalMet(3, runs.twist.end, "cf-corners")).toBe(true);
      expect(goalMet(3, runs.twist.end, "solved")).toBe(false);
    }
  });

  it("평균 수는 백삼십 수 남짓이다(쥐기 x·y·z는 세지 않는다)", () => {
    let total = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const { stages } = solveCornersFirst(stateForRule("random-cross", seed));
      total += stages.reduce((k, st) => k + turns(st.moves), 0);
    }
    const avg = total / 40;
    expect(avg).toBeGreaterThan(110);
    expect(avg).toBeLessThan(160);
  });

  it("섞기 규칙 넷은 그 단계를 시작하는 모양이다(앞 단계 목표는 맞고 그 단계 목표는 아직)", () => {
    const cases: [string, string, string][] = [
      ["cf-white-corners-solved", "cf-white-corners", "cf-corners"],
      ["cf-corners-solved", "cf-corners", "cf-white-edges"],
      ["cf-white-edges-solved", "cf-white-edges", "cf-yellow-edges"],
      ["cf-ud-solved", "cf-yellow-edges", "solved"],
    ];
    for (const [rule, done, todo] of cases)
      for (let seed = 1; seed <= 5; seed++) {
        const s = stateForRule(rule as never, seed);
        expect(goalMet(3, s, done as never), `${rule} ${done}`).toBe(true);
        expect(goalMet(3, s, todo as never), `${rule} ${todo}`).toBe(false);
      }
  });
});

/** 흰 면 위로 쥔 코너만 맞은 큐브에서, 그 엣지 블럭(흰-주황, 위-왼쪽이 제자리)을 가운데 층 자리·방향마다 둔 모양 */
function middleSpots(): { place: string; face: string; setup: string }[] {
  // 넣기(가운데 층 돌리기 + 키홀 공식)의 거꾸로: 맞춘 큐브의 위-왼쪽 엣지 블럭을 가운데 층으로 내린다
  const out: { place: string; face: string; setup: string }[] = [];
  for (const alg of [KEYHOLE_FRONT, KEYHOLE_BACK])
    for (const e of ["", "E", "E'", "E2"]) {
      const setup = setupFor(`${e} ${alg}`);
      const p = edgePlace(play(solvedCube(3), setup), [0, 4]);
      out.push({ place: p.slot, face: p.face, setup });
    }
  return out;
}

describe("흰 엣지 넷: 가운데 층의 여덟 모양", () => {
  it("흰-주황 엣지 블럭이 가운데 층 네 자리 × 흰색 두 방향 여덟 모양을 모두 만든다", () => {
    const spots = middleSpots().map((x) => `${x.place}/${x.face}`);
    expect(new Set(spots).size).toBe(8);
  });

  it("여덟 모양 모두 가운데 층을 돌려 흰 스티커가 오른쪽을 보게 하면 앞-오른쪽이나 뒤-오른쪽이고, 그 공식 한 번이면 들어간다", () => {
    const got = middleSpots().map(({ setup }) => {
      const s = play(solvedCube(3), setup);
      const st = nextCornersFirstStep("white", s);
      const after = play(s, stepMovesCf(st as never));
      return [st?.caseId, edgeOk(after, "UL")];
    });
    expect(got.filter(([, ok]) => !ok)).toEqual([]);
    expect(got.filter(([c]) => c === "front").length).toBe(4);
    expect(got.filter(([c]) => c === "back").length).toBe(4);
  });
});

describe("노란 엣지 넷: 가운데 층의 여덟 모양", () => {
  it("가운데 층을 돌려 노란 스티커가 앞을 보는 앞-왼쪽에 둘 수 있으면 한 번, 아니면 뒤를 보는 뒤-왼쪽에 두고 두 번이면 들어간다", () => {
    // 노란 면 위로 쥔 모습(z2)에서 넣기의 거꾸로로 위-오른쪽 엣지 블럭을 가운데 층 여덟 모양으로 내린다
    const counts: Record<string, number> = {};
    for (const alg of [LAST_SLOT, `${LAST_SLOT} ${LAST_SLOT}`])
      for (const e of ["", "E", "E'", "E2"]) {
        const setup = setupFor(`${e} ${alg}`, "z2");
        const s = play(solvedCube(3), setup);
        const want = edgeWanted(s, "UR");
        const st = nextCornersFirstStep("yellow", s);
        expect(st && ["front-left", "back-left"].includes(st.caseId)).toBe(
          true,
        );
        const after = play(s, stepMovesCf(st as never));
        expect(edgeOk(after, "UR"), setup).toBe(true);
        expect(edgePlace(after, want).slot).toBe("UR");
        counts[st?.caseId as string] = (counts[st?.caseId as string] ?? 0) + 1;
      }
    expect(counts).toEqual({ "front-left": 4, "back-left": 4 });
  });
});

describe("위 코너 자리: 스물넷 모두", () => {
  it("흰 코너 넷이 맞고 위 코너 넷의 자리가 어떻게 섞였든 공식 세 번 안에 넷 다 제자리가 된다", () => {
    // 위 층 코너 자리 바꾸기(코너 자리 공식과 윗면 돌리기)로 닿는 모든 배치를 모은다
    const seen = new Map<string, PuzzleState>();
    let layer = [play(solvedCube(3), "z2")];
    const key = (s: PuzzleState) => Array.from(faceColors(3, s)).join("");
    while (layer.length) {
      const next: PuzzleState[] = [];
      for (const s of layer)
        for (const g of ["U", "U R U' L' U R' U' L", "y"]) {
          const t = play(s, g);
          if (seen.has(key(t))) continue;
          seen.set(key(t), t);
          next.push(t);
        }
      layer = next;
    }
    // 코너 자리만 보면 스물네 배치(× 큐브 전체 방향 넷)
    expect(seen.size).toBeGreaterThanOrEqual(24);
    for (const s of seen.values()) {
      const run = runCornersFirstStage("place", s);
      expect(goalMet(3, run.state, "cf-corners-placed")).toBe(true);
      expect(
        run.steps.filter((st) => st.alg).length,
        run.steps.map((st) => st.caseId).join(","),
      ).toBeLessThanOrEqual(3);
    }
  });
});

describe("가운데 층: 자리와 방향", () => {
  it("가운데 층 엣지 넷이 어떻게 놓였든(자리 열둘 × 뒤집힘) 자리 공식 한 번, 뒤집기 두 번 안에 끝난다", () => {
    // 흰 면 왼쪽(z')으로 쥔 맞춘 큐브에서 가운데 층 공식으로 닿는 모든 모양
    const seen = new Map<string, PuzzleState>();
    const key = (s: PuzzleState) => Array.from(faceColors(3, s)).join("");
    let layer = [play(solvedCube(3), "z'")];
    while (layer.length) {
      const next: PuzzleState[] = [];
      for (const s of layer)
        for (const g of [MID_CYCLE, MID_SWAP, MID_FLIP, "x", "M"]) {
          const t = play(s, g);
          if (seen.has(key(t))) continue;
          seen.set(key(t), t);
          next.push(t);
        }
      layer = next;
    }
    expect(seen.size).toBeGreaterThan(100);
    for (const s of seen.values()) {
      const mid = runCornersFirstStage("middle", s);
      expect(mid.steps.filter((st) => st.alg).length).toBeLessThanOrEqual(1);
      const flip = runCornersFirstStage("flip", mid.state);
      expect(flip.steps.length).toBeLessThanOrEqual(2);
      expect(isSolved(3, flip.state)).toBe(true);
    }
  });
});
