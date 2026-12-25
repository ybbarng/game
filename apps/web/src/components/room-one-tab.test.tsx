// @vitest-environment jsdom
/** 방 화면: 방 하나는 한 탭에서만 연다. 방(`HostRoom`)은 진짜고, 망·시계·방 잡기만 시험의 것이다 */
import { ManualClock, realClock } from "@game/fair-play";
import { omokBotFor } from "@game/omok-ai";
import { STANDARD_RULES } from "@game/omok-engine";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { HostRoom } from "@/net/host-room";
import { hostedRoom, sessionHostStore, setHostingRoom } from "@/net/host-store";
import { HOLD_WAIT_MS, holdRoom, type RoomHold } from "@/net/room-hold";
import { memoryLocks } from "@/net/room-hold-fixture";
import { endRoomSession } from "@/net/room-session";
import { MemoryNetwork } from "@/net/transport";
import { omokKit } from "@/omok/kit";
import { omokOnline } from "@/omok/online";
import { omokSession } from "@/omok/session";

import { RoomScreen } from "./RoomScreen";

const net = vi.hoisted(() => ({ current: null as MemoryNetwork | null }));
vi.mock("@/net/session", async (original) => ({
  ...(await original<typeof import("@/net/session")>()),
  openTransport: async () => net.current?.join("host"),
}));

/** 시험마다 다른 방. 앞 시험의 방은 조금 뒤에 닫히며 제 방에 남긴 것을 지운다(`endRoomSession`) */
let ROOM = "";
let rooms = 0;
let clock: ManualClock;

const settle = () => act(() => new Promise((next) => setTimeout(next, 0)));
async function until(condition: () => boolean, what: string): Promise<void> {
  const start = Date.now();
  while (!condition()) {
    if (Date.now() - start > 50_000)
      throw new Error(`기다리다 시간이 지났다: ${what}`);
    await settle();
  }
}

beforeEach(() => {
  ROOM = `one-tab-00000000${++rooms}`;
  sessionStorage.clear();
  localStorage.clear();
  // jsdom에 없다(대기실 채팅이 부른다)
  Element.prototype.scrollTo = () => {};
  clock = new ManualClock();
  vi.spyOn(realClock, "after").mockImplementation((ms, fn) =>
    clock.after(ms, fn),
  );
  // jsdom에 없다
  Object.assign(navigator, { locks: memoryLocks() });
  net.current = new MemoryNetwork();
});

afterEach(() => {
  endRoomSession(omokSession);
  cleanup();
  vi.restoreAllMocks();
});

/** 새로고침 전에 이 탭에서 연 방으로 방 화면을 연다 */
function open() {
  const resume = hostedRoom("omok");
  if (!resume) throw new Error("이 탭에 남긴 방이 없다");
  const onBack = vi.fn();
  const screen = render(
    <RoomScreen
      game={omokOnline}
      rules={{ ...STANDARD_RULES, winsToFinish: 1 }}
      roomFromUrl={null}
      resume={resume}
      onBack={onBack}
      onPlaying={() => {}}
    />,
  );
  return { onBack, screen };
}

/** 새로고침 전 페이지가 방을 열어 남긴다. 방은 아직 잡고 있다 */
async function openedBefore(onClosed = () => {}) {
  const room = new HostRoom({
    kit: omokKit,
    transport: new MemoryNetwork().join("before"),
    clock,
    hostName: "방장",
    rules: { ...STANDARD_RULES, winsToFinish: 1 },
    bot: omokBotFor(1),
    botLevel: 1,
    store: sessionHostStore(ROOM),
    onClosed,
  });
  await room.fingerprint();
  setHostingRoom("omok", ROOM);
  await until(() => hostedRoom("omok") !== null, "방을 남기기");
  const hold = (await holdRoom(ROOM)) as RoomHold;
  return { room, release: () => hold.release() };
}

/** 이 브라우저에 남은 그 방의 것 */
const roomEntries = () =>
  [sessionStorage, localStorage].flatMap((store) =>
    Object.entries({ ...store }).filter(([key]) => key.includes(ROOM)),
  );

it("다른 탭이 연 방은 열지 않고 돌아가며, 남긴 것을 고치지 않는다", async () => {
  await openedBefore();
  const kept = roomEntries();
  const { onBack } = open();
  await settle();
  expect(onBack).not.toHaveBeenCalled();
  clock.advance(HOLD_WAIT_MS);
  await until(() => onBack.mock.calls.length > 0, "돌아가기");
  expect(omokSession.host).toBeNull();
  expect(roomEntries()).toEqual(kept);
});

it("앞 페이지가 방을 놓으면 기다리던 화면이 그 방을 연다", async () => {
  const before = await openedBefore();
  const { onBack } = open();
  await settle();
  expect(omokSession.host).toBeNull();
  before.release();
  await until(() => omokSession.host !== null, "방 열기");
  expect(onBack).not.toHaveBeenCalled();
});

it("기다리는 사이 다른 탭이 끝낸 방은 열지 않는다", async () => {
  const before = await openedBefore();
  const { onBack } = open();
  await settle();
  localStorage.clear();
  before.release();
  await until(() => onBack.mock.calls.length > 0, "돌아가기");
  expect(omokSession.host).toBeNull();
});

it("기다리다 화면을 떠나면 방을 열지 않고 놓는다", async () => {
  const before = await openedBefore();
  open().screen.unmount();
  before.release();
  const next = (await holdRoom(ROOM)) as RoomHold;
  expect(next.lost).toBe(false);
  expect(omokSession.host).toBeNull();
});

it("방을 만드는 사이 나가면 이 탭이 연 방으로 남기지 않는다", async () => {
  (await openedBefore()).release();
  const making = vi
    .spyOn(HostRoom.prototype, "fingerprint")
    .mockImplementation(async () => {
      endRoomSession(omokSession);
      return "0".repeat(64);
    });
  open();
  await until(() => making.mock.results.length > 0, "방 만들기");
  await settle();
  expect(sessionStorage.getItem("mighty-hosting")).toBeNull();
});

it("방을 닫으면 방을 놓는다", async () => {
  (await openedBefore()).release();
  open();
  await until(() => omokSession.host !== null, "방 열기");
  const next = holdRoom(ROOM);
  omokSession.host?.close();
  expect(await next).toMatchObject({ lost: false });
});

it("방을 닫았다고 할 때는 남긴 것을 이미 지웠다", async () => {
  let left: unknown;
  const before = await openedBefore(() => {
    left = roomEntries();
  });
  expect(roomEntries()).not.toEqual([]);
  before.room.close();
  expect(left).toEqual([]);
});
