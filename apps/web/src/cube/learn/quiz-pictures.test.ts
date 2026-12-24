// 배우기 문제의 물음이 「○○가 △△에 있어요」라고 말한 상황과 그림(`setup`)이 같은지 엔진으로 본다. 물음은 조각 자리를
// 말하는데 그림은 섞은 그대로이거나 맞춘 큐브여서, 그림을 보고 풀 수 없던 문제 열여덟이 있었다(2026-12-24).
import {
  applyMoves,
  cubeTopology,
  faceColors,
  parseMoves,
  solvedCube,
} from "@game/cube-engine";
import { describe, expect, it } from "vitest";

import { COURSES } from "./courses";
import type { LessonStep } from "./types";
import { badEdges, pieceAt, pieceSolved } from "./zz-path";

const FACE = "URFDLB";
const [W, R, G, Y, O, B] = [0, 1, 2, 3, 4, 5];

const QUIZZES = COURSES.flatMap((c) =>
  c.lessons.flatMap((l) =>
    l.steps.flatMap((step, i) =>
      step.quiz
        ? [
            {
              where: `${l.id} ${i + 1}쪽`,
              lesson: l.id,
              size: l.size,
              step: step as LessonStep,
              question: step.quiz.question,
            },
          ]
        : [],
    ),
  ),
);

/** 그 강에서 물음에 이 글이 든 문제의 그림 */
function picture(lesson: string, text: string) {
  const found = QUIZZES.filter(
    (q) => q.lesson === lesson && q.question.includes(text),
  );
  expect(found.map((q) => q.where)).toHaveLength(1);
  const { size, step } = found[0] as (typeof QUIZZES)[number];
  const setup = step.setup;
  if (!setup || !("alg" in setup)) throw new Error(`그림이 없다: ${text}`);
  const state = applyMoves(size, solvedCube(size), parseMoves(size, setup.alg));
  const topo = cubeTopology(size);
  const colors = faceColors(size, state);
  /** 면과 좌표(x 오른쪽, y 위, z 앞. 가장자리 면의 좌표는 그대로 두고 나머지 둘만 견준다)의 스티커 색 */
  const at = (face: string, x: number, y: number, z: number) => {
    const p = topo.stickers.findIndex(
      (s) =>
        FACE[s.face] === face &&
        [x, y, z].every((v, k) => {
          const axis = { U: 1, D: 1, F: 2, B: 2, R: 0, L: 0 }[face];
          return k === axis || s.position[k] === v;
        }),
    );
    if (p < 0) throw new Error(`자리 없음 ${face} ${x},${y},${z}`);
    return colors[p];
  };
  return { state, at, colors, topo };
}

/** 가운데 줄 날개: 줄(앞-오른쪽 등)과 위·아래 → 두 면의 색 */
function wing(
  p: ReturnType<typeof picture>,
  line: "FR" | "FL" | "BR" | "BL",
  y: number,
  edge: number,
): number[] {
  const x = line[1] === "R" ? edge : -edge;
  const z = line[0] === "F" ? edge : -edge;
  return [
    p.at(line[0] as string, x, y, 0) as number,
    p.at(line[1] as string, 0, y, z) as number,
  ].sort();
}

