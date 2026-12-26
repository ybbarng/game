// @vitest-environment jsdom
// 온라인에서 넘길 카드를 고른 뒤 아직 기록에 들지 않은 동안의 화면. 새로고침해 화면을 새로 띄웠어도 같다
import {
  type Action,
  createMatch,
  step,
  viewOf,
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
  vi.restoreAllMocks();
  vi.useRealTimers();
});

/** `ready` 자리는 이미 넘겼다. 나(0번)는 앞의 석 장을 골라 보냈다(`before`면 아직 고르기 전) */
function sent(ready: readonly number[], before?: "before") {
  let { state } = createMatch({ rules: WINDOWS_RULES, seed: 1 });
  for (const seat of ready) {
    const cards = viewOf(state, seat).hand.slice(0, 3);
    const next = step(state, seat, { type: "pass", cards });
    if (!next.ok) throw new Error(next.error);
    state = next.state;
  }
  const view = viewOf(state, 0);
  let sending: Action | null = before
    ? null
    : { type: "pass", cards: view.hand.slice(0, 3) };
  const submit = (action: Action) => {
    sending = action;
    return { ok: true };
  };
  useHearts.setState({
    view,
    host: { seat: 0, submit, sending: () => sending },
    local: null,
    network: true,
    seatNames: ["철수", "영희", "민수", "지호"],
    events: [],
    queue: [],
    hostLeft: false,
  } as never);
  render(<HeartsTable onExit={() => {}} />);
  act(() => vi.advanceTimersByTime(10_000));
  return {
    refuse: () =>
      act(() => {
        sending = null;
        useHearts.setState({ notice: "방장이 아직 이어 가지 못했어요." });
      }),
  };
}
const picker = () => screen.queryByRole("button", { name: "넘기기" });
const choosing = () => screen.queryByText("다른 사람이 카드를 고르는 중…");

it("다시 고르라고 하지 않고, 다른 사람이 고르는 중이라고 알린다", () => {
  sent([2]);
  expect(picker()).toBeNull();
  expect(choosing()).not.toBeNull();
});

it("다른 사람이 모두 넘겼으면 고르는 중이라고 하지 않는다", () => {
  sent([1, 2, 3]);
  expect(picker()).toBeNull();
  expect(choosing()).toBeNull();
});

it("방장이 받지 못했다고 하면 다시 고를 수 있다", () => {
  const { refuse } = sent([2], "before");
  const hand = [
    ...document.querySelectorAll("button[data-card]:enabled"),
  ].slice(0, 3);
  for (const card of hand) {
    fireEvent.pointerDown(card, { button: 0, pointerId: 1 });
    fireEvent.pointerUp(card, { button: 0, pointerId: 1 });
  }
  fireEvent.click(picker() as Element);
  expect(picker()).toBeNull();
  refuse();
  expect(picker()).not.toBeNull();
});
