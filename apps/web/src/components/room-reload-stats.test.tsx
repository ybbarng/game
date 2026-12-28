// @vitest-environment jsdom
/**
 * 방 화면: 참가자가 게임 중에 새로고침해도 정직한 방에서 둔 판과 게임은 내 기록에 남는다. 새로고침은 화면 코드를 처음부터
 * 다시 불러와 흉내 낸다(탭 저장소는 그대로다). 방(`HostRoom`·`GuestRoom`)은 진짜고, 망과 시계만 시험의 것이다
 */
import { ManualClock } from "@game/fair-play";
import { omokBotFor } from "@game/omok-ai";
import { STANDARD_RULES } from "@game/omok-engine";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { loadAuditHistory } from "@/net/audit-history";
import { cryptoIdle } from "@/net/crypto-idle-fixture";
import { HostRoom } from "@/net/host-room";
import { roomRandom } from "@/net/room-random-fixture";
import { MemoryNetwork } from "@/net/transport";
import { omokKit } from "@/omok/kit";
import { loadStats } from "@/stats/records";

import { guestPlaces } from "./omok-place-fixture";

const net = vi.hoisted(() => ({
  current: null as MemoryNetwork | null,
  id: "",
}));
vi.mock("@/net/session", async (original) => ({
  ...(await original<typeof import("@/net/session")>()),
  openTransport: async () => {
    const transport = net.current?.join(net.id);
    // 실제 망처럼 방이 듣기 시작한 뒤에 이어진다(`enter`가 잇는다)
    net.current?.disconnect(net.id, "none");
    return transport;
  },
}));

const RULES = { ...STANDARD_RULES, winsToFinish: 2 };
let clock: ManualClock;
let page: Awaited<ReturnType<typeof openPage>>;
let pages = 0;

const network = () => net.current as MemoryNetwork;

async function until(condition: () => boolean, what: string): Promise<void> {
  const start = Date.now();
  while (!condition()) {
    if (Date.now() - start > 50_000)
      throw new Error(`기다리다 시간이 지났다: ${what}`);
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    await act(cryptoIdle);
  }
}

/** 화면 코드를 새로 불러온다(새로고침한 페이지) */
async function openPage() {
  vi.resetModules();
  const { realClock } = await import("@game/fair-play");
  vi.spyOn(realClock, "now").mockImplementation(() => clock.now());
  vi.spyOn(realClock, "after").mockImplementation((ms, fn) =>
    clock.after(ms, fn),
  );
  const { RoomScreen } = await import("./RoomScreen");
  const { omokOnline } = await import("@/omok/online");
  const { omokSession } = await import("@/omok/session");
  const { useOmok } = await import("@/omok/store");
  pages += 1;
  net.id = `guest${pages}`;
  const screen = render(
    <RoomScreen
      game={omokOnline}
      rules={RULES}
      roomFromUrl="reloadstats00001"
      onBack={() => {}}
      onPlaying={() => {}}
    />,
  );
  const { endRoomSession } = await import("@/net/room-session");
  return {
    screen,
    session: omokSession,
    store: useOmok,
    id: net.id,
    /** 「나가기」를 눌렀다 */
    leave: () => endRoomSession(omokSession),
  };
}

/** 「들어가기」를 누르고 방장과 이어질 때까지 간다 */
async function enter() {
  fireEvent.click(page.screen.getByRole("button", { name: "들어가기" }));
  await until(() => page.session.guest !== null, "방에 들어가기");
  network().reconnect(page.id);
  await until(() => page.session.guest?.seat != null, "자리");
}

async function reload(meanwhile = () => {}) {
  network().disconnect(page.id);
  page.session.guest?.leave();
  cleanup();
  meanwhile();
  page = await openPage();
  await enter();
  await until(() => page.session.guest?.match != null, "새로고침한 뒤 첫 화면");
}

const phase = () => page.store.getState().view?.phase;

beforeEach(async () => {
  localStorage.clear();
  sessionStorage.clear();
  // jsdom에 없다(대기실 채팅이 부른다)
  Element.prototype.scrollTo = () => {};
  clock = new ManualClock();
  net.current = new MemoryNetwork();
  pages = 0;
});

afterEach(() => {
  page.session.guest?.leave();
  cleanup();
  vi.restoreAllMocks();
});

/** 방장이 연 두 판 먼저 이기기 오목 방에서 대국을 시작한다 */
async function play() {
  const host = new HostRoom({
    kit: omokKit,
    transport: network().join("host"),
    clock,
    hostName: "방장",
    rules: RULES,
    bot: omokBotFor(1),
    botLevel: 1,
    testRandom: roomRandom("reload-stats").host,
  });
  page = await openPage();
  await enter();
  await host.start();
  await until(() => page.session.guest?.match != null, "첫 화면");
  return host;
}

/** 방장이 기권해 이번 판을 참가자가 이긴다 */
async function winRound(
  host: Awaited<ReturnType<typeof play>>,
  next: "roundEnd" | "gameOver",
) {
  expect(host.match?.submit({ type: "resign" }).ok).toBe(true);
  await until(() => phase() === next, next);
}

async function nextRound(host: Awaited<ReturnType<typeof play>>) {
  // 판이 끝나면 모두가 「다음 판」을 누른다
  expect(host.match?.submit({ type: "continue" }).ok).toBe(true);
  page.session.guest?.match?.submit({ type: "continue" });
  await until(() => phase() === "play", "다음 판");
}

