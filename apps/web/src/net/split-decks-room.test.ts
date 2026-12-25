// @vitest-environment node
import { expect, it } from "vitest";

import { settleDevices, until } from "./fair-room-fixture";
import { TRICK_TABLES, type TrickTable } from "./trick-room-fixture";

interface Sent {
  k?: string;
  stage?: string;
  deck?: string[];
}
type Transport = { send(message: Sent, to?: string): void };

const PEERS = ["host", "g0", "g1"];

it.each([
  { who: "방장", sender: 0 },
  { who: "참가자", sender: 1 },
])(
  "$who 한 명이 섞은 덱이 사람마다 다르면 다르다고 알리고, 정직한 두 사람은 짚지 않는다",
  async ({ sender }) => {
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
    void room.host.start();
    await until(() => room.incidents.length > 0);
    await settleDevices(room.host, room.guests);
    const named = room.incidents.map(({ seat }) => seat);
    expect(named.filter((seat) => seat !== null && seat !== sender)).toEqual(
      [],
    );
    expect(room.incidents).toContainEqual(
      expect.objectContaining({
        reason: "섞은 덱이 사람마다 달라요.",
        seat: null,
      }),
    );
  },
);
