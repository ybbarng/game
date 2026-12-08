import {
  applyMoves,
  type CubeMove,
  cubeTopology,
  faceColors,
  maskAtSlots,
  parseMoves,
  type StickerMask,
  solvedCube,
} from "@game/cube-engine";
import { createRng } from "@game/mighty-engine";
import { type PuzzleState, statesEqual } from "@game/puzzle-core";
import { describe, expect, it } from "vitest";

import { caseStart as algCaseStart } from "../algs/check";
import { goalMet, maskFor } from "../learn/judge";
import {
  DrillSession,
  drillStart,
  drillStartWith,
  fillAlgs,
  freeFace,
  pictureColors,
  pictureState,
} from "./drill";
import { CUBIE_STAGES, cubieStageById } from "./size-stages";
import { type AnyStage, type DrillCase, stageSize } from "./types";

const open = (stage: string, pick: string, seed = 7) =>
  DrillSession.open(stage, pick, seed) as DrillSession;

/**
 * 고른 공식(앞 돌리기 포함)을 시각 t0부터 100ms 간격으로, 통과할 때까지 친다(PLL은 끝 윗면 돌리기 전에 통과할 수 있다).
 * 통과한 시각과 그때까지 둔 수(큐브 돌리기 빼고)
 */
function playFollow(d: DrillSession, t0: number) {
  let t = t0;
  let moves = 0;
  for (const tok of [...d.followTokens]) {
    for (const m of parseMoves(d.n, tok) as CubeMove[]) d.input(m, t);
    if (!/^[xyz]/.test(tok)) moves += 1;
    if (d.phase === "passed") return { t, moves };
    t += 100;
  }
  throw new Error("공식대로 쳐도 통과하지 않음");
}

describe("상황 반복 연습 진행기", () => {
  it("모르는 단계·상황이면 열지 않는다", () => {
    expect([
      DrillSession.open("없는-단계", "", 1),
      DrillSession.open("pll", "없는-상황", 1),
    ]).toEqual([null, null]);
  });

  it("고른 공식대로 치면 한 번 통과하고, 첫 수부터의 시간과 수를 낸다. 그 뒤 수는 다시 알리지 않는다", () => {
    const d = open("pll", "pll-t");
    d.takeEvents();
    expect(d.setFollow(0)).toBe(true);
    const done = playFollow(d, 1000);
    expect([d.phase, d.passes, d.result, d.takeEvents()]).toEqual([
      "passed",
      1,
      { ms: done.t - 1000, moves: done.moves },
      ["passed"],
    ]);
    d.input(parseMoves(3, "R")[0] as CubeMove, done.t + 100);
    expect([d.passes, d.takeEvents()]).toEqual([1, []]);
  });

  it("틀린 수도 받고 친 수 표시는 벗어남(빨강)으로, 되돌리면 다시 제 길이다", () => {
    const d = open("pll", "pll-t");
    d.setFollow(0);
    const first = d.followTokens[0] as string;
    for (const m of parseMoves(3, first)) d.input(m, 0);
    d.input(parseMoves(3, first.startsWith("D") ? "B" : "D")[0] as CubeMove, 1);
    expect(d.followProgress()).toEqual({ at: 1, onTrack: false });
    d.undo(2);
    expect(d.followProgress()).toEqual({ at: 1, onTrack: true });
  });

  it("맞추기 키는 통과 모양으로 두지만 통과로 치지 않는다", () => {
    const d = open("f2l", "");
    d.takeEvents();
    expect(d.showSolved()).toBe(true);
    expect([
      d.phase,
      d.passes,
      goalMet(d.n, d.state, d.stage.goal(d.case)),
      d.takeEvents(),
    ]).toEqual(["shown", 0, true, ["repaint"]]);
  });

  it("섞어서는 수를 둔 뒤 다음 상황이 앞 상황과 다르고, 상황 하나는 같은 상황에 고른 공식을 남긴다", () => {
    const mixed = open("oll", "", 3);
    for (let i = 0; i < 20; i++) {
      const prev = mixed.case.id;
      mixed.input(parseMoves(3, "R")[0] as CubeMove, i);
      mixed.next();
      expect(mixed.case.id).not.toBe(prev);
    }
    const one = open("pll", "pll-t", 3);
    one.setFollow(1);
    one.next();
    expect([one.case.id, one.followIndex]).toEqual(["pll-t", 1]);
  });
});

