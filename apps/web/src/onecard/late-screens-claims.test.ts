// @vitest-environment node
/** 화면을 늦게 여는 참가자: 닿은 화면이 아직 보이지 않아도 정직한 방장의 외침 발표를 그대로 받아들인다 */
import { describe, expect, it } from "vitest";

import { type AnyGuest, until } from "@/hwatu/fair-room-fixture";
import { cryptoIdle } from "@/net/crypto-idle-fixture";
import { SCREENS_DIFFER } from "@/net/fair-verify";
import { resultOf } from "@/net/fold-start-fixture";
import { keepStore } from "@/net/stale-store-fixture";

import {
  gathered,
  type OnecardRoom,
  reloadHost,
  startOnecard,
  stateOf,
  toNextBoard,
  viewOf,
} from "./brink-fixture";

/** 이제부터 참가자에게 닿는 화면을 보이지 않게 붙잡는다. 돌려준 함수를 부르면 차례대로 보인다 */
function opensLate(guest: AnyGuest) {
  const seat = guest as unknown as { deliver(...args: unknown[]): void };
  const deliver = seat.deliver.bind(seat);
  const late: unknown[][] = [];
  seat.deliver = (...args) => {
    late.push(args);
  };
  return () => {
    seat.deliver = deliver;
    for (const args of late.splice(0)) deliver(...args);
  };
}

/** 방장이 둔다. 참가자에게는 그 화면이 닿기만 하고 보이지 않는다 */
async function hostMovesUnseen(room: OnecardRoom) {
  const { host, guest } = room;
  while (stateOf(host).turn !== 0) await toNextBoard(room);
  const { turnNo } = stateOf(host);
  const open = opensLate(guest);
  host.match?.submit({ type: "draw" });
  await until(() => stateOf(host).turnNo > turnNo, "방장이 둠");
  await cryptoIdle();
  expect(guest.claims?.latestSeen()).toBe(turnNo);
  return open;
}

/** 다음에 돌아올 방장이 보내는 화면을 붙잡는다. 돌려준 함수를 부르면 차례대로 닿는다 */
function holdsScreens({ net }: OnecardRoom) {
  const join = net.join.bind(net);
  const held: (() => void)[] = [];
  let holding = true;
  net.join = (id) => {
    net.join = join;
    const transport = join(id);
    const send = transport.send.bind(transport);
    transport.send = (message, to) => {
      if (holding && (message as { t?: string }).t === "snapshot")
        held.push(() => send(message, to));
      else send(message, to);
    };
    return transport;
  };
  return () => {
    holding = false;
    for (const pass of held.splice(0)) pass();
  };
}

/** 참가자가 끊긴 사이 `meanwhile`을 하고, 같은 방장과 다시 이어진다. 끊기기 전에 붙잡힌 화면은 닿지 않는다 */
async function cutsWhile(
  { net }: OnecardRoom,
  arrive: () => void,
  meanwhile: () => Promise<void>,
) {
  net.disconnect("g0");
  await cryptoIdle();
  await meanwhile();
  arrive();
  await cryptoIdle();
  net.reconnect("g0");
}

/** 방장이 지금 판에 외치고, 참가자가 들은 발표의 판 번호를 모두 낸다 */
async function hostShouts(room: OnecardRoom) {
  const heard: number[] = [];
  room.guest.claims?.onResolved((r) => heard.push(r.at));
  room.clock.advance(300);
  room.host.claims?.claim({}, { rtMs: 300 });
  await gathered(room);
  return heard;
}

/** 방장의 이름이 나온 알림 */
const named = (room: OnecardRoom) =>
  room.incidents.filter((i) => i.seat === 0).map((i) => i.reason);

