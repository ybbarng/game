// F2L 짝 41가지를 다섯 갈래로 나눠 가르치는 자료(docs/47 16-87, docs/60 4절, docs/standing-rules.md 1절 「각 단계는 모든 경우를
// 가르친다」·「F2L은 기본 넣기 넷을 먼저, 나머지는 그 모양을 만들어 넣는다」). 강(lessons-f2l.ts)과 경우 표(beginner-cases.ts)가 쓴다.
//
// 짜임: 기본 넣기 넷(붙은 짝 넣기 둘·붙이며 넣기 둘) 말고 37가지는 모두 「윗면 돌리기 + 자리 올렸다 내리기(R U R'·R U' R'·R U2 R'와
// 앞쪽 F' U' F·F' U F·F' U2 F)」로 기본 모양을 만든 뒤 기본 넣기로 넣는다. 갈래는 Ruwix F2L 페이지의 나눔(쉬운 넷 / 코너 블럭
// 아래·엣지 블럭 위 / 코너 블럭 위·엣지 블럭 가운데 / 흰색이 옆 / 흰색이 위 / 둘 다 아래)을 따르되 자리에 박힌 블럭 하나인 두 갈래는
// 한 강으로 묶었다. 경우는 공식 연습 자료 `algs-f2l.ts`(F2L_CASES, Cubie 앱과 같은 id)를 그대로 쓰고, 상황(시작 모양)도 그 공식의
// 거꾸로다. 풀이는 solvethecube.com 41가지 표의 공식이 기본 넣기로 끝나고 R·U·F만 쓰면 그것을, 아니면(d·y를 쓰거나 R U2 R'처럼
// 기본 넣기가 아닌 넣기로 끝나면) 손놀림 탐색으로 찾은 같은 꼴의 짧은 풀이를 쓴다. 출처 번호와 대조는 `F2L_SOURCE`,
// f2l-teach.test.ts가 엔진으로 모든 풀이·덩어리 주장·출처 공식을 확인한다.
import {
  cubeTopology,
  faceColors,
  pieceName,
  solvedCube,
} from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";
import { copula, obj, ro, subj, wa } from "@/lib/josa";

import { F2L_CASES } from "./algs-f2l";
import { goalMet } from "./judge";
import { setupFor } from "./notation";
import type { AlgChunk } from "./types";
import { play3 } from "./zz-path";

// ── 짝 모양 알아보기(흰 면 아래 z2로 쥔 큐브, 넣을 자리는 앞-오른쪽) ──────────────────

/** 엔진 색 번호(맞춘 큐브의 면): 흰0 빨1 초2 노3 주4 파5. z2로 쥐면 앞이 초록, 오른쪽이 주황 */
const WHITE = 0;
const GREEN = 2;
const ORANGE = 4;
const FACE_LETTERS = ["U", "R", "F", "D", "L", "B"] as const;
const TOPO = cubeTopology(3);
const PIECES = TOPO.pieces.map((p, i) => ({
  name: pieceName(3, i),
  kind: p.kind,
  stickers: p.stickers.map((st) => ({
    index: st,
    face: FACE_LETTERS[TOPO.stickers[st]?.face as number] as string,
  })),
}));

/** 앞-오른쪽 짝 두 조각이 어디에 어떻게 있나 */
export interface F2lShape {
  /** 코너 블럭 자리(UFR·DFR …) */
  corner: string;
  /** 코너 블럭의 흰 스티커가 보는 면(U·D·F·R …) */
  white: string;
  /** 엣지 블럭 자리(UF·FR …) */
  edge: string;
  /** 엣지 블럭이 위 층이면 위를 보는 색, 가운데 층이면 앞이나 뒤를 보는 색(엔진 색 번호) */
  edgeShown: number;
  /** 둘이 맞닿았나: 붙은 짝, 가짜 짝, 떨어짐 */
  kind: "pair" | "fake" | "apart";
}

function locate(col: Uint8Array, colors: number[]) {
  const want = [...colors].sort().join();
  const p = PIECES.find(
    (x) =>
      x.stickers.length === colors.length &&
      x.stickers
        .map((st) => col[st.index] as number)
        .sort()
        .join() === want,
  );
  if (!p) throw new Error(`조각을 찾지 못했다: ${want}`);
  return p;
}

export function f2lShape(s: PuzzleState): F2lShape {
  const col = faceColors(3, s);
  const c = locate(col, [WHITE, GREEN, ORANGE]);
  const e = locate(col, [GREEN, ORANGE]);
  const white = c.stickers.find((st) => col[st.index] === WHITE)
    ?.face as string;
  const shownFace = e.name.includes("U")
    ? "U"
    : e.name.includes("F")
      ? "F"
      : "B";
  const edgeShown = col[
    e.stickers.find((st) => st.face === shownFace)?.index as number
  ] as number;
  const edgeFaces = e.stickers.map((st) => st.face);
  let kind: F2lShape["kind"] = "apart";
  if (edgeFaces.every((f) => c.name.includes(f))) {
    const joined = edgeFaces.every((f) => {
      const cs = c.stickers.find((st) => st.face === f);
      const es = e.stickers.find((st) => st.face === f);
      return col[cs?.index as number] === col[es?.index as number];
    });
    kind = joined ? "pair" : "fake";
  }
  return { corner: c.name, white, edge: e.name, edgeShown, kind };
}

