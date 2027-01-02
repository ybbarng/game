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

const board = () => screen.getByRole("img", { name: "오목 판, 내 차례" });

/** 왼쪽 위 구석(A15)에 둔다 */
const placeAtCorner = () => {
  for (let i = 0; i < 15; i++) {
    fireEvent.keyDown(board(), { key: "ArrowLeft" });
    fireEvent.keyDown(board(), { key: "ArrowUp" });
  }
  fireEvent.keyDown(board(), { key: "Enter" });
};

describe("오목 문제 화면", () => {
  it("먼저 이기기의 첫 수를 틀리면 이기는 길이 있다고 하고, 묶음 대신 그 판의 도움말을 보인다", () => {
    const race = OMOK_PUZZLE_SETS.find((s) => s.id === "good")?.puzzles.find(
      (p) => p.kind === "attack",
    );
    if (!race) throw new Error("문제가 없다");
    render(
      <OmokPuzzleScreen
        puzzleId={race.id}
        onExit={() => {}}
        onOpen={() => {}}
      />,
    );
    placeAtCorner();
    screen.getByText("흑이 세 번 안에 이기는 길이 있어요.");
    screen.getByText(/^넷으로 몰아 이기는 길을 찾아요\./);
  });

  it("먼저 이기기와 물음이 같지만 막아야 하는 판을 틀리면, 이기는 길이 없다고 하고 막을 곳을 알린다", () => {
    const stop = OMOK_PUZZLE_SETS.find((s) => s.id === "good")?.puzzles.find(
      (p) => p.kind === "pick" && p.reason === "stop",
    );
    if (!stop) throw new Error("문제가 없다");
    render(
      <OmokPuzzleScreen
        puzzleId={stop.id}
        onExit={() => {}}
        onOpen={() => {}}
      />,
    );
    screen.getByText(
      "백에게 열린 셋이 있어요. 이길 수 있으면 가장 빨리 이기는 수를, 없으면 막는 수를 두세요.",
    );
    placeAtCorner();
    screen.getByText("그 수로는 이기지도, 백의 열린 셋을 막지도 못해요.");
    screen.getByText(/^이 판에는 흑이 넷으로 몰아 이기는 길이 없어요\./);
  });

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
    placeAtCorner();
    screen.getByText("그 수로는 두 번 안에 이기지 못해요.");
    screen.getByText(/^다섯이 되는 자리가 두 곳 생기는 수를 찾아요\./);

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
