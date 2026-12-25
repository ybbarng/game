// @vitest-environment jsdom

import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { useRematch } from "@/net/rematch-store";

import { RoundEndButtons } from "./RoundEndButtons";

afterEach(() => {
  cleanup();
  useRematch.getState().reset();
});

it.each([
  ["guest", "방장이 고르는 중처음으로게임 목록"],
  ["left", "연결이 늦어 새 게임이 먼저 시작됐어요.처음으로게임 목록"],
  ["kicked", "방장이 방에서 내보냈어요.처음으로게임 목록"],
] as const)("온라인 참가자(%s)의 판 끝 단추", (role, text) => {
  useRematch.setState({ role });
  const { container } = render(<RoundEndButtons onHome={() => {}} />);
  expect(container.textContent).toBe(text);
});

it("방장이 다음 게임에 부르면 다시 앉을 수 있다고 알린다", () => {
  useRematch.setState({ role: "left", again: true });
  const { container } = render(<RoundEndButtons onHome={() => {}} />);
  expect(container.textContent).toBe(
    "연결이 늦어 새 게임이 먼저 시작됐어요. 방장이 「한 판 더」를 누르면 다시 앉을 수 있어요.처음으로게임 목록",
  );
});
