// 페트루스 블록의 엣지 블럭 놓기 경우별 정해진 길(docs/47 16-15). 노란 면 위·초록 앞으로 쥔다(z2, docs/47 16-47:
// 해법 지도 마디처럼 블록을 흰 쪽에 쌓아 마지막 층 단계에서 노란 면이 위에 오게).
// 2×2×2: ① 흰-빨강 → 아래-왼쪽, ② 흰-파랑 → 아래-뒤(①을 옮기는 L·D는 쓰지 않음). 2×2×3: ③ 흰-초록 → 아래-앞
// (블록을 옮기는 L·B·D는 쓰지 않음). 경우는 셋뿐이다: 가운데 층·아래 층(제자리가 아님)이면 먼저 위 층으로 올리고,
// 위 층에서 흰색이 위를 보면 U로 그 자리 바로 위에 두고 반 바퀴, 옆을 보면 U로 정한 자리에 두고 두 수.
// lessons-zz.ts가 이 표를 글로 쓰고, petrus-path.test.ts가 24가지 시작마다 맞는지 본다.
import { cubeTopology, faceColors, solvedCube } from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";

import { setupFor } from "./notation";
import {
  badEdges,
  mirrorPairAlg,
  nextBase,
  nextPair,
  type PairEdge,
  type PairWhite,
  play3,
  type ZzBlockStep,
} from "./zz-path";

const FN = "URFDLB";
const TOPO = cubeTopology(3);

/** 페트루스 강의가 쥐는 방향: 맞춘 큐브(흰 면 위)를 z2로 돌려 노란 면 위·초록 앞(ZZ·해법 지도 마디와 같다) */
export const PETRUS_HOLD = "z2";
/** 그렇게 쥔 맞춘 큐브에서 이 풀이로 풀리는 상황(강 글의 「맞춘 큐브에서 거꾸로 친」 상황) */
export const petrusSetup = (solution: string) =>
  setupFor(solution, PETRUS_HOLD);
/** 그렇게 쥔 맞춘 큐브 */
export const petrusSolved = () => play3(solvedCube(3), PETRUS_HOLD);

export interface PetrusEdge {
  id: "dl" | "db" | "df";
  /** 엣지 블럭의 두 색(엔진 색 번호, 첫째가 바닥 색 흰색) */
  colors: [number, number];
  /** 제자리(면 글자 둘, 정렬) */
  home: string;
  /** 흰색이 위를 볼 때: U로 둘 위 층 자리와 반 바퀴 */
  topSlot: string;
  half: string;
  /** 흰색이 옆을 볼 때: U로 둘 위 층 자리와 두 수 */
  sideSlot: string;
  side: string;
  /** 가운데 층·아래 층에서 위 층으로 올리는 수(자리 → 수) */
  lift: Record<string, string>;
  /** 아래 층에서 흰색이 아래를 보면 D로 바로(①만) */
  bottomByD: boolean;
}

const sortFaces = (s: string) => [...s].sort().join("");

export const PETRUS_EDGES: PetrusEdge[] = [
  {
    id: "dl",
    colors: [0, 1],
    home: sortFaces("DL"),
    topSlot: sortFaces("UL"),
    half: "L2",
    sideSlot: sortFaces("UF"),
    side: "F' L",
    lift: {
      [sortFaces("FR")]: "R",
      [sortFaces("BR")]: "R'",
      [sortFaces("FL")]: "F",
      [sortFaces("BL")]: "B'",
      [sortFaces("DF")]: "F2",
      [sortFaces("DR")]: "R2",
      [sortFaces("DB")]: "B2",
      [sortFaces("DL")]: "L2",
    },
    bottomByD: true,
  },
  {
    id: "db",
    colors: [0, 5],
    home: sortFaces("DB"),
    topSlot: sortFaces("UB"),
    half: "B2",
    sideSlot: sortFaces("UR"),
    side: "R B'",
    lift: {
      [sortFaces("FR")]: "R",
      [sortFaces("BR")]: "R'",
      [sortFaces("FL")]: "F",
      [sortFaces("BL")]: "B'",
      [sortFaces("DF")]: "F2",
      [sortFaces("DR")]: "R2",
      [sortFaces("DB")]: "B2",
    },
    bottomByD: false,
  },
  {
    id: "df",
    colors: [0, 2],
    home: sortFaces("DF"),
    topSlot: sortFaces("UF"),
    half: "F2",
    sideSlot: sortFaces("UR"),
    side: "R' F",
    lift: {
      [sortFaces("FR")]: "R",
      [sortFaces("BR")]: "R'",
      [sortFaces("FL")]: "F",
      [sortFaces("DR")]: "R2",
      [sortFaces("DF")]: "F2",
    },
    bottomByD: false,
  },
];

