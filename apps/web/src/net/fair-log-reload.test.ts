// @vitest-environment node
/** 암호화방: 새로고침한 방장이 다시 섞은 판을 아직 시작하지 않았을 때 참가자가 다시 보낸 것도 빠짐없이 적는다 */
import { HwatuHostTable, hwatuDealId } from "@game/fair-play";
import { afterEach, expect, it, vi } from "vitest";

import { ONE_ROUND_MINHWATU } from "./dealing-room-fixture";
import type { FairLog } from "./fair-log";
import { settleDevices, until } from "./fair-room-fixture";
import type { HostRoom } from "./host-room";
import type { FairMessage } from "./protocol";

/** 첫 판 바닥에 같은 달 넉 장이 깔려 다시 섞는 씨앗 */
const REDEAL_SEED = "redeal-624";
const REDEALT = hwatuDealId(1, 1);

afterEach(() => vi.restoreAllMocks());

const logOf = (host: HostRoom) => (host as unknown as { fpLog: FairLog }).fpLog;

/** 방장이 이 참가자에게 받아 적은, 다시 섞은 판의 증명과 준비 알림 */
const fromGuest = (host: HostRoom): FairMessage[] =>
  logOf(host)
    .items.filter(
      (e) => e.from === 1 && ["sproof", "ready"].includes(e.message.k),
    )
    .map((e) => e.message)
    .filter((m) => (m as { deal: number }).deal === REDEALT);

it("민화투: 방장 기기가 느려 다시 섞은 판을 늦게 시작해도 그 판의 증명과 준비 알림이 남는다", async () => {
  const room = await ONE_ROUND_MINHWATU.open(1, REDEAL_SEED);
  await room.host.start();
  await until(() => room.guests.every((g) => g.match !== null));
  room.clock.advance(10_000);
  await settleDevices(room.host, room.guests);
  const sent = fromGuest(room.host);
  expect(sent.map((m) => m.k)).toContain("ready");
  expect(sent.map((m) => m.k)).toContain("sproof");

  // 새로고침한 방장 기기는 저장해 둔 것을 늦게 계산한다
  let compute = () => {};
  const slow = new Promise<void>((resolve) => {
    compute = resolve;
  });
  const { resume } = HwatuHostTable.prototype;
  vi.spyOn(HwatuHostTable.prototype, "resume").mockImplementation(function (
    // biome-ignore lint/suspicious/noExplicitAny: 게임마다 모양이 다르다
    this: HwatuHostTable<any, any, any, any, any>,
    saved,
  ) {
    const device = this.device as unknown as { work: Promise<void> };
    device.work = slow.then(() => {});
    resume.call(this, saved);
  });
  const host = await room.reloadHost();
  const { device } = host.fair as NonNullable<typeof host.fair>;
  await until(() => fromGuest(host).length >= sent.length);
  expect(device.ledger(REDEALT)).toBeNull();

  compute();
  await until(() => device.ledger(REDEALT) !== null);
  await settleDevices(host, room.guests);
  expect(fromGuest(host)).toEqual(expect.arrayContaining(sent));
  // 저장해 둔 것과 다시 받은 것이 겹쳐도 한 번만 남는다
  const all = logOf(host).items.map((e) => JSON.stringify(e));
  expect(all).toEqual([...new Set(all)]);
  expect(room.incidents).toEqual([]);
});

it("방장이 시작한 판의 것만 탭에 저장한다", async () => {
  const room = await ONE_ROUND_MINHWATU.open(1);
  await room.host.start();
  await until(() => room.guests.every((g) => g.match !== null));
  await settleDevices(room.host, room.guests);
  const next = hwatuDealId(2, 0);
  const [guest] = room.guests;
  guest?.transport.send(
    { t: "fp", k: "keys", deal: next, from: 1, reason: "deal", keys: [] },
    "host",
  );
  await until(() =>
    logOf(room.host).items.some(
      (e) => (e.message as { deal: number }).deal === next,
    ),
  );
  await new Promise((resolve) => setTimeout(resolve, 0));
  const deals = room.store
    .load()
    ?.fair.filter((e) => e.from === 1)
    .map((e) => (e.message as { deal: number }).deal);
  expect(new Set(deals)).toEqual(new Set([hwatuDealId(1, 0)]));
});
