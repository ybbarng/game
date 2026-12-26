// @vitest-environment jsdom
// 온라인에서 내가 받은 카드가 아직 열리지 않은 동안의 방장 화면: 한 행동이 끝났으니 다시 내 차례로 보이지 않고, 카드가
// 열리면 이어진다. 새로고침해 화면을 새로 띄웠어도 같다(하트의 카드 넘기기는 hearts/components/sent-pass.test.tsx)
import * as mighty from "@game/mighty-engine";
import * as nyrongppong from "@game/nyrongppong-engine";
import * as onecard from "@game/onecard-engine";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { GameTable } from "@/components/GameTable";
import { useFairBar } from "@/net/fair-bar";
import { NyrongppongGame } from "@/nyrongppong/components/NyrongppongGame";
import { nyrongppongKit } from "@/nyrongppong/kit";
import { useNyrongppong } from "@/nyrongppong/store";
import { OnecardGame } from "@/onecard/components/OnecardGame";
import { onecardKit } from "@/onecard/kit";
import { HOLD_MS } from "@/onecard/shout-press";
import { useOnecard } from "@/onecard/store";

import type { GameKit } from "./kit";
import { LocalMatch } from "./local-match";
import { mightyKit } from "./mighty-kit";
import { useGame } from "./store";

const NAMES = ["철수", "영희", "민수", "지호", "수진"];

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
  for (const store of [useGame, useNyrongppong, useOnecard])
    store.getState().leave();
  useFairBar.getState().reset();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

type Reply<Action> =
  | { ok: true; action: Action }
  | { ok: false; error: string };

/** 그 장면에서 시작한 방장(0번) 화면. `block`을 부른 뒤에 온 장면은 `open`을 부를 때까지 열리지 않는다 */
async function table<
  Rules,
  State,
  View extends { hand: readonly unknown[]; decision?: unknown },
  Action,
  Event,
  Extra,
>(
  kit: GameKit<Rules, State, View, Action, Event, Extra>,
  rules: Rules,
  state: State,
  attach: (host: LocalMatch<Rules, State, View, Action, Event, Extra>) => void,
  notify: (notice: string) => void,
  game: ReactElement,
) {
  let blocked = false;
  /** 다음 행동을 받아들이지 않을 까닭 */
  let refusal: string | null = null;
  const options = {
    kit,
    rules,
    seed: 1,
    humanSeats: Array.from({ length: kit.playerCount(rules) }, (_, i) => i),
    prepare: async (
      _state: State,
      _seat: number,
      action: Action,
    ): Promise<Reply<Action>> =>
      refusal ? { ok: false, error: refusal } : { ok: true, action },
    revealView: (seat: number, view: View) =>
      seat === 0 && blocked ? null : view,
    maskView: (_seat: number, view: View): View => ({
      ...view,
      hand: [],
      decision: null,
    }),
    onLateError: (_seat: number, notice: string) => notify(notice),
  };
  let match = new LocalMatch({
    ...options,
    resume: { state, log: [], rng: 1 },
  });
  attach(match);
  render(game);
  const settle = () => act(() => vi.advanceTimersByTimeAsync(10_000));
  await settle();
  return {
    match,
    settle,
    refuse: (error: string | null) => {
      refusal = error;
    },
    block: () => {
      blocked = true;
    },
    async open() {
      blocked = false;
      act(() => match.refresh());
      await settle();
    },
    async reload() {
      match = new LocalMatch({ ...options, resume: match.resumeState() });
      act(() => attach(match));
      await settle();
    },
  };
}

const button = (name: string | RegExp) =>
  screen.queryByRole("button", { name });
const press = (name: string | RegExp) =>
  fireEvent.click(button(name) as Element);
/** 화면에 앞면으로 보이는 카드 수 */
const cards = () => document.querySelectorAll("[data-card]").length;
const says = (text: string) => document.body.textContent?.includes(text);

const HOW = ["그대로 있어도", "새로고침해도"] as const;

const nyrongppongTable = () => {
  const state = nyrongppong.createNyrongppongScenario({
    hands: [
      ["02a", "03g"],
      ["04a", "05a", "06a", "08g", "09a"],
      ["07a", "08a", "10a", "11g", "12a"],
    ],
    melds: [[["01g", "01r", "01p"]], [], []],
  });
  return table(
    nyrongppongKit,
    state.rules,
    state,
    (host) =>
      useNyrongppong.getState().attachOnline(host, NAMES, null as never),
    (notice) => useNyrongppong.setState({ notice }),
    <NyrongppongGame onExit={() => {}} />,
  );
};

