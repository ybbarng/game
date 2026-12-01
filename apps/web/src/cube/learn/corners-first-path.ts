// 3×3 「코너 먼저」 해법의 경우별 정해진 길(docs/47 16-50). 해법 지도의 두 걸음 「코너 여덟」 → 「엣지 열둘」 그대로다.
//
// 코너 여덟: 고전 코너 먼저 차례(첫 층 코너 → 위 코너 자리 → 위 코너 방향. 루빅·민 타이·싱마스터, cubinghistory.com
// 「Corners First」)를 3×3 처음 맞추기 강의 공식 그대로(코너 돌리기 R' D' R D, 코너 자리 U R U' L' U R' U' L) 친다.
// 엣지 블럭은 보지 않으니 흰 십자 없이 코너 블럭만 넣는다. 엣지가 흩어져 있어 위 코너 자리는 윗면을 돌려 가며 센다.
//
// 엣지 열둘: 오르테가(바라사노) 코너 먼저 해설(ekrohn.com 「Ortega's Corners first method」 4~7단계)의 공식이다.
// - 흰 엣지 넷: 키홀(빈자리)을 위-왼쪽에 두고 L E' L'(넣을 엣지 블럭이 앞-오른쪽) · L' E L(뒤-오른쪽). 원문 4단계
//   「L H L'」·「L' H' L」의 H를 E'로 읽었다(엔진으로 원문 설명과 맞는 쪽을 확인).
// - 노란 엣지 넷: 원문 5단계 마지막 키홀 공식 R' E' R2 E' R'(넣을 자리 위-오른쪽, 엣지 블럭 앞-왼쪽). 위·아래 층의
//   다른 조각을 건드리지 않아 원문은 마지막 하나에만 썼지만, 여기서는 노란 엣지 넷 모두에 쓴다(흰 층을 지키려고).
// - 가운데 층 엣지 넷: 큐브를 z로 돌려 쥐어 가운데 층을 세로(M)로 두고, 원문 6단계(M' U2 M U2 · M2 U2 M2 U2 ·
//   E2 M' E2 M')와 7단계(M' U M' U M' U2 M U M U M U2, 대각선은 F2로 감싼다).
//
// 가운데 층(E·M)을 돌리면 옆 센터가 따라 움직인다. 그래서 엣지 열둘에서는 자리를 센터가 아니라 그 자리 양쪽 코너 블럭
// 색으로 찾고, 센터는 마지막 가운데 층에서 맞춘다. 단원 글·경우 그림·시험(corners-first-path.test.ts)이 이 자료를 함께 읽는다.
import { faceColors, isSolved } from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";

import {
  nextStep as beginnerNext,
  CORNER_CYCLE,
  CORNER_CYCLE_BACK,
  type PathStep,
  play,
  reps,
  TWIST,
  TWIST_BACK,
} from "./beginner-path";
import type { GoalName } from "./types";

// ── 공식 ──────────────────────────────────────────────

export { CORNER_CYCLE, CORNER_CYCLE_BACK, reps, TWIST, TWIST_BACK };
/** 흰 엣지 넣기(키홀 위-왼쪽): 앞-오른쪽 엣지 블럭을 위-왼쪽으로. 왼쪽 층을 내리고, 가운데 층을 돌리고, 왼쪽 층을 올린다 */
export const KEYHOLE_FRONT = "L E' L'";
/** 흰 엣지 넣기(키홀 위-왼쪽): 뒤-오른쪽 엣지 블럭을 위-왼쪽으로 */
export const KEYHOLE_BACK = "L' E L";
/**
 * 노란 엣지 넣기: 앞-왼쪽 엣지 블럭을 위-오른쪽으로. 위-오른쪽 → 뒤-왼쪽 → 앞-왼쪽 → 위-오른쪽으로 셋만 돈다
 * (위·아래 층의 다른 조각은 그대로, 오르테가 해설의 마지막 키홀 공식)
 */
export const LAST_SLOT = "R' E' R2 E' R'";
/** 가운데 층 셋 돌리기: 위-뒤 → 위-앞 → 아래-앞 → 위-뒤(아래-뒤는 그대로) */
export const MID_CYCLE = "M' U2 M U2";
/** 가운데 층 셋 돌리기를 거꾸로 친 것 */
export const MID_CYCLE_BACK = "U2 M' U2 M";
/** 가운데 층 둘씩 바꾸기: 위-앞 ↔ 위-뒤, 아래-앞 ↔ 아래-뒤 */
export const MID_SWAP = "M2 U2 M2 U2";
/** 가운데 층 대각선 바꾸기: 위-앞 ↔ 아래-뒤, 위-뒤 ↔ 아래-앞 */
export const MID_CROSS = "E2 M' E2 M'";
/** 가운데 층 뒤집기: 위-앞과 위-뒤 엣지 블럭을 제자리에서 뒤집는다 */
export const MID_FLIP = "M' U M' U M' U2 M U M U M U2";

