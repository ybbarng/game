// 2×2 배우기 문제의 정답과 상황을 큐브에서 읽는 표(quiz-answers-222.test.ts)
import { cubeTopology, OPPOSITE_FACE, solvedCube } from "@game/cube-engine";

import { CORNER_CYCLE, CORNER_CYCLE_BACK } from "./beginner-path";
import { type Look, look, type Quiz, turn } from "./quiz-fixture";
import {
  byTop,
  COLOR,
  COUNT,
  HOLDS,
  headlights,
  placedCorners,
  type QuizTable,
  R,
  rim,
  type Says,
  SIDES,
  solved,
  topTurns,
  W,
  WAY,
  when,
  Y,
  yellowCorners,
} from "./quiz-read-fixture";

/** 앞-오른쪽 위나 아래 코너 자리의 흰 스티커가 보는 쪽 */
function whiteCorner(p: Look, level: "U" | "D"): string {
  const e = rim(p);
  const y = level === "U" ? e : -e;
  return WAY[
    [level, "F", "R"].find((f) => p.at(f, e, y, e) === W) as string
  ] as string;
}
/** 아랫면이 모두 흰색이고 옆면 아랫줄이 두 칸씩 같은 색 */
const lowerLayer = (p: Look) =>
  SIDES.every((f) => {
    const side = [-0.5, 0.5].map((v) =>
      f === "F" || f === "B" ? p.at(f, v, -0.5, 0) : p.at(f, 0, -0.5, v),
    );
    return side[0] === side[1];
  }) &&
  [-0.5, 0.5].every((x) => [-0.5, 0.5].every((z) => p.at("D", x, 0, z) === W));
/** 그 공식을 친 뒤 코너 스티커의 색(면과 앞뒤·좌우·위아래 쪽으로 견준다) */
const cornersAfter = (n: number, alg: string) => {
  const p = look(n, turn(n, solvedCube(n), alg));
  return p.topo.pieces
    .filter((x) => x.stickers.length === 3)
    .flatMap((x) => x.stickers)
    .map((i) => {
      const s = p.topo.stickers[i];
      return `${s?.face}:${s?.position.map(Math.sign)}=${p.colors[i]}`;
    })
    .sort()
    .join();
};
const CYCLES = [CORNER_CYCLE, CORNER_CYCLE_BACK];

export const TABLE_222: QuizTable = {
  read: [
    [
      "222-intro",
      "빨강의 맞은편",
      (p) =>
        COLOR[
          p.colors[
            p.topo.stickers.findIndex((s) => s.face === OPPOSITE_FACE[1])
          ] as number
        ] as string,
      (p) =>
        when(
          p.colors[p.topo.stickers.findIndex((s) => s.face === 1)] === R,
          "빨강",
        ),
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
      "222-pieces",
      "모두 몇 개",
      () => `코너 블럭 ${cubeTopology(2).pieces.length}개`,
    ],
    [
      "222-from333-corners",
      "2×2에서 써도 될까요",
      (_: Look, q: Quiz) => {
        const alg = q.question.split("는 ")[0] as string;
        return cornersAfter(2, alg) === cornersAfter(3, alg)
          ? "네, 2×2에는"
          : "아니요";
      },
    ],
    [
      "222-from333-first-layer-up",
      "첫 층이 틀렸을까요",
      (p) => (lowerLayer(p) ? "아니요, 첫 층은 맞아요" : "네, 처음부터"),
      (p) => when(!solved(p), "아직 제자리가 아니에요"),
    ],
  ],
  data: [],
  tries: [
    ...["222-first-layer-up", "222-from333-first-layer-up"].flatMap(
      (lesson) => [
        {
          lesson,
          text: "앞-오른쪽 아래 코너 블럭은",
          goal: solved,
          says: ((p) => [`흰색이 ${whiteCorner(p, "D")}를 봐요`]) as Says,
        },
        {
          lesson,
          text: "앞-오른쪽 위 코너 블럭은 제자리에",
          goal: solved,
          says: ((p) => [`흰색이 ${whiteCorner(p, "U")}을 봐요`]) as Says,
        },
      ],
    ),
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
      lesson: "222-from333-corner-place",
      text: "제자리 코너가 둘",
      moves: {
        "U를 돌려 제자리가 꼭 하나인 자리를 찾아요": (p) =>
          topTurns(p, placedCorners, 1).flatMap((u) =>
            HOLDS.flatMap((y) => CYCLES.map((alg) => `${u} ${y} ${alg}`)),
          ),
        "그대로 공식 U R U' L' U R' U' L을 쳐요": CORNER_CYCLE,
      },
      untried: {
        "처음부터 다시 해요":
          "다시 맞추는 수가 정해져 있지 않고, 맞춘 첫 층을 다 버린다",
      },
      goal: (p) => byTop(p, placedCorners).includes(4),
      says: (p) => [
        `제자리 코너가 ${COUNT[placedCorners(p)]?.replace("하나도 없음", "없음")}`,
      ],
    },
    {
      lesson: "222-from333-corner-place",
      text: "꼭 하나인 자리가 없어요",
      moves: {
        "U를 돌려 제자리가 없는 곳에서 공식을 한 번 치고, 다시 하나인 곳을 찾아요":
          (p) =>
            topTurns(p, placedCorners, 0).map((u) => `${u} ${CORNER_CYCLE}`),
        "U를 돌려 제자리가 둘인 곳에 두고, 다음 단계인 코너 방향으로 가요": (
          p,
        ) => topTurns(p, placedCorners, 2),
      },
      // 다음 단계(코너 방향)는 자리를 바꾸지 않으니, 넷이 맞거나 하나만 맞는 곳이 있어야 끝까지 간다
      goal: (p) => byTop(p, placedCorners).some((n) => n === 1 || n === 4),
      says: (p) =>
        when(
          !byTop(p, placedCorners).includes(1),
          "제자리가 꼭 하나인 자리가 없어요",
        ),
    },
  ],
  situation: [],
};