/** 두 상태의 짝 모양이 같은가(다른 위 층 조각은 보지 않는다) */
export const sameShape = (a: PuzzleState, b: PuzzleState): boolean =>
  JSON.stringify(f2lShape(a)) === JSON.stringify(f2lShape(b));

// ── 모양 한 줄(표 그림 아래·강 글) ──────────────────────

const POS: Record<string, string> = {
  UF: "위-앞",
  UR: "위-오른쪽",
  UB: "위-뒤",
  UL: "위-왼쪽",
  UFR: "앞-오른쪽 위",
  UBR: "뒤-오른쪽 위",
  UFL: "앞-왼쪽 위",
  UBL: "뒤-왼쪽 위",
};
const DIR: Record<string, string> = {
  U: "위",
  D: "아래",
  F: "앞",
  R: "오른쪽",
  B: "뒤",
  L: "왼쪽",
};
const COLOR_NAME: Record<number, string> = {
  [GREEN]: "초록",
  [ORANGE]: "주황",
};

/**
 * 모양 한 줄: 코너 블럭 흰색이 보는 쪽과 엣지 블럭 자리·위를 보는 스티커 색(자리에 있으면 맞게·뒤집혀). 색은 조각을
 * 알아보는 표시로만 쓴다(고정 규칙 1절 서두 개념)
 */
export function f2lCaption(s: PuzzleState): string {
  const sh = f2lShape(s);
  const corner =
    sh.corner === "DFR"
      ? `코너 블럭이 자리에, 흰색 ${DIR[sh.white]}`
      : sh.corner === "UFR"
        ? `코너 블럭 흰색 ${DIR[sh.white]}`
        : `코너 블럭 ${POS[sh.corner] ?? sh.corner}, 흰색 ${DIR[sh.white]}`;
  const edge =
    sh.edge === "FR"
      ? `엣지 블럭이 자리에, ${sh.edgeShown === GREEN ? "맞게" : "뒤집혀"}`
      : `엣지 블럭 ${POS[sh.edge] ?? sh.edge}, ${subj(COLOR_NAME[sh.edgeShown] as string)} 위`;
  return `${corner} · ${edge}`;
}

/** 공식 연습 경우 id의 시작 모양 한 줄(강 글이 앞에서 본 모양을 이름으로 가리킬 때) */
export function captionOfCase(id: string): string {
  const base = F2L_CASES.find((c) => c.id === id);
  if (!base) throw new Error(`F2L 경우 없음: ${id}`);
  return f2lCaption(
    play3(solvedCube(3), setupFor(base.algs[0] as string, "z2")),
  );
}

// ── 기본 넣기 넷 ──────────────────────────────────────

export interface BasicInsert {
  alg: string;
  /** 강 글이 부르는 이름 */
  name: string;
}

/** 붙은 짝 넣기 둘, 붙이며 넣기 둘(앞-오른쪽 자리, F2L_CASES f2l-1~4) */
export const BASIC_INSERTS: readonly BasicInsert[] = [
  { alg: "U R U' R'", name: "붙은 짝 오른쪽에서 넣기" },
  { alg: "U' F' U F", name: "붙은 짝 앞에서 넣기" },
  { alg: "R U R'", name: "오른쪽에서 붙이며 넣기" },
  { alg: "F' U' F", name: "앞에서 붙이며 넣기" },
];

/** 이 상태에서 윗면 돌리기 `auf` 뒤 기본 넣기 하나로 짝이 들어가나. 들어가면 그 넣기 */
export function basicAfter(s: PuzzleState, auf = ""): BasicInsert | null {
  const t = play3(s, auf);
  return (
    BASIC_INSERTS.find((b) => goalMet(3, play3(t, b.alg), "f2l-pair:FR")) ??
    null
  );
}

const AUFS = ["", "U", "U2", "U'"] as const;
const QUARTERS: Record<string, number> = { "": 0, U: 1, U2: 2, "U'": 3 };
const AUF_OF = ["", "U", "U2", "U'"];

/** 윗면 돌리기 둘을 하나로(「U」 + 「U」 = 「U2」) */
export function mergeTurns(a: string, b: string): string {
  return AUF_OF[
    ((QUARTERS[a] as number) + (QUARTERS[b] as number)) % 4
  ] as string;
}