it.each([
  ["그대로 이어진 방", false],
  ["방장이 새로고침한 방", true],
])("닿은 화면이 보이기 전에 들은 발표: %s", async (_room, reloaded) => {
  const room = await startOnecard({ bankrupt: true });
  const open = await hostMovesUnseen(room);
  if (reloaded) await reloadHost(room);

  expect(await hostShouts(room)).toEqual([stateOf(room.host).turnNo]);
  open();
  await gathered(room);
  expect(room.incidents).toEqual([]);
});

it("발표의 판 번호가 이미 닿은 화면의 판보다 앞이면, 그 화면이 보이기 전이어도 이의한다", async () => {
  const room = await startOnecard({ bankrupt: true });
  await hostMovesUnseen(room);
  const { turnNo } = stateOf(room.host);
  // 방장이 발표에 앞 판의 번호를 적는다
  (room.host.claims as unknown as { latest: number }).latest = turnNo - 1;

  expect(await hostShouts(room)).toEqual([turnNo - 1]);
  expect(new Set(named(room))).toEqual(
    new Set([
      `방장 발표의 판 번호(${turnNo - 1})가 내가 받은 판(${turnNo})과 달라요.`,
    ]),
  );
});

it.each([
  ["화면이 닿은 뒤", false],
  ["화면이 닿기 전", true],
])(
  "앞 판으로 돌아온 방장의 발표를 그 판의 %s에 듣는다",
  async (_when, early) => {
    const room = await startOnecard({ bankrupt: true });
    while (stateOf(room.host).turn !== 0) await toNextBoard(room);
    keepStore(room.store as never);
    const back = stateOf(room.host).turnNo;
    const open = await hostMovesUnseen(room);

    const arrive = early ? holdsScreens(room) : () => {};
    await reloadHost(room);

    expect(await hostShouts(room)).toEqual([back]);
    arrive();
    await cryptoIdle();
    open();
    await gathered(room);
    expect(named(room)).toEqual([]);
  },
);

it.each([
  ["다시 새로고침한다", true],
  ["같은 연결로 다시 이어진다", false],
])(
  "돌아온 방장의 화면을 받지 못한 채 방장이 한 판 더 나아가 %s",
  async (_how, again) => {
    const room = await startOnecard({ bankrupt: true });
    while (stateOf(room.host).turn !== 0) await toNextBoard(room);
    const { turnNo } = stateOf(room.host);
    const arrive = holdsScreens(room);
    await reloadHost(room);
    expect(await hostShouts(room)).toEqual([turnNo]);
    const moves = async () => {
      room.host.match?.submit({ type: "draw" });
      await until(() => stateOf(room.host).turnNo > turnNo, "방장이 둠");
    };
    if (again) {
      await moves();
      await reloadHost(room);
    } else await cutsWhile(room, arrive, moves);

    await until(() => viewOf(room.guest).turnNo > turnNo, "나아간 화면");
    await gathered(room);
    expect(named(room)).toEqual([]);
  },
);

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
    const { store, guest } = room;
    if (!store) throw new Error("방장의 저장소가 없어요.");
    const load = store.load.bind(store);
    const kept = structuredClone(load());
    const back = stateOf(room.host).turnNo;
    await toNextBoard(room);
    const heard: number[] = [];
    guest.claims?.onResolved((r) => heard.push(r.at));

    const arrive = holdsScreens(room);
    store.load = () => kept;
    await reloadHost(room);
    store.load = load;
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

it("한 판 더의 첫 판들에서 들은 발표를 앞 게임의 판과 견주지 않는다", async () => {
  const room = await startOnecard({ bankrupt: true });
  while (stateOf(room.host).phase !== "over") await toNextBoard(room);
  await until(() => room.audits.length > 0, "끝 결과");
  expect(await resultOf(room.host.rematch())).toBe("시작");
  await until(
    () => room.guest.match !== null && viewOf(room.guest).turnNo === 0,
    "새 게임 첫 화면",
  );
  const open = await hostMovesUnseen(room);

  expect(await hostShouts(room)).toEqual([stateOf(room.host).turnNo]);
  open();
  await gathered(room);
  expect(room.incidents).toEqual([]);
});
