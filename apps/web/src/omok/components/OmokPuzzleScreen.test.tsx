// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { OMOK_PUZZLE_SETS } from "../puzzles";
import { OmokPuzzleScreen } from "./OmokPuzzleScreen";

const cues = vi.hoisted(() => [] as string[]);
vi.mock("@/game/ui-sound", () => ({
  playUiCue: (cue: string) => cues.push(cue),
}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  cues.length = 0;
});

describe("오목 문제 화면", () => {
  it("돌을 두면 장기·체스 기물 소리가 아니라 돌 소리를 낸다", () => {
    const first = OMOK_PUZZLE_SETS[0]?.puzzles[0];
    if (!first) throw new Error("문제가 없다");
    render(
      <OmokPuzzleScreen
        puzzleId={first.id}
        onExit={() => {}}
        onOpen={() => {}}
      />,
    );
    // 힌트가 정답 자리를 겨누고, 판에서 Enter를 누르면 그 자리에 둔다.
    fireEvent.click(screen.getByRole("button", { name: "힌트" }));
    fireEvent.keyDown(screen.getByRole("img", { name: "오목 판, 내 차례" }), {
      key: "Enter",
    });
    expect(cues[0]).toBe("stone");
  });

  it("첫 수를 틀리면 묶음의 도움말을, 백이 막은 뒤 틀리면 그 판의 도움말을 보인다", async () => {
    vi.useFakeTimers();
    render(
      <OmokPuzzleScreen
        puzzleId="open-four-1"
        onExit={() => {}}
        onOpen={() => {}}
      />,
    );
    const board = () => screen.getByRole("img", { name: "오목 판, 내 차례" });
    const placeAtCorner = () => {
      for (let i = 0; i < 15; i++) {
        fireEvent.keyDown(board(), { key: "ArrowLeft" });
        fireEvent.keyDown(board(), { key: "ArrowUp" });
      }
      fireEvent.keyDown(board(), { key: "Enter" });
    };
    placeAtCorner();
    screen.getByText("그 수로는 두 번 안에 이기지 못해요.");
    screen.getByText(/^다섯 자리가 두 곳 생기는 수를 찾아요\./);

    fireEvent.click(screen.getByRole("button", { name: "다시 하기" }));
    fireEvent.click(screen.getByRole("button", { name: "힌트" }));
    fireEvent.keyDown(board(), { key: "Enter" });
    await act(() => vi.runOnlyPendingTimersAsync());
    screen.getByText("이제 한 번 남았어요. 다섯을 만드세요.");
    placeAtCorner();
    screen.getByText("그 자리에 두어도 다섯이 되지 않아요.");
    screen.getByText(/^지금 두면 다섯이 되는 자리가 있어요\./);
  });
});