/** 넣기 덩어리의 수: 윗면 돌리기 뒤 기본 넣기(넣기가 U로 시작하면 이어 합친다) */
export function insertMoves(auf: string, basic: string): string {
  const [first, ...rest] = basic.split(" ");
  if (auf && first && first in QUARTERS) {
    const merged = mergeTurns(auf, first);
    return [merged, ...rest].filter(Boolean).join(" ");
  }
  return [auf, basic].filter(Boolean).join(" ");
}

/** 좌우 뒤바꾸기(앞-오른쪽 자리를 가르는 면에 비춤): R ↔ F', U ↔ U' */
const MIRROR: Record<string, string> = {
  R: "F'",
  "R'": "F",
  R2: "F2",
  F: "R'",
  "F'": "R",
  F2: "R2",
  U: "U'",
  "U'": "U",
  U2: "U2",
};
export const mirrorAlg = (alg: string): string =>
  alg
    .split(/\s+/)
    .filter(Boolean)
    .map((m) => {
      const r = MIRROR[m];
      if (!r) throw new Error(`뒤바꿀 수 없는 수: ${m}`);
      return r;
    })
    .join(" ");

// ── 갈래 ──────────────────────────────────────────────

export type F2lGroupKey =
  | "f2l-basic"
  | "f2l-side"
  | "f2l-slot-one"
  | "f2l-up"
  | "f2l-slot-both";

export interface F2lGroup {
  key: F2lGroupKey;
  /** 갈래 이름(표·연습 이름표) */
  label: string;
  /** 가르치는 강 */
  lesson: string;
  ids: string[];
}

const ids = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => `f2l-${from + i}`);

/** 가르치는 차례(강 차례): 기본 → 흰색 옆 → 한 블럭 박힘 → 흰색 위 → 둘 다 박힘 */
export const F2L_TEACH_GROUPS: readonly F2lGroup[] = [
  {
    key: "f2l-basic",
    label: "기본 넣기",
    lesson: "cfop-f2l-pair",
    ids: ids(1, 4),
  },
  {
    key: "f2l-side",
    label: "흰색이 옆인 코너 블럭",
    lesson: "333-f2l-side",
    ids: ids(5, 16),
  },
  {
    key: "f2l-slot-one",
    label: "자리에 박힌 블럭 하나",
    lesson: "333-f2l-slot-one",
    ids: ids(25, 36),
  },
  {
    key: "f2l-up",
    label: "흰색이 위인 코너 블럭",
    lesson: "333-f2l-up",
    ids: ids(17, 24),
  },
  {
    key: "f2l-slot-both",
    label: "자리에 박힌 두 블럭",
    lesson: "333-f2l-slot-both",
    ids: ids(37, 41),
  },
];

export const f2lGroupOf = (id: string): F2lGroup => {
  const g = F2L_TEACH_GROUPS.find((x) => x.ids.includes(id));
  if (!g) throw new Error(`F2L 갈래 없음: ${id}`);
  return g;
};

// ── 경우 ──────────────────────────────────────────────

/** 덩어리 하나. `makes`는 그 덩어리까지 친 뒤의 모양 주장(시험이 엔진으로 본다) */
export interface TeachChunk extends AlgChunk {
  /** pair: 윗면 돌리기 뒤 붙은 짝 넣기, join: 윗면 돌리기 뒤 붙이며 넣기, 경우 id: 윗면 돌리기 뒤 그 경우의 시작 모양 */
  makes?: "pair" | "join" | string;
}

/** 시연으로 가르치는 경우: 모양 만들기 덩어리와 넣기(윗면 돌리기 + 기본 넣기) */
interface DemoSpec {
  id: string;
  make: TeachChunk[];
  insert: { auf: string; basic: string };
}

const BASIC_NAME = (alg: string) =>
  BASIC_INSERTS.find((b) => b.alg === alg)?.name ?? alg;

/** 넣기 덩어리 글: 윗면 돌리기가 있으면 무엇을 옮기는지 먼저 말한다 */
function insertSays(auf: string, basic: string): string {
  const name = BASIC_NAME(basic);
  if (!auf) return `기본 넣기 ${copula(`「${name}」`)}.`;
  const pair = basic.startsWith("U");
  const turned = insertMoves(auf, basic);
  if (pair)
    return `${ro(auf)} 짝을 앞-오른쪽 위로 옮기면 ${obj(`「${name}」`)} 바로 칠 수 있어요. 짝을 옮기는 ${wa(auf)} 넣기의 첫 수 ${obj(basic.split(" ")[0] as string)} 합쳐 ${ro(turned.split(" ")[0] as string)} 치고, 이어 ${ro(basic.split(" ").slice(1).join(" "))} 넣어요.`;
  return `${ro(auf)} 코너 블럭을 넣을 자리 바로 위로 옮기면 ${obj(`「${name}」`)} 바로 칠 수 있어요. ${ro(basic)} 넣어요.`;
}