/** 큐브 전체 방향 24가지 */
const ORIENT = ["", "x", "x2", "x'", "z", "z'"].flatMap((a) =>
  ["", "y", "y2", "y'"].map((b) => `${a} ${b}`.trim()),
);
const turn = (n: number, s: PuzzleState, alg: string) =>
  alg ? applyMoves(n, s, parseMoves(n, alg)) : s;

describe("상황 시작 모양(docs/47 16-84)", () => {
  it("가운데 칸이 쥐기 방향이다: 상황 만들기 수에 큐브 돌리기(x·y·z)가 있어도 쥔 방향 그대로 놓는다. 다른 것은 가운데 줄·넓게 돌리기가 가운데 칸을 옮기는 정한 11상황뿐이다", () => {
    const bad = new Set<string>();
    let checked = 0;
    for (const stage of CUBIE_STAGES.filter((s) => stageSize(s) % 2 === 1)) {
      const n = stageSize(stage);
      const held = faceColors(n, turn(n, solvedCube(n), stage.hold));
      const centers = cubeTopology(n)
        .pieces.filter((p) => p.stickers.length === 1)
        .flatMap((p) => p.stickers);
      for (const c of stage.cases) {
        for (const [seed, random] of [
          [1, false],
          [2, true],
          [3, true],
        ] as const) {
          const s = drillStart(stage, c, createRng(seed), random);
          const have = faceColors(n, s);
          checked += 1;
          if (!centers.every((i) => have[i] === held[i]))
            bad.add(`${stage.id}/${c.id}`);
        }
      }
    }
    expect(checked).toBeGreaterThan(900);
    // 상쇄는 큐브 돌리기만 한다. 아래는 상황 만들기에 든 가운데 줄(M·E)·넓게 돌리기가 가운데 칸을 블럭·코너 블럭과
    // 따로 옮기는 상황이다. 가운데 칸에 맞춰 큐브를 돌리면 루 블록이 아래 왼쪽·오른쪽을, 코너 먼저의 맞춘 코너 블럭이
    // 제자리를 떠나므로 블럭 기준(쥔 방향)으로 둔다(docs/47 16-84)
    expect([...bad]).toEqual([
      "roux-sb/roux-sb-demo",
      "roux-sb/roux-sb-try",
      "roux-cmll/roux-cmll-demo",
      "roux-lse-eo/roux-lse-eo-demo",
      "roux-lse-ep/roux-lse-ep-try",
      "cf-edges/cf-edges-front",
      "cf-edges/cf-edges-back",
      "cf-edges/cf-edges-top",
      "cf-edges/cf-edges-front-left",
      "cf-edges/cf-edges-top-2",
      "cf-edges/cf-edges-centers",
    ]);
  });

  it("처음 맞추기 「맞은 둘이 마주 봄」: 시작 모양에서 맞은 엣지 블럭 둘이 옆 센터 블럭과 맞아 있다(공식 안 y′만큼 돌아가 있지 않다)", () => {
    const stage = cubieStageById("beginner-edges") as AnyStage;
    const c = stage.cases.find((x) => x.name.includes("마주")) as DrillCase;
    const s = pictureState(stage, c);
    const colors = faceColors(3, s);
    // 쥐기 z2: 윗면 둘레 옆면 윗줄 가운데 칸(엣지 블럭 옆 스티커)과 그 면 센터 칸
    const sides = [1, 2, 4, 5].filter(
      (f) => colors[f * 9 + 1] === colors[f * 9 + 4],
    );
    expect(sides.length).toBe(2);
  });

  it("시작 위치 무작위가 꺼져 있으면(기본) 시작 모양의 보이는 칸은 상황 그림 그대로이고, 켜면 위치만 바꾸는 층을 돌린 모양 가운데 하나다", () => {
    const bad: string[] = [];
    for (const stage of CUBIE_STAGES)
      for (const c of stage.cases)
        for (const seed of [4, 5]) {
          const pic = pictureColors(stage, c).join();
          const mask = maskFor(stageSize(stage), stage.mask);
          const shown = (s: PuzzleState) => {
            const v = mask ? maskAtSlots(s, mask) : null;
            return Array.from(faceColors(stageSize(stage), s), (x, i) =>
              v && v[i] !== "visible" ? null : x,
            ).join();
          };
          const off = drillStart(stage, c, createRng(seed));
          if (shown(off) !== pic) bad.push(`꺼짐 ${stage.id}/${c.id}/${seed}`);
          const face = freeFace(stage);
          const on = shown(drillStart(stage, c, createRng(seed), true));
          const turns = face ? ["", face, `${face}2`, `${face}'`] : [""];
          if (
            !turns.some(
              (t) =>
                shown(drillStartWith(stage, c, [], t)) === on ||
                // 채우기가 보이는 칸을 바꾸지 않으니 그림을 돌린 것과도 같다
                shown(turn(stageSize(stage), pictureState(stage, c), t)) === on,
            )
          )
            bad.push(`켜짐 ${stage.id}/${c.id}/${seed}`);
        }
    expect(bad).toEqual([]);
  });

  it("공식 모음에서 온 상황의 그림은 공식 모음 그림과 같은 모양이다(큐브 전체 방향만 다를 수 있다). 다른 것은 정한 셋뿐이다", () => {
    const differs: string[] = [];
    let checked = 0;
    for (const stage of CUBIE_STAGES)
      for (const c of stage.cases) {
        if (!c.source || c.setup) continue;
        const n = stageSize(stage);
        const site = algCaseStart(c.source);
        const pic = pictureState(stage, c);
        checked += 1;
        if (!ORIENT.some((g) => statesEqual(turn(n, site, g), pic)))
          differs.push(`${stage.id}/${c.id}`);
      }
    expect(checked).toBeGreaterThan(150);
    // PLL V: 대표 공식 안 큐브 돌리기(y)를 상쇄해 쥔 방향으로 놓았다(공식 모음 그림은 그만큼 돌아간 채다). 4×4 패리티
    // 둘: 공식 모음은 흰 면 위로, 연습은 흰 면 아래로(z2) 쥔다(전부터 그랬다, OLL 패리티는 큐브 돌리기 상쇄도 더해진다)
    expect(differs).toEqual([
      "pll/pll-v",
      "parity-4x4/parity-4x4-oll",
      "parity-4x4/parity-4x4-pll",
    ]);
  });

  it("위치만 바꾸는 층: 쥐기 z2 단계는 윗면, 흰 면 위로 쥔 십자·첫 층 코너는 아랫면, 코너 먼저 두 단계는 없다", () => {
    const face = (id: string) => freeFace(cubieStageById(id) as AnyStage);
    expect(
      [
        "f2l",
        "pll",
        "beginner-edges",
        "beginner-cross",
        "beginner-first-corners",
        "cf-corners",
        "cf-edges",
      ].map(face),
    ).toEqual(["U", "U", "U", "D", "D", "", ""]);
  });
});

