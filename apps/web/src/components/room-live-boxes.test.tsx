// @vitest-environment jsdom
/**
 * 대기실 알림을 화면 읽기 도구가 빠뜨리지 않게, 방에 들어가기 전 이름 화면부터 빈 상자가 있고 알림은 그 상자에 들어간다.
 * 방(`HostRoom`·`GuestRoom`)은 진짜고, 망과 시계만 시험의 것이다
 */
import { ManualClock, realClock } from "@game/fair-play";
import { omokBotFor } from "@game/omok-ai";
import { STANDARD_RULES } from "@game/omok-engine";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { HostRoom } from "@/net/host-room";
import { roomRandom } from "@/net/room-random-fixture";
import { endRoomSession } from "@/net/room-session";
import { MemoryNetwork } from "@/net/transport";
import { omokKit } from "@/omok/kit";
import { omokOnline } from "@/omok/online";
import { omokSession } from "@/omok/session";
import { useOmok } from "@/omok/store";

import { RoomScreen } from "./RoomScreen";

const net = vi.hoisted(() => ({ current: null as MemoryNetwork | null }));
vi.mock("@/net/session", async (original) => ({
  ...(await original<typeof import("@/net/session")>()),
  openTransport: async () => {
    const transport = net.current?.join("me");
    // 실제 망처럼 방이 듣기 시작한 뒤에 이어진다
    net.current?.disconnect("me", "none");
    return transport;
  },
}));

let clock: ManualClock;

async function until(condition: () => boolean, what: string): Promise<void> {
  const start = Date.now();
  while (!condition()) {
    if (Date.now() - start > 50_000)
      throw new Error(`기다리다 시간이 지났다: ${what}`);
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  }
}

beforeEach(() => {
  sessionStorage.clear();
  // jsdom에 없다(대기실 채팅이 부른다)
  Element.prototype.scrollTo = () => {};
  clock = new ManualClock();
  vi.spyOn(realClock, "now").mockImplementation(() => clock.now());
  vi.spyOn(realClock, "after").mockImplementation((ms, fn) =>
    clock.after(ms, fn),
  );
  net.current = new MemoryNetwork();
});

afterEach(() => {
  // 앱이 방 화면을 떠날 때 하는 정리(`OmokApp`의 `leavePlay`)
  useOmok.getState().leave();
  endRoomSession(omokSession);
  cleanup();
  vi.restoreAllMocks();
});

/** 이름 화면에서 상자를 찾아 둔 뒤 방에 들어간다. 상자마다 지금 든 글을 돌려주는 함수를 준다 */
function enter(roomFromUrl: string | null) {
  const { container, getByRole } = render(
    <RoomScreen
      game={omokOnline}
      rules={STANDARD_RULES}
      roomFromUrl={roomFromUrl}
      onBack={() => {}}
      onPlaying={() => {}}
    />,
  );
  const boxes = [...container.querySelectorAll("[data-live-box]")];
  const texts = () =>
    boxes.map((box) =>
      // 이름 화면의 상자가 그대로 남아 있어야 한다. 새 상자로 바뀌었으면 읽히지 않는다
      box.isConnected ? box.textContent : "사라진 상자",
    );
  expect(texts()).toEqual(["", ""]);
  const button = roomFromUrl ? "들어가기" : "방 만들기";
  fireEvent.click(getByRole("button", { name: button }));
  return texts;
}

it("참가자: 방장의 예전 화면과 끊긴 연결을 이름 화면부터 있던 상자에 알린다", async () => {
  const host = new HostRoom({
    kit: omokKit,
    transport: (net.current as MemoryNetwork).join("host"),
    clock,
    hostName: "방장",
    rules: STANDARD_RULES,
    bot: omokBotFor(1),
    botLevel: 1,
    testRandom: roomRandom("room-live-boxes").host,
  });
  // 약속 번호를 모르는 예전 화면의 대기실 소식
  const lobby = host.lobby.bind(host);
  vi.spyOn(host, "lobby").mockImplementation(() => {
    const { roomPlan: _, ...old } = lobby();
    return old;
  });
  const old =
    "방장 화면이 새로고침하지 않은 예전 화면이에요. 시작하기 전에 방장이 새로고침해야 해요.";

  const texts = enter("liveboxes0000001");
  await until(() => omokSession.guest != null, "방에 들어가기");
  net.current?.reconnect("me");
  await until(() => omokSession.guest?.seat != null, "자리");
  expect(texts()).toEqual([old, ""]);

  net.current?.disconnect("me");
  await until(() => !texts()[0]?.startsWith("방장 화면"), "끊김");
  expect(texts()).toEqual([
    `방장과 연결이 끊겼어요. 다시 연결하는 중…${old}`,
    "",
  ]);
});

it("방장: 시작을 알린 방으로 돌아왔다는 것을 이름 화면부터 있던 상자에 알린다", async () => {
  vi.spyOn(HostRoom.prototype, "told", "get").mockReturnValue(true);
  const texts = enter(null);
  await until(() => omokSession.host != null, "방 만들기");
  await until(() => texts()[1] !== "", "알림");
  expect(texts()).toEqual([
    "",
    "이미 시작을 알린 게임인데 함께할 친구가 없어요. 방을 새로 만들어 주세요.",
  ]);
});
