// @vitest-environment node
/** 마이티 암호화방: 방장의 물음에 바로 답하지 못하는 정직한 참가자. 방장은 답이 올 때까지 기다린다 */
import { KEY_ASK_MS, KEY_WAIT_MS } from "@game/fair-play";
import { type Card, presetRules } from "@game/mighty-engine";
import { expect, it } from "vitest";

import { playUntil, settleDevices, setup, until } from "./fair-room-fixture";
import type { GuestRoom } from "./guest-room";
import type { HostRoom } from "./host-room";
import { opensPlayed } from "./late-peer-link-fixture";
import { losesToOne } from "./unopened-round-fixture";

/** 이 씨앗의 셋째 턴: 첫 참가자가 점수를 따고, 마지막 카드는 둘째 참가자가 낸다 */
const SEED = "c";
const FRIEND_WINS = 2;

/** 주공인 방장이 이것을 정할 차례가 될 때까지 둔다 */
const untilHost = (
  host: HostRoom,
  guests: GuestRoom[],
  kind: "friend" | "kill",
) =>
  playUntil(host, guests, () => host.match?.current().decision?.kind === kind);

it("프렌드가 턴의 마지막 카드를 여는 값을 받지 못했으면, 방장에게 다시 청해 받은 뒤 프렌드라고 답한다", async () => {
  const { host, guests, incidents, clock } = await setup(
    presetRules("gyeonggi5"),
    2,
    undefined,
    undefined,
    SEED,
  );
  const [friend, last] = guests as [GuestRoom, GuestRoom];
  await host.start();
  await until(() => guests.every((g) => g.match !== null));
  const card = friend.match?.current().hand[0] as Card;
  const now = () => {
    const view = host.match?.current();
    return {
      turn: view?.trickIndex,
      played: view?.trick?.plays.length,
      revealed: view?.friendRevealed,
    };
  };
  await untilHost(host, guests, "friend");
  host.match?.submit({ type: "friend", friend: { kind: "card", card } });
  const lost = losesToOne(
    last as never,
    ["host", "g0"],
    "g0",
    (m) => opensPlayed(m) && now().turn === FRIEND_WINS,
  );

  await playUntil(host, guests, () => lost.count() === 1);
  await settleDevices(host, guests);
  expect(now()).toEqual({ turn: FRIEND_WINS, played: 4, revealed: false });
  clock.advance(KEY_ASK_MS);
  await until(() => now().turn !== FRIEND_WINS || incidents.length > 0);
  // 턴을 이긴 프렌드가 다음 카드를 내기 전이다
  expect(now()).toEqual({ turn: FRIEND_WINS + 1, played: 0, revealed: true });
  expect(incidents).toEqual([]);
});

it("죽이기 물음을 받을 참가자가 끊겨 20초 뒤에 돌아와도, 그 카드를 가졌다고 답해 죽이기가 이루어진다", async () => {
  const { net, host, guests, incidents, clock } = await setup(
    presetRules("standard6"),
    1,
  );
  const [guest] = guests as [GuestRoom];
  await host.start();
  await until(() => guest.match !== null);
  const card = guest.match?.current().hand[0] as Card;
  const { transport } = host as unknown as {
    transport: { send(message: { k?: string }, to?: string): void };
  };
  const send = transport.send.bind(transport);
  let asked = false;
  transport.send = (message, to) => {
    if (message.k === "query" && !asked) {
      asked = true;
      net.disconnect("g0");
    }
    send(message, to);
  };

  await untilHost(host, guests, "kill");
  host.match?.submit({ type: "kill", card });
  await until(() => asked);
  await settleDevices(host, guests);
  clock.advance(KEY_WAIT_MS + KEY_ASK_MS);
  await settleDevices(host, guests);
  // 답이 없다고 그 카드가 없는 것으로 치지 않는다
  expect(host.match?.current()).toMatchObject({
    phase: "kill",
    killFailed: [],
  });
  net.reconnect("g0");
  await until(
    () => host.match?.current().phase !== "kill" || incidents.length > 0,
  );
  expect(incidents).toEqual([]);
  expect(host.match?.current().dead).toEqual([guest.seat]);
});
