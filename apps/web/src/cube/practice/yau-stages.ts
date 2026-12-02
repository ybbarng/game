// Cubie 공식 연습의 4×4 야우 단계(docs/47 16-53). 야우 강(lessons-yau.ts)은 경우 표 대신 해 보기·물음 그림으로 경우를
// 하나씩 보이고, 경우 나눔과 정해진 길은 taught-yau.ts(learn/yau-path.ts)에 있다. 강이 보여 주는 그림마다 정해진 길의
// 첫 걸음 경우를 읽어, 흰 십자 엣지 셋·옆 센터는 경우마다 처음 나온 그림 하나를 상황으로 둔다(이름은 경우 표의 모양 글).
// 마지막 십자 엣지는 경우 표가 없어 강의 그림 모두를 상황으로 두고, 이름은 강 자료가 그 그림을 부르는 말이다(임시).
// 공식은 그 시작 모양에서 정해진 길이 내는 수 그대로다.
import { applyMoves, parseMoves, solvedCube } from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";

import {
  CROSS3_BLUE_FRONT,
  YAU_APART_DOWN,
  YAU_APART_FLIP,
  YAU_APART_FRONT_UP,
  YAU_APART_TOP,
  YAU_APART_UP,
  YAU_CROSS_CLEAR_TRY,
  YAU_CROSS_DOWN_DEMO,
  YAU_CROSS_FRONT_TRY,
  YAU_CROSS_LOW_TRY,
  YAU_CROSS_PAIR_TRY,
  YAU_CROSS_SAME_TRY,
  YAU_CROSS_UP_DEMO,
  YAU_CROSS_UP_WHITE_TRY,
  YAU_LAST_DEMO,
  YAU_LAST_FLIPPED,
  YAU_LAST_MID_STATE,
  YAU_LAST_TRY,
  YAU_SIDE_DEMO,
  YAU_SIDE_LEFT_STATE,
  YAU_SIDE_PARK_TRY,
  YAU_SIDE_R_TRY,
  YAU_SIDE_TRY,
  YAU_SIDE_TWO_TRY,
} from "../learn/lessons-yau";
import { setupFor } from "../learn/notation";
import type { GoalName } from "../learn/types";
import {
  runYauCross,
  runYauLastCross,
  runYauSideCenters,
  stepMovesYau,
  stepMovesYauCross,
  stepMovesYauLast,
  YAU_CROSS_CASES,
  YAU_SIDE_CASES,
} from "../learn/yau-path";
import type { AnyStage, DrillCase } from "./types";

const N = 4;
const HOLD = "z2";
const join = (xs: string[]) => xs.filter(Boolean).join(" ");

/** 강 그림을 만드는 수(맞춘 4×4에서, z2로 흰 면을 아래로 쥐는 것부터) → 쥐기 뒤의 상황 만들기 */
function setupOf(alg: string): string {
  const words = alg.split(/\s+/).filter(Boolean);
  if (words[0] !== HOLD)
    throw new Error(`야우 그림이 z2로 시작하지 않음: ${alg}`);
  return words.slice(1).join(" ");
}

const startOf = (setup: string): PuzzleState =>
  applyMoves(N, solvedCube(N), parseMoves(N, join([HOLD, setup])));

interface Run {
  /** 첫 걸음 경우 */
  first: string;
  /** 정해진 길 전체 */
  moves: string;
}

/** 경우마다 처음 나온 그림 하나(경우 표 차례) */
function byCase(
  stageId: string,
  pictures: readonly string[],
  run: (s: PuzzleState) => Run,
  table: readonly { id: string; shape: string }[],
): DrillCase[] {
  const found = new Map<string, DrillCase>();
  for (const alg of pictures) {
    const setup = setupOf(alg);
    const r = run(startOf(setup));
    if (!r.moves) throw new Error(`${stageId}: 이미 끝난 그림 ${alg}`);
    if (found.has(r.first)) continue;
    const c = table.find((x) => x.id === r.first);
    if (!c) throw new Error(`${stageId}: 경우 표에 없는 경우 ${r.first}`);
    found.set(r.first, {
      id: `${stageId}-${c.id}`,
      name: c.shape,
      algs: [r.moves],
      setup,
    });
  }
  return table.flatMap((c) => found.get(c.id) ?? []);
}

const crossRun = (s: PuzzleState): Run => {
  const steps = runYauCross(s).steps;
  return {
    first: steps[0]?.caseId ?? "",
    moves: join(steps.map(stepMovesYauCross)),
  };
};

const sideRun = (s: PuzzleState): Run => {
  const steps = runYauSideCenters(s).steps;
  return {
    first: steps[0]?.caseId ?? "",
    moves: join(steps.map(stepMovesYau)),
  };
};

