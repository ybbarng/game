// @vitest-environment node
/** 고스톱 암호화방: 총통은 보인 카드로 확인하고, 판이 끝났는지는 진짜 카드로 다시 본다 */
import { checkHwatuReplay, NOT_ROUND_END } from "@game/fair-play";
import { gostopBeginnerBot } from "@game/gostop-ai";
import { type Action, createMatch, MATGO_RULES } from "@game/gostop-engine";
import { expect, it } from "vitest";

import { setupHwatu, until } from "@/hwatu/fair-room-fixture";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";

import { gostopFair } from "./fair";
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

it.each([0, 1])(
  "끝나지 않은 판에 %i번 자리의 「계속」이 기록돼 있으면 누른 사람이 아니라 방장을 짚는다",
  (seat) => {
    const { hands, floor, deck } = createMatch(MATGO_RULES, 1).state;
    expect(
      checkHwatuReplay(
        gostopFair,
        MATGO_RULES,
        1,
        [{ seat, action: { type: "continue" } as Action }],
        new Map([[1, { preset: { hands, floor, deck } }]]),
      ),
    ).toEqual({ ok: false, index: 0, seat: 0, reason: NOT_ROUND_END });
  },
);