// ── 단계와 경우 ───────────────────────────────────────

export type CornersFirstStageId =
  | "corners"
  | "place"
  | "twist"
  | "white"
  | "yellow"
  | "middle"
  | "flip";

export interface CornersFirstCase {
  id: string;
  /** 모양(눈으로 보는 것) */
  shape: string;
  /** 쥐는 법(공식 앞에 할 일) */
  hold: string;
  /** 칠 공식(없으면 쥐기·돌리기만) */
  alg: string;
  times: number;
  /** 이 공식 뒤 넘어가는 경우(여럿이면 그 가운데 하나, 없으면 그 조각·단계가 끝남) */
  next?: readonly string[];
}

export interface CornersFirstStage {
  id: CornersFirstStageId;
  title: string;
  /** 이 단계 앞에서 큐브를 돌려 쥐는 수(앞 단계 끝 쥔 모습에서) */
  grip: string;
  /** 이 단계를 칠 때 위를 보는 면 색 */
  up: string;
  /** 이 단계가 끝난 모양(없으면 판정 묶음이 없는 중간 모양) */
  goal?: GoalName;
  cases: CornersFirstCase[];
}

const KEYHOLE_HOLD =
  "채울 흰 자리를 위-왼쪽으로 돌려 쥐고(y), 가운데 층을 돌려 흰 스티커가 오른쪽을 보게(E)";
const YELLOW_HOLD =
  "채울 노란 자리를 위-오른쪽으로 돌려 쥐고(y), 가운데 층을 돌려(E)";

