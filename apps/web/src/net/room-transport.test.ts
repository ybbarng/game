// @vitest-environment node
import { ManualClock } from "@game/fair-play";
import { describe, expect, it } from "vitest";

import {
  CUT_LIMIT,
  CUT_WINDOW_MS,
  roomTransport,
  type WireRoom,
} from "./room-transport";
import { SEND_STALL_MS } from "./send-queue";
import { INLINE_LIMIT, WireNetwork } from "./wire-network";

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

/** 승낙을 받아야 갈 만큼 큰 글 */
const BIG = "가".repeat(INLINE_LIMIT + 1);

/** 방장과 참가자 둘. 참가자마다 받은 메시지의 이름을 차례대로 모은다 */
async function setup() {
  const net = new WireNetwork();
  const host = net.join("host");
  const heard: Record<"g0" | "g1", string[]> = { g0: [], g1: [] };
  const guests = (["g0", "g1"] as const).map((id) => {
    const guest = net.join(id);
    guest.onMessage((m) => heard[id].push((m as { name: string }).name));
    return guest;
  });
  await flush();
  return { net, host, guests, heard };
}

/** 보내기가 끝나지도 실패하지도 않는 trystero 방. `sent`는 보내기 시작한 메시지와 그때 넘겨받은 것 */
function stuckRoom() {
  const sent: {
    name: string;
    signal?: AbortSignal;
    onProgress?: (percent: number, peerId: string) => void;
  }[] = [];
  const room = {
    makeAction: () => ({
      send: (data: string, options: object) => {
        sent.push({ ...options, name: JSON.parse(data).name });
        return new Promise<void>(() => {});
      },
    }),
    getPeers: () => ({}),
    leave: async () => {},
    onPeerJoin: null,
    onPeerLeave: null,
  } as unknown as WireRoom;
  const clock = new ManualClock();
  return { room, clock, sent, host: roomTransport(room, "host", clock) };
}

describe("보낸 차례대로 닿는다", () => {
  it("큰 메시지 뒤에 보낸 작은 메시지가 앞지르지 않는다", async () => {
    const { host, heard } = await setup();
    host.send({ name: "작은 것 1" }, "g0");
    host.send({ name: "큰 것", body: BIG }, "g0");
    host.send({ name: "작은 것 2" }, "g0");
    host.send({ name: "모두에게" });
    await flush();
    expect(heard.g0).toEqual(["작은 것 1", "큰 것", "작은 것 2", "모두에게"]);
    expect(heard.g1).toEqual(["모두에게"]);
  });

  it("섞기 증명은 크더라도 뒤에 낸 카드를 막지 않고, 증명끼리는 차례를 지킨다", async () => {
    const { host, heard } = await setup();
    host.send({ name: "증명 약속", k: "sproof", body: BIG }, "g0");
    host.send({ name: "증명 답", k: "sproof" }, "g0");
    host.send({ name: "낸 카드", k: "keys" }, "g0");
    await flush();
    expect(heard.g0).toEqual(["낸 카드", "증명 약속", "증명 답"]);
  });

  it("방장이 외침을 정리한 발표는 큰 메시지를 기다리지 않는다", async () => {
    const { net, host, heard } = await setup();
    // 참가자는 남의 외침을 직접 받고 몇 초 안에 발표가 없으면 방장이 빠뜨렸다고 짚는다
    net.holdBig();
    host.send({ name: "큰 것", body: BIG }, "g0");
    host.send({ name: "발표", v: 1, kind: "claims-resolved" });
    await flush();
    expect(heard.g0).toEqual(["발표"]);
  });

  it("행동 바로 앞에 보낸 핑은 큰 메시지 뒤에 서고 행동보다 먼저 닿는다", async () => {
    const { net, host, heard } = await setup();
    // 앞지르거나 뒤처지면 방장이 행동만 받고 핑에는 답하지 않은 것처럼 보인다
    const big = net.holdBig();
    const ping = { v: 1, kind: "claim-ping", game: "onecard", n: 1 };
    host.send({ name: "큰 것", body: BIG }, "g0");
    host.send({ ...ping, name: "행동 앞의 핑", ordered: true }, "g0");
    host.send({ name: "행동", t: "action" }, "g0");
    host.send({ ...ping, name: "보통 핑" }, "g0");
    await flush();
    expect(heard.g0).toEqual(["보통 핑"]);
    big.release();
    await flush();
    expect(heard.g0).toEqual(["보통 핑", "큰 것", "행동 앞의 핑", "행동"]);
  });
});

it("줄을 서지 않는 외침을 보내지 못하면, 누구에게 못 보냈는지 보낸 쪽에 알린다", async () => {
  const room = {
    makeAction: () => ({
      send: (_: string, { target }: { target: string }) =>
        target === "g0"
          ? Promise.reject(new Error("버퍼가 10초 동안 빠지지 않음"))
          : Promise.resolve(),
    }),
  } as unknown as WireRoom;
  const guest = roomTransport(room, "me", new ManualClock());
  for (const id of ["g0", "g1"]) room.onPeerJoin?.(id);
  const lost: string[] = [];
  const claim = { v: 1, kind: "claim", game: "onecard" };
  guest.send(claim, undefined, (peer) => lost.push(peer));
  await flush();
  expect(lost).toEqual(["g0"]);
});

