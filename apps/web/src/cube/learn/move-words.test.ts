import { applyMoves, parseMoves, solvedCube } from "@game/cube-engine";
import { describe, expect, test } from "vitest";

import { BASICS, METHOD_COURSES } from "./courses";
import { moveClause, moveSentence, movesClause } from "./move-words";
import { knowsNotation } from "./notation-taught";

const FACES = ["U", "R", "F", "D", "L", "B"];
const WORD_FACE: Record<string, string> = {
  윗면: "U",
  아랫면: "D",
  "오른쪽 면": "R",
  "왼쪽 면": "L",
  앞면: "F",
  뒷면: "B",
};
const SIDE_FACE: Record<string, string> = {
  왼쪽: "L",
  오른쪽: "R",
  위: "U",
  아래: "D",
};

/** 수를 한 번 쳤을 때 `to` 면에 `from` 면 색 스티커가 몇 장 왔나(맞춘 큐브에서) */
function arrived(move: string, from: string, to: string): number {
  const s = applyMoves(3, solvedCube(3), parseMoves(3, move));
  const f = FACES.indexOf(from);
  const t = FACES.indexOf(to);
  let k = 0;
  for (let i = t * 9; i < t * 9 + 9; i++)
    if (Math.floor((s.perm[i] as number) / 9) === f) k++;
  return k;
}

describe("돌리기 말(표기를 배우기 전 강)", () => {
  test("말이 가리키는 줄이 실제로 그쪽 면으로 간다(면 여섯 × 글자만·작은따옴표, 엔진으로)", () => {
    for (const face of "UDRLFB")
      for (const token of [face, `${face}'`]) {
        const c = moveClause(token) as string;
        const m = /^(\S+) (.+줄)이 (\S+?)(으로|로) 가게 (.+)을 한 번$/.exec(c);
        expect(m, `${token}: ${c}`).not.toBeNull();
        const [, rowFace, , side, , turned] = m as RegExpExecArray;
        expect(WORD_FACE[turned as string], token).toBe(face);
        expect(
          arrived(
            token,
            WORD_FACE[rowFace as string] as string,
            SIDE_FACE[side as string] as string,
          ),
          `${token}: ${c}`,
        ).toBe(3);
      }
  });

  test("반 바퀴는 쪽 없이, 힌트는 해요체 문장, 여러 수는 「이어서」로 잇는다", () => {
    expect(moveClause("U2")).toBe("윗면을 반 바퀴");
    expect(moveSentence("U'")).toBe(
      "앞면 윗줄이 오른쪽으로 가게 윗면을 한 번 돌려요.",
    );
    expect(movesClause("R U2")).toBe(
      "앞면 오른쪽 줄이 위로 가게 오른쪽 면을 한 번, 이어서 윗면을 반 바퀴",
    );
  });

  test("표기를 배웠는지는 강 차례로 정한다: 기초의 표기 읽기 앞 강은 모른다, 표기 읽기와 해법 강은 안다", () => {
    expect(BASICS.lessons.map((l) => [l.id, knowsNotation(l.id)])).toEqual([
      ["333-start", false],
      ["333-piece-moves", false],
      ["333-notation", true],
    ]);
    for (const c of METHOD_COURSES)
      for (const l of c.lessons) expect(knowsNotation(l.id), l.id).toBe(true);
  });

  test("표기를 배우기 전 강의 해 보기 힌트는 수마다 말로 쓸 수 있다(면 돌리기만)", () => {
    const hints = BASICS.lessons
      .filter((l) => !knowsNotation(l.id))
      .flatMap((l) => l.steps.filter((s) => s.kind === "try" && s.alg))
      .map((s) => (s.alg as string).split(" ").map(moveSentence));
    expect(hints).toEqual([
      ["앞면 윗줄이 오른쪽으로 가게 윗면을 한 번 돌려요."],
      [
        "앞면 오른쪽 줄이 아래로 가게 오른쪽 면을 한 번 돌려요.",
        "윗면 앞줄이 왼쪽으로 가게 앞면을 한 번 돌려요.",
      ],
      [
        "윗면을 반 바퀴 돌려요.",
        "앞면 오른쪽 줄이 아래로 가게 오른쪽 면을 한 번 돌려요.",
      ],
    ]);
  });

  test("표기를 배우기 전 강의 쪽 글에는 면 글자 표기가 없다", () => {
    for (const c of [BASICS])
      for (const l of c.lessons.filter((x) => !knowsNotation(x.id)))
        for (const [i, s] of l.steps.entries())
          expect(s.body, `${l.id} ${i + 1}쪽`).not.toMatch(
            /(?<![A-Za-z])[UDRLFBMxyz](2|'|′)?(?![A-Za-z])/,
          );
  });
});
