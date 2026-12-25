// @vitest-environment jsdom
/** 시작을 누른 바로 뒤 하나뿐인 친구가 끊긴 대기실. 방과 멘탈 포커는 진짜고, 망과 시계만 시험의 것이다 */
import { ManualClock, prepareGroup, realClock } from "@game/fair-play";
import { seededTestRandom } from "@game/fair-play/test-random";
import { WINDOWS_RULES } from "@game/hearts-engine";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { heartsRoomKit } from "@/hearts/fair-table";
import { heartsRoom } from "@/hearts/online";
import { heartsSession } from "@/hearts/session";
import { GuestRoom } from "@/net/guest-room";
import { endRoomSession } from "@/net/room-session";
import { MemoryNetwork } from "@/net/transport";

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

const clock = new ManualClock();
let friend: GuestRoom | null = null;

async function until(condition: () => boolean, what: string): Promise<void> {
  const start = Date.now();
  while (!condition()) {
    if (Date.now() - start > 50_000)
      throw new Error(`기다리다 시간이 지났다: ${what}`);
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  }
}

beforeEach(async () => {
  await prepareGroup("r255");
  // jsdom에 없다(대기실 채팅이 부른다)
  Element.prototype.scrollTo = () => {};
  vi.spyOn(realClock, "now").mockImplementation(() => clock.now());
  vi.spyOn(realClock, "after").mockImplementation((ms, fn) =>
    clock.after(ms, fn),
  );
});

afterEach(() => {
  friend?.leave();
  endRoomSession(heartsSession);
  cleanup();
  vi.restoreAllMocks();
});

it("끊긴 친구를 기다린다고 보이고, 친구가 돌아오면 함께 시작한다", async () => {
  const network = new MemoryNetwork();
  net.current = network;
  const onPlaying = vi.fn();
  const { getByRole, queryByRole, container } = render(
    <RoomScreen
      game={heartsRoom}
      rules={WINDOWS_RULES}
      roomFromUrl={null}
      onBack={() => {}}
      onPlaying={onPlaying}
    />,
  );
  fireEvent.click(getByRole("button", { name: "방 만들기" }));
  await until(() => heartsSession.host !== null, "방 만들기");
  const guest = new GuestRoom({
    kit: heartsRoomKit,
    transport: network.join("friend"),
    clock,
    name: "지호",
    token: null,
    testRandom: seededTestRandom("start-waits/friend"),
  } as never);
  friend = guest;
  network.reconnect("me");
  const seat = () => container.querySelector("[data-lobby-seat='1']");
  await until(
    () => seat()?.textContent?.includes("들어옴") === true,
    "친구가 앉음",
  );

  fireEvent.click(getByRole("button", { name: "시작하기" }));
  network.disconnect("friend");
  await until(
    () => queryByRole("button", { name: "끊긴 친구를 기다리는 중…" }) !== null,
    "기다린다고 보임",
  );
  await until(() => heartsSession.host?.told === true, "시작을 알림");
  expect(seat()?.textContent).toBe("지호연결 끊김내보내기");

  network.reconnect("friend");
  await until(() => onPlaying.mock.calls.length > 0, "시작");
  await until(() => guest.match !== null, "친구의 첫 화면");
});