it.each(HOW)(
  "나이롱뽕: %s 가져온 카드가 열리기 전에는 또 가져오라고 하지 않고, 열리면 버릴 수 있다",
  async (how) => {
    const t = await nyrongppongTable();
    t.block();
    press("한 장 가져오기");
    await t.settle();
    if (how === "새로고침해도") await t.reload();
    expect(button("한 장 가져오기")).toBeNull();
    expect(says("보내는 중…")).toBe(true);
    expect(document.querySelector('[data-card="02a"]')).not.toBeNull();
    await t.open();
    expect(says("보내는 중…")).toBe(false);
    expect(useNyrongppong.getState().view?.decision?.kind).toBe("discard");
  },
);

const shout = vi.fn(() => true);
const onecardTable = () => {
  const state = onecard.createOnecardScenario({
    hands: [
      ["H3", "S5", "C9"],
      ["D4", "C6", "C8"],
    ],
    pile: ["H9"],
    deck: ["S2", "S4", "S6"],
  });
  return table(
    onecardKit,
    state.rules,
    state,
    (host) =>
      useOnecard.getState().attachOnline(host, NAMES, null as never, shout),
    (notice) => useOnecard.setState({ notice }),
    <OnecardGame onExit={() => {}} />,
  );
};

it.each(HOW)(
  "원카드: %s 먹은 카드가 열리기 전에는 또 먹으라고 하지 않고, 외침은 칠 수 있고, 열리면 다음 사람 차례다",
  async (how) => {
    const t = await onecardTable();
    t.block();
    press("한 장 먹기");
    await t.settle();
    if (how === "새로고침해도") await t.reload();
    expect(button("한 장 먹기")).toBeNull();
    expect(says("보내는 중…")).toBe(true);
    // 낼 수 있던 카드를 눌러도 보내지 않는다(보냈으면 거절 알림이 뜬다)
    fireEvent.click(document.querySelector('[data-card="H3"]') as Element);
    expect(useOnecard.getState().notice).toBeNull();
    shout.mockClear();
    fireEvent.keyDown(document.body, { key: " ", code: "Space" });
    await act(() => vi.advanceTimersByTimeAsync(HOLD_MS));
    expect(shout).toHaveBeenCalledTimes(1);
    await t.open();
    expect(says("영희 차례…")).toBe(true);
  },
);

it("원카드: 같은 까닭으로 잇달아 거절돼도 다시 먹을 수 있다", async () => {
  const t = await onecardTable();
  t.refuse("다시 해 주세요.");
  for (let i = 0; i < 2; i++) {
    press("한 장 먹기");
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(button("한 장 먹기")).not.toBeNull();
  }
});

it("마이티: 바닥 카드가 열리기 전에 새로고침해도 손패가 보이고 공약을 다시 묻지 않으며, 열리면 바닥 카드를 받는다", async () => {
  const rules = mighty.presetRules("standard5");
  const { state } = mightyKit.createMatch(rules, 1);
  const t = await table(
    mightyKit,
    rules,
    state,
    (host) => useGame.getState().attachOnline(host, NAMES),
    (notice) => useGame.setState({ notice }),
    <GameTable onExit={() => {}} />,
  );
  while (t.match.current().decision?.kind !== "election") {
    const seat = t.match.current().turn as number;
    t.match.submitAs(seat, { type: "pass" });
    await t.settle();
  }
  expect(button(/포기/)).not.toBeNull();
  const { decision } = t.match.current();
  if (decision?.kind !== "election") throw new Error("내 공약 차례가 아니다");
  t.block();
  useGame.getState().submit({
    type: "bid",
    goal: decision.bids.at(-1) as mighty.Goal,
  });
  await t.settle();
  await t.reload();
  // 온라인 방은 대국을 붙인 뒤 내 카드를 다 열지 못했다고 알린다(`bindFair`)
  act(() => useFairBar.setState({ shuffling: "wait" }));
  expect(cards()).toBe(10);
  expect(button(/포기/)).toBeNull();
  act(() => useFairBar.setState({ shuffling: null }));
  await t.open();
  expect(cards()).toBe(13);
  expect(button(/포기/)).toBeNull();
});