describe("ZZ(COLL·EPLL) COLL 연습: 위 층 엣지 블럭 자리를 섞고 코너 블럭으로 알아본다", () => {
  const stage = cubieStageById("zzc-coll") as AnyStage;
  const mask = maskFor(3, "coll") as StickerMask;
  const shown = (s: PuzzleState) => {
    const v = maskAtSlots(s, mask);
    const c = faceColors(3, s);
    return v.map((x, i) => (x === "visible" ? c[i] : "-")).join("");
  };

  it("섞을 때마다 보이는 모습(아래 두 층·코너 블럭·엣지 블럭 노란 스티커)은 같은 윗면 돌리기의 처음 모양과 같다", () => {
    const bad: string[] = [];
    for (const c of stage.cases)
      for (let seed = 1; seed <= 6; seed++) {
        const start = drillStart(stage, c, createRng(seed));
        const canon = ["", "U", "U2", "U'"].map((t) =>
          shown(drillStartWith(stage, c, [], t)),
        );
        if (!canon.includes(shown(start))) bad.push(`${c.id} ${seed}`);
      }
    expect(bad).toEqual([]);
  });

  it("위 층 엣지 블럭 자리는 섞을 때마다 달라진다(옆 스티커는 회색이라 보이지 않는다)", () => {
    const c = stage.cases.find((x) => x.id === "coll-s1") as DrillCase;
    const rng = createRng(3);
    const sides = new Set(
      Array.from({ length: 12 }, () =>
        faceColors(3, drillStart(stage, c, rng)).join(""),
      ),
    );
    expect(sides.size).toBeGreaterThan(1);
    expect(fillAlgs(stage)).toEqual([
      "R U' R U R U R U' R' U' R2",
      "y R U' R U R U R U' R' U' R2 y'",
    ]);
  });
});
