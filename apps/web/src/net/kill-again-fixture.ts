/** 시험 도우미: 참가자가 죽이기 물음에 답한 뒤 방장의 브라우저가 꺼졌다 살아나, 묻기 앞에서 이어 하는 마이티 암호화방 */
import { UNDONE_DIFFERS } from "@game/fair-play";
import { type Card, presetRules } from "@game/mighty-engine";
import { expect } from "vitest";

import { hostBidsTop, hostOptions, setup, until } from "./fair-room-fixture";
import type { GuestRoom } from "./guest-room";
import { hostReloader } from "./host-reloader-fixture";
import type { HostRoom } from "./host-room";
import { memoryHostStore } from "./host-store";
import { reloadTab } from "./reload-tab";
import { keepStore } from "./stale-store-fixture";
import {
  auditsOf,
  reloadTrickGuest,
  TRICK_TABLES,
  type TrickTable,
  verdictIn,
} from "./trick-room-fixture";
import { holdsFromHost } from "./unopened-round-fixture";

/** 이 방의 난수에서 컴퓨터 자리에 있는 카드 */
export const BOT_CARD = "S2" as Card;

/**
 * 참가자의 첫 카드를 죽이겠다고 물었던 방장이 돌아왔다. `away`면 참가자는 아직 새 방장과 이어지지 않았다. `killed`를 주면
 * 그 카드들을 차례로 물어 참가자가 결과까지 본 뒤에 돌아왔다
 */
export async function asksAgain({
  away = false,
  preset = "standard6",
  killed,
}: {
  away?: boolean;
  preset?: "standard6" | "standard7";
  killed?: (hand: Card[]) => Card[];
} = {}) {
  const rules = presetRules(preset);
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
    ({ k }) => k === "answer" && !back && !killed,
  );
  const hand = guest.match?.current().hand as Card[];
  const kill = (host: HostRoom, card: Card | undefined) =>
    host.match?.submit({ type: "kill", card } as never);
  /** 죽이고, 둘 다 그 결과를 볼 때까지 기다린다. 방장이 막 돌아왔으면 참가자 화면은 아직 돌아가기 전 것일 수 있다 */
  const killSeen = async (host: HostRoom, card: Card) => {
    expect(kill(host, card)).toEqual({ ok: true });
    await until(
      () =>
        [host, guest].every((r) =>
          r.match?.current().killFailed.includes(card),
        ) && host.match?.current().decision !== null,
    );
  };
  if (killed)
    for (const card of killed(hand)) await killSeen(room.host as never, card);
  else {
    kill(room.host as never, hand[0]);
    await until(() => answers.count() === 1);
  }

  if (away) room.net.disconnect("g0", "none");
  const host = await hostReloader({
    ...room,
    store,
    tab,
    options: (kept, random) => hostOptions(rules, room.clock, kept, random),
  })();
  back = true;
  if (!away) await until(() => host.lobby().seats[1]?.connected === true);
  await until(
    () => host.match != null && host.match.current().decision !== null,
  );
  return {
    guest,
    host,
    hand,
    kill: (card: Card | undefined) => kill(host as never, card),
    killSeen: (card: Card) => killSeen(host as never, card),
    guestJoins: () => room.net.reconnect("g0"),
    /** 참가자가 새로고침해 돌아온다 */
    reloadGuest: () =>
      reloadTrickGuest(
        TRICK_TABLES[0] as TrickTable,
        { ...room, host } as never,
      ),
    verdict: () => {
      const audits = auditsOf(guest);
      host.abandon();
      return verdictIn({ ...room, host } as never, audits);
    },
  };
}

/** 참가자 기기가 스스로 찾아 알린 것 */
export function foundBy(guest: GuestRoom) {
  const found: { seat: number | null; reason: string }[] = [];
  guest.on("incident", ({ seat, reason, own }) => {
    if (own) found.push({ seat, reason });
  });
  return found;
}

/** `act`를 하면 참가자 기기가 이름 없이 멈추고, 게임을 끝낸 확인도 같은 까닭으로 실패한다 */
export async function stopsUnnamed(
  room: Awaited<ReturnType<typeof asksAgain>>,
  act: () => unknown,
): Promise<void> {
  const found = foundBy(room.guest);
  await act();
  await until(() => found.length > 0);
  expect(found).toEqual([{ seat: null, reason: UNDONE_DIFFERS }]);
  expect(await room.verdict()).toEqual([{ ok: false, reason: UNDONE_DIFFERS }]);
}
