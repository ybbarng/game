// @vitest-environment node
// 초대 링크로 처음 온 사람에게 하는 거절(자리가 없다, 내보냈다). 이 사람은 환영을 받지 않아 누가 방장인지 모르므로, 링크의
// 지문에 맞는 방장 서명이 있을 때만 듣는다
import { ManualClock } from "@game/fair-play";
import { STANDARD_RULES } from "@game/omok-engine";
import { expect, it } from "vitest";

import { omokKit } from "@/omok/kit";

import { closeWhenDone } from "./close-when-done";
import { GuestRoom } from "./guest-room";
import { HostRoom } from "./host-room";
import { roomRandom } from "./room-random-fixture";
import { MemoryNetwork } from "./transport";

const random = roomRandom("refusal");

async function until(condition: () => boolean, what: string): Promise<void> {
  const start = Date.now();
  while (!condition()) {
    if (Date.now() - start > 10_000)
      throw new Error(`기다리다 시간이 지났다: ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

/** 초대 링크로 온 친구 하나로 꽉 찬 오목 방 */
async function fullRoom() {
  const net = new MemoryNetwork();
  const clock = new ManualClock();
  const host = new HostRoom({
    kit: omokKit,
    clock,
    transport: net.join("host"),
    hostName: "방장",
    rules: STANDARD_RULES,
    revealTimeoutMs: 500,
    testRandom: random.host,
  });
  const hostFingerprint = await host.fingerprint();
  const join = (id: string, nth: number, token: string | null = null) => {
    const guest = new GuestRoom({
      kit: omokKit,
      transport: net.join(id),
      clock,
      name: `손님 ${id}`,
      token,
      hostFingerprint,
      testRandom: random.guest(nth),
    });
    const told: string[] = [];
    guest.on("full", () => told.push("full"));
    guest.on("kicked", () => told.push("kicked"));
    closeWhenDone(host, [guest]);
    return { guest, told };
  };
  const first = join("first", 0);
  await until(() => first.guest.seat !== null, "자리");
  return { net, host, join, first };
}

it("꽉 찬 방에 온 사람은 자리가 없다는 말을 듣는다", async () => {
  const { join } = await fullRoom();
  const late = join("late", 1);
  await until(() => late.told.length > 0, "답");
  expect(late.told).toEqual(["full"]);
  expect(late.guest.seat).toBeNull();
});

it("이미 시작한 방에 온 사람은 자리가 없다는 말을 듣는다", async () => {
  const { host, join, first } = await fullRoom();
  await host.start();
  await until(() => first.guest.match !== null, "시작");
  const late = join("late", 1);
  await until(() => late.told.length > 0, "답");
  expect(late.told).toEqual(["full"]);
});

it("내보낸 사람이 새로고침해 다시 들어오면 내보냈다는 말을 듣는다", async () => {
  const { host, join, first } = await fullRoom();
  const { token } = first.guest;
  host.kick(1);
  const again = join("again", 1, token);
  await until(() => again.told.length > 0, "답");
  expect(again.told).toEqual(["kicked"]);
});

it("처음 온 사람을 환영하기 전에 내보내면 그 사람은 내보냈다는 말을 듣는다", async () => {
  const { host, join, first } = await fullRoom();
  first.guest.leave();
  await until(() => host.lobby().seats[1]?.kind !== "guest", "빈자리");
  const { identity } = host as unknown as { identity: Promise<unknown> };
  let sign = () => {};
  const held = new Promise<void>((resolve) => {
    sign = resolve;
  });
  Object.defineProperty(host, "identity", { value: held.then(() => identity) });
  const late = join("late", 1);
  await until(() => host.lobby().seats[1]?.kind === "guest", "자리");
  host.kick(1);
  sign();
  await until(() => late.told.length > 0, "답");
  expect(late.told).toEqual(["kicked"]);
});

it.each([
  ["서명이 없는", false],
  ["다른 사람에게 한 서명을 옮긴", true],
])(
  "방장이 아닌 연결이 보낸 %s 거절은 듣지 않고 방장에게 앉는다",
  async (_name, signed) => {
    const { net, host, join, first } = await fullRoom();
    const stranger = net.join("stranger");
    const refusals: object[] = [];
    stranger.onMessage((m) => {
      if ((m as { t?: string }).t === "full") refusals.push(m as object);
    });
    stranger.send(
      { t: "join", name: "민수", tokenProof: null, commit: "x", nonce: "n" },
      "host",
    );
    await until(() => refusals.length > 0, "방장의 거절");
    first.guest.leave();
    await until(() => host.lobby().seats[1]?.kind !== "guest", "빈자리");
    stranger.onMessage((m, from) => {
      if ((m as { t?: string }).t !== "join") return;
      for (const t of ["full", "kicked"])
        stranger.send(signed ? { ...refusals[0], t } : { t }, from);
    });

    const { guest, told } = join("new", 1);
    await until(() => guest.seat !== null, "자리");
    expect(told).toEqual([]);
  },
);
