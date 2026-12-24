// 3×3 기초·처음 맞추기·십자 다듬기·F2L·2단계 문제의 정답과 상황을 큐브에서 읽는 표(quiz-answers-333.test.ts)
import { isSolved, solvedCube } from "@game/cube-engine";

import { TWO_LOOK_OLL, TWO_LOOK_PLL } from "./algs-2look";
import * as beginner from "./beginner-path";
import { T_PERM, Y_PERM } from "./lessons-222";
import { type Look, look, type Quiz, turn } from "./quiz-fixture";
import {
  AUF,
  adjacent,
  B,
  back,
  COLOR,
  centerOf,
  cornerName,
  cross,
  facing,
  fewest,
  G,
  headlights,
  held,
  homeOfCorner,
  layerName,
  lightCount,
  NEXT,
  O,
  OPPOSITE,
  pairNames,
  pieces,
  place,
  placedCorners,
  type QuizTable,
  R,
  row,
  SIDE_COLORS,
  SIDES,
  shape,
  solved,
  solvedAnyTop,
  solvedEdges,
  times,
  topCorners,
  topCornersAnyTop,
  topEdges,
  twoLayers,
  twoLook,
  W,
  when,
  Y,
  yellowCorners,
  yellowCross,
  yellowFace,
  yellowFR,
} from "./quiz-read-fixture";
import { pieceAt, pieceSolved } from "./zz-path";

const S = beginner.TWIST;
const FR_WHITE = [W, G, R];

/** 앞면 스티커 하나가 간 면으로 오른쪽 면을 어느 쪽으로 돌렸는지 읽는다(오른쪽에서 보면 앞 → 위 → 뒤 → 아래가 시계 방향) */
function rightTurn(alg: string): string {
  const p = look(3, turn(3, solvedCube(3), alg));
  const went = ["U", "B", "D"].findIndex((f) => p.at(f, 1, 0, 0) === G);
  return ["시계 방향으로", "반 바퀴", "시계 반대 방향으로"][went] as string;
}
/** 앞-오른쪽 자리에 넣을 짝(흰 면이 아래, 초록이 앞) */
const PAIR = { corner: [W, G, O], edge: [G, O] };
/** 넣을 자리 앞-오른쪽의 짝: 그 자리에 든 조각과 바르게 든 조각 */
function slot(p: Look) {
  const colors = [centerOf(p, "F"), centerOf(p, "R")];
  const corner = [centerOf(p, "D"), ...colors];
  return {
    cornerIn: pieceAt(p.state, corner).slot === "DFR",
    edgeIn: pieceAt(p.state, colors).slot === "FR",
    cornerRight: pieceSolved(p.state, corner),
    edgeRight: pieceSolved(p.state, colors),
  };
}
/** 마주 보는 옆면 넷에서 하나를 위로 올려 윗면을 돌리고 다시 넣기 */
const lift = ["F", "R", "B", "L"].flatMap((up) =>
  ["U", "U2", "U'"].flatMap((u) =>
    ["F", "R", "B", "L"].map((down) => `${up}2 ${u} ${down}2`),
  ),
);

