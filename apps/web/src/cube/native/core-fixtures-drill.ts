/**
 * Rust 코어 공통 시험 자료: 상황 반복 연습(docs/47 16-52). 사이트 `practice/drill.ts`를 돌린 결과이고, 코어
 * `drill.rs`가 같은 씨앗·같은 차례로 같은 상황·같은 모양을 내는지 `native/cube-core/tests/drill.rs`가 견준다.
 * 꼴과 다시 쓰는 법은 `core-fixtures.ts` 머리말과 같다. 화면은 이 파일을 부르지 않는다(시험 전용).
 */
import { type CubeMove, faceColors, parseMoves } from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";

import {
  DrillSession,
  joinAligned,
  pictureColors,
  pictureIsTop,
} from "../practice/drill";
import { CUBIE_STAGES } from "../practice/size-stages";
import { stageSize } from "../practice/types";
import { fixtureJson } from "./core-fixtures";

const colorsOf = (n: number, s: PuzzleState) =>
  Array.from(faceColors(n, s)).join("");

/**
 * 모든 단계·상황: 씨앗 하나로 만든 시작 모양(채우기·위치 돌리기까지). 고르기 창 「시작 위치를 무작위로」 꺼짐(기본)과
 * 켜짐 둘 다(`random`, docs/47 16-84)
 */
function starts() {
  return CUBIE_STAGES.map((stage, si) => ({
    kind: "start",
    stage: stage.id,
    cases: stage.cases.flatMap((c, ci) => {
      const seed = 1652 + si * 101 + ci * 7;
      return [false, true].map((random) => {
        const d = DrillSession.open(
          stage.id,
          c.id,
          seed,
          random,
        ) as DrillSession;
        return { id: c.id, seed, random, start: colorsOf(d.n, d.start) };
      });
    }),
  }));
}

/** 공식 고르기·통과 판정 자료는 시작 위치 무작위를 켠 것(앞 돌리기가 붙는 공식이 생긴다) */
const RANDOM = true;

/**
 * 「연습할 상황 고르기」 상황 그림(docs/47 16-61): 모든 단계의 그림 방식(윗면 평면도인가)과 상황마다 칸 색(가린 칸은 6,
 * 앱 `COLOR_MASKED`와 같은 값)
 */
function pictures() {
  return CUBIE_STAGES.map((stage) => ({
    kind: "picture",
    stage: stage.id,
    top: pictureIsTop(stage),
    cases: stage.cases.map((c) => ({
      id: c.id,
      colors: pictureColors(stage, c)
        .map((x) => x ?? 6)
        .join(""),
    })),
  }));
}

/**
 * 고른 공식의 낱말(앞 돌리기를 이음매에서 합친 것): 모든 단계·상황 × 씨앗 하나에서 공식 목록의 공식마다
 * `followTokens`(맞출 수 없으면 null)
 */
function follows() {
  return CUBIE_STAGES.map((stage, si) => ({
    kind: "follow",
    stage: stage.id,
    cases: stage.cases.map((c, ci) => {
      const seed = 1652 + si * 101 + ci * 7;
      const d = DrillSession.open(stage.id, c.id, seed, RANDOM) as DrillSession;
      return {
        id: c.id,
        seed,
        random: RANDOM,
        tokens: d
          .algs()
          .map((_, i) => (d.setFollow(i) ? d.followTokens.join(" ") : null)),
      };
    }),
  }));
}

/**
 * 통과 판정(docs/47 16-84): 모든 단계·상황 × 씨앗 하나에서 공식 목록의 공식마다 고른 낱말을 한 낱말씩 쳐서 처음 통과한
 * 낱말 차례(맞출 수 없으면 null, 끝까지 쳐도 통과하지 않으면 -1)
 */
function passes() {
  return CUBIE_STAGES.map((stage, si) => ({
    kind: "pass",
    stage: stage.id,
    cases: stage.cases.map((c, ci) => {
      const seed = 1652 + si * 101 + ci * 7;
      const open = () =>
        DrillSession.open(stage.id, c.id, seed, RANDOM) as DrillSession;
      return {
        id: c.id,
        seed,
        random: RANDOM,
        at: open()
          .algs()
          .map((_, i) => {
            const d = open();
            if (!d.setFollow(i)) return null;
            const tokens = [...d.followTokens];
            for (let k = 0; k < tokens.length; k++) {
              for (const m of parseMoves(
                d.n,
                tokens[k] as string,
              ) as CubeMove[])
                d.input(m, k);
              if (d.phase === "passed") return k;
            }
            return -1;
          }),
      };
    }),
  }));
}

/** 앞 돌리기와 공식 잇기(`joinAligned`): 합쳐지는 것·지워지는 것·안 합쳐지는 것 */
const JOIN_PAIRS: [string, string][] = [
  ["", "R U R'"],
  ["U2", "U R U' R'"],
  ["U'", "U2 R"],
  ["U", "U' R U"],
  ["y U", "U' y' R U"],
  ["y'", "y2 R"],
  ["y", "y' R"],
  ["U", "R U R'"],
  ["y", "U R"],
  ["U", "u R"],
  ["U", "U R R"],
  ["U2", "U U R"],
  ["y U2", "U2' R"],
];

type DrillOp =
  | { op: "move"; notation: string; t: number }
  | { op: "undo"; t: number }
  | { op: "next" }
  | { op: "show" }
  | { op: "follow"; index: number | null };

