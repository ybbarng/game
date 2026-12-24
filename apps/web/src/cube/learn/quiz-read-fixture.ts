// 배우기 문제의 그림에서 색·자리·모양을 읽는 도구와 「맞았다」의 뜻(목표). 문제별 표(quiz-answers-*-fixture.ts)가 쓴다.
import {
  applyMoves,
  isSolved,
  OPPOSITE_FACE,
  solvedCube,
} from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";

import { caseSetupMoves } from "../practice/turn-back";
import { TWO_LOOK_OLL, TWO_LOOK_PLL } from "./algs-2look";
import { OLL_CASES } from "./algs-oll";
import { PLL_CASES } from "./algs-pll";
import { centersSolved, placedTopCorners, unpairedEdgeLines } from "./judge";
import { permName } from "./lessons-cfop-pll";
import { ollName } from "./ll1-cases";
import { invertAlg } from "./notation";
import { FACE, type Look, look, type Quiz, turn } from "./quiz-fixture";
import type { AlgCase } from "./types";
import { badEdges, pieceAt, pieceSolved } from "./zz-path";

export const [W, R, G, Y, O, B] = [0, 1, 2, 3, 4, 5];
export const COLOR = ["흰", "빨강", "초록", "노랑", "주황", "파랑"];
export const SIDES = ["F", "R", "B", "L"] as const;
export const WAY: Record<string, string> = {
  U: "위",
  D: "아래",
  F: "앞",
  B: "뒤",
  R: "오른쪽",
  L: "왼쪽",
};
export const COUNT = ["하나도 없음", "하나", "둘", "셋", "넷"];
export const TIMES = ["", "한", "두", "세", "네", "다섯", "여섯"];
export const AUF = ["", "U", "U2", "U'"];
export const HOLDS = ["", "y", "y2", "y'"];
export const times = (n: number) => `${TIMES[n]} 번`;
export const back = invertAlg;

// ── 표의 꼴 ──────────────────────────────────────────

export type Says = (p: Look) => string[];
/** 강 id, 물음의 일부, 그림에서 읽은 답, 물음이 말한 상황(물음에 이 글이 그대로 있어야 한다) */
export type Read = [
  string,
  string,
  (p: Look, q: Quiz) => string | string[],
  Says?,
];
/** 보기가 뜻하는 수(여럿이면 하나라도 되면 된다). 쥐는 법처럼 그림을 봐야 정해지는 것은 함수 */
type Moves = string | string[] | ((p: Look) => string[]);
export interface Try {
  lesson: string;
  text: string;
  goal: (p: Look, start: Look) => boolean;
  /** 보기 속 공식 이름 → 수 */
  names?: Record<string, string>;
  /** 「두 번」만 적힌 보기의 공식 */
  base?: string;
  /** 보기 → 그 보기가 뜻하는 수. 빈 글("")은 「그대로 둔다·건너뛴다」처럼 정말 아무 수도 치지 않는 보기만 */
  moves?: Record<string, Moves>;
  /** 정해진 수가 없어 쳐 보지 못하는 틀린 보기 → 답이 아닌 까닭. 큐브로 확인하지 않은 것이다 */
  untried?: Record<string, string>;
  /** 「가장 적은 수로」를 묻는 문제: 보기가 모두 목표에 닿고, 정답의 수가 가장 적다 */
  fewest?: true;
  /** 보기 뒤에 이어 칠 수(「무엇부터」를 묻는 문제) */
  rest?: string;
  says?: Says;
}
export interface QuizTable {
  /** 그림(또는 맞춘 큐브에 공식을 친 모습)에서 답을 읽는다 */
  read: Read[];
  /** 단계·공식 목록에서 답을 읽는다. 큐브로 다시 구하는 것은 아니다 */
  data: Read[];
  /** 칠 수 있는 보기를 그림에 쳐 보고, 목표에 닿는 보기가 정답 하나뿐인지 본다(`untried`는 치지 않고, `fewest`는 수를 센다) */
  tries: Try[];
  /** 정답과 따로, 물음이 말한 상황을 그림에서 읽어 견준다 */
  situation: [lesson: string, text: string, says: Says][];
}