/** 그 두 색 엣지 블럭의 자리(면 글자 둘, 정렬)와 첫 색(바닥 색 흰색)이 보는 면 */
export function edgeAt(
  s: PuzzleState,
  colors: [number, number],
): { slot: string; white: string } {
  const col = faceColors(3, s);
  for (const p of TOPO.pieces) {
    if (p.kind !== "edge") continue;
    const cs = p.stickers.map((st) => col[st] as number);
    const k = cs.indexOf(colors[0]);
    if (k >= 0 && cs.includes(colors[1])) {
      const faces = p.stickers.map(
        (st) => FN[TOPO.stickers[st]?.face as number] as string,
      );
      return { slot: sortFaces(faces.join("")), white: faces[k] as string };
    }
  }
  throw new Error("엣지 블럭을 못 찾음");
}

const U_TURNS = ["", "U", "U'", "U2"];

/** 그 엣지 블럭을 제자리에 놓는 수(경우 셋을 차례로) */
export function placePetrusEdge(s: PuzzleState, e: PetrusEdge): string {
  const moves: string[] = [];
  let t = s;
  for (let guard = 0; guard < 3; guard++) {
    const at = edgeAt(t, e.colors);
    if (at.slot === e.home && at.white === "D") return moves.join(" ");
    if (at.slot.includes("U")) {
      const up = at.white === "U";
      const slot = up ? e.topSlot : e.sideSlot;
      const u = U_TURNS.find(
        (x) => edgeAt(play3(t, x), e.colors).slot === slot,
      );
      const seq = [u, up ? e.half : e.side].filter(Boolean).join(" ");
      moves.push(seq);
      t = play3(t, seq);
      continue;
    }
    if (e.bottomByD && at.slot.includes("D") && at.white === "D") {
      const d = ["D", "D'", "D2"].find(
        (x) => edgeAt(play3(t, x), e.colors).slot === e.home,
      ) as string;
      moves.push(d);
      t = play3(t, d);
      continue;
    }
    const lift = e.lift[at.slot];
    if (!lift) throw new Error(`올리는 수 없음: ${at.slot}`);
    moves.push(lift);
    t = play3(t, lift);
  }
  throw new Error("엣지 블럭을 놓지 못함");
}

// ── 엣지 방향 고치기(2×2×3 블록 뒤) ─────────────────────────────────────────────
// 노란 면 위·초록 앞 그대로. 블록 밖 엣지 블럭 일곱(위 층 넷, 앞-오른쪽·뒤-오른쪽·아래-오른쪽) 가운데 나쁜 엣지는
// 0·2·4·6개다. 한 번에 꼭 둘을 고친다: 나쁜 엣지 하나를 앞-오른쪽에 두고, 다른 하나가 위 층 위-오른쪽·위-뒤·위-왼쪽
// 가운데 어디 있는지에 따라 F' U F · F' U2 F · F' U' F. F'가 블록의 앞쪽 조각(아래-앞·앞-왼쪽 엣지 블럭, 아래-앞-왼쪽
// 코너 블럭)을 U가 닿지 않는 자리로 비켜 두고 F가 되돌리니 블록은 그대로다(petrus-path.test.ts가 엔진으로 본다).
// 그래서 고치는 횟수는 나쁜 엣지 수의 절반(6개면 세 번)이다. 나머지 수는 R·U뿐이라 블록을 건드리지 않는다.

