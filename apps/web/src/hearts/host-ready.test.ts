// @vitest-environment node
/** 새로고침한 하트 방장은 남은 카드를 모두 되살린 뒤에 행동을 처리한다 */
import { expect, it } from "vitest";

import { resultOf } from "@/net/fold-start-fixture";
import { hostReloader } from "@/net/host-reloader-fixture";
import type { HostRoom } from "@/net/host-room";
import { memoryHostStore } from "@/net/host-store";
import { reloadTab } from "@/net/reload-tab";

import { hostOptions, playUntil, setup, until } from "./fair-room-fixture";

/** 한 판에 끝나지 않는 점수 */
const LONG = 100;

interface HeartsState {
  roundNumber: number;
  round: { phase: string; hands: string[][] };
}
interface HostTable {
  device: { revealAll(deal: number): void };
  prepare(state: unknown, seat: number, action: object): Promise<unknown>;
}
const tableOf = (host: unknown) =>
  (host as HostRoom).fair as unknown as HostTable;
const stateOf = (host: HostRoom) =>
  host.match?.rawState() as HeartsState | undefined;

/** 아직 열지 않은 카드는 자리 번호로만 있다 */
const unopened = (host: HostRoom) =>
  stateOf(host)
    ?.round.hands.flat()
    .filter((card) => card.startsWith("?"));

/** 방장이 첫 판의 남은 카드를 열기 시작한 때에 새로고침했다 */
async function returned() {
  const store = memoryHostStore();
  const tab = reloadTab(store);
  const room = await setup(1, tab.store, undefined, LONG);
  const { guests, incidents, clock } = room;
  const reloadHost = hostReloader({
    ...room,
    store,
    tab,
    options: (kept, random) => hostOptions(clock, kept, LONG, random),
  });
  expect(await resultOf(room.host.start())).toBe("시작");
  await until(() => guests[0]?.match !== null);
  let opening = false;
  tableOf(room.host).device.revealAll = () => {
    opening = true;
  };
  await playUntil(
    room.host as never,
    guests as never,
    () => opening,
    incidents,
  );
  const host = await reloadHost();
  return { host, guests, incidents };
}

it("하트: 돌아온 방장은 남은 카드를 모두 되살린 뒤에 답한다", async () => {
  const { host, incidents } = await returned();
  expect(unopened(host)).toHaveLength(4);
  await tableOf(host).prepare(stateOf(host), 1, { type: "없음" });
  expect(unopened(host)).toEqual([]);
  expect(incidents).toEqual([]);
});

it("하트: 돌아온 방장과 다음 판을 이어 친다", async () => {
  const { host, guests, incidents } = await returned();
  await playUntil(
    host as never,
    guests as never,
    () => {
      const state = stateOf(host);
      return state?.roundNumber === 2 && state.round.phase === "play";
    },
    incidents,
  );
  expect(incidents).toEqual([]);
});
