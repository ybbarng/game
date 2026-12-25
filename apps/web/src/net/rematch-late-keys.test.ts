// @vitest-environment node
/**
 * 게임 끝에 늦은 열쇠를 기다리는 사이 방장이 「한 판 더」를 누른다. 기다림은 앞 게임 것만 보고 끝나고, 다시 받은 앞 게임의
 * 소식이 새 게임에 섞이지 않는다. 어느 게임의 것인지 정하는 자리는 게임마다 같은 코드(`GuestRoom`)라 마이티 하나로 본다
 */
import { KEY_ASK_MS } from "@game/fair-play";
import { describe, expect, it } from "vitest";

import { until } from "./fair-room-fixture";
import { startRematch } from "./start-rematch-fixture";
import {
  atLastTurn,
  auditsOf,
  TRICK_TABLES,
  type TrickTable,
  verdictIn,
} from "./trick-room-fixture";
import { holdsFromHost, losesToOne } from "./unopened-round-fixture";

const table = TRICK_TABLES[0] as TrickTable;

/** 둘째 참가자의 끝 열쇠가 첫 참가자에게만 닿지 않은 채 그만두고, 방장이 한 판 더를 눌렀다 */
async function rematchWithLateKeys() {
  let lost: ReturnType<typeof losesToOne> | undefined;
  const room = await atLastTurn(table, ({ guests }) => {
    lost = losesToOne(
      guests[1] as never,
      ["host", "g0"],
      "g0",
      (m) => m.k === "keys" && m.reason === "audit",
    );
  });
  const audits = auditsOf(room.first);
  room.host.abandon();
  const { next } = await startRematch(room.host);
  expect(audits).toEqual([]);
  // `next`를 바로 돌려주면 `await`가 새 게임까지 기다리므로 함수로 감싼다
  return {
    ...room,
    audits,
    started: () => next,
    arrive: () => lost?.release(),
  };
}

describe("마이티 암호화방: 열쇠를 기다리는 사이 한 판 더", () => {
  it("5초 뒤 방장에게 다시 청해 받으면 남은 시간을 채우지 않고 앞 게임을 확인한다", async () => {
    const { clock, audits, incidents } = await rematchWithLateKeys();
    clock.advance(KEY_ASK_MS);
    await until(() => audits.length === 1);
    expect(audits).toEqual([{ ok: true }]);
    expect(incidents).toEqual([]);
  });

  it("열쇠가 늦게 닿으면 바로 새 게임으로 넘어가고, 다시 청했던 앞 게임의 끝이 그 뒤에 닿아도 방장을 짚지 않는다", async () => {
    const room = await rematchWithLateKeys();
    const { host, guests, first, clock, audits, incidents } = room;
    const again = holdsFromHost(host as never, (m) => m.gameNo === 1);
    clock.advance(KEY_ASK_MS);
    await until(() => again.count() > 0);
    room.arrive();
    await until(() => first.gameNo === 2);
    again.release();
    await room.started();
    await until(() => guests.every((g) => g.match !== null));
    host.abandon();
    await until(() => audits.length === 2);
    expect(audits).toEqual([{ ok: true }, { ok: true }]);
    expect(incidents).toEqual([]);
  });
});

it("고친 방장이 시작과 시드를 지난 게임의 것이라고 속이면 게임 끝 검증이 통과하지 않는다", async () => {
  const room = await table.open(1);
  const { host, guests } = room;
  const send = host.transport.send.bind(host.transport);
  host.transport.send = (message, to) => {
    const m = message as { t: string };
    const lies = m.t === "started" || m.t === "seed";
    send(lies ? { ...m, gameNo: 0 } : m, to);
  };
  const [guest] = guests;
  if (!guest) throw new Error("참가자가 없다");
  const audits = auditsOf(guest);
  // 시작을 듣지 못한 참가자의 비밀 값을 기다리지 않고, 앉힌 채 그 값 없이 시드를 정한다
  const inside = host as unknown as {
    waitForReveals(): Promise<void>;
    guests: Map<number, { secret: string | null }>;
  };
  inside.waitForReveals = async () => {
    for (const g of inside.guests.values()) g.secret = "";
  };
  await host.start();
  await until(() => guest.match !== null);
  host.abandon();
  expect((await verdictIn(room, audits)).map((a) => a.ok)).toEqual([false]);
});