export const when = (ok: boolean, text: string) => [
  ok ? text : `그림이 다르다: ${text}`,
];

// ── 자리와 색 ──────────────────────────────────────────

/** 자리 이름(면 글자 묶음 → 「위-앞」·「앞-오른쪽 위」) */
export function placeName(slot: string): string {
  const has = (f: string) => slot.includes(f);
  const side = [
    has("F") ? "앞" : has("B") ? "뒤" : "",
    has("R") ? "오른쪽" : has("L") ? "왼쪽" : "",
  ].filter(Boolean);
  const level = has("U") ? "위" : has("D") ? "아래" : "";
  if (slot.length === 3) return `${side.join("-")} ${level}`;
  return [level, ...side].filter(Boolean).join("-");
}
export const layerName = (slot: string) =>
  slot.includes("U") ? "위 층" : slot.includes("D") ? "아래 층" : "가운데 층";

export const place = (p: Look, piece: number[]) =>
  placeName(pieceAt(p.state, piece).slot);
/** 그 조각의 첫 색 스티커가 보는 쪽 */
export const facing = (p: Look, piece: number[]) =>
  WAY[pieceAt(p.state, piece).ref] as string;
/** 그 조각이 이 자리에 오게 큐브를 돌려 쥐고 치는 수. 그렇게 쥘 수 없으면 없다 */
export const held = (p: Look, piece: number[], slot: string, alg: string) =>
  HOLDS.filter(
    (y) =>
      [...pieceAt(turn(3, p.state, y), piece).slot].sort().join() ===
      [...slot].sort().join(),
  ).map((y) => `${y} ${alg}`);

export const XZ: Record<string, [number, number]> = {
  F: [0, 1],
  R: [1, 0],
  B: [0, -1],
  L: [-1, 0],
};
/** 가장 바깥 층의 좌표(3×3은 1, 2×2는 0.5) */
export const rim = (p: Look) => (p.size - 1) / 2;
export const centerOf = (p: Look, f: string) => p.at(f, 0, 0, 0);

/** 옆면 윗줄의 색(마주 보고 왼쪽부터) */
export function row(p: Look, f: (typeof SIDES)[number]): number[] {
  const e = rim(p);
  const along = Array.from({ length: p.size }, (_, i) => i - e);
  const order = f === "F" || f === "L" ? along : [...along].reverse();
  return order.map((v) =>
    f === "F" || f === "B" ? p.at(f, v, e, 0) : p.at(f, 0, e, v),
  );
}
/** 윗줄 양 끝이 같은 색인 옆면(노란색끼리는 세지 않는다) */
export const headlights = (p: Look) =>
  SIDES.filter((f) => {
    const line = row(p, f);
    return line[0] !== Y && line[0] === line.at(-1);
  });
export const lightCount = (p: Look) =>
  ["하나도 없음", "한 면", "두 면", "세 면", "네 면"][
    headlights(p).length
  ] as string;

// ── 마지막 층 ──────────────────────────────────────────

/** 노란색이 위를 보는 위 층 엣지 블럭의 쪽 */
export const yellowUp = (p: Look) =>
  SIDES.filter((f) => {
    const [x, z] = XZ[f] as [number, number];
    return p.at("U", x, 0, z) === Y;
  });
export const CORNERS = ["FL", "FR", "BL", "BR"] as const;
/** 노란색이 위를 보는 위 층 코너 블럭의 자리 */
export const yellowCorners = (p: Look) =>
  CORNERS.filter((c) => {
    const e = rim(p);
    return p.at("U", c[1] === "R" ? e : -e, 0, c[0] === "F" ? e : -e) === Y;
  });
/** 코너 자리 이름(「앞-오른쪽」) */
export const cornerName = (c: string) => placeName(`${c}U`).replace(/ 위$/, "");
/** 노란 면이 위일 때 앞-오른쪽 위에 든 노란 코너 블럭의 쪽 */
export const yellowFR = (p: Look) =>
  WAY[["U", "F", "R"].find((f) => p.at(f, 1, 1, 1) === Y) as string] as string;

