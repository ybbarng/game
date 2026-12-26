// @vitest-environment node
// 게임 진행을 탭에 다 남기지 못한 채 새로고침한 참가자가 게임 끝에 듣는 결과
import type { Incident } from "@game/fair-play";
import { heuristicBot } from "@game/mighty-ai";
import { afterEach, describe, expect, it, vi } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";

import { hears } from "./called-back-fixture";
import { type FairSaved, MOVES_LOST, NOT_SAVED } from "./guest-room";
import { FALSE_REJECTION } from "./rejection";
import { fairStoreFor, saveSeatToken } from "./session";
import { openRoom, type StartRoom } from "./start-room-fixture";
import { hostRejects } from "./unopened-round-fixture";

afterEach(() => {
  vi.unstubAllGlobals();
});

const FOUND: Incident = { seat: 0, reason: "섞기 증명이 맞지 않아요." };

/** 탭에 남긴 것을 이렇게 바꾸고 새로고침한다 */
async function reloadWith(
  room: StartRoom,
  change: (saved: FairSaved) => Partial<FairSaved>,
) {
  const { fairStore } = room.a as unknown as {
    fairStore: { load(): FairSaved; save(saved: FairSaved): void };
  };
  const saved = fairStore.load();
  fairStore.save({ ...saved, ...change(saved) });
  await room.reload("facts");
}

/** 철수가 행동을 `count`개 보내 결과를 들을 때까지 둔다 */
async function play({ host, a }: StartRoom, count: number) {
  await until(() => {
    if (a.match?.sent.length === count && !a.match.awaiting()) return true;
    const mine = host.match?.current();
    if (mine?.decision)
      host.match?.submit(heuristicBot.decide(mine, { seed: 1 }));
    const his = a.match?.current();
    if (his?.decision && !a.match?.awaiting() && a.match?.sent.length !== count)
      a.match?.submit(heuristicBot.decide(his, { seed: 1 }));
    return false;
  }, "철수의 행동");
}

it("모두 확인하지는 못했다고 알리고, 한 번 알린 뒤 다음 게임에서는 알리지 않는다", async () => {
  const room = await openRoom({ fair: true });
  await room.start();
  await reloadWith(room, () => ({ unsaved: true }));
  await room.reload("facts");
  await room.end();
  expect(room.audits).toEqual([{ ok: true, unchecked: NOT_SAVED }]);

  await room.host.rematch();
  await until(() => room.a.match !== null, "다음 게임");
  room.host.abandon();
  await until(() => room.audits.length > 1, "다음 게임의 결과");
  expect(room.audits[1]).toEqual({ ok: true });
});

it("새로고침하기 전에 찾은 문제가 남아 있으면 그 문제를 알린다", async () => {
  const room = await openRoom({ fair: true });
  await room.start();
  await reloadWith(room, () => ({ unsaved: true, foundIncident: FOUND }));
  expect(await room.finish()).toEqual([{ ok: false, reason: FOUND.reason }]);
});

it("결과를 듣고 새로고침해도 다음 게임에서는 알리지 않는다", async () => {
  const room = await openRoom({ fair: true });
  await room.start();
  await reloadWith(room, () => ({ unsaved: true, noteLost: true }));
  await room.end();
  await until(() => room.a.keptStart?.over === true, "끝난 것을 남김");
  await room.reload("facts");
  await until(() => room.audits.length === 2, "다시 들은 결과");
  // 다시 들은 결과를 지워, 방장이 앞 게임의 끝을 다시 보내지 못한 것과 같게 한다.
  Object.assign(room.a, { audited: false, match: null });
  const heard = hears(room.a);
  await room.host.rematch();
  await until(() => room.a.gameNo === 2 && room.a.match !== null, "다음 게임");
  room.host.abandon();
  await until(() => heard.length > 0, "다음 게임의 결과");
  expect(heard).toEqual([{ ok: true }]);
});

it("표시가 앞 게임에서 넘어왔어도 이 게임에서 한 행동은 그대로 확인한다", async () => {
  const room = await openRoom({ fair: true });
  await room.start();
  Object.assign(room.a, { unsaved: true });
  const decision = () => room.a.match?.current().decision;
  await until(() => {
    const mine = room.host.match?.current();
    if (mine?.decision)
      room.host.match?.submit(heuristicBot.decide(mine, { seed: 1 }));
    return decision() != null;
  }, "철수의 차례");
  const view = room.a.match?.current();
  if (!view) throw new Error("화면이 없다");
  const action = heuristicBot.decide(view, { seed: 1 });
  const lies = hostRejects(room.host as never, room.a, action.type, () => ({
    why: "busy",
  }));
  let rejected = false;
  room.a.on("rejected", () => {
    rejected = true;
  });
  room.a.match?.submit(action);
  await until(() => rejected, "거절");
  expect(lies.count()).toBe(1);
  expect(await room.finish()).toEqual([{ ok: false, reason: FALSE_REJECTION }]);
});