// 시연 경우(갈래마다 차례대로). 좌우를 뒤바꾼 짝(`MIRRORED`)은 해 보기로 가르친다
const DEMOS: DemoSpec[] = [
  // 흰색이 옆인 코너 블럭
  {
    id: "f2l-5",
    make: [
      {
        moves: "U' R U R'",
        says: "U'로 코너 블럭을 뒤-오른쪽 위로 비켜 두면 엣지 블럭은 위-왼쪽으로 가요. R로 코너 블럭을 뒤-오른쪽 자리에 숨기고, U로 엣지 블럭을 위-뒤로 옮긴 뒤, R'로 코너 블럭을 꺼내면 둘이 붙은 짝이 돼요.",
        makes: "pair",
      },
    ],
    insert: { auf: "U", basic: "U R U' R'" },
  },
  {
    id: "f2l-7",
    make: [
      {
        moves: "U' R U2 R'",
        says: "U'로 코너 블럭을 뒤-오른쪽 위로 비켜 두면 엣지 블럭은 위-앞으로 가요. R로 코너 블럭을 숨기고, U2로 엣지 블럭을 위-뒤로 보낸 뒤, R'로 꺼내면 붙은 짝이 돼요.",
        makes: "pair",
      },
    ],
    insert: { auf: "U", basic: "U R U' R'" },
  },
  {
    id: "f2l-9",
    make: [
      {
        moves: "U F' U' F",
        says: "U로 코너 블럭을 앞-왼쪽 위로 비켜 두면 엣지 블럭은 위-오른쪽으로 가요. F'로 코너 블럭을 앞-왼쪽 자리에 숨기고, U'로 엣지 블럭을 위-뒤로 옮긴 뒤, F로 꺼내면 둘이 떨어진 채 붙이며 넣기 모양이 돼요.",
        makes: "join",
      },
    ],
    insert: { auf: "U'", basic: "F' U' F" },
  },
  {
    id: "f2l-11",
    make: [
      {
        moves: "U' R U2 R'",
        says: "가짜 짝은 떼어 놓아야 해요. U'로 짝째 뒤-오른쪽 위로 비켜 두고, R로 코너 블럭만 숨긴 사이 U2로 엣지 블럭을 위-앞으로 보낸 뒤, R'로 꺼내면 둘이 떨어진 채 붙이며 넣기 모양이 돼요.",
        makes: "join",
      },
    ],
    insert: { auf: "U", basic: "F' U' F" },
  },
  {
    id: "f2l-13",
    make: [
      {
        moves: "U F' U F",
        says: "가짜 짝이에요. U로 짝째 앞-왼쪽 위로 비켜 두고, F'로 코너 블럭만 숨긴 사이 U로 엣지 블럭을 위-뒤로 보낸 뒤, F로 꺼내면 둘이 떨어진 채 붙이며 넣기 모양이 돼요.",
        makes: "join",
      },
    ],
    insert: { auf: "U'", basic: "F' U' F" },
  },
  {
    id: "f2l-15",
    make: [
      {
        moves: "F' U F",
        says: "가짜 짝이 넣을 자리 바로 위에 있어요. F'로 자리를 올리면 코너 블럭은 앞-왼쪽 위로 비켜나고 엣지 블럭은 앞-왼쪽 자리에 숨어요. U로 코너 블럭을 뒤-왼쪽 위로 보내고 F로 엣지 블럭을 위-앞으로 되돌리면, 둘이 떨어진 채 붙이며 넣기 모양이 돼요.",
        makes: "join",
      },
    ],
    insert: { auf: "U2", basic: "R U R'" },
  },
  // 자리에 박힌 블럭 하나
  {
    id: "f2l-25",
    make: [
      {
        moves: "U' F' U F",
        says: "U'로 엣지 블럭을 위-뒤로 비켜 둬요. F'로 코너 블럭을 앞-오른쪽 위로 꺼내고, U로 코너 블럭이 앞-왼쪽 위로 가는 사이 엣지 블럭이 위-오른쪽으로 와요. F로 코너 블럭을 앞-오른쪽 위로 되돌리면 둘이 붙은 짝이 돼요.",
        makes: "pair",
      },
    ],
    insert: { auf: "", basic: "U R U' R'" },
  },
  {
    id: "f2l-27",
    make: [
      {
        moves: "R U' R'",
        says: "R로 코너 블럭을 앞-오른쪽 위로 꺼내면 엣지 블럭은 뒤-오른쪽 자리에 숨어요. U'로 코너 블럭을 뒤-오른쪽 위로 옮기고 R'를 치면, 코너 블럭은 앞-오른쪽 위로, 엣지 블럭은 위-오른쪽으로 돌아와 붙은 짝이 돼요.",
        makes: "pair",
      },
    ],
    insert: { auf: "", basic: "U R U' R'" },
  },
  {
    id: "f2l-29",
    make: [
      {
        moves: "R U' R'",
        says: "R로 코너 블럭을 앞-오른쪽 위로 꺼내요. U'로 코너 블럭은 뒤-오른쪽 위로, 엣지 블럭은 위-왼쪽으로 옮긴 뒤, R'로 코너 블럭을 앞-오른쪽 위로 되돌리면 붙이며 넣기 모양이 돼요.",
        makes: "join",
      },
    ],
    insert: { auf: "", basic: "F' U' F" },
  },
  {
    id: "f2l-30",
    make: [
      {
        moves: "R U R'",
        says: "R로 코너 블럭을 앞-오른쪽 위로 꺼내면 엣지 블럭은 뒤-오른쪽 자리에 숨어요. U로 코너 블럭을 앞-왼쪽 위로 옮기고 R'로 엣지 블럭을 위-오른쪽으로 되돌리면, 둘이 떨어진 채 붙이며 넣기 모양이 돼요.",
        makes: "join",
      },
    ],
    insert: { auf: "U'", basic: "R U R'" },
  },
  {
    id: "f2l-31",
    make: [
      {
        moves: "U R U2 R'",
        says: "U로 코너 블럭을 앞-왼쪽 위로 비켜 두고 R로 엣지 블럭을 위-오른쪽으로 꺼내요. U2로 엣지 블럭은 위-왼쪽으로, 코너 블럭은 뒤-오른쪽 위로 보낸 뒤 R'를 치면, 코너 블럭이 앞-오른쪽 위로 오며 흰색이 앞을 봐요. 붙이며 넣기 모양이에요.",
        makes: "join",
      },
    ],
    insert: { auf: "", basic: "F' U' F" },
  },
  {
    id: "f2l-32",
    make: [
      {
        moves: "R U R' U'",
        says: `흰색이 위인 코너 블럭은 자리에 넣었다 꺼내며 흰색을 옆으로 돌려요. R U R'로 코너 블럭을 넣을 자리에 내리면(흰색은 오른쪽을 봐요) 엣지 블럭은 위-앞으로 나와요. U'로 엣지 블럭을 위-오른쪽으로 옮기면 이 강에서 본 「${captionOfCase("f2l-30")}」 모양이에요.`,
        makes: "f2l-30",
      },
      {
        moves: "R U R'",
        says: "그 모양의 풀이 그대로예요. 코너 블럭을 꺼내며 엣지 블럭을 비켜 두면 붙이며 넣기 모양이 돼요.",
        makes: "join",
      },
    ],
    insert: { auf: "U'", basic: "R U R'" },
  },
  {
    id: "f2l-33",
    make: [
      {
        moves: "U' R U' R'",
        says: "U'로 코너 블럭을 뒤-오른쪽 위로 비켜 둬요. R로 엣지 블럭을 위-오른쪽으로 꺼내면서 코너 블럭을 뒤-오른쪽 자리에 숨기고, U'로 엣지 블럭을 위-뒤로 옮긴 뒤, R'로 코너 블럭을 꺼내면 붙은 짝이 돼요.",
        makes: "pair",
      },
    ],
    insert: { auf: "U", basic: "U R U' R'" },
  },
  {
    id: "f2l-35",
    make: [
      {
        moves: "U2 R U' R'",
        says: "U2로 코너 블럭을 뒤-왼쪽 위로 비켜 두고 R로 엣지 블럭을 위-오른쪽으로 꺼내요. U'로 엣지 블럭은 위-뒤로, 코너 블럭은 앞-왼쪽 위로 옮긴 뒤 R'로 자리를 되돌리면 붙이며 넣기 모양이 돼요.",
        makes: "join",
      },
    ],
    insert: { auf: "U'", basic: "F' U' F" },
  },
  // 흰색이 위인 코너 블럭
  {
    id: "f2l-17",
    make: [
      {
        moves: "R U2 R'",
        says: "R을 치면 코너 블럭은 뒤-오른쪽 위로 비켜나고 엣지 블럭은 뒤-오른쪽 자리에 숨어요. U2로 코너 블럭을 앞-왼쪽 위로 보낸 뒤 R'로 엣지 블럭을 되돌리면, 코너 블럭의 흰색이 앞을 보고 둘이 떨어진 채 붙이며 넣기 모양이 돼요.",
        makes: "join",
      },
    ],
    insert: { auf: "U'", basic: "R U R'" },
  },
  {
    id: "f2l-19",
    make: [
      {
        moves: "U R U2 R'",
        says: "U로 코너 블럭을 앞-왼쪽 위로 비켜 두면 엣지 블럭은 위-오른쪽으로 가요. R로 엣지 블럭을 뒤-오른쪽 자리에 숨기고, U2로 코너 블럭을 뒤-오른쪽 위로 보낸 뒤 R'를 치면, 코너 블럭이 앞-오른쪽 위로 오며 흰색이 앞을 보고 엣지 블럭과 붙은 짝이 돼요.",
        makes: "pair",
      },
    ],
    insert: { auf: "", basic: "U R U' R'" },
  },
  {
    id: "f2l-21",
    make: [
      {
        moves: "U2 R U R'",
        says: "U2로 코너 블럭을 뒤-왼쪽 위로 비켜 두면 엣지 블럭은 위-오른쪽으로 가요. R로 엣지 블럭을 숨기고, U로 코너 블럭을 뒤-오른쪽 위로 옮긴 뒤 R'를 치면 붙은 짝이 돼요.",
        makes: "pair",
      },
    ],
    insert: { auf: "", basic: "U R U' R'" },
  },
  {
    id: "f2l-23",
    make: [
      {
        moves: "R U R' U2",
        says: `엣지 블럭이 코너 블럭 옆에 가짜 짝으로 붙어 있으면 코너 블럭을 먼저 자리에 넣어요. R U R'로 코너 블럭을 넣을 자리에 내리면(흰색은 오른쪽을 봐요) 엣지 블럭은 위-왼쪽으로 가요. U2로 엣지 블럭을 위-오른쪽으로 옮기면 「자리에 박힌 블럭 하나」 강에서 본 「${captionOfCase("f2l-30")}」 모양이에요.`,
        makes: "f2l-30",
      },
      {
        moves: "R U R'",
        says: "그 모양의 풀이 그대로예요. 코너 블럭을 꺼내며 엣지 블럭을 비켜 두면 붙이며 넣기 모양이 돼요.",
        makes: "join",
      },
    ],
    insert: { auf: "U'", basic: "R U R'" },
  },
  // 자리에 박힌 두 블럭: 함께 꺼내면 앞 강에서 본 모양
  {
    id: "f2l-37",
    make: [
      {
        moves: "R U R'",
        says: `R U R'로 둘을 함께 꺼내면 앞-왼쪽 위에서 가짜 짝이 돼요. 앞-오른쪽 위로 옮겨 놓고 보면 「흰색이 옆인 코너 블럭」 강에서 본 「${captionOfCase("f2l-11")}」 모양과 같아요.`,
        makes: "f2l-11",
      },
      {
        moves: "U2 R U2 R'",
        says: "그 모양 풀이는 U'로 짝째 뒤-오른쪽 위로 비켜 두는 데서 시작해요. 짝이 지금 앞-왼쪽 위라 U2 한 번으로 뒤-오른쪽 위에 보내요. 그다음은 그 풀이와 같아요. R로 코너 블럭만 숨긴 사이 U2로 엣지 블럭을 위-앞으로 보낸 뒤, R'로 꺼내면 둘이 떨어진 채 붙이며 넣기 모양이 돼요.",
        makes: "join",
      },
    ],
    insert: { auf: "U", basic: "F' U' F" },
  },
  {
    id: "f2l-38",
    make: [
      {
        moves: "R U R' U'",
        says: `R U R'로 둘을 함께 꺼내면 코너 블럭의 흰색이 위를 봐요. U'로 코너 블럭은 앞-오른쪽 위로, 엣지 블럭은 위-오른쪽으로 옮기면 「흰색이 위인 코너 블럭」 강에서 본 「${captionOfCase("f2l-17")}」 모양이에요.`,
        makes: "f2l-17",
      },
      {
        moves: "R U2 R'",
        says: "그 모양의 풀이 그대로예요. 엣지 블럭을 비켜 둔 사이 코너 블럭을 옮기면 흰색이 앞을 보고 붙이며 넣기 모양이 돼요.",
        makes: "join",
      },
    ],
    insert: { auf: "U'", basic: "R U R'" },
  },
  {
    id: "f2l-40",
    make: [
      {
        moves: "F' U F",
        says: `F' U F로 둘을 함께 꺼내면 코너 블럭은 흰색이 위를 보며 앞-오른쪽 위에, 엣지 블럭은 위-왼쪽에 와요. 「흰색이 위인 코너 블럭」 강에서 본 「${captionOfCase("f2l-21")}」 모양이에요.`,
        makes: "f2l-21",
      },
      {
        moves: "U2 R U R'",
        says: "그 모양의 풀이 그대로예요. 엣지 블럭을 숨긴 사이 코너 블럭을 옮기면 붙은 짝이 돼요.",
        makes: "pair",
      },
    ],
    insert: { auf: "", basic: "U R U' R'" },
  },
];

