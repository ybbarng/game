// 해법 지도의 평균 수(solve-map.ts MAP_MEASURE)를 다시 잰다. 해법을 끝까지 돌려 무거워서 지도 시험과 나눠 함께 돈다.
import { solveCfop, solveRoux } from "@game/cube-ai";
import { FACE_NAMES, faceColors } from "@game/cube-engine";
import { scrambleState333 } from "@game/cube-scramble";
import { describe, expect, it } from "vitest";

import { turnCount } from "./ll-compare";
import { MAP_MEASURE } from "./solve-map";
import {
  MEASURED_IDS,
  measureMethod,
  methodRun,
  PARITY_METHOD,
  parityOf,
  startOf,
} from "./solve-map-measure";
import { solveZzFrom } from "./zz-path";

describe("평균 수", () => {
  it("3×3을 재는 시작 상태는 그 씨앗의 대회 섞기가 만드는 상태다(칸마다 같은 색)", () => {
    // 섞기 글을 친 상태와 scrambleState333이 같은지는 cube-scramble 시험이 본다
    for (let seed = 1; seed <= MAP_MEASURE.seeds; seed++)
      expect(
        [...faceColors(3, startOf("333", seed))]
          .map((c) => FACE_NAMES[c])
          .join(""),
        `씨앗 ${seed}`,
      ).toBe(scrambleState333(seed));
  });

  // 해법마다 나눠 잰다(한 시험에 모두 두면 혼자 3초 넘게 걸린다). measureMap은 measureMethod·parityOf를 모은 것이다
  it("MAP_MEASURE에 든 해법은 잴 수 있는 해법 전부이고, 패리티를 세는 해법도 그 안에 있다", () => {
    expect(MEASURED_IDS).toContain(PARITY_METHOD);
    expect(Object.keys(MAP_MEASURE.turns).sort()).toEqual(
      [...MEASURED_IDS].sort(),
    );
    expect(Object.keys(MAP_MEASURE.steps).sort()).toEqual(
      [...MEASURED_IDS].sort(),
    );
  });

  it.each(MEASURED_IDS)(
    "MAP_MEASURE는 지금 단원 규칙·컴퓨터 해법으로 길마다 잰 값이다: %s",
    (id) => {
      const m = measureMethod(id, MAP_MEASURE.seeds);
      expect({ turns: m.turns, steps: m.steps }).toEqual({
        turns: MAP_MEASURE.turns[id],
        steps: MAP_MEASURE.steps[id],
      });
      if (id === PARITY_METHOD)
        expect(parityOf(m.runs)).toEqual(MAP_MEASURE.parity);
    },
  );

  it("합친 걸음은 예전 걸음들의 합이다: CFOP F2L = 컴퓨터 해법 짝 넷, ZZ 블록 = 왼쪽 + 오른쪽 블록(판마다)", () => {
    for (const seed of [1, 2, 3]) {
      const start = startOf("333", seed);
      const sol = solveCfop(start);
      const pairs = sol.stages
        .filter((x) => x.name.startsWith("f2l-"))
        .map((x) => sol.moves.slice(x.start, x.end).join(" "));
      const z = solveZzFrom(start);
      expect(
        [
          turnCount([methodRun("cfop", start).f2l ?? ""]),
          turnCount([methodRun("zz", start)["zz-blocks"] ?? ""]),
        ],
        `씨앗 ${seed}`,
      ).toEqual([turnCount(pairs), turnCount([z.left]) + turnCount([z.right])]);
    }
    // 남긴 평균도 예전 넷(5·5·6·7)·둘(23·21)의 합과 같다
    expect([
      MAP_MEASURE.steps.cfop?.f2l,
      MAP_MEASURE.steps.zz?.["zz-blocks"],
    ]).toEqual([23, 44]);
  });

  it("컴퓨터 해법을 길로 나눌 때 빠진 수가 없다(길마다 센 수의 합 = 해법 전체 수)", () => {
    for (const seed of [1, 2, 3]) {
      const start = startOf("333", seed);
      const sum = (r: Record<string, string>) =>
        Object.values(r).reduce((k, m) => k + turnCount([m]), 0);
      expect(
        [sum(methodRun("cfop", start)), sum(methodRun("roux", start))],
        `씨앗 ${seed}`,
      ).toEqual([
        turnCount(solveCfop(start).moves),
        turnCount(solveRoux(start).moves),
      ]);
    }
  });
});
