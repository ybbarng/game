// @vitest-environment node
import { ManualClock } from "@game/fair-play/clock";
import { heuristicBot } from "@game/mighty-ai";
import { presetRules } from "@game/mighty-engine";
import { expect, it } from "vitest";

import { mightyRoomKit } from "@/game/mighty-fair-table";

import { HostRoom } from "./host-room";
import { ONE_CERTIFICATE } from "./protocol";
import { MemoryNetwork, UNREADABLE } from "./transport";

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

it("방장은 참가자의 지문을 연결마다 한 번만 읽는다", async () => {
  const net = new MemoryNetwork();
  const transport = net.join("host");
  let reads = 0;
  transport.fingerprints = async () => {
    reads++;
    return UNREADABLE;
  };
  const host = new HostRoom({
    kit: mightyRoomKit,
    transport,
    clock: new ManualClock(),
    hostName: "방장",
    rules: presetRules("standard5"),
    bot: heuristicBot,
  });
  const peer = net.join("g1");
  await flush();
  for (let i = 0; i < 3; i++) peer.send(ONE_CERTIFICATE);
  await flush();
  expect(reads).toBe(1);

  net.disconnect("g1");
  net.reconnect("g1");
  await flush();
  peer.send(ONE_CERTIFICATE);
  await flush();
  expect(reads).toBe(2);
  host.close();
});