/** 앞-오른쪽을 채운 방법 */
export type PetrusFill = "ready" | "right" | "top-right" | "top";
/** 짝 나쁜 엣지가 있던 곳 */
export type PetrusPartner = "ur" | "ub" | "ul" | "uf" | "br" | "dr";

export interface PetrusEoStep {
  fill: PetrusFill;
  partner: PetrusPartner;
  hold: string;
  alg: string;
}

const isBad = (s: PuzzleState, faces: string) =>
  badEdges(s).some(
    (f) => f.length === 2 && [...faces].every((c) => f.includes(FN.indexOf(c))),
  );

/** 짝 자리 → [고치기 전 수, 고치는 공식] */
const PARTNER: [PetrusPartner, string, string, string][] = [
  ["ur", "UR", "", "F' U F"],
  ["ub", "UB", "", "F' U2 F"],
  ["ul", "UL", "", "F' U' F"],
  ["uf", "UF", "U'", "F' U F"],
  ["br", "BR", "R' U' R", "F' U2 F"],
  ["dr", "DR", "R2 U' R2", "F' U2 F"],
];

/** 엣지 방향의 다음 한 걸음(나쁜 엣지가 없으면 null) */
export function nextPetrusEo(s: PuzzleState): PetrusEoStep | null {
  if (badEdges(s).length === 0) return null;
  // ① 앞-오른쪽에 나쁜 엣지를 둔다
  let fill: PetrusFill = "ready";
  let setup = "";
  if (!isBad(s, "FR")) {
    if (isBad(s, "DR")) [fill, setup] = ["right", "R"];
    else if (isBad(s, "BR")) [fill, setup] = ["right", "R2"];
    else if (isBad(s, "UR")) [fill, setup] = ["top-right", "R'"];
    else {
      const u = (
        [
          ["UF", "U'"],
          ["UB", "U"],
          ["UL", "U2"],
        ] as const
      ).find(([f]) => isBad(s, f));
      if (!u) throw new Error("나쁜 엣지 자리를 모른다");
      [fill, setup] = ["top", `${u[1]} R'`];
    }
  }
  const t = play3(s, setup);
  // ② 짝 나쁜 엣지 자리에 따라 공식
  const p = PARTNER.find(([, f]) => isBad(t, f));
  if (!p) throw new Error("짝 나쁜 엣지가 없다");
  return {
    fill,
    partner: p[0],
    hold: mergeTurns(`${setup} ${p[2]}`),
    alg: p[3],
  };
}

/** 이웃한 같은 면 돌리기를 합친다(R과 R2 → R', R과 R' → 없음) */
export function mergeTurns(alg: string): string {
  const out: [string, number][] = [];
  for (const m of alg.split(/\s+/).filter(Boolean)) {
    const q = m.endsWith("2") ? 2 : m.endsWith("'") ? 3 : 1;
    const last = out[out.length - 1];
    if (last && last[0] === m[0]) {
      last[1] = (last[1] + q) % 4;
      if (last[1] === 0) out.pop();
    } else out.push([m[0] as string, q]);
  }
  return out.map(([f, q]) => f + ["", "", "2", "'"][q]).join(" ");
}

export const stepMovesPetrusEo = (st: PetrusEoStep) =>
  [st.hold, st.alg].filter(Boolean).join(" ");

export function runPetrusEo(s: PuzzleState): {
  state: PuzzleState;
  steps: PetrusEoStep[];
} {
  const steps: PetrusEoStep[] = [];
  let state = s;
  for (;;) {
    const st = nextPetrusEo(state);
    if (!st) return { state, steps };
    steps.push(st);
    if (steps.length > 3) throw new Error("엣지 방향이 끝나지 않는다");
    state = play3(state, stepMovesPetrusEo(st));
  }
}

// ── F2L 마무리(엣지 방향 뒤) ─────────────────────────────────────────────
// 노란 면 위·초록 앞 그대로. 2×2×3 블록(왼쪽 아래 두 층)과 엣지 방향이 맞은 큐브에서 R·U만 돌려 오른쪽 1×2×3을 채운다.
// 차례: 바닥 엣지 블럭(흰-주황, 아래-오른쪽) → 앞-오른쪽 짝(흰-초록-주황 코너 블럭 + 초록-주황 엣지 블럭) →
// 뒤-오른쪽 짝(흰-파랑-주황 + 파랑-주황). 쥐는 방향까지 ZZ 오른쪽 블록과 같아(zz-path.ts nextBase·nextPair) 그
// 규칙을 그대로 쓴다.

