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
import { cryptoIdle } from "@/net/crypto-idle-fixture";
import { useFairBar } from "@/net/fair-bar";
import { holdReveal, resultOf } from "@/net/fold-start-fixture";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import { useRematch } from "@/net/rematch-store";
import { roomRandom } from "@/net/room-random-fixture";
import { endRoomSession } from "@/net/room-session";
import { MemoryNetwork } from "@/net/transport";
import { forgeHostViews } from "@/net/unopened-round-fixture";
import { omokKit } from "@/omok/kit";
import { omokOnline } from "@/omok/online";
import { omokSession } from "@/omok/session";
import { useOmok } from "@/omok/store";
import { loadStats } from "@/stats/records";

import { guestPlaces } from "./omok-place-fixture";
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
    await act(cryptoIdle);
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

/** 방장이 연 오목 방의 대기실에 이 화면으로 앉는다. `spoil`은 들어가기 전에 방장 기기를 고친다 */
async function sit(spoil: (host: HostRoom<never>) => void = () => {}) {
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
  // 초대 링크로 들어온다(방장 지문이 주소에 있다)
  window.history.replaceState(null, "", `/?k=${await host.fingerprint()}`);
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
  return { host, screen };
}

/** 이 화면으로 들어가 대국을 시작한다 */
async function play(spoil?: (host: HostRoom<never>) => void) {
  const { host } = await sit(spoil);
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

describe("방 화면: 대기실에서 방장과 끊기면", () => {
  it("자리가 없다는 말을 들은 뒤 다시 앉으면, 다시 연결하는 중이라는 알림 없이 대기실로 돌아온다", async () => {
    const network = net.current as MemoryNetwork;
    const { host, screen } = await sit();
    network.disconnect("guest");
    await until(() => host.lobby().seats[1]?.kind !== "guest", "빈자리");
    expect(screen.queryByText(/다시 연결하는 중/)).not.toBeNull();
    const other = new GuestRoom({
      kit: omokKit,
      transport: network.join("other"),
      clock,
      name: "다른 친구",
      token: null,
      testRandom: roomRandom("host-back").guest(1),
    });
    await until(() => other.seat !== null, "다른 친구");
    network.reconnect("guest");
    await until(() => screen.queryByText(/자리가 다 찼거나/) !== null, "거절");

    other.leave();
    await until(() => host.lobby().seats[1]?.kind !== "guest", "빈자리");
    network.disconnect("guest");
    network.reconnect("guest");
    await until(() => screen.queryByText(/자리가 다 찼거나/) === null, "앉음");
    expect(screen.queryByText(/다시 연결하는 중/)).toBeNull();
    expect(useRematch.getState().role).toBe("guest");
  });

  it.each([
    { what: "부르는 방장이면 다시 앉을 수 있다고 알린다", again: true },
    { what: "부르지 않는 예전 방장이면 알리지 않는다", again: false },
  ])("첫 게임에 함께하지 못했을 때, 다음 게임에 $what", async ({ again }) => {
    const { host, screen } = await sit();
    const { transport } = host as unknown as {
      transport: { send(message: object, to: string): void };
    };
    transport.send({ t: "full", ...(again ? { again } : {}) }, "guest");
    await until(() => screen.queryByText(/자리가 다 찼거나/) !== null, "거절");
    expect(screen.queryByText(/다시 앉을 수 있어요/) !== null).toBe(again);
    host.close();
    await until(
      () => screen.queryByText(/다시 앉을 수 있어요/) === null,
      "안내를 내림",
    );
  });

  it("내 인터넷이 끊긴 것이면 방장이 나갔다고 하지 않는다", async () => {
    const { screen } = await sit();
    window.dispatchEvent(new Event("offline"));
    await loseHost();
    expect(screen.queryByText("방장이 방을 나갔어요.")).toBeNull();
    screen.getByText("내 연결이 끊긴 뒤 방장과 다시 이어지지 않았어요.");
  });
});

describe("방 화면: 게임을 마친 뒤 한 판 더를 준비하는 방장이 내보내면", () => {
  const verdict = () => useOmok.getState().notice;

  /** 한 판을 마치고 확인한 결과를 본 화면 */
  async function finished() {
    const host = await play();
    await finish(host);
    await until(() => verdict() !== null, "게임 끝 검증");
    return host;
  }

  it("끊긴 사이였어도, 돌아오면 앞 게임 결과와 함께 내보냈다고 알린다", async () => {
    const network = net.current as MemoryNetwork;
    const host = await finished();
    const before = verdict();
    network.disconnect("guest");
    await until(() => host.lobby().seats[1]?.connected === false, "끊김");
    const again = resultOf(host.rematch());
    await until(() => host.match === null, "준비");
    host.kick(1);
    await again;
    network.reconnect("guest");
    await until(() => useRematch.getState().role === "kicked", "내보냄");
    clock.advance(60_000);
    expect(useOmok.getState()).toMatchObject({
      hostLeft: false,
      reconnecting: false,
      notice: before,
    });
  });

  it("이어져 있었으면, 새 게임을 준비하며 지운 앞 게임 결과를 되살린다", async () => {
    const host = await finished();
    const before = verdict();
    const reveal = holdReveal(omokSession.guest as never);
    const again = resultOf(host.rematch());
    await until(reveal.sent, "새 게임의 시작");
    expect(verdict()).toBeNull();
    host.kick(1);
    await again;
    await until(() => useRematch.getState().role === "kicked", "내보냄");
    expect(verdict()).toEqual(before);
  });

  it("자리를 잃었다가 그다음 한 판 더에 다시 앉으면, 앞 게임 결과를 지우고 새 대국을 연다", async () => {
    const network = net.current as MemoryNetwork;
    const host = await finished();
    network.disconnect("guest");
    await until(() => host.lobby().seats[1]?.connected === false, "끊김");
    const alone = resultOf(host.rematch());
    await until(() => host.match === null, "준비");
    host.kick(1);
    await alone;
    // 내보낸 것이 아니라 다른 친구가 그 자리에 앉아 한 게임을 한 방이다
    (host as unknown as { kickedTokens: Set<string> }).kickedTokens.clear();
    const other = new GuestRoom({
      kit: omokKit,
      transport: network.join("other"),
      clock,
      name: "다른 친구",
      token: null,
      testRandom: roomRandom("host-back").guest(1),
    });
    await until(() => other.seat !== null, "다른 친구");
    expect(await resultOf(host.rematch())).toBe("시작");
    network.reconnect("guest");
    await until(() => useRematch.getState().role === "left", "자리를 잃음");
    const last = omokSession.guest?.match;
    host.abandon();
    other.leave();
    const again = resultOf(host.rematch());
    await until(() => useRematch.getState().role === "guest", "다시 앉음");
    expect(verdict()).toBeNull();
    expect(await again).toBe("시작");
    await until(() => {
      const match = omokSession.guest?.match;
      return match != null && match !== last;
    }, "새 대국");
    expect(useOmok.getState()).toMatchObject({
      host: omokSession.guest?.match,
      hostLeft: false,
      reconnecting: false,
      invalid: null,
      notice: null,
    });
  });

  const ALARM = {
    seat: 0,
    reason: "섞기 증명이 맞지 않아요.",
    own: true,
    halted: true,
  };

  /** 새 게임의 시작을 듣고 알림을 본 화면. 방장은 이 참가자의 답을 기다린다 */
  async function alarmed() {
    const host = await finished();
    const before = verdict();
    const reveal = holdReveal(omokSession.guest as never);
    const again = resultOf(host.rematch());
    await until(reveal.sent, "새 게임의 시작");
    useFairBar.setState({ incident: ALARM });
    return { host, before, again };
  }

  /** 단추 옆 까닭은 하나고, 앞 게임 결과와 새 게임에서 본 알림이 함께 남았다 */
  const expectSeatLost = (role: string, before: string | null) => {
    expect(useRematch.getState().role).toBe(role);
    expect(useOmok.getState()).toMatchObject({
      hostLeft: false,
      reconnecting: false,
      notice: before,
    });
    expect(useFairBar.getState().incident).toEqual(ALARM);
  };

  it.each([
    { how: "내보낸", kind: "kicked", role: "kicked" },
    { how: "두고 시작한", kind: "full", role: "left" },
  ])(
    "이어진 채 $how 친구의 화면에는 새 게임에서 본 알림이 남는다",
    async ({ kind, role }) => {
      const { host, before, again } = await alarmed();
      const { transport } = host as unknown as {
        transport: { send(message: object, to: string): void };
      };
      transport.send({ t: kind }, "guest");
      await until(() => useRematch.getState().role === role, "자리를 잃음");
      expectSeatLost(role, before);
      host.close();
      await again;
    },
  );

  it.each([
    { what: "검증 실패", invalid: "기록이 화면과 달라요.", unchecked: null },
    { what: "확인하지 못함", invalid: null, unchecked: "시작을 못 들었어요." },
  ])(
    "새 게임의 결과($what)를 이미 봤으면 앞 게임 결과로 되돌리지 않는다",
    async ({ invalid, unchecked }) => {
      const { host, again } = await alarmed();
      useOmok.setState({ invalid, notice: "새 게임의 결과예요." });
      useFairBar.setState({ unchecked });
      host.kick(1);
      await again;
      await until(() => useRematch.getState().role === "kicked", "내보냄");
      expect(useOmok.getState()).toMatchObject({
        invalid,
        notice: "새 게임의 결과예요.",
      });
      expect(useFairBar.getState()).toMatchObject({
        unchecked,
        incident: ALARM,
      });
    },
  );

  it.each([
    { how: "내보낸", role: "kicked" },
    { how: "두고 시작한", role: "left" },
  ])("60초가 지나 돌아와도 $how 까닭만 보인다", async ({ role }) => {
    const network = net.current as MemoryNetwork;
    const { host, before, again } = await alarmed();
    network.disconnect("guest");
    await until(() => host.lobby().seats[1]?.connected === false, "끊김");
    host.kick(1);
    await again;
    if (role === "left") {
      // 내보낸 것이 아니라 다른 친구가 그 자리에 앉은 방이다
      (host as unknown as { kickedTokens: Set<string> }).kickedTokens.clear();
      const other = new GuestRoom({
        kit: omokKit,
        transport: network.join("other"),
        clock,
        name: "다른 친구",
        token: null,
        testRandom: roomRandom("host-back").guest(1),
      });
      await until(() => other.seat !== null, "다른 친구");
    }
    await until(() => {
      if (useOmok.getState().hostLeft) return true;
      clock.advance(1_000);
      return false;
    }, "방장이 나간 것으로 봄");
    network.reconnect("guest");
    await until(() => useRematch.getState().role === role, "자리를 잃음");
    clock.advance(60_000);
    expectSeatLost(role, before);
  });
});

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

    const mine = omokSession.guest?.match;
    if (!host.match || !mine) throw new Error("대국이 없다");
    await guestPlaces(host.match, mine, until);
    await finish(host);
    await until(() => loadAuditHistory().length > 0, "게임 끝 검증");
    expect(loadAuditHistory()).toMatchObject([{ ok: true, failures: [] }]);
    expect(invalid()).toBeNull();
    expect(loadStats().games).toHaveLength(1);
  });

  it("시작하지 못한 횟수도 거두고, 게임이 끝나면 다시 보인다", async () => {
    const host = await play();
    // 첫 판을 나누다 두 번 접은 방이다(접는 것은 카드 게임뿐이고, 알리는 길은 모든 게임이 같다)
    if (omokSession.guest) omokSession.guest.folds = [{}, {}];
    const folds = () => useFairBar.getState().folds;
    await loseHost();
    expect(folds()).toBe("이 게임 전에 2번 시작하지 못했어요.");

    await hostReturns();
    expect(folds()).toBeNull();

    await finish(host);
    await until(() => folds() !== null, "게임 끝 검증");
    expect(folds()).toBe("이 게임 전에 2번 시작하지 못했어요.");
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
