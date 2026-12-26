// @vitest-environment node
/** 바로 쓸 수 없어 맡아 둔 참가자의 말은 차례가 오면 쓰고, 그사이 연결이 끊겼다 이어져도 방은 이어진다 */
import { expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";

import { startPairRoom } from "./late-peer-link-fixture";

/** 첫째 참가자(`g0`)의 방 안쪽 */
interface Inside {
  hostId: string | null;
  rematching: Promise<void> | null;
  heldFromHost: Map<string, unknown[]>;
  peers: Set<string>;
  seatOfPeer(peerId: string): number | null;
  onFair(message: unknown, seat: number, relayed?: boolean): void;
}

/** 둘째 참가자(2번 자리)가 카드를 받았다고 알리는 말. 방이 스스로 보내는 것과 갈리게 본 카드를 달리 적는다 */
const OWN = { t: "fp", k: "ready", deal: 64, from: 2, shown: [47] };
const isOwn = (message: unknown) =>
  JSON.stringify(message) === JSON.stringify(OWN);

type Room = Awaited<ReturnType<typeof startPairRoom>>;

/** 첫째 참가자가 돌아온 둘째 참가자를 알아보면 둘째가 `LATER`를 한 번 보내고, 첫째가 그것을 둘째 자리의 말로 쓴다 */
async function saysLater(room: Room, inside: Inside): Promise<void> {
  let used = false;
  const onFair = inside.onFair.bind(inside);
  inside.onFair = (message, seat, relayed = false) => {
    used ||= seat === 2 && JSON.stringify(message) === JSON.stringify(LATER);
    onFair(message, seat, relayed);
  };
  await until(() => inside.seatOfPeer("g1-again") === 2, "새 연결의 자리");
  room.guests[1]?.transport.send(LATER, "g0");
  await until(() => used, "참가자의 말을 씀");
}

/** 방을 열고, 첫째 참가자가 `OWN`을 어느 자리의 말로 썼는지 모은다 */
async function openRoom() {
  const room = await startPairRoom();
  const inside = room.guests[0] as unknown as Inside;
  const used: number[] = [];
  const onFair = inside.onFair.bind(inside);
  inside.onFair = (message, seat, relayed = false) => {
    if (isOwn(message)) used.push(seat);
    onFair(message, seat, relayed);
  };
  return { room, net: room.net, inside, used };
}

it("방장과 끊긴 사이 온 참가자의 말은 방장과 다시 이어진 뒤 그 참가자의 것으로 쓴다", async () => {
  const { room, net, inside, used } = await openRoom();
  net.keepUnlinked("host", "g0");
  net.noticeUnlinked("host", "g0");
  await until(() => inside.hostId === null, "방장과 끊김");
  room.reloadSecond();
  await until(() => inside.peers.has("g1-again"), "새 연결");
  room.guests[1]?.transport.send(OWN, "g0");
  await until(() => inside.heldFromHost.has("g1-again"), "맡아 둠");
  expect(used).toEqual([]);

  net.link("host", "g0");
  await until(() => used.length > 0, "맡아 둔 말을 씀");
  expect(used).toEqual([2]);
  await room.expectGoesOn();
});

it("앞 게임을 확인하는 사이 참가자의 연결이 끊겼다 이어져도 그 참가자의 말을 쓰고 방이 이어진다", async () => {
  const { room, net, inside, used } = await openRoom();
  let checked = () => {};
  inside.rematching = new Promise((resolve) => {
    checked = resolve;
  });
  let heard = false;
  room.guests[0]?.transport.onMessage((message) => {
    heard ||= isOwn(message);
  });
  room.guests[1]?.transport.send(OWN, "g0");
  await until(() => heard, "말이 닿음");
  const linked = () => room.host.lobby().seats[2]?.connected;
  net.disconnect("g1");
  await until(() => linked() === false, "끊김");
  net.reconnect("g1");
  await until(() => linked() === true, "다시 이어짐");
  expect(used).toEqual([]);

  inside.rematching = null;
  checked();
  await until(() => used.length > 0, "기다린 말을 씀");
  expect(used).toEqual([2]);
  await room.expectGoesOn();
});

/** 앞서 이어졌던 연결이 말을 남기고 떠난다. `kept`가 참이 된 뒤에 떠난다 */
async function visits(
  room: Room,
  id: string,
  message: unknown,
  kept = () => true,
) {
  const { net } = room;
  const seen: string[] = [];
  const { transport } = room.guests[0] as NonNullable<Room["guests"][0]>;
  transport.onMessage((m, from) => {
    if (from === id && JSON.stringify(m) === JSON.stringify(message))
      seen.push("받음");
  });
  transport.onPeerLeave((from) => {
    if (from === id) seen.push("떠남");
  });
  net.certificates.set(id, "other");
  const other = net.join(id);
  other.onPeerJoin((to) => {
    if (to === "g0") other.send(message, to);
  });
  await until(() => seen.includes("받음") && kept(), "남긴 말");
  other.leave();
  await until(() => seen.includes("떠남"), "다른 기기가 떠남");
  net.certificates.delete(id);
}

/** 다른 기기의 말 뒤에 참가자가 스스로 보내는 말 */
const LATER = { ...OWN, shown: [46] };

it("방장과 끊긴 사이 다른 기기가 남긴 말은 뒤에 온 참가자의 것으로 쓰지 않는다", async () => {
  const { room, net, inside, used } = await openRoom();
  net.keepUnlinked("host", "g0");
  net.noticeUnlinked("host", "g0");
  await until(() => inside.hostId === null, "방장과 끊김");
  const held = () => inside.heldFromHost.has("g1-again");
  await visits(room, "g1-again", OWN, held);
  expect(held()).toBe(false);
  room.reloadSecond();

  net.link("host", "g0");
  await saysLater(room, inside);
  expect(used).toEqual([]);
  await room.expectGoesOn();
});

it("앞 게임을 확인하는 사이 다른 기기가 남긴 말은 뒤에 온 참가자의 것으로 쓰지 않는다", async () => {
  const { room, inside, used } = await openRoom();
  let checked = () => {};
  inside.rematching = new Promise((resolve) => {
    checked = resolve;
  });
  await visits(room, "g1-again", OWN);
  room.reloadSecond();
  await until(
    () => room.host.lobby().seats[2]?.peerId === "g1-again",
    "새 연결의 자리",
  );

  inside.rematching = null;
  checked();
  await saysLater(room, inside);
  expect(used).toEqual([]);
  await room.expectGoesOn();
});

it("앞 게임을 확인하는 사이 다른 기기가 남긴 말은 확인이 끝난 뒤에 온 참가자의 것으로도 쓰지 않는다", async () => {
  const { room, inside, used } = await openRoom();
  let checked = () => {};
  const rematching = new Promise<void>((resolve) => {
    checked = resolve;
  });
  inside.rematching = rematching;
  await visits(room, "g1-again", OWN);
  inside.rematching = null;
  checked();
  // 확인이 끝나기를 기다리던 말을 모두 처리하고 나서 참가자가 온다.
  await rematching;
  await new Promise((resolve) => setTimeout(resolve, 0));
  room.reloadSecond();

  await saysLater(room, inside);
  expect(used).toEqual([]);
  await room.expectGoesOn();
});

it("방장이 끊긴 사이 다른 기기가 남긴 말은 돌아온 방장의 말로 쓰지 않는다", async () => {
  const { room, net, inside } = await openRoom();
  const texts: string[] = [];
  room.guests[0]?.on("chat", ({ text }: { text: string }) => texts.push(text));
  // 방장이 다시 이어지게 한다.
  const { peers, down } = net as unknown as {
    peers: Map<string, unknown>;
    down: Set<string>;
  };
  const host = peers.get("host");
  net.disconnect("host");
  await until(() => inside.hostId === null, "방장과 끊김");
  down.delete("host");
  await visits(room, "host", {
    t: "chat",
    message: { id: "x1", seat: 0, name: "방장", text: "다른 기기의 말" },
  });
  peers.set("host", host);
  down.add("host");
  net.reconnect("host");
  await until(() => inside.hostId === "host", "방장과 다시 이어짐");

  room.host.chat("돌아왔어요");
  await until(() => texts.includes("돌아왔어요"), "방장의 말");
  expect(texts).toEqual(["돌아왔어요"]);
  await room.expectGoesOn();
});
