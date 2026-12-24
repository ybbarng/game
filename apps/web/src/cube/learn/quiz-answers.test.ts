// 배우기 문제의 정답을 큐브로 다시 구해 `answer`가 가리키는 보기와 견준다(2026-12-24). 예전에는 정답 번호를 바꿔도 통과하는
// 문제가 많았다. 두 가지로 본다.
//
// - 읽기(READ): 그림에서 답(색·자리·모양·개수)을 읽어 그 글과 같은 보기가 정답인지
// - 쳐 보기(TRY): 보기마다 적힌 수를 그림에 쳐 보고, 목표에 닿는 보기가 정답 하나뿐인지
//
// `says`는 물음이 말한 상황을 그림에서 읽은 글이다. 물음에 그 글이 그대로 있어야 한다. 차례·까닭처럼 큐브로 구할 수 없는 답은
// 맨 아래 목록에 갈래와 함께 적는다. 새 문제는 어느 한쪽에 넣어야 통과한다.
import {
  applyMoves,
  cubeTopology,
  isSolved,
  OPPOSITE_FACE,
  solvedCube,
} from "@game/cube-engine";
import { describe, expect, it } from "vitest";

import { caseSetupMoves } from "../practice/turn-back";
import { TWO_LOOK_OLL, TWO_LOOK_PLL } from "./algs-2look";
import { EDGES_5X5 } from "./algs-big";
import { COLL_CASES, COLL_GROUPS } from "./algs-coll";
import { OLL_CASES, OLL_GROUPS } from "./algs-oll";
import { PLL_CASES } from "./algs-pll";
import * as beginner from "./beginner-path";
import { BLD_ALGS, BLD_CORNER_TARGETS, BLD_EDGE_TARGETS } from "./bld";
import { COLL_PICKS } from "./coll-picks";
import { LAST_SLOT } from "./corners-first-path";
import { LL_PICKS } from "./full-ll-picks";
import { centersSolved, placedTopCorners, unpairedEdgeLines } from "./judge";
import { T_PERM, Y_PERM } from "./lessons-222";
import { sendCorners, sendEdges } from "./lessons-bld";
import { permName } from "./lessons-cfop-pll";
import { zbllHeldSetup } from "./lessons-zz-zbll-steps";
import { zbllCatalog } from "./ll-cases";
import { ollName } from "./ll1-cases";
import { invertAlg } from "./notation";
import * as oneAlg from "./one-alg-path";
import { blockBasics, PETRUS_BASIC } from "./petrus-path";
import {
  FACE,
  type Look,
  look,
  pictureOf,
  QUIZZES,
  type Quiz,
  quizOf,
  turn,
  wing,
} from "./quiz-fixture";
import { STAGE_SPECS } from "./stage-map";
import * as twistFirst from "./twist-first-path";
import type { AlgCase } from "./types";
import { badEdges, pieceAt, pieceSolved } from "./zz-path";

const [W, R, G, Y, O, B] = [0, 1, 2, 3, 4, 5];
const COLOR = ["흰", "빨강", "초록", "노랑", "주황", "파랑"];
const SIDES = ["F", "R", "B", "L"] as const;
const WAY: Record<string, string> = {
  U: "위",
  D: "아래",
  F: "앞",
  B: "뒤",
  R: "오른쪽",
  L: "왼쪽",
};
const COUNT = ["하나도 없음", "하나", "둘", "셋", "넷"];
const TIMES = ["", "한", "두", "세", "네", "다섯", "여섯"];
const NUMBER = "없음 하나 둘 셋 넷 다섯 여섯 일곱 여덟 아홉 열".split(" ");
const AUF = ["", "U", "U2", "U'"];

// ── 읽기 도구 ──────────────────────────────────────────

/** 자리 이름(면 글자 묶음 → 「위-앞」·「앞-오른쪽 위」) */
function placeName(slot: string): string {
  const has = (f: string) => slot.includes(f);
  const side = [
    has("F") ? "앞" : has("B") ? "뒤" : "",
    has("R") ? "오른쪽" : has("L") ? "왼쪽" : "",
  ].filter(Boolean);
  const level = has("U") ? "위" : has("D") ? "아래" : "";
  if (slot.length === 3) return `${side.join("-")} ${level}`;
  return [level, ...side].filter(Boolean).join("-");
}
const layerName = (slot: string) =>
  slot.includes("U") ? "위 층" : slot.includes("D") ? "아래 층" : "가운데 층";

const place = (p: Look, piece: number[]) =>
  placeName(pieceAt(p.state, piece).slot);
/** 그 조각의 첫 색 스티커가 보는 쪽 */
const facing = (p: Look, piece: number[]) =>
  WAY[pieceAt(p.state, piece).ref] as string;

const XZ: Record<string, [number, number]> = {
  F: [0, 1],
  R: [1, 0],
  B: [0, -1],
  L: [-1, 0],
};
/** 가장 바깥 층의 좌표(3×3은 1, 2×2는 0.5) */
const rim = (p: Look) => (p.size - 1) / 2;

/** 옆면 윗줄의 색(마주 보고 왼쪽부터) */
function row(p: Look, f: (typeof SIDES)[number]): number[] {
  const e = rim(p);
  const along = Array.from({ length: p.size }, (_, i) => i - e);
  const order = f === "F" || f === "L" ? along : [...along].reverse();
  return order.map((v) =>
    f === "F" || f === "B" ? p.at(f, v, e, 0) : p.at(f, 0, e, v),
  );
}
/** 윗줄 양 끝이 같은 색인 옆면(노란색끼리는 세지 않는다) */
const headlights = (p: Look) =>
  SIDES.filter((f) => {
    const line = row(p, f);
    return line[0] !== Y && line[0] === line.at(-1);
  });

/** 노란색이 위를 보는 위 층 엣지 블럭의 쪽 */
const yellowUp = (p: Look) =>
  SIDES.filter((f) => {
    const [x, z] = XZ[f] as [number, number];
    return p.at("U", x, 0, z) === Y;
  });
const CORNERS = ["FL", "FR", "BL", "BR"] as const;
/** 노란색이 위를 보는 위 층 코너 블럭의 자리 */
const yellowCorners = (p: Look) =>
  CORNERS.filter((c) => {
    const e = rim(p);
    return p.at("U", c[1] === "R" ? e : -e, 0, c[0] === "F" ? e : -e) === Y;
  });
const adjacent = (faces: readonly string[]) =>
  faces.length === 2 && OPPOSITE[faces[0] as string] !== faces[1];
const OPPOSITE: Record<string, string> = Object.fromEntries(
  [...FACE].map((f, i) => [
    f,
    FACE[(OPPOSITE_FACE as readonly number[])[i] as number] as string,
  ]),
);

