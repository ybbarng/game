// @vitest-environment jsdom
// 방장의 창이 닫혀 게임이 끝난 뒤의 화면: 차례 안내와 누를 것이 남지 않는다. 게임마다 내 차례인 첫 화면으로 본다
import * as baduk from "@game/baduk-engine";
import * as chess from "@game/chess-engine";
import * as galaxy from "@game/galaxy-engine";
import * as gostop from "@game/gostop-engine";
import * as hearts from "@game/hearts-engine";
import * as janggi from "@game/janggi-engine";
import * as mighty from "@game/mighty-engine";
import * as minhwatu from "@game/minhwatu-engine";
import * as nyrongppong from "@game/nyrongppong-engine";
import * as omok from "@game/omok-engine";
import * as onecard from "@game/onecard-engine";
import { act, cleanup, render } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { BadukGame } from "@/baduk/components/BadukGame";
import { badukKit } from "@/baduk/kit";
import { useBaduk } from "@/baduk/store";
import { ChessGame } from "@/chess/components/ChessGame";
import { chessKit } from "@/chess/kit";
import { useChess } from "@/chess/store";
import { GameTable } from "@/components/GameTable";
import { GalaxyGame } from "@/galaxy/components/GalaxyGame";
import { galaxyKit } from "@/galaxy/kit";
import { useGalaxy } from "@/galaxy/store";
import { GostopTable } from "@/gostop/components/GostopTable";
import { gostopKit } from "@/gostop/kit";
import { useGostop } from "@/gostop/store";
import { HeartsTable } from "@/hearts/components/HeartsTable";
import { heartsKit } from "@/hearts/kit";
import { useHearts } from "@/hearts/store";
import { JanggiGame } from "@/janggi/components/JanggiGame";
import { janggiKit } from "@/janggi/kit";
import { useJanggi } from "@/janggi/store";
import { MinhwatuTable } from "@/minhwatu/components/MinhwatuTable";
import { minhwatuKit } from "@/minhwatu/kit";
import { useMinhwatu } from "@/minhwatu/store";
import { NyrongppongGame } from "@/nyrongppong/components/NyrongppongGame";
import { nyrongppongKit } from "@/nyrongppong/kit";
import { useNyrongppong } from "@/nyrongppong/store";
import { OmokGame } from "@/omok/components/OmokGame";
import { omokKit } from "@/omok/kit";
import { useOmok } from "@/omok/store";
import { OnecardGame } from "@/onecard/components/OnecardGame";
import { onecardKit } from "@/onecard/kit";
import { useOnecard } from "@/onecard/store";
import type { GameKit } from "./kit";
import { mightyKit } from "./mighty-kit";
import { useGame } from "./store";

const onExit = () => {};

// jsdom에 없는 것: 채팅·기보를 끝까지 굴리기, 창 모양 묻기
Element.prototype.scrollTo ??= () => {};
window.matchMedia ??= ((media: string) => ({
  matches: false,
  media,
  addEventListener: () => {},
  removeEventListener: () => {},
})) as unknown as typeof window.matchMedia;

function game<Rules, State, View, Action, Event, Extra>(
  kit: GameKit<Rules, State, View, Action, Event, Extra>,
  rules: Rules,
  store: { setState(state: never): void },
  screen: ReactElement,
  /** 첫 화면으로 볼 단계(없으면 게임을 시작한 때) */
  from?: string,
) {
  let { state } = kit.createMatch(rules, 1);
  const take = (who: number, action: Action) => {
    const outcome = kit.step(state, who, action);
    if (!outcome.ok) throw new Error(outcome.error);
    state = outcome.state;
  };
  /** 그 단계가 될 때까지 컴퓨터끼리 둔다 */
  const playTo = (phase: string) => {
    const bot = kit.botFor?.(0);
    for (let i = 0; ; i++) {
      const view = kit.viewOf(state, 0) as { phase: string };
      if (view.phase === phase) return;
      const who = kit.pendingSeats(state)[0] as number;
      const seen = kit.viewOf(state, who);
      take(who, bot?.decide(seen, { seed: i }) as Action);
    }
  };
  if (from) playTo(from);
  const seat = kit.pendingSeats(state)[0] as number;
  const names = Array.from({ length: kit.playerCount(rules) }, (_, i) =>
    i === seat ? "철수" : `친구${i}`,
  );
  return {
    screen,
    playTo,
    /** 첫 판이 끝난 뒤 나만 「다음 판」을 누른다 */
    endRound() {
      playTo("roundEnd");
      take(seat, { type: "continue" } as Action);
    },
    show: (hostLeft: "left" | false) =>
      store.setState({
        view: kit.viewOf(state, seat),
        host: { seat, submit: () => ({ ok: true }) },
        local: null,
        network: true,
        seatNames: names,
        events: [],
        queue: [],
        hostLeft,
      } as never),
  };
}

