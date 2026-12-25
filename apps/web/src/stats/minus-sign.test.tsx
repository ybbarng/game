// @vitest-environment jsdom
// 내 기록의 평균과 점수 흐름이 음수를 같은 기호로 보이고, 반올림해 0인 평균에 부호를 붙이지 않는지 본다
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import type { HeartsRound } from "@/hearts/stats";
import type { NyrongppongRound } from "@/nyrongppong/kit";

import { ProfilePage } from "./ProfilePage";
import { addRound } from "./records";
import { TrendLine } from "./widgets";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const hearts = (points: number): HeartsRound => ({
  points,
  moon: null,
  total: points,
  tricks: 1,
  queen: false,
});
const nyrongppong = (score: number): NyrongppongRound => ({
  players: 3,
  score,
  won: false,
  end: "stop",
  mine: false,
  bagaji: false,
  ppongs: 0,
});

it.each([
  ["♥ 하트", "hearts", hearts],
  ["🎴 나이롱뽕", "nyrongppong", nyrongppong],
] as const)(
  "%s: 판 평균 점수가 −0.04면 0.0으로, 음수면 빼기 기호로 보인다",
  async (tab, game, round) => {
    // 스물다섯 판 가운데 한 판만 −1점이면 평균이 −0.04다
    for (let i = 0; i < 25; i++)
      addRound({
        id: `solo:${i}`,
        game,
        at: 0,
        mode: "solo",
        data: round(i === 0 ? -1 : 0),
      });
    const average = async () => {
      render(<ProfilePage />);
      fireEvent.click(await screen.findByRole("tab", { name: tab }));
      const text = (await screen.findByText("판 평균 점수")).parentElement
        ?.textContent;
      cleanup();
      return text;
    };
    expect(await average()).toBe("판 평균 점수0.0");
    addRound({
      id: "solo:25",
      game,
      at: 0,
      mode: "solo",
      data: round(-51),
    });
    expect(await average()).toBe("판 평균 점수−2.0");
  },
);

it("점수 흐름은 보이는 글과 그림 이름 모두 빼기 기호를 쓴다", () => {
  render(<TrendLine values={[-5, -1200]} unit="점" label="판 점수" />);
  expect(screen.getByText("−1,200점")).toBeDefined();
  expect(screen.getByRole("img").ariaLabel).toBe(
    "판 점수: 처음 −5점, 지금 −1,200점",
  );
});
