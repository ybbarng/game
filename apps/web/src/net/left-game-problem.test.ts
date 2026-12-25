// @vitest-environment node
// 참가자의 기기가 찾은 문제를 어느 게임의 결과로 알리는가
import type { Incident } from "@game/fair-play";
import { describe, expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";

import { hears } from "./called-back-fixture";
import { SEEDED_TABLES, type SeededTable } from "./dealing-room-fixture";
import { dealing, resultOf } from "./fold-start-fixture";
import { type FairSaved, type GuestRoom, START_UNHEARD } from "./guest-room";
import type { HostMessage } from "./protocol";
import { inside, openRoom } from "./start-room-fixture";

const FOUND: Incident = { seat: 0, reason: "섞기 증명이 맞지 않아요." };

/** 첫 판을 나누다 멈춘 방의 첫째 참가자. `toNextGame`은 방장이 접은 다음 게임으로 부른다 */
async function dealingGuest() {
  const [table] = SEEDED_TABLES as [SeededTable];
  const { room } = await dealing(table);
  const guest = room.guests[0] as unknown as GuestRoom;
  const heard = hears(guest);
  const { fair, fairStore } = guest as unknown as {
    fair: { coordinator: { incident(incident: Incident): void } };
    fairStore: { load(): FairSaved | null };
  };
  let moved = false;
  guest.on("rematch", () => {
    moved = true;
  });
  const say = (message: HostMessage) =>
    room.host.transport.send(message, guest.transport.selfId);
  async function toNextGame(token = guest.token as string) {
    const seat = guest.seat as number;
    say({ t: "welcome", seat, token, gameNo: 2 } as HostMessage);
    say({ t: "rematch", gameNo: 3, folded: { why: "halted" } } as HostMessage);
    await until(() => moved, "다음 게임");
    return heard.filter((said) => "ok" in (said as object));
  }
  return {
    guest,
    fairStore,
    finds: (incident: Incident) => fair.coordinator.incident(incident),
    toNextGame,
  };
}

describe("다음 게임으로 넘어갈 때", () => {
  it.each<[string, string | undefined, Incident]>([
    ["같은 자리로", undefined, FOUND],
    ["새 자리로", "0123456789abcdef01234567", FOUND],
    [
      "누가 했는지 확인하는 중에",
      undefined,
      { seat: null, reason: "섞은 덱을 확인하고 있어요.", pending: true },
    ],
  ])(
    "%s 넘어가도 떠나는 게임에서 찾은 문제를 그 게임의 결과로 알린다",
    async (_, token, incident) => {
      const { finds, toNextGame } = await dealingGuest();
      finds(incident);
      expect(await toNextGame(token)).toEqual([
        { ok: false, reason: incident.reason },
      ]);
    },
  );

  it("찾은 문제가 없으면 아무것도 알리지 않는다", async () => {
    const { toNextGame } = await dealingGuest();
    expect(await toNextGame()).toEqual([]);
  });

  it.each([
    [
      "떠나는 게임에서 남긴 문제는 알린다",
      1,
      [{ ok: false, reason: FOUND.reason }],
    ],
    ["다른 게임에서 남긴 문제는 알리지 않는다", 7, []],
  ])("새로고침한 탭: %s", async (_, gameNo, expected) => {
    const { guest, fairStore, toNextGame } = await dealingGuest();
    const load = fairStore.load.bind(fairStore);
    fairStore.load = () => {
      const kept = load();
      return kept && { ...kept, gameNo, foundIncident: FOUND };
    };
    (guest as unknown as { startUnheard: boolean }).startUnheard = true;
    expect(await toNextGame()).toEqual(expected);
  });
});

it("시작할 때 들은 값을 잃은 채 새 자리에 앉으면, 앞서 찾은 문제를 새 게임의 결과로 알리지 않는다", async () => {
  const room = await openRoom({ fair: true });
  const told: unknown[] = [];
  room.host.onIncident(({ seat, reason }) => told.push({ seat, reason }));
  await room.start();
  room.a.fair?.coordinator.incident(FOUND);
  await until(() => told.length > 0, "알림");
  await room.end();
  expect(room.audits).toEqual([{ ok: false, reason: FOUND.reason }]);

  // 방장이 철수의 자리를 잊었다. 새로고침한 철수는 새 자리에 앉는다.
  const { token, secret } = room.a;
  room.a.transport.leave();
  const [seat] = [...inside(room.host).guests.values()];
  Object.assign(seat as object, { token: "0123456789abcdef01234567" });
  void resultOf(room.host.rematch());
  await until(() => room.host.gameNo === 2, "다음 게임 준비");
  const back = room.sit("back", { token, secret });
  const heard = hears(back);
  await until(() => {
    room.clock.advance(1_000);
    return back.match !== null;
  }, "다음 게임");
  expect(back.token).not.toBe(token);
  room.host.abandon();
  await until(() => heard.length > 0, "결과");
  expect(heard).toEqual([{ ok: true, unchecked: START_UNHEARD }]);
  // 그 게임에서 모두에게 알린 것은 그대로다.
  expect(told).toEqual([FOUND]);
});