export const TABLE_333: QuizTable = {
  read: [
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
      "333-notation",
      "R'은 어떻게",
      (_: Look, q: Quiz) => rightTurn(q.question.slice(0, 2)),
    ],
    [
      "333-notation",
      "무엇이 다를까요",
      () => {
        const still = (alg: string) => isSolved(3, turn(3, solvedCube(3), alg));
        return still("y") && !still("U") ? "U는 위 층만 돌아" : "다른 답";
      },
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
      "333-first-corners-up",
      "지금 어느 층에",
      (p) => layerName(pieceAt(p.state, FR_WHITE).slot),
    ],
    [
      "333-first-corners-up",
      "끝까지 치면 흰 십자는",
      (p) =>
        cross(look(3, turn(3, p.state, S)))
          ? "그대로 돌아와요"
          : "흐트러진 채 남아요",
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
    [
      "333-2look-cross",
      "넷 가운데 어느 모양",
      (p) => shape(p).replace("일자", "가로줄"),
    ],
    [
      "333-ll-cross",
      "점에서 시작하면",
      (p) =>
        times(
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
      (p) => times(fewest(p, [beginner.EDGE_SWAP], topEdges)),
      (p) => (adjacent(solvedEdges(p)) ? ["이웃"] : ["마주 보면"]),
    ],
    [
      "333-ll-corner-place",
      "이 블럭은 제자리일까요",
      (p) =>
        homeOfCorner(p, "FR") === "앞-오른쪽 위" ? "네, 제자리예요" : "아니요",
      (p) => [`${place(p, [Y, G, O])}에 있는 것은 노랑-초록-주황 코너 블럭`],
    ],
    [
      "333-ll-corner-place",
      "제자리 코너 블럭은 몇 개",
      (p) =>
        ["하나도 없어요", "하나예요", "", "", "넷이에요"][
          placedCorners(p)
        ] as string,
    ],
    [
      "333-ll-corner-twist",
      "노란색이 어느 쪽을",
      (p) => facing(p, [Y, G, O]),
      (p) => [place(p, [Y, G, O])],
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
      "333-f2l-side",
      "짝으로 붙었나요",
      (p) => {
        const edge = pieceAt(p.state, PAIR.edge).slot;
        const corner = pieceAt(p.state, PAIR.corner).slot;
        return [...edge].every((f) => corner.includes(f))
          ? "나란히 있다"
          : "떨어져 있어요";
      },
    ],
    [
      "333-f2l-slot-one",
      "들어가 있는 블럭은 무엇",
      (p) => {
        const { cornerIn, edgeIn } = slot(p);
        return cornerIn === edgeIn
          ? "하나가 아니다"
          : cornerIn
            ? "코너 블럭"
            : "엣지 블럭";
      },
    ],
    [
      "333-f2l-slot-both",
      "틀린 것은 무엇",
      (p) => {
        const now = slot(p);
        if (!now.cornerIn || !now.edgeIn) return "둘 다 들어 있지 않다";
        return now.cornerRight
          ? "엣지 블럭만 뒤집혔어요"
          : now.edgeRight
            ? "코너 블럭만 돌아갔어요"
            : "둘 다 틀렸어요";
      },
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
    [
      "333-2look-intro",
      "친 뒤 아래 두 층은",
      () =>
        [...TWO_LOOK_OLL, ...TWO_LOOK_PLL].every((c) =>
          twoLayers(look(3, turn(3, solvedCube(3), `z2 ${c.algs[0]}`))),
        )
          ? "늘 맞아 있어요"
          : "흐트러졌다가",
    ],
    ["333-2look-face", "몇 개일까요", (p) => `${yellowCorners(p).length}개`],
    ["333-2look-corners", "몇 면 있나요", lightCount],
  ],
  data: [],
  tries: [
    {
      lesson: "333-safe-turns",
      text: "마음껏 돌려도 되는 면은",
      moves: {
        "맞춘 면(흰 면)": "U",
        "반대 면(노란 면)": "D",
        "옆면(앞·오른쪽 등)": "F R",
      },
      goal: cross,
    },
    {
      lesson: "333-white-cross",
      text: "어디로 올려야",
      moves: {
        "흰 센터와 초록 센터 사이": ["D F2", "D2 F2", "D' F2"],
        "흰 센터와 빨강 센터 사이": "R2",
        "흰색만 위를 보면 어디든 괜찮아요": ["L2", "B2", "D F2", "D' B2"],
      },
      goal: (p) => pieceSolved(p.state, [W, R]),
    },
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
      lesson: "333-white-cross",
      text: "흰-빨강 엣지 블럭은 지금 무엇부터",
      moves: {
        "그 자리에서 R F' R'로 올려요": "R F' R'",
        "위-앞에 오게 돌려 쥐고 F2로 아래 층에 내려요": (p) =>
          held(p, [W, R], "UF", "F2"),
        "앞-오른쪽에 오게 돌려 쥐고 R' D' R로 내려요": (p) =>
          held(p, [W, R], "FR", "R' D' R"),
      },
      goal: (p) =>
        pieceAt(p.state, [W, R]).slot.includes("D") &&
        pieces(p, [
          [W, G],
          [W, B],
          [W, O],
        ]),
    },
    {
      lesson: "333-first-corners-up",
      text: "흰 십자가 흐트러졌어요",
      goal: cross,
      says: (p) => when(!cross(p), "흰 십자가 흐트러졌어요"),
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
      lesson: "333-second-layer",
      text: "무엇을 칠까요",
      names: {
        "앞에서 넣기": beginner.RIGHT,
        "오른쪽에서 넣기": beginner.FROM_RIGHT,
      },
      goal: twoLayers,
      says: (p) => [
        p.at("F", 0, 1, 0) === centerOf(p, "F") ? "앞 센터 위에 와 있고" : "?",
        `위 색이 ${COLOR[p.at("U", 0, 0, 1)]}`,
        `오른쪽 센터도 ${COLOR[centerOf(p, "R")]}`,
      ],
    },
    {
      lesson: "333-ll-cross",
      text: "어떻게 쥘까요",
      moves: {
        "U를 쳐서 노란 스티커 둘을 뒤와 왼쪽으로 옮겨요": "U",
        "그대로 공식을 쳐요": "",
        "노란 스티커 둘이 앞과 오른쪽에 오게 해요": "U'",
      },
      rest: beginner.YELLOW_CROSS_BACK,
      goal: yellowCross,
      says: (p) => [shape(p)],
    },
    {
      lesson: "333-ll-edges",
      text: "어떻게 쥘까요",
      moves: {
        "y'로 돌려 쥐어 그 둘을 오른쪽과 뒤로": "y'",
        "그대로 공식을 쳐요": "",
        "U를 돌려 옮겨요": ["U", "U2", "U'"],
      },
      rest: beginner.EDGE_SWAP,
      goal: topEdges,
      says: (p) => [`둘이 ${pairNames(solvedEdges(p))[0]}이에요`],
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
      lesson: "333-ll-corner-place",
      text: "하나도 없어요. 어떻게",
      moves: {
        "지금 쥔 그대로 공식을 한 번 쳐요": beginner.CORNER_CYCLE,
        "윗면을 돌려 맞춰요": ["U", "U2", "U'"],
      },
      untried: {
        "처음부터 다시 섞어요":
          "섞는 수가 정해져 있지 않고, 맞춘 것을 다 버린다",
      },
      goal: (p) => topEdges(p) && [1, 4].includes(placedCorners(p)),
      says: (p) => when(placedCorners(p) === 0, "하나도 없어요"),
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
        "윗면(U)만 돌려요": [2, 4].flatMap((k) =>
          ["U", "U2", "U'"].map(
            (u) => `${u} ${beginner.reps(S, k)} ${back(u)}`,
          ),
        ),
        "큐브를 돌려 쥐어요(y)": [2, 4].flatMap((k) =>
          ["y", "y2", "y'"].map((y) => `${y} ${beginner.reps(S, k)}`),
        ),
        "먼저 흐트러진 아래 층을 고쳐요": [2, 4].map((k) =>
          beginner.reps(S, k),
        ),
      },
      goal: solved,
      says: (p) => when(!twoLayers(p), "아래 두 층이 흐트러졌어요"),
    },
    {
      lesson: "333-cross-last",
      text: "아랫면을 돌렸다면",
      moves: {
        "넣은 뒤 아랫면을 되돌려요": "D R' D'",
        "그대로 두고 다음 단계로 가요": "D R'",
      },
      goal: cross,
    },
    {
      lesson: "333-cross-order",
      text: "가장 적은 수로 끝내려면",
      moves: {
        "D'를 한 번 쳐요": "D'",
        // 하나를 올려 제자리 위에서 넣으면 그 자리에 있던 블럭이 올라온다. 네 번 이어 넣는다
        "블럭마다 올렸다가 다시 넣어요": [
          "F2 U L2 U B2 U R2 U F2",
          "F2 U' R2 U' B2 U' L2 U' F2",
        ],
      },
      fewest: true,
      goal: cross,
    },
    {
      lesson: "333-cross-order",
      text: "차례가 서로 어긋나",
      moves: {
        "하나를 위 층에 올렸다가 맞는 자리에 다시 넣어요": lift,
        "아랫면만 돌려 맞춰요": ["D", "D2", "D'"],
      },
      // 아래 층에 있던 흰 엣지 블럭 둘이 아랫면만 돌려 함께 제자리에 든다
      goal: (p, start) => {
        const down = SIDE_COLORS.map((c) => [W, c]).filter(
          (e) => pieceAt(start.state, e).ref === "D",
        );
        return ["", "D", "D2", "D'"].some((d) =>
          pieces(look(3, turn(3, p.state, d)), down),
        );
      },
      says: (p) => {
        const down = SIDE_COLORS.filter(
          (c) => pieceAt(p.state, [W, c]).ref === "D",
        );
        return when(down.length >= 2, "아래 층 흰 엣지 블럭 둘");
      },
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
        `${yellowCorners(p).map(cornerName)}에서 위를 보고`,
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
      moves: { "이 걸음을 건너뛰어요": "" },
      goal: topCornersAnyTop,
      says: (p) => [headlights(p).length === 0 ? "하나도 없어요" : "?"],
    },
    {
      lesson: "333-2look-corners",
      text: "다음은?",
      names: { T퍼뮤: T_PERM },
      moves: { "이 걸음은 건너뛰고 엣지 공식": "" },
      goal: topCornersAnyTop,
      says: (p) => [lightCount(p)],
    },
    {
      lesson: "333-2look-edges",
      text: "어느 공식을",
      moves: {
        "Ua퍼뮤·Ub퍼뮤(셋 돌리기)": ["ua", "ub"].flatMap((k) =>
          AUF.map((a) => `${a} ${twoLook(`2look-pll-${k}`)}`),
        ),
        "H퍼뮤(맞은편끼리)": twoLook("2look-pll-h"),
        "Z퍼뮤(이웃끼리)": AUF.map((a) => `${a} ${twoLook("2look-pll-z")}`),
      },
      goal: solvedAnyTop,
      says: (p) =>
        when(
          SIDES.every(
            (f) => row(p, f)[1] === centerOf(p, OPPOSITE[f] as string),
          ),
          "앞·뒤 엣지 블럭끼리, 왼쪽·오른쪽 엣지 블럭끼리 바뀌었어요",
        ),
    },
  ],
  situation: [],
};
