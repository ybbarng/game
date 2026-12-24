// @vitest-environment jsdom
/**
 * 방 화면: 방장이 끊겨 무효로 봤던 게임은 방장이 돌아오면 무효를 거둔다. 내 기록은 게임 끝 검증 결과로 정한다.
 * 방(`HostRoom`·`GuestRoom`)은 진짜고, 망과 시계만 시험의 것이다
 */
import { ManualClock, realClock } from "@game/fair-play";
import { omokBotFor } from "@game/omok-ai";
import { STANDARD_RULES } from "@game/omok-engine";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { loadAuditHistory } from "@/net/audit-history";
import { isHostLeftFailure } from "@/net/audit-text";
import { HostRoom } from "@/net/host-room";
import { roomRandom } from "@/net/room-random-fixture";
import { endRoomSession } from "@/net/room-session";
import { MemoryNetwork } from "@/net/transport";
import { forgeHostViews } from "@/net/unopened-round-fixture";
import { omokKit } from "@/omok/kit";
import { omokOnline } from "@/omok/online";
import { omokSession } from "@/omok/session";
import { useOmok } from "@/omok/store";
import { loadStats } from "@/stats/records";

import { RoomScreen } from "./RoomScreen";

const net = vi.hoisted(() => ({ current: null as MemoryNetwork | null }));
vi.mock("@/net/session", async (original) => ({
  ...(await original<typeof import("@/net/session")>()),
  openTransport: async () => {
    const transport = net.current?.join("guest");
    // 실제 망처럼 방이 듣기 시작한 뒤에 이어진다(`play`가 잇는다)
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
  vi.restoreAllMocks();
});

/** 방장이 연 오목 방에 이 화면으로 들어가 대국을 시작한다. `spoil`은 시작하기 전에 방장 기기를 고친다 */
async function play(spoil: (host: HostRoom<never>) => void = () => {}) {
  const host = new HostRoom({
    kit: omokKit,
    transport: (net.current as MemoryNetwork).join("host"),
    clock,
    hostName: "방장",
    rules: RULES,
    bot: omokBotFor(1),
    botLevel: 1,
    testRandom: roomRandom("host-back").host,
  });
  spoil(host as never);
  const screen = render(
    <RoomScreen
      game={omokOnline}
      rules={RULES}
      roomFromUrl="hostback00000001"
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
  return host;
}

const invalid = () => useOmok.getState().invalid;

/** 방장과 이어지지 않은 채 다시 잇기를 그만둘 때까지 간다 */
async function loseHost() {
  (net.current as MemoryNetwork).disconnect("guest");
  await until(() => useOmok.getState().reconnecting, "끊김");
  await until(() => {
    if (useOmok.getState().hostLeft) return true;
    clock.advance(1_000);
    return false;
  }, "방장 나감");
}

async function hostReturns() {
  (net.current as MemoryNetwork).reconnect("guest");
  await until(() => !useOmok.getState().hostLeft, "다시 이어짐");
}

/** 방장이 기권해 게임이 끝나고 끝 화면까지 간다 */
async function finish(host: Awaited<ReturnType<typeof play>>) {
  host.match?.submit({ type: "resign" });
  await until(
    () => useOmok.getState().view?.phase === "gameOver",
    "게임 끝 화면",
  );
}

describe("방 화면: 끊겼던 방장이 돌아오면", () => {
  it("무효를 거두고, 마친 게임을 내 기록에 넣는다", async () => {
    const host = await play();
    await loseHost();
    expect(isHostLeftFailure(invalid())).toBe(true);
    expect(loadAuditHistory()).toMatchObject([{ ok: false }]);

    await hostReturns();
    expect(invalid()).toBeNull();
    expect(loadAuditHistory()).toEqual([]);
    expect(loadStats().games).toEqual([]);

    await finish(host);
    await until(() => loadAuditHistory().length > 0, "게임 끝 검증");
    expect(loadAuditHistory()).toMatchObject([{ ok: true, failures: [] }]);
    expect(invalid()).toBeNull();
    expect(loadStats().games).toHaveLength(1);
  });

  it("다른 까닭의 무효는 그대로 두고, 마친 게임도 내 기록에 넣지 않는다", async () => {
    const host = await play((h) =>
      forgeHostViews(h as never, (view) => ({
        ...view,
        rules: { ...RULES, variant: "free" },
      })),
    );
    await until(() => invalid() !== null, "무효");
    const reason = invalid();
    expect(isHostLeftFailure(reason)).toBe(false);

    await loseHost();
    await hostReturns();
    expect(invalid()).toBe(reason);
    expect(loadAuditHistory()).toMatchObject([
      { ok: false, failures: [reason] },
    ]);

    await finish(host);
    expect(invalid()).toBe(reason);
    expect(loadStats().games).toEqual([]);
  });
});
