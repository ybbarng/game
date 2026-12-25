// @vitest-environment node
import { expect, it } from "vitest";

import { settleDevices, until } from "./fair-room-fixture";
import { resultOf } from "./fold-start-fixture";
import { TRICK_TABLES, type TrickTable } from "./trick-room-fixture";

interface Sent {
  k?: string;
  stage?: string;
  deck?: string[];
}
type Transport = { send(message: Sent, to?: string): void };

const PEERS = ["host", "g0", "g1"];
const SPLIT = { reason: "섞은 덱이 사람마다 달라요.", seat: null };

/** 셋이 하는 방에서 `sender`번 자리가 섞은 덱을 마지막 사람에게만 다르게 보낸다. 모두가 알린 것을 돌려준다 */
async function dealSplitDecks(sender: number) {
  const room = await (TRICK_TABLES[0] as TrickTable).open(2);
  const { transport } = [room.host, ...room.guests][sender] as unknown as {
    transport: Transport;
  };
  const send = transport.send.bind(transport);
  transport.send = (message, to) => {
    if (message.k !== "chain" || message.stage !== "shuffle")
      return send(message, to);
    const [first, second, ...rest] = message.deck as [string, string];
    const other = { ...message, deck: [second, first, ...rest] };
    for (const peer of to ? [to] : PEERS)
      if (peer !== PEERS[sender]) send(peer === "g1" ? other : message, peer);
  };
  void resultOf(room.host.start());
  await until(() => room.incidents.length > 0);
  await settleDevices(room.host, room.guests);
  return room.incidents.map(({ reason, seat }) => ({ reason, seat }));
}

it("방장이 섞은 덱이 사람마다 다르면 다르다고 알린다", async () => {
  expect(await dealSplitDecks(0)).toContainEqual(SPLIT);
});

it("참가자가 섞은 덱이 사람마다 다르면 다르다고 알리고, 정직한 두 사람은 짚지 않는다", async () => {
  const incidents = await dealSplitDecks(1);
  expect(incidents).toContainEqual(SPLIT);
  const honest = incidents.filter(({ seat }) => seat === 0 || seat === 2);
  expect(honest).toEqual([]);
});