function shape(p: Look): string {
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
const pairNames = ([a, b]: readonly string[]) => [
  `${AND[a as string]} ${WAY[b as string]}`,
  `${AND[b as string]} ${WAY[a as string]}`,
];

const centerOf = (p: Look, f: string) => p.at(f, 0, 0, 0);
/** 제자리인 위 층 엣지 블럭의 쪽 */
const solvedEdges = (p: Look) =>
  SIDES.filter((f) => pieceSolved(p.state, [Y, centerOf(p, f)]));
const placedCorners = (p: Look) => placedTopCorners(3, p.state);

/** 위 층 코너 자리에 든 조각이 갈 곳 */
function homeOfCorner(p: Look, slot: "FL" | "FR"): string {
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

/** 「앞면 왼쪽 끝」·「오른쪽 면 앞쪽 끝」·「오른쪽 면 가운데」 스티커의 색 */
function namedSticker(p: Look, text: string): number {
  const m = text.match(
    /(앞면|뒷면|오른쪽 면|왼쪽 면) (?:(앞|뒤|왼|오른)쪽 끝|가운데)/,
  );
  if (!m) throw new Error(`스티커 이름이 아니다: ${text}`);
  const f = { 앞면: "F", 뒷면: "B", "오른쪽 면": "R", "왼쪽 면": "L" }[
    m[1] as string
  ] as (typeof SIDES)[number];
  const line = row(p, f);
  if (!m[2]) return line[1] as number;
  // 뒷면의 왼쪽·오른쪽은 앞에서 볼 때로 부른다(ZZ COLL 알아보기 강)
  const first = { F: "왼", B: "오른", R: "앞", L: "뒤" }[f];
  return (m[2] === first ? line[0] : line[2]) as number;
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
function sameShape(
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
const ollGroup = (p: Look) =>
  OLL_GROUPS[
    sameShape(p, OLL_CASES).group as keyof typeof OLL_GROUPS
  ] as string;
const collShape = (p: Look) =>
  COLL_GROUPS[sameShape(p, COLL_CASES, true).group as string] as string;
/** 공식을 치면(윗면은 어떻게 돌려도 된다) 다 맞는 PLL */
function pllOf(p: Look): AlgCase {
  const found = PLL_CASES.find((c) =>
    AUF.some((a) =>
      solvedAnyTop(look(3, turn(3, p.state, `${a} ${c.algs[0]}`))),
    ),
  );
  if (!found) throw new Error("PLL이 아니다");
  return found;
}

// ── 목표 ──────────────────────────────────────────

const solved = (p: Look) => isSolved(p.size, p.state);
const solvedAnyTop = (p: Look) =>
  AUF.some((a) => isSolved(p.size, turn(p.size, p.state, a)));
const pieces = (p: Look, list: number[][]) =>
  list.every((c) => pieceSolved(p.state, c));
const SIDE_COLORS = [G, R, B, O];
const cross = (p: Look) =>
  pieces(
    p,
    SIDE_COLORS.map((c) => [W, c]),
  );
const NEXT = [
  [G, R],
  [R, B],
  [B, O],
  [O, G],
];
/** 아래 두 층 */
const twoLayers = (p: Look) =>
  cross(p) &&
  pieces(p, NEXT) &&
  pieces(
    p,
    NEXT.map((e) => [W, ...e]),
  );
const yellowCross = (p: Look) => shape(p) === "십자";
const yellowFace = (p: Look) => yellowCross(p) && yellowCorners(p).length === 4;
const topEdges = (p: Look) => solvedEdges(p).length === 4;
const topCorners = (p: Look) => placedCorners(p) === 4;
const goodEdges = (p: Look) => badEdges(p.state).length === 0;
const paired = (p: Look) =>
  centersSolved(p.size, p.state) && unpairedEdgeLines(p.size, p.state) === 0;
/** 그 조각들이 모두 위 층에 있다 */
const inTop =
  (...list: number[][]) =>
  (p: Look) =>
    list.every((c) => pieceAt(p.state, c).slot.includes("U"));

/** 공식들을(사이에 윗면은 마음대로 돌려) 가장 적게 몇 번 치면 목표에 닿나 */
function fewest(p: Look, algs: string[], goal: (p: Look) => boolean): number {
  let now = [p.state];
  for (let k = 0; k <= 3; k++) {
    if (now.some((s) => goal(look(p.size, s)))) return k;
    now = now.flatMap((s) =>
      algs.flatMap((alg) =>
        AUF.flatMap((a) => AUF.map((b) => turn(p.size, s, `${a} ${alg} ${b}`))),
      ),
    );
    now = [...new Map(now.map((s) => [JSON.stringify(s), s])).values()];
  }
  throw new Error("세 번 안에 안 된다");
}

// ── 표 ──────────────────────────────────────────

type Says = (p: Look) => string[];
/** 강 id, 물음의 일부, 그림에서 읽은 답, 물음이 말한 상황 */
type Read = [string, string, (p: Look, q: Quiz) => string | string[], Says?];

const FR_WHITE = [W, G, R];
/** 노란 면이 위, 초록이 앞일 때 앞-오른쪽 위·앞-오른쪽의 색 */
const twist = (n: number) => `${TIMES[n]} 번`;
const back = invertAlg;

const READ: Read[] = [
  [
    "333-piece-moves",
    "흰-초록 엣지 블럭은 지금",
    (p) =>
      pieceSolved(p.state, [W, G])
        ? "제자리, 바른 방향"
        : place(p, [W, G]) === "위-앞"
          ? "제자리지만 뒤집혔어요"
          : "다른 자리",
  ],
  [
    "333-start",
    "뒤 센터 블럭은 무슨 색",
    (p) => `${COLOR[centerOf(p, "B")]}`.replace("파랑", "파란색"),
    (p) => [
      `${COLOR[centerOf(p, "U")]} 면이 위, ${COLOR[centerOf(p, "F")]} 면이 앞`,
    ],
  ],
  [
    "333-white-cross",
    "흰-초록 엣지 블럭은 어느 층",
    (p) => layerName(pieceAt(p.state, [W, G]).slot),
  ],
  [
    "333-white-cross",
    "이대로 F2를 치면",
    (p) => {
      const t = look(3, turn(3, p.state, "F2"));
      if (pieceSolved(t.state, [W, G]))
        return "흰색이 위를 보며 제자리에 들어가요";
      return place(t, [W, G]) === "위-앞"
        ? `제자리에 들어가지만 흰색이 ${facing(t, [W, G])}을 봐서 뒤집혀요`
        : `${place(t, [W, G])}로 가요`;
    },
  ],
  [
    "333-white-cross",
    "흰-빨강 엣지 블럭은 지금 무엇부터",
    (p) =>
      place(p, [W, R]).startsWith("위-")
        ? "위-앞에 오게 돌려 쥐고 F2로 아래 층에 내려요"
        : place(p, [W, R]).startsWith("아래-")
          ? "그 자리에서 R F' R'로 올려요"
          : "앞-오른쪽에 오게 돌려 쥐고 R' D' R로 내려요",
  ],
  [
    "333-first-corners-up",
    "지금 어느 층에",
    (p) => layerName(pieceAt(p.state, FR_WHITE).slot),
  ],
  [
    "333-first-corners-up",
    "끝까지 치면 흰 십자는",
    (p) => {
      const t = look(3, turn(3, p.state, beginner.TWIST));
      return cross(t) ? "그대로 돌아와요" : "흐트러진 채 남아요";
    },
  ],
  [
    "333-first-corners-up",
    "흰 십자가 흐트러졌어요",
    (p) =>
      !cross(p) && cross(look(3, turn(3, p.state, "R D")))
        ? "그대로 R D까지 끝내요"
        : "흐트러진 엣지 블럭부터 고쳐요",
  ],
  [
    "333-first-corners-up",
    "오른쪽 센터는 무슨 색",
    (p) => COLOR[centerOf(p, "R")] as string,
  ],
  [
    "333-second-layer",
    "지금 넣을 엣지 블럭은",
    (p) => {
      const left = NEXT.filter((e) => !pieceSolved(p.state, e));
      return left.some((e) => place(p, e).startsWith("위-"))
        ? "위 층"
        : "가운데 층에 잘못 들어가 있어요";
    },
  ],
  ["333-ll-cross", "넷 가운데 어느 모양", shape],
  ["333-tf-eo", "넷 가운데 어느 모양", shape],
  ["333-one-alg-eo", "넷 가운데 어느 모양", shape],
  [
    "333-2look-cross",
    "넷 가운데 어느 모양",
    (p) => shape(p).replace("일자", "가로줄"),
  ],
  [
    "333-ll-cross",
    "점에서 시작하면",
    (p) =>
      twist(
        fewest(
          p,
          [beginner.YELLOW_CROSS, beginner.YELLOW_CROSS_BACK],
          yellowCross,
        ),
      ),
    (p) => [shape(p)],
  ],
  [
    "333-ll-edges",
    "엣지 블럭 둘은 어디일까요",
    (p) => pairNames(solvedEdges(p)),
  ],
  [
    "333-ll-edges",
    "셋 가운데 어느 모양",
    (p) =>
      topEdges(p)
        ? "넷 다 제자리"
        : adjacent(solvedEdges(p))
          ? "제자리인 둘이 이웃"
          : "제자리인 둘이 마주 봄",
  ],
  [
    "333-ll-edges",
    "마주 보면 공식을 모두",
    (p) => twist(fewest(p, [beginner.EDGE_SWAP], topEdges)),
    (p) => (adjacent(solvedEdges(p)) ? ["이웃"] : ["마주 보면"]),
  ],
  [
    "333-ll-corner-place",
    "이 블럭은 제자리일까요",
    (p) =>
      homeOfCorner(p, "FR") === "앞-오른쪽 위" ? "네, 제자리예요" : "아니요",
    (p) => [`${place(p, [Y, G, O])}에 있는 것은 노랑-초록-주황 코너 블럭`],
  ],
  ["333-ll-corner-place", "제자리 코너 블럭은 몇 개", placedWord],
  [
    "333-ll-corner-place",
    "하나도 없어요. 어떻게",
    (p) => afterOne(p, beginner.CORNER_CYCLE, "지금 쥔 그대로"),
  ],
  [
    "333-tf-place",
    "제자리 코너 블럭이 없어요",
    (p) => afterOne(p, twistFirst.CORNER_A, "지금 쥔 그대로"),
  ],
  [
    "333-one-alg-place",
    "제자리 코너 블럭이 없어요",
    (p) => afterOne(p, oneAlg.CORNER_CYCLE, "지금 쥔 그대로"),
  ],
  [
    "333-ll-corner-twist",
    "노란색이 어느 쪽을",
    (p) => facing(p, [Y, G, O]),
    (p) => [place(p, [Y, G, O])],
  ],
  ["333-tf-cross", "지금 어디에", (p) => place(p, [W, G])],
  [
    "333-tf-corners",
    "흰색은 어느 쪽을",
    (p) => {
      expect(pieceAt(p.state, FR_WHITE).slot).toBe("DFR");
      return facing(p, FR_WHITE);
    },
  ],
  ["333-tf-second", "바로 아래 센터 색과 같을까요", sideMatches],
  ["333-one-alg-second", "바로 아래 센터 색과 같을까요", sideMatches],
  [
    "333-tf-eo",
    "일자에서 시작하면",
    (p) => twist(fewest(p, [twistFirst.EDGE_FLIP], yellowCross)),
    (p) => [shape(p)],
  ],
  [
    "333-tf-eo",
    "점에서 시작하면",
    (p) => twist(fewest(p, [twistFirst.EDGE_FLIP], yellowCross)),
    (p) => [shape(p)],
  ],
  [
    "333-one-alg-eo",
    "점에서 시작하면",
    (p) => twist(fewest(p, [oneAlg.EDGE_FLIP], yellowCross)),
    (p) => [shape(p)],
  ],
  ["333-tf-ep", "몇 개일까요", (p) => COUNT[solvedEdges(p).length] as string],
  [
    "333-tf-ep",
    "마주 보면 공식을 모두",
    (p) => twist(fewest(p, [twistFirst.EDGE_CYCLE], topEdges)),
    (p) => (adjacent(solvedEdges(p)) ? ["이웃"] : ["마주 보면"]),
  ],
  [
    "333-one-alg-ep",
    "몇 개일까요",
    (p) => COUNT[solvedEdges(p).length] as string,
  ],
  [
    "333-one-alg-ep",
    "어디에 있을까요",
    (p) => {
      expect(solvedEdges(p)).toHaveLength(1);
      return WAY[solvedEdges(p)[0] as string] as string;
    },
  ],
  [
    "333-tf-twist",
    "몇 개일까요",
    (p) =>
      ["하나도 없어요", "하나", "둘", "셋", "넷"][
        yellowCorners(p).length
      ] as string,
  ],
  [
    "333-tf-twist",
    "어느 모양일까요",
    (p) => {
      const up = yellowCorners(p);
      if (up.length === 0) return "하나도 없음";
      const [a, b] = up as [string, string];
      return a[0] !== b[0] && a[1] !== b[1]
        ? "기본형(둘이 대각선)"
        : "둘, 옆을 보는 둘이 한 면";
    },
  ],
  [
    "333-tf-twist",
    "공식을 모두 몇 번",
    (p) => twist(fewest(p, [twistFirst.CORNER_TURN], yellowFace)),
    (p) => (yellowCorners(p).length ? ["?"] : ["하나도 없는 모양"]),
  ],
  ["333-tf-place", "몇 개일까요", placedWord],
  ["333-one-alg-place", "몇 개일까요", placedWord],
  [
    "333-tf-place",
    "헤드라이트는 어느",
    (p) => headlights(p).map((f) => `${WAY[f]} 면`),
  ],
  [
    "333-one-alg-intro",
    "몇 번 치면 다시",
    (p) => {
      let k = 1;
      while (!solved(look(3, turn(3, p.state, beginner.reps(oneAlg.TWIST, k)))))
        k++;
      return twist(k);
    },
  ],
  [
    "333-one-alg-intro",
    "어느 면을 돌린 걸까요",
    (p) => {
      const same = (alg: string, of: string) =>
        solved(look(3, turn(3, p.state, `y' ${alg} y ${back(of)}`)));
      const names = { U: "윗면", D: "아랫면", F: "앞면", R: "오른쪽 면" };
      const turned = ["R", "U"].map(
        (m) =>
          Object.entries(names).find(([f]) => same(m, f))?.[1] ?? "다른 면",
      );
      return `${turned[0]}과 ${turned[1]}`;
    },
  ],
  [
    "333-one-alg-corners",
    "흰색은 어느 쪽을",
    (p) => facing(p, frWhite(p)),
    (p) => [`${place(p, frWhite(p))}에 온`],
  ],
  [
    "333-one-alg-corners",
    "어느 경우일까요",
    (p) =>
      `${layerName(pieceAt(p.state, frWhite(p)).slot).replace("아래 층", "제자리")}, 흰색이 ${facing(p, frWhite(p))}`,
  ],
  [
    "333-one-alg-ep",
    "하나만 맞는 방향이 없으면",
    (p) => {
      const turned = AUF.map((a) => look(3, turn(3, p.state, a)));
      const count = (q: Look) => solvedEdges(q).length;
      // 하나만 맞는 방향은 없고, 공식을 치고 나면 하나만 맞는 방향이 생긴다
      expect(turned.map(count)).not.toContain(1);
      const none = turned.filter((q) => count(q) === 0);
      return none.length > 0 &&
        none.every((q) => {
          const t = turn(3, q.state, oneAlg.EDGE_CYCLE);
          return AUF.some((a) => count(look(3, turn(3, t, a))) === 1);
        })
        ? "하나도 안 맞게"
        : "공식으로 안 된다";
    },
  ],
  [
    "333-one-alg-twist",
    "노란색은 어느 쪽을",
    (p) => {
      const piece = downCorner(p);
      return facing(p, piece);
    },
  ],
  [
    "222-intro",
    "빨강의 맞은편",
    (p) =>
      COLOR[
        p.colors[
          p.topo.stickers.findIndex(
            (s) => s.face === OPPOSITE_FACE[p.colors.indexOf(R) >= 0 ? 1 : 0],
          )
        ] as number
      ] as string,
  ],
  [
    "222-intro",
    "앞-오른쪽 위에 올",
    (p) =>
      ["U", "F", "R"]
        .map((f) => COLOR[p.at(f, 0.5, 0.5, 0.5)] as string)
        .join("-"),
    (p) => [
      `${["U", "F", "L"].map((f) => COLOR[p.at(f, -0.5, 0.5, 0.5)]).join("-")} 코너 블럭이 앞-왼쪽 위에`,
    ],
  ],
  [
    "222-top-face",
    "위를 보는 코너는 몇 개",
    (p) => `${yellowCorners(p).length}개`,
  ],
  [
    "222-top-layer",
    "바른 짝은 어느 면",
    (p) => headlights(p).map((f) => WAY[f] as string),
  ],
  [
    "222-ortega",
    "셋 중 무엇",
    (p) =>
      ({ 4: "맞음", 1: "이웃 둘 바꿈", 0: "대각 둘 바꿈" })[
        headlights(p).length as 4
      ],
  ],
  [
    "333-cross-last",
    "어느 모양일까요",
    (p) => {
      const { slot, ref } = pieceAt(p.state, [W, G]);
      return slot.includes("U")
        ? `위 층, 흰색이 ${ref === "U" ? "위" : "옆"}`
        : layerName(slot);
    },
  ],
  [
    "333-cross-order",
    "차례가 서로 어긋나",
    (p) =>
      ["", "D", "D2", "D'"].some((d) => cross(look(3, turn(3, p.state, d))))
        ? "아랫면만 돌려 맞춰요"
        : "하나를 위 층에 올렸다가 맞는 자리에 다시 넣어요",
  ],
  [
    "333-f2l-up",
    "코너 블럭의 흰색은",
    (p) => {
      const piece = NEXT.map((e) => [W, ...e]).find(
        (c) => !pieceSolved(p.state, c),
      ) as number[];
      return facing(p, piece);
    },
  ],
  ["333-2look-face", "몇 개일까요", (p) => `${yellowCorners(p).length}개`],
  ["333-2look-corners", "몇 면 있나요", (p) => lightCount(p)],
  ["cfop-pll-corners", "몇 면 있나요", (p) => lightCount(p)],
  ["cfop-pll-recognize", "몇 면 있나요", (p) => lightCount(p)],
  [
    "333-cf-corners",
    "흰색은 어느 쪽을",
    (p) => facing(p, FR_WHITE),
    (p) => [`${place(p, FR_WHITE)} 흰 코너 블럭`],
  ],
  [
    "333-cf-corners",
    "노란 코너 블럭은 몇 개",
    (p) => COUNT[placedCorners(p)] as string,
  ],
  [
    "333-cf-corners",
    "제자리가 하나만 되지 않아요",
    (p) => afterOne(p, beginner.CORNER_CYCLE, "그대로"),
  ],
  [
    "333-cf-edges",
    "위-왼쪽에 들어갈",
    (p) =>
      `${COLOR[p.at("U", -1, 0, 1)]}-${COLOR[p.at("L", 0, 1, 1)]} 엣지 블럭`,
    (p) => {
      expect(p.at("L", 0, 1, 1)).toBe(p.at("L", 0, 1, -1));
      return [`왼쪽 스티커는 ${COLOR[p.at("L", 0, 1, 1)]}`];
    },
  ],
  [
    "333-cf-edges",
    "제자리에 든 것은 몇 개",
    (p) => COUNT[midEdges(p).filter((e) => e.home).length] as string,
  ],
  [
    "333-cf-edges",
    "뒤집힌 엣지 블럭은 몇 개",
    (p) =>
      COUNT[midEdges(p).filter((e) => e.home && !e.right).length] as string,
  ],
  [
    "444-centers",
    "오른쪽에는 무슨 색",
    (p) => COLOR[p.at("R", 0, 0.5, 0.5)] as string,
    (p) => [
      `${COLOR[p.at("U", 0.5, 0, 0.5)]} 면이 위, ${COLOR[p.at("F", 0.5, 0.5, 0)]}이 앞`,
    ],
  ],
  [
    "444-as-333",
    "몇 개일 때 토끼이빨",
    (p) => {
      const up = SIDES.filter((f) => {
        const [x, z] = XZ[f] as [number, number];
        return [-0.5, 0.5].every(
          (v) => p.at("U", x ? x * 1.5 : v, 0, z ? z * 1.5 : v) === Y,
        );
      });
      return `${up.length}개`;
    },
  ],
  ["zz-eo", "나쁜 엣지는 몇 개", (p) => `${badEdges(p.state).length}개`],
  ["zz-eo", "위-왼쪽 엣지 블럭은", (p) => goodOrBad(p, "LU")],
  ["zz-eo", "앞-오른쪽 엣지 블럭은", (p) => goodOrBad(p, "FR")],
  [
    "zz-ll",
    "위를 보는 코너 블럭은 몇 개",
    (p) => `${yellowCorners(p).length}개`,
  ],
  [
    "zz-ll",
    "헤드라이트가 있는 옆면은 몇 개",
    (p) => `${headlights(p).length}개`,
  ],
  [
    "petrus-f2l-finish",
    "윗면 십자 모양은",
    (p) => (yellowCross(p) ? "저절로 있어요" : "공식으로 만들어야 해요"),
  ],
  ["roux-cmll", "몇 개일까요", (p) => `${yellowCorners(p).length}개`],
  [
    "roux-lse",
    "나쁜 엣지는 몇 개",
    (p) => {
      // 흰색·노란색이 위나 아래를 보지 않으면 나쁜 엣지
      const six: [string, number, number, number][] = [
        ["U", 0, 1, 1],
        ["U", 0, 1, -1],
        ["U", 1, 1, 0],
        ["U", -1, 1, 0],
        ["D", 0, -1, 1],
        ["D", 0, -1, -1],
      ];
      return `${six.filter((s) => ![W, Y].includes(p.at(...s))).length}개`;
    },
  ],
  // 마지막 층 묶음 강의 첫 문제
  [
    "cfop-oll-ocll",
    "몇 개인가요",
    (p) => ["없음", "하나", "둘"][yellowCorners(p).length] as string,
  ],
  ["cfop-oll-tscw", "어느 모양인가요", ollGroup],
  [
    "cfop-oll-ccp",
    "어떻게 놓였나요",
    (p) => (adjacent(yellowUp(p)) ? "이웃함" : "마주 봄"),
  ],
  [
    "cfop-oll-ifish",
    "몇 개인가요",
    (p) => ["없음", "하나", "둘"][yellowCorners(p).length] as string,
  ],
  [
    "cfop-oll-knight",
    "어디에 있나요",
    (p) => yellowCorners(p).map((c) => placeName(`${c}U`).replace(/ 위$/, "")),
  ],
  [
    "cfop-oll-bolt",
    "어디에 있나요",
    (p) => yellowCorners(p).map((c) => placeName(`${c}U`).replace(/ 위$/, "")),
  ],
  ["cfop-oll-l", "어디에 있나요", (p) => pairNames(yellowUp(p))],
  [
    "cfop-oll-dot",
    "다 노란 옆면은",
    (p) =>
      COUNT[
        SIDES.filter((f) => row(p, f).every((c) => c === Y)).length
      ] as string,
  ],
  [
    "cfop-oll-recognize",
    "몇 개인가요",
    (p) => COUNT[yellowUp(p).length] as string,
  ],
  [
    "cfop-oll-recognize",
    "어느 묶음일까요",
    (p) => (yellowCross(p) ? "엣지 블럭이 다 위를 볼 때" : shape(p)),
  ],
  [
    "cfop-oll-recognize",
    "가로줄이고",
    ollGroup,
    (p) => [
      shape(p).replace("일자", "가로줄"),
      yellowCorners(p).length === 2 ? "코너 블럭 둘이 이웃" : "?",
    ],
  ],
  [
    "cfop-oll-recognize",
    "ㄱ자이고 위를 보는 코너 블럭 둘이",
    ollGroup,
    (p) => [shape(p), yellowCorners(p).length === 2 ? "코너 블럭 둘이" : "?"],
  ],
  [
    "cfop-pll-adjacent",
    "윗줄 셋이 같은 색인 옆면은",
    (p) =>
      SIDES.filter((f) => new Set(row(p, f)).size === 1).map(
        (f) => WAY[f] as string,
      ),
  ],
  [
    "cfop-pll-diagonal",
    "둘러싼 코너 블럭은",
    (p) =>
      CORNERS.filter((c) =>
        [...c].every((f, i) => {
          const line = row(p, f as "F");
          const other = c[1 - i] as string;
          // 마주 보고 왼쪽 끝이 그 옆면(다른 면) 쪽인가
          const left = { F: "L", R: "F", B: "R", L: "B" }[f];
          return line[1] === (other === left ? line[0] : line[2]);
        }),
      ).map((c) => placeName(`${c}U`).replace(/ 위$/, "")),
  ],
  [
    "cfop-pll-g",
    "헤드라이트는 어디에",
    (p) => headlights(p).map((f) => WAY[f] as string),
  ],
  [
    "cfop-pll-recognize",
    "네 면이에요",
    (p) => (pllOf(p).group === "edges" ? "엣지 블럭만" : "다른 묶음"),
    (p) => [lightCount(p)],
  ],
  [
    "cfop-pll-recognize",
    "앞면 윗줄 왼쪽 두",
    (p) => (pllOf(p).group === "diagonal" ? "대각선" : "코너 블럭만"),
    (p) => [
      headlights(p).length ? "?" : "헤드라이트가 없고",
      row(p, "F")[0] === row(p, "F")[1] ? "왼쪽 두 스티커가 같은 색" : "?",
    ],
  ],
  [
    "zz-coll-intro",
    "H 모양은 경우가",
    () =>
      COUNT[
        COLL_CASES.filter((c) => COLL_GROUPS[c.group as string] === "H 모양")
          .length
      ] as string,
  ],
  [
    "zz-coll-intro",
    "헤드라이트가 있는 옆면은 어디",
    (p) =>
      headlights(p).map(
        (f) => ({ F: "앞면", R: "오른쪽 면", B: "뒷면", L: "왼쪽 면" })[f],
      ),
  ],
  ...["s", "as", "l", "u"].map(
    (k): Read => [
      `zz-coll-${k}`,
      "과 같은 색인 스티커는",
      (p, q) =>
        q.choices.filter(
          (c) => namedSticker(p, c) === namedSticker(p, q.question),
        ),
    ],
  ),
  [
    "zz-coll-t",
    "옆면은 몇 개",
    (p) => ["없음", "하나", "둘"][headlights(p).length] as string,
  ],
  [
    "zz-coll-h",
    "옆면은 몇 개",
    (p) => ["없음", "하나", "둘"][headlights(p).length] as string,
  ],
  [
    "zz-coll-pi",
    "오른쪽 면이 헤드라이트",
    (p) => (headlights(p).includes("R") ? "네" : "아니요"),
  ],
  [
    "zz-coll-recognize",
    "몇 개인가요",
    (p) => ["없음", "하나", "둘", "", "넷"][yellowCorners(p).length] as string,
  ],
  ...[2, 3, 4].map(
    (page): Read => [`zz-coll-recognize ${page}쪽`, "이 큐브는", collShape],
  ),
  [
    "zz-zbll-intro",
    "T 모양 2 묶음은",
    () =>
      `${zbllCatalog().groups.find((g) => g.key === "zbll-t2")?.caseIds.length}`,
  ],
  [
    "zz-zbll-recognize",
    "가운데 스티커와 같은 색",
    (p, q) => {
      const same = q.choices.filter(
        (c) =>
          c.endsWith("끝") &&
          namedSticker(p, c) === namedSticker(p, q.question),
      );
      return same.length ? same : "같은 색이 없어요";
    },
  ],
  [
    "cfop-1lll-intro",
    "맞은편 색인 엣지 블럭은",
    (p, q) => {
      const ref = namedSticker(
        p,
        q.step.body.split("이 그림에서는")[1] as string,
      );
      const across = (OPPOSITE_FACE as readonly number[])[ref];
      return SIDES.filter((f) => {
        const [x, z] = XZ[f] as [number, number];
        const side = row(p, f)[1] === Y ? p.at("U", x, 0, z) : row(p, f)[1];
        return side === across;
      }).map((f) => WAY[f] as string);
    },
  ],
  // ZBLL 묶음 강의 첫 문제: 보기의 경우마다 그 묶음의 COLL 공식을 쳐 다 맞는 것
  ...COLL_PICKS.flatMap((coll) => {
    const quiz = QUIZZES.find((q) =>
      q.question.startsWith(`COLL 「${coll.name}」 공식만`),
    );
    if (!quiz) return [];
    const read: Read = [
      quiz.lesson,
      "공식만 치면",
      () =>
        quiz.choices.filter((name) => {
          const c = zbllCatalog().cases.find((x) => x.name === name);
          const held = turn(3, solvedCube(3), zbllHeldSetup(c?.id as string));
          return solvedAnyTop(
            look(3, turn(3, held, `${coll.pre} ${coll.alg}`)),
          );
        }),
    ];
    return [read];
  }),
  [
    "zz-zbll-intro",
    "가운데 Ua퍼뮤는",
    () =>
      COUNT[
        zbllCatalog()
          .groups.find((g) => g.key === "zbll-t2")
          ?.caseIds.filter((id) => id.startsWith("zbll-t2-ua-"))
          .length as number
      ] as string,
  ],
  [
    "yau-finish",
    "위를 보는 노란 엣지는",
    (p) =>
      `${
        SIDES.filter((f) => {
          const [x, z] = XZ[f] as [number, number];
          return [-0.5, 0.5].every(
            (v) => p.at("U", x * 1.5 || v, 0, z * 1.5 || v) === Y,
          );
        }).length
      }개`,
  ],
  // 해법 지도: 단계 자료의 둘째 단계
  ...QUIZZES.filter((q) => q.question.endsWith("다음에 할 단계는?")).map(
    (quiz): Read => [
      quiz.lesson,
      "다음에 할 단계는",
      (_, q) => {
        const stages = STAGE_SPECS[q.lesson.replace(/-map$/, "")]?.stages ?? [];
        const now = stages.findIndex((s) =>
          q.question.includes(`「${s.title}」`),
        );
        return stages[now + 1]?.title as string;
      },
    ],
  ),
  [
    "cfop-full",
    "이미 배운 공식",
    () => NUMBER[taughtBefore(PLL_CASES, TWO_LOOK_PLL)] as string,
  ],
  [
    "cfop-full",
    "그대로 쓰는 것은",
    () => NUMBER[taughtBefore(OLL_CASES, TWO_LOOK_OLL)] as string,
  ],
  ["cfop-pll-edges", "넷 가운데 어느 것", pllNameOf],
  ["cfop-pll-corners", "어느 것", pllNameOf, lightSide],
  [
    "cfop-pll-adjacent",
    "어느 것",
    pllNameOf,
    (p) => [
      ...lightSide(p),
      SIDES.some((f) => new Set(row(p, f)).size === 1)
        ? "?"
        : "윗줄 셋이 같은 옆면은 없어요",
    ],
  ],
  ["cfop-pll-g", "어느 것", pllNameOf, lightSide],
  [
    "cfop-pll-recognize",
    "윗줄 셋이 모두 같은 색",
    pllNameOf,
    (p) => [
      SIDES.filter((f) => new Set(row(p, f)).size === 1)
        .map((f) => `${WAY[f]} 옆면 윗줄 셋`)
        .join(),
    ],
  ],
  ["cfop-pll-recognize", "헤드라이트가 왼쪽에 있어요", pllNameOf, lightSide],
  [
    "cfop-1lll-recognize",
    "어느 OLL 모양",
    (p) => ollName(sameShape(p, OLL_CASES).id),
  ],
  ["cfop-1lll-recognize", "코너 꼴은", cornerSwap],
  [
    "222-pieces",
    "모두 몇 개",
    () => `코너 블럭 ${cubeTopology(2).pieces.length}개`,
  ],
  [
    "222-from333-corner-place",
    "제자리 코너가 둘",
    (p) =>
      placedByTurn(p).includes(1)
        ? "U를 돌려 제자리가 꼭 하나인 자리를 찾아요"
        : "꼭 하나인 자리가 없다",
    (p) => [
      `제자리 코너가 ${COUNT[placedTopCorners(2, p.state)]?.replace("하나도 없음", "없음")}`,
    ],
  ],
  [
    "222-from333-corner-place",
    "꼭 하나인 자리가 없어요",
    (p) => {
      expect(placedByTurn(p)).not.toContain(1);
      return placedByTurn(p).includes(0)
        ? "U를 돌려 제자리가 없는 곳에서"
        : "없는 곳도 없다";
    },
  ],
  [
    "333-cf-intro",
    "끝까지 치면 코너 블럭은",
    (p) =>
      p.topo.pieces
        .filter((x) => x.stickers.length === 3)
        .every((x) =>
          x.stickers.every((i) => p.colors[i] === p.topo.stickers[i]?.face),
        )
        ? "모두 제자리에 있어요"
        : "왼쪽 면의 코너 블럭 넷이",
  ],
  [
    "555-pieces",
    "한가운데 센터 블럭은 어떻게",
    (p) => (p.at("U", 0, 0, 0) === W ? "제자리에 그대로" : "다른 면으로"),
  ],
  ["bld-letters", "앞면 위쪽 엣지", () => letterOf("FU")],
  [
    "bld-letters",
    "첫 글자는",
    (p) =>
      letterOf(
        [p.at("U", 1, 0, 0), p.at("R", 0, 1, 0)].map((c) => FACE[c]).join(""),
      ),
  ],
  [
    "bld-edges",
    "T퍼뮤는",
    () => {
      const s = turn(3, solvedCube(3), bldAlg("bld-op-edge"));
      const { slot, ref } = pieceAt(s, [W, R]);
      return `${letterOf(ref + slot.replace(ref, ""))}(`;
    },
  ],
  [
    "bld-corners",
    "변형 Y퍼뮤가",
    () => {
      const s = turn(3, solvedCube(3), bldAlg("bld-op-corner"));
      const { slot, ref } = pieceAt(s, [W, O, B]);
      return `${letterOf(ref + slot.replace(ref, ""))}(`;
    },
  ],
];

/** 2단계에서 배운 공식을 대표 공식으로 쓰는 경우의 수 */
function taughtBefore(
  cases: readonly AlgCase[],
  before: readonly AlgCase[],
): number {
  const plain = (c: AlgCase) => c.algs[0]?.replace(/[()]/g, "").trim();
  const known = new Set(before.map(plain));
  return cases.filter((c) => known.has(plain(c))).length;
}
function placedWord(p: Look): string {
  const words = ["하나도 없어요", "하나예요", "", "", "넷이에요"];
  return words[placedCorners(p)] as string;
}
function pllNameOf(p: Look): string {
  return permName(pllOf(p).id);
}
function lightSide(p: Look): string[] {
  return [`헤드라이트가 ${headlights(p).map((f) => WAY[f])}에 있`];
}
/** 윗면을 0~3번 돌렸을 때 제자리 위 코너의 수 */
function placedByTurn(p: Look): number[] {
  return AUF.map((a) => placedTopCorners(p.size, turn(p.size, p.state, a)));
}
/** 위 층 코너 넷의 자리 바뀜(방향은 보지 않는다): 윗면을 돌려 둘이 맞으면 나머지 둘이 바뀐 것 */
function cornerSwap(p: Look): string {
  const ring = ["FL", "FR", "BR", "BL"];
  const colors: Record<string, number> = { F: G, R: O, B, L: R };
  const slots = ring.map(
    (c) =>
      pieceAt(p.state, [Y, colors[c[0] as string], colors[c[1] as string]] as [
        number,
        number,
        number,
      ]).slot,
  );
  const at = slots.map((s) =>
    ring.findIndex((c) => [...c].every((f) => s.includes(f))),
  );
  for (const k of [0, 1, 2, 3]) {
    const wrong = [0, 1, 2, 3].filter((i) => at[i] !== (i + k) % 4);
    if (wrong.length === 0) return "코너 블럭이 서로 제자리";
    if (wrong.length !== 2) continue;
    const [a, b] = wrong.map((i) => ring[(i + k) % 4] as string);
    const side = [...(a as string)].find((f) => b?.includes(f));
    return side ? `${WAY[side]} 코너 블럭 둘이 바뀜` : "대각선 코너 블럭 둘이";
  }
  throw new Error("둘이 바뀐 모양이 아니다");
}
/** 스티커 자리(첫 글자가 그 스티커가 있는 면) → 블라인드 글자 */
function letterOf(sticker: string): string {
  const key = (s: string) => s[0] + [...s.slice(1)].sort().join("");
  return [...BLD_EDGE_TARGETS, ...BLD_CORNER_TARGETS].find(
    (t) =>
      t.sticker.length === sticker.length && key(t.sticker) === key(sticker),
  )?.letter as string;
}
function bldAlg(id: string): string {
  return BLD_ALGS.find((a) => a.id === id)?.algs[0] as string;
}

/** 앞-오른쪽 위에 있는 흰 코너 블럭의 색(흰색 먼저) */
function frWhite(p: Look): number[] {
  const piece = NEXT.map((e) => [W, ...e]).find((c) =>
    ["FRU", "DFR"].includes(pieceAt(p.state, c).slot),
  );
  if (!piece) throw new Error("흰 코너 블럭이 없다");
  return piece;
}
/** 앞-오른쪽 아래에 있는 노란 코너 블럭의 색(노란색 먼저) */
function downCorner(p: Look): number[] {
  return NEXT.map((e) => [Y, ...e]).find(
    (c) => pieceAt(p.state, c).slot === "DFR",
  ) as number[];
}
function sideMatches(p: Look): string {
  return p.at("F", 0, 1, 0) === centerOf(p, "F") ? "같아요" : "달라요";
}
/** 제자리가 하나도 없을 때 공식을 한 번 치면 하나가 되나 */
function afterOne(p: Look, alg: string, answer: string): string {
  expect(placedCorners(p)).toBe(0);
  return placedCorners(look(3, turn(3, p.state, alg))) === 1
    ? answer
    : "윗면을 돌려";
}
function lightCount(p: Look): string {
  return ["하나도 없음", "한 면", "두 면", "세 면", "네 면"][
    headlights(p).length
  ] as string;
}
function goodOrBad(p: Look, slot: string): string {
  const bad = badEdges(p.state).map((faces) =>
    faces
      .map((f) => FACE[f])
      .sort()
      .join(""),
  );
  return bad.includes(slot) ? "나쁜 엣지예요" : "좋은 엣지예요";
}
/** 세로 가운데 층(M)의 엣지 자리 넷: 그 자리의 조각이 들었나, 바르게 들었나 */
function midEdges(p: Look) {
  return [
    ["U", "F"],
    ["U", "B"],
    ["D", "F"],
    ["D", "B"],
  ].map(([v, h]) => {
    const y = v === "U" ? 1 : -1;
    const z = h === "F" ? 1 : -1;
    const now = [p.at(v as string, 0, y, z), p.at(h as string, 0, y, z)];
    // 코너 블럭이 먼저 맞았으니 옆 코너 스티커의 색이 그 자리의 색이다
    const want = [p.at(v as string, 1, y, z), p.at(h as string, 1, y, z)];
    return {
      home: [...now].sort().join() === [...want].sort().join(),
      right: now.join() === want.join(),
    };
  });
}

interface Try {
  lesson: string;
  text: string;
  goal: (p: Look, start: Look) => boolean;
  /** 보기 속 공식 이름 → 수 */
  names?: Record<string, string>;
  /** 「두 번」만 적힌 보기의 공식 */
  base?: string;
  /** 보기 첫머리 → 그 보기가 뜻하는 수(여럿이면 하나라도 되면 된다) */
  moves?: Record<string, string | string[]>;
  /** 보기 뒤에 이어 칠 수(「무엇부터」를 묻는 문제) */
  rest?: string;
  says?: Says;
}

const S = beginner.TWIST;
const FLIP5 = EDGES_5X5.find((c) => c.id === "edges-5x5-flip")
  ?.algs[0] as string;
const FLIP_7_INNER = FLIP5.replace(/\b2([RL])/g, "3$1");
const FLIP_6_BOTH = FLIP5.replace(/\b2([RL])/g, "2-3$1w");
const PAIR4 = "R' F R F' R U' R'";
const twoLook = (id: string) =>
  [...TWO_LOOK_OLL, ...TWO_LOOK_PLL].find((c) => c.id === id)
    ?.algs[0] as string;
const blBasics = blockBasics("BL");
/** 노란 면이 위일 때 앞-오른쪽 위에 든 노란 코너 블럭의 쪽 */
const yellowFR = (p: Look) =>
  WAY[["U", "F", "R"].find((f) => p.at(f, 1, 1, 1) === Y) as string] as string;

const TRY: Try[] = [
  {
    lesson: "333-white-cross",
    text: "무엇부터 칠까요",
    rest: "F' R'",
    goal: cross,
    says: (p) => [
      `${place(p, [W, G])}에 있고 흰 스티커가 ${facing(p, [W, G])}을 봐요`,
    ],
  },
  {
    lesson: "333-first-corners-up",
    text: "앞-오른쪽 아래 코너 블럭은",
    goal: solved,
    says: (p) => [
      `${place(p, FR_WHITE)} 코너 블럭은 흰색이 ${facing(p, FR_WHITE)}를 봐요`,
    ],
  },
  {
    lesson: "333-first-corners-up",
    text: "앞-오른쪽 위 코너 블럭은 제자리에",
    goal: solved,
    says: (p) => [
      `${place(p, FR_WHITE)} 코너 블럭은 제자리에 있지만 흰색이 ${facing(p, FR_WHITE)}을 봐요`,
    ],
  },
  {
    lesson: "222-first-layer-up",
    text: "앞-오른쪽 아래 코너 블럭은",
    goal: solved,
  },
  {
    lesson: "222-first-layer-up",
    text: "앞-오른쪽 위 코너 블럭은 제자리에",
    goal: solved,
  },
  {
    lesson: "222-from333-first-layer-up",
    text: "앞-오른쪽 아래 코너 블럭은",
    goal: solved,
  },
  {
    lesson: "222-from333-first-layer-up",
    text: "앞-오른쪽 위 코너 블럭은 제자리에",
    goal: solved,
  },
  {
    lesson: "222-from333-corner-twist",
    text: "몇 번 할까요",
    goal: (p) => p.at("U", rim(p), 0, rim(p)) === Y,
    says: (p) => [
      `앞-오른쪽 위 코너 블럭의 노란색이 ${
        WAY[
          ["F", "R"].find(
            (f) => p.at(f, rim(p), rim(p), rim(p)) === Y,
          ) as string
        ]
      }을 봐요`,
    ],
  },
  {
    lesson: "bld-letters",
    text: "제자리에서 뒤집혔어요",
    moves: {
      "C I": sendEdges("C I"),
      C: sendEdges("C"),
      "외울 것이": "",
    },
    goal: solved,
  },
  {
    lesson: "bld-parity",
    text: "엣지 블럭을 다 보낸 뒤",
    moves: { "바로 코너": "", "패리티 공식을": bldAlg("bld-op-parity") },
    // 남은 코너 글자는 V 하나(quiz-pictures.test.ts)
    rest: sendCorners("V"),
    goal: solved,
  },
  {
    lesson: "zz-coll-recognize",
    text: "헤드라이트가 오른쪽 면 하나뿐",
    names: Object.fromEntries(
      COLL_PICKS.map((x) => [x.name, `${x.pre} ${x.alg}`]),
    ),
    goal: (p) => yellowCorners(p).length === 4 && topCornersAnyTop(p),
    says: (p) => [
      headlights(p).join() === "R"
        ? "H 모양이에요. 헤드라이트가 오른쪽 면 하나뿐"
        : "?",
    ],
  },
  {
    lesson: "cfop-1lll-recognize",
    text: "어느 경우",
    names: Object.fromEntries(
      LL_PICKS.map((x) => [
        x.id.startsWith("oll-") ? ollName(x.id) : permName(x.id),
        x.alg.replace(/[()]/g, ""),
      ]),
    ),
    goal: solvedAnyTop,
  },
  {
    lesson: "333-second-layer",
    text: "무엇을 칠까요",
    names: {
      "앞에서 넣기": beginner.RIGHT,
      "오른쪽에서 넣기": beginner.FROM_RIGHT,
    },
    goal: twoLayers,
    says: (p) => [
      sideMatches(p) === "같아요" ? "앞 센터 위에 와 있고" : "?",
      `위 색이 ${COLOR[p.at("U", 0, 0, 1)]}`,
      `오른쪽 센터도 ${COLOR[centerOf(p, "R")]}`,
    ],
  },
  {
    lesson: "333-ll-cross",
    text: "어떻게 쥘까요",
    moves: { "U를 쳐서": "U", "그대로 공식을": "", "노란 스티커 둘이": "U'" },
    rest: beginner.YELLOW_CROSS_BACK,
    goal: yellowCross,
    says: (p) => [shape(p)],
  },
  {
    lesson: "333-ll-edges",
    text: "어떻게 쥘까요",
    moves: {
      "y'로": "y'",
      "그대로 공식을": "",
      "U를 돌려": ["U", "U2", "U'"],
    },
    rest: beginner.EDGE_SWAP,
    goal: topEdges,
  },
  {
    lesson: "333-ll-corner-place",
    text: "앞-왼쪽 위 코너 블럭의 제자리는",
    names: {
      공식: beginner.CORNER_CYCLE,
      거꾸로: beginner.CORNER_CYCLE_BACK,
    },
    goal: topCorners,
    says: (p) => [
      homeOfCorner(p, "FR") === "앞-오른쪽 위"
        ? "앞-오른쪽 위가 제자리예요"
        : "?",
      `바로 뒤, ${homeOfCorner(p, "FL")}예요`,
    ],
  },
  {
    lesson: "333-ll-corner-twist",
    text: "노란색이 오른쪽을 봐요",
    goal: (p) => yellowFR(p) === "위",
    says: (p) => [`앞-오른쪽 위 코너 블럭의 노란색이 ${yellowFR(p)}을 봐요`],
  },
  {
    lesson: "333-ll-corner-twist",
    text: "어떻게 앞-오른쪽 위로",
    moves: {
      "윗면(U)만": [2, 4].flatMap((k) =>
        ["U", "U2", "U'"].map((u) => `${u} ${beginner.reps(S, k)} ${back(u)}`),
      ),
      "큐브를 돌려": [2, 4].flatMap((k) =>
        ["y", "y2", "y'"].map((y) => `${y} ${beginner.reps(S, k)}`),
      ),
      "먼저 흐트러진": [2, 4].map((k) => beginner.reps(S, k)),
    },
    goal: solved,
  },
  {
    lesson: "333-tf-cross",
    text: "무엇을 칠까요",
    goal: cross,
    says: (p) => [
      `${place(p, [W, G])}에 있고 흰색이 ${facing(p, [W, G])}를 봐요`,
    ],
  },
  {
    lesson: "333-tf-corners",
    text: "무엇을 칠까요",
    names: {
      "코너 블럭 넣기": twistFirst.CORNER_IN,
      "다시 놓기": twistFirst.CORNER_DOWN,
    },
    goal: solved,
    says: (p) => [`흰색이 ${facing(p, FR_WHITE)}을 봐요`],
  },
  {
    lesson: "333-tf-second",
    text: "무엇을 칠까요",
    names: {
      "오른쪽 넣기": twistFirst.SECOND_A,
      "왼쪽 넣기": twistFirst.SECOND_B,
    },
    goal: twoLayers,
    says: (p) => [
      p.at("U", 0, 0, 1) === centerOf(p, "R") ? "오른쪽 센터 색" : "왼쪽",
    ],
  },
  {
    lesson: "333-one-alg-second",
    text: "무엇을 칠까요",
    names: {
      "앞에서 넣기": oneAlg.SECOND_RIGHT,
      "오른쪽에서 넣기": oneAlg.SECOND_LEFT,
    },
    goal: twoLayers,
    says: (p) => [
      p.at("U", 0, 0, 1) === centerOf(p, "R") ? "오른쪽 센터 색" : "왼쪽",
    ],
  },
  {
    lesson: "333-tf-ep",
    text: "둘이 이웃해 있으면",
    moves: { "U'를": "U'", "그대로 공식을": "" },
    goal: (p) => solvedEdges(p).length === 1,
  },
  {
    lesson: "333-tf-place",
    text: "지금 큐브는 어떻게 쥐고",
    names: { "공식 A": twistFirst.CORNER_A, "공식 B": twistFirst.CORNER_B },
    goal: solved,
  },
  {
    lesson: "333-tf-place",
    text: "어떻게 쥐고 무엇을 칠까요?",
    names: { "공식 A": twistFirst.CORNER_A, "공식 B": twistFirst.CORNER_B },
    goal: solved,
  },
  {
    lesson: "333-one-alg-corners",
    text: "트위스트를 몇 번",
    base: oneAlg.TWIST,
    goal: solved,
    says: (p) => [
      `${place(p, frWhite(p))}의 흰 코너 블럭이 흰색이 ${facing(p, frWhite(p))}를`,
    ],
  },
  {
    lesson: "333-one-alg-ep",
    text: "공식을 몇 번 칠까요",
    base: oneAlg.EDGE_CYCLE,
    goal: topEdges,
    says: (p) => [
      `${WAY[solvedEdges(p)[0] as string]} 엣지 블럭은 제자리`,
      p.at("R", 0, 1, 0) === centerOf(p, "L") ? "왼쪽 센터 색" : "?",
    ],
  },
  {
    lesson: "333-one-alg-twist",
    text: "트위스트를 몇 번",
    base: oneAlg.TWIST,
    goal: (p) => p.at("D", 1, -1, 1) === Y,
  },
  {
    lesson: "333-one-alg-twist",
    text: "무엇을 돌릴까요",
    moves: {
      아랫면만: [2, 4].flatMap((k) =>
        ["D", "D2", "D'"].map((d) => `${d} ${beginner.reps(oneAlg.TWIST, k)}`),
      ),
      "큐브를 돌려": [2, 4].flatMap((k) =>
        ["y", "y2", "y'"].map((y) => `${y} ${beginner.reps(oneAlg.TWIST, k)}`),
      ),
    },
    goal: (p) => solved(p) || solved(look(3, turn(3, p.state, "D"))),
  },
  {
    lesson: "333-one-alg-place",
    text: "갈 곳은 뒤-오른쪽 위예요",
    base: oneAlg.CORNER_CYCLE,
    goal: topCorners,
    says: (p) => [`갈 곳은 ${homeOfCorner(p, "FL")}예요`],
  },
  {
    lesson: "333-one-alg-place",
    text: "갈 곳은 뒤-왼쪽 위예요",
    base: oneAlg.CORNER_CYCLE,
    goal: topCorners,
    says: (p) => [`갈 곳은 ${homeOfCorner(p, "FL")}예요`],
  },
  {
    lesson: "333-cross-order",
    text: "어떻게 끝낼까요",
    moves: { "D'를": "D'", 블럭마다: "" },
    goal: cross,
  },
  {
    lesson: "333-2look-face",
    text: "무슨 모양일까요",
    names: {
      "안티수네 모양": twoLook("2look-oll-26"),
      "수네 모양": twoLook("2look-oll-27"),
      "H 모양": twoLook("2look-oll-21"),
      "파이 모양": twoLook("2look-oll-22"),
    },
    goal: yellowFace,
    says: (p) => [
      `${yellowCorners(p).map((c) => placeName(`${c}U`).replace(/ 위$/, ""))}에서 위를 보고`,
      `코너 블럭의 노랑이 ${yellowFR(p)}을`,
    ],
  },
  {
    lesson: "333-2look-corners",
    text: "어디에 두고 T퍼뮤",
    moves: { 왼쪽: "", 오른쪽: "U2", 앞: "U" },
    rest: T_PERM,
    goal: topCornersAnyTop,
    says: (p) => [headlights(p).length === 1 ? "헤드라이트가 하나" : "?"],
  },
  {
    lesson: "333-2look-corners",
    text: "무엇을 할까요",
    names: { Y퍼뮤: Y_PERM, T퍼뮤: T_PERM },
    moves: { "이 걸음을": "" },
    goal: topCornersAnyTop,
    says: (p) => [headlights(p).length === 0 ? "하나도 없어요" : "?"],
  },
  {
    lesson: "333-2look-corners",
    text: "다음은?",
    names: { T퍼뮤: T_PERM },
    moves: { "이 걸음은": "" },
    goal: topCornersAnyTop,
    says: (p) => [lightCount(p)],
  },
  {
    lesson: "333-2look-edges",
    text: "어느 공식을",
    moves: {
      Ua퍼뮤: ["ua", "ub"].flatMap((k) =>
        AUF.map((a) => `${a} ${twoLook(`2look-pll-${k}`)}`),
      ),
      H퍼뮤: twoLook("2look-pll-h"),
      Z퍼뮤: AUF.map((a) => `${a} ${twoLook("2look-pll-z")}`),
    },
    goal: solvedAnyTop,
  },
  {
    lesson: "333-cf-corners",
    text: "코너 돌리기를 몇 번",
    base: S,
    goal: solved,
    says: (p) => [`흰색이 ${facing(p, FR_WHITE)}를 봐요`],
  },
  {
    lesson: "333-cf-corners",
    text: "바로 세우려면",
    goal: (p) => yellowFR(p) === "위",
  },
  {
    lesson: "333-cf-edges",
    text: "무엇을 칠까요",
    goal: solved,
  },
  {
    lesson: "333-cf-edges",
    text: "공식을 몇 번 칠까요",
    base: LAST_SLOT,
    goal: solved,
  },
  {
    lesson: "zz-coll-intro",
    text: "어느 공식을",
    names: { Y퍼뮤: Y_PERM, T퍼뮤: T_PERM },
    goal: topCornersAnyTop,
    says: (p) => [headlights(p).length === 0 ? "헤드라이트가 없어요" : "?"],
  },
  {
    lesson: "cfop-cross",
    text: "어떻게 넣을까요",
    goal: cross,
  },
  {
    lesson: "zz-eo",
    text: "둘 다 앞면에",
    // 하나를 앞면 밖으로 빼고 F를 치면 나쁜 엣지가 넷이 되어 다음 F로 고칠 수 있다. 그대로 F면 둘이 남는다
    moves: { "앞면 자리": ["R", "R2", "R'"], "그대로 F": "" },
    rest: "F",
    goal: (p) => badEdges(p.state).length === 4,
  },
  {
    lesson: "zz-eoline",
    text: "아래-오른쪽에 있으면",
    goal: (p) =>
      goodEdges(p) &&
      pieces(p, [
        [W, G],
        [W, B],
      ]),
  },
  {
    lesson: "zz-f2l",
    text: "흰-빨강 엣지 블럭이 위-앞에",
    goal: (p) =>
      goodEdges(p) &&
      pieces(p, [
        [W, R],
        [W, G],
        [W, B],
      ]),
  },
  {
    lesson: "zz-f2l",
    text: "엣지 블럭이 위-오른쪽에 있어요. 공식은",
    goal: solved,
    says: (p) => [
      `코너 블럭이 ${place(p, [W, G, O])}에서 흰색이 ${facing(p, [W, G, O])}을 보고, 엣지 블럭이 ${place(p, [G, O])}에`,
    ],
  },
  {
    lesson: "zz-f2l",
    text: "왼쪽 블록 앞-왼쪽 자리",
    goal: solved,
    says: (p) => [
      `코너 블럭이 ${place(p, [W, G, R])}에서 흰색이 ${facing(p, [W, G, R])}을 보고, 엣지 블럭이 ${place(p, [G, R])}에`,
    ],
  },
  {
    lesson: "zz-f2l",
    text: "오른쪽 블록을 만들 때예요",
    moves: { "그대로 표의": "" },
    goal: inTop([W, G, O], [G, O]),
    says: (p) => [
      `짝 엣지 블럭은 ${place(p, [G, O])}에`,
      place(p, [W, G, O]) === "앞-오른쪽 아래" &&
      !pieceSolved(p.state, [W, G, O])
        ? "돌아간 채"
        : "?",
    ],
  },
  {
    lesson: "zz-f2l",
    text: "왼쪽 블록을 만드는 중",
    goal: inTop([W, G, R], [G, R]),
  },
  {
    lesson: "petrus-intro",
    text: "흰-빨강 엣지 블럭이",
    goal: (p) => pieceSolved(p.state, [W, R]),
    says: (p) => [
      `${place(p, [W, R])}에 있고 흰색이 ${facing(p, [W, R])}를 봐요`,
    ],
  },
  {
    lesson: "petrus-intro",
    text: "파랑이 위예요",
    names: { "①": blBasics.one, "②": blBasics.two },
    goal: solved,
    says: (p) => [
      `흰색이 ${facing(p, [W, B, R])}를 보고 엣지 블럭이 ${place(p, [B, R])}에서 파랑이 ${facing(p, [B, R])}예요`,
    ],
  },
  {
    lesson: "petrus-intro",
    text: "돌아간 채 박혀",
    names: { "①": blBasics.one },
    // 짝 엣지 블럭까지 위 층에 있어야 한다(①은 코너 블럭을 꺼내지만 엣지 블럭을 내린다)
    goal: inTop([W, B, R], [B, R]),
    says: (p) => [
      place(p, [W, B, R]) === "뒤-왼쪽 아래" && !pieceSolved(p.state, [W, B, R])
        ? "뒤-왼쪽 자리에 짝 코너 블럭이 돌아간 채"
        : "?",
    ],
  },
  {
    lesson: "petrus-intro",
    text: "흰-초록 엣지 블럭이 앞-오른쪽에",
    goal: inTop([W, G]),
    says: (p) => [`${place(p, [W, G])}에 있어요`],
  },
  {
    lesson: "petrus-intro",
    text: "무엇으로 넣을까요",
    goal: solved,
    says: (p) => [
      `코너 블럭이 ${place(p, [W, G, R])}에서 흰색이 ${facing(p, [W, G, R])}을 보고, 엣지 블럭이 ${place(p, [R, G])}에서 빨강이 ${facing(p, [R, G])}예요`,
    ],
  },
  {
    lesson: "petrus-intro",
    text: "짝 코너 블럭이 뒤-오른쪽 아래",
    goal: inTop([W, G, R], [G, R]),
    says: (p) => [
      `짝 코너 블럭이 ${place(p, [W, G, R])}, 짝 엣지 블럭이 ${place(p, [G, R])}에`,
    ],
  },
  {
    lesson: "petrus-intro",
    text: "나쁜 엣지가 앞-오른쪽과 위-뒤",
    goal: goodEdges,
    says: (p) => [
      badEdges(p.state)
        .map((faces) => placeName(faces.map((f) => FACE[f]).join("")))
        .sort()
        .join("과 "),
    ],
  },
  {
    lesson: "petrus-f2l-finish",
    text: "바닥 엣지 블럭이",
    goal: solved,
    says: (p) => [`${place(p, [W, O])}에 있어요`],
  },
  {
    lesson: "petrus-f2l-finish",
    text: "흰색이 위를 보고",
    names: { "①": PETRUS_BASIC.one, "②": PETRUS_BASIC.two },
    goal: solved,
    says: (p) => [
      `흰색이 ${facing(p, [W, G, O])}를 보고 엣지 블럭이 ${place(p, [G, O])}에`,
    ],
  },
  {
    lesson: "petrus-f2l-finish",
    text: "돌린 채 박혀",
    names: { "①": PETRUS_BASIC.one },
    goal: inTop([W, G, O], [G, O]),
    says: (p) => [
      `흰색을 ${facing(p, [W, G, O])}으로 돌린 채`,
      `짝 엣지 블럭은 ${place(p, [G, O])}에`,
    ],
  },
  {
    lesson: "petrus-f2l-finish",
    text: "무엇으로 넣을까요",
    goal: solved,
    says: (p) => [
      `코너 블럭이 ${place(p, [W, B, O])}에서 흰색이 ${facing(p, [W, B, O])}를 보고, 엣지 블럭이 ${place(p, [B, O])}에`,
    ],
  },
  {
    lesson: "roux-sb",
    text: "블록이 깨지는 것은",
    // 블록: 왼쪽 세로 층의 아래 두 줄
    goal: (p, start) =>
      p.topo.stickers.some(
        (s, i) =>
          s.position[0] === -1 &&
          s.position[1] < 1 &&
          p.colors[i] !== start.colors[i],
      ),
  },
  // 큰 큐브
  {
    lesson: "444-centers",
    text: "F를 어떻게 돌리면",
    goal: (p) => p.at("F", 0.5, -0.5, 1.5) === W,
  },
  {
    lesson: "444-edges",
    text: "먼저 무엇을 칠까요",
    moves: Object.fromEntries(
      ["Uw", "Uw'", "Dw"].map((m) => [m, `${m} ${PAIR4} ${back(m)}`]),
    ),
    // 앞-오른쪽 위에 있던 날개가 짝과 한 줄에 붙는다
    goal: (p, start) => {
      const up = wing(start, "FR", 0.5, 1.5).join();
      return (["FR", "FL", "BR", "BL"] as const).some((line) =>
        [0.5, -0.5].every((y) => wing(p, line, y, 1.5).join() === up),
      );
    },
  },
  {
    lesson: "444-edges",
    text: "그럴 때는",
    moves: {
      "엣지 뒤집기": `${PAIR4} Dw ${PAIR4} Dw'`,
      Dw2로: `Dw2 ${PAIR4} Dw2`,
    },
    goal: paired,
  },
  { lesson: "555-centers", text: "아랫면 뒤 십자 칸", goal: solved },
  {
    lesson: "555-edges",
    text: "앞-왼쪽 아래에",
    moves: {
      Dw로: `Dw ${PAIR4} Dw'`,
      "엣지 뒤집기 한 번": PAIR4,
      "R U R'": "R U R'",
    },
    goal: paired,
  },
  {
    lesson: "555-edges",
    text: "서로 자리가 바뀐",
    moves: { "R U R'로": `R U R' ${FLIP5}`, "엣지 뒤집기": PAIR4, 그대로: "" },
    goal: paired,
  },
  {
    lesson: "555-last-two-edges",
    text: "양쪽 날개만",
    moves: { "그 엣지를": FLIP5, 그대로: "" },
    goal: paired,
  },
  {
    lesson: "555-as-333",
    text: "센터가 갈라졌어요",
    moves: { 센터부터: "" },
    goal: (p) => centersSolved(5, p.state),
  },
  { lesson: "big67-centers", text: "윗면 3L 층은 이미", goal: solved },
  {
    lesson: "big67-centers",
    text: "바로 뒤쪽 칸에",
    moves: Object.fromEntries(
      ["U2", "U"].map((m) => [`${m}로`, `${m} 4R U 3L' U' 4R' U 3L U'`]),
    ),
    goal: solved,
  },
  {
    lesson: "big67-edges",
    text: "안쪽 겹 날개 둘만",
    moves: {
      "2R을 3R로": FLIP_7_INNER,
      "2R·2L 그대로": FLIP5,
      "엣지 뒤집기": PAIR4,
    },
    goal: solved,
  },
  {
    lesson: "big67-parity-666",
    text: "바깥 겹 날개 둘만",
    moves: { "2R·2L 그대로": FLIP5, "2R을 3R로": FLIP_7_INNER },
    goal: solved,
  },
  {
    lesson: "big67-parity-666",
    text: "위를 보는 노란 엣지가 셋",
    moves: {
      "2R·2L을 2-3Rw": FLIP_6_BOTH,
      "2R·2L 그대로": FLIP5,
      바보토끼이빨: "2-3Rw2 U2 2-3Rw2 3Uw2 2-3Rw2 3Uw2 U2",
    },
    goal: solved,
  },
  {
    lesson: "big67-parity-666",
    text: "바보토끼이빨 공식은",
    // 묶인 채로 엣지 둘만 바뀐다
    goal: (p) => paired(p) && !solvedAnyTop(p),
  },
];

function topCornersAnyTop(p: Look): boolean {
  return headlights(p).length === 4;
}

const TOKEN = /(?:\d(?:-\d)?)?[URFDLBMESxyzurfdlb]w?(?:2'?|')?(?![A-Za-z·])/g;

/** 보기의 글을 칠 수로 바꾼다 */
function movesOf(choice: string, t: Try): string[] {
  // 「Uw'」가 「Uw」로 읽히지 않게 가장 긴 첫머리를 고른다
  const key = Object.keys(t.moves ?? {})
    .filter((k) => choice.startsWith(k))
    .sort((a, b) => b.length - a.length)[0];
  if (key !== undefined) return [t.moves?.[key] as string | string[]].flat();
  const times = TIMES.findIndex((w) => w && choice.includes(`${w} 번`));
  let text = choice;
  for (const [name, alg] of Object.entries(t.names ?? {}))
    text = text.replace(name, ` ${alg} `);
  const alg = text.match(TOKEN)?.join(" ");
  const base = t.base && (choice.includes("거꾸로") ? back(t.base) : t.base);
  const one = alg ?? base;
  if (!one) throw new Error(`수를 못 읽었다: ${choice}`);
  return [beginner.reps(one, times > 0 ? times : 1)];
}

/** 그림에서 읽은 답(여럿이면 어느 말이든)과 같은 보기 하나. 똑같은 것이 없으면 그 글이 든 보기 */
function choiceOf(quiz: Quiz, wanted: string[]): string {
  const same = quiz.choices.filter((c) => wanted.includes(c));
  const found = same.length
    ? same
    : quiz.choices.filter((c) => wanted.some((w) => c.includes(w)));
  return found.length === 1
    ? (found[0] as string)
    : `맞는 보기 ${found.length}개(읽은 답: ${wanted.join(" / ")})`;
}

const checkSays = (quiz: Quiz, says: Says | undefined) => {
  for (const s of says?.(pictureOf(quiz)) ?? [])
    expect(quiz.question).toContain(s);
};

describe("그림에서 읽은 답이 정답이다", () => {
  it.each(READ)("%s: %s", (lesson, text, answer, says) => {
    const quiz = quizOf(lesson, text);
    checkSays(quiz, says);
    // 그림을 읽지 않는 답(개수·공식의 성질)은 섞는 그림이어도 된다
    const p = answer.length === 0 ? look(3, solvedCube(3)) : pictureOf(quiz);
    const found = [answer(p, quiz)].flat();
    expect(choiceOf(quiz, found)).toBe(quiz.answer);
  });
});

describe("보기대로 치면 정답만 목표에 닿는다", () => {
  it.each(TRY)("$lesson: $text", (t) => {
    const quiz = quizOf(t.lesson, t.text);
    checkSays(quiz, t.says);
    const start = pictureOf(quiz);
    const works = quiz.choices.filter((c) =>
      movesOf(c, t).some((alg) =>
        t.goal(
          look(
            start.size,
            turn(start.size, start.state, `${alg} ${t.rest ?? ""}`),
          ),
          start,
        ),
      ),
    );
    expect(works).toEqual([quiz.answer]);
  });
});

/** 다른 시험이 정답을 큐브(또는 단계 자료)로 다시 구하는 문제: 강과 물음 → 시험 파일. 정답 번호를 밀면 그 시험이 실패한다 */
const ELSEWHERE: [lesson: RegExp, question: RegExp, test: string][] = [
  [/-finale$/, /맞추는 차례로/, "finale"],
  [/^333-beginner-map$/, /몇째 단계|모두 몇 개/, "stage-map"],
  [/^333-start$/, /./, "pieces"],
  [/^333-piece-moves$/, /어느 쪽|방향으로|맞췄다고/, "pieces"],
  [/^333-picture-centers$/, /어느 것/, "picture-lessons"],
  [/^333-safe-turns$/, /./, "flow-beginner"],
  [/^333-tf-/, /어떻게 잡아야/, "twist-first-grip"],
  [/^333-f2l-/, /./, "f2l-teach"],
  [/^cfop-f2l-pair$/, /붙었나요|어느 쪽에서/, "flow-advanced"],
  [/^cfop-oll-(?!recognize)/, /어느 것/, "cfop-oll-lessons"],
  [/^cfop-oll-recognize$/, /코너 블럭이 없어요/, "cfop-oll-lessons"],
  [/^cfop-pll-diagonal$/, /어느 것/, "cfop-pll-lessons"],
  [/^cfop-pll-recognize$/, /이 큐브는 어느 것/, "cfop-pll-lessons"],
  [/^cfop-1lll-o/, /./, "cfop-1lll-lessons"],
  [/^cfop-1lll-intro$/, /윗면 돌리기는/, "cfop-1lll-lessons"],
  [/^zz-coll-/, /^모양대로 쥐었어요/, "zz-coll-lessons"],
  [/^zz-zbll-/, /^모양대로 쥐었어요|기준 스티커와/, "zz-zbll-lessons"],
  [/^yau-(?!finish)/, /./, "yau-path"],
  [/^yau-finish$/, /자리가 바뀐 것/, "yau-path"],
  [/^444-pieces$/, /무슨 색/, "basics-sizes"],
  [/^555-centers$/, /대각선 자리/, "flow-advanced"],
  [/^bld-(edges|corners)$/, /글자는|준비 수는/, "flow-advanced"],
  [/^bld-letters$/, /코너 스티커의 글자는/, "flow-advanced"],
  [/^bld-corners$/, /돌아갔어요/, "flow-advanced"],
];

/** 큐브로 구할 수 없어 사람이 물음·보기·설명을 함께 읽고 맞는지 본 문제(2026-12-24): 갈래 → [강, 물음의 일부] */
const READ_BY_HAND: Record<string, [string, string][]> = {
  "해법의 차례와 단계가 하는 일": [
    ["222-from333-corners", "2×2에는 없는 단계"],
    ["222-from333-map", "어느 단계와 같을까요"],
    ["222-ortega", "첫 단계에서 할 일"],
    ["333-2look-intro", "아래 두 층은 어떻게 맞출까요"],
    ["333-2look-intro", "모두 위를 보게 하는 단계"],
    ["333-2look-map", "방향은 언제 맞출까요"],
    ["333-corners-first-map", "어떤 모습일까요"],
    ["333-twist-first-map", "무엇부터 맞출까요"],
    ["444-pieces", "무엇부터 맞출까요"],
    ["444-pieces", "축소법의 차례"],
    ["555-pieces", "축소법의 차례"],
    ["cfop-full", "공식을 몇 번"],
    ["cfop-map", "먼저 맞추는 것은"],
    ["cfop-overview", "한꺼번에 맞추는 단계"],
    ["cfop-overview", "흰 십자는 어디에"],
    ["cfop-overview", "마지막 층은 어떻게"],
    ["bld-op-map", "큐브를 보는 때"],
    ["roux-fb", "가장 먼저 넣는 조각"],
  ],
  "그 단계에서 보는 것": [
    ["222-first-layer-up", "다 됐는지 어떻게"],
    ["222-from333-first-layer-up", "다 됐는지 어떻게"],
    ["222-from333-first-layer-up", "첫 층이 틀렸을까요"],
    ["222-from333-corners", "제자리를 무엇으로"],
    ["222-pieces", "제자리는 무엇으로"],
    ["333-2look-cross", "보는 것은"],
    ["333-2look-intro", "보고 고르는 것은"],
    ["333-ll-cross", "보는 것은"],
    ["333-one-alg-eo", "보는 것은"],
    ["333-tf-eo", "보는 것은"],
    ["333-cf-intro", "무엇을 지켜야"],
    ["333-cf-intro", "제자리는 무엇으로"],
    ["333-white-cross", "어디로 올려야"],
    ["333-piece-moves", "무엇을 옮길까요"],
    ["333-cross-eight", "먼저 할 일은"],
    ["555-centers", "초록 센터를 만들 면은"],
  ],
  "돌리는 층과 공식의 성질": [
    ["222-beginner-map", "쓰는 공식은"],
    ["222-from333-corners", "그대로 쓸 수 있는 것"],
    ["222-from333-corners", "2×2에서 써도 될까요"],
    ["333-2look-intro", "친 뒤 아래 두 층은"],
    ["333-notation", "R'은 어떻게"],
    ["333-notation", "무엇이 다를까요"],
    ["333-picture-centers", "하나만 90° 돌아"],
    ["333-cross-eight", "몇 수 안에"],
    ["444-centers", "Rw는 어떻게"],
    ["444-as-333", "2R2는 어떻게"],
    ["444-as-333", "패리티는 무엇일까요"],
    ["444-reduction-map", "4×4에서만 생길 수"],
    ["555-as-333", "돌리는 것은"],
    ["555-as-333", "1개나 3개일 수"],
    ["555-reduction-map", "움직이지 않는 칸"],
    ["big67-centers", "움직이지 않는 것은"],
    ["big67-edges", "안쪽 겹 자리로 옮길 수"],
    ["big67-edges", "나오지 않는 것은"],
    ["big67-parity-666", "무엇이 다를까요"],
    ["petrus-f2l-finish", "돌리는 면은"],
    ["roux-map", "LSE에서 돌리는 것은"],
    ["zz-f2l", "쓰지 않는 것은"],
    ["zz-intro", "어느 면만"],
    ["zz-map", "돌리는 면은"],
  ],
  "다음에 할 일과 까닭": [
    ["333-cross-last", "아랫면을 돌렸다면"],
    ["333-white-cross", "그대로인 까닭"],
    ["444-as-333", "제자리 코너가 꼭 둘"],
    ["444-centers", "아랫면에 있으면"],
    ["444-centers", "U를 친 다음"],
    ["444-edges", "어디에서 묶을까요"],
    ["555-last-two-edges", "어디서 묶을까요"],
    ["big67-centers", "쓰지 않는 것은"],
    ["big67-edges", "먼저 모으는 것은"],
    ["bld-letters", "어떻게 할까요"],
    ["cfop-f2l-pair", "기본 넣기가 아닌 모양"],
  ],
};

/** 물음이 말한 상황과 그림을 quiz-pictures.test.ts가 견주는 문제 */
const PICTURE_TEST: [string, string][] = [
  ["222-intro", "앞-오른쪽 위에 올"],
  ["333-ll-edges", "둘이 마주 보면"],
  ["zz-eo", "둘 다 앞면에"],
  ["zz-eoline", "아래-오른쪽에 있으면"],
  ["zz-f2l", "흰-빨강 엣지 블럭이 위-앞에"],
  ["zz-f2l", "짝 엣지 블럭이 아래-오른쪽"],
  ["bld-letters", "버퍼 자리 윗면"],
  ["bld-parity", "엣지 블럭을 다 보낸 뒤"],
  ["444-centers", "앞면 왼쪽 위에 있어요"],
  ["444-centers", "빨간 센터 블럭이 아랫면에"],
  ["444-centers", "오른쪽에는 무슨 색"],
  ["444-edges", "뒤-오른쪽 줄의 위에"],
  ["444-edges", "그럴 때는"],
  ["444-as-333", "제자리 코너가 꼭 둘"],
  ["555-centers", "아랫면 뒤 십자 칸"],
  ["big67-centers", "윗면 3L 층은 이미"],
  ["big67-centers", "바로 뒤쪽 칸에"],
  ["big67-edges", "안쪽 겹 날개 둘만"],
  ["big67-parity-666", "바깥 겹 날개 둘만"],
  ["big67-parity-666", "위를 보는 노란 엣지가 셋"],
];

const when = (ok: boolean, text: string) => [
  ok ? text : `그림이 다르다: ${text}`,
];
/** 앞-오른쪽 위나 아래 코너 자리의 흰 스티커가 보는 쪽 */
function whiteCorner(p: Look, level: "U" | "D"): string {
  const e = rim(p);
  const y = level === "U" ? e : -e;
  return WAY[
    [level, "F", "R"].find((f) => p.at(f, e, y, e) === W) as string
  ] as string;
}
/** 5×5 앞쪽 두 줄의 날개 짝이 서로 자리만 바뀌었나(가운데 엣지 블럭은 맞다) */
function swappedWings(p: Look): boolean {
  return (["FR", "FL", "BR", "BL"] as const).some((line) => {
    const up = wingFacing(p, line, 1);
    const mid = wingFacing(p, line, 0);
    const down = wingFacing(p, line, -1);
    return up.join() === down.join() && up.join() === [...mid].reverse().join();
  });
}
function wingFacing(p: Look, line: string, y: number): number[] {
  const x = line[1] === "R" ? 2 : -2;
  const z = line[0] === "F" ? 2 : -2;
  return [p.at(line[0] as string, x, y, 0), p.at(line[1] as string, 0, y, z)];
}
/** 위 층이나 아래 층 엣지 자리에서 날개 둘만 바뀐 엣지가 하나인가 */
const topIsPaired = (p: Look) =>
  SIDES.every((f) => {
    const line = [-1, 0, 1].map((v) => {
      const [x, z] = f === "F" || f === "B" ? [v, 0] : [0, v];
      return p.at(f, x, 2, z);
    });
    return new Set(line).size === 1;
  });

/** 정답과 따로, 물음이 말한 상황을 그림에서 읽어 견준다 */
const SITUATION: [lesson: string, text: string, says: Says][] = [
  [
    "333-first-corners-up",
    "흰 십자가 흐트러졌어요",
    (p) => when(!cross(p), "흰 십자가 흐트러졌어요"),
  ],
  [
    "333-ll-edges",
    "어떻게 쥘까요",
    (p) => [`둘이 ${pairNames(solvedEdges(p))[0]}이에요`],
  ],
  [
    "333-ll-corner-place",
    "하나도 없어요. 어떻게",
    (p) => when(placedCorners(p) === 0, "하나도 없어요"),
  ],
  [
    "333-ll-corner-twist",
    "어떻게 앞-오른쪽 위로",
    (p) => when(!twoLayers(p), "아래 두 층이 흐트러졌어요"),
  ],
  [
    "333-tf-ep",
    "둘이 이웃해 있으면",
    (p) => [`${pairNames(solvedEdges(p))[0]} 엣지 블럭이 제자리예요`],
  ],
  [
    "333-tf-place",
    "제자리 코너 블럭이 없어요",
    (p) => when(placedCorners(p) === 0, "제자리 코너 블럭이 없어요"),
  ],
  [
    "333-one-alg-place",
    "제자리 코너 블럭이 없어요",
    (p) => when(placedCorners(p) === 0, "제자리 코너 블럭이 없어요"),
  ],
  [
    "333-one-alg-ep",
    "하나만 맞는 방향이 없으면",
    (p) =>
      when(
        AUF.every(
          (a) => solvedEdges(look(3, turn(3, p.state, a))).length !== 1,
        ),
        "하나만 맞는 방향이 없으면",
      ),
  ],
  ...["222-first-layer-up", "222-from333-first-layer-up"].flatMap(
    (l): [string, string, Says][] => [
      [
        l,
        "앞-오른쪽 아래 코너 블럭은",
        (p) => [`흰색이 ${whiteCorner(p, "D")}를 봐요`],
      ],
      [
        l,
        "앞-오른쪽 위 코너 블럭은 제자리에",
        (p) => [`흰색이 ${whiteCorner(p, "U")}을 봐요`],
      ],
    ],
  ),
  [
    "222-from333-first-layer-up",
    "첫 층이 틀렸을까요",
    (p) => [
      ...when(
        SIDES.every((f) => {
          const side = [-0.5, 0.5].map((v) =>
            f === "F" || f === "B" ? p.at(f, v, -0.5, 0) : p.at(f, 0, -0.5, v),
          );
          return (
            side[0] === side[1] &&
            [-0.5, 0.5].every((x) =>
              [-0.5, 0.5].every((z) => p.at("D", x, 0, z) === W),
            )
          );
        }),
        "아래 층 흰 코너 넷은 서로 바르게 이웃해",
      ),
      ...when(!solved(p), "아직 제자리가 아니에요"),
    ],
  ],
  [
    "222-from333-corner-place",
    "꼭 하나인 자리가 없어요",
    (p) =>
      when(!placedByTurn(p).includes(1), "제자리가 꼭 하나인 자리가 없어요"),
  ],
  [
    "333-cross-order",
    "차례가 서로 어긋나",
    (p) => {
      const down = SIDE_COLORS.map((c) => [W, c]).filter(
        (e) => pieceAt(p.state, e).ref === "D",
      );
      return [
        // 차례가 어긋난 둘이 보이면 된다(아래 층에 하나 더 있어도 된다)
        ...when(down.length >= 2, "아래 층 흰 엣지 블럭 둘"),
        ...when(
          ["", "D", "D2", "D'"].every(
            (d) => !pieces(look(3, turn(3, p.state, d)), down),
          ),
          "차례가 서로 어긋나",
        ),
      ];
    },
  ],
  [
    "333-2look-edges",
    "앞·뒤 엣지 블럭끼리",
    (p) =>
      when(
        SIDES.every((f) => row(p, f)[1] === centerOf(p, OPPOSITE[f] as string)),
        "앞·뒤 엣지 블럭끼리, 왼쪽·오른쪽 엣지 블럭끼리 바뀌었어요",
      ),
  ],
  [
    "cfop-pll-diagonal",
    "헤드라이트가 없어요",
    (p) => when(headlights(p).length === 0, "헤드라이트가 없어요"),
  ],
  [
    "cfop-oll-recognize",
    "위를 보는 코너 블럭이 없어요",
    (p) => [
      `노란 엣지 블럭이 ${shape(p)}`,
      ...when(yellowCorners(p).length === 0, "위를 보는 코너 블럭이 없어요"),
    ],
  ],
  [
    "roux-sb",
    "왼쪽 블록이 다 됐어요",
    (p) =>
      when(
        pieces(p, [
          [W, R],
          [G, R],
          [R, B],
          [W, G, R],
          [W, R, B],
        ]) && centerOf(p, "L") === R,
        "왼쪽 블록이 다 됐어요",
      ),
  ],
  [
    "333-cf-corners",
    "제자리가 하나만 되지 않아요",
    (p) => when(!placedByTurn(p).includes(1), "제자리가 하나만 되지 않아요"),
  ],
  [
    "333-cf-edges",
    "흰 스티커가 오른쪽을 보는",
    (p) => when(p.at("R", 0, 0, -1) === W, "흰 스티커가 오른쪽을 보는"),
  ],
  [
    "333-cf-edges",
    "노란 스티커가 앞을 보는",
    (p) => when(p.at("F", -1, 0, 0) === Y, "노란 스티커가 앞을 보는"),
  ],
  [
    "444-centers",
    "2R을 쳤더니",
    (p) =>
      when(
        [-0.5, 0.5].every(
          (z) => p.at("U", -0.5, 0, z) === W && p.at("U", 0.5, 0, z) !== W,
        ),
        "흰 센터가 흐트러졌어요",
      ),
  ],
  [
    "555-edges",
    "앞-왼쪽 아래에",
    (p) =>
      when(
        wing(p, "FR", -1, 2).join() === wing(p, "FL", -1, 2).join(),
        "하나는 앞-오른쪽 아래에, 다른 하나는 앞-왼쪽 아래에",
      ),
  ],
  [
    "555-edges",
    "서로 자리가 바뀐",
    (p) => when(swappedWings(p), "앞-오른쪽에 모였는데 서로 자리가 바뀐 채"),
  ],
  [
    "555-last-two-edges",
    "어디서 묶을까요",
    (p) =>
      when(topIsPaired(p) && !paired(p), "위·아래 층이 묶인 엣지로 찼어요"),
  ],
  [
    "555-last-two-edges",
    "양쪽 날개만",
    (p) =>
      when(
        centersSolved(5, p.state) && unpairedEdgeLines(5, p.state) === 1,
        "양쪽 날개만 서로 바뀌었어요",
      ),
  ],
  [
    "555-as-333",
    "센터가 갈라졌어요",
    (p) => when(!centersSolved(5, p.state), "센터가 갈라졌어요"),
  ],
  [
    "bld-letters",
    "글자가 끊겼는데",
    (p) => {
      const after = turn(3, p.state, sendEdges("C U"));
      const buffer = pieceAt(after, [W, R]);
      return when(
        buffer.slot === "RU" && buffer.ref === "R" && !isSolved(3, after),
        "버퍼 조각이 뒤집힌 채 나와",
      );
    },
  ],
  [
    "bld-letters",
    "제자리에서 뒤집혔어요",
    (p) =>
      when(
        p.at("R", 0, 1, 0) === W && p.at("F", 0, 1, 0) === W,
        "버퍼와 위-앞 엣지 블럭이 제자리에서 뒤집혔어요",
      ),
  ],
  [
    "bld-corners",
    "돌아갔어요",
    (p) =>
      when(
        [
          [W, G, R],
          [W, O, B],
        ].every((c) => !pieceSolved(p.state, c)) &&
          pieceAt(p.state, [W, G, R]).slot === "FRU" &&
          pieceAt(p.state, [W, O, B]).slot === "BLU",
        "버퍼와 위-앞-오른쪽 코너 블럭이 제자리에서 돌아갔어요",
      ),
  ],
];

/** 상황을 말하는 꼴이지만 그림과 견줄 것이 없는 물음: 까닭 → [강, 물음] */
const SAID_OK: Record<string, [RegExp, RegExp][]> = {
  "쥔 모양은 그 강의 시험이 열람 표 그림과 견준다": [
    [/^(zz-coll|zz-zbll|cfop-1lll)-/, /^모양대로 쥐었어요/],
  ],
  "「치면·돌리면·마치면」: 지금 상황이 아니라 앞으로 할 일을 묻는다": [
    [/^(cfop-1lll-o|zz-zbll-)/, /공식만 치면/],
    [/^yau-/, /[치올]면/],
    [/^333-white-cross$/, /이대로 F2를 치면/],
    [/^333-first-corners-up$/, /끝까지 치면/],
    [/^333-one-alg-intro$/, /트위스트를 (몇 번 )?치면/],
    [/^333-cf-intro$/, /끝까지 치면/],
    [/^333-corners-first-map$/, /마치면/],
    [/^444-pieces$/, /센터를 모으면/],
  ],
  "해법이나 공식의 일반 사실이라 특정한 상황이 없다": [
    [/^222-from333-corners$/, /2×2에서 써도/],
    [/^333-beginner-map$/, /몇째 단계/],
    [/^333-2look-map$/, /언제 맞출까요/],
    [/^cfop-map$/, /먼저 맞추는 것/],
    [/^zz-intro$/, /어느 면만/],
    [/^big67-centers$/, /쓰지 않는 것은/],
    [/^bld-op-map$/, /큐브를 보는 때/],
  ],
};

describe("정답을 본 곳", () => {
  const here = [
    ...READ.map((r) => quizOf(r[0], r[1]).where),
    ...TRY.map((t) => quizOf(t.lesson, t.text).where),
  ];
  const byHand = Object.values(READ_BY_HAND)
    .flat()
    .map(([lesson, text]) => quizOf(lesson, text).where);
  const elsewhere = (q: Quiz) =>
    ELSEWHERE.some(([l, t]) => l.test(q.lesson) && t.test(q.question));

  it("모든 문제는 위 두 표, 다른 시험, 사람이 읽은 목록 가운데 한 곳에서 정답을 본다", () => {
    const seen = new Set([...here, ...byHand]);
    expect(
      QUIZZES.filter((q) => !seen.has(q.where) && !elsewhere(q)).map(
        (q) => `${q.where}: ${q.question}`,
      ),
    ).toEqual([]);
  });

  it("상황을 말하는 물음은 그림과 견주거나(says, quiz-pictures.test.ts) 까닭을 적은 목록에 있다", () => {
    // 「~요.」로 끝나는 문장이나 「~면」·「~때」로 상황을 먼저 말하는 물음
    const situation = /요\. |[가-힣]*[있없하보치지되르가쥐으]면[ ,?]|때는/;
    const compared = new Set([
      ...READ.filter((r) => r[3]).map((r) => quizOf(r[0], r[1]).where),
      ...TRY.filter((t) => t.says).map((t) => quizOf(t.lesson, t.text).where),
      ...PICTURE_TEST.map((r) => quizOf(...r).where),
      ...SITUATION.map((r) => quizOf(r[0], r[1]).where),
    ]);
    const fine = (q: Quiz) =>
      Object.values(SAID_OK)
        .flat()
        .some(([l, t]) => l.test(q.lesson) && t.test(q.question));
    expect(
      QUIZZES.filter(
        (q) => situation.test(q.question) && !compared.has(q.where) && !fine(q),
      ).map((q) => `${q.where}: ${q.question}`),
    ).toEqual([]);
  });

  it("그림과 견줄 것이 없다고 적은 물음이 실제로 있다", () => {
    for (const [l, t] of Object.values(SAID_OK).flat())
      expect(
        QUIZZES.some((q) => l.test(q.lesson) && t.test(q.question)),
        `${l} ${t}`,
      ).toBe(true);
  });

  it.each(SITUATION)("물음이 말한 상황이 그림에 있다: %s %s", (l, t, says) => {
    checkSays(quizOf(l, t), says);
  });

  it("적어 둔 다른 시험 파일이 있고, 거기에 맡긴 문제도 있다", () => {
    const files = Object.keys(import.meta.glob("./*.test.ts"));
    for (const [lesson, text, test] of ELSEWHERE) {
      expect(files).toContain(`./${test}.test.ts`);
      expect(
        QUIZZES.some((q) => lesson.test(q.lesson) && text.test(q.question)),
        `${lesson} ${text}`,
      ).toBe(true);
    }
  });

  it("같은 문제를 표와 목록에 두 번 적지 않는다", () => {
    const all = [...here, ...byHand];
    expect(all.filter((w, i) => all.indexOf(w) !== i)).toEqual([]);
  });

  it("큐브로 다시 구하는 문제는 사람이 읽은 목록에 두지 않는다", () => {
    expect(
      byHand.filter((w) =>
        elsewhere(QUIZZES.find((q) => q.where === w) as Quiz),
      ),
    ).toEqual([]);
  });
});