const lastMoves = (s: PuzzleState): string =>
  join(runYauLastCross(s).steps.map(stepMovesYauLast));

/** 흰 십자 엣지 셋 그림: 흰-파랑 자리를 앞으로 쥔 바탕에서 이 풀이로 풀리는 상황 */
const fromCross3 = (solution: string) => setupFor(solution, CROSS3_BLUE_FRONT);
/** 옆 센터 그림: 흰 면 아래로 쥔 맞춘 큐브에서 이 풀이로 풀리는 상황 */
const flip = (solution: string) => setupFor(solution, HOLD);
/** 마지막 십자 엣지 그림: 흰 면 아래, 비운 자리(흰-주황)를 앞으로 쥔 맞춘 큐브에서 이 풀이로 풀리는 상황 */
const orangeFront = (solution: string) => setupFor(solution, `${HOLD} y`);

const CROSS3_CASES = byCase(
  "yau-cross3",
  [
    YAU_CROSS_FRONT_TRY,
    YAU_CROSS_CLEAR_TRY,
    YAU_CROSS_DOWN_DEMO,
    YAU_CROSS_UP_WHITE_TRY,
    YAU_CROSS_UP_DEMO,
    YAU_CROSS_SAME_TRY,
    YAU_CROSS_LOW_TRY,
    YAU_CROSS_PAIR_TRY,
  ].map(fromCross3),
  crossRun,
  YAU_CROSS_CASES,
);

const SIDE_CASES = byCase(
  "yau-side",
  [
    YAU_SIDE_DEMO,
    YAU_SIDE_TRY,
    YAU_SIDE_R_TRY,
    YAU_SIDE_PARK_TRY,
    YAU_SIDE_LEFT_STATE,
    YAU_SIDE_TWO_TRY,
  ].map(flip),
  sideRun,
  YAU_SIDE_CASES,
);

// 마지막 십자 엣지: 강 자료(lessons-yau.ts 상수 설명)가 그 그림을 부르는 말
const LAST_PICTURES: [string, string, string][] = [
  [
    "up-left",
    "위-왼쪽 엣지 자리에 붙은 흰-주황, 흰색이 왼쪽",
    orangeFront(YAU_LAST_DEMO),
  ],
  [
    "front-right-side",
    "흰-주황이 앞-오른쪽 줄에 붙어 흰색이 오른쪽",
    YAU_LAST_MID_STATE,
  ],
  [
    "front-right-front",
    "앞-오른쪽 줄의 흰-주황, 흰색이 앞",
    orangeFront(YAU_LAST_TRY),
  ],
  [
    "flipped",
    "비운 자리에 뒤집혀 든 흰-주황, 흰색이 앞",
    orangeFront(YAU_LAST_FLIPPED),
  ],
  [
    "apart-up",
    "날개 하나가 앞-오른쪽 줄 아래 자리, 다른 하나가 위-앞 엣지 자리",
    YAU_APART_UP,
  ],
  [
    "apart-down",
    "날개 하나가 비운 자리, 다른 하나가 앞-왼쪽 줄",
    YAU_APART_DOWN,
  ],
  [
    "apart-front-up",
    "날개 하나가 비운 자리, 다른 하나가 위-앞 엣지 자리",
    YAU_APART_FRONT_UP,
  ],
  ["apart-top", "날개 둘이 모두 위 층(위-앞·위-왼쪽)", YAU_APART_TOP],
  [
    "apart-flip",
    "앞-오른쪽 줄 위 자리와 앞-왼쪽 줄 아래 자리에 하나씩",
    YAU_APART_FLIP,
  ],
];

const LAST_CASES: DrillCase[] = LAST_PICTURES.map(([id, name, alg]) => {
  const setup = setupOf(alg);
  const moves = lastMoves(startOf(setup));
  if (!moves) throw new Error(`yau-last ${id}: 이미 끝난 그림`);
  return { id: `yau-last-${id}`, name, algs: [moves], setup };
});

const stage = (
  id: string,
  title: string,
  goal: GoalName,
  cases: DrillCase[],
): AnyStage => ({
  id,
  title,
  method: "yau",
  n: N,
  hold: HOLD,
  mask: "all",
  auf: false,
  goal: () => goal,
  cases,
});

/** 4×4 야우 단계(강 차례: 흰 십자 엣지 셋 → 옆 센터 → 마지막 십자 엣지) */
export const YAU_STAGES: AnyStage[] = [
  stage("yau-cross3", "흰 십자 엣지 셋", "yau-cross3", CROSS3_CASES),
  stage("yau-side", "옆 센터", "yau-centers", SIDE_CASES),
  stage("yau-last", "마지막 십자 엣지", "yau-cross", LAST_CASES),
];
