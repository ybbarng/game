// F2L(First Two Layers, 아래 두 층 한꺼번에) 41 상황. 모두 앞-오른쪽 자리(FR)에 짝을 넣는 공식이다.
// 다른 자리는 큐브를 y로 돌려 같은 공식을 쓴다. 공식 앞의 U는 짝을 알맞은 자리로 옮기는 준비 돌리기다.
//
// 번호와 차례는 solvethecube.com 「Algorithms」의 F2L 41가지 표 번호다(2026-12-14 열어 대조, 시험 자료 `__test__/f2l-source.ts`).
// 경우 id(`f2l-1` 등)는 2026-11-04에 처음 옮길 때의 번호라 표 번호와 다르다. id는 공식 연습 기록·내 공식·Cubie 앱 연습 자료가
// 가리키는 열쇠라 바꾸지 않는다(docs/47 16-88). 이름은 갈래 강의 모양 한 줄(`f2l-teach.ts` `f2lCaption`)과 같은 말이고,
// f2l-teach.test.ts가 엔진으로 잰 모양 한 줄·표 번호와 같은지 본다. 공식은 처음 옮긴 그대로이고 f2l.test.ts가 41 상황이 서로
// 다르고 다른 칸을 지키는지 시뮬레이터로 확인한다.
import { NAME_DOT } from "@/lib/bracket-josa";

import type { AlgCase } from "./types";

/** 묶음: 코너와 엣지가 위층에 있나, 넣을 자리에 있나(F2L 자리는 「칸」이 아니라 「자리」, docs/47 1-1) */
export const F2L_GROUPS = {
  "corner-top/edge-top": "코너·엣지 모두 위층",
  "corner-top/edge-slot": "코너는 위층, 엣지는 자리에",
  "corner-slot/edge-top": "코너는 자리에, 엣지는 위층",
  "corner-slot/edge-slot": "둘 다 자리에 있지만 틀림",
} as const;

/**
 * `no`: 출처 표 번호(이름 앞 번호), `id`: 경우 id 번호(`f2l-<id>`, 바꾸지 않는다). `shape`은 읽기 쉽게 「 · 」로 적고, 이름에서는
 * 「·」 앞을 줄바꿈 없는 빈칸으로 바꾼다(`NAME_DOT`, `f2lCaption`과 같은 글)
 */
const f2l = (
  no: number,
  id: number,
  group: keyof typeof F2L_GROUPS,
  shape: string,
  algs: string[],
): AlgCase => ({
  id: `f2l-${id}`,
  set: "f2l",
  name: `F2L ${no} ${shape.replace(" · ", NAME_DOT)}`,
  group,
  algs,
});

const TOP = "corner-top/edge-top";
const CORNER_IN = "corner-slot/edge-top";
const EDGE_IN = "corner-top/edge-slot";
const BOTH_IN = "corner-slot/edge-slot";