export const OPPOSITE: Record<string, string> = Object.fromEntries(
  [...FACE].map((f, i) => [
    f,
    FACE[(OPPOSITE_FACE as readonly number[])[i] as number] as string,
  ]),
);
export const adjacent = (faces: readonly string[]) =>
  faces.length === 2 && OPPOSITE[faces[0] as string] !== faces[1];

export function shape(p: Look): string {
  const up = yellowUp(p);
  if (up.length === 0) return "점";
  if (up.length === 4) return "십자";
  return adjacent(up) ? "ㄱ자" : "일자";
}

const AND: Record<string, string> = {
  F: "앞과",
  R: "오른쪽과",
  B: "뒤와",
  L: "왼쪽과",
};
/** 「앞과 오른쪽」(어느 쪽을 먼저 말해도 된다) */
export const pairNames = ([a, b]: readonly string[]) => [
  `${AND[a as string]} ${WAY[b as string]}`,
  `${AND[b as string]} ${WAY[a as string]}`,
];

/** 제자리인 위 층 엣지 블럭의 쪽 */
export const solvedEdges = (p: Look) =>
  SIDES.filter((f) => pieceSolved(p.state, [Y, centerOf(p, f)]));
export const placedCorners = (p: Look) => placedTopCorners(p.size, p.state);
/** 윗면을 0~3번 돌렸을 때마다 센 수 */
export const byTop = (p: Look, count: (p: Look) => number) =>
  AUF.map((a) => count(look(p.size, turn(p.size, p.state, a))));
/** 세어서 이 수가 되는 윗면 돌리기 */
export const topTurns = (p: Look, count: (p: Look) => number, n: number) =>
  AUF.filter((_, i) => byTop(p, count)[i] === n);
export const edgesIn = (p: Look) => solvedEdges(p).length;

/** 위 층 코너 자리에 든 조각이 갈 곳 */
export function homeOfCorner(p: Look, slot: "FL" | "FR"): string {
  const x = slot === "FR" ? 1 : -1;
  const colors = [
    p.at("U", x, 0, 1),
    p.at("F", x, 1, 0),
    p.at(slot[1] as string, 0, 1, 1),
  ];
  const faces = colors.map((c) =>
    [...FACE].find((f) => centerOf(p, f) === c),
  ) as string[];
  return placeName(faces.join(""));
}

/** 위 층에서 노란 스티커가 있는 자리(윗면과 옆면 윗줄) */
const yellows = (p: Look, onlyCorners: boolean) => {
  const mids = SIDES.map((f) => row(p, f)[1] === Y);
  const corners = SIDES.flatMap((f) => [
    row(p, f)[0] === Y,
    row(p, f)[2] === Y,
  ]);
  return (onlyCorners ? corners : [...mids, ...corners, ...yellowUp(p)]).join();
};
/** 노란 스티커 자리가 같은 상황(윗면을 돌려 같아도 된다) */
export function sameShape(
  p: Look,
  cases: readonly AlgCase[],
  onlyCorners = false,
): AlgCase {
  const want = AUF.map((a) =>
    yellows(look(3, turn(3, p.state, a)), onlyCorners),
  );
  const found = cases.find((c) =>
    want.includes(
      yellows(
        look(
          3,
          applyMoves(3, turn(3, solvedCube(3), "z2"), caseSetupMoves(3, c)),
        ),
        onlyCorners,
      ),
    ),
  );
  if (!found) throw new Error("같은 모양이 없다");
  return found;
}
export const ollNameOf = (p: Look) => ollName(sameShape(p, OLL_CASES).id);
/** 공식을 치면(윗면은 어떻게 돌려도 된다) 다 맞는 PLL */
export function pllOf(p: Look): AlgCase {
  const found = PLL_CASES.find((c) =>
    AUF.some((a) =>
      solvedAnyTop(look(3, turn(3, p.state, `${a} ${c.algs[0]}`))),
    ),
  );
  if (!found) throw new Error("PLL이 아니다");
  return found;
}
export const pllNameOf = (p: Look) => permName(pllOf(p).id);
export const twoLook = (id: string) =>
  [...TWO_LOOK_OLL, ...TWO_LOOK_PLL].find((c) => c.id === id)
    ?.algs[0] as string;

