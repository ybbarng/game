// @vitest-environment jsdom
/**
 * 첫 판을 나누다 문제를 찾아 멈춘 방을 다시 시작한 화면. 방(`HostRoom`·`GuestRoom`)과 멘탈 포커는 진짜고, 망과 시계만
 * 시험의 것이다. 부정 감지 상자는 판 화면처럼 `FairBar`가 그린다
 */
import { ManualClock, prepareGroup, realClock } from "@game/fair-play";
import { seededTestRandom } from "@game/fair-play/test-random";
import { minhwatuBotFor } from "@game/minhwatu-ai";
import { STANDARD_RULES } from "@game/minhwatu-engine";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { minhwatuRoomKit } from "@/minhwatu/fair-table";
import { minhwatuRoom } from "@/minhwatu/online";
import { minhwatuSession } from "@/minhwatu/session";
import { useChat } from "@/net/chat";
import { useFairBar } from "@/net/fair-bar";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import { endRoomSession } from "@/net/room-session";
import { MemoryNetwork } from "@/net/transport";

import { FairBar } from "./FairBar";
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

const RULES = { ...STANDARD_RULES, players: 2 as const, rounds: 1 };
const REASON = "섞기 증명이 맞지 않아요.";
let clock: ManualClock;
let other: { close?(): void; leave?(): void } | null = null;

async function until(condition: () => boolean, what: string): Promise<void> {
  const start = Date.now();
  while (!condition()) {
    if (Date.now() - start > 50_000)
      throw new Error(`기다리다 시간이 지났다: ${what}`);
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  }
}

beforeEach(async () => {
  // 제품에서는 방을 열 때(`openTransport`) 준비한다
  await prepareGroup("r255");
  localStorage.clear();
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
  other?.close?.();
  other?.leave?.();
  other = null;
  endRoomSession(minhwatuSession);
  cleanup();
  useFairBar.getState().reset();
  vi.restoreAllMocks();
});

function open(roomFromUrl: string | null) {
  return render(
    <>
      <RoomScreen
        game={minhwatuRoom}
        rules={RULES}
        roomFromUrl={roomFromUrl}
        onBack={() => {}}
        onPlaying={() => {}}
      />
      <FairBar me={0} over={false} onExit={() => {}} />
    </>,
  );
}

const alarm = () =>
  [...document.querySelectorAll("[role=alert]")]
    .map((box) => box.textContent)
    .find((text) => text?.includes("부정 감지"));
const chat = () =>
  useChat.getState().messages.filter((m) => m.text.includes(REASON)).length;

/** 이 기기가 처음 섞은 덱을 보내지 못한다. 첫 판을 나누다 멈춰 선다 */
function losesFirstDeck(room: unknown): () => boolean {
  const { transport } = room as {
    transport: { send(message: { k?: string }, to?: string): void };
  };
  const send = transport.send.bind(transport);
  let lost = false;
  transport.send = (message, to) => {
    if (lost || message.k !== "chain") send(message, to);
    else lost = true;
  };
  return () => lost;
}

const finds = (host: unknown) =>
  act(() =>
    (
      host as {
        fair: { coordinator: { incident(notice: object): void } };
      }
    ).fair.coordinator.incident({ seat: 1, reason: REASON }),
  );

it("방장: 문제를 찾아 멈춘 뒤 다시 시작한 게임에는 앞 게임의 부정 감지 상자가 없고, 채팅에는 남는다", async () => {
  const { getByRole, queryByRole } = open(null);
  fireEvent.click(getByRole("button", { name: "방 만들기" }));
  await until(() => minhwatuSession.host !== null, "방 만들기");
  const guest = new GuestRoom({
    kit: minhwatuRoomKit,
    transport: (net.current as MemoryNetwork).join("friend"),
    clock,
    name: "지호",
    token: null,
    testRandom: seededTestRandom("stopped-deal/guest"),
  } as never);
  other = guest;
  net.current?.reconnect("me");
  await until(
    () => queryByRole("button", { name: "시작하기" }) !== null,
    "친구가 앉음",
  );

  const lost = losesFirstDeck(guest);
  fireEvent.click(getByRole("button", { name: "시작하기" }));
  await until(lost, "나누는 중");
  finds(minhwatuSession.host);
  await until(
    () => queryByRole("button", { name: "시작하기" }) !== null,
    "멈춤",
  );

  fireEvent.click(getByRole("button", { name: "시작하기" }));
  await until(() => minhwatuSession.host?.match != null, "다시 시작");
  expect(useFairBar.getState().fair).toBe(true);
  expect([alarm(), chat()]).toEqual([undefined, 1]);
});

it("참가자: 방장이 문제를 찾아 멈춘 뒤 다시 시작한 게임에는 앞 게임의 부정 감지 상자가 없고, 채팅에는 남는다", async () => {
  const host = new HostRoom({
    kit: minhwatuRoomKit,
    transport: (net.current as MemoryNetwork).join("host"),
    clock,
    hostName: "방장",
    rules: RULES,
    bot: minhwatuBotFor(1),
    botLevel: 1,
    fair: { group: "r255" },
    testRandom: seededTestRandom("stopped-deal/host"),
  } as never);
  other = host;
  const { getByRole } = open("stoppeddeal00001");
  fireEvent.click(getByRole("button", { name: "들어가기" }));
  await until(() => minhwatuSession.guest !== null, "방에 들어가기");
  net.current?.reconnect("me");
  await until(() => minhwatuSession.guest?.seat != null, "자리");

  const lost = losesFirstDeck(host);
  const stopped = host.start().catch((error: Error) => error.message);
  await until(lost, "나누는 중");
  finds(host);
  expect(await stopped).toBe("첫 판을 나누다 멈췄어요.");
  await until(() => chat() === 1, "부정 감지");

  await act(() => host.start());
  await until(() => minhwatuSession.guest?.match != null, "다시 시작");
  expect(useFairBar.getState().fair).toBe(true);
  expect([alarm(), chat()]).toEqual([undefined, 1]);
});
