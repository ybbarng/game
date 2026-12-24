// @vitest-environment node
/** 고스톱 암호화방: 정직하게 보인 총통은 받아들인다 */
import { gostopBeginnerBot } from "@game/gostop-ai";
import { MATGO_RULES } from "@game/gostop-engine";
import { expect, it } from "vitest";

import { setupHwatu, until } from "@/hwatu/fair-room-fixture";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";

import { gostopRoomKit } from "./fair-table";

/** 맞고 한 판에서 이 씨앗이면 이 자리가 총통을 받는다 */
it.each([
  ["방장이", 0, "shown-four-103"],
  ["참가자가", 1, "shown-four-72"],
])(
  "%s 받은 총통은 받아들이고 아무도 짚지 않는다",
  async (_name, winner, seed) => {
    const room = await setupHwatu({
      kit: gostopRoomKit,
      rules: { ...MATGO_RULES, rounds: 1 },
      guests: 1,
      bot: gostopBeginnerBot,
      botLevel: 0,
      HostRoom: HostRoom as never,
      GuestRoom: GuestRoom as never,
      seed,
    });
    await room.host.start();
    await until(() => room.audits.length > 0, "검증 결과");
    expect(room.host.match?.current()).toMatchObject({
      result: { kind: "chongtong", winner },
    });
    expect(room.incidents).toEqual([]);
    expect(room.audits).toEqual([{ ok: true }]);
  },
);
