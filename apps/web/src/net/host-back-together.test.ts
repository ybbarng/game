// @vitest-environment node
/** 방장과 참가자가 함께 꺼졌다 돌아와, 참가자 기기가 전에 본 화면을 모른 채 이어 둔다 */
import { expect, it } from "vitest";

import { SEEDED_TABLES } from "./dealing-room-fixture";
import { until } from "./fair-room-fixture";
import type { GuestRoom } from "./guest-room";
import { keepStore } from "./stale-store-fixture";
import { reloadAndRejoin } from "./trick-room-fixture";

interface Play {
  type: string;
  card?: string;
}

/** 고를 수 있는 첫 차례에 `not`이 아닌 카드를 낸다 */
function playsOther({ match }: GuestRoom, not: string | undefined): void {
  const table = match as unknown as {
    current(): { decision: { cards?: string[] } | null };
    submit(action: Play): { ok: boolean };
  };
  const submit = table.submit.bind(table);
  table.submit = (action) => {
    const cards = table.current().decision?.cards ?? [];
    const card = cards.find((c) => c !== not);
    if (action.type !== "play" || !card) return submit(action);
    table.submit = submit;
    return submit({ ...action, card });
  };
}

it("돌아온 뒤 전과 다른 카드를 내도 판이 끝날 때 아무도 짚지 않는다", async () => {
  const [table] = SEEDED_TABLES as [(typeof SEEDED_TABLES)[number]];
  const room = await table.open(1);
  const [before] = room.guests as [GuestRoom];
  const moves = () => room.host.match?.actionLog().length ?? 0;
  await room.host.start();
  await until(() => before.match !== null);
  await room.play(() => moves() >= 9);
  const kept = keepStore(room.store);
  const sent = before.match?.sent.length ?? 0;
  await room.play(() => moves() >= kept + 6);
  const lost = JSON.parse(before.match?.sent[sent] ?? "{}") as Play;
  room.net.disconnect("g0");
  await room.reloadHost();
  const guest = await reloadAndRejoin(table as never, room);
  playsOther(guest, lost.card);
  const named: (number | null)[] = [];
  guest.on("incident", ({ seat }) => named.push(seat));
  guest.on("roundVerified", () => named.push(-1));
  await room.play(() => named.length > 0);
  expect(named).toEqual([null]);
});
