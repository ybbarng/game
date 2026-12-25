// @vitest-environment jsdom
/**
 * 방장의 결과 화면: 친구가 빠져 「한 판 더」가 시작되지 못하면 내보내고 이어 간다. 방(`HostRoom`·`GuestRoom`)과
 * 멘탈 포커는 진짜고, 망과 시계만 시험의 것이다
 */
import { ManualClock, prepareGroup, realClock } from "@game/fair-play";
import { seededTestRandom } from "@game/fair-play/test-random";
import { WINDOWS_RULES } from "@game/hearts-engine";
import { STANDARD_RULES } from "@game/minhwatu-engine";
import {
  act,
  cleanup,
  fireEvent,
  render,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { useSettings } from "@/game/settings";
import { heartsKit } from "@/hearts/kit";
import { heartsRoom } from "@/hearts/online";
import { heartsSession } from "@/hearts/session";
import { useHearts } from "@/hearts/store";
import { minhwatuRoomKit } from "@/minhwatu/fair-table";
import { minhwatuRoom } from "@/minhwatu/online";
import { minhwatuSession } from "@/minhwatu/session";
import { holdReveal } from "@/net/fold-start-fixture";
import { GuestRoom } from "@/net/guest-room";
import type { HostRoom } from "@/net/host-room";
import { useRematch } from "@/net/rematch-store";
import { roomRandom } from "@/net/room-random-fixture";
import { endRoomSession } from "@/net/room-session";
import { MemoryNetwork } from "@/net/transport";

import { FRIEND_NEEDED, SLOW_DEAL_MS } from "./RematchFriends";
import { type RoomGame, RoomScreen } from "./RoomScreen";
import { RoundEndButtons } from "./RoundEndButtons";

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

type AnyGame = RoomGame<never, never, never, never, never, never>;
type AnyGuest = GuestRoom<never, never, never, never, never, never>;

let clock: ManualClock;
let friends: AnyGuest[] = [];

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
  for (const friend of friends) friend.leave();
  friends = [];
  endRoomSession(heartsSession);
  endRoomSession(minhwatuSession);
  cleanup();
  useSettings.setState({ fairPlay: true });
  vi.restoreAllMocks();
});

const NAMES = ["지호", "서연"];

/** 이 화면이 연 방에서 친구들과 한 게임을 마친 결과 화면 */
async function finished(
  game: AnyGame,
  rules: object,
  kit: object,
  randoms: object[],
) {
  const network = net.current as MemoryNetwork;
  const { getByRole, queryByRole } = render(
    <>
      <RoomScreen
        game={game}
        rules={rules as never}
        roomFromUrl={null}
        onBack={() => {}}
        onPlaying={() => {}}
      />
      <section aria-label="결과">
        <RoundEndButtons onHome={() => {}} />
      </section>
    </>,
  );
  fireEvent.click(getByRole("button", { name: "방 만들기" }));
  await until(() => game.session.host !== null, "방 만들기");
  const host = game.session.host as NonNullable<typeof game.session.host>;
  network.reconnect("me");
  const audits: unknown[] = [];
  for (const [i, testRandom] of randoms.entries()) {
    const friend: AnyGuest = new GuestRoom({
      kit,
      transport: network.join(`friend${i}`),
      clock,
      name: NAMES[i],
      token: null,
      testRandom,
    } as never);
    friend.on("audit", (result) => audits.push(result));
    friends.push(friend);
    await until(() => friend.seat !== null, "친구가 앉음");
  }
  await until(
    () => queryByRole("button", { name: "시작하기" }) !== null,
    "시작 단추",
  );
  fireEvent.click(getByRole("button", { name: "시작하기" }));
  await until(() => friends.every((f) => f.match !== null), "첫 게임");
  act(() => host.abandon());
  await until(() => audits.length === friends.length, "첫 게임 검증");
  return { host, result: within(getByRole("region", { name: "결과" })) };
}

const kinds = (host: { lobby(): { seats: { kind: string }[] } }) =>
  host.lobby().seats.map((s) => s.kind);
const again = { name: "한 판 더" };
const kick = { name: /내보내기$/ };

/** 이 화면이 연 방에 친구가 새 탭으로 들어온다 */
function opensNewTab(kit: object, testRandom: object): AnyGuest {
  const friend: AnyGuest = new GuestRoom({
    kit,
    transport: (net.current as MemoryNetwork).join("new-tab"),
    clock,
    name: "지호",
    token: null,
    testRandom,
  } as never);
  friends.push(friend);
  return friend;
}

it("친구가 있어야 하는 게임: 탭을 닫은 친구를 내보내면 새 탭으로 들어온 친구와 한 판 더 한다", async () => {
  await prepareGroup("r255");
  const { host, result } = await finished(
    minhwatuRoom as never,
    { ...STANDARD_RULES, players: 2, rounds: 1 },
    minhwatuRoomKit,
    [seededTestRandom("rematch-new-tab/guest0")],
  );
  net.current?.disconnect("friend0");
  await until(() => host.lobby().seats[1]?.connected === false, "친구가 끊김");
  clock.advance(31_000);
  const button = () => result.getByRole("button", again) as HTMLButtonElement;
  fireEvent.click(button());
  await until(() => result.queryByRole("listitem") !== null, "친구 줄");
  expect(button().disabled).toBe(true);

  fireEvent.click(result.getByRole("button", { name: "지호 내보내기" }));
  expect(result.queryByText(/시작하지 못했어요/)).toBeNull();
  result.getByText(FRIEND_NEEDED);
  const friend = opensNewTab(
    minhwatuRoomKit,
    seededTestRandom("rematch-new-tab/again"),
  );
  await until(() => !button().disabled, "새 탭이 앉음");
  expect(result.queryByText(FRIEND_NEEDED)).toBeNull();
  fireEvent.click(button());
  await until(() => friend.match !== null, "함께 새 게임");
  expect(kinds(host)).toEqual(["host", "guest"]);
});