export const CORNERS_FIRST_STAGES: CornersFirstStage[] = [
  {
    id: "corners",
    title: "첫 층 코너",
    grip: "",
    up: "흰",
    goal: "cf-white-corners",
    // 3×3 처음 맞추기 첫 층 코너 규칙(beginner-path.ts)을 그대로 쓴다. 엣지 블럭은 보지 않는다
    cases: [
      {
        id: "bottom-right",
        shape: "자리 밑, 흰색이 오른쪽",
        hold: "넣을 자리를 앞-오른쪽 위로 돌려 쥐고(y), 아랫면을 돌려 코너 블럭을 자리 밑으로",
        alg: TWIST,
        times: 1,
      },
      {
        id: "bottom-front",
        shape: "자리 밑, 흰색이 앞",
        hold: "넣을 자리를 앞-오른쪽 위로 돌려 쥐고(y), 아랫면을 돌려 코너 블럭을 자리 밑으로",
        alg: TWIST_BACK,
        times: 1,
      },
      {
        id: "bottom-down",
        shape: "자리 밑, 흰색이 아래",
        hold: "넣을 자리를 앞-오른쪽 위로 돌려 쥐고(y), 아랫면을 돌려 코너 블럭을 자리 밑으로",
        alg: TWIST,
        times: 3,
      },
      {
        id: "slot-right",
        shape: "제자리에서 흰색이 오른쪽",
        hold: "그 자리를 앞-오른쪽 위로 돌려 쥐고(y)",
        alg: TWIST,
        times: 2,
      },
      {
        id: "slot-front",
        shape: "제자리에서 흰색이 앞",
        hold: "그 자리를 앞-오른쪽 위로 돌려 쥐고(y)",
        alg: TWIST_BACK,
        times: 2,
      },
      {
        id: "stuck",
        shape: "다른 자리에 들어가 있음",
        hold: "코너 블럭이 든 자리를 앞-오른쪽 위로 돌려 쥐고(y)",
        alg: TWIST,
        times: 1,
        next: ["bottom-right"],
      },
    ],
  },
  {
    id: "place",
    title: "위 코너 자리",
    grip: "z2",
    up: "노란",
    goal: "cf-corners-placed",
    cases: [
      {
        id: "align",
        shape: "윗면을 돌리면 넷 다 제자리",
        hold: "윗면을 돌려(U) 넷 다 제자리에",
        alg: "",
        times: 0,
      },
      {
        id: "diagonal",
        shape:
          "제자리 코너 블럭 하나, 앞-왼쪽 위 코너 블럭의 제자리가 뒤-오른쪽",
        hold: "윗면을 돌려(U) 제자리가 하나만 되게, 제자리 코너 블럭을 앞-오른쪽 위로 쥐고(y)",
        alg: CORNER_CYCLE,
        times: 1,
      },
      {
        id: "behind",
        shape: "제자리 코너 블럭 하나, 앞-왼쪽 위 코너 블럭의 제자리가 뒤-왼쪽",
        hold: "윗면을 돌려(U) 제자리가 하나만 되게, 제자리 코너 블럭을 앞-오른쪽 위로 쥐고(y)",
        alg: CORNER_CYCLE_BACK,
        times: 1,
      },
      {
        id: "none",
        shape: "윗면을 어떻게 돌려도 제자리가 하나만 되지 않음",
        hold: "그대로",
        alg: CORNER_CYCLE,
        times: 1,
        next: ["align", "diagonal", "behind"],
      },
    ],
  },
  {
    id: "twist",
    title: "위 코너 방향",
    grip: "",
    up: "노란",
    goal: "cf-corners",
    cases: [
      {
        id: "right",
        shape: "노란색이 오른쪽",
        hold: "윗면을 돌려(U) 그 코너 블럭을 앞-오른쪽 위로",
        alg: TWIST,
        times: 2,
      },
      {
        id: "front",
        shape: "노란색이 앞",
        hold: "윗면을 돌려(U) 그 코너 블럭을 앞-오른쪽 위로",
        alg: TWIST_BACK,
        times: 2,
      },
      {
        id: "align",
        shape: "노란색이 모두 위",
        hold: "윗면을 돌려(U) 코너 블럭을 제자리에",
        alg: "",
        times: 0,
      },
    ],
  },
  {
    id: "white",
    title: "흰 엣지 넷",
    grip: "z2",
    up: "흰",
    goal: "cf-white-edges",
    cases: [
      {
        id: "front",
        shape:
          "넣을 엣지 블럭이 가운데 층, 흰 스티커가 오른쪽을 보면 앞-오른쪽",
        hold: KEYHOLE_HOLD,
        alg: KEYHOLE_FRONT,
        times: 1,
      },
      {
        id: "back",
        shape:
          "넣을 엣지 블럭이 가운데 층, 흰 스티커가 오른쪽을 보면 뒤-오른쪽",
        hold: KEYHOLE_HOLD,
        alg: KEYHOLE_BACK,
        times: 1,
      },
      {
        id: "down",
        shape: "넣을 엣지 블럭이 아래 층",
        hold: "채울 흰 자리를 위-왼쪽으로 돌려 쥐고(y), 아랫면을 돌려 엣지 블럭을 아래-왼쪽으로(D)",
        alg: KEYHOLE_FRONT,
        times: 1,
        next: ["front", "back"],
      },
      {
        id: "top",
        shape: "넣을 엣지 블럭이 위 층(다른 자리에 들었거나 제자리에서 뒤집힘)",
        hold: "그 엣지 블럭이 든 자리를 위-왼쪽으로 돌려 쥐고(y)",
        alg: KEYHOLE_FRONT,
        times: 1,
        next: ["down"],
      },
      {
        id: "align",
        shape: "흰 엣지 넷이 다 맞고 아래 층만 비켜 있음",
        hold: "아랫면을 돌려(D) 노란 층 코너 블럭을 흰 층 코너 블럭과 나란히",
        alg: "",
        times: 0,
      },
    ],
  },
  {
    id: "yellow",
    title: "노란 엣지 넷",
    grip: "z2",
    up: "노란",
    goal: "cf-yellow-edges",
    cases: [
      {
        id: "front-left",
        shape: "가운데 층을 돌려 노란 스티커가 앞을 보는 앞-왼쪽에 둘 수 있음",
        hold: YELLOW_HOLD,
        alg: LAST_SLOT,
        times: 1,
      },
      {
        id: "back-left",
        shape:
          "가운데 층을 돌려도 노란 스티커가 앞을 보는 앞-왼쪽에 둘 수 없음(뒤를 보는 뒤-왼쪽에 둔다)",
        hold: YELLOW_HOLD,
        alg: LAST_SLOT,
        times: 2,
      },
      {
        id: "top",
        shape: "넣을 엣지 블럭이 위 층(다른 자리에 들었거나 제자리에서 뒤집힘)",
        hold: "그 엣지 블럭이 든 자리를 위-오른쪽으로 돌려 쥐고(y)",
        alg: LAST_SLOT,
        times: 1,
        next: ["front-left", "back-left"],
      },
    ],
  },
  {
    id: "middle",
    title: "가운데 층 자리",
    grip: "z",
    up: "옆",
    cases: [
      {
        id: "centers",
        shape: "가운데 층 센터 블럭이 제자리가 아님",
        hold: "가운데 층을 돌려(M) 앞면 코너 블럭의 앞 스티커 색 센터 블럭을 앞으로",
        alg: "",
        times: 0,
      },
      {
        id: "cycle",
        shape:
          "제자리 엣지 블럭 하나, 아래-뒤에 두면 위-뒤 → 위-앞 → 아래-앞으로 돌면 맞음",
        hold: "흰 면·노란 면을 옆에 둔 채 앞뒤로 돌려 쥐어(x) 제자리 엣지 블럭을 아래-뒤로",
        alg: MID_CYCLE,
        times: 1,
      },
      {
        id: "cycle-back",
        shape:
          "제자리 엣지 블럭 하나, 아래-뒤에 두면 반대로(위-앞 → 위-뒤) 돌면 맞음",
        hold: "흰 면·노란 면을 옆에 둔 채 앞뒤로 돌려 쥐어(x) 제자리 엣지 블럭을 아래-뒤로",
        alg: MID_CYCLE_BACK,
        times: 1,
      },
      {
        id: "swap",
        shape: "제자리 없음, 위·아래 둘씩 앞뒤로 바뀜",
        hold: "앞뒤로 돌려 쥐어(x) 바뀐 둘씩이 위 둘·아래 둘이 되게",
        alg: MID_SWAP,
        times: 1,
      },
      {
        id: "cross",
        shape: "제자리 없음, 대각선끼리 바뀜",
        hold: "그대로",
        alg: MID_CROSS,
        times: 1,
      },
    ],
  },
  {
    id: "flip",
    title: "가운데 층 뒤집기",
    grip: "",
    up: "옆",
    goal: "solved",
    cases: [
      {
        id: "pair",
        shape: "이웃한 둘이 뒤집힘",
        hold: "앞뒤로 돌려 쥐어(x) 뒤집힌 둘을 위-앞·위-뒤로",
        alg: MID_FLIP,
        times: 1,
      },
      {
        id: "diagonal",
        shape: "대각선 둘이 뒤집힘",
        hold: "앞뒤로 돌려 쥐어(x) 뒤집힌 둘을 위-뒤·아래-앞으로",
        alg: `F2 ${MID_FLIP} F2`,
        times: 1,
      },
    ],
  },
];

