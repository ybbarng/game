// @vitest-environment jsdom
import {
  createNyrongppongScenario,
  type GameEvent,
  viewOf,
} from "@game/nyrongppong-engine";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { useNyrongppong } from "../store";
import { NyrongppongGame } from "./NyrongppongGame";

const view = viewOf(
  createNyrongppongScenario({
    hands: [
      ["02a", "03g", "05a", "08g"],
      ["04a", "06a"],
      ["07a", "08a", "10a", "11g", "12a"],
    ],
    melds: [[], [["01g", "01r", "01p"]], []],
    turn: 1,
  }),
  0,
);
const PPONG: GameEvent = { type: "ppong", seat: 1, from: 0, card: "01p" };

beforeEach(() => {
  vi.useFakeTimers();
  useNyrongppong.setState({
    view,
    host: { seat: 0 } as never,
    local: {} as never,
    practice: true,
    events: [],
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const step = (events: GameEvent[]) =>
  act(() => useNyrongppong.setState({ events }));

it("뽕한 자리에 「뽕!」이 뜨고, 그사이 다음 걸음이 와도 1.6초 뒤 사라진다", () => {
  render(<NyrongppongGame onExit={() => {}} />);
  const plate = (seat: number) =>
    document.querySelector(`[data-seat="${seat}"]`)?.closest("[aria-label]")
      ?.textContent;
  step([PPONG]);
  expect(plate(1)).toContain("뽕!");
  expect(plate(2)).not.toContain("뽕!");
  wait(1_000);
  step([{ type: "discarded", seat: 1, card: "06a" }]);
  expect(plate(1)).toContain("뽕!");
  wait(600);
  expect(plate(1)).not.toContain("뽕!");
});
