// @vitest-environment node
/** 여러 판을 둔 뒤 새로고침해도 앞 판의 섞은 덱을 모두 되살려 게임을 이어 가고, 게임 끝 검증을 통과한다 */
import {
  type NyrongppongBot,
  nyrongppongIntermediateBot,
} from "@game/nyrongppong-ai";
import { expect, it } from "vitest";

import type { AuditResult } from "@/net/guest-room";
import { type AnyGuest, type AnyHost, until } from "./fair-room-fixture";
import {
  openNyrongppong,
  reloadGuest,
  reloadHost,
  shown,
} from "./nyrongppong-reload-guest-fixture";

/** 새로고침하는 판. 한 사람에게서 직접 받아 맡아 두는 판의 수(`EARLY_DEALS` 8)보다 많다 */
const ROUND = 9;

/** 멈출 수 있으면 바로 멈춰 판을 짧게 끝낸다 */
const hurry: NyrongppongBot = {
  name: "hurry",
  decide: (view, rng) =>
    view.decision?.kind === "draw" && view.decision.canStop
      ? { type: "stop" }
      : nyrongppongIntermediateBot.decide(view, rng),
};

/** 판마다 이 기기가 가진 섞은 덱의 장수(없으면 0) */
async function decksOf(device: AnyHost | AnyGuest): Promise<number[]> {
  await device.fair?.device.settled();
  return Array.from(
    { length: ROUND },
    (_, i) => device.fair?.device.ledger((i + 1) * 64)?.deck.length ?? 0,
  );
}

it("아홉째 판에서 방장과 참가자가 차례로 새로고침해도 앞 판의 덱을 모두 되살리고 검증을 통과한다", async () => {
  const room = await openNyrongppong("many-rounds", 2, 1, {
    rounds: ROUND + 1,
    bot: hurry,
  });
  const { guests, clock, incidents, now, play } = room;
  await room.host.start();
  const roundOf = () => shown(now.host)?.roundNumber ?? 0;
  await until(() => room.guest.match !== null, "첫 화면");
  await play(() => roundOf() === ROUND);
  const decks = Array(ROUND).fill(48);

  await reloadHost(room);
  expect(await decksOf(now.host)).toEqual(decks);

  const { fresh, audits } = await reloadGuest(
    { ...room, host: now.host },
    room.guest,
  );
  guests[0] = fresh as AnyGuest;
  expect(await decksOf(guests[0])).toEqual(decks);

  const steps = now.host.match?.actionLog().length ?? 0;
  await play(() => (now.host.match?.actionLog().length ?? 0) > steps);
  now.host.abandon();
  await until(() => {
    if (audits.length > 0) return true;
    clock.advance(1_000);
    return false;
  }, "게임 끝 검증");
  expect(audits).toEqual<AuditResult[]>([{ ok: true }]);
  expect(incidents).toEqual([]);
});
