// 규칙 배우기 「이 기물로 외통할 수 있나」가 말하는 외통 여부를 승패표 기록(기본 규칙, 한에 궁만)과 견준다.
import {
  applyMove,
  createJanggiScenario,
  kingsFacing,
  legalMoves,
  materialScore,
} from "@game/janggi-engine";
import { describe, expect, it } from "vitest";

import { choLead } from "./bikjang";
import CHECKED from "./endgame-table-checked.json";
import { MATERIAL_LESSON } from "./material-lesson";

interface Entry {
  key: string;
  rule: string;
  positions: number;
  wins: number;
  longest: number;
}
const entries = Object.values(
  CHECKED.groups as unknown as Record<string, Entry[]>,
).flat();

/** 초에 이 기물이 남았을 때(차례 없이) 초가 외통하는 배치의 비율과 가장 긴 수 */
function record(kinds: string, rule = "score", hanGuards = 0) {
  const sorted = [...kinds].sort().join("");
  const found = entries.find(
    (e) =>
      e.rule === rule &&
      e.key.endsWith(`/${hanGuards}`) &&
      e.key.slice(0, -2).split("+").sort().join("") === sorted,
  );
  if (!found) throw new Error(`기록에 없는 조합: ${kinds}`);
  return { rate: found.wins / found.positions, longest: found.longest };
}

const quizzes = MATERIAL_LESSON.steps.filter((s) => s.kind === "quiz");
const KIND: Record<string, string> = {
  차: "R",
  포: "C",
  마: "N",
  상: "E",
  졸: "P",
  사: "A",
};

describe("「이 기물로 외통할 수 있나」 글", () => {
  it("한에 궁만 남으면 초에 기물이 무엇이든 하나만 있어도(졸·사만 남아도) 초가 앞선다", () => {
    for (const kind of Object.values(KIND)) {
      const { board } = createJanggiScenario({
        pieces: {
          "24": "hK",
          "95": "cK",
          [kind === "A" ? "84" : "61"]: `c${kind}`,
        } as never,
        me: "c",
      });
      expect(choLead(board), kind).toBeGreaterThan(0);
    }
  });

  it.each(["RC", "RN", "RE", "RP", "PN", "PE", "PP"])(
    "한에 궁과 사 둘이 남으면 %s로 외통할 수 있는 배치가 절반 넘게 준다",
    (kinds) => {
      expect(record(kinds, "score", 2).rate).toBeLessThan(
        record(kinds).rate / 2,
      );
    },
  );

  it("빅장 금지면 두 궁을 마주 보게 하는 수를 둘 수 없다", () => {
    const { board } = createJanggiScenario({
      pieces: { "24": "hK", "61": "cR", "95": "cK" },
      me: "c",
    });
    const facing = (forbidden: boolean) =>
      legalMoves(board, "c", forbidden).filter((m) =>
        kingsFacing(applyMove(board, m)),
      );
    expect(facing(false).length).toBeGreaterThan(0);
    expect(facing(true)).toEqual([]);
  });

  it("빅장 금지면 차 하나로도 어떤 배치에서든 외통한다", () => {
    expect(record("R", "forbidden").rate).toBe(1);
  });

  it.each(["R", "C", "N", "E", "P", "RA", "CA", "NA", "EA", "PA", "CC"])(
    "%s만 남으면 외통하는 배치가 없다",
    (kinds) => {
      expect(record(kinds).rate).toBe(0);
    },
  );

  it.each(["RR", "RC", "RN", "RE", "RP"])(
    "%s: 배치 대부분(열에 여덟 넘게)에서 외통한다",
    (kinds) => {
      expect(record(kinds).rate).toBeGreaterThan(0.8);
    },
  );

  it.each(["NP", "EP", "PP"])(
    "%s: 외통하는 배치도, 못 하는 배치도 많다",
    (kinds) => {
      expect(record(kinds).rate).toBeGreaterThan(0.3);
      expect(record(kinds).rate).toBeLessThan(0.7);
    },
  );

  it.each(["CN", "CE", "CP", "NN", "NE", "EE"])(
    "%s: 두 수 안에 외통하는 드문 배치뿐이다",
    (kinds) => {
      expect(record(kinds).rate).toBeLessThan(0.01);
      expect(record(kinds).longest).toBeLessThanOrEqual(3);
    },
  );
});

describe("글이 늘어놓은 기물", () => {
  const text = MATERIAL_LESSON.steps
    .flatMap((s) => (s.kind === "explain" ? s.body : []))
    .join("\n");
  /** 글에서 「포·마·상」처럼 늘어놓은 기물을 뽑아 이름 차례로 */
  const listed = (pattern: RegExp) => {
    const found = pattern.exec(text)?.[1];
    if (!found) throw new Error(`글에 없는 꼴: ${pattern}`);
    return found.split("·").sort();
  };
  const FIGHTERS = ["차", "포", "마", "상", "졸"];
  const rate = (...names: string[]) =>
    record(names.map((n) => KIND[n]).join("")).rate;

  it("차 말고 하나로 외통할 수 없는 기물을 빠짐없이 적는다", () => {
    expect(listed(/((?:[가-힣]·)+[가-힣]) 하나로도 외통할 수 없어요/)).toEqual(
      FIGHTERS.filter((n) => n !== "차" && rate(n) === 0).sort(),
    );
  });

  it("차가 없을 때 졸과 짝이 되는 기물만 적는다", () => {
    expect(listed(/졸이 ((?:[가-힣]·)+[가-힣])과 짝/)).toEqual(
      FIGHTERS.filter((n) => n !== "차" && rate(n, "졸") > 0.3).sort(),
    );
  });

  it("어떤 배치에서도 안 되는 같은 기물 둘을 적는다", () => {
    expect(listed(/([가-힣]) 둘은\s*어떤 배치에서도 안 돼요/)).toEqual(
      FIGHTERS.filter((n) => rate(n, n) === 0).sort(),
    );
  });
});

describe("「이 기물로 외통할 수 있나」 문제", () => {
  it.each(quizzes.slice(0, 2).map((q) => [q.question, q] as const))(
    "%s: 정답을 내줄 때만 외통할 수 있는 짝이 남는다",
    (_q, quiz) => {
      const have = Object.values(quiz.scene?.pieces ?? {})
        .filter((p) => p.startsWith("c") && p !== "cK")
        .map((p) => p.slice(1));
      expect(have).toHaveLength(3);
      const rates = quiz.options.map(
        (o) => record(have.filter((k) => k !== KIND[o]).join("")).rate,
      );
      rates.forEach((rate, i) => {
        if (i === quiz.answer) expect(rate).toBeGreaterThan(0.5);
        else expect(rate, quiz.options[i]).toBeLessThan(0.01);
      });
    },
  );

  it("마 하나 문제: 외통하는 배치가 없고, 점수는 초가 앞선다", () => {
    const quiz = quizzes[2];
    expect(quiz?.options[quiz.answer]).toContain("빅장을 부른다");
    const { board } = createJanggiScenario({
      pieces: quiz?.scene?.pieces ?? {},
      me: "c",
    });
    expect(record("N").rate).toBe(0);
    expect(choLead(board)).toBe(3.5);
    expect(quiz?.explain).toContain(
      `점수는 초 ${materialScore(board, "c")}점, 한은 덤 ${materialScore(board, "h")}점뿐`,
    );
  });
});
