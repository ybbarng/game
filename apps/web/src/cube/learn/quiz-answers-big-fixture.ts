// 4×4·5×5·6×6·7×7 문제의 정답과 상황을 큐브에서 읽는 표(quiz-answers-big.test.ts). 야우는 yau-path.test.ts가 본다
import { solvedCube } from "@game/cube-engine";
import { permParity } from "@game/puzzle-core";

import { EDGES_5X5, PARITY_4X4 } from "./algs-big";
import { CORNER_CYCLE } from "./beginner-path";
import { centersSolved, unpairedEdgeLines } from "./judge";
import { FACE, type Look, look, type Quiz, turn, wing } from "./quiz-fixture";
import {
  back,
  COLOR,
  paired,
  type QuizTable,
  rim,
  SIDES,
  solved,
  solvedAnyTop,
  W,
  when,
  XZ,
  Y,
} from "./quiz-read-fixture";

const FLIP5 = EDGES_5X5.find((c) => c.id === "edges-5x5-flip")
  ?.algs[0] as string;
const FLIP_7_INNER = FLIP5.replace(/\b2([RL])/g, "3$1");
const FLIP_6_BOTH = FLIP5.replace(/\b2([RL])/g, "2-3$1w");
const PAIR4 = "R' F R F' R U' R'";
const PARITY_PLL = PARITY_4X4.find((c) => c.id === "parity-4x4-pll")
  ?.algs[0] as string;

/** 위를 보는 노란 엣지(날개 둘이 다 노란 것)의 수 */
const yellowEdges = (p: Look) => {
  const e = rim(p);
  return SIDES.filter((f) => {
    const [x, z] = XZ[f] as [number, number];
    return [-0.5, 0.5].every(
      (v) => p.at("U", x ? x * e : v, 0, z ? z * e : v) === Y,
    );
  }).length;
};
/** 그 수를 치면 도는 세로 층(오른쪽 바깥부터 1, 2 …) */
function layers(size: number, alg: string): string {
  const p = look(size, turn(size, solvedCube(size), alg));
  const moved = p.topo.stickers.flatMap((s, i) =>
    // 오른쪽 면 스티커는 조각보다 반 칸 바깥에 있어 첫 층으로 센다
    p.state.perm[i] === i
      ? []
      : [Math.max(1, rim(p) - Number(s.position[0]) + 1)],
  );
  return [...new Set(moved)].sort().join();
}
/** 층 → 보기에서 부르는 말 */
const LAYERS: Record<string, string> = {
  "1": "바깥 오른쪽 한 층만",
  "1,2": "바깥 오른쪽 두 층을 함께",
  "2": "바깥에서 둘째 층 하나만",
};
/** 그 면의 센터가 모두 같은 색 */
const plainCenter = (p: Look, f: string) => {
  const e = rim(p);
  const colors = p.topo.stickers.flatMap((s, i) => {
    const inside = s.position.filter((v) => Math.abs(v) < e).length;
    return FACE[s.face] === f && inside === 2 ? [p.colors[i]] : [];
  });
  return new Set(colors).size === 1;
};
/** 센터를 모은 큐브에서 코너 블럭(또는 엣지)들의 자리바꿈이 홀수 번인가 */
function oddSwaps(p: Look, stickers: 2 | 3): boolean {
  const colorOf = [...FACE].map((_, f) => {
    const i = p.topo.pieces
      .filter((x) => x.stickers.length === 1)
      .flatMap((x) => x.stickers)
      .find((k) => p.topo.stickers[k]?.face === f) as number;
    return p.colors[i];
  });
  const slots = new Map<string, string>();
  for (const x of p.topo.pieces) {
    if (x.stickers.length !== stickers) continue;
    const here = x.stickers.map((i) => p.topo.stickers[i]?.face as number);
    const home = x.stickers.map((i) => colorOf.indexOf(p.colors[i] as number));
    slots.set(here.sort().join(), home.sort().join());
  }
  const keys = [...slots.keys()];
  return permParity([...slots.values()].map((h) => keys.indexOf(h))) === 1;
}
/** 바깥 겹 날개는 어느 층을 돌려도 바깥 겹 자리로만 간다 */
function ringsMix(size: number): boolean {
  const half = Math.floor(size / 2);
  const turns = [...FACE].flatMap((f) =>
    Array.from({ length: half }, (_, k) => (k ? `${k + 1}${f}` : f)),
  );
  const { topo } = look(size, solvedCube(size));
  const edge = (size - 1) / 2;
  const wings = topo.pieces
    .filter((x) => x.stickers.length === 2)
    .flatMap((x) => x.stickers);
  // 엣지 줄 가운데에서 얼마나 떨어진 자리인가
  const ring = (i: number) =>
    Math.min(
      ...(topo.stickers[i]?.position ?? [])
        .map(Math.abs)
        .filter((v) => v < edge),
    );
  return turns.some((alg) => {
    const { perm } = turn(size, solvedCube(size), alg);
    return wings.some((i) => ring(perm[i] as number) !== ring(i));
  });
}
/** 5×5 앞쪽 두 줄의 날개 짝이 서로 자리만 바뀌었나(가운데 엣지 블럭은 맞다) */
const swappedWings = (p: Look) =>
  (["FR", "FL", "BR", "BL"] as const).some((line) => {
    const [up, mid, down] = [1, 0, -1].map((y) => {
      const x = line[1] === "R" ? 2 : -2;
      const z = line[0] === "F" ? 2 : -2;
      return [
        p.at(line[0] as string, x, y, 0),
        p.at(line[1] as string, 0, y, z),
      ];
    }) as [number[], number[], number[]];
    return up.join() === down.join() && up.join() === [...mid].reverse().join();
  });
