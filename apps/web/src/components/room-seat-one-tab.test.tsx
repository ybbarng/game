// @vitest-environment jsdom
/**
 * 방 화면: 참가자 자리 하나는 한 탭에서만 쓴다. 방(`HostRoom`·`GuestRoom`)은 진짜고, 망·시계·자리 잡기만 시험의 것이다
 */
import { ManualClock, realClock } from "@game/fair-play";
import { omokBotFor } from "@game/omok-ai";
import { STANDARD_RULES } from "@game/omok-engine";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { HostRoom } from "@/net/host-room";
import { HOLD_WAIT_MS } from "@/net/room-hold";
import { memoryLocks } from "@/net/room-hold-fixture";
import { roomRandom } from "@/net/room-random-fixture";
import { endRoomSession } from "@/net/room-session";
import { holdSeat } from "@/net/seat-hold";
import { MemoryNetwork } from "@/net/transport";
import { omokKit } from "@/omok/kit";
import { omokOnline } from "@/omok/online";
import { omokSession } from "@/omok/session";

import { RoomScreen } from "./RoomScreen";

const tab = vi.hoisted(() => ({
  net: null as MemoryNetwork | null,
  opened: 0,
  /** 열어 두고 아직 놓지 않은 연결 */
  open: new Set<string>(),
}));
vi.mock("@/net/session", async (original) => ({
  ...(await original<typeof import("@/net/session")>()),
  openTransport: async () => {
    const id = `guest${++tab.opened}`;
    const transport = (tab.net as MemoryNetwork).join(id);
    const leave = transport.leave.bind(transport);
    transport.leave = () => {
      tab.open.delete(id);
      leave();
    };
    tab.open.add(id);
    // 실제 망처럼 방이 듣기 시작한 뒤에 이어진다(`enter`가 잇는다)
    tab.net?.disconnect(id, "none");
    return transport;
  },
}));

const ROOM = "seated0000000001";
const RULES = { ...STANDARD_RULES, winsToFinish: 1 };
const bot = omokBotFor(1);
let clock: ManualClock;
let host: ReturnType<typeof openHost>;

function openHost(net: MemoryNetwork) {
  return new HostRoom({
    kit: omokKit,
    transport: net.join("host"),
    clock,
    hostName: "방장",
    rules: RULES,
    bot,
    botLevel: 1,
    testRandom: roomRandom("seat-one-tab").host,
  });
}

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
  localStorage.clear();
  // jsdom에 없다(대기실 채팅이 부른다)
  Element.prototype.scrollTo = () => {};
  Object.assign(navigator, { locks: memoryLocks() });
  clock = new ManualClock();
  vi.spyOn(realClock, "now").mockImplementation(() => clock.now());
  vi.spyOn(realClock, "after").mockImplementation((ms, fn) =>
    clock.after(ms, fn),
  );
  tab.net = new MemoryNetwork();
  tab.opened = 0;
  tab.open.clear();
  host = openHost(tab.net);
});

afterEach(() => {
  endRoomSession(omokSession);
  cleanup();
  vi.restoreAllMocks();
});

/** 「들어가기」를 누른다. 아직 이어지지 않았다 */
function press() {
  const screen = render(
    <RoomScreen
      game={omokOnline}
      rules={RULES}
      roomFromUrl={ROOM}
      onBack={() => {}}
      onPlaying={() => {}}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "들어가기" }));
  return screen;
}

/** 방에 이어진다 */
async function connect() {
  await until(() => omokSession.guest !== null, "방에 들어가기");
  tab.net?.reconnect(`guest${tab.opened}`);
}

async function sit() {
  const screen = press();
  await connect();
  await until(() => omokSession.guest?.seat != null, "자리");
  return screen;
}

/** 이 탭을 그냥 닫거나 새로고침한다. 잡은 자리는 브라우저가 놓는다 */
function closeTab() {
  tab.net?.disconnect(`guest${tab.opened}`);
  endRoomSession(omokSession);
  cleanup();
}

/** 참가자가 `count`수 둘 때까지 둔다 */
async function playUntilGuestMoved(count: number) {
  const moved = () =>
    host.match?.actionLog().filter((e) => e.seat === 1).length ?? 0;
  await until(() => {
    for (const { match } of [host, omokSession.guest ?? host]) {
      const view = match?.current();
      if (moved() < count && view?.decision)
        match?.submit(bot.decide(view, { seed: 1 }));
    }
    return moved() === count;
  }, `참가자의 ${count}수`);
}

