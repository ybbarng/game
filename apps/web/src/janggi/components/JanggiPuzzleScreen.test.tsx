// @vitest-environment jsdom
// 외통 문제 화면이 몇째 수인지와 둔 뒤의 판에 맞는 글을 고르는지. 글이 참인지는 mate-words.test.ts가 본다
import type { Move } from "@game/janggi-engine";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { parseMove } from "../study";
import { JanggiPuzzleScreen } from "./JanggiPuzzleScreen";

vi.mock("@/game/ui-sound", () => ({
  playUiCue: () => {},
  playMoveCue: () => {},
}));
// 판에서 기물을 끄는 것은 화면 시험이 본다. 여기서는 화면이 판에 넘긴 `onMove`로 바로 둔다
let move: (m: Move) => void = () => {};
vi.mock("./JanggiBoard", () => ({
  JanggiBoard: (props: { onMove: (m: Move) => void }) => {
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

const BOTH = "장군을 부르는 수와 부르지 않는 수를 모두 봐요.";

describe("외통 문제 화면", () => {
  it.each([
    [
      "한 수 문제",
      "mate1-1",
      ["15-16"],
      "외통이 아니에요.",
      "장군을 부르면서, 한이 궁을 피할 수도, 장군이 오는 길을 끊을 수도, 장군 부른 기물을 잡을 수도 없는 수를 찾아요.",
    ],
    [
      "한 수 문제에서 빅장이 되어 이기는 수",
      "mate1-3",
      ["96-95"],
      "외통이 아니에요.",
      "빅장이 되어 점수로는 이겨요. 하지만 여기서는 외통으로 이기는 수를 찾아요.",
    ],
    [
      "한 수 문제에서 빅장이 되어 지는 수",
      "mate1-13",
      ["66-89"],
      "빅장이 되어 점수로 졌어요.",
      "한이 앞서요. 빅장이 되지 않게 두면서 외통을 찾아요.",
    ],
    [
      "세 수 문제의 첫 수",
      "mate3-1",
      ["19-18"],
      "그 수로는 세 수 안에 외통할 수 없어요.",
      `어느 답에도 그다음 두 수 안에 외통할 수 있어야 해요. ${BOTH}`,
    ],
    [
      "세 수 문제의 가운데 수",
      "mate3-1",
      ["19-14", "14-15"],
      "그 수로는 남은 두 수 안에 외통할 수 없어요.",
      `어느 답에도 다음 수에 외통할 수 있어야 해요. ${BOTH}`,
    ],
    [
      "점수로 뒤진 두 수 문제의 첫 수",
      "mate-behind-5",
      ["43-44"],
      "그 수로는 두 수 안에 외통할 수 없어요.",
      "어느 답에도 다음 수에 외통할 수 있고, 한이 빅장을 부를 수 없어야 해요.",
    ],
  ])(
    "%s를 틀리면 그 자리의 글과 도움말을 보인다",
    async (_name, id, moves, status, hint) => {
      render(
        <JanggiPuzzleScreen
          puzzleId={id}
          onExit={() => {}}
          onOpen={() => {}}
        />,
      );
      for (const name of moves) {
        act(() => move(parseMove(name)));
        await act(() => vi.runOnlyPendingTimersAsync());
      }
      expect(screen.getByRole("status").textContent).toBe(status);
      // 줄바꿈 묶음(`KeepJosa`)이 글을 조각내 그리므로 화면 글 전체에서 찾는다
      expect(document.body.textContent).toContain(hint);
    },
  );
});
