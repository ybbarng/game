// 3×3 「공식 하나로 맞추기」의 경우별 정해진 길(docs/56). 트위스트(R U R' U')와 역트위스트(U R U' R'), 그 거울(왼손),
// 그리고 쥐는 방향만 바꾼 꼴로 모든 단계를 맞춘다. 예외는 노란 십자 하나로, 트위스트를 F·F' 한 쌍으로 감싼다. 단계 차례는 기준 영상(굿맨의 큐브 이야기 「트위스트 하나로 맞추기」)
// 차례 그대로다: 흰 십자 → 첫 층 코너 → 둘째 층 엣지 → 노란 십자 → 위 엣지 위치 → 위 코너 방향 → 위 코너 위치.
//
// 공식 출처(docs/56 7절): 영상의 설명란·타임라인(공개 글)에서 단계 차례와 이름만 확인했다. 영상 속 공식은 글로 얻지
// 못해(자막을 받을 수 없었다) 모든 공식이 「영상 확인 안 됨」이고, 엔진으로 찾은 트위스트 덩어리만으로 된 꼴이다.
//
// 흰 십자는 3×3 처음 맞추기 강을 그대로 이어 쓴다(공식 없이 눈으로, beginner-path.ts 규칙, 흰 면 위). 첫 층 코너부터
// 흰 면 아래로 쥐고, 위 코너 방향만 큐브를 뒤집어(노란 면 아래) 첫 층 코너와 같은 자리·같은 트위스트로 돌린다.
// 단원 글·시험(one-alg-path.test.ts)이 이 자료를 함께 읽는다.
import { faceColors } from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";

import {
  nextStep as beginnerNext,
  FROM_RIGHT,
  play,
  RIGHT,
  reps,
} from "./beginner-path";
import type { GoalName } from "./types";

// ── 공식 ──────────────────────────────────────────────

/** 트위스트(오른손) */
export const TWIST = "R U R' U'";
/** 역트위스트(오른손): 트위스트를 거꾸로 친 꼴 */
export const BACK_TWIST = "U R U' R'";
/** 왼손 트위스트: 트위스트를 거울에 비춘 꼴 */
export const LEFT_TWIST = "L' U' L U";
/** 왼손 역트위스트: 역트위스트를 거울에 비춘 꼴 */
export const LEFT_BACK_TWIST = "U' L' U L";

/** 둘째 층 오른쪽으로 넣기: 역트위스트 + 큐브를 오른쪽으로 돌려 쥔 왼손 역트위스트(처음 맞추기와 같은 수) */
export const SECOND_RIGHT = RIGHT;
/** 둘째 층 왼쪽으로 넣기(그 면을 오른쪽으로 쥐고): 돌려 쥔 왼손 역트위스트 + 역트위스트(처음 맞추기와 같은 수) */
export const SECOND_LEFT = FROM_RIGHT;
/**
 * 노란 십자: F로 흐트러뜨리고, 트위스트로 바꾸고, F'로 되돌린다. 아래 두 층은 그대로. 이 해법에서 트위스트 덩어리가
 * 아닌 수(F·F' 한 쌍으로 감싸기)가 드는 유일한 공식이다(2026-12-01 HQ 결정, 트위스트만으로는 20수라 docs/56 7-5)
 */
export const EDGE_FLIP = `F ${TWIST} F'`;
/**
 * 위 엣지 위치: 트위스트 · 왼손 트위스트 · 역트위스트 · 왼손 역트위스트. 앞 엣지 블럭은 그대로, 오른쪽 → 뒤 → 왼쪽
 * → 오른쪽으로 셋을 돌린다(위에서 보아 반시계). 코너 블럭과 아래 두 층은 그대로
 */
export const EDGE_CYCLE = "R U R' U' L' U' L U U R U' R' U' L' U L";
/**
 * 위 코너 위치: 트위스트 · 뒷면을 위로 쥔 왼손 역트위스트 · 역트위스트 · 둘째 덩어리 되돌림. 앞-오른쪽 위는 그대로,
 * 앞-왼쪽 위 → 뒤-오른쪽 위 → 뒤-왼쪽 위 → 앞-왼쪽 위로 셋을 돌린다(위에서 보아 반시계). 코너 방향·엣지·아래 두 층은 그대로
 */
export const CORNER_CYCLE = "R U R' U' B' L' B L U R U' R' L' B' L B";

export { reps };

// ── 트위스트 덩어리로 나누기 ─────────────────────────────

const OPPOSITE: Record<string, string> = {
  U: "D",
  D: "U",
  R: "L",
  L: "R",
  F: "B",
  B: "F",
};

