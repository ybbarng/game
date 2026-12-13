// 「코너 먼저」 강(lessons-corners-first.ts)이 단원 규칙(corners-first-path.ts)과 맞는지 본다(docs/47 16-59).
// 시연·해 보기의 모범 답과 고리는 규칙이 같은 상황에서 내는 것, 해 보기는 단계의 모든 경우를 지나고, 고르기 문제의 답과
// 글이 말하는 조각 움직임은 엔진으로 확인한다.
import { faceColors, solvedCube } from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";
import { describe, expect, it } from "vitest";

import { piecePlace, play } from "./beginner-path";
import {
  CORNERS_FIRST_STAGES,
  type CornersFirstStageId,
  cfGrip,
  edgeOk,
  edgePlace,
  edgeWanted,
  KEYHOLE_BACK,
  KEYHOLE_FRONT,
  LAST_SLOT,
  MID_FLIP,
  nextCornersFirstStep,
  placedCorners,
  runCornersFirstStage,
  stepMovesCf,
  TWIST,
  TWIST_BACK,
} from "./corners-first-path";
import { METHOD_COURSES } from "./courses";
import { STUCK_CORNER_SETUP } from "./lessons-333";
import {
  CF_PLACE_NONE,
  CF_TWIST_TWO,
  CF_WHITE_DOWN,
  CF_WHITE_TOP,
  CF_YELLOW_BACK,
  CF_YELLOW_TOP,
  CORNERS_FIRST_333,
} from "./lessons-corners-first";
import { algTokens, setupFor } from "./notation";
import type { Lesson, LessonStep } from "./types";

const course = METHOD_COURSES.find((c) => c.id === "333-corners-first");
const lesson = (id: string) =>
  CORNERS_FIRST_333.lessons.find((l) => l.id === id) as Lesson;
const stateOf = (alg: string) => play(solvedCube(3), alg);
const startOf = (st: LessonStep) =>
  stateOf(st.setup && "alg" in st.setup ? st.setup.alg : "");

/** 쪽의 공식으로 그 쪽이 가르치는 단계를 가른다(코너 여덟 셋 · 엣지 열둘 넷) */
function stageOf(l: Lesson, st: LessonStep): CornersFirstStageId {
  const alg = st.alg ?? "";
  const setup = st.setup && "alg" in st.setup ? st.setup.alg : "";
  if (l.id === "333-cf-corners") {
    if (/U R U' L'|L' U R U'/.test(alg)) return "place";
    return setup.startsWith("z2") ? "twist" : "corners";
  }
  if (alg.includes(MID_FLIP)) return "flip";
  if (/M/.test(alg)) return "middle";
  if (/R' E' R|R E' R'/.test(alg)) return "yellow";
  return "white";
}

/** 모범 답이 있는 시연·해 보기 쪽(고정 상황) */
const answered = CORNERS_FIRST_333.lessons
  .filter((l) => l.id !== "333-cf-intro")
  .flatMap((l) =>
    l.steps
      .filter(
        (st) =>
          (st.kind === "demo" || st.kind === "try") &&
          st.alg &&
          st.setup &&
          "alg" in st.setup,
      )
      .map((st) => ({ l, st, stage: stageOf(l, st) })),
  );

describe("강 차례와 이름", () => {
  it("강의는 첫 강 「코너 먼저 한눈에」 → 전체 흐름 → 코너 여덟 → 엣지 열둘 → 처음부터 끝까지이고, 강 이름은 지도 걸음 이름 그대로다", () => {
    expect(course?.lessons.map((l) => l.title)).toEqual([
      "코너 먼저 한눈에",
      "전체 흐름",
      "코너 여덟",
      "엣지 열둘",
      "처음부터 끝까지",
    ]);
    expect(course?.stages?.map((s) => [s.title, s.lessons])).toEqual([
      ["코너 여덟", ["333-cf-corners"]],
      ["엣지 열둘", ["333-cf-edges"]],
    ]);
  });
});

