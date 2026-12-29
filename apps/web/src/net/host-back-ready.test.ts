// @vitest-environment node
/** 새로고침한 방장은 남긴 카드 열쇠를 모두 되살린 뒤에 참가자의 행동에 답한다 */
import { type FairDevice, hwatuDealId, onecardDealId } from "@game/fair-play";
import { expect, it } from "vitest";

import { type AnyHost, until } from "@/hwatu/fair-room-fixture";
import {
  openNyrongppong,
  reloadHost as reloadNyrongppongHost,
} from "@/hwatu/nyrongppong-reload-guest-fixture";
import { reloadHost, startOnecard, toBrink } from "@/onecard/brink-fixture";

interface HostTable {
  device: FairDevice;
  prepare(state: unknown, seat: number, action: object): Promise<unknown>;
}

/** 참가자가 낸 카드의 자리 */
const playedIn = (host: AnyHost) =>
  (host.match?.actionLog() ?? [])
    .filter((e) => e.seat === 1)
    .flatMap((e) => (e.action as { fairSlots?: number[] }).fairSlots ?? []);

/** 참가자가 카드를 낸 방. `reload`는 방장이 새로고침해 돌아온 바로 그때의 방장과, 참가자가 다시 이어지기를 기다리는 일 */
const ROOMS = {
  원카드: async () => {
    const room = await startOnecard({ bankrupt: true });
    await toBrink(room);
    return {
      played: playedIn(room.host),
      deal: onecardDealId(1, 0),
      reload() {
        const linked = reloadHost(room);
        return { host: room.host, linked };
      },
    };
  },
  나이롱뽕: async () => {
    const room = await openNyrongppong("낸 카드");
    await room.now.host.start();
    await until(() => room.guest.match !== null, "첫 화면");
    await room.play(() => playedIn(room.now.host).length === 2);
    return {
      played: playedIn(room.now.host),
      deal: hwatuDealId(1, 0),
      reload() {
        const linked = reloadNyrongppongHost(room);
        return { host: room.now.host, linked };
      },
    };
  },
};

it.each(["원카드", "나이롱뽕"] as const)(
  "%s: 참가자가 낸 카드를 모두 다시 연 뒤에 답한다",
  async (game) => {
    const { played, deal, reload } = await ROOMS[game]();
    expect(played).not.toEqual([]);

    const { host, linked } = reload();
    const fair = host.fair as unknown as HostTable;
    await fair.prepare(host.match?.rawState(), 1, { type: "없음" });
    expect(played.filter((s) => fair.device.open(deal, s) === null)).toEqual(
      [],
    );
    await linked;
  },
);