export function cornersFirstStage(id: CornersFirstStageId): CornersFirstStage {
  return CORNERS_FIRST_STAGES.find((s) => s.id === id) as CornersFirstStage;
}

export function cornersFirstCase(
  stage: CornersFirstStageId,
  id: string,
): CornersFirstCase {
  const c = cornersFirstStage(stage).cases.find((x) => x.id === id);
  if (!c) throw new Error(`경우 없음: ${stage} ${id}`);
  return c;
}

/** 단계 차례. 앞 셋이 걸음 「코너 여덟」, 뒤 넷이 「엣지 열둘」 */
export const CORNERS_FIRST_ORDER: CornersFirstStageId[] = [
  "corners",
  "place",
  "twist",
  "white",
  "yellow",
  "middle",
  "flip",
];

// ── 모양 읽기 ─────────────────────────────────────────

type Face = "U" | "R" | "F" | "D" | "L" | "B";
const FACES: readonly Face[] = ["U", "R", "F", "D", "L", "B"];
const faceOf = (i: number) => FACES[Math.floor(i / 9)] as Face;
const YELLOW = 3;

/** 엣지 자리: 이름의 면 글자 차례대로 스티커 번호 */
export const EDGE_AT: Readonly<Record<string, readonly number[]>> = {
  UF: [7, 19],
  UR: [5, 10],
  UB: [1, 46],
  UL: [3, 37],
  DF: [28, 25],
  DR: [32, 16],
  DB: [34, 52],
  DL: [30, 43],
  FR: [23, 12],
  FL: [21, 41],
  BR: [48, 14],
  BL: [50, 39],
};
/** 코너 자리: 이름의 면 글자 차례대로 스티커 번호 */
const CORNER_AT: Readonly<Record<string, readonly number[]>> = {
  UFR: [8, 20, 9],
  UFL: [6, 18, 38],
  UBL: [0, 47, 36],
  UBR: [2, 45, 11],
  DFR: [29, 26, 15],
  DFL: [27, 24, 44],
  DBL: [33, 53, 42],
  DBR: [35, 51, 17],
};

/** 그 엣지 자리 양쪽 코너 블럭이 그 자리의 두 면에 둔 색(= 그 자리에 들어갈 엣지 블럭의 색, 면 차례대로) */
export function edgeWanted(s: PuzzleState, slot: string): number[] {
  const col = faceColors(3, s);
  const corner = Object.keys(CORNER_AT).find((c) =>
    [...slot].every((f) => c.includes(f)),
  ) as string;
  const ix = CORNER_AT[corner] as readonly number[];
  return [...slot].map((f) => col[ix[corner.indexOf(f)] as number] as number);
}

const edgeColors = (s: PuzzleState, slot: string) => {
  const col = faceColors(3, s);
  return (EDGE_AT[slot] as readonly number[]).map((i) => col[i] as number);
};

