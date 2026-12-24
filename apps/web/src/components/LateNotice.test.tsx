// @vitest-environment jsdom
import { ManualClock } from "@game/fair-play/clock";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useLateNotice } from "@/net/late-notice";
import { endRoomSession } from "@/net/room-session";

import { LATE_NOTICE_MS, LateNotice } from "./LateNotice";
import { ConnectionNotices } from "./OnlineAlerts";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  useLateNotice.setState({ text: null });
});

const TEXT = "방장이 시작 직전에 규칙을 바꿨어요. 최소 공약: 14.";
const shown = () =>
  document.querySelector("[data-late-notice]")?.textContent ?? null;

function open() {
  const clock = new ManualClock();
  render(<LateNotice clock={clock} />);
  act(() => useLateNotice.setState({ text: TEXT }));
  return (ms: number) => act(() => clock.advance(ms));
}

describe("시작 직전에 바뀐 것 알림", () => {
  it("6초 동안 보이고 사라진다", () => {
    const wait = open();
    wait(LATE_NOTICE_MS - 1);
    expect(shown()).toBe(TEXT);
    wait(1);
    expect(shown()).toBeNull();
  });

  it("다른 탭을 보는 동안에는 세지 않고, 돌아온 때부터 6초 보인다", () => {
    const visibility = vi.spyOn(document, "visibilityState", "get");
    const turn = (state: DocumentVisibilityState) => {
      visibility.mockReturnValue(state);
      document.dispatchEvent(new Event("visibilitychange"));
    };
    turn("hidden");
    const wait = open();
    wait(LATE_NOTICE_MS * 10);
    turn("visible");
    wait(LATE_NOTICE_MS - 1);
    expect(shown()).toBe(TEXT);
    wait(1);
    expect(shown()).toBeNull();
  });

  it("다시 연결하는 동안 가려졌다가, 이어지면 다시 보인다", () => {
    const notices = (reconnecting: boolean) => (
      <ConnectionNotices
        reconnecting={reconnecting}
        hostLeft={false}
        onExit={() => {}}
      />
    );
    useLateNotice.setState({ text: TEXT });
    const { rerender } = render(notices(true));
    expect(screen.queryByText(/다시 연결하는 중/)).not.toBeNull();
    expect(shown()).toBeNull();
    rerender(notices(false));
    expect(shown()).toBe(TEXT);
  });

  // 상자와 글이 한꺼번에 생기면 화면 읽기 도구가 놓칠 수 있다
  it("판이 그려질 때부터 있던 화면 읽기용 상자에 글이 들어온다", () => {
    const { container } = render(
      <ConnectionNotices
        reconnecting={false}
        hostLeft={false}
        onExit={() => {}}
      />,
    );
    const box = container.querySelector("[aria-live='polite']");
    expect(box?.textContent).toBe("");
    act(() => useLateNotice.setState({ text: TEXT }));
    expect(container.querySelector("[aria-live='polite']")).toBe(box);
    expect(box?.textContent).toBe(TEXT);
  });

  it("방을 떠나면 지운다", () => {
    open();
    act(() => endRoomSession({ host: null, guest: null }));
    expect(shown()).toBeNull();
  });
});
