// CFOP 문제의 정답과 상황을 큐브에서 읽는 표(quiz-answers-cfop.test.ts). 1LLL 경우 강은 cfop-1lll-lessons.test.ts가 본다
import { OPPOSITE_FACE } from "@game/cube-engine";

import { TWO_LOOK_OLL, TWO_LOOK_PLL } from "./algs-2look";
import { OLL_CASES, OLL_GROUPS } from "./algs-oll";
import { PLL_CASES } from "./algs-pll";
import { LL_PICKS } from "./full-ll-picks";
import { permName } from "./lessons-cfop-pll";
import { ollName } from "./ll1-cases";
import { type Look, QUIZZES } from "./quiz-fixture";
import {
  adjacent,
  B,
  CORNERS,
  COUNT,
  cornerName,
  cross,
  G,
  headlights,
  lightCount,
  O,
  ollNameOf,
  pairNames,
  pllNameOf,
  pllOf,
  type QuizTable,
  R,
  type Read,
  row,
  SIDES,
  sameShape,
  shape,
  solvedAnyTop,
  WAY,
  when,
  XZ,
  Y,
  yellowCorners,
  yellowCross,
  yellowUp,
} from "./quiz-read-fixture";
import { namedSticker } from "./quiz-sticker-fixture";
import type { AlgCase } from "./types";
import { pieceAt } from "./zz-path";

const ollGroup = (p: Look) =>
  OLL_GROUPS[
    sameShape(p, OLL_CASES).group as keyof typeof OLL_GROUPS
  ] as string;
/** 윗줄 셋이 같은 색인 옆면 */
const bars = (p: Look) =>
  SIDES.filter((f) => new Set(row(p, f)).size === 1).map(
    (f) => WAY[f] as string,
  );
const lightSide = (p: Look) => [
  `헤드라이트가 ${headlights(p).map((f) => WAY[f])}에 있`,
];
const cornersUp = (p: Look) =>
  ["없음", "하나", "둘", "셋", "넷"][yellowCorners(p).length] as string;
/** 2단계에서 배운 공식을 대표 공식으로 쓰는 경우의 수 */
function taughtBefore(
  cases: readonly AlgCase[],
  before: readonly AlgCase[],
): string {
  const plain = (c: AlgCase) => c.algs[0]?.replace(/[()]/g, "").trim();
  const known = new Set(before.map(plain));
  return "없음 하나 둘 셋 넷 다섯 여섯 일곱 여덟 아홉 열".split(" ")[
    cases.filter((c) => known.has(plain(c))).length
  ] as string;
}
/** 위 층 코너 넷의 자리 바뀜(방향은 보지 않는다): 윗면을 돌려 둘이 맞으면 나머지 둘이 바뀐 것 */
function cornerSwap(p: Look): string {
  const ring = ["FL", "FR", "BR", "BL"];
  const colors: Record<string, number> = { F: G, R: O, B, L: R };
  const slots = ring.map(
    (c) =>
      pieceAt(p.state, [
        Y,
        colors[c[0] as string] as number,
        colors[c[1] as string] as number,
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
/** 강마다 끝에 있는 「어느 것일까요?」: 그림과 노란 스티커 자리가 같은 OLL의 이름 */
const whichOll = QUIZZES.filter(
  (q) =>
    /^cfop-oll-(?!recognize)/.test(q.lesson) &&
    q.question.startsWith("어느 것"),
).map((q): Read => [q.where, q.question, ollNameOf]);
const whichPll = QUIZZES.filter(
  (q) =>
    q.lesson === "cfop-pll-recognize" &&
    q.question.startsWith("이 큐브는 어느 것"),
).map((q): Read => [q.where, q.question, pllNameOf]);

export const TABLE_CFOP: QuizTable = {
  read: [
    ["cfop-oll-ocll", "몇 개인가요", cornersUp],
    ["cfop-oll-tscw", "어느 모양인가요", ollGroup],
    [
      "cfop-oll-ccp",
      "어떻게 놓였나요",
      (p) => (adjacent(yellowUp(p)) ? "이웃함" : "마주 봄"),
    ],
    ["cfop-oll-ifish", "몇 개인가요", cornersUp],
    [
      "cfop-oll-knight",
      "어디에 있나요",
      (p) => yellowCorners(p).map(cornerName),
    ],
    ["cfop-oll-bolt", "어디에 있나요", (p) => yellowCorners(p).map(cornerName)],
    ["cfop-oll-l", "어디에 있나요", (p) => pairNames(yellowUp(p))],
    [
      "cfop-oll-dot",
      "다 노란 옆면은",
      (p) =>
        COUNT[
          SIDES.filter((f) => row(p, f).every((c) => c === Y)).length
        ] as string,
    ],
    ...whichOll,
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
      "cfop-oll-recognize",
      "위를 보는 코너 블럭이 없어요",
      ollNameOf,
      (p) => [
        `노란 엣지 블럭이 ${shape(p)}`,
        ...when(yellowCorners(p).length === 0, "위를 보는 코너 블럭이 없어요"),
      ],
    ],
    ["cfop-pll-edges", "넷 가운데 어느 것", pllNameOf],
    ["cfop-pll-corners", "몇 면 있나요", lightCount],
    ["cfop-pll-corners", "어느 것", pllNameOf, lightSide],
    ["cfop-pll-adjacent", "윗줄 셋이 같은 색인 옆면은", bars],
    [
      "cfop-pll-adjacent",
      "어느 것",
      pllNameOf,
      (p) => [
        ...lightSide(p),
        bars(p).length ? "?" : "윗줄 셋이 같은 옆면은 없어요",
      ],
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
        ).map(cornerName),
    ],
    [
      "cfop-pll-diagonal",
      "헤드라이트가 없어요",
      pllNameOf,
      (p) => when(headlights(p).length === 0, "헤드라이트가 없어요"),
    ],
    [
      "cfop-pll-g",
      "헤드라이트는 어디에",
      (p) => headlights(p).map((f) => WAY[f] as string),
    ],
    ["cfop-pll-g", "어느 것", pllNameOf, lightSide],
    ["cfop-pll-recognize", "몇 면 있나요", lightCount],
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
      "cfop-pll-recognize",
      "윗줄 셋이 모두 같은 색",
      pllNameOf,
      (p) => [
        bars(p)
          .map((f) => `${f} 옆면 윗줄 셋`)
          .join(),
      ],
    ],
    ["cfop-pll-recognize", "헤드라이트가 왼쪽에 있어요", pllNameOf, lightSide],
    ...whichPll,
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
    ["cfop-1lll-recognize", "어느 OLL 모양", ollNameOf],
    ["cfop-1lll-recognize", "코너 꼴은", cornerSwap],
  ],
  data: [
    [
      "cfop-full",
      "이미 배운 공식",
      () => taughtBefore(PLL_CASES, TWO_LOOK_PLL),
    ],
    [
      "cfop-full",
      "그대로 쓰는 것은",
      () => taughtBefore(OLL_CASES, TWO_LOOK_OLL),
    ],
  ],
  tries: [
    { lesson: "cfop-cross", text: "어떻게 넣을까요", goal: cross },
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
  ],
  situation: [],
};
