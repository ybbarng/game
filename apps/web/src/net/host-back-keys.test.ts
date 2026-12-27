// @vitest-environment node
/** 마이티 암호화방: 참가자가 죽이기 물음에 답한 뒤 방장의 브라우저가 꺼졌다 살아나, 묻기 앞에서 이어 한다 */
import { UNDONE_DIFFERS } from "@game/fair-play";
import { type Card, presetRules } from "@game/mighty-engine";
import { expect, it } from "vitest";

import { hostBidsTop, hostOptions, setup, until } from "./fair-room-fixture";
import type { GuestRoom } from "./guest-room";
import { hostReloader } from "./host-reloader-fixture";
import { memoryHostStore } from "./host-store";
import { reloadTab } from "./reload-tab";
import { keepStore } from "./stale-store-fixture";
import { auditsOf, verdictIn } from "./trick-room-fixture";
import { holdsFromHost } from "./unopened-round-fixture";

it.each([
  {
    name: "다른 카드를 죽이면 확인에 실패하고 누구도 짚지 않는다",
    again: 1,
    verdict: { ok: false, reason: `기록 2번째: ${UNDONE_DIFFERS}` },
  },
  { name: "같은 카드를 죽이면 문제가 없다", again: 0, verdict: { ok: true } },
])("$name", async ({ again, verdict }) => {
  const rules = presetRules("standard6");
  const store = memoryHostStore();
  const tab = reloadTab(store);
  const room = await setup(rules, 1, tab.store);
  const guest = room.guests[0] as GuestRoom;
  await room.host.start();
  await until(() => guest.match !== null);
  await until(() => {
    const view = room.host.match?.current();
    const bid = view && hostBidsTop(view, "host");
    if (bid) room.host.match?.submit(bid);
    return view?.phase === "kill" && view.decision !== null;
  });
  // 진행은 한 차례 뒤에 남는다
  await new Promise((resolve) => setTimeout(resolve, 0));
  keepStore(store);
  let back = false;
  const answers = holdsFromHost(
    guest as never,
    ({ k }) => k === "answer" && !back,
  );
  const hand = guest.match?.current().hand as Card[];
  const kill = (card: Card | undefined) => ({ type: "kill", card }) as never;
  room.host.match?.submit(kill(hand[0]));
  await until(() => answers.count() === 1);

  const host = await hostReloader({
    ...room,
    store,
    tab,
    options: (kept, random) => hostOptions(rules, room.clock, kept, random),
  })();
  back = true;
  await until(() => host.lobby().seats[1]?.connected === true);
  await until(() => host.match?.current().decision !== null);
  host.match?.submit(kill(hand[again]));
  await until(() => host.match?.actionLog().length === 2);
  const audits = auditsOf(guest);
  host.abandon();
  expect(await verdictIn({ ...room, host } as never, audits)).toEqual([
    verdict,
  ]);
});
