// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { useChat } from "./chat";
import { useChatBubbles } from "./use-chat-bubbles";

beforeEach(() => {
  vi.useFakeTimers();
  useChat.getState().reset();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/** 자리 1·2의 말풍선을 그린다 */
function Seats() {
  const bubble = useChatBubbles();
  return <p>{[1, 2].map((seat) => bubble(seat) ?? "-").join(" / ")}</p>;
}
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const say = (seat: number, text: string) =>
  act(() =>
    useChat
      .getState()
      .receive({ id: `${seat}-${text}`, seat, name: "민준", text }),
  );

it("다른 사람이 이어 말해도 먼저 한 말은 4초 뒤 사라진다", () => {
  const { container } = render(<Seats />);
  say(1, "안녕!");
  wait(3_000);
  say(2, "반가워요");
  expect(container.textContent).toBe("안녕! / 반가워요");
  wait(1_050);
  expect(container.textContent).toBe("- / 반가워요");
  wait(3_000);
  expect(container.textContent).toBe("- / -");
});

it("같은 사람이 이어 말하면 새 말로 바뀌고 새 말부터 4초를 잰다", () => {
  const { container } = render(<Seats />);
  say(1, "잠깐만");
  wait(3_000);
  say(1, "됐어요");
  wait(3_000);
  expect(container.textContent).toBe("됐어요 / -");
  wait(1_050);
  expect(container.textContent).toBe("- / -");
});
