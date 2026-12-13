// 「3×3 십자와 F2L」 강의의 십자 강(lessons-cross-f2l.ts)이 내는 상황과 답은 십자 최적 풀이기(cross/solver.ts)로 증명한
// 것만이다: 답을 치면 아래 십자가 되고, 그보다 짧은 답이 없다. 글이 세는 수(「가장 짧은 답이 n수」, 「어떤 십자든 8수
// 안」, 「8수가 꼭 필요한 배치는 1,000개에 하나도 안 돼요」)도 여기서 센다(docs/60 3절 1번).
import {
  applyMoves,
  isRotation,
  parseMoves,
  solvedCube,
} from "@game/cube-engine";
import { describe, expect, it } from "vitest";

import { crossDepth, crossDone, depthCounts } from "../cross/solver";
import { BEGINNER_CASE_SHEETS } from "./beginner-cases";
import {
  CROSS_DOWN_CASES,
  crossDownCase,
  EIGHT_TRIES,
  otherWhiteEdgesPlaced,
} from "./cross-down";
import { CROSS_F2L } from "./lessons-cross-f2l";
import { setupFor } from "./notation";
import type { LessonStep } from "./types";

const WHITE = 0;
const D = 3;
const stateOf = (alg: string) =>
  applyMoves(3, solvedCube(3), parseMoves(3, alg));
const turns = (alg: string) =>
  parseMoves(3, alg).filter((m) => !isRotation(3, m)).length;

const CROSS_LESSONS = CROSS_F2L.lessons.filter((l) =>
  [
    "cfop-cross",
    "333-cross-last",
    "333-cross-order",
    "333-cross-eight",
  ].includes(l.id),
);

/** 답이 있는 십자 쪽(시연·해 보기, 정한 상황) */
const answered = CROSS_LESSONS.flatMap((l) =>
  l.steps.flatMap((s, i) =>
    s.alg && s.setup && "alg" in s.setup
      ? [
          {
            where: `${l.id} ${i + 1}쪽`,
            step: s as LessonStep,
            setup: s.setup.alg,
          },
        ]
      : [],
  ),
);

describe("십자 강의 상황과 답", () => {
  it("십자 강 넷에 답이 있는 쪽이 스물셋이다(빠진 강이 없는지)", () => {
    expect(CROSS_LESSONS.map((l) => l.id)).toEqual([
      "cfop-cross",
      "333-cross-last",
      "333-cross-order",
      "333-cross-eight",
    ]);
    expect(answered.length).toBe(23);
  });

  it("「8수 안에 십자」의 해 보기는 찾기·시연과 다른 상황이다", () => {
    const eight = CROSS_LESSONS.find((l) => l.id === "333-cross-eight");
    const setups = (kind: string) =>
      (eight?.steps ?? []).flatMap((s) =>
        s.kind === kind && s.setup && "alg" in s.setup ? [s.setup.alg] : [],
      );
    const shown = new Set([...setups("find"), ...setups("demo")]);
    expect(setups("try").filter((a) => shown.has(a))).toEqual([]);
  });

  for (const { where, step, setup } of answered) {
    it(`${where}: 답 ${step.alg}을 치면 아래 십자가 되고, 그보다 짧은 답은 없다`, () => {
      const start = stateOf(setup);
      expect(crossDone(start, WHITE)).toBe(false);
      expect(crossDone(stateOf(`${setup} ${step.alg}`), WHITE)).toBe(true);
      expect(turns(step.alg as string)).toBe(crossDepth(start, WHITE));
    });
  }

  it("덩어리를 이으면 시연 공식이다", () => {
    const bad = CROSS_LESSONS.flatMap((l) =>
      l.steps.flatMap((s) =>
        s.chunks && s.chunks.map((c) => c.moves).join(" ") !== s.alg
          ? [`${l.id}: ${s.alg}`]
          : [],
      ),
    );
    expect(bad).toEqual([]);
  });

  it("「가장 짧은 답이 n수」 해 보기는 5·6·7·8수다", () => {
    expect(
      EIGHT_TRIES.map((a) => crossDepth(stateOf(setupFor(a, "z2")), WHITE)),
    ).toEqual([5, 6, 7, 8]);
  });
});