/** 개인 시간이 있는 게임은 `time`으로 시간을 재는 판을 연다 */
type Open = (time?: { time: "fast" }) => ReturnType<typeof game>;
const GAMES: Record<string, Open> = {
  오목: (time) =>
    game(
      omokKit,
      { ...omok.STANDARD_RULES, ...time },
      useOmok,
      <OmokGame onExit={onExit} />,
    ),
  장기: (time) =>
    game(
      janggiKit,
      { ...janggi.STANDARD_RULES, ...time },
      useJanggi,
      <JanggiGame onExit={onExit} />,
    ),
  체스: (time) =>
    game(
      chessKit,
      { ...chess.STANDARD_RULES, ...time },
      useChess,
      <ChessGame onExit={onExit} />,
    ),
  바둑: (time) =>
    game(
      badukKit,
      { ...baduk.STANDARD_RULES, ...time },
      useBaduk,
      <BadukGame onExit={onExit} />,
    ),
  은하: (time) =>
    game(
      galaxyKit,
      { ...galaxy.STANDARD_RULES, ...time },
      useGalaxy,
      <GalaxyGame onExit={onExit} />,
      // 그 앞은 주사위 비밀 값을 기기끼리 주고받는 단계다
      "turn",
    ),
  민화투: () =>
    game(
      minhwatuKit,
      minhwatu.STANDARD_RULES,
      useMinhwatu,
      <MinhwatuTable onExit={onExit} />,
    ),
  고스톱: () =>
    game(
      gostopKit,
      gostop.MATGO_RULES,
      useGostop,
      <GostopTable onExit={onExit} />,
    ),
  나이롱뽕: () =>
    game(
      nyrongppongKit,
      nyrongppong.STANDARD_RULES,
      useNyrongppong,
      <NyrongppongGame onExit={onExit} />,
    ),
  원카드: () =>
    game(
      onecardKit,
      onecard.STANDARD_ONECARD_RULES,
      useOnecard,
      <OnecardGame onExit={onExit} />,
    ),
  마이티: () =>
    game(
      mightyKit,
      mighty.presetRules("standard5"),
      useGame,
      <GameTable onExit={onExit} />,
    ),
  하트: () =>
    game(
      heartsKit,
      hearts.WINDOWS_RULES,
      useHearts,
      <HeartsTable onExit={onExit} />,
    ),
};

/** 끝난 뒤에도 쓰는 단추. 은하의 반응과 칸 설명도 보기만 하는 것이다 */
const STAYS =
  /^(← |처음으로|게임 목록|채팅|설정|점수판|나가기|보내기)|반응 보내기|✦|우주국|소행성대|관측지|혜성/;
/** 차례를 알리거나 두라고 하는 글 */
const ASKS = /내 차례|(고르|누르|정하)세요|넘길 카드|기다리는 중/;
/** 화면 글과 판(그림)의 이름 */
const text = () =>
  [
    document.body.textContent,
    ...[...document.querySelectorAll("svg[aria-label]")].map((e) =>
      e.getAttribute("aria-label"),
    ),
  ].join(" ");
/** 누를 수 있는 단추 가운데 게임을 두는 것 */
const playable = () =>
  [...document.querySelectorAll("button:enabled")]
    .map((b) => (b.getAttribute("aria-label") ?? b.textContent ?? "").trim())
    .filter((name) => !STAYS.test(name));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const open = (name: string, ...time: Parameters<Open>) =>
  (GAMES[name] as Open)(...time);

describe("방장의 창이 닫힌 뒤", () => {
  it.each(Object.keys(GAMES))(
    "%s: 내 차례 안내와 둘 것이 사라지고 게임이 끝났다고 보인다",
    (name) => {
      const { screen, show } = open(name);
      show(false);
      render(screen);
      expect(text()).toMatch(ASKS);
      expect(playable()).not.toEqual([]);

      act(() => show("left"));
      expect(text()).not.toMatch(ASKS);
      expect(playable()).toEqual([]);
      expect(text()).toContain("게임을 중간에 끝냈어요");
    },
  );

  it.each(["오목", "장기", "체스", "바둑", "은하"])(
    "%s: 가던 시계가 멈춘다",
    (name) => {
      vi.useFakeTimers();
      const { screen, show, playTo } = open(name, { time: "fast" });
      // 장기는 상차림을 고르는 동안 시계가 가지 않는다
      if (name === "장기") playTo("play");
      show(false);
      render(screen);
      const clocks = () =>
        [...document.querySelectorAll("[data-clock]")].map(
          (e) => e.textContent,
        );
      const wait = () => act(() => vi.advanceTimersByTime(5_000));
      wait();
      expect(clocks()).toContain("2:55");

      act(() => show("left"));
      const stopped = clocks();
      wait();
      expect(clocks()).toEqual(stopped);
    },
  );

  it.each(["민화투", "하트"])(
    "%s: 판이 끝나 다른 사람을 기다리던 화면은 기다린다는 말만 사라진다",
    (name) => {
      const { screen, show, endRound } = open(name);
      endRound();
      show(false);
      render(screen);
      const waiting = "다른 사람을 기다리는 중…";
      const before = text();
      expect(before).toContain(waiting);

      act(() => show("left"));
      const notice = "방장이 방을 나가 게임이 끝났어요.처음으로";
      expect(text().replace(notice, "")).toBe(before.replace(waiting, ""));
    },
  );

  it("다시 이어지면 두던 화면으로 돌아온다", () => {
    const { screen, show } = open("오목");
    show(false);
    render(screen);
    const before = text();
    act(() => show("left"));
    act(() => show(false));
    expect(text()).toBe(before);
  });
});
