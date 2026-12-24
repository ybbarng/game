// @vitest-environment jsdom
/** 방 화면: 앞 게임이 무효라는 표시는 새 게임의 결과가 나와도 남는다. 방(`HostRoom`·`GuestRoom`)은 진짜고, 망과 시계만 시험의 것이다 */
import { ManualClock, realClock } from "@game/fair-play";
import { omokBotFor } from "@game/omok-ai";
import { STANDARD_RULES } from "@game/omok-engine";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { loadAuditHistory } from "@/net/audit-history";
import { useFairBar } from "@/net/fair-bar";
import { HostRoom } from "@/net/host-room";
import { roomRandom } from "@/net/room-random-fixture";
import { endRoomSession } from "@/net/room-session";
import { MemoryNetwork } from "@/net/transport";
import { omokKit } from "@/omok/kit";
import { omokOnline } from "@/omok/online";
import { omokSession } from "@/omok/session";

import { RoomScreen } from "./RoomScreen";

const net = vi.hoisted(() => ({ current: null as MemoryNetwork | null }));
vi.mock("@/net/session", async (original) => ({
  ...(await original<typeof import("@/net/session")>()),
  openTransport: async () => {
    const transport = net.current?.join("guest");
    // 실제 망처럼 방이 듣기 시작한 뒤에 이어진다
    net.current?.disconnect("guest", "none");
    return transport;
  },
}));

const RULES = { ...STANDARD_RULES, winsToFinish: 1 };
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
  endRoomSession(omokSession);
  cleanup();
  useFairBar.getState().reset();
  vi.restoreAllMocks();
});

it("새 게임이 문제없이 끝나도 앞 게임이 무효라는 표시는 남는다", async () => {
  const host = new HostRoom({
    kit: omokKit,
    transport: (net.current as MemoryNetwork).join("host"),
    clock,
    hostName: "방장",
    rules: RULES,
    bot: omokBotFor(1),
    botLevel: 1,
    testRandom: roomRandom("invalid-before").host,
  });
  const screen = render(
    <RoomScreen
      game={omokOnline}
      rules={RULES}
      roomFromUrl="invalidbefore001"
      onBack={() => {}}
      onPlaying={() => {}}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "들어가기" }));
  await until(() => omokSession.guest !== null, "방에 들어가기");
  net.current?.reconnect("guest");
  await until(() => omokSession.guest?.seat != null, "자리");
  await host.start();
  await until(() => omokSession.guest?.match != null, "첫 화면");
  const problem = "나: 방장이 끝나지 않은 게임을 두고 새 게임을 시작했어요.";
  useFairBar.setState({ invalidBefore: problem });

  host.match?.submit({ type: "resign" });
  await until(() => loadAuditHistory().length > 0, "게임 끝 검증");
  expect(loadAuditHistory()).toMatchObject([{ ok: true, failures: [] }]);
  expect(useFairBar.getState().invalidBefore).toBe(problem);
});
