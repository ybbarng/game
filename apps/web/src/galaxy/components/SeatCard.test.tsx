// @vitest-environment jsdom
import { createMatch, STANDARD_RULES, viewOf } from "@game/galaxy-engine";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { useChat } from "@/net/chat";

import { TUTORIAL_BOARD } from "../tutorial-scene";
import { SeatCard } from "./SeatCard";

beforeEach(() => {
  vi.useFakeTimers();
  useChat.getState().reset();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

it("한 자리에 반응이 이어 와도 먼저 온 반응은 1.8초 뒤 사라지고, 뒤에 온 반응은 제자리에 남는다", () => {
  const { container } = render(
    <SeatCard
      view={viewOf(createMatch(STANDARD_RULES, 1, TUTORIAL_BOARD).state, 0)}
      seat={0}
      cash={1500}
      rank={1}
      name="나"
      offline={false}
      turn={false}
      mine
      compact={false}
      request={null}
    />,
  );
  const shown = () =>
    [...container.querySelectorAll<HTMLElement>("[data-reaction]")].map(
      (el) => [el.dataset.reaction, el.style.right],
    );
  act(() => void useChat.getState().react(1, 0, "clap"));
  wait(1_000);
  act(() => void useChat.getState().react(2, 0, "wow"));
  expect(shown()).toEqual([
    ["clap", "12px"],
    ["wow", "34px"],
  ]);
  wait(800);
  expect(shown()).toEqual([["wow", "34px"]]);
  wait(1_000);
  expect(shown()).toEqual([]);
});
