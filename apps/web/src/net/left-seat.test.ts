// @vitest-environment node
/** 연결이 끊겼다 이어진 참가자는 제자리로 돌아오고, 끊긴 줄 모르고 나가도 방장이 스스로 나간 것으로 안다 */
import { describe, expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";

import { PROVE_WAIT_MS } from "./host-room";
import { startPairRoom } from "./late-peer-link-fixture";
import { openRoom, random } from "./start-room-fixture";

type Room = Awaited<ReturnType<typeof startPairRoom>>;

/** 둘째 참가자의 자리. `dropped`가 있으면 끊긴 사람, 없이 `peerId`도 없으면 스스로 나간 사람이다 */
const seatOf = (room: Room) =>
  (
    room.host as unknown as {
      guests: Map<number, { peerId: string | null; dropped?: unknown }>;
    }
  ).guests.get(2);
const hasLeft = (room: Room) =>
  seatOf(room)?.peerId === null && !seatOf(room)?.dropped;

describe.each([
  ["방장만 끊긴 것을 알았을 때", "others"],
  ["아무도 끊긴 것을 모를 때", "none"],
] as const)("%s", (_when, noticed) => {
  it("다시 이어진 참가자가 제자리에서 이어 간다", async () => {
    const room = await startPairRoom();
    room.net.disconnect("g1", noticed);
    room.net.reconnect("g1");
    await until(() => seatOf(room)?.peerId === "g1", "자리로 돌아옴");
    await room.expectGoesOn();
  });

  it("다시 이어지자마자 나간 참가자를 스스로 나간 것으로 안다", async () => {
    const room = await startPairRoom();
    const guest = room.guests[1];
    guest?.transport.onPeerJoin((peerId) => {
      if (peerId === "host") guest.leave();
    });
    room.net.disconnect("g1", noticed);
    room.net.reconnect("g1");
    await until(() => hasLeft(room), "스스로 나감");
    expect(room.incidents).toEqual([]);
  });
});

it("연결이 바뀐 참가자가 제때 다시 들어오지 않으면 끊긴 사람으로 안다", async () => {
  const room = await startPairRoom();
  const lobbies: unknown[] = [];
  room.host.onLobby((lobby) => lobbies.push(lobby));
  const before = lobbies.length;
  // 새 연결만 이어지고 입장 요청은 오지 않는다.
  room.net.join("g1");
  await until(() => lobbies.length > before, "바뀐 연결");
  room.clock.advance(PROVE_WAIT_MS - 1);
  expect(seatOf(room)?.peerId).toBe("g1");
  room.clock.advance(1);
  expect(seatOf(room)).toMatchObject({
    peerId: null,
    dropped: expect.anything(),
  });
});

it("제때 다시 청한 참가자는 방장의 답이 늦어도 자리를 지킨다", async () => {
  const room = await startPairRoom();
  const host = room.host as unknown as {
    joinQueue: Promise<void>;
    waitingJoins: Map<string, unknown>;
  };
  // 앞서 온 다른 사람에게 답하는 데 오래 걸린다.
  let answered = () => {};
  const answering = new Promise<void>((resolve) => {
    answered = resolve;
  });
  host.joinQueue = host.joinQueue.then(() => answering);
  room.net.disconnect("g1", "none");
  room.net.reconnect("g1");
  await until(() => host.waitingJoins.has("g1"), "입장 요청");
  room.clock.advance(PROVE_WAIT_MS);
  expect(seatOf(room)?.peerId).toBe("g1");

  answered();
  await room.expectGoesOn();
});

it("시작을 준비하는 사이 환영을 받지 못해 다시 청한 사람은 한 자리에만 앉는다", async () => {
  const room = await openRoom();
  const host = room.host as unknown as {
    guests: Map<number, { peerId: string | null }>;
    seatComers(): Promise<void>;
    transport: { send(message: unknown, to?: string): void };
  };
  const send = host.transport.send.bind(host.transport);
  let lost = false;
  host.transport.send = (message, to) => {
    if (to === "b" && (message as { t: string }).t === "welcome" && !lost)
      lost = true;
    else send(message, to);
  };
  const guest = room.sit("b", { name: "영희", testRandom: random.guest(1) });
  await until(() => lost, "사라진 환영");
  let prepared = () => {};
  const preparing = new Promise<void>((resolve) => {
    prepared = resolve;
  });
  host.seatComers = () => preparing;
  const started = room.host.start();
  room.net.disconnect("b", "none");
  room.net.reconnect("b");
  await until(() => guest.seat !== null, "앉음");
  expect([...host.guests.values()].map((g) => g.peerId)).toEqual(["a", "b"]);

  prepared();
  await started;
  await until(() => guest.match !== null, "함께 시작");
});
