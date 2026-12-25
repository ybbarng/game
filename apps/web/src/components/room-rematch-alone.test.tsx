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
import { GuestRoom } from "@/net/guest-room";
import { useRematch } from "@/net/rematch-store";
import { roomRandom } from "@/net/room-random-fixture";
import { endRoomSession } from "@/net/room-session";
import { MemoryNetwork } from "@/net/transport";

import { SLOW_DEAL_MS } from "./RematchFriends";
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
const kick = { name: "내보내기" };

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
  fireEvent.click(result.getByRole("button", again));
  await until(() => host.match !== null, "컴퓨터와 새 게임");
  expect(kinds(host)).toEqual(["host", "bot", "bot", "bot"]);
  expect(result.queryByText(/시작하지 못했어요/)).toBeNull();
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
    "지호들어옴내보내기",
    "서연연결 끊김내보내기",
  ]);

  fireEvent.click(result.getAllByRole("button", kick)[1] as HTMLElement);
  await until(() => !useRematch.getState().busy, "멈춤");
  result.getByText("서연을 내보내 게임을 시작하지 못했어요.");
  fireEvent.click(result.getByRole("button", again));
  await until(() => host.match !== null, "남은 친구와 새 게임");
  expect(kinds(host)).toEqual(["host", "guest", "bot"]);
});