/** 그 엣지 자리에 들어갈 엣지 블럭이 바른 방향으로 들어 있다(코너 블럭 기준) */
export const edgeOk = (s: PuzzleState, slot: string) =>
  edgeColors(s, slot).join() === edgeWanted(s, slot).join();

/** 색 묶음의 엣지 블럭이 든 자리와, 첫 색 스티커가 보는 면 */
export function edgePlace(
  s: PuzzleState,
  colors: readonly number[],
): { slot: string; face: Face } {
  const col = faceColors(3, s);
  const want = [...colors].sort().join();
  for (const [slot, ix] of Object.entries(EDGE_AT)) {
    const got = ix.map((i) => col[i] as number);
    if ([...got].sort().join() !== want) continue;
    const k = got.indexOf(colors[0] as number);
    return { slot, face: faceOf(ix[k] as number) };
  }
  throw new Error(`엣지 블럭 없음: ${colors.join()}`);
}

const MIDDLE = ["FR", "FL", "BR", "BL"];
const U_SLOTS = ["UF", "UR", "UB", "UL"];
const M_SLOTS = ["UF", "UB", "DF", "DB"];

/** 위 층 코너 블럭이 제자리(세 색이 그 구석 세 센터 색과 같음, 방향은 안 봄)인 자리. 노란 면 위로 쥔 3×3 */
export function placedCorners(s: PuzzleState): string[] {
  const col = faceColors(3, s);
  const center = (f: Face) => col[FACES.indexOf(f) * 9 + 4] as number;
  return ["UFR", "UFL", "UBL", "UBR"].filter((c) => {
    const ix = CORNER_AT[c] as readonly number[];
    const got = ix.map((i) => col[i] as number).sort();
    const want = [...c].map((f) => center(f as Face)).sort();
    return got.join() === want.join();
  });
}

/** 앞-오른쪽 위 코너 블럭의 노란 스티커가 보는 면 */
function yellowAtUFR(s: PuzzleState): Face {
  const col = faceColors(3, s);
  const ix = CORNER_AT.UFR as readonly number[];
  const i = ix.find((x) => col[x] === YELLOW);
  if (i === undefined) throw new Error("앞-오른쪽 위에 노란 코너가 없다");
  return faceOf(i);
}

/** 코너 여덟이 센터 기준 제자리·바른 방향 */
export function cornersSolved(s: PuzzleState): boolean {
  const col = faceColors(3, s);
  const center = (f: Face) => col[FACES.indexOf(f) * 9 + 4] as number;
  return Object.entries(CORNER_AT).every(([c, ix]) =>
    ix.every((i, k) => col[i] === center(c[k] as Face)),
  );
}

/** 아래 층 코너 블럭이 위 층 코너 블럭과 나란하다(옆면마다 위·아래 코너 블럭의 그 면 스티커 색이 같음) */
function layersAligned(s: PuzzleState): boolean {
  const col = faceColors(3, s);
  const sideColor = (corner: string, f: Face) =>
    col[
      (CORNER_AT[corner] as readonly number[])[corner.indexOf(f)] as number
    ] as number;
  return (
    sideColor("UFR", "F") === sideColor("DFR", "F") &&
    sideColor("UFR", "R") === sideColor("DFR", "R")
  );
}

/** 가운데 층(M) 센터 블럭 넷이 코너 블럭과 같은 색(z로 쥔 모습) */
function middleCentersOk(s: PuzzleState): boolean {
  const col = faceColors(3, s);
  const of = (corner: string, f: Face) =>
    col[
      (CORNER_AT[corner] as readonly number[])[corner.indexOf(f)] as number
    ] as number;
  const center = (f: Face) => col[FACES.indexOf(f) * 9 + 4] as number;
  return center("F") === of("UFR", "F") && center("U") === of("UFR", "U");
}

// ── 단계마다 다음 한 걸음 ─────────────────────────────

export interface CornersFirstStep {
  stage: CornersFirstStageId;
  caseId: string;
  /** 쥐는 수(y·x·U·D·E·M, 없으면 "") */
  hold: string;
  /** 칠 수(공식 × 횟수, 없으면 "") */
  alg: string;
}

const Y4 = ["", "y", "y'", "y2"];
const U4 = ["", "U", "U'", "U2"];
const U_AROUND = ["", "U", "U2", "U'"];
const D4 = ["", "D", "D'", "D2"];
const E4 = ["", "E", "E'", "E2"];
const M4 = ["", "M", "M'", "M2"];
const X4 = ["", "x", "x'", "x2"];
const join = (...xs: string[]) => xs.filter(Boolean).join(" ");

function firstTurn(
  s: PuzzleState,
  turns: readonly string[],
  ok: (t: PuzzleState) => boolean,
): string {
  const t = turns.find((x) => ok(play(s, x)));
  if (t === undefined) throw new Error("쥘 방향을 찾지 못했다");
  return t;
}

