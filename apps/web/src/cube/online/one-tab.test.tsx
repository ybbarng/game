// @vitest-environment jsdom
/** 큐브 대결: 방 하나는 한 탭에서만 연다. 방(`CubeRoom`)은 진짜고, 망·시계·방 잡기만 시험의 것이다 */
import { levelText } from "@game/cube-ai";
import { type CubeMove, invertMoves, parseMoves } from "@game/cube-engine";
import { ManualClock, realClock } from "@game/fair-play";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useSettings } from "@/game/settings";
import { DelayNet, runUntil } from "@/net/race/race-fixture";
import { HOLD_WAIT_MS, holdRoom, type RoomHold } from "@/net/room-hold";
import { memoryLocks } from "@/net/room-hold-fixture";
import { MemoryNetwork } from "@/net/transport";
import { CubeOnlineApp } from "./CubeOnlineApp";
import type { Scrambler } from "./race-game";
import { CubeRoom } from "./room";
import { guestSeat, hostSeatStore, isLatestHost } from "./seat";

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
const waits = () =>
  vi.mocked(realClock.after).mock.calls.filter(([ms]) => ms === HOLD_WAIT_MS)
    .length;

/** 화면을 열고, 방이나 자리를 기다리는 시간이 다 지나 이름 화면으로 간다 */
async function openAndGiveUp() {
  const before = waits();
  const screen = render(<CubeOnlineApp />);
  await until(() => waits() > before, "기다리기");
  // 잡을 수 있는 것이면 여기서 잡는다
  await settle();
  clock.advance(HOLD_WAIT_MS);
  await until(() => phase() === "name", "이름 화면");
  return screen;
}

/** 이 화면에 어떻게 들어왔는가 */
function arrivedBy(type: NavigationTimingType) {
  vi.mocked(performance.getEntriesByType).mockReturnValue([
    { type } as unknown as PerformanceEntry,
  ]);
}