export type TwistKind =
  | "twist"
  | "back"
  | "left-twist"
  | "left-back"
  /** 쥐는 방향을 바꾼 오른손 꼴(시계 방향 수 둘의 X Y X' Y') */
  | "right-turned"
  /** 쥐는 방향을 바꾼 왼손 꼴(반시계 방향 수 둘의 X' Y' X Y) */
  | "left-turned";

const BASE_KIND: Record<string, TwistKind> = {
  [TWIST]: "twist",
  [BACK_TWIST]: "back",
  [LEFT_TWIST]: "left-twist",
  [LEFT_BACK_TWIST]: "left-back",
};

/**
 * 네 수 한 덩어리가 트위스트 꼴인지. 이웃한 두 면 X·Y(같은 면도 마주 보는 면도 아님)의 X Y X' Y'(오른손 꼴) 또는
 * X' Y' X Y(왼손 꼴)이면 맞다. 오른손 꼴은 모두 트위스트를 큐브 돌려 쥐기만 바꿔 친 것이고(돌려 쥐기는 이웃한 두 면의
 * 차례 있는 짝 24가지를 모두 옮긴다), 왼손 꼴은 모두 왼손 트위스트를 돌려 쥔 것이다
 */
export function twistKind(chunk: string): TwistKind | null {
  const m = chunk.trim().split(/\s+/);
  if (m.length !== 4) return null;
  const base = BASE_KIND[m.join(" ")];
  if (base) return base;
  const face = (x: string) => x[0] as string;
  const prime = (x: string) => x.length === 2 && x[1] === "'";
  const plain = (x: string) => x.length === 1;
  const [a, b, c, d] = m as [string, string, string, string];
  const x = face(a);
  const y = face(b);
  if (x === y || OPPOSITE[x] === y) return null;
  if (face(c) !== x || face(d) !== y) return null;
  if (!m.every((t) => /^[URFDLB]'?$/.test(t))) return null;
  if (plain(a) && plain(b) && prime(c) && prime(d)) return "right-turned";
  if (prime(a) && prime(b) && plain(c) && plain(d)) return "left-turned";
  return null;
}

/** 공식을 네 수씩 트위스트 덩어리로 나눈다(트위스트 꼴로 나뉘지 않으면 null) */
export function twistChunks(alg: string): string[] | null {
  const m = alg.trim().split(/\s+/).filter(Boolean);
  if (m.length === 0 || m.length % 4 !== 0) return null;
  const out: string[] = [];
  for (let i = 0; i < m.length; i += 4) {
    const chunk = m.slice(i, i + 4).join(" ");
    if (!twistKind(chunk)) return null;
    out.push(chunk);
  }
  return out;
}

/** 공식의 짜임: 트위스트 덩어리만이거나, 한 수 X와 그 거꾸로 X'로 트위스트 덩어리를 감싼 꼴(`wrap`) */
export interface TwistFormula {
  wrap?: string;
  chunks: string[];
}

/**
 * 공식이 이 해법의 공식인지(트위스트 덩어리만, 또는 F·F' 같은 한 수 한 쌍으로 덩어리를 감싼 꼴). 아니면 null. 감싸기는
 * 노란 십자 하나만 쓴다(시험이 본다)
 */
export function twistFormula(alg: string): TwistFormula | null {
  const plain = twistChunks(alg);
  if (plain) return { chunks: plain };
  const m = alg.trim().split(/\s+/).filter(Boolean);
  const first = m[0] ?? "";
  const last = m[m.length - 1] ?? "";
  if (!/^[URFDLB]$/.test(first) || last !== `${first}'`) return null;
  const inner = twistChunks(m.slice(1, -1).join(" "));
  return inner ? { wrap: first, chunks: inner } : null;
}

// ── 단계와 경우 ───────────────────────────────────────

export type OneAlgStageId =
  | "cross"
  | "corners"
  | "second"
  | "eo"
  | "ep"
  | "twist"
  | "place";

export interface OneAlgCase {
  id: string;
  /** 모양(눈으로 보는 것) */
  shape: string;
  /** 쥐는 법(공식 앞에 할 일) */
  hold: string;
  /** 칠 공식(없으면 쥐기만) */
  alg: string;
  times: number;
  /** 이 공식 뒤 넘어가는 경우(여럿이면 그 가운데 하나, 없으면 그 블럭·단계가 끝남) */
  next?: readonly string[];
}

export interface OneAlgStage {
  id: OneAlgStageId;
  title: string;
  /** 이 단계를 칠 때 흰 면 쪽 */
  white: "up" | "down";
  /** 이 단계가 끝난 모양 */
  goal: GoalName;
  /** 공식이 없는 단계(흰 십자: 처음 맞추기 강의 눈으로 맞추기 규칙을 쓴다) */
  noFormula?: boolean;
  cases: OneAlgCase[];
}

const SLOT_HOLD =
  "넣을 자리를 앞-오른쪽 아래로 돌려 쥐고(y), 윗면을 돌려 코너 블럭을 그 위(앞-오른쪽 위)로";
const DOWN_HOLD =
  "아랫면(노란 면)을 돌려 노란색이 아래를 보지 않는 코너 블럭을 앞-오른쪽 아래로";

export const ONE_ALG_STAGES: OneAlgStage[] = [
  {
    id: "cross",
    title: "흰 십자",
    white: "up",
    goal: "white-cross",
    noFormula: true,
    // 처음 맞추기 흰 십자 규칙(beginner-path.ts)의 경우를 그대로 쓴다(강도 처음 맞추기 강으로 잇는다)
    cases: [],
  },
  {
    id: "corners",
    title: "첫 층 코너",
    white: "down",
    goal: "first-layer",
    cases: [
      {
        id: "up-right",
        shape: "위 층, 흰색이 오른쪽",
        hold: SLOT_HOLD,
        alg: TWIST,
        times: 1,
      },
      {
        id: "up-top",
        shape: "위 층, 흰색이 위",
        hold: SLOT_HOLD,
        alg: TWIST,
        times: 3,
      },
      {
        id: "up-front",
        shape: "위 층, 흰색이 앞",
        hold: SLOT_HOLD,
        alg: TWIST,
        times: 5,
      },
      {
        id: "slot-right",
        shape: "제자리에서 돌아감, 흰색이 오른쪽",
        hold: "그 자리를 앞-오른쪽 아래로 돌려 쥐고(y)",
        alg: TWIST,
        times: 2,
      },
      {
        id: "slot-front",
        shape: "제자리에서 돌아감, 흰색이 앞",
        hold: "그 자리를 앞-오른쪽 아래로 돌려 쥐고(y)",
        alg: TWIST,
        times: 4,
      },
      {
        id: "stuck",
        shape: "아래 층 다른 자리에 잘못 들어감",
        hold: "그 코너 블럭이 앞-오른쪽 아래에 오게 돌려 쥐고(y)",
        alg: TWIST,
        times: 1,
        next: ["up-right", "up-top", "up-front"],
      },
    ],
  },
  {
    id: "second",
    title: "둘째 층 엣지",
    white: "down",
    goal: "second-layer",
    // 처음 맞추기 둘째 층 규칙(beginner-path.ts)과 같은 경우·같은 수. 두 공식 모두 트위스트 덩어리 둘이다
    cases: [
      {
        id: "front",
        shape: "위 층 엣지 블럭, 위 색이 오른쪽 센터 색",
        hold: "윗면을 돌려 엣지 블럭을 옆 색과 같은 색 센터 위로, 그 면을 앞으로 쥐고(y)",
        alg: SECOND_RIGHT,
        times: 1,
      },
      {
        id: "left",
        shape: "위 층 엣지 블럭, 위 색이 왼쪽 센터 색",
        hold: "윗면을 돌려 엣지 블럭을 옆 색과 같은 색 센터 위로, 그 면을 오른쪽으로 쥐고(y)",
        alg: SECOND_LEFT,
        times: 1,
      },
      {
        id: "stuck",
        shape: "위에 넣을 엣지가 없음(가운데 층에 잘못 들어감)",
        hold: "잘못 든 자리를 앞-오른쪽으로 돌려 쥐고(y)",
        alg: SECOND_RIGHT,
        times: 1,
        next: ["front", "left"],
      },
    ],
  },
  {
    id: "eo",
    title: "노란 십자",
    white: "down",
    goal: "yellow-cross",
    cases: [
      {
        id: "line",
        shape: "위를 보는 노란 엣지 둘이 한 줄",
        hold: "윗면을 돌려 줄을 가로(왼쪽-오른쪽)로",
        alg: EDGE_FLIP,
        times: 1,
      },
      {
        id: "ell",
        shape: "위를 보는 노란 엣지 둘이 꺾여 이어짐(ㄱ자)",
        hold: "윗면을 돌려 노란 엣지 둘을 뒤와 왼쪽으로",
        alg: EDGE_FLIP,
        times: 1,
        next: ["line"],
      },
      {
        id: "dot",
        shape: "위를 보는 노란 엣지 없음",
        hold: "그대로",
        alg: EDGE_FLIP,
        times: 1,
        next: ["ell"],
      },
    ],
  },
  {
    id: "ep",
    title: "위 엣지 위치",
    white: "down",
    goal: "yellow-edges",
    cases: [
      {
        id: "align",
        shape: "윗면을 돌리면 넷 다 제자리",
        hold: "윗면을 돌려 넷을 맞춤",
        alg: "",
        times: 0,
      },
      {
        id: "one-back",
        shape:
          "윗면을 돌려 하나만 맞는 자리가 있음, 그것을 앞에 두면 오른쪽 엣지 블럭이 갈 곳이 뒤",
        hold: "윗면을 돌려 하나만 맞게 하고, 맞은 것을 앞으로 돌려 쥐고(y)",
        alg: EDGE_CYCLE,
        times: 1,
      },
      {
        id: "one-left",
        shape:
          "윗면을 돌려 하나만 맞는 자리가 있음, 그것을 앞에 두면 오른쪽 엣지 블럭이 갈 곳이 왼쪽",
        hold: "윗면을 돌려 하나만 맞게 하고, 맞은 것을 앞으로 돌려 쥐고(y)",
        alg: EDGE_CYCLE,
        times: 2,
      },
      {
        id: "pairs",
        shape:
          "윗면을 어떻게 돌려도 둘이 맞거나 하나도 안 맞음(하나만 맞는 자리가 없음)",
        hold: "윗면을 돌려 하나도 안 맞게",
        alg: EDGE_CYCLE,
        times: 1,
        next: ["one-back", "one-left"],
      },
    ],
  },
  {
    id: "twist",
    title: "위 코너 방향",
    white: "up",
    goal: "oll",
    cases: [
      {
        id: "right",
        shape: "앞-오른쪽 아래 코너 블럭의 노란색이 오른쪽",
        hold: DOWN_HOLD,
        alg: TWIST,
        times: 2,
      },
      {
        id: "front",
        shape: "앞-오른쪽 아래 코너 블럭의 노란색이 앞",
        hold: DOWN_HOLD,
        alg: TWIST,
        times: 4,
      },
    ],
  },
  {
    id: "place",
    title: "위 코너 위치",
    white: "down",
    goal: "solved",
    cases: [
      {
        id: "align",
        shape: "위 엣지가 제자리에서 돌아가 있음",
        hold: "윗면을 돌려 위 엣지 블럭 넷을 제자리로",
        alg: "",
        times: 0,
      },
      {
        id: "one-back",
        shape:
          "제자리 코너 블럭 하나, 그것을 앞-오른쪽 위에 두면 앞-왼쪽 위 블럭이 갈 곳이 뒤-오른쪽 위",
        hold: "제자리 코너 블럭이 앞-오른쪽 위에 오게 돌려 쥐고(y)",
        alg: CORNER_CYCLE,
        times: 1,
      },
      {
        id: "one-left",
        shape:
          "제자리 코너 블럭 하나, 그것을 앞-오른쪽 위에 두면 앞-왼쪽 위 블럭이 갈 곳이 뒤-왼쪽 위",
        hold: "제자리 코너 블럭이 앞-오른쪽 위에 오게 돌려 쥐고(y)",
        alg: CORNER_CYCLE,
        times: 2,
      },
      {
        id: "none",
        shape: "제자리 코너 블럭 없음",
        hold: "그대로",
        alg: CORNER_CYCLE,
        times: 1,
        next: ["one-back", "one-left"],
      },
    ],
  },
];

export function oneAlgStage(id: OneAlgStageId): OneAlgStage {
  return ONE_ALG_STAGES.find((s) => s.id === id) as OneAlgStage;
}

export function oneAlgCase(stage: OneAlgStageId, id: string): OneAlgCase {
  const c = oneAlgStage(stage).cases.find((x) => x.id === id);
  if (!c) throw new Error(`경우 없음: ${stage} ${id}`);
  return c;
}

/** 단계 차례(기준 영상 차례, docs/56 3-1) */
export const ONE_ALG_ORDER: OneAlgStageId[] = [
  "cross",
  "corners",
  "second",
  "eo",
  "ep",
  "twist",
  "place",
];

/**
 * 이 단계 앞에서 큐브를 위아래로 뒤집는다(z2). 흰 십자는 흰 면 위, 첫 층 코너 앞에서 흰 면을 아래로, 위 코너 방향 앞에서
 * 노란 면을 아래로(첫 층 코너와 같은 자리·같은 트위스트로 돌리려고), 위 코너 위치 앞에서 다시 노란 면을 위로
 */
export const ONE_ALG_FLIP_BEFORE: readonly OneAlgStageId[] = [
  "corners",
  "twist",
  "place",
];

// ── 모양 읽기 ─────────────────────────────────────────

type Face = "U" | "R" | "F" | "D" | "L" | "B";
const FACES: readonly Face[] = ["U", "R", "F", "D", "L", "B"];
const WHITE = 0;
const YELLOW = 3;
const faceOf = (i: number) => FACES[Math.floor(i / 9)] as Face;
const center = (col: Uint8Array, f: Face) =>
  col[FACES.indexOf(f) * 9 + 4] as number;
const centerOf = (col: Uint8Array, color: number) =>
  FACES.find((f) => center(col, f) === color) as Face;

// 스티커 번호(면 U R F D L B 차례, 면마다 9칸). beginner-path.ts·twist-first-path.ts와 같은 자리
const CORNER_SLOTS: readonly (readonly number[])[] = [
  [8, 9, 20],
  [6, 18, 38],
  [0, 36, 47],
  [2, 45, 11],
  [29, 26, 15],
  [27, 44, 24],
  [33, 53, 42],
  [35, 17, 51],
];
/** 위 층 코너 자리: 앞-오른쪽, 앞-왼쪽, 뒤-왼쪽, 뒤-오른쪽 위 */
const TOP_CORNERS = CORNER_SLOTS.slice(0, 4);
/** 아래 층 코너 자리: 앞-오른쪽, 앞-왼쪽, 뒤-왼쪽, 뒤-오른쪽 아래 */
const BOTTOM_CORNERS = CORNER_SLOTS.slice(4);
const WHITE_CORNERS = [
  [WHITE, 2, 1],
  [WHITE, 1, 5],
  [WHITE, 5, 4],
  [WHITE, 4, 2],
];

/** 코너 블럭(색 셋)이 든 자리: 색마다 그 스티커가 보는 면 */
function cornerAt(
  s: PuzzleState,
  colors: readonly number[],
): Map<number, Face> {
  const col = faceColors(3, s);
  const want = [...colors].sort().join();
  for (const slot of CORNER_SLOTS) {
    const got = slot.map((i) => col[i] as number);
    if ([...got].sort().join() !== want) continue;
    return new Map(slot.map((i, k) => [got[k] as number, faceOf(i)]));
  }
  throw new Error(`조각 없음: ${colors.join()}`);
}
const facesOf = (m: Map<number, Face>) => new Set(m.values());
const sameFaces = (got: Set<Face>, want: Face[]) =>
  got.size === want.length && want.every((f) => got.has(f));
const cornerHome = (s: PuzzleState, colors: readonly number[]) => {
  const col = faceColors(3, s);
  return [...cornerAt(s, colors)].every(([c, f]) => centerOf(col, c) === f);
};

/** 위 층 엣지 자리(뒤, 왼쪽, 오른쪽, 앞) 가운데 노란 스티커가 위를 보는 쪽(노란 면 위로 쥔 3×3) */
export function edgesUp(s: PuzzleState): Face[] {
  const col = faceColors(3, s);
  const at: [Face, number][] = [
    ["B", 1],
    ["L", 3],
    ["R", 5],
    ["F", 7],
  ];
  return at.filter(([, i]) => col[i] === YELLOW).map(([f]) => f);
}

const EDGE_SIDE: [Face, number][] = [
  ["F", 19],
  ["R", 10],
  ["B", 46],
  ["L", 37],
];

/** 위 층 엣지 블럭 가운데 옆 색이 그 면 센터와 같은(제자리) 쪽 */
export function edgesMatched(s: PuzzleState): Face[] {
  const col = faceColors(3, s);
  return EDGE_SIDE.filter(([f, i]) => col[i] === center(col, f)).map(
    ([f]) => f,
  );
}

/** 위 층 엣지 블럭이 가야 할 면(옆 색과 같은 센터의 면) */
function edgeHome(s: PuzzleState, side: Face): Face {
  const col = faceColors(3, s);
  const i = (EDGE_SIDE.find(([f]) => f === side) as [Face, number])[1];
  return centerOf(col, col[i] as number);
}

/** 위 층 코너 블럭이 제자리(세 색과 같은 색 센터 셋이 만나는 구석)인 자리: 0 앞-오른쪽, 1 앞-왼쪽, 2 뒤-왼쪽, 3 뒤-오른쪽 */
export function placedCorners(s: PuzzleState): number[] {
  const col = faceColors(3, s);
  return [0, 1, 2, 3].filter((k) => {
    const slot = TOP_CORNERS[k] as readonly number[];
    const got = slot
      .map((i) => col[i] as number)
      .sort()
      .join();
    const want = slot
      .map((i) => center(col, faceOf(i)))
      .sort()
      .join();
    return got === want;
  });
}

/** 위 층 코너 블럭 하나가 가야 할 자리(0~3, placedCorners와 같은 번호) */
function cornerHomeIndex(s: PuzzleState, slotIndex: number): number {
  const col = faceColors(3, s);
  const colors = new Set(
    (TOP_CORNERS[slotIndex] as readonly number[]).map((i) => col[i]),
  );
  return [0, 1, 2, 3].findIndex((k) =>
    (TOP_CORNERS[k] as readonly number[]).every((i) =>
      colors.has(center(col, faceOf(i))),
    ),
  );
}

/** 아래 층 코너 자리 넷의 노란 스티커가 보는 면(노란 면 아래로 쥔 3×3, 앞-오른쪽부터) */
export function bottomYellows(s: PuzzleState): Face[] {
  const col = faceColors(3, s);
  return BOTTOM_CORNERS.map((slot) => {
    const i = slot.find((x) => col[x] === YELLOW);
    if (i === undefined) throw new Error("노란 코너가 아래 층에 없다");
    return faceOf(i);
  });
}

// ── 단계마다 다음 한 걸음 ─────────────────────────────

export interface OneAlgStep {
  stage: OneAlgStageId;
  caseId: string;
  /** 쥐는 수(y·U·D, 없으면 "") */
  hold: string;
  /** 칠 수(공식 × 횟수, 없으면 "") */
  alg: string;
}

const Y4 = ["", "y", "y'", "y2"];
const U4 = ["", "U", "U'", "U2"];
const D4 = ["", "D", "D'", "D2"];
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

function step(stage: OneAlgStageId, caseId: string, hold: string): OneAlgStep {
  const c = oneAlgCase(stage, caseId);
  return { stage, caseId, hold, alg: reps(c.alg, c.times) };
}

function crossNext(s: PuzzleState): OneAlgStep | null {
  const st = beginnerNext("cross", s);
  return st
    ? { stage: "cross", caseId: st.caseId, hold: st.hold, alg: st.alg }
    : null;
}

function cornersNext(s: PuzzleState): OneAlgStep | null {
  const todo = WHITE_CORNERS.filter((cc) => !cornerHome(s, cc));
  if (todo.length === 0) return null;
  // 위 층 코너 블럭부터: 넣을 자리를 앞-오른쪽 아래로 쥐고 윗면을 돌려 그 위로 데려온다
  const top = todo.filter((cc) => facesOf(cornerAt(s, cc)).has("U"));
  const homeAtFR = (cc: number[]) => (t: PuzzleState) => {
    const col = faceColors(3, t);
    return sameFaces(
      new Set([centerOf(col, cc[1] as number), centerOf(col, cc[2] as number)]),
      ["F", "R"],
    );
  };
  if (top.length > 0) {
    const cc = top[0] as number[];
    const y = firstTurn(s, Y4, homeAtFR(cc));
    const u = firstTurn(play(s, y), U4, (t) =>
      sameFaces(facesOf(cornerAt(t, cc)), ["U", "F", "R"]),
    );
    const white = cornerAt(play(s, join(y, u)), cc).get(WHITE);
    const id =
      white === "R" ? "up-right" : white === "U" ? "up-top" : "up-front";
    return step("corners", id, join(y, u));
  }
  // 위 층에 없으면 제자리에서 돌아가기만 한 블럭부터(트위스트 2·4번으로 바로 맞는다), 없으면 잘못 든 블럭을 꺼낸다
  const col = faceColors(3, s);
  const inHome = (cc: number[]) =>
    sameFaces(facesOf(cornerAt(s, cc)), [
      "D",
      centerOf(col, cc[1] as number),
      centerOf(col, cc[2] as number),
    ]);
  const home = todo.find(inHome);
  const cc = (home ?? todo[0]) as number[];
  if (home) {
    const y = firstTurn(s, Y4, homeAtFR(cc));
    const white = cornerAt(play(s, y), cc).get(WHITE);
    return step("corners", white === "R" ? "slot-right" : "slot-front", y);
  }
  const y = firstTurn(s, Y4, (t) =>
    sameFaces(facesOf(cornerAt(t, cc)), ["D", "F", "R"]),
  );
  return step("corners", "stuck", y);
}

function secondNext(s: PuzzleState): OneAlgStep | null {
  const st = beginnerNext("second", s);
  return st
    ? { stage: "second", caseId: st.caseId, hold: st.hold, alg: st.alg }
    : null;
}

const hasUp = (t: PuzzleState, a: Face, b: Face) => {
  const x = edgesUp(t);
  return x.length === 2 && x.includes(a) && x.includes(b);
};

function eoNext(s: PuzzleState): OneAlgStep | null {
  const up = edgesUp(s);
  if (up.length === 4) return null;
  if (up.length === 0) return step("eo", "dot", "");
  const line =
    (up.includes("L") && up.includes("R")) ||
    (up.includes("F") && up.includes("B"));
  if (line)
    return step(
      "eo",
      "line",
      firstTurn(s, U4, (t) => hasUp(t, "L", "R")),
    );
  return step(
    "eo",
    "ell",
    firstTurn(s, U4, (t) => hasUp(t, "B", "L")),
  );
}

function epNext(s: PuzzleState): OneAlgStep | null {
  if (edgesMatched(s).length === 4) return null;
  const count = (u: string) => edgesMatched(play(s, u)).length;
  const all = U4.find((u) => count(u) === 4);
  if (all !== undefined) return step("ep", "align", all);
  const one = U4.find((u) => count(u) === 1);
  if (one !== undefined) {
    const y = firstTurn(play(s, one), Y4, (t) => {
      const m = edgesMatched(t);
      return m.length === 1 && m[0] === "F";
    });
    const held = play(s, join(one, y));
    const id = edgeHome(held, "R") === "B" ? "one-back" : "one-left";
    return step("ep", id, join(one, y));
  }
  // 하나만 맞는 자리가 없다: 둘이 맞는 자리 둘과 하나도 안 맞는 자리 둘. 안 맞는 자리에서 한 번
  const none = firstTurn(s, U4, (t) => edgesMatched(t).length === 0);
  return step("ep", "pairs", none);
}

function twistNext(s: PuzzleState): OneAlgStep | null {
  const ys = bottomYellows(s);
  if (ys.every((f) => f === "D")) return null;
  // 큐브는 돌려 쥐지 않는다(아랫면만 돌린다): 아래 층이 아닌 두 층이 공식 사이에 흐트러졌다가 끝에 돌아온다
  const d = firstTurn(s, D4, (t) => bottomYellows(t)[0] !== "D");
  const f = bottomYellows(play(s, d))[0];
  return step("twist", f === "R" ? "right" : "front", d);
}

function placeNext(s: PuzzleState): OneAlgStep | null {
  if (edgesMatched(s).length !== 4) {
    const u = firstTurn(s, U4, (t) => edgesMatched(t).length === 4);
    if (u) return step("place", "align", u);
  }
  const placed = placedCorners(s);
  if (placed.length === 4) return null;
  if (placed.length === 0) return step("place", "none", "");
  if (placed.length !== 1)
    throw new Error(`제자리 코너가 ${placed.length}개다`);
  const y = firstTurn(s, Y4, (t) => placedCorners(t).includes(0));
  // 공식 한 번은 앞-왼쪽 위 블럭을 뒤-오른쪽 위로 옮긴다
  const id = cornerHomeIndex(play(s, y), 1) === 3 ? "one-back" : "one-left";
  return step("place", id, y);
}

const NEXT: Record<OneAlgStageId, (s: PuzzleState) => OneAlgStep | null> = {
  cross: crossNext,
  corners: cornersNext,
  second: secondNext,
  eo: eoNext,
  ep: epNext,
  twist: twistNext,
  place: placeNext,
};

/** 지금 모양에서 그 단계의 다음 한 걸음(끝났으면 null). 큐브는 그 단계 쪽(`white`)으로 쥐어져 있어야 한다 */
export function nextOneAlgStep(
  stage: OneAlgStageId,
  s: PuzzleState,
): OneAlgStep | null {
  return NEXT[stage](s);
}

export interface OneAlgRun {
  state: PuzzleState;
  steps: OneAlgStep[];
}

/** 그 단계를 규칙대로 끝까지(걸음 수 상한을 넘으면 던진다) */
export function runOneAlgStage(
  stage: OneAlgStageId,
  s: PuzzleState,
  limit = 16,
): OneAlgRun {
  const steps: OneAlgStep[] = [];
  let state = s;
  for (;;) {
    const st = nextOneAlgStep(stage, state);
    if (!st) return { state, steps };
    steps.push(st);
    if (steps.length > limit) throw new Error(`${stage} 단계가 끝나지 않는다`);
    state = play(state, join(st.hold, st.alg));
  }
}

/** 한 걸음을 수 하나의 문자열로 */
export const oneAlgMoves = (st: OneAlgStep) => join(st.hold, st.alg);

// ── 쥐는 기준(그림의 노란 고리, docs/47 16-33 「쥐는 기준은 자리 또는 조각」) ──────────

const EDGE_SLOTS: readonly (readonly number[])[] = [
  [5, 10],
  [7, 19],
  [3, 37],
  [1, 46],
  [32, 16],
  [28, 25],
  [30, 43],
  [34, 52],
  [23, 12],
  [21, 41],
  [50, 39],
  [48, 14],
];

/** 면 글자들이 만나는 자리의 스티커 번호(엣지·코너) */
function slotByFaces(faces: string): readonly number[] {
  const want = [...faces].sort().join("");
  const slot = [...EDGE_SLOTS, ...CORNER_SLOTS].find(
    (sl) =>
      sl
        .map((i) => faceOf(i))
        .sort()
        .join("") === want,
  );
  if (!slot) throw new Error(`자리 없음: ${faces}`);
  return slot;
}
const colorsAt = (s: PuzzleState, faces: string) => {
  const col = faceColors(3, s);
  return slotByFaces(faces).map((i) => col[i] as number);
};
/** 색 묶음의 조각이 지금 든 자리 이름(면 글자) */
function placeOf(s: PuzzleState, colors: readonly number[]): string {
  const col = faceColors(3, s);
  const want = [...colors].sort().join();
  const slot = [...EDGE_SLOTS, ...CORNER_SLOTS].find(
    (sl) =>
      sl
        .map((i) => col[i] as number)
        .sort()
        .join() === want,
  );
  if (!slot) throw new Error(`조각 없음: ${colors.join()}`);
  return slot.map((i) => faceOf(i)).join("");
}

/**
 * 쥔 모습에서 기준으로 보는 자리(면 글자). `slot`이면 조각이 아니라 그 자리(넣을 자리), `centers`면 조각과 함께 그
 * 조각 색의 센터(흰색·노란색 말고). 강 글이 「○○가 △△에 오게 쥐어요」라고 하는 것과 같다
 */
const GRIP_AT: Record<
  string,
  { places: string[]; centers?: boolean; slot?: boolean }
> = {
  // 첫 층 코너: 넣을 자리를 앞-오른쪽 아래로(자리). 아래 층 다른 자리에 잘못 든 블럭은 그 블럭을(조각)
  "corners/up-right": { places: ["DFR"], slot: true },
  "corners/up-top": { places: ["DFR"], slot: true },
  "corners/up-front": { places: ["DFR"], slot: true },
  "corners/slot-right": { places: ["DFR"], slot: true },
  "corners/slot-front": { places: ["DFR"], slot: true },
  "corners/stuck": { places: ["DFR"] },
  // 둘째 층: 엣지 블럭이 옆 색 센터 위에 있는 면을 앞(오른쪽 넣기)이나 오른쪽(왼쪽 넣기)으로(조각과 두 색 센터)
  "second/front": { places: ["UF"], centers: true },
  "second/left": { places: ["UR"], centers: true },
  "second/stuck": { places: ["FR"] },
  "eo/line": { places: ["UL", "UR"] },
  "eo/ell": { places: ["UB", "UL"] },
  "ep/one-back": { places: ["UF"] },
  "ep/one-left": { places: ["UF"] },
  // 위 코너 방향: 노란색이 아래를 보지 않는 코너 블럭을 앞-오른쪽 아래로(조각)
  "twist/right": { places: ["DFR"] },
  "twist/front": { places: ["DFR"] },
  "place/one-back": { places: ["UFR"] },
  "place/one-left": { places: ["UFR"] },
};

/**
 * 그 단계 다음 한 걸음의 쥐는 기준이 지금(쥐기 전) 보이는 자리 이름. 기준이 자리면 「@」를 붙인다(`focus.ts`).
 * 쥐는 기준이 없는 걸음(노란 십자 점, 윗면만 돌리기, 하나도 안 맞는 모양)은 빈 목록
 */
export function oneAlgGrip(stage: OneAlgStageId, s: PuzzleState): string[] {
  const st = NEXT[stage](s);
  if (!st) return [];
  const held = play(s, st.hold);
  const at = GRIP_AT[`${stage}/${st.caseId}`];
  if (!at) return [];
  const col = faceColors(3, s);
  const heldCol = faceColors(3, held);
  const out: string[] = [];
  for (const p of at.places) {
    if (at.slot) {
      // 자리: 쥔 모습에서 그 자리를 둘러싼 센터 색들이 지금(쥐기 전) 보는 면
      out.push(
        `@${[...p].map((f) => centerOf(col, center(heldCol, f as Face))).join("")}`,
      );
      continue;
    }
    const colors = colorsAt(held, p);
    out.push(placeOf(s, colors));
    if (at.centers)
      for (const c of colors)
        if (c !== WHITE && c !== YELLOW) out.push(centerOf(col, c));
  }
  return out;
}

/**
 * 쥐는 기준이 자리인 걸음(첫 층 코너)의 맞출 조각: 그 자리가 제자리인 조각이 지금 든 자리 이름. 쥐는 법 차례 「맞출
 * 조각 → 들어갈 자리 → 쥐기 → 옮겨 넣기」의 첫째. 기준이 조각인 걸음은 빈 목록
 */
export function oneAlgPick(stage: OneAlgStageId, s: PuzzleState): string[] {
  const st = NEXT[stage](s);
  if (!st) return [];
  const at = GRIP_AT[`${stage}/${st.caseId}`];
  if (!at?.slot) return [];
  const heldCol = faceColors(3, play(s, st.hold));
  return at.places.map((p) =>
    placeOf(
      s,
      [...p].map((f) => center(heldCol, f as Face)),
    ),
  );
}