/** 방장과 이어지지 않은 채 다시 잇기를 그만둘 때까지 간다 */
async function loseHost() {
  network().disconnect(page.id);
  await until(() => {
    if (page.store.getState().hostLeft) return true;
    clock.advance(1_000);
    return false;
  }, "방장 나감");
}

/** 방장이 두지 않은 수로 다섯 판을 끝낸 화면을 보내, 참가자가 그 게임을 담아 둔다 */
async function showEnd(host: Awaited<ReturnType<typeof play>>) {
  const { transport } = host as unknown as {
    transport: { send(message: unknown, to?: string): void };
  };
  const view = page.session.guest?.match?.current();
  const result = { kind: "resign", seat: 1 };
  for (const n of [1, 2, 3, 4, 5]) {
    const wins = [0, n];
    transport.send(
      {
        t: "snapshot",
        view: {
          ...view,
          roundNumber: n,
          phase: n === 5 ? "gameOver" : "roundEnd",
          decision: null,
          wins,
          result,
          moves: [1, 2, 3, 4, 5, 6, 7],
        },
        events: [
          ...(n > 1
            ? [{ type: "roundStarted", roundNumber: n, blackSeat: 0 }]
            : []),
          { type: "roundEnded", result, wins },
          ...(n === 5 ? [{ type: "gameEnded", wins }] : []),
        ],
      },
      page.id,
    );
  }
  await until(() => phase() === "gameOver", "끝난 화면");
}

it("확인하는 동안 방을 나가도 진 게임은 내 자리의 진 기록으로 남는다", async () => {
  const host = await play();
  /** 내 차례가 오면 기권한다 */
  const resign = async () => {
    const match = page.session.guest?.match;
    if (!host.match || !match) throw new Error("대국이 없다");
    if (host.match.current().decision?.kind === "place")
      host.match.submit({ type: "place", at: 0 });
    await until(() => match.current().decision?.kind === "place", "내 차례");
    expect(match.submit({ type: "resign" })).toMatchObject({ ok: true });
  };
  await resign();
  await until(() => phase() === "roundEnd", "첫 판 끝");
  await nextRound(host);
  // 끝 기록이 닿은 바로 뒤, 확인이 끝나기 전에 나간다
  page.session.guest?.transport.onMessage((message) => {
    if ((message as { t?: string }).t === "audit") page.leave();
  });
  await resign();
  await until(() => loadStats().games.length > 0, "내 기록");
  expect(page.session.guest).toBeNull();
  const { rounds, games } = loadStats();
  expect(rounds.map((r) => r.data)).toMatchObject([
    { outcome: "loss" },
    { outcome: "loss" },
  ]);
  expect(games).toMatchObject([{ with: ["방장"], data: { won: false } }]);
});

describe("방 화면: 게임 중에 새로고침한 참가자", () => {
  it("새로고침하기 전에 끝난 판까지 내 기록에 남는다", async () => {
    const host = await play();
    await winRound(host, "roundEnd");
    await nextRound(host);
    await reload();
    await winRound(host, "gameOver");
    await until(() => loadAuditHistory().length > 0, "게임 끝 검증");
    expect(loadAuditHistory()).toMatchObject([{ ok: true, failures: [] }]);
    expect(loadStats().rounds.map((r) => r.id.slice(-2))).toEqual([":1", ":2"]);
    expect(loadStats().games).toHaveLength(1);
  });

  it("새로고침하는 사이에 판과 게임이 끝나도 내 기록에 남는다", async () => {
    const host = await play();
    await winRound(host, "roundEnd");
    await nextRound(host);
    await reload(() => {
      expect(host.match?.submit({ type: "resign" }).ok).toBe(true);
    });
    await until(() => loadAuditHistory().length > 0, "게임 끝 검증");
    expect(loadAuditHistory()).toMatchObject([{ ok: true, failures: [] }]);
    const { rounds, games } = loadStats();
    expect(rounds.map((r) => r.id.slice(-2))).toEqual([":1", ":2"]);
    expect(games).toMatchObject([{ with: ["방장"], data: { won: true } }]);
  });

  it("방장이 나간 것으로 본 뒤 새로고침해 돌아와도, 마친 게임에 남은 실패 표시가 없다", async () => {
    const host = await play();
    await loseHost();
    expect(loadAuditHistory()).toMatchObject([{ ok: false }]);
    await reload();
    const mine = page.session.guest?.match;
    if (!host.match || !mine) throw new Error("대국이 없다");
    await guestPlaces(host.match, mine, until);
    await winRound(host, "roundEnd");
    await nextRound(host);
    await winRound(host, "gameOver");
    await until(() => loadStats().games.length > 0, "내 기록");
    expect(loadAuditHistory()).toMatchObject([{ ok: true, failures: [] }]);
    expect(loadStats().rounds).toHaveLength(2);
  });

  it("새로고침하기 전에 받은 화면이 진행과 달라도, 내 기록에는 검증한 기록으로 다시 계산한 값이 남는다", async () => {
    const host = await play();
    await showEnd(host);
    await reload();
    await winRound(host, "roundEnd");
    await nextRound(host);
    await winRound(host, "gameOver");
    await until(() => loadStats().games.length > 0, "내 기록");
    const { rounds, games } = loadStats();
    expect(rounds.map(({ data }) => data)).toMatchObject([
      { moves: 0 },
      { moves: 0 },
    ]);
    expect(games.map(({ data }) => data)).toMatchObject([{ rounds: 2 }]);
  });
});