/** 해 보기로 가르치는 경우: 앞 시연 경우의 좌우를 뒤바꾼 것(뒤바꾼 풀이가 그대로 맞는다, 시험이 본다) */
const MIRRORED: Record<string, string> = {
  "f2l-6": "f2l-5",
  "f2l-8": "f2l-7",
  "f2l-10": "f2l-9",
  "f2l-12": "f2l-11",
  "f2l-14": "f2l-13",
  "f2l-16": "f2l-15",
  "f2l-26": "f2l-25",
  "f2l-28": "f2l-27",
  "f2l-34": "f2l-33",
  "f2l-36": "f2l-35",
  "f2l-18": "f2l-17",
  "f2l-20": "f2l-19",
  "f2l-22": "f2l-21",
  "f2l-24": "f2l-23",
  "f2l-39": "f2l-38",
  "f2l-41": "f2l-40",
};

/** 시연 뒤 같은 경우를 좌우를 뒤바꾼 풀이로 다시 해 보는 경우(뒤바꾼 모양이 같은 경우인 것) */
export const SELF_MIRRORED = ["f2l-31", "f2l-32", "f2l-37"] as const;

export interface F2lTeachCase {
  id: string;
  group: F2lGroupKey;
  /** 상황(공식 연습과 같은 시작 모양): 맞춘 큐브(흰 면 위)에 칠 수 */
  setup: string;
  /** 풀이 덩어리(마지막이 넣기). 해 보기 경우는 시연 경우를 뒤바꾼 수만 두고 글은 비운다 */
  chunks: TeachChunk[];
  /** 시연 경우면 null, 해 보기 경우면 뒤바꾼 시연 경우 */
  mirrorOf: string | null;
}