function step(
  stage: CornersFirstStageId,
  caseId: string,
  hold: string,
): CornersFirstStep {
  const c = cornersFirstCase(stage, caseId);
  return { stage, caseId, hold, alg: reps(c.alg, c.times) };
}

function cornersNext(s: PuzzleState): CornersFirstStep | null {
  const st: PathStep | null = beginnerNext("corners", s);
  return st
    ? { stage: "corners", caseId: st.caseId, hold: st.hold, alg: st.alg }
    : null;
}

function placeNext(s: PuzzleState): CornersFirstStep | null {
  if (placedCorners(s).length === 4) return null;
  const four = U_AROUND.find((u) => placedCorners(play(s, u)).length === 4);
  if (four !== undefined) return step("place", "align", four);
  const one = U_AROUND.find((u) => placedCorners(play(s, u)).length === 1);
  if (one === undefined) return step("place", "none", "");
  const t = play(s, one);
  const y = firstTurn(t, Y4, (x) => placedCorners(x).includes("UFR"));
  const held = play(t, y);
  // 앞-왼쪽 위 코너 블럭의 제자리가 뒤-오른쪽이면 공식 그대로, 뒤-왼쪽이면 거꾸로
  const col = faceColors(3, held);
  const center = (f: Face) => col[FACES.indexOf(f) * 9 + 4] as number;
  const colors = (CORNER_AT.UFL as readonly number[])
    .map((i) => col[i] as number)
    .sort()
    .join();
  const ubr = [..."UBR"]
    .map((f) => center(f as Face))
    .sort()
    .join();
  return step("place", colors === ubr ? "diagonal" : "behind", join(one, y));
}

function twistNext(s: PuzzleState): CornersFirstStep | null {
  const twisted = (t: PuzzleState) => yellowAtUFR(t) !== "U";
  if (!U4.some((u) => twisted(play(s, u)))) {
    if (cornersSolved(s)) return null;
    return step("twist", "align", firstTurn(s, U4, cornersSolved));
  }
  const u = firstTurn(s, U_AROUND, twisted);
  return step("twist", yellowAtUFR(play(s, u)) === "R" ? "right" : "front", u);
}

function whiteNext(s: PuzzleState): CornersFirstStep | null {
  const todo = U_SLOTS.filter((slot) => !edgeOk(s, slot));
  if (todo.length === 0) {
    if (layersAligned(s)) return null;
    return step("white", "align", firstTurn(s, D4, layersAligned));
  }
  const targets = todo.map((slot) => edgeWanted(s, slot));
  const where = (t: number[]) => edgePlace(s, t).slot;
  const inMiddle = targets.find((t) => MIDDLE.includes(where(t)));
  const inDown = targets.find((t) => where(t).startsWith("D"));
  const target = inMiddle ?? inDown ?? (targets[0] as number[]);
  const atUL = (x: PuzzleState) => edgeWanted(x, "UL").join() === target.join();
  if (inMiddle) {
    const y = firstTurn(s, Y4, atUL);
    const held = play(s, y);
    const e = firstTurn(held, E4, (x) => {
      const p = edgePlace(x, target);
      return (p.slot === "FR" || p.slot === "BR") && p.face === "R";
    });
    const front = edgePlace(play(held, e), target).slot === "FR";
    return step("white", front ? "front" : "back", join(y, e));
  }
  if (inDown) {
    const y = firstTurn(s, Y4, atUL);
    const d = firstTurn(
      play(s, y),
      D4,
      (x) => edgePlace(x, target).slot === "DL",
    );
    return step("white", "down", join(y, d));
  }
  const y = firstTurn(s, Y4, (x) => edgePlace(x, target).slot === "UL");
  return step("white", "top", y);
}

function yellowNext(s: PuzzleState): CornersFirstStep | null {
  const todo = U_SLOTS.filter((slot) => !edgeOk(s, slot));
  if (todo.length === 0) return null;
  const targets = todo.map((slot) => edgeWanted(s, slot));
  const inMiddle = targets.find((t) => MIDDLE.includes(edgePlace(s, t).slot));
  if (inMiddle) {
    const y = firstTurn(
      s,
      Y4,
      (x) => edgeWanted(x, "UR").join() === inMiddle.join(),
    );
    const held = play(s, y);
    const at = (slot: string, face: Face) => (x: PuzzleState) => {
      const p = edgePlace(x, inMiddle);
      return p.slot === slot && p.face === face;
    };
    const good = E4.find((e) => at("FL", "F")(play(held, e)));
    if (good !== undefined) return step("yellow", "front-left", join(y, good));
    return step(
      "yellow",
      "back-left",
      join(y, firstTurn(held, E4, at("BL", "B"))),
    );
  }
  const target = targets[0] as number[];
  const y = firstTurn(s, Y4, (x) => edgePlace(x, target).slot === "UR");
  return step("yellow", "top", y);
}