/** 5×5 위 층 엣지 넷이 모두 묶였나 */
const topIsPaired = (p: Look) =>
  SIDES.every((f) => {
    const line = [-1, 0, 1].map((v) => {
      const [x, z] = f === "F" || f === "B" ? [v, 0] : [0, v];
      return p.at(f, x, 2, z);
    });
    return new Set(line).size === 1;
  });
/** 아랫면·윗면을 돌려 두고 세로 줄로 옮겨 넣기 */
const viaRight = ["", "D", "D2", "D'"].flatMap((d) =>
  ["", "U", "U2", "U'"].map((u) => `${d} ${u} 2R2 U 2R2`),
);

export const TABLE_BIG: QuizTable = {
  read: [
    [
      "444-centers",
      "Rw는 어떻게",
      (_: Look, q: Quiz) =>
        LAYERS[layers(4, q.question.split("는 ")[0] as string)] as string,
    ],
    [
      "444-centers",
      "오른쪽에는 무슨 색",
      (p) => COLOR[p.at("R", 0, 0.5, 0.5)] as string,
      (p) => [
        `${COLOR[p.at("U", 0.5, 0, 0.5)]} 면이 위, ${COLOR[p.at("F", 0.5, 0.5, 0)]}이 앞`,
      ],
    ],
    ["444-as-333", "2R2는 어떻게", () => `${LAYERS[layers(4, "2R2")]} 두 번`],
    ["444-as-333", "몇 개일 때 토끼이빨", (p) => `${yellowEdges(p)}개`],
    ["yau-finish", "위를 보는 노란 엣지는", (p) => `${yellowEdges(p)}개`],
    [
      "555-pieces",
      "한가운데 센터 블럭은 어떻게",
      (p) => (p.at("U", 0, 0, 0) === W ? "제자리에 그대로" : "다른 면으로"),
    ],
    [
      "big67-edges",
      "안쪽 겹 자리로 옮길 수",
      (_: Look, q: Quiz) =>
        ringsMix(q.size)
          ? "네, 안쪽 층을 돌리면 돼요"
          : "아니요, 바깥 겹 자리끼리만 오가요",
    ],
  ],
  data: [],
  tries: [
    {
      lesson: "444-centers",
      text: "F를 어떻게 돌리면",
      goal: (p) => p.at("F", 0.5, -0.5, 1.5) === W,
    },
    {
      lesson: "444-centers",
      text: "아랫면에 있으면",
      moves: {
        "D로 아랫면 오른쪽 뒤 칸에 두고, U로 윗면 왼쪽 뒤 칸을 맞춘 뒤 2R2 U 2R2":
          viaRight,
        "y2로 아랫면을 앞으로 가져와요": "y2",
        "초록 면에서 먼저 가져와요": ["U", "U2", "U'"].map(
          (u) => `2R' ${u} 2R`,
        ),
      },
      goal: solved,
    },
    {
      lesson: "444-centers",
      text: "U를 친 다음",
      moves: {
        "그대로 두고 다음 블럭으로 가요": "U",
        "2R'로 안쪽 층을 되돌려요": "U 2R'",
      },
      // 이미 만든 센터가 다시 한 색이 된다
      goal: (p) => plainCenter(p, "D") && plainCenter(p, "B"),
      says: (p) => when(!plainCenter(p, "U"), "흰 센터가 흐트러졌어요"),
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
        "엣지 뒤집기를 한 번 쳐서 앞-오른쪽 줄의 위·아래 날개를 바꾼 뒤 다시 봐요": `${PAIR4} Dw ${PAIR4} Dw'`,
        "Dw2로 아래 두 층을 반 바퀴 돌려 둬요": `Dw2 ${PAIR4} Dw2`,
      },
      goal: paired,
    },
    {
      lesson: "444-as-333",
      text: "제자리 코너가 꼭 둘",
      moves: {
        "바보토끼이빨 공식을 치고 옆면 맞추기부터 다시": PARITY_PLL,
        "코너 자리 공식을 한 번 더": CORNER_CYCLE,
        "코너 방향으로 넘어가요": "",
      },
      // 3×3에서 나오는 모양은 코너와 엣지의 자리바꿈이 둘 다 짝수 번이거나 둘 다 홀수 번이다
      goal: (p) => paired(p) && oddSwaps(p, 3) === oddSwaps(p, 2),
    },
    { lesson: "555-centers", text: "아랫면 뒤 십자 칸", goal: solved },
    {
      lesson: "555-edges",
      text: "앞-왼쪽 아래에",
      moves: {
        "Dw로 데려와 엣지 뒤집기, Dw'로 되돌리기": `Dw ${PAIR4} Dw'`,
        "엣지 뒤집기 한 번": PAIR4,
        "R U R'로 올리기": "R U R'",
      },
      goal: paired,
      says: (p) =>
        when(
          wing(p, "FR", -1, 2).join() === wing(p, "FL", -1, 2).join(),
          "하나는 앞-오른쪽 아래에, 다른 하나는 앞-왼쪽 아래에",
        ),
    },
    {
      lesson: "555-edges",
      text: "서로 자리가 바뀐",
      moves: {
        "R U R'로 위-앞에 올리고 날개 바꾸기": `R U R' ${FLIP5}`,
        "엣지 뒤집기를 한 번 더": PAIR4,
        "그대로 두고 다음 줄로": "",
      },
      goal: paired,
      says: (p) =>
        when(swappedWings(p), "앞-오른쪽에 모였는데 서로 자리가 바뀐 채"),
    },
    {
      lesson: "555-last-two-edges",
      text: "양쪽 날개만",
      moves: {
        "그 엣지를 위-앞에 두고 날개 바꾸기 공식을 해요": FLIP5,
        "그대로 3×3처럼 풀어요": "",
      },
      goal: paired,
      says: (p) =>
        when(
          centersSolved(5, p.state) && unpairedEdgeLines(5, p.state) === 1,
          "양쪽 날개만 서로 바뀌었어요",
        ),
    },
    {
      lesson: "555-as-333",
      text: "맞출 때 돌리는 것은",
      moves: {
        "바깥 층과 큐브 돌려 쥐기만": "R U y F",
        "Rw처럼 바깥 두 층도": "Rw",
        "2R처럼 안쪽 층도": "2R",
      },
      goal: paired,
    },
    {
      lesson: "555-as-333",
      text: "센터가 갈라졌어요",
      moves: { "센터부터 다시 모아요": "" },
      goal: (p) => centersSolved(5, p.state),
      says: (p) => when(!centersSolved(5, p.state), "센터가 갈라졌어요"),
    },
    { lesson: "big67-centers", text: "윗면 3L 층은 이미", goal: solved },
    {
      lesson: "big67-centers",
      text: "바로 뒤쪽 칸에",
      moves: {
        "U2로 그 블럭을 한가운데 바로 앞쪽 칸으로 옮겨요":
          "U2 4R U 3L' U' 4R' U 3L U'",
        "U로 돌려요": "U 4R U 3L' U' 4R' U 3L U'",
      },
      goal: solved,
    },
    {
      lesson: "big67-centers",
      text: "쓰지 않는 것은",
      moves: {
        "안쪽 가로 층(2U·3D 같은)": "2U 3D",
        "막대 넣기(2R U2 2R')": "2R U2 2R'",
      },
      // 오른쪽·왼쪽 면에 이미 만든 센터가 흩어지는 것
      goal: (p) => !plainCenter(p, "R") || !plainCenter(p, "L"),
    },
    {
      lesson: "big67-edges",
      text: "안쪽 겹 날개 둘만",
      moves: {
        "2R을 3R로, 2L을 3L로 바꾼 날개 바꾸기 공식": FLIP_7_INNER,
        "2R·2L 그대로인 날개 바꾸기 공식": FLIP5,
        "엣지 뒤집기": PAIR4,
      },
      goal: solved,
    },
    {
      lesson: "big67-parity-666",
      text: "바깥 겹 날개 둘만",
      moves: {
        "2R·2L 그대로인 날개 바꾸기 공식": FLIP5,
        "2R을 3R로, 2L을 3L로 바꾼 공식": FLIP_7_INNER,
      },
      goal: solved,
    },
    {
      lesson: "big67-parity-666",
      text: "위를 보는 노란 엣지가 셋",
      moves: {
        "2R·2L을 2-3Rw·2-3Lw로 바꾼 날개 바꾸기 공식": FLIP_6_BOTH,
        "2R·2L 그대로인 날개 바꾸기 공식": FLIP5,
        "바보토끼이빨 공식": "2-3Rw2 U2 2-3Rw2 3Uw2 2-3Rw2 3Uw2 U2",
      },
      goal: solved,
    },
    {
      lesson: "big67-parity-666",
      text: "바보토끼이빨 공식은",
      // 묶인 채로 엣지 둘만 바뀐다
      goal: (p) => paired(p) && !solvedAnyTop(p),
    },
  ],
  situation: [
    [
      "555-last-two-edges",
      "어디서 묶을까요",
      (p) =>
        when(topIsPaired(p) && !paired(p), "위·아래 층이 묶인 엣지로 찼어요"),
    ],
  ],
};
