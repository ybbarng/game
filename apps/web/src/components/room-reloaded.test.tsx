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
import { failedText, HOST_LEFT_UNREAD } from "@/net/audit-text";
import { cryptoIdle } from "@/net/crypto-idle-fixture";
import { useFairBar } from "@/net/fair-bar";
import { OTHER_GAME_ROOM, START_UNHEARD, UNSEEN } from "@/net/guest-room";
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

/** 복기를 남기는 IndexedDB는 jsdom에 없다 */
const archived = vi.hoisted(() => vi.fn<(target: { key: string }) => void>());
vi.mock("@/review/recorder", async (original) => ({
  ...(await original<typeof import("@/review/recorder")>()),
  saveGuestArchive: archived,
}));

const RULES = { ...STANDARD_RULES, winsToFinish: 1 };

async function until(condition: () => boolean, what: string): Promise<void> {
  const start = Date.now();
  while (!condition()) {
    if (Date.now() - start > 50_000)
      throw new Error(`기다리다 시간이 지났다: ${what}`);
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    await act(cryptoIdle);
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
  return { net, host, bot, clock };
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

/** 방장이 이 자리를 잃었고, 앞 게임의 끝도 남기지 못했다 */
function loseSeats(host: object) {
  const { guests, lostTokens } = host as {
    guests: Map<number, { token: string }>;
    lostTokens: Set<string>;
  };
  for (const { token } of guests.values()) lostTokens.add(token);
  guests.clear();
}

/** 방에 들어가려다 자리가 없다는 말을 들은 화면의 글 */
async function refusedText(net: MemoryNetwork) {
  const { container } = await knock(net);
  const shown = () => container.textContent ?? "";
  await until(() => shown().includes("이미 시작한 방이에요."), "거절");
  return shown();
}

/** 방장과 이어지지 않은 채 다시 잇기를 그만둔다 */
async function loseHost(net: MemoryNetwork, clock: ManualClock) {
  net.disconnect("host");
  await until(() => useOmok.getState().reconnecting, "끊김");
  await until(() => {
    if (useOmok.getState().hostLeft) return true;
    clock.advance(1_000);
    return false;
  }, "방장 나감");
  net.reconnect("host");
}

it("방장이 끝을 공개하지 않은 게임은, 방에 들어가지 못할 때마다 실패로 보이고 기록에는 한 번만 남는다", async () => {
  const { net, host, clock } = await started();
  await loseHost(net, clock);
  closeTab(net);
  loseSeats(host);
  const failure = `나: ${HOST_LEFT_UNREAD}`;

  expect(await refusedText(net)).toContain(failedText("하던", failure));
  closeTab(net);
  expect(await refusedText(net)).toContain(failedText("하던", failure));
  expect(loadAuditHistory()).toMatchObject([
    { ok: false, failures: [failure] },
  ]);
});

/** 이제부터 탭 저장소에 새 칸을 만들거나 있던 칸을 늘릴 수 없다 */
function fillStorage() {
  const setItem = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (
    this: Storage,
    key,
    value,
  ) {
    const before = this.getItem(key)?.length ?? 0;
    if (this === sessionStorage && value.length > before)
      throw new DOMException("가득 참", "QuotaExceededError");
    setItem.call(this, key, value);
  });
}

it("탭 저장소가 꽉 찼어도, 방에 들어가지 못하면 알린 실패를 다시 보인다", async () => {
  const { net, host, clock } = await started();
  fillStorage();
  await loseHost(net, clock);
  closeTab(net);
  loseSeats(host);
  const failure = failedText("하던", `나: ${HOST_LEFT_UNREAD}`);
  expect(await refusedText(net)).toContain(failure);
});

it("탭 저장소가 꽉 찬 채 방장이 돌아와 끝까지 마친 게임은 문제없이 확인한다", async () => {
  const { net, host, clock } = await started();
  fillStorage();
  await loseHost(net, clock);
  closeTab(net);
  await enter(net);
  await until(() => omokSession.guest?.match != null, "이어진 화면");
  host.match?.submit({ type: "resign" });
  await host.finish();
  await until(() => loadAuditHistory()[0]?.ok === true, "게임 끝 검증");
  expect(loadAuditHistory()[0]).not.toHaveProperty("unchecked");
});

it("다른 게임의 방이 되어 있어 「다시 연결」을 눌러도 같은 실패가 보인다", async () => {
  const { net, host, clock } = await started();
  await loseHost(net, clock);
  closeTab(net);
  const lobby = host.lobby.bind(host);
  Object.assign(host, { lobby: () => ({ ...lobby(), game: "hearts" }) });
  const failure = failedText("하던", `나: ${HOST_LEFT_UNREAD}`);

  const { container, findByRole } = await knock(net);
  const shown = () => container.textContent ?? "";
  await until(() => shown().includes(OTHER_GAME_ROOM), "다른 게임");
  expect(shown()).toContain(failure);

  const { opened } = tab;
  fireEvent.click(await findByRole("button", { name: "다시 연결" }));
  await until(() => tab.opened > opened, "다시 연결");
  await until(() => omokSession.guest !== null, "다시 들어가기");
  expect(shown()).not.toContain(failure);
  net.reconnect(`guest${tab.opened}`);
  await until(() => shown().includes(OTHER_GAME_ROOM), "다시 다른 게임");
  expect(shown()).toContain(failure);
  expect(loadAuditHistory()).toHaveLength(1);
});

it("둘째 게임을 하다 새로고침해도 복기, 내 기록, 검증 기록을 둘째 게임의 것으로 남긴다", async () => {
  const { net, host, clock } = await started();
  const room = "reloaded00000001:2";
  const attach = vi.spyOn(omokOnline, "attach");
  host.match?.submit({ type: "resign" });
  await host.finish();
  await until(() => loadAuditHistory().length > 0, "첫 게임 검증");
  void host.rematch().catch(() => {});
  await until(() => omokSession.guest?.startFacts?.gameNo === 2, "둘째 시작");
  await until(() => omokSession.guest?.match != null, "둘째 게임");
  closeTab(net);
  (host as unknown as { gameNo: number }).gameNo = 1;
  archived.mockClear();
  await enter(net);
  await until(() => omokSession.guest?.match != null, "이어진 화면");
  expect(attach.mock.lastCall?.[1].stats?.key).toBe(`online:${room}`);

  // 방장이 나간 것으로 봤다가 돌아오면 그 실패를 거둔다
  await loseHost(net, clock);
  expect(loadAuditHistory()[0]).toMatchObject({ room, ok: false });
  await until(() => !useOmok.getState().hostLeft, "방장 돌아옴");
  expect(loadAuditHistory()).toHaveLength(1);

  host.match?.submit({ type: "resign" });
  await host.finish();
  await until(() => loadAuditHistory().length > 1, "둘째 게임 검증");
  expect(loadAuditHistory()[0]).toMatchObject({ room, ok: true });
  expect(archived.mock.calls.map(([target]) => target.key)).toEqual([
    `online:${room}`,
  ]);
});

it("앞서 있던 방의 실패를 이 방의 것으로 보이지 않는다", async () => {
  const { net, host } = await started();
  closeTab(net);
  sessionStorage.clear();
  host.close();
  useOmok.setState({ invalid: "나: 앞 방에서 찾은 문제예요." });
  await knock(net);
  expect(useOmok.getState().invalid).toBeNull();
});

it("어느 게임을 확인하지 못했는지 모르면, 화면에만 보이고 기록에는 남기지 않는다", async () => {
  const { net, host } = await started();
  closeTab(net);
  loseSeats(host);
  const key = "mighty-room-reloaded00000001";
  const { startFacts: _, ...seat } = JSON.parse(
    sessionStorage.getItem(key) ?? "{}",
  );
  sessionStorage.setItem(key, JSON.stringify(seat));
  expect(await refusedText(net)).toContain(START_UNHEARD);
  expect(loadAuditHistory()).toEqual([]);
});

it("게임을 하다 새로고침했는데 자리가 없으면, 까닭과 함께 그 게임을 확인하지 못했다고 보인다", async () => {
  const { net, host } = await started();
  closeTab(net);
  loseSeats(host);
  expect(await refusedText(net)).toContain(UNSEEN);
  expect(loadAuditHistory()).toMatchObject([{ ok: true, unchecked: UNSEEN }]);

  // 다음 게임에 다시 앉으면 앞 게임의 결과를 새 판에 남기지 않는다
  host.match?.submit({ type: "resign" });
  await host.finish();
  void host.rematch().catch(() => {});
  await until(() => omokSession.guest?.match != null, "다음 게임");
  expect(useFairBar.getState().unchecked).toBeNull();
});
