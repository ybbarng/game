// 페트루스 강의의 쥐는 방향은 해법 지도 마디와 같다(docs/47 16-47): 지도 마디는 여러 해법이 함께 쓰고 마지막 층 단계를
// 노란 면이 위인 모습(「노란 십자」 등)으로 그린다. 그래서 강의는 처음부터 노란 면 위·초록 앞으로 쥐고 블록을 흰 쪽에
// 쌓는다. 흰 면을 위로 쥐고 노란 쪽에 쌓으면 「노란 십자」 단계에서 큐브가 흰 십자 모양이 되어 지도와 어긋났다.
import { faceColors, solvedCube } from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";
import { describe, expect, it } from "vitest";

import { METHOD_COURSES } from "./courses";
import { goalMet, stepStart } from "./judge";
import {
  PETRUS_222_QUIZ,
  PETRUS_223_QUIZ,
  PT_F2L_DEMO,
  PT_F2L_DEMO_START,
} from "./lessons-zz";
import { PETRUS_EDGES, placePetrusEdge } from "./petrus-path";
import { play3 } from "./zz-path";

const WHITE = 0;
const GREEN = 2;
const YELLOW = 3;
/** 면(U R F D L B) 가운데 칸의 색 */
const centerOf = (s: PuzzleState, face: number) =>
  faceColors(3, s)[face * 9 + 4] as number;
const held = (s: PuzzleState) => ({
  up: centerOf(s, 0),
  front: centerOf(s, 2),
});

const petrus = METHOD_COURSES.find((c) => c.id === "petrus");

describe("페트루스 강의는 노란 면 위·초록 앞으로 쥔다", () => {
  it("강의 끝에 다른 강의처럼 「처음부터 끝까지」 강이 붙고, 섞인 큐브도 노란 면 위로 쥔다", () => {
    expect(petrus?.lessons.map((l) => l.title)).toEqual([
      "페트루스 한눈에",
      "F2L 마무리",
      "처음부터 끝까지",
    ]);
    const finale = petrus?.lessons.at(-1);
    expect(finale?.steps.map((s) => s.setup)).toEqual([
      { rule: "petrus-random" },
      { rule: "petrus-random" },
    ]);
  });

  it("쪽마다 시작 큐브는 노란 면 위·초록 앞이다(첫 쪽 둘러보기는 흰 면 위에서 z2로 돌려 보는 곳이라 뺀다)", () => {
    const wrong: string[] = [];
    for (const l of petrus?.lessons ?? [])
      l.steps.forEach((st, i) => {
        if (st.kind === "look") return;
        for (const seed of [1, 2, 3]) {
          const h = held(stepStart(l, st, seed));
          if (h.up !== YELLOW || h.front !== GREEN)
            wrong.push(`${l.title} ${i + 1}쪽(씨앗 ${seed})`);
        }
      });
    expect(wrong).toEqual([]);
  });

  it("첫 쪽 둘러보기는 흰 면을 아래로 보내야 통과한다", () => {
    const look = petrus?.lessons[0]?.steps[0];
    expect(look?.kind).toBe("look");
    expect(look?.look).toEqual({ color: "U", on: "D" });
  });

  it("F2L 마무리를 끝낸 큐브는 지도 마디 「노란 십자」 그대로다(노란 면 위, 아래 두 층 맞음, 윗면 노란 십자)", () => {
    const s = play3(
      solvedCube(3),
      `${PT_F2L_DEMO_START} ${PT_F2L_DEMO.join(" ")}`,
    );
    expect(held(s)).toEqual({ up: YELLOW, front: GREEN });
    expect(goalMet(3, s, "yellow-cross")).toBe(true);
    // 아래 두 층은 흰 쪽이다
    expect(centerOf(s, 3)).toBe(WHITE);
  });

  it("블록 문제 둘의 그림 상황에서 규칙이 고르는 첫 수가 문제의 답과 같다", () => {
    const [dl, , df] = PETRUS_EDGES;
    if (!dl || !df) throw new Error("엣지 표가 비었다");
    expect(placePetrusEdge(play3(solvedCube(3), PETRUS_222_QUIZ), dl)).toBe(
      "U' L2",
    );
    expect(
      placePetrusEdge(play3(solvedCube(3), PETRUS_223_QUIZ), df).split(" ")[0],
    ).toBe("R");
  });
});