/** 가운데 층(z로 쥔 모습의 M 자리 넷) 가운데 들어갈 엣지 블럭이 든 자리(방향은 안 봄) */
function middlePlaced(s: PuzzleState): string[] {
  return M_SLOTS.filter(
    (slot) =>
      [...edgeColors(s, slot)].sort().join() ===
      [...edgeWanted(s, slot)].sort().join(),
  );
}

function middleNext(s: PuzzleState): CornersFirstStep | null {
  if (!middleCentersOk(s))
    return step("middle", "centers", firstTurn(s, M4, middleCentersOk));
  const placed = middlePlaced(s);
  if (placed.length === 4) return null;
  if (placed.length === 1) {
    const x = firstTurn(s, X4, (t) => middlePlaced(t).includes("DB"));
    const held = play(s, x);
    const after = play(held, MID_CYCLE);
    return step(
      "middle",
      middlePlaced(after).length === 4 ? "cycle" : "cycle-back",
      x,
    );
  }
  if (placed.length !== 0)
    throw new Error(`가운데 층 제자리가 ${placed.length}개다`);
  if (middlePlaced(play(s, MID_CROSS)).length === 4)
    return step("middle", "cross", "");
  const x = firstTurn(
    s,
    X4,
    (t) => middlePlaced(play(t, MID_SWAP)).length === 4,
  );
  return step("middle", "swap", x);
}

/** 가운데 층 자리 가운데 엣지 블럭이 제자리에서 뒤집힌 곳 */
function middleFlipped(s: PuzzleState): string[] {
  return M_SLOTS.filter((slot) => !edgeOk(s, slot));
}

function flipNext(s: PuzzleState): CornersFirstStep | null {
  const flipped = middleFlipped(s);
  if (flipped.length === 0) return null;
  const pairAt = (t: PuzzleState) => {
    const f = middleFlipped(t);
    return f.includes("UF") && f.includes("UB");
  };
  const x = X4.find((r) => pairAt(play(s, r)));
  if (x !== undefined) return step("flip", "pair", x);
  const diag = firstTurn(s, X4, (t) => {
    const f = middleFlipped(t);
    return f.includes("UB") && f.includes("DF");
  });
  return step("flip", "diagonal", diag);
}

const NEXT: Record<
  CornersFirstStageId,
  (s: PuzzleState) => CornersFirstStep | null
> = {
  corners: cornersNext,
  place: placeNext,
  twist: twistNext,
  white: whiteNext,
  yellow: yellowNext,
  middle: middleNext,
  flip: flipNext,
};

/** 지금 모양에서 그 단계의 다음 한 걸음(끝났으면 null). 그 단계의 쥔 방향으로 쥐어져 있어야 한다 */
export function nextCornersFirstStep(
  stage: CornersFirstStageId,
  s: PuzzleState,
): CornersFirstStep | null {
  return NEXT[stage](s);
}

/** 한 걸음을 수 하나의 문자열로 */
export const stepMovesCf = (st: CornersFirstStep) => join(st.hold, st.alg);

export interface CornersFirstRun {
  state: PuzzleState;
  steps: CornersFirstStep[];
}

/** 그 단계를 규칙대로 끝까지(걸음 수 상한을 넘으면 던진다). 쥐기 수(`grip`)는 치지 않는다 */
export function runCornersFirstStage(
  stage: CornersFirstStageId,
  s: PuzzleState,
  limit = 24,
): CornersFirstRun {
  const steps: CornersFirstStep[] = [];
  let state = s;
  for (;;) {
    const st = NEXT[stage](state);
    if (!st) return { state, steps };
    steps.push(st);
    if (steps.length > limit) throw new Error(`${stage} 단계가 끝나지 않는다`);
    state = play(state, stepMovesCf(st));
  }
}

/** 흰 면 위·초록 앞으로 쥔 섞인 큐브를 처음부터 끝까지(단계마다 앞에 쥐기 수, 단계별 수) */
export function solveCornersFirst(s: PuzzleState): {
  state: PuzzleState;
  stages: { id: CornersFirstStageId; moves: string }[];
} {
  let state = s;
  const stages: { id: CornersFirstStageId; moves: string }[] = [];
  for (const id of CORNERS_FIRST_ORDER) {
    const grip = cornersFirstStage(id).grip;
    state = play(state, grip);
    const run = runCornersFirstStage(id, state);
    state = run.state;
    stages.push({ id, moves: join(grip, ...run.steps.map(stepMovesCf)) });
  }
  if (!isSolved(3, state)) throw new Error("코너 먼저 풀이가 끝나지 않았다");
  return { state, stages };
}