async function startGame() {
  await sit();
  await host.start();
  await until(() => omokSession.guest?.match != null, "첫 화면");
}

it("새로고침하면 제 자리로 돌아온다", async () => {
  await startGame();
  await playUntilGuestMoved(1);
  closeTab();
  await sit();
  expect(omokSession.guest?.seat).toBe(1);
  await until(() => omokSession.guest?.match != null, "이어진 화면");
});

const waits = () =>
  vi.mocked(realClock.after).mock.calls.filter(([ms]) => ms === HOLD_WAIT_MS)
    .length;

/** 들어가기를 누르고, 자리를 기다리는 시간이 다 지난다 */
async function pressAndGiveUp() {
  const before = waits();
  const screen = press();
  await until(() => waits() > before, "자리를 기다리기");
  // 잡을 수 있는 자리면 여기서 잡는다
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  clock.advance(HOLD_WAIT_MS);
  return screen;
}

const IN_OTHER_TAB = "이 자리는 다른 탭에서 쓰고 있어요.";
const FULL = "자리가 다 찼거나 이미 시작한 방이에요.";

/** 앉은 탭을 복제한 탭에서 들어간다. 원래 탭은 자리를 쥐고 있다 */
async function enterFromCopy() {
  const kept = { ...sessionStorage };
  closeTab();
  for (const [key, value] of Object.entries(kept))
    sessionStorage.setItem(key, value);
  const other = await holdSeat(ROOM);
  expect(other.saved).not.toBeNull();
  const screen = await pressAndGiveUp();
  await connect();
  return { screen, other };
}

it("다른 탭이 쓰는 자리에는 앉지 않는다. 그 탭이 닫힌 뒤 새로고침하면 제 자리로 돌아온다", async () => {
  await startGame();
  const { screen, other } = await enterFromCopy();
  await screen.findByText(IN_OTHER_TAB);
  expect(omokSession.guest?.seat).toBeNull();

  other.hold.release();
  closeTab();
  await sit();
  expect(omokSession.guest?.seat).toBe(1);
  await until(() => omokSession.guest?.match != null, "이어진 화면");
});

it("다른 탭이 닫힌 뒤 「다시 시도」를 거듭 눌러도 연결 하나로 제 자리에 돌아온다", async () => {
  await startGame();
  const { screen, other } = await enterFromCopy();
  const retry = await screen.findByRole("button", { name: "다시 시도" });
  other.hold.release();
  fireEvent.click(retry);
  fireEvent.click(retry);
  await connect();
  await until(() => omokSession.guest?.match != null, "이어진 화면");
  expect(omokSession.guest?.seat).toBe(1);
  expect([...tab.open]).toEqual(["guest3"]);
});

it("새 손님으로 앉았다가 시작에 늦어 자리를 잃으면 이미 시작한 방이라고 알린다", async () => {
  await sit();
  const { screen } = await enterFromCopy();
  await until(() => omokSession.guest?.seat != null, "새 자리");
  tab.net?.disconnect("guest2");
  await until(() => host.lobby().seats[1]?.kind === "bot", "빈자리");
  await host.start();
  tab.net?.reconnect("guest2");
  await screen.findByText(FULL);
  expect(screen.queryByRole("button", { name: "다시 시도" })).toBeNull();
});

it("다른 탭에서 더 둔 자리에는 그 탭이 닫힌 뒤에도 앉지 않는다", async () => {
  await startGame();
  await playUntilGuestMoved(1);
  const copied = { ...sessionStorage };
  await playUntilGuestMoved(2);
  closeTab();
  sessionStorage.clear();
  for (const [key, value] of Object.entries(copied))
    sessionStorage.setItem(key, value);
  const screen = press();
  await connect();
  await screen.findByText(FULL);
  expect(screen.queryByRole("button", { name: "다시 시도" })).toBeNull();
  expect(omokSession.guest?.seat).toBeNull();
});

it("한 브라우저의 두 탭에서 따로 들어오면 자리도 따로다", async () => {
  const other = await holdSeat(ROOM);
  await sit();
  expect(other.saved).toBeNull();
  expect(omokSession.guest?.seat).toBe(1);
});
