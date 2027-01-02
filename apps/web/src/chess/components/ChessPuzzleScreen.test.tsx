// @vitest-environment jsdom
// 메이트 문제 화면이 몇째 수인지와 둔 뒤의 판에 맞는 글을 고르는지. 글이 참인지는 mate-words.test.ts가 본다
import { type Move, squareAt } from "@game/chess-engine";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ChessPuzzleScreen } from "./ChessPuzzleScreen";

vi.mock("@/game/ui-sound", () => ({
  playUiCue: () => {},
  playMoveCue: () => {},
}));
// 판에서 기물을 끄는 것은 화면 시험이 본다. 여기서는 화면이 판에 넘긴 `onMove`로 바로 둔다
let move: (m: Move) => void = () => {};
vi.mock("./ChessBoard", () => ({
  ChessBoard: (props: { onMove: (m: Move) => void }) => {
    move = props.onMove;
    return null;
  },
}));

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const QUIET =
  "메이트할 수 있어야 해요. 체크하는 수와 체크하지 않는 수를 모두 봐요.";

describe("메이트 문제 화면", () => {
  it.each([
    [
      "세 수 문제의 첫 수",
      "mate3-1",
      ["g4-f4"],
      "그 수로는 세 수 안에 메이트할 수 없어요.",
      `어느 답에도 그다음 두 수 안에 ${QUIET}`,
    ],
    [
      "세 수 문제의 가운데 수",
      "mate3-1",
      ["g4-g7", "g7-g6"],
      "그 수로는 남은 두 수 안에 메이트할 수 없어요.",
      `어느 답에도 다음 수에 ${QUIET}`,
    ],
    [
      "두 수 문제에서 스테일메이트가 되는 첫 수",
      "mate2-14",
      ["g8-h6"],
      "스테일메이트예요. 비겼어요.",
      "흑이 체크가 아닌데 둘 수 있는 수가 하나도 없으면 비겨요. 체크가 아닌 수를 두기 전에는, 흑이 둘 수 있는 수가 하나라도 남는지 찾아봐요.",
    ],
  ])(
    "%s를 틀리면 그 자리의 글과 도움말을 보인다",
    async (_name, id, moves, status, hint) => {
      render(
        <ChessPuzzleScreen puzzleId={id} onExit={() => {}} onOpen={() => {}} />,
      );
      for (const name of moves) {
        const [from, to] = name.split("-").map(squareAt) as [number, number];
        act(() => move({ from, to }));
        await act(() => vi.runOnlyPendingTimersAsync());
      }
      expect(screen.getByRole("status").textContent).toBe(status);
      // 줄바꿈 묶음(`KeepJosa`)이 글을 조각내 그리므로 화면 글 전체에서 찾는다
      expect(document.body.textContent).toContain(hint);
    },
  );
});