it("친구가 돌아오지 않으면 까닭이 단추 아래에만 나오고, 내보내면 컴퓨터와 시작한다", async () => {
  useSettings.setState({ fairPlay: false });
  const { host, result } = await finished(
    heartsRoom as never,
    WINDOWS_RULES,
    heartsKit,
    [roomRandom("rematch-alone").guest(0)],
  );
  net.current?.disconnect("friend0");
  await until(() => host.lobby().seats[1]?.connected === false, "친구가 끊김");
  clock.advance(31_000);
  fireEvent.click(result.getByRole("button", again));
  await until(
    () =>
      result.queryByText("지호가 돌아오지 않아 게임을 시작하지 못했어요.") !==
      null,
    "멈춘 까닭",
  );
  expect(useHearts.getState().notice).toBeNull();
  expect(result.getByRole("listitem").textContent).toBe(
    "지호연결 끊김내보내기",
  );

  fireEvent.click(result.getByRole("button", kick));
  expect(result.queryByRole("listitem")).toBeNull();
  // 끝난 게임의 점수표는 그 게임을 한 사람의 이름 그대로다
  expect(useHearts.getState().seatNames?.[1]).toBe("지호");
  fireEvent.click(result.getByRole("button", again));
  await until(() => host.match !== null, "컴퓨터와 새 게임");
  await until(
    () => useHearts.getState().seatNames?.[1] !== "지호",
    "새 게임의 이름",
  );
  expect(kinds(host)).toEqual(["host", "bot", "bot", "bot"]);
  expect(result.queryByText(/시작하지 못했어요/)).toBeNull();
});

/** 한 판 더의 시작을 들은 바로 뒤 친구가 끊긴 결과 화면. 친구가 보낸 비밀 값은 닿지 않았다 */
async function cutAtRematch() {
  useSettings.setState({ fairPlay: false });
  const room = await finished(heartsRoom as never, WINDOWS_RULES, heartsKit, [
    roomRandom("rematch-waits").guest(0),
  ]);
  const reveal = holdReveal(friends[0] as never);
  const rematch = vi.spyOn(room.host as unknown as HostRoom, "rematch");
  fireEvent.click(room.result.getByRole("button", again));
  await until(reveal.sent, "시작을 들음");
  net.current?.disconnect("friend0");
  reveal.send();
  await until(() => room.result.queryByRole("list") !== null, "친구 줄");
  return { ...room, ended: rematch.mock.results[0]?.value as Promise<unknown> };
}

it("한 판 더를 시작한 바로 뒤 친구가 끊기면 할 수 있는 일과 친구 줄을 바로 보이고, 돌아오면 함께 시작한다", async () => {
  const { host, result } = await cutAtRematch();
  result.getByText("지호가 돌아오지 않으면 내보내고 다시 시작할 수 있어요.");
  expect(result.getByRole("listitem").textContent).toBe(
    "지호연결 끊김내보내기",
  );
  act(() => clock.advance(SLOW_DEAL_MS));
  expect(result.getAllByRole("listitem")).toHaveLength(1);
  result.getByText("지호가 돌아오지 않으면 내보내고 다시 시작할 수 있어요.");

  net.current?.reconnect("friend0");
  await until(() => host.match !== null, "함께 새 게임");
  expect(kinds(host)).toEqual(["host", "guest", "bot", "bot"]);
  await until(() => result.queryByRole("list") === null, "친구 줄을 거둠");
});

it("한 판 더를 기다리다 나간 방의 시작 결과는 알리지 않는다", async () => {
  const { ended } = await cutAtRematch();
  act(() => endRoomSession(heartsSession));
  await expect(ended).rejects.toThrow("방을 닫아 게임을 시작하지 않았어요.");
  expect(useHearts.getState().notice).toBeNull();
});

it("첫 판을 나누다 한 친구가 끊기면, 내보내고 남은 친구와 다시 시작한다", async () => {
  // 제품에서는 방을 열 때(`openTransport`) 준비한다
  await prepareGroup("r255");
  const { host, result } = await finished(
    minhwatuRoom as never,
    { ...STANDARD_RULES, players: 3, rounds: 1 },
    minhwatuRoomKit,
    [0, 1].map((i) => seededTestRandom(`rematch-alone/guest${i}`)),
  );
  // 마지막 친구가 새 게임의 덱을 보내지 못한 채 끊긴다
  const { transport } = friends[1] as unknown as {
    transport: { send(message: { k?: string }, to?: string): void };
  };
  const send = transport.send.bind(transport);
  let lost = false;
  transport.send = (message, to) => {
    if (message.k === "chain") lost = true;
    else send(message, to);
  };
  fireEvent.click(result.getByRole("button", again));
  await until(() => lost, "나누는 중");
  net.current?.disconnect("friend1");
  await until(() => host.lobby().seats[2]?.connected === false, "친구가 끊김");
  expect(result.queryByRole("list")).toBeNull();
  act(() => clock.advance(SLOW_DEAL_MS));
  expect(result.getAllByRole("listitem").map((r) => r.textContent)).toEqual([
    "서연연결 끊김내보내기",
  ]);

  fireEvent.click(result.getByRole("button", kick));
  await until(() => !useRematch.getState().busy, "멈춤");
  result.getByText("서연을 내보내 게임을 시작하지 못했어요.");
  fireEvent.click(result.getByRole("button", again));
  await until(() => host.match !== null, "남은 친구와 새 게임");
  expect(kinds(host)).toEqual(["host", "guest", "bot"]);
});