export const F2L_CASES: AlgCase[] = [
  // 1~4: 기본 넣기
  f2l(1, 4, TOP, "코너 블럭 흰색 오른쪽 · 엣지 블럭 위-뒤, 초록이 위", [
    "R U R'",
  ]),
  f2l(2, 3, TOP, "코너 블럭 흰색 앞 · 엣지 블럭 위-왼쪽, 주황이 위", [
    "F' U' F",
  ]),
  f2l(3, 1, TOP, "코너 블럭 흰색 앞 · 엣지 블럭 위-오른쪽, 초록이 위", [
    "U R U' R'",
  ]),
  f2l(4, 2, TOP, "코너 블럭 흰색 오른쪽 · 엣지 블럭 위-앞, 주황이 위", [
    "U' F' U F",
  ]),
  // 5~16: 코너 블럭 흰색이 옆
  f2l(5, 14, TOP, "코너 블럭 흰색 오른쪽 · 엣지 블럭 위-오른쪽, 초록이 위", [
    "U' R U' R' U R U R'",
  ]),
  f2l(6, 13, TOP, "코너 블럭 흰색 앞 · 엣지 블럭 위-앞, 주황이 위", [
    "U F' U F U' F' U' F",
  ]),
  f2l(7, 10, TOP, "코너 블럭 흰색 오른쪽 · 엣지 블럭 위-왼쪽, 초록이 위", [
    "U' R U R' U R U R'",
  ]),
  f2l(8, 9, TOP, "코너 블럭 흰색 앞 · 엣지 블럭 위-뒤, 주황이 위", [
    "U' R U' R' U F' U' F",
  ]),
  f2l(9, 12, TOP, "코너 블럭 흰색 오른쪽 · 엣지 블럭 위-앞, 초록이 위", [
    "R U' R' U R U' R' U2 R U' R'",
  ]),
  f2l(10, 11, TOP, "코너 블럭 흰색 앞 · 엣지 블럭 위-오른쪽, 주황이 위", [
    "U' R U2 R' U F' U' F",
  ]),
  f2l(11, 16, TOP, "코너 블럭 흰색 오른쪽 · 엣지 블럭 위-오른쪽, 주황이 위", [
    "R U' R' U2 F' U' F",
  ]),
  f2l(12, 15, TOP, "코너 블럭 흰색 앞 · 엣지 블럭 위-앞, 초록이 위", [
    "R' D' R U' R' D R U R U' R'",
  ]),
  f2l(13, 8, TOP, "코너 블럭 흰색 오른쪽 · 엣지 블럭 위-뒤, 주황이 위", [
    "U F' U2 F U2 F' U F",
  ]),
  f2l(14, 7, TOP, "코너 블럭 흰색 앞 · 엣지 블럭 위-왼쪽, 초록이 위", [
    "U' R U2 R' U2 R U' R'",
  ]),
  f2l(15, 6, TOP, "코너 블럭 흰색 오른쪽 · 엣지 블럭 위-왼쪽, 주황이 위", [
    "U F' U' F U2 F' U F",
  ]),
  f2l(16, 5, TOP, "코너 블럭 흰색 앞 · 엣지 블럭 위-뒤, 초록이 위", [
    "U' R U R' U2 R U' R'",
  ]),
  // 17~24: 코너 블럭 흰색이 위
  f2l(17, 17, TOP, "코너 블럭 흰색 위 · 엣지 블럭 위-오른쪽, 초록이 위", [
    "R U2 R' U' R U R'",
  ]),
  f2l(18, 18, TOP, "코너 블럭 흰색 위 · 엣지 블럭 위-앞, 주황이 위", [
    "F' U2 F U F' U' F",
  ]),
  f2l(19, 19, TOP, "코너 블럭 흰색 위 · 엣지 블럭 위-뒤, 초록이 위", [
    "U R U2 R' U R U' R'",
  ]),
  f2l(20, 20, TOP, "코너 블럭 흰색 위 · 엣지 블럭 위-왼쪽, 주황이 위", [
    "U' F' U2 F U' F' U F",
  ]),
  f2l(21, 21, TOP, "코너 블럭 흰색 위 · 엣지 블럭 위-왼쪽, 초록이 위", [
    "U2 R U R' U R U' R'",
  ]),
  f2l(22, 22, TOP, "코너 블럭 흰색 위 · 엣지 블럭 위-뒤, 주황이 위", [
    "U2 F' U' F U' F' U F",
  ]),
  f2l(23, 23, TOP, "코너 블럭 흰색 위 · 엣지 블럭 위-앞, 초록이 위", [
    "U R U' R' U' R U' R' U R U' R'",
  ]),
  f2l(24, 24, TOP, "코너 블럭 흰색 위 · 엣지 블럭 위-오른쪽, 주황이 위", [
    "F U R U' R' F' R U' R'",
  ]),
  // 25~30: 엣지 블럭이 자리에
  f2l(25, 34, EDGE_IN, "코너 블럭 흰색 오른쪽 · 엣지 블럭이 자리에, 맞게", [
    "U R U R' U2 R U R'",
  ]),
  f2l(26, 33, EDGE_IN, "코너 블럭 흰색 앞 · 엣지 블럭이 자리에, 맞게", [
    "U' R U' R' U2 R U' R'",
  ]),
  f2l(27, 36, EDGE_IN, "코너 블럭 흰색 오른쪽 · 엣지 블럭이 자리에, 뒤집혀", [
    "U F' U' F U' R U R'",
  ]),
  f2l(28, 35, EDGE_IN, "코너 블럭 흰색 앞 · 엣지 블럭이 자리에, 뒤집혀", [
    "U2 R U' R' U' F' U' F",
  ]),
  f2l(29, 31, EDGE_IN, "코너 블럭 흰색 위 · 엣지 블럭이 자리에, 뒤집혀", [
    "U' R' F R F' R U' R'",
  ]),
  f2l(30, 32, EDGE_IN, "코너 블럭 흰색 위 · 엣지 블럭이 자리에, 맞게", [
    "U R U' R' U R U' R' U R U' R'",
  ]),
  // 31~36: 코너 블럭이 자리에
  f2l(
    31,
    26,
    CORNER_IN,
    "코너 블럭이 자리에, 흰색 아래 · 엣지 블럭 위-앞, 주황이 위",
    ["U R U' R' F R' F' R"],
  ),
  f2l(
    32,
    25,
    CORNER_IN,
    "코너 블럭이 자리에, 흰색 아래 · 엣지 블럭 위-오른쪽, 초록이 위",
    ["U' R' F R F' R U R'"],
  ),
  f2l(
    33,
    28,
    CORNER_IN,
    "코너 블럭이 자리에, 흰색 오른쪽 · 엣지 블럭 위-앞, 주황이 위",
    ["F' U F U' F' U F"],
  ),
  f2l(
    34,
    27,
    CORNER_IN,
    "코너 블럭이 자리에, 흰색 앞 · 엣지 블럭 위-오른쪽, 초록이 위",
    ["R U' R' U R U' R'"],
  ),
  f2l(
    35,
    30,
    CORNER_IN,
    "코너 블럭이 자리에, 흰색 오른쪽 · 엣지 블럭 위-오른쪽, 초록이 위",
    ["R U R' U' R U R'"],
  ),
  f2l(
    36,
    29,
    CORNER_IN,
    "코너 블럭이 자리에, 흰색 앞 · 엣지 블럭 위-뒤, 주황이 위",
    ["R U' R' F' U' F"],
  ),
  // 37~41: 두 블럭 모두 자리에
  f2l(
    37,
    39,
    BOTH_IN,
    "코너 블럭이 자리에, 흰색 오른쪽 · 엣지 블럭이 자리에, 맞게",
    ["R U' R' U R U2 R' U R U' R'"],
  ),
  f2l(
    38,
    38,
    BOTH_IN,
    "코너 블럭이 자리에, 흰색 앞 · 엣지 블럭이 자리에, 맞게",
    ["R U' R' U' R U R' U2 R U' R'"],
  ),
  f2l(
    39,
    41,
    BOTH_IN,
    "코너 블럭이 자리에, 흰색 오른쪽 · 엣지 블럭이 자리에, 뒤집혀",
    ["R U' R' r U' r' U2 r U r'"],
  ),
  f2l(
    40,
    40,
    BOTH_IN,
    "코너 블럭이 자리에, 흰색 앞 · 엣지 블럭이 자리에, 뒤집혀",
    ["r U' r' U2 r U r' R U R'"],
  ),
  f2l(
    41,
    37,
    BOTH_IN,
    "코너 블럭이 자리에, 흰색 아래 · 엣지 블럭이 자리에, 뒤집혀",
    ["R2 U2 F R2 F' U2 R' U R'"],
  ),
];
