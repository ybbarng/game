// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { OMOK_PUZZLE_SETS } from "../puzzles";
import { REVIVE_PUZZLES } from "../revive-puzzles";
import { OmokLearn } from "./OmokLearn";

vi.mock("@/game/ui-sound", () => ({ playUiCue: () => {} }));

afterEach(cleanup);

it("배우기 목록의 「수 배우기」는 따라 두는 장면을 문제로 세지 않고 따로 말한다", () => {
  render(
    <OmokLearn
      screen={{ kind: "tutorial" }}
      setScreen={() => {}}
      onBack={() => {}}
    />,
  );
  const puzzles =
    OMOK_PUZZLE_SETS.reduce((n, s) => n + s.puzzles.length, 0) +
    REVIVE_PUZZLES.length;
  expect(
    screen.getByRole("button", { name: /수 배우기/ }).textContent,
  ).toContain(`문제 ${puzzles}개와 따라 두기 1개가 있어요.`);
});