describe("오래 걸리는 메시지", () => {
  it("조금씩이라도 가고 있으면 130초를 넘겨도 끊지 않고, 멈추면 그만두고 다음 것을 보낸다", async () => {
    const { host, clock, sent } = stuckRoom();
    host.send({ name: "큰 것" }, "g0");
    host.send({ name: "다음 것" }, "g0");
    clock.advance(SEND_STALL_MS - 1);
    sent[0]?.onProgress?.(0.5, "g0");
    clock.advance(SEND_STALL_MS - 1);
    await flush();
    expect(sent.map((s) => s.name)).toEqual(["큰 것"]);
    expect(sent[0]?.signal?.aborted).toBe(false);

    clock.advance(1);
    await flush();
    expect(sent[0]?.signal?.aborted).toBe(true);
    expect(sent.map((s) => s.name)).toEqual(["큰 것", "다음 것"]);
  });
});

/** 보내기를 시험이 실패시키는 trystero 방 하나와 상대 g0. 방은 보내지 못하면 연결을 닫는다 */
function failingRoom() {
  const fails: (() => void)[] = [];
  const connection = {
    connectionState: "connected",
    closed: 0,
    close() {
      connection.closed++;
      room.onPeerLeave?.("g0");
    },
  };
  const sent: string[] = [];
  const room = {
    makeAction: () => ({
      send: (data: string) => {
        sent.push(JSON.parse(data).name);
        return new Promise<void>((_, reject) =>
          fails.push(() => reject(new Error("보내지 못함"))),
        );
      },
    }),
    getPeers: () => ({ g0: connection }),
    leave: async () => {},
    onPeerJoin: null,
    onPeerLeave: null,
  } as unknown as WireRoom;
  const clock = new ManualClock();
  const host = roomTransport(room, "host", clock);
  const seen: string[] = [];
  host.onPeerJoin(() => seen.push("들어옴"));
  host.onPeerLeave(() => seen.push("나감"));
  host.onSendFailed?.((peerId) => host.cut?.(peerId));
  /** g0이 들어와 받은 것을 보내지 못한다 */
  const joinAndFail = async () => {
    room.onPeerJoin?.("g0");
    host.send({ name: "큰 것" }, "g0");
    host.send({ name: "다음 것" }, "g0");
    fails.pop()?.();
    await flush();
  };
  return { room, clock, host, connection, sent, seen, joinAndFail };
}

describe("연결은 살아 있는데 보내지 못할 때", () => {
  it("연결을 닫고, 빠진 것 뒤에 줄 선 것은 보내지 않는다", async () => {
    const { connection, sent, seen, joinAndFail } = failingRoom();
    await joinAndFail();
    expect(connection.closed).toBe(1);
    expect(sent).toEqual(["큰 것"]);
    expect(seen).toEqual(["들어옴", "나감"]);
  });

  it(`10분 안에 ${CUT_LIMIT}번 닫으면 그 상대를 다시 받지 않는다`, async () => {
    const { room, seen, joinAndFail } = failingRoom();
    for (let i = 0; i < CUT_LIMIT; i++) await joinAndFail();
    const before = seen.length;
    room.onPeerJoin?.("g0");
    expect(before).toBe(CUT_LIMIT * 2);
    expect(seen).toHaveLength(before);
  });

  it("띄엄띄엄 막히거나 망이 끊겨 보내지 못한 것은 몇 번이든 다시 받는다", async () => {
    const { clock, connection, seen, joinAndFail } = failingRoom();
    for (let i = 0; i < CUT_LIMIT + 1; i++) {
      await joinAndFail();
      clock.advance(CUT_WINDOW_MS / 2);
    }
    connection.connectionState = "disconnected";
    for (let i = 0; i < CUT_LIMIT + 1; i++) await joinAndFail();
    expect(seen.filter((s) => s === "들어옴")).toHaveLength(
      (CUT_LIMIT + 1) * 2,
    );
  });
});

describe("상대가 떠나거나 내가 떠날 때", () => {
  it("큰 메시지를 받다 끊긴 상대가 다시 오면, 끝나지 않은 그 메시지를 기다리지 않고 끊기기 전에 줄 선 것은 버린다", async () => {
    const { host, room, sent } = stuckRoom();
    host.send({ name: "큰 것" }, "g0");
    host.send({ name: "끊기기 전에 줄 선 것" }, "g0");
    room.onPeerLeave?.("g0");
    room.onPeerJoin?.("g0");
    host.send({ name: "돌아온 뒤" }, "g0");
    await flush();
    expect(sent.map((s) => s.name)).toEqual(["큰 것", "돌아온 뒤"]);
  });

  it("큰 메시지를 보내는 중에 방을 닫아도, 닫는다는 말은 닿는다", async () => {
    const { host, heard } = await setup();
    host.send({ name: "큰 것", body: BIG });
    host.send({ name: "닫는다" });
    host.leave();
    await flush();
    expect(heard.g0).toContain("닫는다");
  });
});