/** 이 걸음까지 두 지도 걸음: 코너 여덟(첫 층 코너~위 코너 방향) · 엣지 열둘(흰 엣지~가운데 층 뒤집기) */
export const CF_MAP_STEP: Record<CornersFirstStageId, "corners" | "edges"> = {
  corners: "corners",
  place: "corners",
  twist: "corners",
  white: "edges",
  yellow: "edges",
  middle: "edges",
  flip: "edges",
};

// ── 쥐는 기준 고리(docs/47 16-33 「쥐는 기준은 자리 또는 조각」) ──────────────

/**
 * 쥔 모습(그 걸음의 쥐는 수를 친 뒤)에서 기준으로 보는 자리. 「@」는 조각이 아니라 그 자리(넣을 자리)다. 코너 여덟은
 * 센터가 움직이지 않아 첫 층 코너를 넣을 자리로 본다. 엣지 열둘은 가운데 층을 돌리면 센터가 따라 움직여, 센터로 찾는
 * 자리 고리가 엉뚱한 곳으로 옮겨 간다. 그래서 넣을 엣지 블럭(조각)을 기준으로 본다
 */
const GRIP_AT: Record<string, string[]> = {
  "corners/bottom-right": ["@UFR"],
  "corners/bottom-front": ["@UFR"],
  "corners/bottom-down": ["@UFR"],
  "corners/slot-right": ["@UFR"],
  "corners/slot-front": ["@UFR"],
  "corners/stuck": ["UFR"],
  "place/diagonal": ["UFR"],
  "place/behind": ["UFR"],
  "twist/right": ["UFR"],
  "twist/front": ["UFR"],
  "white/front": ["FR"],
  "white/back": ["BR"],
  "white/down": ["DL"],
  "white/top": ["UL"],
  "yellow/front-left": ["FL"],
  "yellow/back-left": ["BL"],
  "yellow/top": ["UR"],
  "middle/cycle": ["DB"],
  "middle/cycle-back": ["DB"],
  "flip/pair": ["UF", "UB"],
  "flip/diagonal": ["UB", "DF"],
};

/** 색 묶음의 조각이 지금 든 자리 이름(면 글자) */
function placeOfColors(s: PuzzleState, colors: readonly number[]): string {
  const col = faceColors(3, s);
  const want = [...colors].sort().join();
  for (const [slot, ix] of [
    ...Object.entries(EDGE_AT),
    ...Object.entries(CORNER_AT),
  ]) {
    if (
      ix
        .map((i) => col[i] as number)
        .sort()
        .join() === want
    )
      return slot;
  }
  throw new Error(`조각 없음: ${colors.join()}`);
}

const colorsAt = (s: PuzzleState, place: string) => {
  const col = faceColors(3, s);
  const ix = EDGE_AT[place] ?? (CORNER_AT[place] as readonly number[]);
  return ix.map((i) => col[i] as number);
};

const centerColor = (s: PuzzleState, f: string) =>
  faceColors(3, s)[FACES.indexOf(f as Face) * 9 + 4] as number;

/**
 * 그 단계 다음 한 걸음의 쥐는 기준이 지금(쥐기 전) 보이는 자리 이름(`focus`). 자리가 기준이면 「@」를 붙인다.
 * 기준이 없는 걸음(윗면만 돌리기, 제자리 없음, 센터 맞추기, 대각선 바꾸기)은 빈 목록
 */
export function cfGrip(stage: CornersFirstStageId, s: PuzzleState): string[] {
  const st = NEXT[stage](s);
  if (!st) return [];
  const at = GRIP_AT[`${stage}/${st.caseId}`];
  if (!at) return [];
  const held = play(s, st.hold);
  return at.map((p) => {
    if (!p.startsWith("@")) return placeOfColors(s, colorsAt(held, p));
    // 자리: 쥔 모습에서 그 자리를 둘러싼 센터 색들이 지금(쥐기 전) 보는 면
    return `@${[...p.slice(1)]
      .map(
        (f) =>
          FACES.find((g) => centerColor(s, g) === centerColor(held, f)) as Face,
      )
      .join("")}`;
  });
}

/** 기준이 자리인 걸음(첫 층 코너)의 맞출 조각: 그 자리가 제자리인 흰 코너 블럭이 지금 든 자리. 아니면 빈 목록 */
export function cfPick(stage: CornersFirstStageId, s: PuzzleState): string[] {
  const st = NEXT[stage](s);
  if (!st) return [];
  const at = GRIP_AT[`${stage}/${st.caseId}`];
  if (!at?.[0]?.startsWith("@")) return [];
  const held = play(s, st.hold);
  return [
    placeOfColors(
      s,
      [..."UFR"].map((f) => centerColor(held, f)),
    ),
  ];
}
