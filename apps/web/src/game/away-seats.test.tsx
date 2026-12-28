// @vitest-environment jsdom
// 일반방에서 연결이 끊긴 사람의 자리에 표를 단다. 온라인 방이 있는 게임 모두를 본다
import { STANDARD_RULES as BADUK } from "@game/baduk-engine";
import { STANDARD_RULES as BASEBALL } from "@game/baseball-engine";
import { STANDARD_RULES as CHESS } from "@game/chess-engine";
import { STANDARD_RULES as GALAXY } from "@game/galaxy-engine";
import { MATGO_RULES } from "@game/gostop-engine";
import { WINDOWS_RULES } from "@game/hearts-engine";
import { STANDARD_RULES as JANGGI } from "@game/janggi-engine";
import { presetRules } from "@game/mighty-engine";
import { STANDARD_RULES as MINHWATU } from "@game/minhwatu-engine";
import { STANDARD_RULES as NYRONGPPONG } from "@game/nyrongppong-engine";
import { STANDARD_RULES as OMOK } from "@game/omok-engine";
import { type OnecardView, STANDARD_ONECARD_RULES } from "@game/onecard-engine";
import { TEAM_RULES, STANDARD_RULES as YUT } from "@game/yut-engine";
import { act, cleanup, render } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { BadukGame } from "@/baduk/components/BadukGame";
import { badukKit } from "@/baduk/kit";
import { useBaduk } from "@/baduk/store";
import { BaseballGame } from "@/baseball/components/BaseballGame";
import { baseballKit } from "@/baseball/kit";
import { useBaseball } from "@/baseball/store";
import { ChessGame } from "@/chess/components/ChessGame";
import { chessKit } from "@/chess/kit";
import { useChess } from "@/chess/store";
import { GameTable } from "@/components/GameTable";
import { GalaxyGame } from "@/galaxy/components/GalaxyGame";
import { galaxyKit } from "@/galaxy/kit";
import { useGalaxy } from "@/galaxy/store";
import { GAMES as REGISTRY } from "@/games/registry";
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
import { YutGame } from "@/yut/components/YutGame";
import { yutKit } from "@/yut/kit";
import { useYut } from "@/yut/store";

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

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(390);
  vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(844);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

/** 0번(나)이 본 일반방의 첫 화면을 띄운다. `seat`는 그 자리의 이름이 있는 칸을 찾는다 */
function open<Rules, State, View, Action, Event, Extra>(
  kit: GameKit<Rules, State, View, Action, Event, Extra>,
  rules: Rules,
  store: { setState(state: never): void },
  screen: ReactElement,
  seat: string,
  change: (view: View) => View = (view) => view,
) {
  store.setState({
    view: change(kit.viewOf(kit.createMatch(rules, 1).state, 0)),
    host: { seat: 0, submit: () => ({ ok: true }) },
    local: null,
    network: true,
    seatNames: ["철수", "지호", "민준", "서연", "하은"],
    offlineSeats: [],
    events: [],
    queue: [],
  } as never);
  render(screen);
  act(() => vi.advanceTimersByTime(10_000));
  return {
    away: (seats: number[]) =>
      act(() => store.setState({ offlineSeats: seats } as never)),
    text: () => document.querySelector(seat)?.textContent ?? "",
  };
}

