// 규칙 배우기 「이 기물로 외통할 수 있나」가 말하는 외통 여부를 승패표 기록(기본 규칙, 한에 궁만)과 견준다.
import { createJanggiScenario } from "@game/janggi-engine";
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
function record(kinds: string) {
  const sorted = [...kinds].sort().join("");
  const found = entries.find(
    (e) =>
      e.rule === "score" &&
      e.key.endsWith("/0") &&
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
  });
});
