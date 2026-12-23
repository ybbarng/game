// @vitest-environment jsdom
/**
 * 암호화방 방장이 게임 중간에 나가면 방은 끝내기를 기록에 남긴다(`HostRoom.finish`). 그 끝내기가 나간 방장의 내 기록과
 * 복기에 그만둔 게임으로 남지 않는다: 화면 저장소가 방보다 먼저 대국에서 떨어진다(`leaveMighty`·`leaveHearts`)
 */
import { presetRules } from "@game/mighty-engine";
import { beforeEach, expect, it } from "vitest";

import { leaveMighty } from "@/game/leave-play";
import { useGame } from "@/game/store";
import { setup as setupHearts } from "@/hearts/fair-room-fixture";
import { leaveHearts } from "@/hearts/leave-play";
import { heartsSession } from "@/hearts/session";
import { useHearts } from "@/hearts/store";
import { loadStats } from "@/stats/records";

import { setup as setupMighty, until } from "./fair-room-fixture";
import type { AuditResult } from "./guest-room";
import { onlineSession } from "./session";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

const KEY = "online:방#1";

const GAMES = {
  마이티: async () => {
    const room = await setupMighty(presetRules("standard2"), 1);
    const attach = (archived: () => null) => {
      onlineSession.host = room.host;
      const match = room.host.match;
      if (!match) throw new Error("대국이 없다");
      useGame.getState().attachOnline(match, ["방장", "손님"], {
        network: true,
        stats: { game: "mighty", mode: "online", key: KEY },
        archive: {
          game: "mighty",
          mode: "online",
          key: KEY,
          seat: 0,
          seatNames: null,
          source: archived,
        },
      });
    };
    return { ...room, attach, leave: leaveMighty };
  },
  하트: async () => {
    const room = await setupHearts(1);
    const attach = (archived: () => null) => {
      heartsSession.host = room.host as never;
      useHearts
        .getState()
        .attachOnline(room.host.match as never, ["방장", "손님"], {
          network: true,
          stats: { game: "hearts", mode: "online", key: KEY },
          archive: {
            game: "hearts",
            mode: "online",
            key: KEY,
            seat: 0,
            seatNames: null,
            source: archived,
          },
        });
    };
    return { ...room, attach, leave: leaveHearts };
  },
};

it.each(Object.entries(GAMES))(
  "%s: 게임 중간에 나간 방장에게 그만둔 게임 기록과 복기가 남지 않는다",
  async (_, open) => {
    const { host, guests, attach, leave } = await open();
    const [guest] = guests;
    if (!guest) throw new Error("참가자가 없다");
    const audits: AuditResult[] = [];
    guest.on("audit", (r) => audits.push(r));
    let archived = 0;
    await host.start();
    attach(() => {
      archived++;
      return null;
    });
    await until(() => guest.match !== null);

    leave();
    await until(() => audits.length > 0);

    expect(audits).toEqual([{ ok: true }]);
    expect(loadStats()).toMatchObject({ rounds: [], games: [] });
    expect(archived).toBe(0);
  },
);
