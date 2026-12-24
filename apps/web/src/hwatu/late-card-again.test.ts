// @vitest-environment node
/**
 * 고스톱 암호화방: 낸 카드의 열쇠가 늦어 거절된 참가자가 다른 카드를 내고, 다음 차례에 그 카드를 다시 낸다. 그 카드는 이미
 * 모두에게 열려 방장이 보내는 화면에 이름으로 실리지만, 정직한 방장이 더미를 미리 연 것으로 보지 않는다
 */
import { KEY_WAIT_MS } from "@game/fair-play";
import { gostopBeginnerBot } from "@game/gostop-ai";
import {
  type Action,
  GOSTOP3_RULES,
  type GostopView,
} from "@game/gostop-engine";
import { expect, it } from "vitest";

import { gostopRoomKit } from "@/gostop/fair-table";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import { holdsFromHost } from "@/net/unopened-round-fixture";

import {
  type AnyGuest,
  playHwatu,
  setupHwatu,
  until,
} from "./fair-room-fixture";

const play = (card: string): Action => ({ type: "play", card });

it("열쇠가 늦어 거절된 카드를 다음 차례에 다시 내도 정직한 방장을 짚지 않는다", async () => {
  const { host, guests, incidents, clock } = await setupHwatu({
    kit: gostopRoomKit,
    rules: GOSTOP3_RULES,
    guests: 1,
    bot: gostopBeginnerBot,
    botLevel: 0,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
  });
  const guest = guests[0] as AnyGuest;
  const shown = () => guest.match?.current() as GostopView;
  const myTurn = () => shown().decision?.kind === "play";
  await host.start();
  await until(() => guest.match !== null, "첫 화면");
  await until(myTurn, "참가자 차례");
  const [card, other] = shown().hand as [string, string];

  const late = holdsFromHost(
    guest as never,
    (m) => m.k === "keys" && m.reason === "play",
  );
  let refused = false;
  guest.on("rejected", () => {
    refused = true;
  });
  guest.match?.submit(play(card));
  await until(() => late.count() > 0, "늦는 열쇠");
  await until(() => {
    clock.advance(KEY_WAIT_MS);
    return refused;
  }, "거절");
  late.release();

  const wanted = [play(other), play(card)];
  const played = () =>
    host.match?.actionLog().filter((e) => e.seat === guest.seat) ?? [];
  await playHwatu({
    host,
    guests,
    bot: {
      ...gostopBeginnerBot,
      decide: (view: GostopView, options) =>
        view.mySeat === guest.seat && view.decision?.kind === "play"
          ? (wanted.shift() as Action)
          : gostopBeginnerBot.decide(view, options),
    } as typeof gostopBeginnerBot,
    incidents,
    done: () =>
      played().some(
        (e) => (e.action as Action & { card?: string }).card === card,
      ),
  });
  expect(incidents).toEqual([]);
});
