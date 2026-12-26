// @vitest-environment node
/**
 * 원카드 암호화방: 버린 카드가 한 장뿐이라, 다시 섞은 그 한 장을 먹고 파산하자마자 더미가 또 빈다. 앞 다시 섞기가 끝나기
 * 전에 다음 다시 섞기가 파산한 패를 기다린다
 */
import { KEY_ASK_MS } from "@game/fair-play";
import { expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";
import { holdsFromHost } from "@/net/unopened-round-fixture";

import {
  BANKRUPT_AT,
  move,
  playOut,
  refills,
  startScarce,
} from "./bankrupt-hand-fixture";
import { type OnecardRoom, stateOf, viewOf } from "./brink-fixture";

/** 첫 참가자(1번 자리)가 다시 섞은 한 장을 먹고 파산할 차례까지. 씨앗은 그 차례가 빨리 오는 것으로 골랐다 */
async function toLastCard(room: OnecardRoom) {
  for (;;) {
    const { turn, phase, hands, deck, pile, version, bankrupt } = stateOf(
      room.host,
    );
    const full = hands[1]?.length === BANKRUPT_AT - 1;
    const dry = phase === "play" && deck.length === 0;
    if (turn === 1 && full && dry && pile.length === 2) return;
    if (version > 80 || bankrupt.length > 0)
      throw new Error("이 씨앗으로는 그 차례가 오지 않는다");
    await move(room, (seat, play) => {
      if (seat === 1) return full ? play : undefined;
      if (full)
        return seat === 0 && dry && pile.length === 1 ? play : undefined;
      return (hands[seat]?.length ?? 0) > 3 ? play : undefined;
    });
  }
}

it("먹은 카드를 아직 섞는 중이면, 다 섞인 뒤에 패를 열어 이어진다", async () => {
  const room = await startScarce({ seed: "s1" });
  const { host, guests, guest, clock, audits, incidents } = room;
  await toLastCard(room);
  const [, other] = guests;
  const before = refills(host).length;
  const chain = holdsFromHost(other as never, (m) => m.k === "chain");
  expect(guest.match?.submit({ type: "draw" })).toEqual({ ok: true });
  await until(() => viewOf(other as never).decision === "turn", "다음 차례");
  expect(other?.match?.submit({ type: "draw" })).toEqual({ ok: true });
  await until(
    () => stateOf(host).phase === "reshuffle" && chain.count() > 0,
    "파산한 뒤 다시 섞기",
  );
  await host.fair?.device.settled();
  await guest.fair?.device.settled();
  // 섞을 차례인 사람을 기다린다. 파산한 사람이 패를 열지 않는다고 알리지 않는다
  const late: number[][] = [];
  host.fair?.coordinator.keyWait?.onChange((devices) => late.push(devices));
  clock.advance(KEY_ASK_MS);
  expect(late).toEqual([]);
  chain.release();
  await playOut(room, 2);
  expect(refills(host).slice(before, before + 2)).toEqual([1, BANKRUPT_AT]);
  await until(() => audits.length === 2, "게임 끝 검증");
  expect(incidents).toEqual([]);
  expect(audits).toEqual([{ ok: true }, { ok: true }]);
});
