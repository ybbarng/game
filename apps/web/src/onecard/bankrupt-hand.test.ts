// @vitest-environment node
/** 원카드 암호화방: 파산해 나간 사람의 패를 버린 카드와 함께 다시 섞어, 도는 카드가 줄지 않는다 */
import { onecardDealId } from "@game/fair-play";
import { expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";
import { slipsInSnapshot } from "@/net/unopened-round-fixture";

import {
  BANKRUPT_AT,
  move,
  playOut,
  refills,
  startScarce,
  toEmptyDeck,
} from "./bankrupt-hand-fixture";
import { stateOf, turnShown } from "./brink-fixture";

it.each([
  ["참가자가", 1, 2],
  ["방장이", 0, 1],
] as const)(
  "%s 파산한 뒤 다시 섞으면 그 패도 새 더미에 들어가고, 게임이 끝나 모두 통과한다",
  async (_name, seat, drawer) => {
    const room = await startScarce();
    const { host, guest, audits, incidents } = room;
    await toEmptyDeck(room, seat);
    const { pile } = stateOf(host);
    const before = refills(guest).length;
    await move(room, () => undefined);
    await playOut(room, drawer);
    // 버린 더미의 맨 위만 남는다
    expect(refills(guest)[before]).toBe(pile.length - 1 + BANKRUPT_AT);
    await until(() => audits.length === 2, "게임 끝 검증");
    expect(incidents).toEqual([]);
    expect(audits).toEqual([{ ok: true }, { ok: true }]);
  },
);

it("파산했다는 화면을 받아도, 스스로 센 손패가 파산하는 장 수보다 적으면 제 패를 열지 않는다", async () => {
  const room = await startScarce();
  const { host, guest } = room;
  await turnShown(host, room.guests);
  const forged = slipsInSnapshot(host as never, (view) =>
    view.mySeat === 1 ? { ...view, phase: "reshuffle", bankrupt: [1] } : null,
  );
  host.match?.submit({ type: "draw" });
  await until(() => forged.done(), "파산했다는 화면");
  // 받은 화면을 다 처리하고 한 수를 더 둔 뒤에 본다. 패를 여는 일이 있었으면 그사이 기기에 맡겼고, 기기가 마칠 때까지 기다린다
  const seat = guest.fair as unknown as { settled(): Promise<void> };
  await seat.settled();
  await move(room, () => undefined);
  await guest.fair?.device.settled();
  const ledger = guest.fair?.device.ledger(onecardDealId(1, 0));
  const hand = [5, 6, 7, 8, 9];
  expect(hand.filter((slot) => ledger?.has(slot, 1))).toEqual([]);
});
