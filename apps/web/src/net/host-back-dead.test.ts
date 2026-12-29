// @vitest-environment node
/** 마이티 암호화방: 사람을 죽인 방장이 죽이기 앞으로 돌아와 같은 카드를 또 묻는다 */
import { UNDONE_DIFFERS } from "@game/fair-play";
import type { Card } from "@game/mighty-engine";
import { expect, it } from "vitest";

import { asksAgain, foundBy, stopsUnnamed } from "./kill-again-fixture";

const firstOf = (hand: Card[]) => [hand[0] as Card];

it("다시 섞은 뒤면 참가자와 방장 모두 이름 없는 까닭을 보고, 방장이 게임을 끝낼 수 있다", async () => {
  const room = await asksAgain({ killed: firstOf });
  const told: unknown[] = [];
  room.host.onIncident(({ seat, reason }) => told.push({ seat, reason }));
  await stopsUnnamed(room, () => room.kill(room.hand[0]));
  expect(told).toEqual([{ seat: null, reason: UNDONE_DIFFERS }]);
});

it.each([
  { first: "참가자가", killed: firstOf },
  // S3은 바닥 카드, S2는 컴퓨터 카드다
  { first: "헛다리 뒤에 컴퓨터가", killed: () => ["S3", "S2"] as Card[] },
])(
  "7마에서 첫째로 $first 죽은 뒤에는 아직 섞지 않아 같은 카드로 이어 간다",
  async ({ killed }) => {
    const room = await asksAgain({ preset: "standard7", killed });
    const found = foundBy(room.guest);
    for (const card of killed(room.hand)) await room.killSeen(card);
    // 둘째로 다른 컴퓨터를 죽인다
    await room.killSeen("S4" as Card);
    expect(room.guest.match?.current().dead).toHaveLength(2);
    expect(found).toEqual([]);
    expect(await room.verdict()).toEqual([{ ok: true }]);
  },
);
