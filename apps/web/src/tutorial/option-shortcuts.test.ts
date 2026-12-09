// 글 보기 퀴즈 지름길 셈(option-shortcuts.ts)이 지름길마다 맞힐 기대값을 바르게 세는지 본다.
import { describe, expect, it } from "vitest";

import {
  answerSpreadFaults,
  optionShortcutFaults,
  optionShortcutHits,
  optionShortcutOk,
  shortcutTexts,
} from "./option-shortcuts";

const hits = (problems: Parameters<typeof optionShortcutHits>[0]) =>
  optionShortcutHits(problems);

describe("고르기와 기대값", () => {
  it("아무거나 고르면 보기 수로 나눈 기대값이다(보기 넷 문제와 셋 문제)", () => {
    const h = hits([
      { options: ["1장", "2장", "3장", "4장"], answer: 2 },
      { options: ["가", "나", "다"], answer: 0 },
    ]);
    expect(h.get("아무거나")).toBeCloseTo(1 / 4 + 1 / 3, 9);
  });

  it("값이 같은 보기가 여럿이면 그 가운데 아무거나: 수가 가장 작은 보기가 둘이면 1/2", () => {
    const h = hits([{ options: ["2장", "2점", "5장", "7장"], answer: 1 }]);
    expect(h.get("수가 가장 작은 보기")).toBeCloseTo(1 / 2, 9);
  });

  it("수가 든 보기가 없으면 수로 고를 수 없어 남은 보기 아무거나로 센다", () => {
    const h = hits([{ options: ["가", "나", "다"], answer: 2 }]);
    expect(h.get("수가 가장 큰 보기")).toBeCloseTo(1 / 3, 9);
  });

  it("k번째가 없으면(보기 둘에서 셋째로 작은 수) 남은 보기 아무거나로 센다", () => {
    const h = hits([{ options: ["3장", "9장"], answer: 1 }]);
    expect(h.get("num 3째로 작은")).toBeCloseTo(1 / 2, 9);
    expect(h.get("num 2째로 작은")).toBe(1);
  });

  it("고르려는 글이 그 문제에 없으면 남은 보기 아무거나로 센다", () => {
    const h = hits([
      { options: ["가", "나", "모두 그대로"], answer: 2 },
      { options: ["가", "나", "다"], answer: 1 },
    ]);
    // 「모두 그대로」는 첫 문제에서 맞히고, 둘째 문제에는 없어 1/3
    expect(h.get("「모두 그대로」 고르기")).toBeCloseTo(1 + 1 / 3, 9);
  });

  it("빼기를 이은 뒤 고른다: 가장 큰 수를 빼고 가장 큰 수를 고르면 둘째로 큰 수", () => {
    const h = hits([{ options: ["1장", "6장", "4장", "9장"], answer: 1 }]);
    expect(h.get("수가 가장 큰 보기 빼기 → 수가 가장 큰 보기")).toBe(1);
  });
});

describe("되풀이되는 글", () => {
  const SAME = [
    { options: ["2장", "0장", "3장", "4장"], answer: 0 },
    { options: ["5장", "2장", "1장", "3장"], answer: 1 },
    { options: ["4장", "6장", "2장", "8장"], answer: 2 },
  ];

  it("수가 든 글도 둘 이상의 문제에 나오면 그 글을 고르는 지름길이 생긴다", () => {
    expect(shortcutTexts(SAME)).toContain("2장");
    expect(hits(SAME).get("「2장」 고르기")).toBe(3);
  });

  it("한 문제에만 나오는 수 글은 넣지 않는다(그 문제 하나에 맞춘 셈)", () => {
    expect(shortcutTexts(SAME)).not.toContain("8장");
    expect(shortcutTexts(SAME)).not.toContain("5장");
  });

  it("정답이 늘 같은 글인 묶음은 기준에 걸린다", () => {
    expect(optionShortcutFaults(SAME)).toContain("「2장」 고르기 3.00/3");
  });
});

describe("정답 쏠림", () => {
  it("한 정답 글이나 한 화면 자리가 묶음의 반을 넘으면 걸리고, 반까지는 통과한다", () => {
    const p = (options: string[], answer: number) => ({ options, answer });
    expect(
      answerSpreadFaults([
        p(["2장", "3장"], 0),
        p(["3장", "2장"], 1),
        p(["2장", "4장"], 0),
        p(["1장", "4장"], 1),
      ]),
    ).toEqual(["정답 「2장」 3/4"]);
    expect(
      answerSpreadFaults([
        p(["가", "나"], 0),
        p(["다", "라"], 0),
        p(["마", "바"], 1),
        p(["사", "아"], 1),
      ]),
    ).toEqual([]);
  });
});

describe("묶음 기준", () => {
  it("맞힌 수 기대값이 문제 수의 3분의 2보다 작아야 통과한다", () => {
    expect(optionShortcutOk(2, 4)).toBe(true);
    expect(optionShortcutOk(8 / 3, 4)).toBe(false);
    expect(optionShortcutOk(3, 4)).toBe(false);
  });
});