interface Scenario {
  stage: string;
  /** 상황 id(빈 글이면 섞어서) */
  pick: string;
  seed: number;
  /** 고르기 창 「시작 위치를 무작위로」 */
  random: boolean;
}

/** 크기·해법·가리기가 다른 단계를 고루(섞어서와 상황 하나, 시작 위치 무작위 꺼짐·켜짐 모두) */
const SCENARIOS: Scenario[] = [
  { stage: "beginner-cross", pick: "", seed: 1, random: true },
  {
    stage: "beginner-second",
    pick: "beginner-second-front",
    seed: 2,
    random: false,
  },
  { stage: "f2l", pick: "", seed: 3, random: true },
  { stage: "f2l", pick: "f2l-23", seed: 3, random: false },
  { stage: "oll", pick: "", seed: 4, random: false },
  { stage: "pll", pick: "pll-t", seed: 5, random: true },
  { stage: "beginner-edges", pick: "", seed: 5, random: false },
  { stage: "zz-pair", pick: "", seed: 6, random: true },
  { stage: "tf-twist", pick: "", seed: 7, random: false },
  { stage: "roux-lse-eo", pick: "", seed: 8, random: true },
  { stage: "pt-f2l", pick: "", seed: 9, random: false },
  { stage: "222-top-face", pick: "", seed: 10, random: true },
  { stage: "ortega-oll", pick: "", seed: 11, random: false },
  { stage: "parity-4x4", pick: "", seed: 12, random: true },
  { stage: "yau-side", pick: "", seed: 13, random: false },
];

function snapshot(d: DrillSession) {
  const p = d.followProgress();
  return {
    case: d.case.id,
    phase: d.phase,
    passes: d.passes,
    took: d.result ? [d.result.ms, d.result.moves] : null,
    follow: d.followIndex,
    tokens: d.followTokens.join(" "),
    progress: p ? [p.at, p.onTrack] : null,
    algs: d.algs().map((a) => `${a.alg}/${a.moves}`),
    state: colorsOf(d.n, d.state),
  };
}

/** 지금 모양에서 고른 공식대로 한 수씩(틀린 수 하나와 되돌리기를 끼워) 통과까지, 그 뒤 다음 상황들 */
function runScenario(sc: Scenario) {
  const d = DrillSession.open(
    sc.stage,
    sc.pick,
    sc.seed,
    sc.random,
  ) as DrillSession;
  const n = d.n;
  const ops: DrillOp[] = [];
  const out: unknown[] = [];
  let t = 1000;
  const step = (op: DrillOp, f: () => unknown) => {
    const r = f();
    ops.push(op);
    out.push({ result: r ?? null, events: d.takeEvents(), ...snapshot(d) });
  };
  const move = (notation: string) => {
    t += 137;
    const at = t;
    step({ op: "move", notation, t: at }, () => {
      for (const m of parseMoves(n, notation) as CubeMove[]) d.input(m, at);
    });
  };
  const undo = () => {
    t += 211;
    const at = t;
    step({ op: "undo", t: at }, () => {
      const m = d.undo(at);
      return m && [m.axis, m.from, m.to, m.turns];
    });
  };
  // 첫 상황을 만든 일(repaint)은 연 뒤에 버린다(코어도 같다)
  d.takeEvents();
  out.push({ result: null, events: [], ...snapshot(d) });
  // 통과 없이 한 수만 두고 다음 상황(섞어서면 앞 상황을 뺀다)
  move("R");
  step({ op: "next" }, () => d.next());
  for (let round = 0; round < 3; round++) {
    step({ op: "follow", index: 0 }, () => d.setFollow(0));
    const tokens = [...d.followTokens];
    tokens.forEach((tok, i) => {
      move(tok);
      if (i === 0) {
        // 틀린 수(첫 낱말과 다른 면) 하나 두고 되돌린다
        move(tok.startsWith("D") ? "B" : "D");
        undo();
      }
    });
    // 통과 뒤에도 돌릴 수 있고 다시 알리지 않는다
    move("R");
    undo();
    step({ op: "next" }, () => d.next());
  }
  step({ op: "show" }, () => d.showSolved());
  step({ op: "follow", index: null }, () => d.setFollow(null));
  step({ op: "next" }, () => d.next());
  // 아무 수도 두지 않고 다음 상황(섞어서는 앞 상황도 고를 수 있다)
  step({ op: "next" }, () => d.next());
  move(stageSize(d.stage) === 2 ? "R" : "F");
  step({ op: "next" }, () => d.next());
  return { kind: "session", ...sc, ops, out };
}

export function buildDrill(): string {
  return fixtureJson(
    {
      what: "상황 반복 연습(practice/drill.ts ↔ 코어 drill.rs): 단계·상황·씨앗 → 시작 모양, 상황 그림(평면도인가·칸 색), 공식마다 처음 통과한 낱말 차례, 진행기 차례(수·되돌리기·다음 상황·맞춘 모양·공식 고르기) → 상황·단계·통과·시간·수·친 수·공식 목록·모양",
    },
    [
      ...starts(),
      ...pictures(),
      ...follows(),
      ...passes(),
      {
        kind: "join",
        pairs: JOIN_PAIRS.map(([pre, alg]) => [
          pre,
          alg,
          joinAligned(pre, alg).join(" "),
        ]),
      },
      ...SCENARIOS.map(runScenario),
    ],
  );
}