export const f2lSolution = (c: Pick<F2lTeachCase, "chunks">): string =>
  c.chunks.map((x) => x.moves).join(" ");

function demoCase(d: DemoSpec): F2lTeachCase {
  const base = F2L_CASES.find((c) => c.id === d.id);
  if (!base) throw new Error(`F2L 경우 없음: ${d.id}`);
  return {
    id: d.id,
    group: f2lGroupOf(d.id).key,
    setup: setupFor(base.algs[0] as string, "z2"),
    chunks: [
      ...d.make,
      {
        moves: insertMoves(d.insert.auf, d.insert.basic),
        says: insertSays(d.insert.auf, d.insert.basic),
      },
    ],
    mirrorOf: null,
  };
}

const BASIC_CASES: F2lTeachCase[] = BASIC_INSERTS.map((b) => {
  const base = F2L_CASES.find((c) => c.algs[0] === b.alg);
  if (!base) throw new Error(`기본 넣기 경우 없음: ${b.alg}`);
  return {
    id: base.id,
    group: "f2l-basic",
    setup: setupFor(b.alg, "z2"),
    chunks: [{ moves: b.alg, says: `기본 넣기 ${copula(`「${b.name}」`)}.` }],
    mirrorOf: null,
  };
});

const DEMO_CASES = DEMOS.map(demoCase);

