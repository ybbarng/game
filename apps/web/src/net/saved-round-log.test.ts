// @vitest-environment node
/** 방장 탭에는 판 끝마다 보낸 기록을 길이로만 남기고, 새로고침한 방장은 보낸 그대로 되살린다 */
import { describe, expect, it } from "vitest";

import type { FairLog } from "./fair-log";
import { until } from "./fair-room-fixture";
import { openHearts } from "./host-reload-fixture";
import type { HostRoom } from "./host-room";
import { type FairItem, packEndings, unpackEndings } from "./host-store";
import { type FairMessage, tagFair } from "./protocol";
import { packRoundLog, unpackRoundLog } from "./saved-round-log";

const play = (seat: number, slot: number) => ({
  seat,
  action: { type: "play", slot },
});
const gameLog = [play(0, 3), play(1, 17), play(2, 40)];
const roundLog = (log: unknown[]) =>
  ({ from: 0, message: { t: "fp", k: "log", deal: 1, log } }) as never;

describe("판 끝 기록 하나", () => {
  it("게임 기록의 앞부분이면 길이만 남기고, 되돌리면 보낸 그대로다", () => {
    const sent = roundLog(gameLog.slice(0, 2));
    const kept = packRoundLog(sent, gameLog);
    expect(kept).toEqual({
      from: 0,
      message: { t: "fp", k: "log", deal: 1, upTo: 2 },
    });
    expect(unpackRoundLog(kept, gameLog)).toEqual(sent);
  });

  it("한 판 더로 이어 간 게임의 기록은 칸의 차례까지 보낸 그대로 되돌린다", () => {
    const message: FairMessage = {
      t: "fp",
      k: "log",
      deal: 1,
      log: gameLog.slice(0, 2) as never,
    };
    const sent = { from: 0, message: tagFair(message, 2) };
    const kept = packRoundLog(sent, gameLog);
    expect(kept.message).not.toHaveProperty("log");
    // `FairLog`는 글자까지 같은 메시지를 한 번만 적는다
    expect(JSON.stringify(unpackRoundLog(kept, gameLog))).toBe(
      JSON.stringify(sent),
    );
  });

  it("게임 기록의 앞부분이 아니면 행동까지 남긴다", () => {
    const other = roundLog([play(0, 4)]);
    expect(packRoundLog(other, gameLog)).toEqual(other);
  });

  it("행동까지 남긴 예전 저장본은 그대로 되살린다", () => {
    const old = roundLog(gameLog.slice(0, 2));
    expect(unpackRoundLog(old, gameLog)).toEqual(old);
  });
});

describe("앞 게임의 끝", () => {
  const relay = {
    t: "fpRelay",
    // 새로고침한 방장은 같은 행동을 따로 되살린 객체로 갖는다
    items: [roundLog(structuredClone(gameLog.slice(0, 2))), roundLog(gameLog)],
  };
  const audit = { t: "audit", reveals: [], commitments: [], log: gameLog };
  const ending = (messages: unknown[]) => [
    { seat: 1, gameNo: 1, commit: "약속", messages },
  ];
  const save = (messages: unknown[]) => {
    const saved = packEndings(ending(messages));
    if (!saved) throw new Error("남긴 것이 없다");
    return saved;
  };

  it("판 끝 기록은 게임 끝 기록의 몇째 행동까지인지만 남기고, 보낼 때는 처음 그대로다", () => {
    const saved = save([relay, audit]);
    expect(saved.messages[0]).toEqual({
      t: "fpRelay",
      items: [2, 3].map((upTo) => ({
        from: 0,
        message: { t: "fp", k: "log", deal: 1, upTo },
      })),
    });
    expect(JSON.stringify(unpackEndings(saved))).toBe(
      JSON.stringify(ending([relay, audit])),
    );
  });

  it("게임 끝 기록이 없으면 행동까지 남긴다", () => {
    expect(save([relay]).messages).toEqual([relay]);
    expect(unpackEndings(save([relay]))).toEqual(ending([relay]));
  });
});

const roundLogsOf = (items: readonly FairItem[]) =>
  items.filter(({ message }) => message.k === "log");

it("새로고침한 방장이 다시 보낼 판 끝 기록은 새로고침하기 전과 같다", async () => {
  const room = await openHearts();
  const logsOf = (host: HostRoom) =>
    roundLogsOf((host as unknown as { fpLog: FairLog }).fpLog.items);
  await room.host.start();
  await until(() => room.guest.match !== null);
  // 마지막 턴에 보낸 뒤 카드를 더 내 게임 기록이 그보다 길다
  const played = () => room.host.match?.actionLog().length ?? 0;
  await room.play(() => {
    const sent = logsOf(room.host)[0]?.message as { log: unknown[] };
    return sent !== undefined && played() > sent.log.length;
  });
  const before = logsOf(room.host);
  expect(before).toHaveLength(1);
  const saved = () => roundLogsOf(room.store.load()?.fair ?? []);
  await until(() => saved().length === 1);
  expect(saved()[0]?.message).not.toHaveProperty("log");

  const fresh = await room.reloadHost();

  expect(logsOf(fresh)).toEqual(before);
});
