// 「공식 하나로 맞추기」의 경우별 정해진 길(one-alg-path.ts)을 엔진으로 확인한다(docs/56).
// 1. 모든 공식이 트위스트·역트위스트와 그 거울(왼손)을 쥐는 방향만 바꿔 이은 것인지 본다.
// 2. 무작위로 섞은 큐브 50개를 단원 규칙만으로(흰 십자는 처음 맞추기 규칙) 끝까지 맞추고, 평균 수를 잰다.
// 3. 단계마다 나올 수 있는 모양을 모두 만들어, 경우마다 적어 둔 횟수로 끝나고 「다음 경우」가 적은 대로인지,
//    앞 단계에서 맞춘 것이 그대로인지 본다.
// 4. 공식이 조각을 어떻게 옮기는지(강 글이 말할 것) 엔진으로 확인한다.
import { faceColors, isSolved, solvedCube } from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";
import { describe, expect, it } from "vitest";

import { FROM_RIGHT, play, RIGHT } from "./beginner-path";
import { goalMet, stateForRule } from "./judge";
import {
  BACK_TWIST,
  bottomYellows,
  CORNER_CYCLE,
  EDGE_CYCLE,
  EDGE_FLIP,
  edgesMatched,
  edgesUp,
  LEFT_BACK_TWIST,
  LEFT_TWIST,
  nextOneAlgStep,
  ONE_ALG_FLIP_BEFORE,
  ONE_ALG_ORDER,
  ONE_ALG_STAGES,
  type OneAlgStageId,
  type OneAlgStep,
  oneAlgCase,
  oneAlgMoves,
  placedCorners,
  runOneAlgStage,
  SECOND_LEFT,
  SECOND_RIGHT,
  TWIST,
  twistChunks,
  twistFormula,
  twistKind,
} from "./one-alg-path";

const reps = (alg: string, k: number) =>
  Array.from({ length: k }, () => alg).join(" ");
const key = (s: PuzzleState) => Array.from(faceColors(3, s)).join("");
/** 노란 면 위·흰 면 아래로 쥔 맞춘 큐브 */
const yellowUp = () => play(solvedCube(3), "z2");

/** 공식이 걸음들에 몇 번 들었나 */
const count = (steps: OneAlgStep[], alg: string) =>
  steps.reduce((k, st) => k + st.alg.split(alg).length - 1, 0);

/** 면 돌리기 수(큐브 전체 돌리기 x·y·z는 세지 않는다) */
const turns = (moves: string) =>
  moves.split(/\s+/).filter((m) => m && !/^[xyz]/.test(m)).length;

/** 맞춘 큐브에서 수들을 이어 쳐 나오는 모양을 모두 모은다(같은 스티커 배치는 하나) */
function collect(
  gens: string[],
  depth: number,
  from: PuzzleState,
): PuzzleState[] {
  const out = new Map<string, PuzzleState>([[key(from), from]]);
  let layer = [...out.values()];
  for (let d = 0; d < depth; d++) {
    const next: PuzzleState[] = [];
    for (const s of layer)
      for (const g of gens) {
        const t = play(s, g);
        if (out.has(key(t))) continue;
        out.set(key(t), t);
        next.push(t);
      }
    layer = next;
  }
  return [...out.values()];
}

/** 걸음마다 적어 둔 「다음 경우」가 실제 다음 걸음(또는 끝)과 맞는지 */
function nextMatches(stage: OneAlgStageId, s0: PuzzleState) {
  let s = s0;
  for (;;) {
    const st = nextOneAlgStep(stage, s);
    if (!st) return;
    s = play(s, oneAlgMoves(st));
    // 공식 없이 쥐기만 하는 걸음(윗면을 돌려 맞추기)은 다음 경우를 정하지 않는다
    if (!oneAlgCase(stage, st.caseId).alg) continue;
    const want = oneAlgCase(stage, st.caseId).next;
    const got = nextOneAlgStep(stage, s)?.caseId ?? "done";
    // 다음 걸음이 큐브를 맞추는 것뿐(윗면 돌리기만)이면 끝으로 본다
    const ok =
      want === undefined
        ? got === "done" || got === "align"
        : want.includes(got);
    expect(
      ok,
      `${stage} ${st.caseId} → ${got}(적은 것 ${want?.join("·") ?? "끝"})`,
    ).toBe(true);
  }
}

