// @vitest-environment node
/** 다시 이어진 연결이 자리 토큰을 증명할 때까지와 증명하지 못했을 때, 방장이 보내고 기억하는 것 */
import { describe, expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";

import { resultOf } from "./fold-start-fixture";
import { PROVE_WAIT_MS } from "./host-room";
import { startPairRoom } from "./late-peer-link-fixture";
import { slowWelcome } from "./slow-welcome-fixture";
import {
  DROPPED,
  dropSecond,
  inside,
  joinWith,
  second,
  unproven,
} from "./unproven-link-fixture";

it("환영에 서명하는 사이 연결이 바뀌면 환영을 보내지 않는다", async () => {
  const room = await startPairRoom();
  await dropSecond(room);
  (room.net as unknown as { down: Set<string> }).down.add("g1");
  const welcome = slowWelcome(room.host);
  room.net.reconnect("g1");
  await until(welcome.asked, "서명하는 중");
  const { got, say } = await unproven(room);
  welcome.sign();
  // 줄을 선 다음 요청에 답했으면 앞의 환영은 끝났다.
  await say(joinWith(null));
  await until(() => got.some((m) => m.t === "full"), "답");
  expect(got.filter((m) => m.token)).toEqual([]);
  expect(second(room.host).peerId).toBeNull();
});

it("대기실 소식에는 증명한 연결의 지문만 싣는다", async () => {
  const room = await startPairRoom();
  const host = inside(room.host);
  const print = () => host.lobby().seats[2]?.print;
  await until(() => print() !== undefined, "처음 지문");
  const mine = print();
  // 다시 이어졌지만 입장 요청이 늦는다.
  const wire = room.guests[1]?.transport as unknown as {
    send(m: unknown, to?: string): void;
  };
  const send = wire.send.bind(wire);
  const joins: (() => void)[] = [];
  wire.send = (m, to) => {
    if ((m as { t?: string }).t === "join") joins.push(() => send(m, to));
    else send(m, to);
  };
  host.prints.delete("g1");
  room.net.disconnect("g1", "none");
  room.net.reconnect("g1");
  await until(() => joins.length > 0, "입장 요청");
  await until(() => host.prints.get("g1")?.print !== undefined, "읽은 지문");
  expect(print()).toBeUndefined();

  for (const join of joins) join();
  await until(() => print() === mine, "다시 실은 지문");
  await room.expectGoesOn();
});

describe("증명하지 못해 자리를 잃은 연결", () => {
  it("이어져 있으면 방장이 다음 게임에 부른다", async () => {
    const room = await startPairRoom();
    const { got } = await unproven(room);
    room.clock.advance(PROVE_WAIT_MS);
    room.host.abandon();
    await until(() => room.audits.length > 0, "게임 끝");
    void resultOf(room.host.rematch());
    await until(() => got.some((m) => m.t === "comeBack"), "부름");
  });

  it("끊기면 다음 게임에 부를 사람에서 뺀다", async () => {
    const room = await startPairRoom();
    const { returners } = inside(room.host);
    const link = await unproven(room);
    room.clock.advance(PROVE_WAIT_MS);
    expect(second(room.host)).toMatchObject(DROPPED);
    expect(returners.has("g1")).toBe(true);
    link.leave();
    await until(() => !returners.has("g1"), "잊음");
  });

  it("이어진 채 한 「나간다」는 그 자리의 사람이 나간 것이 아니다", async () => {
    const room = await startPairRoom();
    const link = await unproven(room);
    room.clock.advance(PROVE_WAIT_MS);
    await link.say({ t: "leave" });
    expect(second(room.host)).toMatchObject(DROPPED);
  });

  it("뒤늦게 닿은 「나간다」는 그 자리의 사람이 나간 것이 아니다", async () => {
    const room = await startPairRoom();
    const link = await unproven(room);
    const { peers } = room.net as unknown as {
      peers: Map<string, { message: ((m: unknown, from: string) => void)[] }>;
    };
    const hears = peers.get("host")?.message;
    expect(hears?.length).toBeGreaterThan(0);
    link.leave();
    await until(() => second(room.host).peerId === null, "끊김");
    for (const hear of hears ?? []) hear({ t: "leave" }, "g1");
    expect(second(room.host)).toMatchObject(DROPPED);
  });
});