describe("3×3 문제 그림", () => {
  it("옆면 맞추기: 제자리인 엣지 블럭 둘은 앞과 뒤다", () => {
    const { state } = picture("333-ll-edges", "둘이 마주 보면");
    const solved = [G, B, R, O].filter((c) => pieceSolved(state, [Y, c]));
    expect(solved).toEqual([G, B]);
  });

  it("ZZ 엣지 방향: 나쁜 엣지는 둘이고 둘 다 앞면에 있다", () => {
    const { state } = picture("zz-eo", "둘 다 앞면에");
    const bad = badEdges(state);
    expect(bad).toHaveLength(2);
    for (const faces of bad) expect(faces).toContain(G);
  });

  it("ZZ EO라인: 흰-초록은 아래-앞 제자리, 흰-파랑은 아래-오른쪽", () => {
    const { state } = picture("zz-eoline", "아래-오른쪽에 있으면");
    expect(badEdges(state)).toEqual([]);
    expect(pieceSolved(state, [W, G])).toBe(true);
    expect(pieceAt(state, [W, B]).slot).toBe("DR");
  });

  it("ZZ 블록 바닥: 흰-빨강이 위-앞에 있고 EO라인은 맞아 있다", () => {
    const { state } = picture("zz-f2l", "흰-빨강 엣지 블럭이 위-앞에");
    expect(pieceAt(state, [W, R]).slot).toBe("FU");
    expect(badEdges(state)).toEqual([]);
    expect(pieceSolved(state, [W, G])).toBe(true);
    expect(pieceSolved(state, [W, B])).toBe(true);
  });

  it("ZZ 왼쪽 블록: 짝 엣지 블럭은 아래-오른쪽, 짝 코너 블럭은 앞-왼쪽 위, 바닥과 EO라인은 맞아 있다", () => {
    const { state } = picture("zz-f2l", "짝 엣지 블럭이 아래-오른쪽");
    expect(pieceAt(state, [G, R]).slot).toBe("DR");
    expect(pieceAt(state, [W, G, R]).slot).toBe("FLU");
    expect(badEdges(state)).toEqual([]);
    for (const c of [R, G, B]) expect(pieceSolved(state, [W, c])).toBe(true);
  });

  it("블라인드 글자: 버퍼(위-오른쪽)의 윗면 스티커는 흰색, 옆 스티커는 초록", () => {
    const { at } = picture("bld-letters", "버퍼 자리 윗면");
    expect([at("U", 1, 0, 0), at("R", 0, 1, 0)]).toEqual([W, G]);
  });

  it("블라인드 패리티: 엣지 블럭은 모두 제자리이고 코너 블럭만 남았다", () => {
    const { topo, colors } = picture("bld-parity", "엣지 블럭을 다 보낸 뒤");
    const wrong = (kind: string) =>
      topo.pieces.filter(
        (p) =>
          p.kind === kind &&
          p.stickers.some((s) => colors[s] !== topo.stickers[s]?.face),
      ).length;
    expect(wrong("edge")).toBe(0);
    expect(wrong("corner")).toBeGreaterThan(0);
  });
});