/** 블럭 하나씩 맞추는 단계에서 맞춘 블럭 수 */
const PROGRESS: Partial<Record<OneAlgStageId, (s: PuzzleState) => number>> = {
  corners: (s) => placedWhite(s),
  second: (s) => {
    const c = faceColors(3, s);
    return [
      [23, 12],
      [21, 41],
      [50, 39],
      [48, 14],
    ].filter((p) => p.every((i) => c[i] === c[Math.floor(i / 9) * 9 + 4]))
      .length;
  },
  twist: (s) => bottomYellows(s).filter((f) => f === "D").length,
};

/**
 * 「다음 경우」가 없는 경우는 그 걸음으로 닫힌다: 블럭 하나씩 맞추는 단계는 맞춘 블럭이 늘고, 나머지 단계는 끝난다(남은
 * 것이 윗면 돌리기뿐이어도 끝)
 */
function closes(stage: OneAlgStageId, st: OneAlgStep, before: PuzzleState) {
  if (stage === "cross") return;
  const c = oneAlgCase(stage, st.caseId);
  if (c.next || !c.alg) return;
  const after = play(before, oneAlgMoves(st));
  const progress = PROGRESS[stage];
  if (progress) {
    expect(progress(after), `${stage} ${st.caseId}`).toBeGreaterThan(
      progress(before),
    );
    return;
  }
  const rest = nextOneAlgStep(stage, after);
  expect(
    rest === null || rest.caseId === "align",
    `${stage} ${st.caseId}`,
  ).toBe(true);
}

function solveByRules(start: PuzzleState) {
  let s = start;
  let moves = 0;
  const runs = {} as Record<OneAlgStageId, OneAlgStep[]>;
  for (const id of ONE_ALG_ORDER) {
    if (ONE_ALG_FLIP_BEFORE.includes(id)) s = play(s, "z2");
    const r = runOneAlgStage(id, s);
    runs[id] = r.steps;
    for (const st of r.steps) {
      moves += turns(oneAlgMoves(st));
      closes(id, st, s);
      s = play(s, oneAlgMoves(st));
    }
    expect(key(s)).toBe(key(r.state));
    const goal = ONE_ALG_STAGES.find((x) => x.id === id)?.goal;
    expect(goalMet(3, s, goal ?? "solved"), id).toBe(true);
  }
  return { end: s, runs, moves };
}

const STAGES_WITH_FORMULA = ONE_ALG_STAGES.filter((st) => !st.noFormula);

