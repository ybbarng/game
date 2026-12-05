import { parseMoves } from "@game/cube-engine";
import { describe, expect, it } from "vitest";

import { KeyInterpreter, loadKeymap } from "../input";
import { buttonMoves } from "../input/actions";
import { COURSES, findLesson } from "./courses";
import { buttonMove, buttonOf, lessonButtons } from "./lesson-buttons";
import { algTokens } from "./notation";

const lesson = (id: string) => {
  const found = findLesson(id);
  if (!found) throw new Error(id);
  return found.lesson;
};

describe("lessonButtons: 해 보기 단추 줄에 더할 수", () => {
  it("4×4 센터 강은 시연·한 수 해 보기·해 보기가 쓰는 2R·Rw·Uw를 더한다", () => {
    expect(lessonButtons(lesson("444-centers"))).toEqual(["2R", "Rw", "Uw"]);
  });

  it("OLL 강은 r·f처럼 여러 층을 함께 돌리는 수를 더한다", () => {
    expect(lessonButtons(lesson("cfop-oll-dot"))).toEqual(
      expect.arrayContaining(["r", "f"]),
    );
  });

  it("바깥 면만 쓰는 3×3 처음 맞추기 강은 더하지 않는다(단추 줄이 그대로)", () => {
    expect(lessonButtons(lesson("333-white-cross"))).toEqual([]);
  });

  it("방향 표시를 떼고 부른다(R2' → R, 2R2 → 2R)", () => {
    expect(["R2'", "2R2", "Rw'", "2-3Rw"].map(buttonOf)).toEqual([
      "R",
      "2R",
      "Rw",
      "2-3Rw",
    ]);
  });
});

describe("모든 강", () => {
  const lessons = COURSES.flatMap((c) => c.lessons);

  it("해 보기 모범 답의 모든 수를 단추 줄(기본 + 더한 것)로 칠 수 있다", () => {
    const missing: string[] = [];
    for (const l of lessons) {
      const row = [...buttonMoves(l.size), ...lessonButtons(l)];
      for (const s of l.steps)
        if (s.kind === "try")
          for (const t of algTokens(s.alg ?? ""))
            if (!row.includes(buttonOf(t))) missing.push(`${l.id}: ${t}`);
    }
    expect(missing).toEqual([]);
  });

  it("더한 단추는 누르면 그 수로 돈다(키 해석기나 엔진 표기, 「' 반대」와 함께도)", () => {
    const turns = (n: number, text: string) => {
      const r =
        new KeyInterpreter(n, loadKeymap()).run(text) ?? buttonMove(n, text);
      return r?.kind === "move" ? r.move : null;
    };
    const bad = lessons.flatMap((l) =>
      lessonButtons(l)
        .filter((b) =>
          [b, `${b}'`].some(
            (t) =>
              JSON.stringify(turns(l.size, t)) !==
              JSON.stringify(parseMoves(l.size, t)[0]),
          ),
        )
        .map((b) => `${l.id}: ${b}`),
    );
    expect(bad).toEqual([]);
  });
});

describe("buttonMove: 키 해석기가 못 읽는 단추", () => {
  it("여러 안쪽 층(2-3Rw)을 엔진 표기로 읽는다", () => {
    expect(new KeyInterpreter(6, loadKeymap()).run("2-3Rw")).toBeNull();
    expect(buttonMove(6, "2-3Rw")).toEqual({
      kind: "move",
      action: "2-3Rw",
      notation: "2-3Rw",
      move: parseMoves(6, "2-3Rw")[0],
    });
  });

  it("공식 여러 수나 읽을 수 없는 글은 null", () => {
    expect(buttonMove(6, "R U")).toBeNull();
    expect(buttonMove(3, "4R")).toBeNull();
  });
});
