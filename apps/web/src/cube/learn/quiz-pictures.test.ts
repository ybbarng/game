// 배우기 문제의 물음이 「○○가 △△에 있어요」라고 말한 상황과 그림(`setup`)이 같은지 엔진으로 본다. 물음은 조각 자리를
// 말하는데 그림은 섞은 그대로이거나 맞춘 큐브여서, 그림을 보고 풀 수 없던 문제 열아홉이 있었다(2026-12-24).
import {
  applyMoves,
  cubeTopology,
  faceColors,
  parseMoves,
  solvedCube,
} from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";
import { describe, expect, it } from "vitest";

import { PARITY_4X4 } from "./algs-big";
import { BLD_ALGS } from "./bld";
import { COURSES } from "./courses";
import { stepPicture } from "./interact";
import { maskFor, placedTopCorners } from "./judge";
import { sendCorners } from "./lessons-bld";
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
  return look(
    size,
    applyMoves(size, solvedCube(size), parseMoves(size, setup.alg)),
  );
}

/** 그 큐브의 스티커 색 읽기 */
function look(size: number, state: PuzzleState) {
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

  it("블라인드 패리티: 엣지 블럭은 모두 제자리이고, 보낼 코너 블럭 하나 말고도 위-앞-오른쪽·위-뒤-오른쪽이 바뀌어 있다", () => {
    const { state } = picture("bld-parity", "엣지 블럭을 다 보낸 뒤");
    /** 맞춘 큐브와 다른 자리(면 글자 차례로) */
    const wrong = (s: PuzzleState) => {
      const { topo, colors } = look(3, s);
      return topo.pieces
        .filter((p) =>
          p.stickers.some((x) => colors[x] !== topo.stickers[x]?.face),
        )
        .map((p) =>
          p.stickers
            .map((x) => FACE[topo.stickers[x]?.face as number])
            .sort()
            .join(""),
        )
        .sort();
    };
    expect(wrong(state)).toEqual(["BLU", "BRU", "DFR", "FRU"]);
    // 패리티 공식이 위-앞-오른쪽·위-뒤-오른쪽을 고치면 버퍼와 V 자리 코너 블럭만 남는다. 함께 바뀐 위-뒤·위-왼쪽 엣지 블럭은
    // 코너 블럭을 하나 보낼 때 돌아온다
    const parity = BLD_ALGS.find((a) => a.id === "bld-op-parity")?.algs[0];
    const after = applyMoves(3, state, parseMoves(3, parity as string));
    expect(wrong(after)).toEqual(["BLU", "BU", "DFR", "LU"]);
    const sent = applyMoves(3, after, parseMoves(3, sendCorners("V")));
    expect(wrong(sent)).toEqual([]);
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

  it("4×4 바보토끼이빨: 옆면은 다 맞았고 제자리 코너 블럭은 둘, 공식을 치면 엣지 둘도 바뀌어 3×3에서 나오는 모양이 된다", () => {
    const { state } = picture("444-as-333", "제자리 코너가 꼭 둘");
    /** 옆면 윗줄에서 엣지(가운데 두 칸)가 그 면 센터와 다른 면의 수 */
    const wrongEdges = (s: PuzzleState) => {
      const p = look(4, s);
      return ["F", "B", "R", "L"].filter((f) =>
        [-0.5, 0.5].some((v) => p.at(f, v, 1.5, v) !== p.at(f, v, 0.5, v)),
      ).length;
    };
    expect(wrongEdges(state)).toBe(0);
    expect(placedTopCorners(4, state)).toBe(2);
    // 코너 블럭 둘만 바뀐 것은 3×3에 없고, 엣지 둘이 함께 바뀌면 있다(T퍼뮤와 같은 꼴)
    const parity = PARITY_4X4.find((a) => a.id === "parity-4x4-pll")?.algs[0];
    const after = applyMoves(4, state, parseMoves(4, parity as string));
    expect(wrongEdges(after)).toBe(2);
    expect(placedTopCorners(4, after)).toBe(2);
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

describe("색 배치를 묻는 문제: 물음이 말한 조각만 보이고 답은 가린다", () => {
  /** 그 문제에서 색이 보이는 스티커의 면 */
  const shown = (lesson: string, text: string) => {
    const { size, step } = QUIZZES.find(
      (q) => q.lesson === lesson && q.question.includes(text),
    ) as (typeof QUIZZES)[number];
    const topo = cubeTopology(size);
    return (maskFor(size, step.mask) ?? topo.stickers.map(() => "visible"))
      .flatMap((v, s) =>
        v === "visible" ? [FACE[topo.stickers[s]?.face as number]] : [],
      )
      .sort()
      .join("");
  };

  it("2×2: 흰-초록-주황 코너 블럭 하나(윗면·앞면·왼쪽 면)", () => {
    expect(shown("222-intro", "앞-오른쪽 위에 올")).toBe("FLU");
  });

  it("4×4: 흰 센터(위)와 초록 센터(앞)", () => {
    expect(shown("444-centers", "오른쪽에는 무슨 색")).toBe("FFFFUUUU");
  });
});

/** 가리기를 적지 않아 가까운 쪽의 가리기를 물려받아도 되는 문제 */
const INHERITS_OK = new Set([
  "333-one-alg-twist 5쪽 ll-twist", // 이 강이 내내 보는 코너 방향 단계의 가리기
  "petrus-f2l-finish 19쪽 petrus-f2l", // 위 층이 회색이라 답(노란 십자)이 드러나지 않는다
]);

it("문제 그림은 가까운 쪽의 가리기를 물려받아 말한 조각을 숨기지 않는다", () => {
  const inherited = COURSES.flatMap((c) =>
    c.lessons.flatMap((l) =>
      l.steps.flatMap((step, i) => {
        const mask = stepPicture(l, i).mask;
        return step.quiz && !step.mask && mask && mask !== "all"
          ? [`${l.id} ${i + 1}쪽 ${mask}`]
          : [];
      }),
    ),
  );
  expect(new Set(inherited)).toEqual(INHERITS_OK);
});

/** 상황을 말로 주지만 맞춘 큐브에서 물음이 말한 조각만 보이면 되거나(바로 위 시험) 특정한 상황이 아닌 문제 */
const NO_PICTURE_OK = new Set([
  "222-intro 2쪽", // 흰-초록-주황 코너 블럭이 앞-왼쪽 위(그 블럭만 보인다)
  "444-centers 10쪽", // 흰 면이 위, 초록이 앞(그 두 센터만 보인다)
  "big67-centers 9쪽", // 옆면을 만드는 동안 쓰지 않는 수(어느 상황이든 같다)
]);

it("상황을 말하는 물음에 그림을 빠뜨리지 않았다(그림이 물음과 같은지는 위 시험들이 본다)", () => {
  const bare = QUIZZES.filter(
    (q) =>
      !q.step.setup && !q.step.cases && /요\. |있으면|그럴 때/.test(q.question),
  ).map((q) => q.where);
  expect(new Set(bare)).toEqual(NO_PICTURE_OK);
});
