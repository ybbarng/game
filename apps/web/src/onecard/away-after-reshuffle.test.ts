// @vitest-environment node
/**
 * 원카드 암호화방: 버린 카드를 다시 섞어 치던 게임이 끝나는 순간에 참가자 하나가 끊겨, 다시 섞은 카드가 열리지 않은 채 방장이
 * 그만둔다. 남은 참가자에게 누구 연결이 끊겨 확인하지 못했는지 알린다. 섞는 중에 멈춘 게임은 quit-while-reshuffling.test.ts가
 * 본다
 */
import type { OnecardDeck } from "@game/fair-play";
import { expect, it } from "vitest";

import { type AnyGuest, setupHwatu, until } from "@/hwatu/fair-room-fixture";
import { HOST_WITHHELD } from "@/net/end-verdict";
import { type AuditResult, GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import { hidesHostKeys, losesUntilBack } from "@/net/unopened-round-fixture";

import { onecardBotFor, toKitBot } from "./bots";
import { stateOf, viewOf } from "./brink-fixture";
import { onecardFair } from "./fair";
import { onecardFairTableOf } from "./fair-table";
import { onecardKit } from "./kit";
import { SHORT_RULES } from "./short-game-fixture";

/** 특수 카드 없는 스물한 장: 셋이 다섯 장씩, 펼칠 카드 하나, 더미 다섯 */
const DECK = (["H", "D", "S"] as const).flatMap((suit) =>
  (["3", "4", "5", "6", "8", "9", "10"] as const).map(
    (rank) => `${suit}${rank}` as const,
  ),
);

/**
 * 다시 섞은 뒤 누군가 마지막 카드를 내, 둘째 참가자가 다시 섞은 카드의 열쇠를 보내다 끊긴 때까지. `hostHides`면 고친 방장이
 * 다시 섞은 카드의 제 열쇠도 숨긴다
 */
async function losesSecondAtEnd({ hostHides = false } = {}) {
  const room = await setupHwatu({
    kit: {
      ...onecardKit,
      fairTable: onecardFairTableOf({ ...onecardFair, deckCards: DECK }),
    },
    rules: { ...SHORT_RULES, players: 3 },
    bot: toKitBot(onecardBotFor(1)),
    botLevel: 1,
    guests: 2,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
  });
  const { host, guests, net, incidents } = room;
  const [first, second] = guests as [AnyGuest, AnyGuest];
  await host.start();
  await until(() => guests.every((g) => g.match !== null), "첫 화면");
  const { deck } = first.fair as unknown as { deck: OnecardDeck };
  const [dealt] = deck.dealsOf(1);
  const again = (deal: unknown) => deal !== dealt;
  const lost = losesUntilBack(
    second as never,
    (m) => m.k === "keys" && m.reason === "audit" && again(m.deal),
  );
  if (hostHides) hidesHostKeys(host as never, again);
  while (lost.count() === 0) {
    const { version, turn, hands, reshuffles } = stateOf(host);
    if (version > 60) throw new Error("이 씨앗으로는 게임이 끝나지 않는다");
    await until(
      () => guests.every((g) => viewOf(g).version === version),
      "같은 화면",
    );
    // 다시 섞기 전에는 방장이 먹기만 하고, 참가자는 마지막 카드를 남겨 둔다
    const mayPlay =
      (reshuffles ?? 0) > 0 || (turn !== 0 && (hands[turn]?.length ?? 0) > 1);
    const mover = [host, first, second][turn];
    const play = viewOf(mover as AnyGuest).moves.find((m) => m.type === "play");
    mover?.match?.submit((mayPlay && play) || { type: "draw" });
    await until(
      () => stateOf(host).version !== version || lost.count() > 0,
      "다음 걸음",
    );
    expect(incidents).toEqual([]);
  }
  net.disconnect("g1");
  return { ...room, first };
}

/** 방장이 그만둔 뒤 남은 참가자가 본 결과 */
async function verdictAfterQuit({
  host,
  first,
  clock,
}: Awaited<ReturnType<typeof losesSecondAtEnd>>): Promise<AuditResult[]> {
  const audits: AuditResult[] = [];
  first.on("audit", (r) => audits.push(r));
  await first.fair?.device.settled();
  host.abandon();
  await until(() => {
    if (audits.length > 0) return true;
    clock.advance(1_000);
    return false;
  }, "게임 끝 검증");
  return audits;
}

it("다시 섞은 카드를 열어 주지 못하고 끊긴 참가자가 있으면, 누구 연결이 끊겨 확인하지 못했는지 알린다", async () => {
  const room = await losesSecondAtEnd();
  expect(await verdictAfterQuit(room)).toEqual([
    {
      ok: true,
      unchecked: "손님1님 연결이 끊겨 이 판을 확인하지 못했어요.",
    },
  ]);
  expect(room.incidents).toEqual([]);
});

it("방장이 다시 섞은 카드를 치는 동안 열어 놓고 끝에 나머지를 숨겼으면, 끊긴 참가자 탓이 아니라 방장을 짚는다", async () => {
  const room = await losesSecondAtEnd({ hostHides: true });
  expect(await verdictAfterQuit(room)).toEqual([
    { ok: false, reason: HOST_WITHHELD },
  ]);
  expect(room.incidents).toEqual([]);
});
