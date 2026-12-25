// @vitest-environment node
// 참가자의 기기가 찾은 문제를 어느 게임의 결과로 알리는가
import type { Incident } from "@game/fair-play";
import { describe, expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";

import { hears } from "./called-back-fixture";
import { SEEDED_TABLES, type SeededTable } from "./dealing-room-fixture";
import { dealing } from "./fold-start-fixture";
import type { FairSaved, GuestRoom } from "./guest-room";
import type { HostMessage } from "./protocol";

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