describe("공식은 트위스트 덩어리로만", () => {
  it("트위스트 넷(오른손·왼손, 바로·거꾸로)은 그대로 이름이 붙는다", () => {
    expect(twistKind(TWIST)).toBe("twist");
    expect(twistKind(BACK_TWIST)).toBe("back");
    expect(twistKind(LEFT_TWIST)).toBe("left-twist");
    expect(twistKind(LEFT_BACK_TWIST)).toBe("left-back");
    // 쥐는 방향만 바꾼 꼴
    expect(twistKind("R B R' B'")).toBe("right-turned");
    expect(twistKind("B' L' B L")).toBe("left-turned");
  });

  it("트위스트 꼴이 아닌 네 수는 덩어리가 아니다", () => {
    for (const bad of [
      "R U R U'", // 되돌리는 방향이 다름
      "R U2 R' U'", // 반 바퀴
      "R L R' L'", // 마주 보는 면
      "R U' R' U", // 오른손·왼손이 섞임
      "R U F' U'", // 되돌리는 면이 다름
      "R U R'", // 세 수
    ])
      expect(twistKind(bad), bad).toBe(null);
    expect(twistChunks("F R U R' U' F'")).toBe(null);
    expect(twistChunks("R U R' U' R")).toBe(null);
  });

  it("한 수 한 쌍으로 감싸기는 같은 면의 바로·거꾸로 한 쌍이 트위스트 덩어리를 감쌀 때만 받는다", () => {
    expect(twistFormula("F R U R' U' F'")).toEqual({
      wrap: "F",
      chunks: [TWIST],
    });
    for (const bad of [
      "F R U R' U' F", // 되돌리지 않음
      "F R U R' U' R'", // 다른 면으로 닫음
      "F2 R U R' U' F2", // 반 바퀴
      "F R U R F'", // 가운데가 덩어리가 아님
      "F F'", // 가운데가 빔
    ])
      expect(twistFormula(bad), bad).toBe(null);
  });

  it("모든 단계의 모든 경우 공식이 트위스트 덩어리로 나뉘고, 감싸기(F·F')는 노란 십자 하나뿐이다(흰 십자는 공식 없이 처음 맞추기 규칙)", () => {
    const bad: string[] = [];
    const wrapped = new Set<string>();
    for (const st of STAGES_WITH_FORMULA)
      for (const c of st.cases) {
        if (!c.alg) continue;
        const f = twistFormula(c.alg);
        if (!f) bad.push(`${st.id} ${c.id}: ${c.alg}`);
        else if (f.wrap) wrapped.add(`${st.id} ${f.wrap}`);
      }
    expect(bad).toEqual([]);
    expect([...wrapped]).toEqual(["eo F"]);
    expect(
      ONE_ALG_STAGES.filter((st) => st.noFormula).map((st) => st.id),
    ).toEqual(["cross"]);
  });

  it("무작위 섞기를 맞추는 동안 친 공식도 모두 트위스트 덩어리다(쥐기는 y·윗면·아랫면 돌리기뿐)", () => {
    for (let seed = 1; seed <= 10; seed++) {
      const { runs } = solveByRules(stateForRule("random-cross", seed));
      for (const id of ONE_ALG_ORDER) {
        if (id === "cross") continue;
        for (const st of runs[id]) {
          if (st.alg)
            expect(twistFormula(st.alg), `${id} ${st.alg}`).not.toBe(null);
          for (const m of st.hold.split(" ").filter(Boolean))
            expect(m, `${id} 쥐기 ${st.hold}`).toMatch(/^[yUD]['2]?$/);
        }
      }
    }
  });

  it("공식마다 덩어리 짜임: 엣지 위치는 [트위스트, 왼손 트위스트], 코너 위치는 [트위스트, 뒷면 위 왼손 역트위스트], 노란 십자는 트위스트를 F·F'로 감싼 꼴", () => {
    expect(twistChunks(EDGE_CYCLE)).toEqual([
      TWIST,
      LEFT_TWIST,
      BACK_TWIST,
      LEFT_BACK_TWIST,
    ]);
    expect(twistChunks(CORNER_CYCLE)).toEqual([
      TWIST,
      "B' L' B L",
      BACK_TWIST,
      "L' B' L B",
    ]);
    expect(EDGE_FLIP).toBe("F R U R' U' F'");
    expect(twistFormula(EDGE_FLIP)).toEqual({ wrap: "F", chunks: [TWIST] });
    // 둘째 층은 처음 맞추기와 같은 수: 역트위스트 + 돌려 쥔 왼손 역트위스트
    expect(SECOND_RIGHT).toBe(RIGHT);
    expect(SECOND_LEFT).toBe(FROM_RIGHT);
    expect(twistChunks(SECOND_RIGHT)).toEqual([BACK_TWIST, "U' F' U F"]);
    expect(twistChunks(SECOND_LEFT)).toEqual(["U' F' U F", BACK_TWIST]);
  });
});

describe("무작위 섞기를 규칙만으로 끝까지", () => {
  it("50개 모두 맞춰지고, 단계마다 공식 횟수가 상한 안이며, 공식이 있는 단계의 모든 경우를 만난다", () => {
    const seen = new Map<OneAlgStageId, Set<string>>();
    for (let seed = 1; seed <= 50; seed++) {
      const { end, runs } = solveByRules(stateForRule("random-cross", seed));
      expect(isSolved(3, end), `${seed}`).toBe(true);
      // 노란 십자: 점 → ㄱ자 → 한 줄 → 십자, 많아야 세 번
      expect(count(runs.eo, EDGE_FLIP), `${seed}`).toBeLessThanOrEqual(3);
      // 위 엣지·코너 위치: 하나도 안 맞으면 한 번 + 두 번, 많아야 세 번
      expect(count(runs.ep, EDGE_CYCLE), `${seed}`).toBeLessThanOrEqual(3);
      expect(count(runs.place, CORNER_CYCLE), `${seed}`).toBeLessThanOrEqual(3);
      for (const [id, steps] of Object.entries(runs)) {
        const set = seen.get(id as OneAlgStageId) ?? new Set<string>();
        for (const st of steps) set.add(st.caseId);
        seen.set(id as OneAlgStageId, set);
      }
    }
    const missing = STAGES_WITH_FORMULA.flatMap((st) =>
      st.cases
        .filter((c) => !seen.get(st.id)?.has(c.id))
        .map((c) => `${st.id} ${c.id}`),
    );
    expect(missing).toEqual([]);
  });

  it("평균 수(면 돌리기, 큐브 전체 돌리기 빼고)를 잰다: 섞기 50개 평균 195수", () => {
    let total = 0;
    for (let seed = 1; seed <= 50; seed++)
      total += solveByRules(stateForRule("random-cross", seed)).moves;
    // docs/56 7절에 적은 값(카드에는 보이지 않는다). 규칙·공식을 바꾸면 다시 재서 문서와 함께 고친다
    expect(Math.round(total / 50)).toBe(195);
  });

  it("단계마다 연습 섞기도 규칙대로 그 단계를 끝낸다", () => {
    const RULE: [OneAlgStageId, Parameters<typeof stateForRule>[0], string][] =
      [
        ["corners", "white-cross-up", "z2"],
        ["second", "first-layer-solved", ""],
        ["eo", "second-layer-solved", ""],
        ["ep", "ll-cross-solved", ""],
        ["twist", "ll-edges-solved", "z2"],
        ["place", "ll-corners-unplaced", ""],
      ];
    for (const [id, rule, flip] of RULE)
      for (let seed = 1; seed <= 10; seed++) {
        const r = runOneAlgStage(id, play(stateForRule(rule, seed), flip));
        const goal = ONE_ALG_STAGES.find((x) => x.id === id)?.goal;
        expect(goalMet(3, r.state, goal ?? "solved"), `${id} ${seed}`).toBe(
          true,
        );
      }
  });
});

describe("단계마다 나올 수 있는 모양 모두", () => {
  it("첫 층 코너: 흰 코너 블럭 하나만 남았을 때 어디에 어떻게 있든(위 층 12가지 · 제자리에서 돌아감 2가지) 공식 한 번 걸음으로 넣고, 흰 십자와 다른 코너는 그대로다", () => {
    // 흰 면 아래. 트위스트·윗면 돌리기·돌려 쥐기로 흰 코너 블럭 하나만 흩는다
    const down = play(solvedCube(3), "z2");
    const shapes = collect([TWIST, "U", "y"], 6, down).filter(
      (s) => goalMet(3, s, "white-cross") && placedWhite(s) === 3,
    );
    expect(new Set(shapes.map(strayCorner)).size).toBe(14);
    const seen = new Set<string>();
    for (const s of shapes) {
      const r = runOneAlgStage("corners", s);
      expect(goalMet(3, r.state, "first-layer")).toBe(true);
      expect(r.steps).toHaveLength(1);
      for (const st of r.steps) seen.add(st.caseId);
      nextMatches("corners", s);
    }
    expect([...seen].sort()).toEqual([
      "slot-front",
      "slot-right",
      "up-front",
      "up-right",
      "up-top",
    ]);
  });

  it("첫 층 코너: 남은 흰 코너 블럭이 모두 아래 층 다른 자리에 잘못 들어가 있으면 하나를 트위스트 한 번으로 꺼낸 뒤 위 층 경우로 넣는다", () => {
    let stuck = 0;
    for (let seed = 1; seed <= 50; seed++) {
      const s = play(stateForRule("white-cross-up", seed), "z2");
      let t = s;
      const steps = runOneAlgStage("corners", s).steps;
      steps.forEach((st, k) => {
        if (st.caseId === "stuck") {
          // 꺼낼 때는 위 층에 흰 코너 블럭이 없고, 아래 층 블럭은 모두 제자리가 아니다(돌아가기만 한 것도 아니다)
          expect(strayBottomBoth(t)).toBe(true);
          // 꺼낸 블럭은 위 층 경우 하나로 넣는다
          expect(oneAlgCase("corners", "stuck").next).toContain(
            steps[k + 1]?.caseId,
          );
          stuck++;
        }
        t = play(t, oneAlgMoves(st));
      });
    }
    expect(stuck).toBeGreaterThan(0);
  });

  it("둘째 층: 엣지가 어디에 어떻게 있든 규칙대로 넣는다", () => {
    const shapes = collect(
      [SECOND_RIGHT, SECOND_LEFT, "U", "y"],
      4,
      yellowUp(),
    );
    let n = 0;
    for (const s of shapes) {
      if (!goalMet(3, s, "first-layer")) continue;
      const r = runOneAlgStage("second", s);
      expect(goalMet(3, r.state, "second-layer")).toBe(true);
      n++;
    }
    expect(n).toBeGreaterThan(100);
  });

  it("노란 십자: 모양 여덟, 공식은 많아야 세 번, 다음 경우가 적은 대로이고 아래 두 층은 그대로다", () => {
    const shapes = collect([EDGE_FLIP, "U"], 8, yellowUp());
    const kinds = new Set(shapes.map((s) => edgesUp(s).sort().join("")));
    expect(kinds.size).toBe(8);
    for (const s of shapes) {
      const r = runOneAlgStage("eo", s);
      expect(goalMet(3, r.state, "yellow-cross")).toBe(true);
      expect(count(r.steps, EDGE_FLIP)).toBeLessThanOrEqual(3);
      nextMatches("eo", s);
    }
  });

  it("위 엣지 위치: 엣지 자리 24가지(방향 맞음), 공식은 많아야 세 번이고 다음 경우가 적은 대로다", () => {
    const shapes = collect([EDGE_CYCLE, "U", "y"], 8, yellowUp());
    const places = new Set(
      shapes.map((s) => {
        const c = faceColors(3, s);
        return [19, 10, 46, 37].map((i) => c[i]).join("");
      }),
    );
    expect(places.size).toBe(24);
    for (const s of shapes) {
      const r = runOneAlgStage("ep", s);
      expect(goalMet(3, r.state, "yellow-edges")).toBe(true);
      expect(edgesMatched(r.state)).toHaveLength(4);
      expect(count(r.steps, EDGE_CYCLE)).toBeLessThanOrEqual(3);
      nextMatches("ep", s);
    }
  });

  it("위 코너 방향: 노란 면 아래로 뒤집어 방향 27가지, 트위스트 2·4번과 아랫면 돌리기만으로 맞추고 위 두 층·노란 엣지는 그대로다", () => {
    // 노란 면 아래(엔진의 맞춘 큐브 그대로). 앞-오른쪽 아래를 한 칸 돌리고 다음 코너 블럭을 거꾸로 한 칸 돌리는 수
    const pair = `${reps(TWIST, 2)} D ${reps(TWIST, 4)} D'`;
    const shapes = collect([pair, "D"], 8, solvedCube(3));
    // 아래 코너 넷의 방향 묶음은 27가지(셋째는 앞 셋으로 정해진다)
    expect(new Set(shapes.map(orientKey)).size).toBe(27);
    for (const s of shapes) {
      expect(bottomYellows(s)).toHaveLength(4);
      const r = runOneAlgStage("twist", s);
      expect(goalMet(3, r.state, "oll")).toBe(true);
      // 위 두 층과 노란 엣지는 그대로: 아랫면 돌리기 하나로 다 맞음
      expect(
        ["", "D", "D'", "D2"].some((d) => isSolved(3, play(r.state, d))),
      ).toBe(true);
      expect(count(r.steps, TWIST) % 6).toBe(0);
      for (const st of r.steps) expect(st.hold).toMatch(/^(D['2]?)?$/);
    }
  });

  it("위 코너 위치: 코너 자리 12가지(방향 맞음)와 윗면 돌림, 하나는 한 번이나 두 번, 없으면 세 번 안이고 다음 경우가 적은 대로다", () => {
    const shapes = collect(
      [CORNER_CYCLE, `y ${CORNER_CYCLE} y'`, "U"],
      6,
      yellowUp(),
    );
    const places = new Set(
      shapes.map((s) => {
        const t = alignTop(s);
        const c = faceColors(3, t);
        return [8, 9, 20, 6, 18, 38, 0, 36, 47, 2, 45, 11]
          .map((i) => c[i])
          .join("");
      }),
    );
    expect(places.size).toBe(12);
    for (const s of shapes) {
      const r = runOneAlgStage("place", s);
      expect(isSolved(3, r.state)).toBe(true);
      expect(count(r.steps, CORNER_CYCLE)).toBeLessThanOrEqual(3);
      nextMatches("place", s);
    }
  });
});

describe("공식이 조각을 옮기는 법(강 글이 말할 것)", () => {
  it("트위스트 6번이면 처음 모습, 3번이면 엣지 블럭은 그대로이고 코너 블럭만 자리를 바꾼다", () => {
    expect(isSolved(3, play(solvedCube(3), reps(TWIST, 6)))).toBe(true);
    const three = play(solvedCube(3), reps(TWIST, 3));
    const c = faceColors(3, three);
    const s = faceColors(3, solvedCube(3));
    // 엣지 블럭 스티커 자리(윗면 엣지 넷과 옆면 짝, 가운데 층, 아래 층)
    const edgeStickers = [
      1, 3, 5, 7, 10, 19, 37, 46, 12, 14, 21, 23, 39, 41, 48, 50, 28, 30, 32,
      34, 16, 25, 43, 52,
    ];
    expect(edgeStickers.filter((i) => c[i] !== s[i])).toEqual([]);
    expect(isSolved(3, three)).toBe(false);
  });

  it("첫 층 코너: 트위스트 한 번마다 앞-오른쪽 위·아래 사이를 흰색이 오른쪽 위 → 앞 아래 → 위를 봄 … 차례로 돌아, 적은 횟수가 남은 횟수다", () => {
    // 흰 면 아래 맞춘 큐브의 앞-오른쪽 아래 코너 블럭을 트위스트 k번 친 뒤의 모양 → 남은 6-k번
    const down = play(solvedCube(3), "z2");
    const want: Record<number, string> = {
      1: "up-front",
      2: "slot-front",
      3: "up-top",
      4: "slot-right",
      5: "up-right",
    };
    for (let k = 1; k <= 5; k++) {
      const s = play(down, reps(TWIST, k));
      const st = nextOneAlgStep("corners", s);
      expect(st?.caseId, `${k}`).toBe(want[k]);
      expect(st?.alg).toBe(reps(TWIST, 6 - k));
    }
  });

  it("노란 십자 공식은 위 층만 바꾸고, ㄱ자를 뒤·왼쪽에 두면 가로 한 줄, 가로 한 줄이면 십자가 된다", () => {
    const one = play(yellowUp(), EDGE_FLIP);
    expect(goalMet(3, one, "f2l")).toBe(true);
    // 거꾸로 쳐서 그 모양을 만든 뒤 공식 한 번
    const back = (alg: string) =>
      alg
        .split(" ")
        .reverse()
        .map((m) => (m.endsWith("'") ? m[0] : `${m}'`))
        .join(" ");
    const line = play(yellowUp(), back(EDGE_FLIP));
    expect(edgesUp(line).sort()).toEqual(["L", "R"]);
    const ell = play(line, back(EDGE_FLIP));
    expect(edgesUp(ell).sort()).toEqual(["B", "L"]);
  });

  it("위 엣지 위치 공식 한 번: 앞 엣지 블럭은 그대로, 오른쪽 → 뒤 → 왼쪽 → 오른쪽, 코너 블럭은 그대로", () => {
    const s = play(yellowUp(), EDGE_CYCLE);
    expect(goalMet(3, s, "f2l")).toBe(true);
    expect(edgesUp(s)).toHaveLength(4);
    // 각 자리에 온 엣지 블럭의 옆 색이 어느 면 센터 색인가 = 그 블럭이 원래 있던 면
    const c = faceColors(3, s);
    const from = (i: number) =>
      ["U", "R", "F", "D", "L", "B"][
        [4, 13, 22, 31, 40, 49].indexOf(
          [4, 13, 22, 31, 40, 49].find((k) => c[k] === c[i]) as number,
        )
      ];
    expect([19, 10, 46, 37].map(from)).toEqual(["F", "L", "R", "B"]);
    expect(placedCorners(s)).toEqual([0, 1, 2, 3]);
    expect([8, 6, 0, 2].every((i) => c[i] === c[4])).toBe(true);
  });

  it("위 코너 위치 공식 한 번: 앞-오른쪽 위는 그대로, 앞-왼쪽 위 → 뒤-오른쪽 위 → 뒤-왼쪽 위 → 앞-왼쪽 위, 방향·엣지는 그대로", () => {
    const s = play(yellowUp(), CORNER_CYCLE);
    expect(goalMet(3, s, "oll")).toBe(true);
    expect(edgesMatched(s)).toHaveLength(4);
    expect(placedCorners(s)).toEqual([0]);
    // 앞-왼쪽 위 블럭이 뒤-오른쪽 위로: 맞춘 큐브 기준으로 뒤-오른쪽 위에 앞-왼쪽 위 블럭의 색
    const solved = faceColors(3, yellowUp());
    const c = faceColors(3, s);
    const colorsAt = (cols: Uint8Array, slot: number[]) =>
      slot
        .map((i) => cols[i])
        .sort()
        .join();
    const UFL = [6, 18, 38];
    const UBR = [2, 45, 11];
    const UBL = [0, 36, 47];
    expect(colorsAt(c, UBR)).toBe(colorsAt(solved, UFL));
    expect(colorsAt(c, UBL)).toBe(colorsAt(solved, UBR));
    expect(colorsAt(c, UFL)).toBe(colorsAt(solved, UBL));
  });
});

// ── 도우미 ─────────────────────────────────────────────

/** 흰 면 아래 큐브에서 제자리·바른 방향인 흰 코너 블럭 수 */
function placedWhite(s: PuzzleState): number {
  const c = faceColors(3, s);
  const BOTTOM = [
    [29, 26, 15],
    [27, 44, 24],
    [33, 53, 42],
    [35, 17, 51],
  ];
  return BOTTOM.filter((slot) =>
    slot.every((i) => c[i] === c[Math.floor(i / 9) * 9 + 4]),
  ).length;
}

const CORNER_SLOTS = [
  [8, 9, 20],
  [6, 18, 38],
  [0, 36, 47],
  [2, 45, 11],
  [29, 26, 15],
  [27, 44, 24],
  [33, 53, 42],
  [35, 17, 51],
];

/**
 * 제자리가 아닌 흰 코너 블럭이 어디에 어떻게 있나: 빈 아래 자리를 앞-오른쪽 아래로 돌려 쥔 모습에서 그 블럭이 든 자리 번호와
 * 흰 스티커가 그 자리의 몇째 스티커인지(돌려 쥐기로 같은 경우는 하나)
 */
function strayCorner(s: PuzzleState): string {
  for (const y of ["", "y", "y'", "y2"]) {
    const t = play(s, y);
    const c = faceColors(3, t);
    const DFR = CORNER_SLOTS[4] as number[];
    if (DFR.every((i) => c[i] === c[Math.floor(i / 9) * 9 + 4])) continue;
    const want = DFR.map((i) => c[Math.floor(i / 9) * 9 + 4])
      .sort()
      .join();
    const at = CORNER_SLOTS.findIndex(
      (slot) =>
        slot
          .map((i) => c[i])
          .sort()
          .join() === want,
    );
    const w = (CORNER_SLOTS[at] as number[]).findIndex((i) => c[i] === c[31]);
    return `${at}/${w}`;
  }
  return "home";
}

/** 흰 코너 블럭이 모두 아래 층에 있나(제자리가 아닌 둘이 서로 자리를 바꿔 아래 층에 든 모양) */
function strayBottomBoth(s: PuzzleState): boolean {
  const c = faceColors(3, s);
  const white = c[31];
  const colorsOf = (slot: number[]) =>
    slot
      .map((i) => c[i])
      .sort()
      .join();
  const homeColors = (slot: number[]) =>
    slot
      .map((i) => c[Math.floor(i / 9) * 9 + 4])
      .sort()
      .join();
  const allBottom = CORNER_SLOTS.slice(0, 4).every((slot) =>
    slot.every((i) => c[i] !== white),
  );
  // 제자리가 아닌 아래 자리에는 다른 자리의 블럭이 들어 있다(제자리에서 돌아가기만 한 것이 아니다)
  const swapped = CORNER_SLOTS.slice(4)
    .filter((slot) => slot.some((i) => c[i] !== c[Math.floor(i / 9) * 9 + 4]))
    .every((slot) => colorsOf(slot) !== homeColors(slot));
  return allBottom && swapped;
}

/** 아래 코너 넷의 노란색 방향(0 아래, 1·2 옆) */
function orientKey(s: PuzzleState): string {
  const c = faceColors(3, s);
  return CORNER_SLOTS.slice(4)
    .map((slot) => slot.findIndex((i) => c[i] === c[31]))
    .join("");
}

/** 윗면을 돌려 위 엣지 넷을 제자리로 */
function alignTop(s: PuzzleState): PuzzleState {
  for (const u of ["", "U", "U'", "U2"]) {
    const t = play(s, u);
    if (edgesMatched(t).length === 4) return t;
  }
  return s;
}
