// @vitest-environment node
/** 마이티 암호화방: 방장의 물음에 바로 답하지 못하는 정직한 참가자. 방장은 답이 올 때까지 기다린다 */
import { KEY_ASK_MS, KEY_WAIT_MS } from "@game/fair-play";
import { type Card, presetRules } from "@game/mighty-engine";
import { expect, it } from "vitest";

import {
  type Cheat,
  hostBidsTop,
  playRounds,
  settleDevices,
  setup,
  until,
} from "./fair-room-fixture";
import type { GuestRoom } from "./guest-room";
import { opensPlayed } from "./late-peer-link-fixture";
import { losesToOne } from "./unopened-round-fixture";

/** 이 씨앗의 셋째 턴: 첫 참가자가 점수를 따고, 마지막 카드는 둘째 참가자가 낸다 */
const SEED = "c";
const FRIEND_WINS = 2;

it("프렌드가 턴의 마지막 카드를 여는 값을 받지 못했으면, 방장에게 다시 청해 받은 뒤 프렌드라고 답한다", async () => {
  const room = await setup(
    presetRules("gyeonggi5"),
    2,
    undefined,
    undefined,
    SEED,
  );
  const { host, guests, incidents, clock } = room;
  const [friend, last] = guests as [GuestRoom, GuestRoom];
  await host.start();
  await until(() => guests.every((g) => g.match !== null));
  const card = friend.match?.current().hand[0] as Card;
  const turn = () => host.match?.current().trickIndex;
  const lost = losesToOne(
    last as never,
    ["host", "g0"],
    "g0",
    (m) => opensPlayed(m) && turn() === FRIEND_WINS,
  );
  const callsFriend: Cheat = (view, key) =>
    hostBidsTop(view, key) ??
    (key === "host" && view.decision?.kind === "friend"
      ? { type: "friend", friend: { kind: "card", card } }
      : null);

  const playing = playRounds(host, guests, 1, incidents, callsFriend);
  await until(() => lost.count() === 1);
  await settleDevices(host, guests);
  const revealed = () => host.match?.current().friendRevealed;
  expect(revealed()).toBe(false);
  clock.advance(KEY_ASK_MS);
  await until(() => revealed() === true || incidents.length > 0);
  await playing;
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
  const kills: Cheat = (view, key) =>
    hostBidsTop(view, key) ??
    (key === "host" && view.decision?.kind === "kill"
      ? { type: "kill", card }
      : null);

  void playRounds(host, guests, 1, incidents, kills);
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
