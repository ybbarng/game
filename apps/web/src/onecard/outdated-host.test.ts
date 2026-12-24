// @vitest-environment node
/**
 * 원카드 암호화방: 배포 직후, 끝내는 걸음을 약속할 줄 모르는 예전 화면의 방장과 새 화면의 참가자가 한 방에 있다. 참가자는
 * 약속 없는 요청에 열쇠를 내지 않고, 방장이 새로고침해야 한다고 보인다. 방장이 새로고침하면 이어져 끝난다
 */
import { expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";
import { hostIsOutdated } from "@/net/protocol";
import { actsAsOldHost, countsOpenedKeys } from "@/net/unopened-round-fixture";

import {
  drawsLast,
  reloadHost,
  startOnecard,
  stateOf,
  toBrink,
} from "./brink-fixture";

it.each([
  ["방장이", 0],
  ["참가자가", 1],
] as const)(
  "%s 게임을 끝내는 걸음에서 멈추고, 방장이 새로고침하면 그 걸음으로 끝난다",
  async (_name, last) => {
    const room = await startOnecard({ bankrupt: true });
    const { host, guest, audits, incidents } = room;
    actsAsOldHost(host as never, room.store as never);
    // 자리 소식을 다시 보내 참가자가 예전 화면인 줄 안다
    (host as unknown as { broadcastLobby(): void }).broadcastLobby();
    await until(() => hostIsOutdated(guest.lobby), "예전 방장의 대기실 소식");
    const opened = countsOpenedKeys(guest as never);
    const stuck: boolean[] = [];
    guest.fair?.coordinator.keyWait?.onChange((_, oldHost) =>
      stuck.push(oldHost),
    );
    await toBrink(room, { last });
    (last === 0 ? host : guest).match?.submit({ type: "draw" });
    await until(() => stuck.length > 0, "예전 화면 안내");
    expect(stuck).toEqual([true]);
    expect(opened()).toBe(0);

    const fresh = await reloadHost(room);
    await until(() => stuck.length > 1, "안내 지움");
    expect(stuck).toEqual([true, false]);
    if (last === 0) fresh.match?.submit({ type: "draw" });
    await until(() => stateOf(fresh).phase === "over", "게임 끝");
    await until(() => audits.length > 0, "게임 끝 검증");
    expect(fresh.match?.actionLog().at(-1)).toMatchObject(drawsLast(last));
    expect(incidents).toEqual([]);
    expect(audits).toEqual([{ ok: true }]);
  },
);
