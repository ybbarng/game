// 앞 문제의 정답 글만 보고 찍는 풀이를 세는 도우미(neighbor-answers-suite.ts)가 잡아야 할 묶음을 잡는지 본다.
import { describe, expect, it } from "vitest";

import {
  neighborGuesses,
  neighborGuessFaults,
  repeatedAnswers,
} from "./neighbor-answers-suite";

const pick = (options: string, right: string) => ({
  options: options.split(" "),
  answer: options.split(" ").indexOf(right),
});

describe("앞 정답 글로 찍는 풀이", () => {
  /** 정답이 O면 긍정, X면 부정인 두 보기 문제들. 물음마다 보기 글은 다르다 */
  const verbs = ["부를", "외칠", "낼"];
  const pairs = (sides: string) =>
    [...sides].map((s, i) => {
      const verb = verbs[i % verbs.length];
      return {
        options: [`${verb} 수 있어요`, `${verb} 수 없어요`],
        answer: s === "O" ? 0 : 1,
      };
    });

  it("두 보기의 정답이 번갈아 나오거나 한쪽만 이어지면, 물음마다 보기 글이 달라도 잡는다", () => {
    expect(neighborGuessFaults(pairs("OXOXOX"))).toEqual([
      "두 보기: 앞과 반대쪽 5.00/5",
    ]);
    expect(neighborGuessFaults(pairs("OOOOOO"))).toEqual([
      "두 보기: 앞과 같은 쪽 5.00/5",
    ]);
    expect(neighborGuessFaults(pairs("OOXXOX"))).toEqual([]);
  });

  it("쓸 수 있는 자리가 셋이면 모두 맞혀도 보지 않고, 넷이면 본다", () => {
    expect(neighborGuessFaults(pairs("OXOX"))).toEqual([]);
    expect(neighborGuessFaults(pairs("OXOXO"))).toEqual([
      "두 보기: 앞과 반대쪽 4.00/4",
    ]);
  });

  it("딱 3분의 2를 맞히면 잡고, 그보다 적으면 두어도 된다", () => {
    expect(neighborGuessFaults(pairs("OXOXOOO"))).toEqual([
      "두 보기: 앞과 반대쪽 4.00/6",
    ]);
    expect(neighborGuessFaults(pairs("OXOXXXO"))).toEqual([
      "두 보기: 앞과 반대쪽 4.00/6",
    ]);
    expect(neighborGuessFaults(pairs("OXOOOXX"))).toEqual([]);
  });

  it("사이에 보기 셋 문제가 끼어도 두 보기 문제끼리 이어서 센다", () => {
    const [a, b, c, d, e] = pairs("OXOXO");
    const three = pick("가 나 다", "가");
    const mixed = [a, three, b, three, c, d, three, e].flatMap((q) => q ?? []);
    expect(neighborGuessFaults(mixed)).toEqual(["두 보기: 앞과 반대쪽 4.00/4"]);
  });

  it("보기가 셋이어도 앞 정답을 다시 고르면 맞는 묶음을 잡는다", () => {
    const same = Array.from({ length: 5 }, () => pick("♠A ◆A 조커", "◆A"));
    expect(neighborGuessFaults(same)).toEqual([
      "앞 정답 글을 다시 고른다 4.00/4",
    ]);
  });

  it("앞 정답 글이 이번 보기에 없으면 쓸 수 없는 찍기라 세지 않고, 빼고 고르면 남은 보기 수로 나눈다", () => {
    const problems = [
      pick("1장 2장 3장", "2장"),
      pick("4장 5장", "5장"),
      pick("5장 6장 7장", "6장"),
    ];
    expect(neighborGuesses(problems)).toEqual([
      { name: "앞 정답 글을 다시 고른다", hits: 0, total: 1 },
      { name: "앞 정답 글을 뺀다", hits: 0.5, total: 1 },
      { name: "두 보기: 앞과 같은 쪽", hits: 0, total: 0 },
      { name: "두 보기: 앞과 반대쪽", hits: 0, total: 0 },
    ]);
  });

  it("보기가 셋 이상인 이웃 문제의 같은 정답 글을 찾는다", () => {
    const problems = [
      pick("가 나 다", "나"),
      pick("나 다 라", "나"),
      pick("나 다", "나"),
      pick("가 나 다", "나"),
    ];
    expect(repeatedAnswers(problems)).toEqual(["2번째 문제: 나"]);
  });
});
