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
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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
import { useFairBar } from "@/net/fair-bar";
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
  const start = kit.createMatch(rules, 1);
  let { state } = start;
  /** 지금 장면의 사건(첫 장면은 판 시작) */
  let events: readonly Event[] = start.events;
  const take = (who: number, action: Action) => {
    const outcome = kit.step(state, who, action);
    if (!outcome.ok) throw new Error(outcome.error);
    ({ state, events } = outcome);
  };
  /** 그 단계가 될 때까지 컴퓨터끼리 둔다. `turn`이 있으면 그 자리 차례까지 */
  const playTo = (phase: string, turn?: number) => {
    const bot = kit.botFor?.(0);
    for (let i = 0; ; i++) {
      const view = kit.viewOf(state, 0) as { phase: string };
      const waiting = turn !== undefined && kit.pendingSeats(state)[0] !== turn;
      if (view.phase === phase && !waiting) return;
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
    seat,
    playTo,
    /** 첫 판이 끝난 뒤 나만 「다음 판」을 누른다 */
    endRound() {
      playTo("roundEnd");
      take(seat, { type: "continue" } as Action);
    },
    /** 지금 상태를 고친다(그 장면까지 두지 않고 열 때) */
    arrange(change: (state: State) => State) {
      state = change(state);
    },
    /** 지금 장면을 방장에게 받아 보인다 */
    show: () =>
      store.setState({
        view: kit.viewOf(state, seat),
        host: { seat, submit: () => ({ ok: true }) },
        local: null,
        network: true,
        seatNames: names,
        events,
        queue: [],
        hostLeft: false,
      } as never),
    /** 방장의 창이 닫혔다. `queue`는 받았지만 아직 보이지 않은 장면이다 */
    hostGone: (queue: unknown[] = []) =>
      store.setState({ hostLeft: "left", queue } as never),
    /** 방장과 다시 이어졌다 */
    hostBack: () => store.setState({ hostLeft: false } as never),
    /** 지금 장면(아직 보이지 않은 것으로 줄에 세울 때) */
    scene: () => ({ view: kit.viewOf(state, seat), events }),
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
  "은하 한 바퀴": (time) =>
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

/** 끝난 뒤에도 쓰는 단추. 은하의 반응과 칸 설명, 화투의 먹은 패도 보기만 하는 것이다 */
const STAYS =
  /^(← |처음으로|게임 목록|채팅|설정|점수판|나가기|보내기)|먹은 패 펼치기$|반응 보내기|✦|우주국|소행성대|관측지|혜성/;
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

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  useFairBar.getState().reset();
  vi.useRealTimers();
});

const open = (name: string, ...time: Parameters<Open>) =>
  (GAMES[name] as Open)(...time);
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
/** 화면을 띄우고 나눠 주는 연출이 끝나기를 기다린다 */
const draw = (screen: ReactElement) => {
  render(screen);
  wait(10_000);
};
const press = (key: string) =>
  fireEvent.keyDown(document.querySelector("svg[tabindex]") as Element, {
    key,
  });

/** 방 화면을 여는 게임(`RoomScreen`을 쓰는 앱) */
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
  // 윷놀이와 숫자야구는 화면마다 따로 없앤다(화면 시험 `yut-online`·`baseball-online`)
  expect([...Object.keys(GAMES), "윷놀이", "숫자야구"].toSorted()).toEqual(
    online.toSorted(),
  );
});

describe("암호화방이 문제를 찾아 멈춘 뒤", () => {
  const FAIR = ["마이티", "하트", "민화투", "고스톱", "나이롱뽕", "원카드"];
  const halt = () =>
    act(() =>
      useFairBar.setState({
        fair: true,
        incident: { seat: null, reason: "판을 멈춘 까닭", own: true },
      }),
    );

  it.each(FAIR)("%s: 내 차례 안내와 둘 것이 사라진다", (name) => {
    const { screen, show } = open(name);
    show();
    draw(screen);
    expect(text()).toMatch(ASKS);
    expect(playable()).not.toEqual([]);

    halt();
    expect(text()).not.toMatch(ASKS);
    expect(playable()).toEqual([]);
    expect(text()).toContain("판을 멈춘 까닭");
    expect(text()).not.toContain("게임을 중간에 끝냈어요");
  });

  it.each(["민화투", "고스톱", "나이롱뽕", "원카드"])(
    "%s: 다른 사람의 차례라는 말과 표시도 사라진다",
    (name) => {
      const { screen, seat, show, playTo } = open(name);
      const other = seat === 0 ? 1 : 0;
      playTo(name === "나이롱뽕" ? "discard" : "play", other);
      show();
      draw(screen);
      const turn = new RegExp(`친구${other}.{0,2} 차례`);
      expect(text()).toMatch(turn);

      halt();
      expect(text()).not.toMatch(turn);
      expect(document.querySelector("[data-turn]")).toBeNull();
    },
  );

  it("판이 끝난 화면의 결과는 그대로 둔다", () => {
    const { screen, show, playTo } = open("민화투");
    playTo("roundEnd");
    show();
    draw(screen);
    const result = document.querySelector("[data-outcome]")?.textContent;
    expect(result).toMatch(/점/);

    halt();
    expect(document.querySelector("[data-outcome]")?.textContent).toBe(result);
  });
});