/** 오른쪽 1×2×3의 색(엔진 색 번호: 0 흰 1 빨강 2 초록 3 노랑 4 주황 5 파랑). 글과 시험이 짚는다 */
export const PETRUS_F2L_COLORS = {
  base: [0, 4],
  FR: { corner: [0, 2, 4], edge: [2, 4] },
  BR: { corner: [0, 5, 4], edge: [5, 4] },
} as const;

// 짝 넣기는 외우는 표 대신 기본 넣기 둘과 그 모양을 만드는 법으로 가르친다(docs/standing-rules.md 1절 직관 단계).
// 코너 블럭을 칸 바로 위(앞-오른쪽 위)에 둔 뒤 ① 붙은 짝 넣기 U R U' R'(흰색이 앞, 엣지 블럭 위-오른쪽),
// ② 올리며 붙여 넣기 R U R'(흰색이 오른쪽, 엣지 블럭 위-뒤). 나머지 아홉은 만들기 수(3~4수) → U로 코너 블럭을 다시
// 칸 바로 위에 → ①·②. 이렇게 이은 수는 ZZ 짝 표(ZZ_PAIR_CASES)의 공식과 같다(petrus-path.test.ts가 본다). 엣지 블럭이
// 위-앞(코너 블럭과 같은 앞쪽)에 있는 셋은 R U2 R'로 떼면 다른 경우가 된다. 뒤-오른쪽 칸은 수의 방향을 모두 반대로.

/** 기본 넣기 둘 */
export const PETRUS_BASIC = { one: "U R U' R'", two: "R U R'" } as const;
/** 엣지 블럭이 위-앞일 때 떼는 수 */
export const PETRUS_SPLIT = "R U2 R'";

export interface PetrusPairWay {
  white: PairWhite;
  edge: PairEdge;
  /** 만들기 수(기본 모양이면 빈 글) */
  make: string;
  /** 만든 뒤 넣는 기본 넣기(위-앞 엣지 블럭은 떼기만 하고 다음 걸음에서 다시 본다) */
  basic: "one" | "two" | null;
}

export const PETRUS_PAIR_WAYS: PetrusPairWay[] = [
  { white: "fb", edge: "side", make: "", basic: "one" },
  { white: "side", edge: "far", make: "", basic: "two" },
  { white: "fb", edge: "far", make: "U' R U R'", basic: "one" },
  { white: "fb", edge: "across", make: "U' R U2 R'", basic: "one" },
  { white: "up", edge: "far", make: "U R U2 R'", basic: "one" },
  { white: "side", edge: "side", make: "U' R U' R'", basic: "two" },
  { white: "side", edge: "across", make: "U2 R U' R'", basic: "two" },
  { white: "up", edge: "side", make: "R U2 R'", basic: "two" },
  { white: "up", edge: "across", make: "R U' R'", basic: "two" },
  { white: "fb", edge: "near", make: PETRUS_SPLIT, basic: null },
  { white: "side", edge: "near", make: PETRUS_SPLIT, basic: null },
  { white: "up", edge: "near", make: PETRUS_SPLIT, basic: null },
];

export const petrusWay = (white: PairWhite, edge: PairEdge): PetrusPairWay =>
  PETRUS_PAIR_WAYS.find(
    (w) => w.white === white && w.edge === edge,
  ) as PetrusPairWay;

/** 만들기 뒤 코너 블럭을 칸 바로 위에 되돌리는 U(앞-오른쪽 칸 기준) */
export function petrusAdjust(way: PetrusPairWay): string {
  if (!way.make || !way.basic) return "";
  return ADJUST[`${way.white}-${way.edge}`] ?? "";
}

