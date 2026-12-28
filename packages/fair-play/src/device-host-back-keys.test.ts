/** 이어져 있는 방장이 여는 값을 다르게 다시 내면 방장을 짚고, 새로고침해 돌아온 방장이면 이름 없이 멈춘다 */
import { describe, expect, it } from "vitest";

import type { FairWire } from "./device";
import { network } from "./device-fixture";
import { DECK, dealt, type Found, OWNERS } from "./device-host-back-fixture";
import { IDS } from "./device-split-fixture";
import { UNDONE_DIFFERS } from "./key-release";

/** 2번이 0번에게 나눠 받은 자리 */
const SLOT = 2;

/** 방장이 낸, 맞지 않는 여는 값 */
const wrong = (slot: number, to?: number) =>
  ({
    t: "fp",
    deal: 1,
    from: 0,
    keys: [[slot, "1"]],
    ...(to === undefined
      ? { k: "keys", reason: "play" }
      : { k: "handover", to }),
  }) as unknown as FairWire;

type Room = Awaited<ReturnType<typeof dealt>>;
const pass = async ({ devices, settle }: Room) => {
  devices[0]?.handover(1, [0], 1);
  await settle();
};
const play = async ({ devices, settle }: Room) => {
  devices[1]?.reveal(1, [0], "play");
  await settle();
};

/** 방장의 여는 값 둘이 다르다. 앞의 것(`first`)과 뒤의 것(`next`) 사이에 방장이 새로고침할 수 있다. `to`번이 찾는다 */
const ROUTES = {
  "나눠 준 카드": {
    slot: SLOT,
    to: 2,
    first: async () => {},
    next: async ({ devices }: Room) => devices[2]?.receive(wrong(SLOT), 0),
    verb: ["낸", "냈"],
  },
  "1번에게 넘긴 카드": {
    slot: 0,
    to: 1,
    first: pass,
    next: async ({ devices }: Room) => devices[1]?.receive(wrong(0, 1), 0),
    verb: ["준", "줬"],
  },
  "넘겨받은 1번이 이미 낸 카드": {
    slot: 0,
    to: 2,
    first: async (room: Room) => {
      await pass(room);
      await play(room);
    },
    next: async ({ devices }: Room) => devices[2]?.receive(wrong(0), 0),
    verb: ["낸", "냈"],
  },
  "넘겨받은 1번이 나중에 낸 카드": {
    slot: 0,
    to: 2,
    first: async (room: Room) => {
      await pass(room);
      room.devices[2]?.receive(wrong(0), 0);
      await room.settle();
    },
    next: play,
    verb: ["낸", "냈"],
  },
} as const;

describe.each(Object.entries(ROUTES))(
  "방장의 여는 값이 서로 다르면: %s",
  (_route, { slot, to, first, next, verb: [gave, giving] }) => {
    it.each([
      [
        "연결이 그대로면 방장을 짚는다",
        "h1",
        `자리 ${slot}의 카드를 여는 값을 앞서 ${gave} 것과 다르게 ${giving}어요.`,
        0,
      ],
      ["연결이 바뀌었으면 이름 없이 멈춘다", "h2", UNDONE_DIFFERS, null],
    ])("%s", async (_name, now, reason, culprit) => {
      const room = await dealt(IDS);
      await first(room);
      room.link.now = now;
      await next(room);
      await room.settle();
      expect(room.found.at(-1)).toEqual([to, reason, culprit]);
    });
  },
);

it("판이 시작되기 전에 들어 맡아 둔 여는 값도 들을 때의 연결로 견준다", async () => {
  const link = { now: "h1" };
  const found: Found[] = [];
  const { devices, settle } = network(IDS, { hostLink: () => link.now });
  devices[2]?.receive(wrong(SLOT), 0);
  await settle();
  link.now = "h2";
  for (const d of devices) {
    d.on("problem", (_deal, reason, culprit) =>
      found.push([d.id, reason, culprit]),
    );
    d.start(1, IDS, DECK);
    d.assign(1, OWNERS);
  }
  await settle();
  expect(found[0]).toEqual([2, UNDONE_DIFFERS, null]);
});

it("돌아온 방장이 전과 같은 덱과 여는 값을 다시 보내면 멈추지 않는다", async () => {
  const { devices, found, link, saidByHost, settle } = await dealt([0, 1, 2]);
  link.now = "h2";
  for (const d of devices.slice(1)) {
    d.receive(saidByHost("chain"), 0);
    d.receive(saidByHost("keys"), 0);
  }
  await settle();
  expect(found).toEqual([]);
});
