/** 새로고침한 참가자는 하고 있던 판을 처음 들은 방장 연결을 이어서 안다 */
import { describe, expect, it } from "vitest";

import type { FairDevice } from "./device";
import { network } from "./device-fixture";
import {
  type Chain,
  DECK,
  dealt,
  type Found,
  OWNERS,
} from "./device-host-back-fixture";
import { IDS, isChain, SPLIT } from "./device-split-fixture";
import { UNDONE_DIFFERS } from "./key-release";
import type { PartySnapshot } from "./protocol";

type Kept = Record<number, PartySnapshot>;
const copy = (kept: Kept) => JSON.parse(JSON.stringify(kept)) as Kept;

/**
 * 세 기기의 방. 2번은 `apart`번 판에서 방장이 섞은 덱을 1번과 다르게 듣는다. `start`는 돌려준 기기들로 그 판을 시작한다
 */
function threeOf(apart: number) {
  const link = { now: "h1" };
  const found: Found[] = [];
  const net = network(IDS, {
    hostLink: () => link.now,
    miss: (message, from, to) => {
      if (!isChain(message, "shuffle") || message.deal !== apart) return false;
      if (from !== 0 || to !== 2) return false;
      const { deck, ...rest } = message as Chain;
      net.devices[2]?.receive({ ...rest, deck: [...deck].reverse() }, 0);
      return true;
    },
  });
  const start = (deal: number, devices: readonly FairDevice[]) => {
    for (const d of devices) {
      d.start(deal, IDS, DECK);
      d.assign(deal, OWNERS);
    }
  };
  /** 2번이 새로고침해 돌아온다 */
  const back = (kept: Kept, lostUpTo?: number) => {
    const fresh = net.reload(2, copy(kept), lostUpTo);
    fresh.on("problem", (_deal, reason, culprit) =>
      found.push([2, reason, culprit]),
    );
    return fresh;
  };
  return { ...net, link, found, start, back };
}

describe("판을 시작하고 제 차례를 섞기 전에 새로고침한 참가자가 다른 덱을 들으면", () => {
  it.each([
    ["방장 연결이 그대로면 덱이 다르다고 알린다", "h1", SPLIT],
    ["방장도 새로고침했으면 이름 없이 멈춘다", "h2", UNDONE_DIFFERS],
  ])("%s", async (_what, now, reason) => {
    const { devices, link, found, start, back, settle } = threeOf(1);
    const guest = devices[2] as FairDevice;
    let tab: Kept = {};
    guest.on("persist", () => {
      tab = copy(guest.snapshotAll());
    });
    start(1, [guest]);
    link.now = now;
    back(tab);
    start(1, devices);
    await settle();
    expect(found[0]).toEqual([2, reason, null]);
  });
});

it("이어받고 아직 다시 시작하지 않은 판은 다음에 남길 때도 그대로 남는다", async () => {
  const { devices, reload } = await dealt(IDS);
  const kept = copy((devices[2] as FairDevice).snapshotAll());
  expect(kept[1]?.steps).toHaveLength(2);
  expect(reload(2, copy(kept)).snapshotAll()).toEqual(kept);
});

describe("탭에 다 남기지 못하고 새로고침한 참가자가 다른 덱을 들으면", () => {
  it.each([
    ["하고 있었을 수 있는 판에서는 이름 없이 멈춘다", 1, UNDONE_DIFFERS],
    ["돌아와 새 판을 섞은 뒤의 판에서는 덱이 다르다고 알린다", 2, SPLIT],
  ])("%s", async (_what, apart, reason) => {
    const { devices, found, start, back, settle } = threeOf(apart);
    back({}, Number.POSITIVE_INFINITY);
    for (let deal = 1; deal <= apart; deal++) {
      expect(found).toEqual([]);
      start(deal, devices);
      await settle();
    }
    expect(found[0]).toEqual([2, reason, null]);
  });
});
