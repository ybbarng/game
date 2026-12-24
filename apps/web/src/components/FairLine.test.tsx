// @vitest-environment jsdom
import { ManualClock } from "@game/fair-play/clock";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useSettings } from "@/game/settings";
import type { LobbyState } from "@/net/protocol";

import { FairLine } from "./FairLine";
import { CHANGE_SHOWN_MS } from "./lobby-change";

afterEach(() => {
  cleanup();
  useSettings.setState({ fairPlay: true });
});

const SEATS: LobbyState["seats"] = [
  { seat: 0, kind: "host", name: "방장", connected: true },
  { seat: 1, kind: "guest", name: "철수", connected: true },
];

/** 대기실의 방 종류 줄. `change`로 방장이 방 종류를 바꾼다 */
function lobby(fair: boolean, isHost = false) {
  const clock = new ManualClock();
  const setFair = vi.fn();
  const line = (on: boolean) => (
    <FairLine
      lobby={{ seats: [...SEATS], ...(on ? { fair: { group: "r255" } } : {}) }}
      isHost={isHost}
      setFair={setFair}
      clock={clock}
    />
  );
  const { rerender } = render(line(fair));
  return {
    setFair,
    change: (on: boolean) => rerender(line(on)),
    wait: (ms: number) => act(() => clock.advance(ms)),
  };
}
const lit = () => document.querySelector("[data-fair-changed]") !== null;
const spoken = () => screen.getByRole("status").textContent;

describe("대기실: 방장이 방 종류를 바꾸면", () => {
  it("참가자 화면은 그 줄을 3초 동안 밝힌다", () => {
    const room = lobby(true);
    room.change(false);
    room.wait(CHANGE_SHOWN_MS - 1);
    expect(lit()).toBe(true);
    room.wait(1);
    expect(lit()).toBe(false);
  });

  it("창을 가려 둔 동안에는 세지 않고, 다시 볼 때부터 3초 밝힌다", () => {
    const visibility = vi.spyOn(document, "visibilityState", "get");
    const turn = (state: DocumentVisibilityState) => {
      visibility.mockReturnValue(state);
      document.dispatchEvent(new Event("visibilitychange"));
    };
    const room = lobby(true);
    turn("hidden");
    room.change(false);
    room.wait(CHANGE_SHOWN_MS * 10);
    turn("visible");
    room.wait(CHANGE_SHOWN_MS - 1);
    // 보다가 가렸다 돌아와도 다시 3초
    turn("hidden");
    room.wait(CHANGE_SHOWN_MS);
    turn("visible");
    room.wait(CHANGE_SHOWN_MS - 1);
    expect(lit()).toBe(true);
    room.wait(1);
    expect(lit()).toBe(false);
    visibility.mockRestore();
  });

  it("무엇으로 바뀌었는지 읽어 준다", () => {
    const room = lobby(true);
    room.change(false);
    expect(spoken()).toBe(
      "방장이 일반방으로 바꿨어요. 방장 기기에 모든 패가 있어요.",
    );
    room.change(true);
    expect(spoken()).toBe("방장이 암호화방으로 바꿨어요.");
  });

  it("들어왔을 때와 그대로인 대기실 소식에는 알리지 않는다", () => {
    const room = lobby(false);
    room.change(false);
    expect([lit(), spoken()]).toEqual([false, ""]);
  });

  it("방장 자신의 화면에는 알리지 않는다", () => {
    const room = lobby(true, true);
    room.change(false);
    expect(lit()).toBe(false);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("방장 단추는 이름에 적힌 종류로 바꾼다(다른 방에서 고른 것이 달라도)", () => {
    const room = lobby(true, true);
    act(() => useSettings.setState({ fairPlay: false }));
    fireEvent.click(screen.getByRole("button", { name: "일반방으로" }));
    expect(room.setFair).toHaveBeenCalledWith(null);
  });
});
