/** 화투: 내 패를 다 열기 전에 온 다른 기기의 준비 알림을 맡아 두었다가 쓴다 */
import { describe, expect, it } from "vitest";

import { ManualClock } from "./clock";
import type { Incident } from "./coordinator";
import { EARLY_DEALS, type FairDevice } from "./device";
import {
  HWATU_CARDS,
  HwatuCoordinator,
  type HwatuFairSpec,
  hwatuDealId,
  NOT_CHONGTONG,
} from "./hwatu-table";

/** 자리마다 다른 카드. 손패와 바닥에 같은 달이 넉 장 모이지 않는다 */
const cardAt = (slot: number) => HWATU_CARDS[(slot * 5) % 48] as string;
/** 바닥 여덟 자리(20~27)에 1월 넉 장이 있다 */
const fourOnFloor = (slot: number) => HWATU_CARDS[(slot + 28) % 48] as string;

/**
 * 맞고 방장(0번) 기기의 진행. 섞기 계산은 하지 않고, `open()`을 부르면 바닥과 0번 손패가 열린다. `redealt`에 든 섞기는 바닥에
 * 같은 달 넉 장이 깔린다
 */
function hostSide(redealt: number[] = []) {
  const incidents: Incident[] = [];
  let changed = () => {};
  let opened = false;
  const at = (deal: number, slot: number) =>
    redealt.includes(deal) ? fourOnFloor(slot) : cardAt(slot);
  const device = {
    id: 0,
    on: (kind: string, listener: () => void) => {
      if (kind === "cards") changed = listener;
    },
    start: () => {},
    assign: () => {},
    open: (deal: number, slot: number) =>
      opened && slot >= 20 && slot < 28 ? at(deal, slot) : null,
    myCards: (deal: number) =>
      new Map(
        opened
          ? Array.from({ length: 10 }, (_, s) => [s, at(deal, s)] as const)
          : [],
      ),
  };
  const spec = {
    layout: () => ({ hands: [10, 10], floor: 8 }),
    redealOnFour: true,
    chongtong: true,
  } as unknown as HwatuFairSpec<unknown, unknown, never, unknown, unknown>;
  const table = new HwatuCoordinator({
    spec,
    rules: null,
    seed: 1,
    device: device as unknown as FairDevice,
    deviceOf: (seat) => seat,
    devices: [0, 1],
    onIncident: (i) => incidents.push(i),
    onReady: () => {},
    clock: new ManualClock(),
  });
  const open = () => {
    opened = true;
    changed();
  };
  return { table, incidents, open };
}

const upTo = (count: number) => Array.from({ length: count }, (_, i) => i + 1);

describe("먼저 온 준비 알림", () => {
  it("방장이 새로고침해 앞 판의 준비를 모두 다시 받아도, 지금 판과 다음 판의 준비를 안다", () => {
    const { table, open } = hostSide();
    const all = upTo(20);
    for (const r of all) table.receiveReady(hwatuDealId(r, 0), 1, []);
    for (const r of all) table.beginRound(r);
    open();
    expect([19, 20].map((r) => table.readyAll(r))).toEqual([true, true]);
  });

  it("한 기기의 것은 뒤의 여덟 섞기만 맡고, 다른 기기의 것은 밀어내지 않는다", () => {
    const { table, open } = hostSide();
    const all = upTo(EARLY_DEALS + 2);
    table.receiveReady(hwatuDealId(1, 0), 2, []);
    // 온 차례와 상관없이 뒤의 섞기를 남긴다.
    for (const r of [...all].reverse())
      table.receiveReady(hwatuDealId(r, 0), 1, []);
    for (const r of all) table.beginRound(r);
    open();
    const known = (from: number) =>
      all.filter((r) => table.ctxOf(r)?.ready.has(from));
    expect(known(1)).toEqual(all.slice(2));
    expect(known(2)).toEqual([1]);
  });

  it("다시 섞은 판은 다시 섞은 뒤의 준비로 시작한다", () => {
    const { table, open } = hostSide([hwatuDealId(1, 0)]);
    table.receiveReady(hwatuDealId(1, 1), 1, []);
    table.beginRound(1);
    open();
    expect(table.dealOf(1)).toBe(hwatuDealId(1, 1));
    // 다시 섞은 카드가 열린다.
    open();
    expect(table.readyAll(1)).toBe(true);
  });

  it("같은 섞기의 준비가 다시 오면 마지막 것을 쓴다", () => {
    const { table, incidents, open } = hostSide();
    table.receiveReady(hwatuDealId(1, 0), 1, [10]);
    table.receiveReady(hwatuDealId(1, 0), 1, []);
    table.beginRound(1);
    open();
    expect(table.readyAll(1)).toBe(true);
    expect(incidents).toEqual([]);
  });

  it("섞기 번호가 정수가 아니면 맡지 않아, 앞서 온 것이 그대로 있다", () => {
    const { table, open } = hostSide();
    table.receiveReady(hwatuDealId(1, 0), 1, []);
    for (const n of upTo(EARLY_DEALS))
      table.receiveReady(hwatuDealId(1, 0) + n + 0.5, 1, []);
    table.beginRound(1);
    open();
    expect(table.readyAll(1)).toBe(true);
  });
});

describe("준비하며 보인 자리", () => {
  it.each([
    ["준비하기 전에", true],
    ["준비한 뒤에", false],
  ])(
    "%s 온 것이 덱보다 길면 49개까지만 남기고 총통이 아니라고 짚는다",
    (_when, early) => {
      const { table, incidents, open } = hostSide();
      // 1번 손패의 넉 장을 되풀이한다.
      const shown = upTo(1000).map((n) => 10 + (n % 4));
      const tell = () => table.receiveReady(hwatuDealId(1, 0), 1, shown);
      if (early) tell();
      table.beginRound(1);
      open();
      if (!early) tell();
      expect(table.ctxOf(1)?.ready.get(1)).toHaveLength(49);
      expect(incidents[0]).toEqual({ seat: 1, reason: NOT_CHONGTONG });
    },
  );
});