const MIRROR_CASES: F2lTeachCase[] = Object.entries(MIRRORED).map(
  ([id, from]) => {
    const src = DEMO_CASES.find((c) => c.id === from);
    const base = F2L_CASES.find((c) => c.id === id);
    if (!src || !base) throw new Error(`뒤바꿀 경우 없음: ${id}`);
    return {
      id,
      group: f2lGroupOf(id).key,
      setup: setupFor(base.algs[0] as string, "z2"),
      chunks: src.chunks.map((x) => ({
        moves: mirrorAlg(x.moves),
        says: "",
      })),
      mirrorOf: from,
    };
  },
);

/** 41가지 모두(F2L_CASES 차례) */
export const F2L_TEACH: readonly F2lTeachCase[] = F2L_CASES.map((c) => {
  const t = [...BASIC_CASES, ...DEMO_CASES, ...MIRROR_CASES].find(
    (x) => x.id === c.id,
  );
  if (!t) throw new Error(`가르치지 않는 F2L 경우: ${c.id}`);
  return t;
});

export const f2lTeach = (id: string): F2lTeachCase => {
  const t = F2L_TEACH.find((x) => x.id === id);
  if (!t) throw new Error(`F2L 경우 없음: ${id}`);
  return t;
};

/** 시연 차례(갈래 안): 강이 이 차례로 쪽을 만든다 */
export const demoOrder = (group: F2lGroupKey): string[] =>
  DEMOS.map((d) => d.id).filter((id) => f2lGroupOf(id).key === group);

/** 시연 경우를 좌우 뒤바꾼 해 보기 경우(없으면 null) */
export const mirrorPartner = (id: string): string | null =>
  Object.entries(MIRRORED).find(([, from]) => from === id)?.[0] ?? null;

// ── 표 글 ─────────────────────────────────────────────

/** 할 일 한 줄(표): 모양을 만드는 수와 넣는 수 */
export function f2lAction(c: F2lTeachCase): string {
  const last = c.chunks.at(-1)?.moves ?? "";
  if (c.chunks.length === 1) return `${ro(last)} 넣어요.`;
  const make = c.chunks
    .slice(0, -1)
    .map((x) => x.moves)
    .join(" ");
  return `${ro(make)} 모양을 만들고 ${ro(last)} 넣어요.`;
}

// ── 출처 ─────────────────────────────────────────────