const OPPONENT = "[data-seat='opponent']";
const NEXT = "[data-seat='1']";
const GAMES: Record<string, () => ReturnType<typeof open>> = {
  오목: () =>
    open(omokKit, OMOK, useOmok, <OmokGame onExit={onExit} />, OPPONENT),
  장기: () =>
    open(
      janggiKit,
      JANGGI,
      useJanggi,
      <JanggiGame onExit={onExit} />,
      OPPONENT,
    ),
  체스: () =>
    open(chessKit, CHESS, useChess, <ChessGame onExit={onExit} />, OPPONENT),
  바둑: () =>
    open(badukKit, BADUK, useBaduk, <BadukGame onExit={onExit} />, OPPONENT),
  숫자야구: () =>
    open(
      baseballKit,
      BASEBALL,
      useBaseball,
      <BaseballGame onExit={onExit} />,
      OPPONENT,
    ),
  윷놀이: () =>
    open(yutKit, YUT, useYut, <YutGame onExit={onExit} />, "[data-side='1']"),
  "은하 한 바퀴": () =>
    open(
      galaxyKit,
      GALAXY,
      useGalaxy,
      <GalaxyGame onExit={onExit} />,
      "[data-player='1']",
    ),
  고스톱: () =>
    open(
      gostopKit,
      MATGO_RULES,
      useGostop,
      <GostopTable onExit={onExit} />,
      NEXT,
    ),
  민화투: () =>
    open(
      minhwatuKit,
      MINHWATU,
      useMinhwatu,
      <MinhwatuTable onExit={onExit} />,
      NEXT,
    ),
  나이롱뽕: () =>
    open(
      nyrongppongKit,
      NYRONGPPONG,
      useNyrongppong,
      <NyrongppongGame onExit={onExit} />,
      NEXT,
    ),
  원카드: () => onecard(),
  마이티: () =>
    open(
      mightyKit,
      presetRules("standard5"),
      useGame,
      <GameTable onExit={onExit} />,
      NEXT,
    ),
  하트: () =>
    open(
      heartsKit,
      WINDOWS_RULES,
      useHearts,
      <HeartsTable onExit={onExit} />,
      NEXT,
    ),
};

const onecard = (change?: (view: OnecardView) => OnecardView) =>
  open(
    onecardKit,
    STANDARD_ONECARD_RULES,
    useOnecard,
    <OnecardGame onExit={onExit} />,
    NEXT,
    change,
  );

const APPS = import.meta.glob<string>("../**/components/*App.tsx", {
  query: "?raw",
  import: "default",
  eager: true,
});

it("온라인으로 하는 게임은 모두 이 시험에 있다", () => {
  const online = Object.entries(APPS)
    .filter(([, source]) => source.includes("<RoomScreen"))
    .map(([path]) => (path.split("/")[1] ?? "").replace("components", "mighty"))
    .map((id) => REGISTRY.find((entry) => entry.id === id)?.name ?? id);
  expect(Object.keys(GAMES).toSorted()).toEqual(online.toSorted());
});

it.each(Object.entries(GAMES))(
  "%s: 연결이 끊긴 사람의 자리에만 「연결 끊김」을 달고, 다시 이어지면 뗀다",
  (_name, start) => {
    const { away, text } = start();
    const tags = () => document.body.textContent?.split("연결 끊김").length;
    expect(text()).toContain("지호");
    expect(tags()).toBe(1);

    away([1]);
    expect(text()).toContain("연결 끊김");
    expect(tags()).toBe(2);

    away([]);
    expect(tags()).toBe(1);
  },
);

it("편 윷놀이: 편 이름 옆에 누가 끊겼는지도 적는다", () => {
  const { away, text } = open(
    yutKit,
    TEAM_RULES,
    useYut,
    <YutGame onExit={onExit} />,
    "[data-side='1']",
  );
  away([3]);
  expect(text()).toContain("상대 편 서연 연결 끊김");
});

// 일반방에서 더 낼 것이 없는 사람은 컴퓨터가 대신 두지 않는다
it.each<[string, Partial<OnecardView>]>([
  ["먼저 끝난", { finished: [1] }],
  ["파산한", { bankrupt: [1] }],
])(
  "원카드: %s 사람이 끊기면 컴퓨터가 대신 둔다고 하지 않는다",
  (_who, done) => {
    const { away, text } = onecard((view) => ({ ...view, ...done }));
    away([1]);
    expect(text()).toContain("연결 끊김");
    expect(text()).not.toContain("컴퓨터가 대신");
  },
);