describe("큐브 대결 방 화면", () => {
  it("다른 탭이 연 방은 열지 않고 이름 화면으로 가며, 남긴 것을 고치지 않는다", async () => {
    await openedBefore();
    const kept = roomEntries();
    await openAndGiveUp();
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

  it.each([
    ["남기면 연 방으로 적어", false, ROOM],
    ["남기지 못하면 적지 않아, 새로 고칠 때 새 방을 만들게", true, null],
  ])("방 열쇠를 %s 둔다", async (_, full, hosting) => {
    const { hold } = await openedBefore();
    const setItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (
      this: Storage,
      name,
      value,
    ) {
      if (full && name.startsWith("cube.online.key."))
        throw new DOMException("가득 참", "QuotaExceededError");
      setItem.call(this, name, value);
    });
    hold.release();
    render(<CubeOnlineApp />);
    await until(() => phase() === "lobby", "대기실");
    expect(sessionStorage.getItem("cube.online.hosting")).toBe(hosting);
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

  it("나갔다가 뒤로 가기로 돌아오면 같은 방을 이어 연다", async () => {
    const { hold } = await openedBefore();
    hold.release();
    arrivedBy("back_forward");
    render(<CubeOnlineApp />);
    await until(() => phase() === "lobby", "대기실");
    expect(players()).toHaveLength(2);
  });

  it("나갔다가 새로 들어오면 나간 방을 새로고침해도 다시 열지 않는다", async () => {
    const { hold } = await openedBefore();
    hold.release();
    arrivedBy("navigate");
    const screen = render(<CubeOnlineApp />);
    await until(() => phase() === "name", "이름 화면");
    screen.unmount();
    arrivedBy("reload");
    render(<CubeOnlineApp />);
    await settle();
    expect(phase()).toBe("name");
  });
});

describe("큐브 대결 손님 화면", () => {
  beforeEach(() => {
    history.replaceState(null, "", `/cube/online?room=${ROOM}`);
  });
  afterEach(() => {
    history.replaceState(null, "", "/");
  });

  /** 새로고침 전 페이지가 자리를 쓰며 남겼다. 자리는 아직 잡고 있다 */
  async function seatedBefore() {
    const seat = guestSeat(ROOM);
    const hold = (await holdRoom(seat.name)) as RoomHold;
    const store = seat.store(hold);
    store.set("match", "{}");
    sessionStorage.setItem("cube.online.joined", ROOM);
    return { name: seat.name, hold, store };
  }

  it("새로고침하면 같은 자리로 들어간다", async () => {
    const { name, hold } = await seatedBefore();
    render(<CubeOnlineApp />);
    await until(() => phase() === "connecting", "기다리기");
    hold.release();
    await until(() => phase() === "room", "방");
    expect(guestSeat(ROOM).name).toBe(name);
  });

  const IN_OTHER_TAB = "이 자리는 다른 탭에서 쓰고 있어요.";

  it("다른 탭이 쓰는 자리에는 들어가지 않고, 까닭을 알린 이름 화면에서 새 손님으로 들어간다", async () => {
    const { name } = await seatedBefore();
    const kept = roomEntries();
    const screen = await openAndGiveUp();
    expect(roomEntries()).toEqual(kept);
    screen.getByText(IN_OTHER_TAB);
    fireEvent.click(screen.getByRole("button", { name: "들어가기" }));
    await until(() => phase() === "room", "방");
    expect(screen.queryByText(IN_OTHER_TAB)).toBeNull();
    expect(guestSeat(ROOM).name).not.toBe(name);
    // 앞 자리의 것이 새 자리에 섞이지 않는다
    expect(sessionStorage.getItem(`cube.online.match.${ROOM}`)).toBeNull();
  });

  it("자리를 쓰던 다른 탭이 닫힌 뒤 새로고침하면 제 자리로 들어간다", async () => {
    const { name, hold } = await seatedBefore();
    const screen = await openAndGiveUp();
    screen.unmount();
    hold.release();
    render(<CubeOnlineApp />);
    await until(() => phase() === "room", "방");
    expect(guestSeat(ROOM).name).toBe(name);
  });

  it("이름 화면에 있는 사이 다른 탭이 닫혔으면 「들어가기」로 제 자리에 들어간다", async () => {
    const { name, hold } = await seatedBefore();
    const screen = await openAndGiveUp();
    hold.release();
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "들어가기" }));
    await until(() => phase() === "room", "방");
    expect(guestSeat(ROOM).name).toBe(name);
  });

  it("이름 화면에 있는 사이 다른 탭이 더 나아가고 닫혔으면 「들어가기」로 새 손님이 된다", async () => {
    const { name, hold, store } = await seatedBefore();
    const mine = Object.entries({ ...sessionStorage });
    const screen = await openAndGiveUp();
    store.set("match", '{"rounds":[]}');
    hold.release();
    for (const [key, value] of mine) sessionStorage.setItem(key, value);
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "들어가기" }));
    await until(() => phase() === "room", "방");
    expect(guestSeat(ROOM).name).not.toBe(name);
  });

  it("다른 탭에서 더 나아간 자리에는 그 탭이 닫힌 뒤에도 들어가지 않는다", async () => {
    const { hold, store } = await seatedBefore();
    const mine = Object.entries({ ...sessionStorage });
    store.set("match", '{"rounds":[]}');
    hold.release();
    for (const [key, value] of mine) sessionStorage.setItem(key, value);
    const screen = render(<CubeOnlineApp />);
    await until(
      () => sessionStorage.getItem("cube.online.joined") === null,
      "들어간 방 표시 지우기",
    );
    await until(() => phase() === "name", "이름 화면");
    expect(screen.queryByText(IN_OTHER_TAB)).toBeNull();
  });

  it("이 탭의 번호를 남기지 못해도 새로고침하면 제 자리로 들어간다", async () => {
    const { name, hold, store } = await seatedBefore();
    const full = fullFor("match", "no");
    store.set("match", '{"rounds":[]}');
    full.mockRestore();
    hold.release();
    render(<CubeOnlineApp />);
    await until(() => phase() === "room", "방");
    expect(guestSeat(ROOM).name).toBe(name);
  });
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