describe("강 모범 답 = 경우별 정해진 길", () => {
  it("시연·해 보기의 모범 답은 규칙이 그 상황에서 그 단계를 끝까지 치는 수다", () => {
    const bad: string[] = [];
    for (const { l, st, stage } of answered) {
      const run = runCornersFirstStage(stage, startOf(st));
      const rule = run.steps.map(stepMovesCf).join(" ");
      // 노란 엣지 공식의 짜임 시연만 R2를 R R로 나눠 보인다(끝 모양은 같다)
      const same =
        rule === st.alg || (st.alg === "R' E' R R E' R'" && rule === LAST_SLOT);
      if (!same)
        bad.push(`${l.title} 「${st.body.slice(0, 20)}」 ${st.alg} ≠ ${rule}`);
    }
    expect(bad).toEqual([]);
  });

  it("해 보기·시연이 단계마다 모든 경우를 한 번 이상 지난다(윗면·아랫면만 돌리는 경우는 빼고)", () => {
    const met = new Set<string>();
    for (const { st, stage } of answered)
      for (const s of runCornersFirstStage(stage, startOf(st)).steps)
        met.add(`${stage}/${s.caseId}`);
    const want = CORNERS_FIRST_STAGES.flatMap((s) =>
      s.cases
        .filter((c) => !(c.id === "align" && s.id !== "white"))
        .map((c) => `${s.id}/${c.id}`),
    );
    expect(want.filter((k) => !met.has(k))).toEqual([]);
  });

  it("단계마다 마지막 해 보기는 연습 섞기로 아무 경우나 낸다", () => {
    const rules = CORNERS_FIRST_333.lessons.flatMap((l) =>
      l.steps
        .filter((st) => st.kind === "try" && st.setup && "rule" in st.setup)
        .map((st) => [l.id, st.goal, (st.setup as { rule: string }).rule]),
    );
    expect(rules).toEqual([
      ["333-cf-corners", "cf-white-corners", "random-cross"],
      ["333-cf-corners", "cf-corners-placed", "cf-white-corners-solved"],
      ["333-cf-corners", "cf-corners", "random-cross"],
      ["333-cf-edges", "cf-white-edges", "cf-corners-solved"],
      ["333-cf-edges", "cf-yellow-edges", "cf-white-edges-solved"],
      ["333-cf-edges", "solved", "cf-ud-solved"],
      ["333-cf-edges", "solved", "cf-corners-solved"],
    ]);
  });

  it("덩어리 글의 수를 이으면 쪽 공식이다", () => {
    for (const l of CORNERS_FIRST_333.lessons)
      for (const st of l.steps) {
        if (!st.chunks) continue;
        expect(
          algTokens(st.chunks.map((c) => c.moves).join(" ")),
          `${l.title} ${st.body.slice(0, 20)}`,
        ).toEqual(algTokens(st.alg ?? ""));
      }
  });
});

describe("쥐는 기준 고리", () => {
  it("시연·해 보기의 고리는 규칙이 고르는 쥐는 기준이다(첫 층 코너는 넣을 자리, 나머지는 조각)", () => {
    for (const { l, st, stage } of answered) {
      const want = cfGrip(stage, startOf(st));
      expect(st.focus ?? [], `${l.title} ${st.body.slice(0, 20)}`).toEqual(
        want,
      );
    }
  });

  it("첫 층 코너는 「@」 자리 고리이고, 엣지 열둘은 가운데 층이 센터를 옮겨 조각 고리다", () => {
    const corners = cfGrip("corners", stateOf(setupFor("y D R' D' R D")));
    expect(corners[0]?.startsWith("@")).toBe(true);
    for (const st of answered.filter((x) => x.l.id === "333-cf-edges"))
      for (const f of st.st.focus ?? []) expect(f.startsWith("@")).toBe(false);
  });
});

