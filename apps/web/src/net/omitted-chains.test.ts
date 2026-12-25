// @vitest-environment node
/**
 * 턴 게임(마이티·하트) 암호화방: 둘째 판에서 새로고침한 참가자에게 방장이 앞 판의 섞은 덱이나 사건을 빼고 보낸다. 끝까지 친
 * 판의 섞은 덱은 방장이 모두 받았던 것이라 방장을 짚는다. 화투는 hwatu/omitted-chains.test.ts가 본다
 */
import { EVENTS_AHEAD } from "@game/fair-play";
import { describe, expect, it } from "vitest";

import { until } from "./fair-room-fixture";
import { UNNOTICED_MS } from "./missed-fair";
import {
  endAfterReload,
  openLongTrickRoom,
  reloadTrickGuest,
  TRICK_TABLES,
  trickRoundOf,
} from "./trick-room-fixture";
import { omitsRelayedChains, rewritesItems } from "./unopened-round-fixture";

const OMITTED = {
  ok: false,
  reason: "방장 기기가 1판의 카드를 다시 보내 주지 않았어요.",
};
const ofFirstRound = (deal: number) => deal === 1;

interface Item {
  events: { type: string; roundNumber?: number }[];
}
/** 둘째 판을 시작한 사건부터 */
const fromSecondRound = (items: Item[]) =>
  items.slice(
    items.findIndex((i) =>
      i.events.some((e) => e.type === "roundStarted" && e.roundNumber === 2),
    ),
  );

describe.each(TRICK_TABLES)("$name 암호화방", (table) => {
  it.each([
    ["그 참가자가", 1, 1],
    ["방장이", 0, 1],
    ["다른 참가자가", 2, 2],
  ])(
    "새로고침한 참가자에게 첫 판의 %s 섞은 덱을 빼고 보내면 방장을 짚는다",
    async (_name, shuffler, people) => {
      const room = await openLongTrickRoom(table, people);
      const spoil = (host: never) => {
        // 끊기기 바로 앞에 보낸 것은 보낸 참가자가 스스로 다시 보내므로, 섞은 뒤 시간이 지나야 방장만 채워 줄 수 있다
        room.clock.advance(UNNOTICED_MS);
        omitsRelayedChains(host, shuffler, ofFirstRound);
      };
      expect(await endAfterReload(table, room, spoil)).toEqual([OMITTED]);
    },
  );

  it("새로고침한 참가자에게 첫 판의 사건을 빼고 보내면 그 자리에서 짚는다", async () => {
    const room = await openLongTrickRoom(table);
    await room.play(() => trickRoundOf(room) === 2);
    rewritesItems<Item>(room.host as never, "fpHistory", fromSecondRound);
    reloadTrickGuest(table, room);
    await until(() => room.incidents.length > 0);
    expect(room.incidents[0]).toMatchObject({ seat: 0, reason: EVENTS_AHEAD });
  });
});
