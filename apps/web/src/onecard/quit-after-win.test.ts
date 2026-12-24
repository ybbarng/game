// @vitest-environment node
/**
 * 원카드 암호화방: 고친 방장이 게임을 이긴 뒤에, 다시 계산을 피하려고 버린 카드를 또 다시 섞다 만 것처럼 꾸미고 그만둔 화면을
 * 보낸다. 끝난 화면을 이미 받은 참가자는 다시 섞던 중에 그만둔 게임으로 봐주지 않는다
 */
import { type OnecardDeck, onecardReshuffleMessage } from "@game/fair-play";
import { expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";
import { holdsFromHost } from "@/net/unopened-round-fixture";

import { startOnecard, stateOf, viewOf } from "./brink-fixture";
import { playToEnd } from "./short-game-fixture";

it("이긴 뒤에 다시 섞다 그만둔 것처럼 꾸며도 게임 끝 검증이 통과하지 않는다", async () => {
  const room = await startOnecard();
  const { host, guest, incidents, audits, clock } = room;
  const log = holdsFromHost(host as never, (m) => m.t === "audit");
  await playToEnd(host, guest, incidents);
  await until(() => log.count() > 0, "게임 끝 기록");
  await until(() => viewOf(guest).phase === "over", "이긴 화면");

  const send = (message: object) => host.transport.send(message as never, "g0");
  const { deck } = guest.fair as unknown as { deck: OnecardDeck };
  const pieces = deck.dealsOf(1).length;
  const last = deck.rounds.get(1)?.segments.at(-1);
  for (const slot of last?.pile.slice(last.next) ?? [])
    send({ t: "fp", k: "deck", deal: last?.dealId, slot, to: 0 });
  const used = stateOf(host).pile.slice(0, -1);
  send(onecardReshuffleMessage(1, pieces, used as never));
  const match = host.match as unknown as {
    viewFor(seat: number): object;
    log: { seat: number; action: object }[];
  };
  send({
    t: "snapshot",
    view: { ...match.viewFor(1), retired: true },
    events: [],
  });
  match.log.push({ seat: 0, action: { type: "retire" } });
  log.release();
  await until(() => {
    if (audits.length > 0) return true;
    clock.advance(1_000);
    return false;
  }, "게임 끝 검증");
  expect(audits.map((a) => a.ok)).toEqual([false]);
  expect(incidents.map((i) => i.reason)).toContain(
    "방장이 끝난 게임의 카드를 다시 섞으려 했어요.",
  );
});