/** 만들기 수 뒤에 코너 블럭이 간 자리에서 칸 바로 위로 되돌리는 U(엔진으로 확인, petrus-path.test.ts) */
const ADJUST: Record<string, string> = {
  "fb-far": "U",
  "fb-across": "U",
  "up-far": "",
  "side-side": "U",
  "side-across": "U'",
  "up-side": "U'",
  "up-across": "U2",
};

/** 앞-오른쪽 칸에서 그 경우에 치는 수(만들기 → U → 기본 넣기, 이웃한 U는 합친다) */
export function petrusWayAlg(way: PetrusPairWay): string {
  if (!way.basic) return way.make;
  return mergeTurns(
    [way.make, petrusAdjust(way), PETRUS_BASIC[way.basic]].join(" "),
  );
}

/** F2L 마무리의 다음 한 걸음(다 맞았으면 null) */
export function nextPetrusF2l(s: PuzzleState): ZzBlockStep | null {
  const base = nextBase(s, "DR");
  if (base) return base;
  for (const slot of ["FR", "BR"] as const) {
    const st = nextPair(s, slot, false);
    if (!st) continue;
    const m = /^pair-(up|fb|side)-(near|side|far|across)$/.exec(st.caseId);
    if (!m) return st;
    const way = petrusWay(m[1] as PairWhite, m[2] as PairEdge);
    return { ...st, alg: mirrorPairAlg(petrusWayAlg(way), slot) };
  }
  return null;
}

/** 경우 그림 묶음: 모두(첫머리) · 바닥 엣지 블럭 · 짝 조각 꺼내기 · 짝 넣기 열둘 */
export type PetrusF2lSheetId = "all" | "base" | "out" | "pair";

const PAIR_SHAPE: Record<string, string> = {
  up: "코너 블럭 흰색 위",
  fb: "코너 블럭 흰색 앞",
  side: "코너 블럭 흰색 오른쪽",
};
const EDGE_SHAPE: Record<string, string> = {
  near: "엣지 블럭 위-앞",
  side: "엣지 블럭 위-오른쪽",
  far: "엣지 블럭 위-뒤",
  across: "엣지 블럭 위-왼쪽",
};

const F2L_CASES: Record<
  Exclude<PetrusF2lSheetId, "all">,
  { id: string; shape: string }[]
> = {
  base: [
    { id: "base-top", shape: "바닥 엣지 블럭이 위 층" },
    { id: "base-middle", shape: "바닥 엣지 블럭이 가운데 층" },
  ],
  out: [
    { id: "pair-out-own", shape: "짝 조각이 넣을 자리에 박힘" },
    { id: "pair-out-other", shape: "짝 조각이 다른 넣을 자리에 박힘" },
  ],
  pair: PETRUS_PAIR_WAYS.map((w) => ({
    id: `pair-${w.white}-${w.edge}`,
    shape: `${PAIR_SHAPE[w.white]}, ${EDGE_SHAPE[w.edge]}`,
  })),
};

/** 그 묶음에 들 경우(경우 그림 시험이 빠짐없이 그렸는지 본다) */
export function petrusF2lStage(id: PetrusF2lSheetId): {
  cases: { id: string; shape: string }[];
} {
  if (id === "all")
    return { cases: [...F2L_CASES.base, ...F2L_CASES.out, ...F2L_CASES.pair] };
  return { cases: F2L_CASES[id] };
}

/** 걸음 하나의 수(쥐는 U와 공식 사이 이웃한 같은 면 돌리기는 합친다: R과 R2 → R') */
export const stepMovesPetrusF2l = (st: ZzBlockStep) =>
  mergeTurns([st.hold, st.alg].filter(Boolean).join(" "));

export function runPetrusF2l(s: PuzzleState): {
  state: PuzzleState;
  steps: ZzBlockStep[];
} {
  const steps: ZzBlockStep[] = [];
  let state = s;
  for (;;) {
    const st = nextPetrusF2l(state);
    if (!st) return { state, steps };
    steps.push(st);
    if (steps.length > 12) throw new Error("F2L 마무리가 끝나지 않는다");
    state = play3(state, stepMovesPetrusF2l(st));
  }
}
