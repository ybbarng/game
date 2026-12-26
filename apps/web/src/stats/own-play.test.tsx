// @vitest-environment jsdom
// 내가 끊긴 동안 컴퓨터만 둔 판(`stoodIn`)이 내 기록 화면에서 승패로만 세어지는지 본다
import { GALAXY_EDITION } from "@game/galaxy-engine";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import type { GalaxyRound } from "@/galaxy/kit";
import type { OmokRound } from "@/omok/kit";
import type { OnecardRound } from "@/onecard/kit";
import type { YutRound } from "@/yut/kit";

import { ProfilePage } from "./ProfilePage";
import { addRound } from "./records";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const yut: YutRound = {
  players: 2,
  mode: "solo",
  outcome: "win",
  by: "finish",
  throws: 10,
  yuts: 1,
  mos: 1,
  captures: 2,
  captured: 1,
  finished: 4,
};
const onecard: OnecardRound = {
  players: 4,
  rank: 1,
  score: 0,
  out: true,
  bankrupt: false,
  catches: 2,
  caught: 1,
  falseShouts: 0,
};
const galaxy: GalaxyRound = {
  edition: GALAXY_EDITION,
  players: 2,
  length: "standard",
  sky: "seasons",
  rank: 1,
  assets: 2000,
  cash: 500,
  by: "turns",
  bought: [],
  completed: [],
  rentPaid: 0,
  rentReceived: 0,
  met: [],
};
const omok: OmokRound = {
  stone: "black",
  outcome: "win",
  by: "five",
  moves: 41,
};

/** 기록 칸 하나의 글(이름·값·작은 글) */
const tile = (label: string) =>
  screen.getByText(label).parentElement?.textContent;

it.each([
  [
    "yut",
    "🪵 윷놀이",
    yut,
    { ...yut, outcome: "loss", throws: 30, captures: 8 },
    ["승률", "승률50%1승 1패"],
    ["윷 비율", "윷 비율10%던지기 10번 중 1번"],
  ],
  [
    "onecard",
    "🃏 원카드",
    onecard,
    { ...onecard, rank: 4, out: false, bankrupt: true, catches: 5 },
    ["1등", "1등50%2판 가운데 1판"],
    ["평균 등수", "평균 등수1.0다 냄 1번 · 파산 0번"],
  ],
  [
    "galaxy",
    "✶ 은하 한 바퀴",
    galaxy,
    { ...galaxy, rank: 2, assets: 9000 },
    ["1등", "1등50%2판 중 1번 1등"],
    ["완성한 별자리", "완성한 별자리0가장 큰 자산 ✦2,000"],
  ],
  [
    "omok",
    "● 오목",
    omok,
    { ...omok, outcome: "loss", moves: 9 },
    ["판 승률", "판 승률50%1승 1패 0무"],
    ["평균 수", "평균 수41"],
  ],
] as const)(
  "%s: 컴퓨터만 둔 진 판은 승패에 들고, 내가 한 일과 총 판 수·레벨에는 들지 않는다",
  async (game, tab, played, stoodIn, result, own) => {
    const base = { game, at: 0, mode: "online" as const };
    addRound({ ...base, id: "online:a:1", data: played });
    addRound({ ...base, id: "online:b:1", data: stoodIn, stoodIn: true });
    render(<ProfilePage />);
    fireEvent.click(await screen.findByRole("tab", { name: tab }));
    await screen.findByText(result[0], { selector: "div" });
    expect(tile(result[0])).toBe(result[1]);
    expect(tile(own[0])).toBe(own[1]);
    expect(screen.getByText("1판 · 게임 0번")).toBeDefined();
    expect(screen.getByText("다음 레벨까지 9판")).toBeDefined();
  },
);
