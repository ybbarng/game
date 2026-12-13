import {
  boardOfSky,
  createGalaxyScenario,
  STANDARD_RULES,
} from "@game/galaxy-engine";
import { describe, expect, it } from "vitest";

import { incomeOn } from "./evaluate";
import { landingRate } from "./odds";
import {
  bidBreakEven,
  breakEvenTurns,
  buyOutlook,
  mortgageOutlook,
  raiseOutlook,
} from "./outlook";

// 사계절 하늘: 칸 3 알기에바(✦100)·17 데네볼라(✦100)·18 레굴루스(✦120, 사자자리 기본 값 ✦100, 한 단 ✦50)
const board = boardOfSky("seasons");
const rate = landingRate(board);
const RULES = { ...STANDARD_RULES, seasonal: false, moon: false };
const ALGIEBA = 3;
const DENEBOLA = 17;
const REGULUS = 18;

function scene(stars: { square: number; owner: number; level?: number }[]) {
  return createGalaxyScenario({ board, rules: RULES, stars, round: 5 });
}

describe("기대 자산 셈", () => {
  it("이용료 기댓값은 칸마다 이용료 × 멈추는 평균을 더해 남은 상대 차례를 곱한 값이다", () => {
    const s = scene([{ square: REGULUS, owner: 0 }]);
    // 레굴루스 외톨이 1단 이용료 ✦20(✦120의 20%를 10 단위로 반올림)
    expect(incomeOn(s, [REGULUS], rate, 30)).toBeCloseTo(
      20 * (rate[REGULUS] ?? 0) * 30,
      12,
    );
  });

  it("외톨이 별을 사면 자산이 값의 20% 줄고, 그 별 1단 이용료만큼 받을 이용료가 는다", () => {
    const o = buyOutlook(scene([]), 0, REGULUS, rate, 30);
    expect(o.assets).toBe(-24);
    expect(o.income).toBeCloseTo(20 * (rate[REGULUS] ?? 0) * 30, 12);
    expect(o.net).toBeCloseTo(o.assets + o.income, 12);
  });

  it("잇는 별을 사면 가진 별의 이용료도 둘 배수로 올라 받을 이용료에 든다", () => {
    const o = buyOutlook(
      scene([{ square: ALGIEBA, owner: 0 }]),
      0,
      REGULUS,
      rate,
      30,
    );
    // 레굴루스 ✦40(30%), 알기에바 ✦20 → ✦30
    const perTurn = 40 * (rate[REGULUS] ?? 0) + 10 * (rate[ALGIEBA] ?? 0);
    expect(o.income).toBeCloseTo(perTurn * 30, 12);
  });

  it("완성하는 별을 사면 완성 덤(사자자리 기본 값 ✦100)이 자산에 더해진다", () => {
    const o = buyOutlook(
      scene([
        { square: ALGIEBA, owner: 0 },
        { square: DENEBOLA, owner: 0 },
      ]),
      0,
      REGULUS,
      rate,
      30,
    );
    expect(o.assets).toBe(-24 + 100);
  });

  it("정거장 한 단을 다 내고 올리면 한 단 값의 절반만큼 자산이 줄고, 반값으로 올리면 줄지 않는다", () => {
    const leo = [ALGIEBA, DENEBOLA, REGULUS].map((square) => ({
      square,
      owner: 0,
    }));
    const full = raiseOutlook(scene(leo), 0, ALGIEBA, 50, rate, 30);
    const half = raiseOutlook(scene(leo), 0, ALGIEBA, 25, rate, 30);
    expect([full.assets, half.assets]).toEqual([-25, 0]);
    // 완성 1단 ✦40 → 2단 ✦90
    expect(full.income).toBeCloseTo(50 * (rate[ALGIEBA] ?? 0) * 30, 12);
    expect(breakEvenTurns(full)).toBeCloseTo(
      25 / (50 * (rate[ALGIEBA] ?? 0)),
      9,
    );
    expect(breakEvenTurns(half)).toBe(0);
  });

  it("입찰 본전 값은 별 자산 몫 + 완성 덤 + 받을 이용료다(그 값에 사면 기대 자산이 그대로)", () => {
    const lone = bidBreakEven(scene([]), 0, REGULUS, rate, 30);
    expect(lone).toBeCloseTo(96 + 20 * (rate[REGULUS] ?? 0) * 30, 9);
    const two = scene([
      { square: ALGIEBA, owner: 0 },
      { square: DENEBOLA, owner: 0 },
    ]);
    const o = buyOutlook(two, 0, REGULUS, rate, 30);
    expect(bidBreakEven(two, 0, REGULUS, rate, 30)).toBeCloseTo(
      96 + 100 + o.income,
      9,
    );
  });

  it("별을 맡기면 자산이 별 값의 5% 줄고, 그 별 이용료를 받지 못한다", () => {
    const s = scene([{ square: REGULUS, owner: 0 }]);
    const o = mortgageOutlook(s, 0, REGULUS, rate, 30);
    // ✦120: 받는 별빛 ✦60 + 맡긴 별 자산 ✦30(80% − 되찾을 값 55%) − 별 자산 ✦96
    expect(o.assets).toBe(-6);
    expect(o.income).toBeCloseTo(-20 * (rate[REGULUS] ?? 0) * 30, 12);
    expect(() => mortgageOutlook(s, 1, REGULUS, rate, 30)).toThrow();
  });
});
