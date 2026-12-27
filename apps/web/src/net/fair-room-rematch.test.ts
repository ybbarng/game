// @vitest-environment node
import { presetRules } from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import type { ArchiveSource } from "@/review/recorder";

import type { FairLog } from "./fair-log";
import {
  hostBidsTop,
  playRounds,
  settleDevices,
  setup,
  until,
} from "./fair-room-fixture";
import type { AuditResult } from "./guest-room";
import { type FairMessage, fairGameOf } from "./protocol";

const rules = presetRules("standard5");

/** 기기 열쇠(섞기·자리 열쇠가 든 저장본) */
const keysOf = (device: { snapshotAll(): unknown } | undefined) =>
  JSON.stringify(device?.snapshotAll() ?? null);

describe("마이티 암호화방: 한 판 더", () => {
  it("새 게임은 새 열쇠로 다시 섞고, 나간 사람 자리는 컴퓨터가 앉으며, 두 게임 모두 검증을 통과한다", async () => {
    const { host, guests, incidents } = await setup(rules, 2);
    const [stay, gone] = guests;
    if (!stay || !gone) throw new Error("참가자가 둘이어야 한다");
    const audits: AuditResult[] = [];
    stay.on("audit", (r) => audits.push(r));
    const archives: ArchiveSource[] = [];
    stay.on("archive", (s) => archives.push(JSON.parse(JSON.stringify(s))));

    await host.start();
    await until(() => stay.match !== null && gone.match !== null);
    // 첫 게임은 첫 화면(함께 섞고 나눠 받은 뒤)에서 그만한다. 판을 끝까지 둔 앞 게임은 아래 시험이 본다.
    host.abandon();
    await until(() => audits.length === 1);
    expect(audits).toEqual([{ ok: true }]);
    const firstHostKeys = keysOf(host.fair?.device);
    const firstGuestKeys = keysOf(stay.fair?.device);
    const firstArchive = archives.at(-1);
    const firstCount = archives.length;
    const firstSeat = gone.seat ?? -1;

    // 한 사람은 판 끝에 나간다.
    gone.leave();
    await until(() => host.lobby().seats[firstSeat]?.connected === false);
    await settleDevices(host, [stay]);

    await host.rematch();
    await until(() => stay.match !== null && stay.gameNo === 2);
    expect(host.lobby().seats[firstSeat]?.kind).toBe("bot");
    // 방장·참가자 모두 새 기기 열쇠
    expect(keysOf(host.fair?.device)).not.toBe(firstHostKeys);
    expect(keysOf(stay.fair?.device)).not.toBe(firstGuestKeys);

    expect(await playRounds(host, [stay], 1, incidents, hostBidsTop)).toBe(1);
    host.abandon();
    await until(() => audits.length === 2);
    expect(audits[1]).toEqual({ ok: true });
    expect(incidents).toEqual([]);
    // 새 게임 복기 기록은 다른 시드로 따로 생기고, 앞 게임 기록을 다시 쓰지 않는다.
    const later = archives.slice(firstCount);
    expect(later.length).toBeGreaterThan(0);
    expect(new Set(later.map((a) => a.seed)).size).toBe(1);
    expect(later[0]?.seed).not.toBe(firstArchive?.seed);
    expect(archives.slice(0, firstCount).at(-1)).toEqual(firstArchive);
  });

  it("앞 게임에서 끝낸 판 번호를 새 게임에 가져가지 않는다: 새 게임 첫 판 도중에 그만둬도 검증을 통과한다", async () => {
    // 판 끝 기록은 참가자 기기마다 따로 센다. 앞 게임 판 하나를 끝까지 둬야 하니 가장 가벼운 2마(참가자 하나)로 본다.
    const { host, guests, incidents } = await setup(
      presetRules("standard2"),
      1,
    );
    const audits: AuditResult[] = [];
    for (const g of guests) g.on("audit", (r) => audits.push(r));
    await host.start();
    await until(() => guests.every((g) => g.match !== null));
    // 앞 게임은 첫 판을 끝까지 쳤다(참가자 기기는 「1판 끝」을 보았다).
    expect(await playRounds(host, guests, 1, incidents, hostBidsTop)).toBe(1);
    host.abandon();
    await until(() => audits.length === 1);
    expect(audits).toEqual([{ ok: true }]);
    await settleDevices(host, guests);
    const { fpLog } = host as unknown as { fpLog: FairLog };
    const guestDecks = () =>
      fpLog.items.flatMap(({ from, message }) =>
        from === 1 && message.k === "chain" ? [message] : [],
      );
    const firstTable = host.fair?.device as unknown as {
      emit(event: "deck", from: number, message: FairMessage): void;
    };
    const [firstDeck] = guestDecks();
    if (!firstDeck) throw new Error("앞 게임에서 참가자가 섞은 덱이 없다");

    await host.rematch();
    await until(() => guests.every((g) => g.match !== null && g.gameNo === 2));
    expect(host.match?.current().roundNumber).toBe(1);
    // 돌아온 참가자에게 다시 보낼 것도 새 게임의 것뿐이다. 앞 게임의 기기가 늦게 알린 덱도 적지 않는다.
    await until(() => guestDecks().length > 0);
    firstTable.emit("deck", 1, firstDeck);
    expect(guestDecks().map((m) => m.deck)).not.toContainEqual(firstDeck.deck);
    expect(new Set(fpLog.items.map((e) => fairGameOf(e.message)))).toEqual(
      new Set([2]),
    );
    host.abandon();
    await until(() => audits.length === 2);
    expect(audits[1]).toEqual({ ok: true });
    expect(incidents).toEqual([]);
  });
});
