// @vitest-environment jsdom
/**
 * 방 화면: 일반방에서 새로고침한 참가자가 그 전에 한 행동을 탭에서 되살려 게임 끝까지 확인한다.
 * 방(`HostRoom`·`GuestRoom`)은 진짜고, 망과 시계만 시험의 것이다
 */
import { ManualClock, realClock } from "@game/fair-play";
import { omokBotFor } from "@game/omok-ai";
import { STANDARD_RULES } from "@game/omok-engine";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { loadAuditHistory } from "@/net/audit-history";
import { useFairBar } from "@/net/fair-bar";
import { UNSEEN } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import { roomRandom } from "@/net/room-random-fixture";
import { endRoomSession } from "@/net/room-session";
import { MemoryNetwork } from "@/net/transport";
import { omokKit } from "@/omok/kit";
import { omokOnline } from "@/omok/online";
import { omokSession } from "@/omok/session";
import { useOmok } from "@/omok/store";

import { RoomScreen } from "./RoomScreen";

const tab = vi.hoisted(() => ({
  net: null as MemoryNetwork | null,
  opened: 0,
}));
vi.mock("@/net/session", async (original) => ({
  ...(await original<typeof import("@/net/session")>()),
  openTransport: async () => {
    const id = `guest${++tab.opened}`;
    const transport = tab.net?.join(id);
    // 실제 망처럼 방이 듣기 시작한 뒤에 이어진다(`enter`가 잇는다)
    tab.net?.disconnect(id, "none");
    return transport;
  },
}));

const RULES = { ...STANDARD_RULES, winsToFinish: 1 };

async function until(condition: () => boolean, what: string): Promise<void> {
  const start = Date.now();
  while (!condition()) {
    if (Date.now() - start > 50_000)
      throw new Error(`기다리다 시간이 지났다: ${what}`);
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  }
}

afterEach(() => {
  endRoomSession(omokSession);
  cleanup();
  vi.restoreAllMocks();
});

/** 이 화면으로 방에 들어가기를 청한다 */
async function knock(net: MemoryNetwork) {
  const screen = render(
    <RoomScreen
      game={omokOnline}
      rules={RULES}
      roomFromUrl="reloaded00000001"
      onBack={() => {}}
      onPlaying={() => {}}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "들어가기" }));
  await until(() => omokSession.guest !== null, "방에 들어가기");
  net.reconnect(`guest${tab.opened}`);
  return screen;
}

/** 방에 들어가 자리를 받는다 */
async function enter(net: MemoryNetwork) {
  await knock(net);
  await until(() => omokSession.guest?.seat != null, "자리");
}

/** 이 화면이 참가자로 들어온 방에서 첫 게임을 시작한다 */
async function started() {
  sessionStorage.clear();
  localStorage.clear();
  tab.opened = 0;
  // jsdom에 없다(대기실 채팅이 부른다)
  Element.prototype.scrollTo = () => {};
  const clock = new ManualClock();
  vi.spyOn(realClock, "now").mockImplementation(() => clock.now());
  vi.spyOn(realClock, "after").mockImplementation((ms, fn) =>
    clock.after(ms, fn),
  );
  const net = new MemoryNetwork();
  tab.net = net;
  const bot = omokBotFor(1);
  const host = new HostRoom({
    kit: omokKit,
    transport: net.join("host"),
    clock,
    hostName: "방장",
    rules: RULES,
    bot,
    botLevel: 1,
    testRandom: roomRandom("room-reloaded").host,
  });
  await enter(net);
  await host.start();
  await until(() => omokSession.guest?.match != null, "첫 화면");
  return { net, host, bot };
}

/** 이 화면을 닫는다(새로고침의 앞쪽 반) */
function closeTab(net: MemoryNetwork) {
  net.disconnect(`guest${tab.opened}`);
  endRoomSession(omokSession);
  useOmok.getState().leave();
  cleanup();
}

it("일반방에서 둔 뒤 새로고침해도 게임 끝 확인에 문제가 없다", async () => {
  const { net, host, bot } = await started();
  const guestMoved = () => host.match?.actionLog().some((e) => e.seat === 1);
  await until(() => {
    for (const { match } of [host, omokSession.guest ?? host]) {
      const view = match?.current();
      if (view?.decision) match?.submit(bot.decide(view, { seed: 1 }));
    }
    return guestMoved() === true;
  }, "내 수");

  closeTab(net);
  await enter(net);
  await until(() => omokSession.guest?.match != null, "이어진 화면");

  host.match?.submit({ type: "resign" });
  await host.finish();
  await until(() => loadAuditHistory().length > 0, "게임 끝 검증");
  expect(loadAuditHistory()).toMatchObject([{ ok: true, failures: [] }]);
  expect(loadAuditHistory()[0]).not.toHaveProperty("unchecked");
});

it("게임을 하다 새로고침했는데 자리가 없으면, 까닭과 함께 그 게임을 확인하지 못했다고 보인다", async () => {
  const { net, host } = await started();
  closeTab(net);
  // 방장이 이 자리를 잃었고, 앞 게임의 끝도 남기지 못했다
  const { guests, lostTokens } = host as unknown as {
    guests: Map<number, { token: string }>;
    lostTokens: Set<string>;
  };
  for (const { token } of guests.values()) lostTokens.add(token);
  guests.clear();

  const screen = await knock(net);
  const shown = () => screen.container.textContent ?? "";
  await until(() => shown().includes("이미 시작한 방이에요."), "거절");
  expect(shown()).toContain(UNSEEN);
  expect(loadAuditHistory()).toMatchObject([{ ok: true, unchecked: UNSEEN }]);

  // 다음 게임에 다시 앉으면 앞 게임의 결과를 새 판에 남기지 않는다
  host.match?.submit({ type: "resign" });
  await host.finish();
  void host.rematch().catch(() => {});
  await until(() => omokSession.guest?.match != null, "다음 게임");
  expect(useFairBar.getState().unchecked).toBeNull();
});
