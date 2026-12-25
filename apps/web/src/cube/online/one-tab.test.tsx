// @vitest-environment jsdom
/** 큐브 대결: 방 하나는 한 탭에서만 연다. 방(`CubeRoom`)은 진짜고, 망·시계·방 잡기만 시험의 것이다 */
import { levelText } from "@game/cube-ai";
import { type CubeMove, invertMoves, parseMoves } from "@game/cube-engine";
import { ManualClock, realClock } from "@game/fair-play";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useSettings } from "@/game/settings";
import { DelayNet, runUntil } from "@/net/race/race-fixture";
import { HOLD_WAIT_MS, holdRoom, type RoomHold } from "@/net/room-hold";
import { memoryLocks } from "@/net/room-hold-fixture";
import { MemoryNetwork } from "@/net/transport";
import { CubeOnlineApp } from "./CubeOnlineApp";
import type { Scrambler } from "./race-game";
import { CubeRoom } from "./room";
import { hostSeatStore, isLatestHost } from "./seat";

const ROOM = "one-tab-00000001";
const net = vi.hoisted(() => ({ current: null as MemoryNetwork | null }));
vi.mock("@/net/session", async (original) => ({
  ...(await original<typeof import("@/net/session")>()),
  isLocalNet: () => true,
}));
vi.mock("@/net/transport", async (original) => ({
  ...(await original<typeof import("@/net/transport")>()),
  joinBroadcast: () => net.current?.join("host"),
}));
// 웹 워커는 jsdom에 없다
vi.mock("../worker", () => ({
  pictureScrambleInWorker: vi.fn(),
  planInWorker: vi.fn(),
  scrambleInWorker: vi.fn(),
  warmUpScramble: vi.fn(),
}));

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
  sessionStorage.clear();
  localStorage.clear();
  // jsdom에 없다(대기실 채팅이 부른다)
  Element.prototype.scrollTo = () => {};
  clock = new ManualClock();
  vi.spyOn(realClock, "after").mockImplementation((ms, fn) =>
    clock.after(ms, fn),
  );
  vi.spyOn(performance, "getEntriesByType").mockReturnValue([
    { type: "reload" } as unknown as PerformanceEntry,
  ]);
  // jsdom에 없다
  Object.assign(navigator, { locks: memoryLocks() });
  net.current = new MemoryNetwork();
  useSettings.setState({ playerName: "영희" });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** 새로고침 전 페이지가 방을 열어 남긴다. 방은 아직 잡고 있다 */
async function openedBefore() {
  const hold = (await holdRoom(ROOM)) as RoomHold;
  const room = new CubeRoom({
    transport: new MemoryNetwork().join("before"),
    clock,
    isHost: true,
    name: "영희",
    seat: hostSeatStore(ROOM, hold),
    scrambler: vi.fn(),
  });
  room.addBot(levelText("casual"));
  sessionStorage.setItem("cube.online.hosting", ROOM);
  return { room, hold };
}

const roomEntries = () =>
  [sessionStorage, localStorage].flatMap((store) =>
    Object.entries({ ...store }).filter(([key]) => key.includes(ROOM)),
  );
const phase = () =>
  document
    .querySelector("[data-cube-online]")
    ?.getAttribute("data-cube-online");
const players = () => document.querySelectorAll("[data-cube-players] li");

describe("큐브 대결 방 화면", () => {
  it("다른 탭이 연 방은 열지 않고 이름 화면으로 가며, 남긴 것을 고치지 않는다", async () => {
    await openedBefore();
    const kept = roomEntries();
    render(<CubeOnlineApp />);
    await until(() => phase() === "connecting", "기다리기");
    clock.advance(HOLD_WAIT_MS);
    await until(() => phase() === "name", "이름 화면");
    expect(roomEntries()).toEqual(kept);
    expect(sessionStorage.getItem("cube.online.hosting")).toBeNull();
  });

  it("앞 페이지가 방을 놓으면 같은 방을 이어 연다", async () => {
    const { hold } = await openedBefore();
    render(<CubeOnlineApp />);
    await until(() => phase() === "connecting", "기다리기");
    hold.release();
    await until(() => phase() === "lobby", "대기실");
    expect(players()).toHaveLength(2);
  });

  it("다른 탭에서 더 나아간 방은 그 탭이 닫힌 뒤에도 열지 않는다", async () => {
    const { room, hold } = await openedBefore();
    const mine = Object.entries({ ...sessionStorage });
    room.addBot(levelText("casual"));
    hold.release();
    // 다른 탭에서 한 일은 이 탭에 남지 않는다
    for (const [key, value] of mine) sessionStorage.setItem(key, value);
    render(<CubeOnlineApp />);
    await until(() => phase() === "name", "이름 화면");
    await until(
      () => sessionStorage.getItem("cube.online.hosting") === null,
      "연 방 표시 지우기",
    );
    expect(phase()).toBe("name");
  });

  it("기다리다 화면을 떠나면 방을 열지 않고 놓는다", async () => {
    const { hold } = await openedBefore();
    const screen = render(<CubeOnlineApp />);
    await until(() => phase() === "connecting", "기다리기");
    const join = vi.spyOn(net.current as MemoryNetwork, "join");
    screen.unmount();
    hold.release();
    const next = (await holdRoom(ROOM)) as RoomHold;
    expect(next.lost).toBe(false);
    expect(join).not.toHaveBeenCalled();
  });
});