/** 글이 말하는 흰-초록 엣지 블럭 모양(앞에 있는 것부터 맞춰 본다) */
const SAID: [RegExp, string][] = [
  [/제자리에서 흰색이 앞을 보며 뒤집혀|제자리, 흰색이 옆/, "down-side"],
  [/다른 흰 엣지 블럭의 제자리에|아래 층 다른 자리,/, "down"],
  [/가운데 층에서|앞-왼쪽에 있고|뒤-오른쪽에 있고/, "middle"],
  [/위 층에서 흰색이 옆|위-앞에서 흰색이 앞|위 층, 흰색이 옆/, "top-side"],
  [/위 층에서 흰색이 위|위 층, 흰색이 위/, "top"],
];

describe("「마지막 흰 엣지 블럭」 강의 전제(docs/47 16-86)", () => {
  const last = CROSS_F2L.lessons.find((l) => l.id === "333-cross-last");
  const steps = (last?.steps ?? []).flatMap((s, i) =>
    s.setup && "alg" in s.setup ? [{ s, i, setup: s.setup.alg }] : [],
  );

  it("강이 있고 큐브를 보이는 쪽이 있다", () => {
    expect(steps.length).toBeGreaterThan(5);
  });

  it("첫 쪽 표의 칸마다 다른 흰 엣지 블럭 셋이 제자리다", () => {
    const sheet = BEGINNER_CASE_SHEETS["beginner-cross-down"];
    expect(
      sheet.cases.map((c) => [
        c.caption,
        otherWhiteEdgesPlaced(stateOf(c.alg)),
      ]),
    ).toEqual(sheet.cases.map((c) => [c.caption, 3]));
  });

  for (const { s, i, setup } of steps) {
    it(`${i + 1}쪽: 다른 흰 엣지 블럭 셋이 제자리이고, 글이 말한 모양이 큐브의 모양이다`, () => {
      const state = stateOf(setup);
      expect(otherWhiteEdgesPlaced(state)).toBe(3);
      const text = [s.body, s.quiz ? s.quiz.choices[s.quiz.answer] : ""].join(
        " ",
      );
      const said = SAID.find(([re]) => re.test(text))?.[1];
      // 시연·해 보기는 모양을 글로 말한다. 문제 쪽은 답이 모양이면 그 모양
      if (s.kind !== "quiz") expect(said, s.body).toBeDefined();
      if (said) expect(crossDownCase(state)).toBe(said);
    });
  }
});

describe("「8수 안에 십자」 글의 숫자", () => {
  it("흰 엣지 블럭 넷의 모든 배치(190,080가지)가 8수 안이다", () => {
    const counts = depthCounts(D);
    expect(counts.length - 1).toBe(8);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(190_080);
  });

  it("8수가 꼭 필요한 배치는 1,000개에 하나도 안 된다", () => {
    const counts = depthCounts(D);
    expect((counts[8] as number) / 190_080).toBeLessThan(1 / 1000);
  });
});

describe("마지막 흰 엣지 블럭의 모양 가르기", () => {
  it("셋이 제자리일 때 나올 수 있는 모양 다섯을 가르고, 아래 층 다른 자리(down)는 그 목록에 없다", () => {
    expect(CROSS_DOWN_CASES.map((c) => c.id)).toEqual([
      "done",
      "down-side",
      "middle",
      "top",
      "top-side",
    ]);
  });

  it("센터 기준으로 가르니 맞춘 큐브는 어떻게 쥐어도 제자리다", () => {
    expect(crossDownCase(stateOf("z2"))).toBe("done");
    expect(crossDownCase(stateOf(""))).toBe("done");
    expect(crossDownCase(stateOf("x y"))).toBe("done");
  });

  it("흰 면 아래로 쥐고 F를 한 번 돌리면 가운데 층, F2면 위 층에서 흰색이 위, F D면 아래 층 다른 자리", () => {
    expect(crossDownCase(stateOf("z2 F"))).toBe("middle");
    expect(crossDownCase(stateOf("z2 F2"))).toBe("top");
    expect(crossDownCase(stateOf("z2 D"))).toBe("down");
  });
});
