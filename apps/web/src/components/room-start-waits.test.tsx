// @vitest-environment jsdom
/** 시작을 누른 바로 뒤 하나뿐인 친구가 끊긴 대기실. 방과 멘탈 포커는 진짜고, 망과 시계만 시험의 것이다 */
import { ManualClock, prepareGroup, realClock } from "@game/fair-play";
import { seededTestRandom } from "@game/fair-play/test-random";
import { WINDOWS_RULES } from "@game/hearts-engine";
import { STANDARD_RULES } from "@game/minhwatu-engine";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { heartsRoomKit } from "@/hearts/fair-table";
import { heartsRoom } from "@/hearts/online";
import { heartsSession } from "@/hearts/session";
import { minhwatuRoomKit } from "@/minhwatu/fair-table";
import { minhwatuRoom } from "@/minhwatu/online";
import { minhwatuSession } from "@/minhwatu/session";
import { GuestRoom } from "@/net/guest-room";
import { endRoomSession } from "@/net/room-session";
import { MemoryNetwork } from "@/net/transport";

import { FRIEND_NEEDED } from "./RematchFriends";
import { type RoomGame, RoomScreen } from "./RoomScreen";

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
  endRoomSession(minhwatuSession);
  cleanup();
  vi.restoreAllMocks();
});

type AnyGame = RoomGame<never, never, never, never, never, never>;

const HEARTS = {
  game: heartsRoom as unknown as AnyGame,
  rules: WINDOWS_RULES as never,
  kit: heartsRoomKit as object,
};
/** 친구가 있어야 하는 게임 */
const MINHWATU = {
  game: minhwatuRoom as unknown as AnyGame,
  rules: { ...STANDARD_RULES, players: 2 } as never,
  kit: minhwatuRoomKit as object,
};

/** 시작을 누른 바로 뒤 친구가 끊긴 대기실. `noticed`가 아니면 방장은 끊긴 것을 아직 모른다 */
async function cutAtStart(noticed: boolean, { game, rules, kit } = HEARTS) {
  const network = new MemoryNetwork();
  net.current = network;
  const onPlaying = vi.fn();
  const screen = render(
    <RoomScreen
      game={game}
      rules={rules}
      roomFromUrl={null}
      onBack={() => {}}
      onPlaying={onPlaying}
    />,
  );
  const { getByRole, queryByText, container } = screen;
  fireEvent.click(getByRole("button", { name: "방 만들기" }));
  await until(() => game.session.host !== null, "방 만들기");
  const guest = new GuestRoom({
    kit,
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
  // 환영을 받기 전에 끊기면 그 친구 없이 시작한다
  await until(() => guest.seat !== null, "친구가 환영을 받음");
  fireEvent.click(getByRole("button", { name: "시작하기" }));
  network.disconnect("friend", noticed ? "both" : "none");
  await until(() => game.session.host?.told === true, "시작을 알림");
  const note = () => queryByText(/않으면 내보내/);
  return { ...screen, network, guest, seat, note, onPlaying };
}

it("끊긴 친구를 기다린다고 보이고, 친구가 돌아오면 함께 시작한다", async () => {
  const room = await cutAtStart(true);
  await until(() => room.note() !== null, "할 수 있는 일");
  room.getByRole("button", { name: "끊긴 친구를 기다리는 중…" });
  expect(room.note()?.textContent).toBe(
    "지호가 돌아오지 않으면 내보내고 다시 시작할 수 있어요.",
  );
  expect(room.note()?.closest("[data-live-box]")).not.toBeNull();
  expect(room.seat()?.textContent).toBe("지호연결 끊김내보내기");

  room.network.reconnect("friend");
  await until(() => room.onPlaying.mock.calls.length > 0, "시작");
  await until(() => room.guest.match !== null, "친구의 첫 화면");
});

it("끊긴 것을 아직 몰라도 답이 없으면 알리고, 내보내면 다시 시작할 수 있다", async () => {
  const room = await cutAtStart(false);
  expect(room.note()).toBeNull();
  room.getByRole("button", { name: "시작하는 중…" });
  clock.advance(9_000);
  await until(() => room.note() !== null, "할 수 있는 일");
  room.getByRole("button", { name: "친구를 기다리는 중…" });
  expect(room.note()?.textContent).toBe(
    "지호가 답하지 않으면 내보내고 다시 시작할 수 있어요.",
  );

  fireEvent.click(room.getByRole("button", { name: "지호 내보내기" }));
  await until(
    () => room.queryByRole("button", { name: "시작하기" }) !== null,
    "다시 시작할 수 있음",
  );
  expect(room.note()).toBeNull();
  room.getByText("지호를 내보내 게임을 시작하지 못했어요.");
});

it("친구가 있어야 하는 게임은 내보낸 뒤 친구가 다시 들어와야 한다고 알린다", async () => {
  const room = await cutAtStart(true, MINHWATU);
  await until(() => room.note() !== null, "할 수 있는 일");
  expect(room.note()?.textContent).toBe(
    "지호가 돌아오지 않으면 내보내 주세요. 친구가 다시 들어오면 시작할 수 있어요.",
  );

  fireEvent.click(room.getByRole("button", { name: "지호 내보내기" }));
  await until(
    () => room.queryByRole("button", { name: FRIEND_NEEDED }) !== null,
    "친구가 있어야 시작함",
  );
  expect(room.note()).toBeNull();
});

it("친구를 기다리다 나간 방의 시작 결과는 화면에 보이지 않는다", async () => {
  const room = await cutAtStart(true);
  await until(() => room.note() !== null, "기다림");
  act(() => endRoomSession(heartsSession));
  await until(
    () => room.queryByRole("button", { name: "시작하기" }) !== null,
    "시작을 그만둠",
  );
  expect(room.queryByRole("alert")).toBeNull();
});