describe("고르기 문제와 글이 말하는 조각 = 엔진", () => {
  const quiz = (l: string, i: number) => {
    const st = lesson(l).steps.filter((s) => s.kind === "quiz")[i];
    if (!st?.quiz) throw new Error(`${l} ${i}번째 문제 없음`);
    return { st, s: startOf(st) };
  };
  const answer = (st: LessonStep) => st.quiz?.choices[st.quiz.answer];

  it("코너 여덟 첫 쪽: 자리 밑 흰 코너 블럭의 흰색이 오른쪽", () => {
    const { st, s } = quiz("333-cf-corners", 0);
    // 흰-초록-빨강 코너 블럭의 흰색이 오른쪽, 초록이 앞, 빨강이 아래(앞-오른쪽 아래)
    expect(piecePlace(s, ["U", "F", "R"])).toEqual(["R", "F", "D"]);
    expect(answer(st)).toBe("오른쪽");
  });

  it("코너 여덟 횟수 문제: 흰색이 아래라 세 번", () => {
    const { st, s } = quiz("333-cf-corners", 1);
    expect(piecePlace(s, ["U", "F", "R"])[0]).toBe("D");
    expect(answer(st)).toBe("세 번");
  });

  it("위 코너 자리 첫 쪽: 제자리 노란 코너 블럭은 하나", () => {
    const { st, s } = quiz("333-cf-corners", 2);
    expect(placedCorners(s)).toEqual(["UFR"]);
    expect(answer(st)).toBe("하나");
  });

  it("흰 코너 「다른 위 자리」 해 보기: 뺀 블럭의 제자리(쥔 뒤 앞-오른쪽 위)에 다른 흰 코너 블럭이 들어 있어 넣을 때 밀려난다", () => {
    const s = stateOf(STUCK_CORNER_SETUP);
    const held = play(s, "y' R' D' R D y D");
    const ufr = [8, 20, 9].map((i) => faceColors(3, held)[i]);
    expect(ufr).toContain(0);
    // 쥔 앞-오른쪽 위 자리의 제자리 블럭은 흰-초록-빨강이 아니라 지금 자리 밑(앞-오른쪽 아래)에 있다
    expect(
      nextCornersFirstStep("corners", play(s, "y' R' D' R D"))?.caseId,
    ).toBe("bottom-right");
  });

  it("「지금 쥔 그대로는 제자리 코너 블럭이 하나가 아니에요」 해 보기: 정말 하나가 아니고, 윗면을 돌리면 하나가 된다", () => {
    const s = stateOf(setupFor("U y U R U' L' U R' U' L", "z2"));
    expect(placedCorners(s).length).not.toBe(1);
    expect(nextCornersFirstStep("place", s)?.hold).toBe("U y");
  });

  it("「제자리가 하나만 되지 않음」: 윗면을 어떻게 돌려도 하나·넷이 아니고, 그대로 한 번 치면 하나나 넷인 방향이 생긴다", () => {
    const s = stateOf(setupFor(CF_PLACE_NONE, "z2"));
    const counts = ["", "U", "U2", "U'"].map(
      (u) => placedCorners(play(s, u)).length,
    );
    expect(counts.filter((k) => k === 1 || k === 4)).toEqual([]);
    expect(nextCornersFirstStep("place", s)?.caseId).toBe("none");
    const after = play(s, "U R U' L' U R' U' L");
    expect(nextCornersFirstStep("place", after)?.caseId).not.toBe("none");
  });

  it("위 코너 방향 첫 쪽: 앞-오른쪽 위 노란색이 오른쪽이라 코너 돌리기 두 번", () => {
    const { st, s } = quiz("333-cf-corners", 4);
    // 앞-오른쪽 위 자리의 오른쪽 스티커(9번)가 노랑
    expect(faceColors(3, s)[9]).toBe(3);
    expect(nextCornersFirstStep("twist", s)?.caseId).toBe("right");
    expect(answer(st)).toBe("R' D' R D 두 번");
    expect(setupFor(CF_TWIST_TWO, "z2")).toBe(
      (st.setup as { alg: string }).alg,
    );
  });

  it("위 코너 방향 문제의 오답은 이름 붙은 틀린 생각 둘에서만 나오고, 둘 다 정답과 다르다", () => {
    const { st, s } = quiz("333-cf-corners", 4);
    // 정답 정의(규칙 twistNext)와 따로, 앞-오른쪽 위 코너 블럭의 노란 스티커가 보는 쪽을 그림에서 읽는다
    const col = faceColors(3, s);
    const yellowAt = (
      [
        ["U", 8],
        ["R", 9],
        ["F", 20],
      ] as const
    ).find(([, i]) => col[i] === 3)?.[0];
    expect(yellowAt).toBe("R");
    const caseOf = (stage: CornersFirstStageId, id: string) => {
      const c = CORNERS_FIRST_STAGES.find((x) => x.id === stage)?.cases.find(
        (x) => x.id === id,
      );
      if (!c) throw new Error(`${stage}/${id} 경우 없음`);
      return c;
    };
    const say = (c: { alg: string; times: number }) =>
      `${c.alg === TWIST_BACK ? "거꾸로 " : ""}${c.alg} ${["", "한 번", "두 번", "세 번"][c.times]}`;
    const facing = yellowAt === "R" ? "right" : "front";
    const wrongIdeas: Record<string, string> = {
      // 오른쪽·앞의 짝을 바꿔 기억함: 오른쪽이면 거꾸로 두 번
      "오른쪽·앞 짝을 바꿈": say(
        caseOf("twist", facing === "right" ? "front" : "right"),
      ),
      // 제자리와 자리 밑을 가르지 않음: 흰 코너 넣기의 자리 밑 같은 쪽 경우 횟수를 씀
      "자리 밑 횟수를 씀": say(
        caseOf("corners", facing === "right" ? "bottom-right" : "bottom-front"),
      ),
    };
    const right = answer(st);
    const wrongs = st.quiz?.choices.filter((c) => c !== right) ?? [];
    expect([...wrongs].sort()).toEqual(Object.values(wrongIdeas).sort());
    for (const [name, text] of Object.entries(wrongIdeas))
      expect(text, name).not.toBe(right);
    // 해설 「한 번만 치면 제자리에서 빠져 아래 층으로 내려가요」: 앞-오른쪽 위 블럭이 코너 돌리기 한 번 뒤 아래 층에 있다
    const piece = [8, 20, 9].map(
      (i) => (["U", "R", "F", "D", "L", "B"] as const)[col[i] as number],
    ) as ("U" | "R" | "F" | "D" | "L" | "B")[];
    expect(piecePlace(play(s, TWIST), piece)).toContain("D");
    expect(st.quiz?.why).toContain("한 번만 치면 제자리에서 빠져 아래 층으로");
  });

  it("엣지 열둘 첫 쪽: 위-왼쪽에 들어갈 것은 흰-주황이고, 왼쪽 센터 블럭은 주황이 아니다", () => {
    const { st, s } = quiz("333-cf-edges", 0);
    expect(edgeWanted(s, "UL")).toEqual([0, 4]);
    expect(faceColors(3, s)[40]).not.toBe(4);
    expect(answer(st)).toBe("흰-주황 엣지 블럭");
  });

  it("흰 엣지 경우 문제: 흰 스티커가 오른쪽을 보는 블럭이 뒤-오른쪽이라 L' E L", () => {
    const { st, s } = quiz("333-cf-edges", 1);
    expect(edgePlace(s, [0, 4])).toEqual({ slot: "BR", face: "R" });
    expect(answer(st)).toBe(KEYHOLE_BACK);
  });

  it("흰 엣지 시연: 아래-앞 → 아랫면을 돌려 아래-왼쪽 → 꺼내면 흰 스티커가 오른쪽인 뒤-오른쪽", () => {
    const s = stateOf(setupFor(CF_WHITE_DOWN));
    expect(edgePlace(s, [0, 4]).slot).toBe("DF");
    expect(edgePlace(play(s, "D'"), [0, 4]).slot).toBe("DL");
    expect(edgePlace(play(s, `D' ${KEYHOLE_FRONT}`), [0, 4])).toEqual({
      slot: "BR",
      face: "R",
    });
  });

  it("흰 엣지 시연: 흰-주황 엣지 블럭이 제자리(위-왼쪽)에서 뒤집혀 있다", () => {
    const s = stateOf(setupFor(CF_WHITE_TOP));
    expect(edgePlace(s, [0, 4]).slot).toBe("UL");
    expect(edgeOk(s, "UL")).toBe(false);
  });

  it("노란 엣지 문제: 넣을 블럭이 앞-왼쪽, 노란 스티커가 앞이라 한 번", () => {
    const { st, s } = quiz("333-cf-edges", 2);
    expect(edgePlace(s, edgeWanted(s, "UR"))).toEqual({
      slot: "FL",
      face: "F",
    });
    expect(answer(st)).toBe("한 번");
  });

  it("노란 엣지 두 번 시연: E 뒤 뒤-왼쪽에서 노란 스티커가 뒤, 한 번 치면 앞-왼쪽에서 앞", () => {
    const s = stateOf(setupFor(CF_YELLOW_BACK, "z2"));
    const want = edgeWanted(s, "UR");
    expect(edgePlace(play(s, "E"), want)).toEqual({ slot: "BL", face: "B" });
    expect(edgePlace(play(s, `E ${LAST_SLOT}`), want)).toEqual({
      slot: "FL",
      face: "F",
    });
  });

  it("노란 엣지 위 층 시연: 위-오른쪽 블럭이 제자리에서 뒤집혀 있고, 한 번 치면 뒤-왼쪽으로 나온다", () => {
    const s = stateOf(setupFor(CF_YELLOW_TOP, "z2"));
    const want = edgeWanted(s, "UR");
    expect(edgePlace(s, want).slot).toBe("UR");
    expect(edgeOk(s, "UR")).toBe(false);
    expect(edgePlace(play(s, LAST_SLOT), want).slot).toBe("BL");
  });

  it("가운데 층 문제: 제자리 엣지 블럭은 아래-뒤 하나", () => {
    const { st, s } = quiz("333-cf-edges", 3);
    const placed = ["UF", "UB", "DF", "DB"].filter(
      (slot) => edgePlace(s, edgeWanted(s, slot)).slot === slot,
    );
    expect(placed).toEqual(["DB"]);
    expect(answer(st)).toBe("하나");
  });

  it("뒤집기 문제: 뒤집힌 엣지 블럭은 위-앞·위-뒤 둘", () => {
    const { st, s } = quiz("333-cf-edges", 4);
    const flipped = ["UF", "UB", "DF", "DB"].filter((x) => !edgeOk(s, x));
    expect(flipped).toEqual(["UF", "UB"]);
    expect(answer(st)).toBe("둘");
  });

  it("첫 강 키홀 시연: 고리를 두른 앞-오른쪽 엣지 블럭이 위-왼쪽에 들어간다", () => {
    const st = lesson("333-cf-intro").steps.find(
      (s) => s.kind === "demo",
    ) as LessonStep;
    expect(st.focus).toEqual(["FR"]);
    expect(edgePlace(stateOf(st.alg ?? ""), [1, 2]).slot).toBe("UL");
  });
});