describe("큰 큐브 문제 그림", () => {
  it("4×4 센터: 앞면 왼쪽 위 칸이 흰색, 윗면 왼쪽 뒤 칸은 흰색이 아니다", () => {
    const { at } = picture("444-centers", "앞면 왼쪽 위에 있어요");
    expect(at("F", -0.5, 0.5, 0)).toBe(W);
    expect(at("U", -0.5, 0, -0.5)).not.toBe(W);
  });

  it("4×4 옆면 센터: 위 빨강·오른쪽 흰·앞 파랑·뒤 초록·아래 주황으로 쥐었고 빨간 센터 블럭 하나가 아랫면에 있다", () => {
    const { at } = picture("444-centers", "빨간 센터 블럭이 아랫면에");
    const cells = [-0.5, 0.5].flatMap((a) =>
      [-0.5, 0.5].map((b) => [a, b] as const),
    );
    const face = (f: string) =>
      cells.map(([a, b]) =>
        f === "U" || f === "D"
          ? at(f, a, 0, b)
          : f === "R"
            ? at(f, 0, a, b)
            : at(f, a, b, 0),
      );
    expect(face("R")).toEqual([W, W, W, W]);
    expect(face("F")).toEqual([B, B, B, B]);
    expect(face("B")).toEqual([G, G, G, G]);
    expect(face("U").filter((c) => c === R)).toHaveLength(3);
    expect(face("D").filter((c) => c === R)).toHaveLength(1);
    expect(face("D").filter((c) => c === O)).toHaveLength(3);
  });

  it("4×4 엣지 Uw 경우: 위 날개의 짝은 뒤-오른쪽 줄 위, 아래 날개의 짝은 다른 가운데 줄 위", () => {
    const p = picture("444-edges", "뒤-오른쪽 줄의 위에");
    const up = wing(p, "FR", 0.5, 1.5);
    const down = wing(p, "FR", -0.5, 1.5);
    expect(up).not.toEqual(down);
    expect(wing(p, "BR", 0.5, 1.5)).toEqual(up);
    expect(wing(p, "BL", 0.5, 1.5)).toEqual(down);
  });

  it("4×4 엣지 뒤집기 먼저: 아래 날개의 짝은 다른 줄 위, 위 날개의 짝은 다른 줄 아래", () => {
    const p = picture("444-edges", "그럴 때는");
    const up = wing(p, "FR", 0.5, 1.5);
    const down = wing(p, "FR", -0.5, 1.5);
    expect(up).not.toEqual(down);
    expect(wing(p, "FL", -0.5, 1.5)).toEqual(up);
    expect(wing(p, "FL", 0.5, 1.5)).toEqual(down);
  });

  it("5×5 센터: 흰 센터 블럭이 아랫면 뒤 십자 칸, 윗면 앞 십자 칸은 흰색이 아니다", () => {
    const { at } = picture("555-centers", "아랫면 뒤 십자 칸");
    expect(at("D", 0, 0, -1)).toBe(W);
    expect(at("U", 0, 0, 1)).not.toBe(W);
  });

  it("7×7 막대: 윗면 3L 층과 앞면 3R 층은 흰 막대, 윗면 3R 층은 흰색이 아닌 세로 열", () => {
    const { at } = picture("big67-centers", "윗면 3L 층은 이미");
    for (const v of [-2, -1, 0, 1, 2]) {
      expect(at("U", -1, 0, v)).toBe(W);
      expect(at("F", 1, v, 0)).toBe(W);
      expect(at("U", 1, 0, v)).not.toBe(W);
    }
  });

  it("7×7 가운데 세로 열: 한가운데 바로 뒤쪽 칸만 흰색이 아니다", () => {
    const { at } = picture("big67-centers", "바로 뒤쪽 칸에");
    expect([-2, -1, 0, 1, 2].filter((z) => at("U", 0, 0, z) !== W)).toEqual([
      -1,
    ]);
  });

  it("7×7 안쪽 겹, 6×6 바깥 겹 토끼이빨: 말한 겹의 날개 둘만 바뀌었다", () => {
    const seven = picture("big67-edges", "안쪽 겹 날개 둘만");
    const xs7 = [-2, -1, 0, 1, 2];
    expect(xs7.filter((x) => seven.at("U", x, 0, 3) !== W)).toEqual([-1, 1]);
    const six = picture("big67-parity-666", "바깥 겹 날개 둘만");
    const xs6 = [-1.5, -0.5, 0.5, 1.5];
    expect(xs6.filter((x) => six.at("U", x, 0, 2.5) !== W)).toEqual([
      -1.5, 1.5,
    ]);
  });

  it("6×6 통째 토끼이빨: 노란 면이 위이고 위-앞 엣지만 노란색이 위를 보지 않는다", () => {
    const p = picture("big67-parity-666", "위를 보는 노란 엣지가 셋");
    const xs = [-1.5, -0.5, 0.5, 1.5];
    const up = {
      앞: xs.map((x) => p.at("U", x, 0, 2.5) === Y),
      뒤: xs.map((x) => p.at("U", x, 0, -2.5) === Y),
      왼쪽: xs.map((z) => p.at("U", -2.5, 0, z) === Y),
      오른쪽: xs.map((z) => p.at("U", 2.5, 0, z) === Y),
    };
    const all = (v: boolean) => [v, v, v, v];
    expect(up).toEqual({
      앞: all(false),
      뒤: all(true),
      왼쪽: all(true),
      오른쪽: all(true),
    });
  });
});

/** 상황을 말로 주지만 맞춘 큐브가 그 상황과 같거나(색 배치) 특정한 상황이 아닌 문제 */
const NO_PICTURE_OK = new Set([
  "222-intro 2쪽", // 흰-초록-주황 코너 블럭이 앞-왼쪽 위(맞춘 큐브 그대로)
  "444-centers 10쪽", // 흰 면이 위, 초록이 앞(맞춘 큐브 그대로)
  "big67-centers 9쪽", // 옆면을 만드는 동안 쓰지 않는 수(어느 상황이든 같다)
]);

it("물음이 상황을 말하는 문제에는 그 상황의 그림이 있다", () => {
  const bare = QUIZZES.filter(
    (q) =>
      !q.step.setup && !q.step.cases && /요\. |있으면|그럴 때/.test(q.question),
  ).map((q) => q.where);
  expect(new Set(bare)).toEqual(NO_PICTURE_OK);
});
