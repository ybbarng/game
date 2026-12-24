// @vitest-environment jsdom
/** 방 화면에서 앞 게임이 무효라는 띠. 방(`HostRoom`·`GuestRoom`)은 진짜고, 망과 시계만 시험의 것이다 */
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
import { forgesOneSnapshot } from "@/net/unopened-round-fixture";
import { omokKit } from "@/omok/kit";
import { omokOnline } from "@/omok/online";
import { omokSession } from "@/omok/session";

import { BoardOnlineAlerts } from "./OnlineAlerts";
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

/** 참가자가 방 화면으로 들어온 방. 띠는 판 화면처럼 `BoardOnlineAlerts`가 그린다 */
async function openRoom() {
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
    <>
      <RoomScreen
        game={omokOnline}
        rules={RULES}
        roomFromUrl="invalidbefore001"
        onBack={() => {}}
        onPlaying={() => {}}
      />
      <BoardOnlineAlerts
        invalid={null}
        reconnecting={false}
        hostLeft={false}
        onExit={() => {}}
      />
    </>,
  );
  fireEvent.click(screen.getByRole("button", { name: "들어가기" }));
  await until(() => omokSession.guest !== null, "방에 들어가기");
  net.current?.reconnect("guest");
  await until(() => omokSession.guest?.seat != null, "자리");
  let games = 0;
  return {
    /** 게임 하나를 시작해 방장이 기권한다. `spoil`이면 첫 화면이나 끝 화면이 진짜 진행과 다르다 */
    async play(spoil?: "first" | "last") {
      const before = omokSession.guest?.match;
      const spoils = () => {
        forgesOneSnapshot(host as never, (view, events) => ({
          view: { ...view, forgedMark: games },
          events,
        }));
      };
      if (spoil === "first") spoils();
      await (games === 0 ? host.start() : host.rematch());
      await until(() => {
        const match = omokSession.guest?.match;
        return match != null && match !== before;
      }, "첫 화면");
      if (spoil === "last") spoils();
      host.match?.submit({ type: "resign" });
      games++;
      await until(() => loadAuditHistory().length === games, "게임 끝 검증");
    },
    /** 한 판 더를 시작한 뒤의 띠 */
    async rematchBanner() {
      const before = omokSession.guest?.match;
      await host.rematch();
      await until(() => {
        const match = omokSession.guest?.match;
        return match != null && match !== before;
      }, "새 게임의 첫 화면");
      return document.querySelector("[data-invalid-before] [role=alert]")
        ?.textContent;
    },
  };
}

const FIRST_SPOILED =
  "⚠ 공정성 검증 실패 — 앞 게임은 무효예요 (나: 게임 중 받은 1번째 화면이 기록과 맞지 않아요.)";
const LAST_SPOILED =
  "⚠ 공정성 검증 실패 — 앞 게임은 무효예요 (나: 다시 계산한 결과가 내가 본 화면과 달라요.)";

it("무효인 게임 뒤에 한 판 더를 하면 앞 게임이 무효라고 알린다", async () => {
  const room = await openRoom();
  await room.play("first");
  expect(await room.rematchBanner()).toBe(FIRST_SPOILED);
});

it("두 게임이 연달아 무효면 가장 최근 것만 알리고, 검증 기록에는 둘 다 남는다", async () => {
  const room = await openRoom();
  await room.play("first");
  await room.play("last");
  expect(await room.rematchBanner()).toBe(LAST_SPOILED);
  expect(loadAuditHistory().map((r) => r.ok)).toEqual([false, false]);
});

it("새 게임이 문제없이 끝나도 앞 게임이 무효라는 띠는 남는다", async () => {
  const room = await openRoom();
  await room.play("first");
  await room.play();
  expect(loadAuditHistory().map((r) => r.ok)).toEqual([true, false]);
  expect(await room.rematchBanner()).toBe(FIRST_SPOILED);
});
