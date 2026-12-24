// 3×3 초보자 해법 셋(코너 방향 먼저·공식 하나로·코너 먼저) 문제의 정답과 상황을 큐브에서 읽는 표
// (quiz-answers-beginner.test.ts)
import * as beginner from "./beginner-path";
import { LAST_SLOT } from "./corners-first-path";
import * as oneAlg from "./one-alg-path";
import { type Look, look, turn } from "./quiz-fixture";
import {
  adjacent,
  back,
  byTop,
  COLOR,
  COUNT,
  centerOf,
  cross,
  edgesIn,
  facing,
  fewest,
  G,
  headlights,
  homeOfCorner,
  layerName,
  NEXT,
  pairNames,
  place,
  placedCorners,
  type QuizTable,
  R,
  type Read,
  shape,
  solved,
  solvedEdges,
  type Try,
  times,
  topCorners,
  topEdges,
  topTurns,
  twoLayers,
  W,
  WAY,
  when,
  Y,
  yellowCorners,
  yellowCross,
  yellowFace,
  yellowFR,
} from "./quiz-read-fixture";
import * as twistFirst from "./twist-first-path";
import { pieceAt } from "./zz-path";

const FR_WHITE = [W, G, R];

/** 앞-오른쪽 위(또는 아래)에 있는 흰 코너 블럭의 색(흰색 먼저) */
function frWhite(p: Look): number[] {
  const piece = NEXT.map((e) => [W, ...e]).find((c) =>
    ["FRU", "DFR"].includes(pieceAt(p.state, c).slot),
  );
  if (!piece) throw new Error("흰 코너 블럭이 없다");
  return piece;
}
/** 앞-오른쪽 아래에 있는 노란 코너 블럭의 색(노란색 먼저) */
const downCorner = (p: Look) =>
  NEXT.map((e) => [Y, ...e]).find(
    (c) => pieceAt(p.state, c).slot === "DFR",
  ) as number[];
const sideMatches = (p: Look) =>
  p.at("F", 0, 1, 0) === centerOf(p, "F") ? "같아요" : "달라요";
const placedWord = (p: Look) =>
  ["하나도 없어요", "하나예요", "", "", "넷이에요"][placedCorners(p)] as string;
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

/** 제자리 코너가 하나도 없을 때: 공식을 한 번 치면 하나만 제자리가 되고 옆면은 맞은 채다. 윗면을 돌리면 옆면이 어긋난다 */
const noneInPlace = (lesson: string, name: string, alg: string): Try => ({
  lesson,
  text: "제자리 코너 블럭이 없어요",
  moves: {
    [`지금 쥔 그대로 ${name} 한 번 쳐요`]: alg,
    "윗면을 돌려 코너 블럭을 맞춰요": ["U", "U2", "U'"],
  },
  goal: (p) => topEdges(p) && [1, 4].includes(placedCorners(p)),
  says: (p) => when(placedCorners(p) === 0, "제자리 코너 블럭이 없어요"),
});
const dotTimes = (lesson: string, text: string, alg: string): Read => [
  lesson,
  text,
  (p) => times(fewest(p, [alg], yellowCross)),
  (p) => [shape(p)],
];

