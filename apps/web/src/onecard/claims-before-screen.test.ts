// @vitest-environment node
/** 돌아온 방장의 첫 화면보다 외침 발표를 먼저 듣고 그 방장과 다시 이어진 참가자가 발표를 맞춰 본다 */
import type { Action } from "@game/onecard-engine";
import { describe, expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";
import { cryptoIdle } from "@/net/crypto-idle-fixture";
import { SCREENS_DIFFER } from "@/net/fair-verify";

import {
  gathered,
  type OnecardRoom,
  reloadHost,
  startOnecard,
  stateOf,
  toNextBoard,
  viewOf,
} from "./brink-fixture";
import { cutsWhile, holdsScreens, hostShouts } from "./late-screens-fixture";

const savedIn = ({ store }: OnecardRoom) => structuredClone(store?.load());

/** 방장이 저장본 `saved`로 돌아온다 */
async function returnsWith(
  room: OnecardRoom,
  saved: ReturnType<typeof savedIn>,
) {
  const { store } = room;
  if (!store || !saved) throw new Error("방장의 저장본이 없어요.");
  const load = store.load.bind(store);
  store.load = () => saved;
  await reloadHost(room);
  store.load = load;
}

describe("앞 판으로 돌아온 방장의 화면을 받지 못한 채 발표를 듣고, 나아간 방장과 다시 이어진다", () => {
  const WAYS = [
    ["암호화방, 다시 새로고침", false, true],
    ["암호화방, 같은 연결", false, false],
    ["일반방, 다시 새로고침", true, true],
    ["일반방, 같은 연결", true, false],
  ] as const;
  /** 참가자는 앞서 본 마지막 판에 외친다 */
  async function returnsTwice(plain: boolean, again: boolean) {
    const room = await startOnecard({ bankrupt: true, plain });
    while (stateOf(room.host).turn !== 0) await toNextBoard(room);
    const { guest } = room;
    const kept = savedIn(room);
    const back = stateOf(room.host).turnNo;
    await toNextBoard(room);
    const heard: number[] = [];
    guest.claims?.onResolved((r) => heard.push(r.at));

    const arrive = holdsScreens(room);
    await returnsWith(room, kept);
    room.clock.advance(300);
    guest.claims?.claim({}, { seen: back + 1, rtMs: 300 });
    await gathered(room);
    // 화면이 닿은 뒤에 본다
    expect(heard).toEqual([]);
    const moves = async () => {
      room.host.match?.submit({ type: "draw" });
      await until(() => stateOf(room.host).turnNo > back, "방장이 둠");
    };
    if (again) {
      await moves();
      await reloadHost(room);
    } else await cutsWhile(room, arrive, moves);
    await until(() => heard.length > 0, "발표");
    expect(heard).toEqual([back]);
    await gathered(room);
    return room;
  }

  it.each(WAYS)(
    "%s: 이의하지 않고, 끝 결과는 「확인하지 못함」이다",
    async (_way, plain, again) => {
      const room = await returnsTwice(plain, again);
      while (stateOf(room.host).phase !== "over") await toNextBoard(room);
      await until(() => room.audits.length > 0, "끝 결과");
      expect(room.audits).toEqual([{ ok: true, unchecked: SCREENS_DIFFER }]);
      expect(room.incidents).toEqual([]);
    },
  );
});

it.each([
  ["일반방", true, "tie-4", false],
  ["암호화방", false, "tie-15", false],
  ["일반방, 화면을 받기 전에 한 번 더 이어짐", true, "tie-4", true],
])(
  "새로고침한 방장과 다시 이어져도 동점 외침의 순서를 그대로 받아들인다: %s",
  async (_room, plain, seed, cut) => {
    const room = await startOnecard({ bankrupt: true, plain, seed });
    const lastCard = () =>
      viewOf(room.host).moves.find((m) => m.type === "play");
    // 방장이 두 장을 들고, 내면 한 장이 남는 차례까지
    while (
      stateOf(room.host).turn !== 0 ||
      viewOf(room.host).hand.length !== 2 ||
      !lastCard()
    ) {
      if (stateOf(room.host).phase === "over")
        throw new Error("방장이 한 장을 남길 차례가 오지 않은 채 끝났어요.");
      await toNextBoard(room, true);
    }
    const back = stateOf(room.host).turnNo;
    const before = savedIn(room);
    await toNextBoard(room);
    const seen = savedIn(room);
    await toNextBoard(room);

    holdsScreens(room);
    await returnsWith(room, before);
    room.host.match?.submit(lastCard() as Action);
    await until(() => stateOf(room.host).turnNo > back, "방장이 다시 둠");
    const orders: number[][] = [];
    room.host.claims?.onResolved((r) =>
      orders.push(r.entries.map((e) => e.claim.seat)),
    );
    room.clock.advance(300);
    for (const [seat, { claims }] of [room.host, room.guest].entries()) {
      // 한 장인 사람이 없는 판이라면 함께 뽑아 1번이 먼저인 아이디다
      const hub = claims as unknown as { options: { newId(): string } };
      hub.options.newId = () => `shout-c${seat}`;
      claims?.claim({}, { seen: back + 1, rtMs: 300 });
    }
    await cryptoIdle();
    await gathered(room);
    // 한 장인 방장이 먼저다. 참가자가 처음 본 판에서는 아무도 한 장이 아니다
    expect(orders).toEqual([[0, 1]]);

    const arrive = cut ? holdsScreens(room) : () => {};
    await returnsWith(room, seen);
    if (cut) await cutsWhile(room, arrive, async () => {});
    await until(
      () => viewOf(room.guest).version === stateOf(room.host).version,
      "이어진 화면",
    );
    await cryptoIdle();
    expect(room.incidents).toEqual([]);
  },
);

it("끊긴 사이 발표된 외침은 듣지 못한 것으로 보고 끝 기록과 맞춰 본다", async () => {
  const room = await startOnecard({ bankrupt: true, plain: true });
  while (stateOf(room.host).turn !== 0) await toNextBoard(room);
  const kept = savedIn(room);
  const back = stateOf(room.host).turnNo;
  await toNextBoard(room);
  const arrive = holdsScreens(room);
  await returnsWith(room, kept);

  const announced: number[] = [];
  room.host.claims?.onResolved((r) => announced.push(r.at));
  // 화면을 기다리는 동안이라 아직 맞춰 보지 않는다
  expect(await hostShouts(room)).toEqual([]);
  await cutsWhile(room, arrive, async () => {
    await hostShouts(room);
  });
  expect(announced).toEqual([back, back]);
  while (stateOf(room.host).phase !== "over") await toNextBoard(room);
  await until(() => room.audits.length > 0, "끝 결과");
  // 돌아온 방장의 첫 화면이 닿지 않아, 참가자는 방장이 어느 화면으로 돌아왔는지 모른다
  expect(room.audits).toEqual([
    { ok: false, reason: "게임 중 받은 2번째 화면이 기록과 맞지 않아요." },
  ]);
});
