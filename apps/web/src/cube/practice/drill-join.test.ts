import { describe, expect, it } from "vitest";

import { joinAligned } from "./drill";
import { problemOf } from "./problem";
import { stageById } from "./stages";
import type { DrillCase, PracticeStage } from "./types";

const joined = (pre: string, alg: string) => joinAligned(pre, alg).join(" ");

describe("앞 돌리기와 공식 잇기(코어 join_aligned와 같다)", () => {
  it("앞 돌리기와 공식 첫 수가 같은 면이면 하나로 합친다", () => {
    expect([
      joined("U2", "U R U' R'"),
      joined("U'", "U2 R"),
      joined("y'", "y2 R"),
    ]).toEqual(["U' R U' R'", "U R", "y R"]);
  });

  it("서로 지워지면 없애고, 그 앞 낱말과 공식의 다음 낱말을 다시 견준다", () => {
    expect([
      joined("U", "U' R U"),
      joined("y", "y' R"),
      joined("y U", "U' y' R U"),
    ]).toEqual(["R U", "R", "R U"]);
  });

  it("다른 면·넓게 돌리기는 그대로 잇고, 공식 안의 같은 면 수끼리는 합치지 않는다", () => {
    expect([
      joined("", "R U R'"),
      joined("U", "R U R'"),
      joined("y", "U R"),
      joined("U", "u R"),
      joined("U", "U R R"),
      joined("U2", "U U R"),
    ]).toEqual(["R U R'", "U R U R'", "y U R", "U u R", "U2 R R", "U' U R"]);
  });

  it("사이트 공식 연습(/cube/train)의 보일 공식도 맞춤과 공식 첫 수를 합친다: 「제자리 코너 없음」에 윗면 돌리기 U′를 더하면 맞춤 U와 공식 첫 수 U가 「U U R …」가 아니라 「U2 R …」", () => {
    const stage = stageById("beginner-corners") as PracticeStage;
    const c = stage.cases.find(
      (x) => x.id === "beginner-corners-none",
    ) as DrillCase;
    const alg = c.algs[0] as string;
    const p = problemOf(stage, c, "U'", alg);
    expect([alg.split(" ")[0], p.preAuf, p.alg.split(" ").slice(0, 2)]).toEqual(
      ["U", "U", ["U2", "R"]],
    );
  });
});