export const TABLE_BEGINNER: QuizTable = {
  read: [
    ["333-tf-cross", "지금 어디에", (p) => place(p, [W, G])],
    [
      "333-tf-corners",
      "흰색은 어느 쪽을",
      (p) =>
        pieceAt(p.state, FR_WHITE).slot === "DFR"
          ? facing(p, FR_WHITE)
          : "앞-오른쪽 아래에 없다",
    ],
    ["333-tf-second", "바로 아래 센터 색과 같을까요", sideMatches],
    ["333-tf-eo", "넷 가운데 어느 모양", shape],
    dotTimes("333-tf-eo", "일자에서 시작하면", twistFirst.EDGE_FLIP),
    dotTimes("333-tf-eo", "점에서 시작하면", twistFirst.EDGE_FLIP),
    ["333-tf-ep", "몇 개일까요", (p) => COUNT[edgesIn(p)] as string],
    [
      "333-tf-ep",
      "마주 보면 공식을 모두",
      (p) => times(fewest(p, [twistFirst.EDGE_CYCLE], topEdges)),
      (p) => (adjacent(solvedEdges(p)) ? ["이웃"] : ["마주 보면"]),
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
      (p) => times(fewest(p, [twistFirst.CORNER_TURN], yellowFace)),
      (p) => when(yellowCorners(p).length === 0, "하나도 없는 모양"),
    ],
    ["333-tf-place", "몇 개일까요", placedWord],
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
        while (
          !solved(look(3, turn(3, p.state, beginner.reps(oneAlg.TWIST, k))))
        )
          k++;
        return times(k);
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
    ["333-one-alg-second", "바로 아래 센터 색과 같을까요", sideMatches],
    ["333-one-alg-eo", "넷 가운데 어느 모양", shape],
    dotTimes("333-one-alg-eo", "점에서 시작하면", oneAlg.EDGE_FLIP),
    ["333-one-alg-ep", "몇 개일까요", (p) => COUNT[edgesIn(p)] as string],
    [
      "333-one-alg-ep",
      "어디에 있을까요",
      (p) => solvedEdges(p).map((f) => WAY[f] as string),
      (p) => when(edgesIn(p) === 1, "제자리 엣지 블럭은"),
    ],
    [
      "333-one-alg-twist",
      "노란색은 어느 쪽을",
      (p) => facing(p, downCorner(p)),
    ],
    ["333-one-alg-place", "몇 개일까요", placedWord],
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
      "333-cf-edges",
      "위-왼쪽에 들어갈",
      (p) =>
        `${COLOR[p.at("U", -1, 0, 1)]}-${COLOR[p.at("L", 0, 1, 1)]} 엣지 블럭`,
      (p) =>
        p.at("L", 0, 1, 1) === p.at("L", 0, 1, -1)
          ? [`왼쪽 스티커는 ${COLOR[p.at("L", 0, 1, 1)]}`]
          : ["왼쪽 스티커 둘의 색이 다르다"],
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
  ],
  data: [],
  tries: [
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
      lesson: "333-tf-ep",
      text: "둘이 이웃해 있으면",
      moves: {
        "U'를 한 번 더 돌려 하나만 맞게 해요": "U'",
        "그대로 공식을 쳐요": "",
      },
      // 하나만 맞게 해 두면 그 하나가 벌써 뒤에 있어, 이어 친 공식 한 번으로 넷이 맞는다
      rest: twistFirst.EDGE_CYCLE,
      goal: topEdges,
      says: (p) => [`${pairNames(solvedEdges(p))[0]} 엣지 블럭이 제자리예요`],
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
    noneInPlace("333-tf-place", "공식 A를", twistFirst.CORNER_A),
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
      lesson: "333-one-alg-ep",
      text: "하나만 맞는 방향이 없으면",
      moves: {
        "하나도 안 맞게 윗면을 돌리고 공식을 한 번 쳐요": (p) =>
          topTurns(p, edgesIn, 0).map((u) => `${u} ${oneAlg.EDGE_CYCLE}`),
        "둘이 맞게 윗면을 돌리고 다음 단계로 가요": (p) =>
          topTurns(p, edgesIn, 2),
      },
      // 다음 단계(코너)는 엣지 자리를 바꾸지 않으니, 넷이 맞거나 하나만 맞는 방향이 있어야 끝까지 간다
      goal: (p) => byTop(p, edgesIn).some((n) => n === 1 || n === 4),
      says: (p) =>
        when(!byTop(p, edgesIn).includes(1), "하나만 맞는 방향이 없으면"),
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
        "아랫면만 돌려요": [2, 4].flatMap((k) =>
          ["D", "D2", "D'"].map(
            (d) => `${d} ${beginner.reps(oneAlg.TWIST, k)}`,
          ),
        ),
        "큐브를 돌려 쥐어요": [2, 4].flatMap((k) =>
          ["y", "y2", "y'"].map(
            (y) => `${y} ${beginner.reps(oneAlg.TWIST, k)}`,
          ),
        ),
      },
      goal: (p) => solved(p) || solved(look(3, turn(3, p.state, "D"))),
    },
    ...["뒤-오른쪽 위", "뒤-왼쪽 위"].map(
      (home): Try => ({
        lesson: "333-one-alg-place",
        text: `갈 곳은 ${home}예요`,
        base: oneAlg.CORNER_CYCLE,
        goal: topCorners,
        says: (p) => [`갈 곳은 ${homeOfCorner(p, "FL")}예요`],
      }),
    ),
    noneInPlace("333-one-alg-place", "공식을", oneAlg.CORNER_CYCLE),
    {
      lesson: "333-cf-corners",
      text: "코너 돌리기를 몇 번",
      base: beginner.TWIST,
      goal: solved,
      says: (p) => [`흰색이 ${facing(p, FR_WHITE)}를 봐요`],
    },
    {
      lesson: "333-cf-corners",
      text: "제자리가 하나만 되지 않아요",
      moves: {
        "그대로 「코너 자리」 공식을 한 번 쳐요": beginner.CORNER_CYCLE,
        "제자리가 둘인 방향에서 멈춰요": (p) => topTurns(p, placedCorners, 2),
      },
      goal: (p) => byTop(p, placedCorners).some((n) => n === 1 || n === 4),
      says: (p) =>
        when(
          !byTop(p, placedCorners).includes(1),
          "제자리가 하나만 되지 않아요",
        ),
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
  ],
  situation: [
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
  ],
};
