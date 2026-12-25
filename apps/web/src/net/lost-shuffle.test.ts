// @vitest-environment node
// 다른 참가자가 섞은 덱이 나에게만 닿지 않아도, 방장에게 다시 받아 판이 이어진다
import { KEY_ASK_MS } from "@game/fair-play";
import { expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";

import {
  type DealingTable,
  losesFirstDeck,
  SEEDED_TABLES,
  shufflingAt,
} from "./dealing-room-fixture";
import { TRICK_TABLES } from "./trick-room-fixture";

const TABLES: DealingTable[] = [
  ...TRICK_TABLES.map((table) => ({ ...table, deal: 1 })),
  ...SEEDED_TABLES,
];

it.each(TABLES)(
  "$name: 섞은 덱 하나가 닿지 않아도 방장에게 다시 받아 이어진다",
  async ({ open, deal }) => {
    const room = await open(2);
    const { host, clock, incidents } = room;
    const lost = losesFirstDeck(room);
    const started = host.start();
    // 방장은 그 덱을 받아 제 몫을 이어 하고, 이제 첫째 참가자를 기다린다
    await until(
      () => lost() && shufflingAt(room, deal) === 1,
      "첫째 참가자를 기다림",
    );
    clock.advance(KEY_ASK_MS);
    await started;
    await room.play(() => (host.match?.actionLog().length ?? 0) >= 3);
    expect(incidents).toEqual([]);
  },
);
