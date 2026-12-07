// 해법 지도의 평균 수(solve-map.ts MAP_MEASURE)를 다시 잰다. 해법을 끝까지 돌려 무거워서 지도 시험과 나눠 함께 돈다.
import { solveCfop, solveRoux } from "@game/cube-ai";
import { solvedCube } from "@game/cube-engine";
import { scramble } from "@game/cube-scramble";
import { beforeAll, describe, expect, it } from "vitest";

import { play } from "./beginner-path";
import { turnCount } from "./ll-compare";
import { MAP_MEASURE } from "./solve-map";
import {
  MEASURED_IDS,
  measureMethod,
  methodRun,
  PARITY_METHOD,
  parityOf,
  prepareScrambles,
} from "./solve-map-measure";
import { solveZzByRules } from "./zz-path";

describe("평균 수", () => {
  beforeAll(() => prepareScrambles(MAP_MEASURE.seeds));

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
      const text = scramble("333", seed).text;
      const sol = solveCfop(play(solvedCube(3), text));
      const pairs = sol.stages
        .filter((x) => x.name.startsWith("f2l-"))
        .map((x) => sol.moves.slice(x.start, x.end).join(" "));
      const z = solveZzByRules(text);
      expect(
        [
          turnCount([methodRun("cfop", text).f2l ?? ""]),
          turnCount([methodRun("zz", text)["zz-blocks"] ?? ""]),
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
      const text = scramble("333", seed).text;
      const start = play(solvedCube(3), text);
      const sum = (r: Record<string, string>) =>
        Object.values(r).reduce((k, m) => k + turnCount([m]), 0);
      expect(
        [sum(methodRun("cfop", text)), sum(methodRun("roux", text))],
        `씨앗 ${seed}`,
      ).toEqual([
        turnCount(solveCfop(start).moves),
        turnCount(solveRoux(start).moves),
      ]);
    }
  });
});