/** 철수의 탭에 제품이 쓰는 저장소를 잇는다. `fill`을 부르면 꽉 차서 같은 크기로만 고쳐 적을 수 있다 */
function realStore(room: StartRoom) {
  const boxes = new Map<string, string>();
  let full = false;
  vi.stubGlobal("sessionStorage", {
    getItem: (key: string) => boxes.get(key) ?? null,
    removeItem: (key: string) => boxes.delete(key),
    setItem: (key: string, value: string) => {
      if (full && value.length !== boxes.get(key)?.length)
        throw new DOMException("가득 참", "QuotaExceededError");
      boxes.set(key, value);
    },
  });
  const { token, secret } = room.a;
  saveSeatToken("k3m9x2", { token: token ?? "", secret, noted: true });
  const store = fairStoreFor("k3m9x2");
  store.open();
  Object.assign((room.a as unknown as { fairStore: object }).fairStore, store);
  return {
    store,
    fill: () => {
      full = true;
    },
    loseNote: () => boxes.delete("mighty-note-k3m9x2"),
  };
}

it("새로고침하지 않았으면 작은 칸이 사라져도 이어받은 게임으로 보지 않는다", async () => {
  const room = await openRoom({ fair: true });
  realStore(room).loseNote();
  await room.start();
  expect(room.a).toMatchObject({ resumedFair: false });
  expect(await room.finish()).toEqual([{ ok: true }]);
});

it("탭 저장소가 도중에 꽉 찼으면 모두 확인하지는 못했다고 알린다", async () => {
  const room = await openRoom({ fair: true });
  const { store, fill } = realStore(room);
  await room.start();
  await play(room, 1);
  fill();
  await play(room, 2);
  expect(store.load()).toMatchObject({ unsaved: true, sent: { length: 1 } });
  await room.reload("facts");
  expect(await room.finish()).toEqual([{ ok: true, unchecked: NOT_SAVED }]);
});

describe("첫 게임을 마친 뒤 탭 저장소가 꽉 찼으면", () => {
  /** 둘째 게임의 첫 저장부터 실패한다 */
  async function secondGame() {
    const room = await openRoom({ fair: true });
    const { fill } = realStore(room);
    await room.start();
    await room.end();
    expect(room.audits).toEqual([{ ok: true }]);
    room.a.on("rematch", fill);
    await room.host.rematch();
    await until(
      () => room.a.gameNo === 2 && room.a.match !== null,
      "둘째 게임",
    );
    return room;
  }
  const secondResult = async (room: StartRoom) => {
    room.host.abandon();
    await until(() => room.audits.length > 1, "둘째 게임의 결과");
    return room.audits.slice(1);
  };

  it("둘째 게임에서 찾은 문제를 새로고침한 뒤에도 알린다", async () => {
    const room = await secondGame();
    room.a.fair?.coordinator.incident(FOUND);
    await room.reload("facts");
    expect(await secondResult(room)).toEqual([
      { ok: false, reason: FOUND.reason },
    ]);
  });

  it("문제가 없던 둘째 게임은 새로고침한 뒤 모두 확인하지는 못했다고 알린다", async () => {
    const room = await secondGame();
    await play(room, 1);
    await room.reload("facts");
    await play(room, 2);
    expect(await secondResult(room)).toEqual([
      { ok: true, unchecked: NOT_SAVED },
    ]);
  });
});

it("거절당한 것과 다음 행동을 모두 남기지 못했어도 방장을 짚지 않는다", async () => {
  const room = await openRoom({ fair: true });
  const { store, fill } = realStore(room);
  await room.start();
  await play(room, 1);
  await until(() => {
    const mine = room.host.match?.current();
    if (mine?.decision)
      room.host.match?.submit(heuristicBot.decide(mine, { seed: 1 }));
    return room.a.match?.current().decision != null;
  }, "철수의 차례");
  let rejected = false;
  room.a.on("rejected", () => {
    rejected = true;
  });
  // 카드를 낼 차례에 공약을 포기해 엔진이 거절한다
  room.a.match?.submit({ type: "pass" });
  await until(() => store.load()?.sent.length === 2, "남긴 행동");
  expect(rejected).toBe(false);
  fill();
  await until(() => rejected, "거절");
  await play(room, 2);
  await room.reload("facts");
  await play(room, 3);
  expect(await room.finish()).toEqual([{ ok: true, unchecked: NOT_SAVED }]);
});

it("일반방에서는 내가 한 행동을 확인하지 못했다고만 알린다", async () => {
  const room = await openRoom();
  await room.start();
  await play(room, 2);
  await reloadWith(room, ({ sent }) => ({
    unsaved: true,
    sent: sent.slice(-1),
    lost: 1,
  }));
  expect(await room.finish()).toEqual([{ ok: true, unchecked: MOVES_LOST }]);
});
