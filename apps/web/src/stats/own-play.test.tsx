// @vitest-environment jsdom
// 내가 끊긴 동안 컴퓨터만 둔 판(`stoodIn`)이 내 기록 화면에서 결과로만 세어지는지 본다
import { GALAXY_EDITION } from "@game/galaxy-engine";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import type { BadukRound } from "@/baduk/kit";
import type { ChessRound } from "@/chess/kit";
import type { GalaxyRound } from "@/galaxy/kit";
import type { MightyRound } from "@/game/mighty-stats";
import type { GostopRound } from "@/gostop/kit";
import type { HeartsRound } from "@/hearts/stats";
import type { JanggiRound } from "@/janggi/kit";
import type { MinhwatuRound } from "@/minhwatu/stats";
import type { NyrongppongRound } from "@/nyrongppong/kit";
import type { OmokRound } from "@/omok/kit";
import type { OnecardRound } from "@/onecard/kit";
import type { YutRound } from "@/yut/kit";

import { ProfilePage } from "./ProfilePage";
import { addGame, addRound } from "./records";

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

const baduk: BadukRound = {
  stone: "black",
  size: 9,
  outcome: "loss",
  by: "time",
  margin: null,
  moves: 60,
};
const janggi: JanggiRound = {
  side: "cho",
  outcome: "loss",
  by: "checkmate",
  moves: 80,
};
const chess: ChessRound = {
  side: "white",
  outcome: "loss",
  by: "checkmate",
  moves: 50,
};
const gostop: GostopRound = {
  players: 2,
  outcome: "loss",
  points: -7,
  kind: "stop",
  goCount: 0,
  baks: [],
};
const minhwatu: MinhwatuRound = {
  players: 3,
  score: -20,
  cards: 60,
  yaks: [],
  rank: 3,
};
const nyrongppong: NyrongppongRound = {
  players: 3,
  score: 30,
  won: false,
  end: "stop",
  mine: false,
  bagaji: false,
  ppongs: 1,
};
const hearts: HeartsRound = {
  points: 3,
  moon: null,
  total: 3,
  tricks: 2,
  queen: false,
};
const mighty: MightyRound = {
  players: 5,
  role: "declarer",
  won: true,
  goal: { kiruda: "S", score: 15 },
  friend: "none",
  multipliers: [],
  rulingPoints: 16,
  money: 8,
  moneyAfter: 8,
  bid: 15,
  tricks: 8,
  points: 12,
  mighty: true,
  joker: false,
  jokerCall: false,
  killed: false,
  killer: false,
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

it("마이티: 총 판·이긴 판·진 판과 번 돈은 승률과 같은 판으로 세고, 먹은 턴은 내가 둔 판에서만 센다", async () => {
  const base = { game: "mighty", at: 0, mode: "online" as const };
  addRound({ ...base, id: "online:a:1", data: mighty });
  addRound({
    ...base,
    id: "online:b:1",
    data: { ...mighty, won: false, money: -3, tricks: 5 },
    stoodIn: true,
  });
  render(<ProfilePage />);
  await screen.findByText("판 승률");
  expect(tile("판 승률")).toBe("판 승률50%1승 1패");
  expect(tile("번 돈")).toBe("번 돈+50한 판 최고 +80");
  expect(tile("총 판")).toBe("총 판2");
  expect(tile("이긴 판")).toBe("이긴 판1");
  expect(tile("진 판")).toBe("진 판1");
  expect(tile("먹은 턴")).toBe("먹은 턴8");
});

it.each([
  ["omok", "● 오목", { ...omok, outcome: "loss" }, ["평균 수—"]],
  ["baduk", "⚫ 바둑", baduk, ["평균 수—", "세어서 이김0"]],
  ["janggi", "楚 장기", janggi, ["평균 수—"]],
  ["chess", "♞ 체스", chess, ["평균 수—"]],
  ["yut", "🪵 윷놀이", yut, ["한 판에 잡은 말—잡힌 말 —"]],
  ["gostop", "🎴 고스톱", gostop, ["판마다 점수—", "가장 크게 이긴 판—"]],
  [
    "minhwatu",
    "🎴 민화투",
    minhwatu,
    ["판 평균 점수—0판", "평균 카드 점수—가장 높은 판 —"],
  ],
  [
    "nyrongppong",
    "🎴 나이롱뽕",
    nyrongppong,
    ["판 평균 점수—", "판 평균 뽕—바가지 0번"],
  ],
  [
    "galaxy",
    "✶ 은하 한 바퀴",
    galaxy,
    ["평균 순위—평균 자산 —", "완성한 별자리0가장 큰 자산 —"],
  ],
] as const)(
  "%s: 컴퓨터만 둔 판뿐이면 평균은 0이 아니라 「—」다",
  async (game, tab, data, tiles) => {
    addRound({
      id: "online:a:1",
      game,
      at: 0,
      mode: "online",
      data,
      stoodIn: true,
    });
    render(<ProfilePage />);
    fireEvent.click(await screen.findByRole("tab", { name: tab }));
    const texts = [...document.querySelectorAll("div")].map(
      (div) => div.textContent,
    );
    for (const text of tiles) expect(texts).toContain(text);
  },
);

it.each([
  [
    "mighty",
    "♠ 마이티",
    mighty,
    "게임 1등",
    [
      "게임 1등0%0/1게임",
      "번 돈—한 판 최고 —",
      "가장 크게 잃은 판 — · 가장 긴 연승 0판 · 지금 0연승",
    ],
  ],
  [
    "hearts",
    "♥ 하트",
    hearts,
    "게임 승률",
    ["게임 승률0%0/1게임", "판 평균 점수—"],
  ],
  [
    "minhwatu",
    "🎴 민화투",
    minhwatu,
    "게임 1등",
    ["게임 1등0%0승 / 1게임", "판 평균 점수—0판", "판 1등—0판"],
  ],
  [
    "nyrongppong",
    "🎴 나이롱뽕",
    nyrongppong,
    "게임 1등",
    ["게임 1등0%1게임 가운데 0번", "판 평균 점수—"],
  ],
] as const)(
  "%s: 고른 기간에 판 기록 없이 끝낸 게임만 있으면 게임 성적이 보이고 판에서 잰 값은 「—」다",
  async (game, tab, old, label, shown) => {
    addRound({ id: "online:old:1", game, at: 0, mode: "online", data: old });
    addGame({
      id: "online:a",
      game,
      at: Date.now(),
      mode: "online",
      with: ["방장"],
      data: { players: 3, rounds: 4, rank: 2, won: false, retired: false },
    });
    render(<ProfilePage />);
    fireEvent.click(await screen.findByRole("tab", { name: tab }));
    fireEvent.click(screen.getByRole("button", { name: "최근 7일" }));
    await screen.findByText(label);
    const texts = [...document.querySelectorAll("div, p")].map(
      (box) => box.textContent,
    );
    for (const text of shown) expect(texts).toContain(text);
    expect(screen.queryByText("아직 기록이 없어요")).toBeNull();
  },
);