describe("글", () => {
  const text = CORNERS_FIRST_333.lessons
    .flatMap((l) => [
      l.summary,
      ...l.steps.flatMap((s) => [
        s.body,
        s.passedText ?? "",
        s.quiz?.question ?? "",
        ...(s.quiz?.choices ?? []),
        s.quiz?.why ?? "",
        ...(s.chunks ?? []).map((c) => c.says),
      ]),
    ])
    .join("\n");

  it("「될 때까지」·「최대」·「알아서」 같은 끝없는 말이 없다", () => {
    expect(text).not.toMatch(/될 때까지|최대|알아서|잘 보고|한두 번/);
  });

  it("전문 이름(키홀·퍼뮤·LSE)과 큰 큐브 낱말 「줄」을 쓰지 않는다", () => {
    expect(text).not.toMatch(/키홀|퍼뮤|LSE|가운데 줄|[^옆면 ]윗줄/);
  });

  it("「빈자리」는 뜻을 알린 쪽부터 쓴다", () => {
    const first = text.indexOf("빈자리");
    expect(text.slice(first, first + 40)).toMatch(/빈자리」라고 부를게요/);
  });

  it("시연 글이 말한 상황(맞춘 상태와 다른 큐브) 표시 함수가 쓰는 상태는 맞춘 큐브가 아니다", () => {
    for (const { st } of answered)
      expect(startOf(st) as PuzzleState).not.toEqual(solvedCube(3));
  });
});