describe("방장의 창이 닫힌 뒤", () => {
  it.each(Object.keys(GAMES))(
    "%s: 내 차례 안내와 둘 것이 사라지고 게임이 끝났다고 보인다",
    (name) => {
      const { screen, show, hostGone } = open(name);
      show();
      draw(screen);
      expect(text()).toMatch(ASKS);
      expect(playable()).not.toEqual([]);

      act(() => hostGone());
      expect(text()).not.toMatch(ASKS);
      expect(playable()).toEqual([]);
      expect(text()).toContain("게임을 중간에 끝냈어요");
    },
  );

  it.each(["오목", "장기", "체스", "바둑", "은하 한 바퀴"])(
    "%s: 가던 시계가 멈춘다",
    (name) => {
      const { screen, show, hostGone, playTo } = open(name, { time: "fast" });
      // 장기는 상차림을 고르는 동안 시계가 가지 않는다
      if (name === "장기") playTo("play");
      show();
      render(screen);
      const clocks = () =>
        [...document.querySelectorAll("[data-clock]")].map(
          (e) => e.textContent,
        );
      wait(5_000);
      expect(clocks()).toContain("2:55");

      act(() => hostGone());
      const stopped = clocks();
      wait(5_000);
      expect(clocks()).toEqual(stopped);
    },
  );

  it.each(["민화투", "하트"])(
    "%s: 판이 끝나 다른 사람을 기다리던 화면은 기다린다는 말만 사라진다",
    (name) => {
      const { screen, show, hostGone, endRound } = open(name);
      endRound();
      show();
      draw(screen);
      const waiting = "다른 사람을 기다리는 중…";
      const before = text();
      expect(before).toContain(waiting);

      act(() => hostGone());
      const notice = "방장이 방을 나가 게임이 끝났어요.처음으로";
      expect(text().replace(notice, "")).toBe(before.replace(waiting, ""));
    },
  );

  it.each(["민화투", "고스톱", "나이롱뽕"])(
    "%s: 끊겼다 이어져도 나눠 주는 연출이 다시 돌지 않는다",
    (name) => {
      const { screen, show, hostGone, hostBack } = open(name);
      /** 나눠 주는 동안 숨는 손패 */
      const hidden = () => document.querySelectorAll(".invisible").length;
      show();
      render(screen);
      expect(hidden()).toBeGreaterThan(0);
      wait(10_000);
      expect(hidden()).toBe(0);

      act(() => hostGone());
      expect(hidden()).toBe(0);
      act(() => hostBack());
      expect(hidden()).toBe(0);
    },
  );

  it.each(["마이티", "하트", "민화투", "고스톱", "나이롱뽕", "원카드"])(
    "%s: 섞던 중이었으면 섞는 표시가 사라지고 결과가 보인다",
    (name) => {
      const { screen, show, hostGone, endRound } = open(name);
      // 원카드는 판이 하나라 두던 중에 다시 섞는다
      if (name !== "원카드") endRound();
      useFairBar.setState({ fair: true });
      show();
      draw(screen);
      act(() => hostGone());
      const settled = document.body.innerHTML;

      act(() => useFairBar.setState({ shuffling: "deal" }));
      expect(document.body.innerHTML).toBe(settled);
      act(() => show());
      expect(text()).toContain("섞고 나누는 중");
    },
  );

  it("마지막 수가 아직 보이지 않았으면 기다렸다가 그 결과를 보인다", () => {
    const { screen, show, hostGone, playTo, scene } = open("오목");
    show();
    draw(screen);
    playTo("gameOver");
    const last = scene();
    act(() => hostGone([last]));
    expect(text()).not.toContain("게임을 중간에 끝냈어요");

    act(() => useOmok.setState({ ...last, queue: [] } as never));
    expect(text()).toMatch(/이겼어요|졌어요/);
    expect(text()).not.toContain("게임을 중간에 끝냈어요");
  });

  it.each(["장기", "체스"])(
    "%s: 기물을 고른 채였어도 둘 것이 없고, 다시 이어지면 고른 채로 돌아온다",
    (name) => {
      const { screen, seat, show, hostGone, hostBack, playTo } = open(name);
      playTo("play", seat);
      show();
      draw(screen);
      press("ArrowUp");
      press("Enter");
      const before = text();
      expect(before).toContain("누르세요");

      act(() => hostGone());
      expect(text()).not.toMatch(ASKS);
      expect(playable()).toEqual([]);
      act(() => hostBack());
      expect(text()).toBe(before);
    },
  );

  it("체스: 승급할 기물을 고르던 상자도 닫히고, 다시 이어지면 돌아온다", () => {
    const { screen, show, hostGone, hostBack, arrange } = open("체스");
    const position = chess.parseFen("8/P6k/8/8/8/8/8/K7 w - - 0 1");
    arrange((state) => ({ ...(state as object), position }));
    show();
    draw(screen);
    // 폰을 골라 한 칸 앞으로
    for (const key of ["ArrowUp", "Enter", "ArrowUp", "Enter"]) press(key);
    const before = text();
    expect(before).toContain("폰을 무엇으로 바꿀까요?");

    act(() => hostGone());
    expect(text()).not.toContain("폰을 무엇으로 바꿀까요?");
    expect(playable()).toEqual([]);
    act(() => hostBack());
    expect(text()).toBe(before);
  });
});
