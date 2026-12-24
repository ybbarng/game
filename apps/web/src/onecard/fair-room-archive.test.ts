// @vitest-environment node
// 원카드 암호화방 시험은 판을 섞고 증명하느라 무거워, 시험마다 파일을 나눠 동시에 돈다(fair-room.test.ts 끝까지 둔 판)
import type { OnecardState, OnecardView } from "@game/onecard-engine";
import { describe, expect, it } from "vitest";

import { type AnyGuest, setupHwatu, until } from "@/hwatu/fair-room-fixture";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import type { ArchiveSource } from "@/review/recorder";
import { replayArchive } from "@/review/replay";
import { checkedStats } from "@/stats/checked";

import { onecardBotFor, toKitBot } from "./bots";
import { onecardKit } from "./kit";
import { playToEnd, SHORT_RULES, shortKit } from "./short-game-fixture";

const TARGET = { game: "onecard", mode: "online", key: "online:room" } as const;

/** 다시 섞기까지 하고 끝난 게임의 참가자 기록과 끝 화면 */
async function finishedGame() {
  const { host, guests, incidents, audits } = await setupHwatu({
    kit: shortKit,
    rules: SHORT_RULES,
    guests: 1,
    bot: toKitBot(onecardBotFor(1)),
    botLevel: 1,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
  });
  const guest = guests[0] as AnyGuest;
  const sources: ArchiveSource[] = [];
  guest.on("archive", (source) => sources.push(source));
  await host.start();
  await until(() => guest.match !== null, "참가자 첫 화면");
  await playToEnd(host, guest, incidents);
  void host.finish();
  await until(() => audits.length === 1, "게임 끝 검증");
  expect(audits).toEqual([{ ok: true }]);
  return {
    source: sources.at(-1) as ArchiveSource,
    seat: guest.seat as number,
    end: guest.match?.current() as OnecardView,
  };
}

describe("원카드 암호화방의 기록을 다시 돌리면", () => {
  it("다시 섞은 뒤의 카드까지 끝 화면과 같고, 내 판·게임 기록도 나온다", async () => {
    const { source, seat, end } = await finishedGame();
    const { states, error } = replayArchive(onecardKit, source);
    expect(error).toBeNull();
    const last = states.at(-1) as OnecardState;
    expect(last.reshuffles).toBeGreaterThan(0);
    expect(onecardKit.viewOf(last, seat).result).toEqual(end.result);

    const checked = checkedStats(onecardKit, source, seat, TARGET);
    const rank = end.result?.ranks[seat];
    expect(checked).toMatchObject({
      whole: true,
      rounds: [{ id: "online:room:1", data: { rank } }],
      games: [{ id: "online:room", data: { rank, retired: false } }],
    });
  });

  it("다시 섞은 더미가 열리지 않았으면 그 앞까지만 돌린다", async () => {
    const { source, seat } = await finishedGame();
    const deal = source.deals?.[1] as object;
    const closed = { ...source, deals: { 1: { ...deal, refills: [] } } };
    const { states, error } = replayArchive(onecardKit, closed);
    expect(error).toBeNull();
    expect((states.at(-1) as OnecardState).phase).toBe("reshuffle");
    expect(checkedStats(onecardKit, closed, seat, TARGET)).toEqual({
      whole: false,
      rounds: [],
      games: [],
    });
  });

  it("덱이 열리기 전에 그만둔 게임은 판 없이 그만둔 게임으로 남는다", () => {
    const quit = {
      rules: SHORT_RULES,
      seed: 7,
      log: [{ seat: 0, action: { type: "retire" } }],
      deals: {},
    };
    expect(checkedStats(onecardKit, quit, 1, TARGET)).toMatchObject({
      whole: false,
      rounds: [],
      games: [{ id: "online:room", data: { retired: true } }],
    });
  });
});
