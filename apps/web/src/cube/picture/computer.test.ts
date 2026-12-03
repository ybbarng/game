import { botPlan, levelText, SOLVE_METHODS } from "@game/cube-ai";
import { applyMoves, parseMoves, solvedCube } from "@game/cube-engine";
import { scramblePicture333 } from "@game/cube-scramble";
import { describe, expect, it } from "vitest";

import {
  centerFixAlgorithm,
  centerTurnsToFix,
  pictureSolved,
  solvePictureHuman,
} from "./computer";

const start = (alg: string) => applyMoves(3, solvedCube(3), parseMoves(3, alg));

describe("센터만 돈 3×3에서 고칠 양", () => {
  it("U 한 번을 섞기 앞뒤로 되돌린 꼴(U 센터만 시계 90°)은 U를 시계 반대 90°(=시계 3번) 돌려야 한다", () => {
    // Jaap: U 시계 90°, R 반시계 90°
    const s = start("R L' F B' U D' R' U' D F' B R' L U");
    expect(centerTurnsToFix(s)).toEqual([3, 1, 0, 0, 0, 0]);
  });

  it("큐브를 통째로 돌려 쥔 맞춘 큐브는 고칠 것이 없다", () => {
    expect(centerTurnsToFix(start("x y2 z'"))).toEqual([0, 0, 0, 0, 0, 0]);
    expect(centerFixAlgorithm(start("y"))).toBe("");
  });

  it("조각이 맞지 않으면 null", () => {
    expect(centerTurnsToFix(start("R"))).toBeNull();
  });
});

describe("컴퓨터가 그림 큐브를 끝까지 맞춘다", () => {
  for (const method of SOLVE_METHODS)
    it(`${method}: 섞기 씨앗 넷에서 마지막 「센터 방향」 단계 뒤 센터까지 다 맞음`, () => {
      for (const seed of [1, 2, 3, 4]) {
        const s = start(scramblePicture333(seed).text);
        const solve = solvePictureHuman(method, s);
        const end = applyMoves(3, s, parseMoves(3, solve.moves.join(" ")));
        expect(pictureSolved(end)).toBe(true);
        expect(solve.stages.at(-1)?.name).toBe("center-orient");
      }
    });
});

describe("대결 컴퓨터 계획(botPlan centerFix)", () => {
  const s = start(scramblePicture333(5).text);

  it("계획의 수 차례(헛수 뺌)가 solvePictureHuman과 같고, 센터까지 맞은 수에서 끝나며 마지막 단계가 「센터 방향」이다", () => {
    const plan = botPlan(levelText("club"), 3, s, 7, {
      centerFix: centerFixAlgorithm,
    });
    const moves = plan.moves.filter((m) => !m.slip).map((m) => m.move);
    // 동호인 3×3은 4단계 마지막 층 해법(`LEVEL_METHOD`)
    const human = solvePictureHuman("fourlook", s).moves;
    expect(moves).toEqual(human.slice(0, moves.length));
    const end = applyMoves(3, s, parseMoves(3, moves.join(" ")));
    expect(pictureSolved(end)).toBe(true);
    expect(plan.stages.at(-1)?.name).toBe("center-orient");
    // 센터 없이 세운 계획은 조각만 맞춘 데서 끝나 센터가 돌아 있다
    const plain = botPlan(levelText("club"), 3, s, 7);
    const plainEnd = applyMoves(
      3,
      s,
      parseMoves(3, plain.moves.map((m) => m.move).join(" ")),
    );
    expect(pictureSolved(plainEnd)).toBe(false);
  });

  it("같은 단계·상태·씨앗이면 수와 시각까지 같은 계획(다른 기기가 다시 계산해 맞춰 본다)", () => {
    const a = botPlan(levelText("fast"), 3, s, 11, {
      centerFix: centerFixAlgorithm,
    });
    const b = botPlan(levelText("fast"), 3, s, 11, {
      centerFix: centerFixAlgorithm,
    });
    expect(b.moves).toEqual(a.moves);
  });

  it("모양 만들기·3×3이 아닌 크기와 함께 쓰면 RangeError", () => {
    expect(() =>
      botPlan(levelText("club"), 3, s, 1, {
        centerFix: centerFixAlgorithm,
        shape: "R U",
      }),
    ).toThrow(RangeError);
    expect(() =>
      botPlan(levelText("club"), 2, solvedCube(2), 1, {
        centerFix: centerFixAlgorithm,
      }),
    ).toThrow(RangeError);
  });
});