/**
 * 출처 공식 41가지: https://solvethecube.com/algorithms 「F2L」 표(2026-12-14 열어 옮김, 괄호는 뺐다)의 번호와 공식, 그리고
 * 그 공식이 푸는 이 사이트 경우 id(공식 연습 자료 algs-f2l.ts의 번호는 이 표 번호와 다르다). 시험이 공식마다 그 경우를
 * 푸는지 엔진으로 본다. 강의 풀이가 이 공식과 같으면 `same`(앞 윗면 돌리기만 다른 것 포함)
 */
export const F2L_SOURCE: readonly {
  no: number;
  alg: string;
  id: string;
  same: boolean;
}[] = [
  { no: 1, alg: "R U R'", id: "f2l-4", same: true },
  { no: 2, alg: "F' U' F", id: "f2l-3", same: true },
  { no: 3, alg: "U R U' R'", id: "f2l-1", same: true },
  { no: 4, alg: "U' F' U F", id: "f2l-2", same: true },
  { no: 5, alg: "U' R U' R' U R U R'", id: "f2l-14", same: true },
  { no: 6, alg: "U F' U F U' F' U' F", id: "f2l-13", same: true },
  { no: 7, alg: "U' R U R' U R U R'", id: "f2l-10", same: true },
  { no: 8, alg: "U F' U' F U' F' U' F", id: "f2l-9", same: true },
  { no: 9, alg: "d R' U2 R d' R U R'", id: "f2l-12", same: false },
  { no: 10, alg: "U' R U2 R' d R' U' R", id: "f2l-11", same: false },
  { no: 11, alg: "R U' R' U d R' U' R", id: "f2l-16", same: false },
  { no: 12, alg: "F' U F U' d' F U F'", id: "f2l-15", same: false },
  { no: 13, alg: "U F' U2 F U F' U2 F", id: "f2l-8", same: false },
  { no: 14, alg: "U' R U2 R' U' R U2 R'", id: "f2l-7", same: false },
  { no: 15, alg: "U F' U' F U F' U2 F", id: "f2l-6", same: false },
  { no: 16, alg: "U' R U R' U' R U2 R'", id: "f2l-5", same: false },
  { no: 17, alg: "R U2 R' U' R U R'", id: "f2l-17", same: true },
  { no: 18, alg: "F' U2 F U F' U' F", id: "f2l-18", same: true },
  { no: 19, alg: "U R U2 R' U R U' R'", id: "f2l-19", same: true },
  { no: 20, alg: "U' F' U2 F U' F' U F", id: "f2l-20", same: true },
  { no: 21, alg: "U2 R U R' U R U' R'", id: "f2l-21", same: true },
  { no: 22, alg: "U2 F' U' F U' F' U F", id: "f2l-22", same: true },
  { no: 23, alg: "R U R' U' U' R U R' U' R U R'", id: "f2l-23", same: true },
  {
    no: 24,
    alg: "y' R' U' R U U R' U' R U R' U' R",
    id: "f2l-24",
    same: false,
  },
  { no: 25, alg: "U F' U F U F' U2 F", id: "f2l-34", same: false },
  { no: 26, alg: "U' R U' R' U' R U2 R'", id: "f2l-33", same: false },
  { no: 27, alg: "U F' U' F d' F U F'", id: "f2l-36", same: false },
  { no: 28, alg: "U' R U R' d R' U' R", id: "f2l-35", same: false },
  { no: 29, alg: "R U' R' d R' U R", id: "f2l-31", same: false },
  { no: 30, alg: "R U R' U' R U R' U' R U R'", id: "f2l-32", same: true },
  { no: 31, alg: "U R U' R' U' F' U F", id: "f2l-26", same: true },
  { no: 32, alg: "U' F' U F U R U' R'", id: "f2l-25", same: true },
  { no: 33, alg: "F' U F U' F' U F", id: "f2l-28", same: true },
  { no: 34, alg: "R U' R' U R U' R'", id: "f2l-27", same: true },
  { no: 35, alg: "R U R' U' R U R'", id: "f2l-30", same: true },
  { no: 36, alg: "F' U' F U F' U' F", id: "f2l-29", same: false },
  { no: 37, alg: "R U' R' U R U2 R' U R U' R'", id: "f2l-39", same: false },
  { no: 38, alg: "R U' R' U' R U R' U' R U2 R'", id: "f2l-38", same: false },
  {
    no: 39,
    alg: "R U R' U' R U' R' U d R' U' R",
    id: "f2l-41",
    same: false,
  },
  {
    no: 40,
    alg: "R U' R' d R' U' R U' R' U' R",
    id: "f2l-40",
    same: false,
  },
  { no: 41, alg: "R U' R' d R' U2 R U R' U2 R", id: "f2l-37", same: false },
];

/** 상황의 시작 상태 */
export const f2lStart = (c: Pick<F2lTeachCase, "setup">): PuzzleState =>
  play3(solvedCube(3), c.setup);

export { AUFS };