describe("방장이 탭에 남기는 것", () => {
  it("뒤로 가기 저장소에 들어가 방을 놓았으면 남긴 것을 고치지 않는다", () => {
    const hold = { lost: false };
    const store = hostSeatStore(ROOM, hold);
    store.set("match", "앞의 것");
    hold.lost = true;
    const kept = roomEntries();
    store.set("match", "뒤의 것");
    expect(roomEntries()).toEqual(kept);
  });

  /** 탭에 자리가 없어 이 이름의 것은 남기지 못한다 */
  function fullFor(...names: string[]) {
    const write = Storage.prototype.setItem;
    return vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (
      this: Storage,
      key,
      value,
    ) {
      if (names.some((name) => key.startsWith(`cube.online.${name}.`)))
        throw new DOMException("가득 참", "QuotaExceededError");
      write.call(this, key, value);
    });
  }

  const SCRAMBLE = "R U F";
  const solution = invertMoves(parseMoves(2, SCRAMBLE)) as CubeMove[];

  /** 컴퓨터가 든 판을 시작했는데 방장의 내 몫과 컴퓨터 몫을 남기지 못했다 */
  function racingUnsaved() {
    const race = new DelayNet(clock);
    const scrambler: Scrambler = (event) => ({
      event,
      text: SCRAMBLE,
      official: false,
    });
    const init = {
      clock,
      wall: () => clock.now() + 1_700_000_000_000,
      scrambler,
      settings: { n: 2, inspection: false, timeLimitSec: 60 } as const,
    };
    const open = (id: string) =>
      new CubeRoom({
        ...init,
        transport: race.join(id),
        isHost: true,
        name: "영희",
        seat: hostSeatStore(ROOM, { lost: false }),
      });
    const host = open("h");
    const guest = new CubeRoom({
      ...init,
      transport: race.join("g"),
      isHost: false,
      hostId: "h",
      name: "철수",
    });
    host.addBot(levelText("novice"));
    clock.advance(200);
    const full = fullFor("race", "bots");
    expect(host.startRound()).toBe(true);
    runUntil(clock, () =>
      [host, guest].every((r) => r.session()?.snapshot().phase === "race"),
    );
    expect(isLatestHost(ROOM)).toBe(false);
    /** 방장이 새로고침한다 */
    const reload = () => {
      host.dispose();
      race.disconnect("h");
      return open("h2");
    };
    return { host, guest, full, reload };
  }

  it("판 도중 자리가 나면 내 몫이 바뀌지 않았어도 다시 남긴다", () => {
    const { guest, full } = racingUnsaved();
    full.mockRestore();
    expect(guest.play(solution[0] as CubeMove).ok).toBe(true);
    clock.advance(200);
    expect(isLatestHost(ROOM)).toBe(true);
  });

  it("판 도중 내 몫과 컴퓨터 몫을 남기지 못했어도, 판이 끝나면 새로고침해 같은 방을 이어 간다", () => {
    const { host, guest, reload } = racingUnsaved();
    for (const room of [host, guest])
      for (const move of solution) expect(room.play(move).ok).toBe(true);
    runUntil(clock, () => host.rounds.length === 1);
    expect(isLatestHost(ROOM)).toBe(true);
    const back = reload();
    expect(back.me).toBe("h");
    expect(back.rounds.map((r) => r.result)).toEqual(
      host.rounds.map((r) => r.result),
    );
  });

  it("하나라도 남기지 못했으면 다시 남길 때까지 그 방을 이어 가지 않는다", () => {
    const store = hostSeatStore(ROOM, { lost: false });
    store.set("match", "첫 판");
    const full = fullFor("match");
    store.set("match", "둘째 판");
    store.set("race", "둘째 판의 내 몫");
    expect(isLatestHost(ROOM)).toBe(false);
    full.mockRestore();
    store.set("match", "둘째 판");
    expect(isLatestHost(ROOM)).toBe(true);
  });
});