// ── 목표 ──────────────────────────────────────────

export const solved = (p: Look) => isSolved(p.size, p.state);
export const solvedAnyTop = (p: Look) =>
  AUF.some((a) => isSolved(p.size, turn(p.size, p.state, a)));
export const pieces = (p: Look, list: number[][]) =>
  list.every((c) => pieceSolved(p.state, c));
export const SIDE_COLORS = [G, R, B, O];
export const cross = (p: Look) =>
  pieces(
    p,
    SIDE_COLORS.map((c) => [W, c]),
  );
/** 이웃한 옆면 두 색(가운데 층 엣지 블럭 넷) */
export const NEXT = [
  [G, R],
  [R, B],
  [B, O],
  [O, G],
];
/** 아래 두 층 */
export const twoLayers = (p: Look) =>
  cross(p) &&
  pieces(p, NEXT) &&
  pieces(
    p,
    NEXT.map((e) => [W, ...e]),
  );
export const yellowCross = (p: Look) => shape(p) === "십자";
export const yellowFace = (p: Look) =>
  yellowCross(p) && yellowCorners(p).length === 4;
export const topEdges = (p: Look) => edgesIn(p) === 4;
export const topCorners = (p: Look) => placedCorners(p) === 4;
export const topCornersAnyTop = (p: Look) => headlights(p).length === 4;
export const goodEdges = (p: Look) => badEdges(p.state).length === 0;
export const paired = (p: Look) =>
  centersSolved(p.size, p.state) && unpairedEdgeLines(p.size, p.state) === 0;
/** 그 조각들이 모두 위 층에 있다 */
export const inTop =
  (...list: number[][]) =>
  (p: Look) =>
    list.every((c) => pieceAt(p.state, c).slot.includes("U"));
/** 앞 상황과 그 자리들의 색이 같다 */
export const sameAt = (
  p: Look,
  start: Look,
  where: (at: readonly number[]) => boolean,
) =>
  p.topo.stickers.every(
    (s, i) => !where(s.position) || p.colors[i] === start.colors[i],
  );

/** 공식들을(사이에 윗면은 마음대로 돌려) 가장 적게 몇 번 치면 목표에 닿나 */
export function fewest(
  p: Look,
  algs: string[],
  goal: (p: Look) => boolean,
): number {
  let now = [p.state];
  for (let k = 0; k <= 3; k++) {
    if (now.some((s) => goal(look(p.size, s)))) return k;
    now = now.flatMap((s) =>
      algs.flatMap((alg) =>
        AUF.flatMap((a) => AUF.map((b) => turn(p.size, s, `${a} ${alg} ${b}`))),
      ),
    );
    now = [
      ...new Map<string, PuzzleState>(
        now.map((s) => [JSON.stringify(s), s]),
      ).values(),
    ];
  }
  throw new Error("세 번 안에 안 된다");
}

/** 「○○만 돌려요」: 맞춘 큐브(흰 면 아래)에서 보기의 층을 차례로 돌려도 지킬 것이 그대로인 보기. 보기 첫머리 → 돌리는 층 */
export const keeping =
  (
    turns: Record<string, string>,
    keep: (p: Look, start: Look) => boolean,
    wanted = true,
  ) =>
  (_: Look, q: Quiz) => {
    const start = look(3, turn(3, solvedCube(3), "z2"));
    return q.choices.filter((c) => {
      const key = Object.keys(turns).find((k) => c.startsWith(k));
      if (!key) throw new Error(`돌리는 층을 못 읽었다: ${c}`);
      const after = look(3, turn(3, start.state, turns[key] as string));
      return keep(after, start) === wanted;
    });
  };
