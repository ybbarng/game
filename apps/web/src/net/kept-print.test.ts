// @vitest-environment node
/** 새로고침한 참가자는 탭에 남긴 지문으로 앞서 이어져 있던 참가자를 알아본다 */
import { ManualClock } from "@game/fair-play";
import { afterEach, expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";
import { minhwatuRoomKit } from "@/minhwatu/fair-table";

import { type FairSaved, GuestRoom } from "./guest-room";
import { MemoryNetwork, testPrint } from "./transport";

let leave = () => {};
afterEach(() => leave());

it.each([
  ["같은 기기면 다시 잇는다", "g1", ["g1", "g2"]],
  ["다른 기기면 잇지 않는다", "other", ["g2"]],
])("남긴 아이디로 온 연결이 %s", async (_name, certificate, expected) => {
  const net = new MemoryNetwork();
  net.certificates.set("g1", certificate);
  net.join("g1");
  // 뒤에 확인하는 사람이 보이면 `g1`의 확인도 끝났다.
  net.join("g2");
  const saved = {
    gameNo: 1,
    snapshots: {},
    sent: [],
    lastPeers: [[2, "g1", testPrint("g1")]],
  } as unknown as FairSaved;
  const guest = new GuestRoom({
    kit: minhwatuRoomKit,
    transport: net.join("g0-again"),
    name: "손님0",
    token: "test-seat",
    clock: new ManualClock(),
    fairStore: {
      load: () => saved,
      save: () => {},
      clear: () => {},
    } as never,
  });
  leave = () => guest.leave();
  const { peers } = guest as unknown as { peers: Set<string> };
  await until(() => peers.has("g2"), "이어짐");
  expect([...peers]).toEqual(expected);
});
