// @vitest-environment jsdom
// 상대가 받는 수를 두지 못할 때(둘 수 없는 수를 골랐거나 계산이 실패) 화면이 「받는 중」에 멈추지 않는지 본다
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { type PuzzleRules, PuzzleScreen, usePuzzleRun } from "./PuzzleScreen";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

type Rules = PuzzleRules<number, number>;

function Screen({ reply }: { reply: NonNullable<Rules["reply"]> }) {
  const run = usePuzzleRun<number, number>({
    initial: () => 0,
    judge: () => "next",
    apply: (state, move) => ({ state: state + move, capture: false }),
    reply,
    explain: () => [],
    solve: () => {},
    miss: () => {},
  });
  return (
    <PuzzleScreen
      game="baduk"
      setTitle="묶음"
      index={0}
      total={1}
      board={
        <button type="button" onClick={() => run.play(1)}>
          판 {run.state}
        </button>
      }
      boardClassName=""
      status={run.status}
      prompt="두세요."
      waitingText="받는 중…"
      solvedText=""
      wrongText=""
      wrongHint=""
      shown={false}
      explain={[]}
      canHint={false}
      onHint={() => {}}
      onReveal={() => {}}
      onRestart={run.restart}
      onNext={null}
      onExit={() => {}}
    />
  );
}

const status = () => screen.getByRole("status").textContent;

it.each<[string, NonNullable<Rules["reply"]>]>([
  ["둘 수 없는 수를 골랐을 때", () => null],
  ["계산이 실패했을 때", () => Promise.reject(new Error("계산 실패"))],
  [
    "계산이 바로 오류를 냈을 때",
    () => {
      throw new Error("계산 오류");
    },
  ],
])(
  "받는 수를 %s 알리고, 다시 하기로 처음부터 풀 수 있다",
  async (_name, reply) => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    render(<Screen reply={reply} />);
    fireEvent.click(screen.getByRole("button", { name: "판 0" }));
    expect(status()).toBe("받는 중…");
    await act(() => vi.runAllTimersAsync());
    expect(status()).toBe("상대가 받는 수를 두지 못했어요. 다시 풀어 주세요.");
    // 어느 판에서 멈췄는지 찾을 수 있게 남긴다
    expect(error).toHaveBeenCalledOnce();

    fireEvent.click(screen.getByRole("button", { name: "다시 하기" }));
    expect(status()).toBe("두세요.");
    expect(screen.getByRole("button", { name: "판 0" })).toBeTruthy();
  },
);

it("받는 수를 두면 다시 내 차례다", async () => {
  render(
    <Screen
      reply={(state) => ({ state: state + 10, move: 1, capture: false })}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "판 0" }));
  await act(() => vi.runAllTimersAsync());
  expect(status()).toBe("두세요.");
  expect(screen.getByRole("button", { name: "판 11" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "다시 하기" })).toBeNull();
});
