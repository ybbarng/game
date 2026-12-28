// @vitest-environment jsdom
// 온라인에서 넘길 카드를 고른 뒤 그 결과가 아직 오지 않은 동안의 화면. 새로고침해 화면을 새로 띄웠어도 같다
import {
  type Action,
  type PlayerView,
  WINDOWS_RULES,
} from "@game/hearts-engine";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { LocalMatch } from "@/game/local-match";

import { heartsKit } from "../kit";
import { useHearts } from "../store";
import { HeartsTable } from "./HeartsTable";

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
  useHearts.getState().leave();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

type Prepared =
  | { ok: true; action: Action }
  | { ok: false; error: string; why?: "keys" };

/** `ready` 자리가 넘긴 뒤 내(0번) 화면. 받을 카드는 열리지 않는다 */
async function table(ready: readonly number[]) {
  /** 내 행동의 준비를 끝낸다 */
  let answer: (result: Prepared) => void = () => {};
  const options = {
    kit: heartsKit,
    rules: WINDOWS_RULES,
    seed: 1,
    humanSeats: [0, 1, 2, 3],
    prepare: (_state: unknown, seat: number, action: Action) =>
      seat === 0
        ? new Promise<Prepared>((resolve) => {
            answer = resolve;
          })
        : Promise.resolve<Prepared>({ ok: true, action }),
    revealView: (seat: number, view: PlayerView) =>
      seat === 0 && view.phase === "play" ? null : view,
    maskView: (_seat: number, view: PlayerView) => ({ ...view, hand: [] }),
    onLateError: (_seat: number, notice: string) =>
      useHearts.setState({ notice }),
  };
  const match = new LocalMatch(options);
  const first3 = (seat: number): Action => ({
    type: "pass",
    cards: match.viewFor(seat).hand.slice(0, 3),
  });
  for (const seat of ready) match.submitAs(seat, first3(seat));
  await vi.waitFor(() => expect(match.actionLog()).toHaveLength(ready.length));
  const attach = (host: typeof match) =>
    useHearts.getState().attachOnline(host, ["철수", "영희", "민수", "지호"], {
      network: true,
    });
  attach(match);
  render(<HeartsTable onExit={() => {}} />);
  act(() => vi.advanceTimersByTime(10_000));
  const settle = (result: Prepared) =>
    act(async () => {
      answer(result);
      await vi.advanceTimersByTimeAsync(10_000);
    });
  return {
    hand: [...match.current().hand],
    /** 화면에서 석 장을 골라 넘긴다. 고른 카드를 돌려준다 */
    async pick() {
      const chosen = [
        ...document.querySelectorAll("button[data-card]:enabled"),
      ].slice(0, 3);
      for (const card of chosen) {
        fireEvent.pointerDown(card, { button: 0, pointerId: 1 });
        fireEvent.pointerUp(card, { button: 0, pointerId: 1 });
      }
      const cards = chosen.map((c) => c.getAttribute("data-card") as string);
      fireEvent.click(picker() as Element);
      await act(() => vi.advanceTimersByTimeAsync(10_000));
      return cards;
    },
    accept: () =>
      settle({ ok: true, action: match.sending() as unknown as Action }),
    refuse: () => settle({ ok: false, error: "못 받았어요.", why: "keys" }),
    reload: () =>
      act(async () => {
        attach(new LocalMatch({ ...options, resume: match.resumeState() }));
        await vi.advanceTimersByTimeAsync(10_000);
      }),
  };
}
const picker = () => screen.queryByRole("button", { name: "넘기기" });
const choosing = () => screen.queryByText("다른 사람이 카드를 고르는 중…");
/** 판에 보이는 카드. 「넘김」 표가 붙은 것과 붙지 않은 것 */
const shown = (sent: boolean) =>
  [...document.querySelectorAll("[data-card]")]
    .filter((card) => (card.textContent ?? "").includes("넘김") === sent)
    .map((card) => card.getAttribute("data-card") as string)
    .sort();
const without = (hand: readonly string[], cards: readonly string[]) =>
  hand.filter((c) => !cards.includes(c)).sort();

it("다시 고르라고 하지 않고, 다른 사람이 고르는 중이라고 알린다", async () => {
  const { pick } = await table([2]);
  await pick();
  expect(picker()).toBeNull();
  expect(choosing()).not.toBeNull();
});

it("다른 사람이 모두 넘겼으면 고르는 중이라고 하지 않는다", async () => {
  const { pick } = await table([1, 2, 3]);
  await pick();
  expect(picker()).toBeNull();
  expect(choosing()).toBeNull();
});

it("받아들이지 않으면 고른 카드가 손패로 돌아오고 다시 고를 수 있다", async () => {
  const { hand, pick, refuse } = await table([1, 2, 3]);
  await pick();
  await refuse();
  expect(shown(true)).toEqual([]);
  expect(shown(false)).toEqual([...hand].sort());
  expect(picker()).not.toBeNull();
});

it.each(["그대로 있어도", "새로고침해도"])(
  "모두 넘겼지만 받을 카드가 아직 열리지 않은 동안, 방장이 %s 넘긴 석 장은 손패로 돌아오지 않는다",
  async (how) => {
    const { hand, pick, accept, reload } = await table([1, 2, 3]);
    const cards = await pick();
    await accept();
    if (how === "새로고침해도") await reload();
    // 나에게 넘긴 사람이 끊겼다
    act(() => useHearts.setState({ offlineSeats: [3] }));
    expect(shown(true)).toEqual([...cards].sort());
    expect(shown(false)).toEqual(without(hand, cards));
    expect(picker()).toBeNull();
  },
);
