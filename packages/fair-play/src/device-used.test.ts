/** 기기는 다른 사람에게 직접 받아 쓴 섞은 덱과, 대신 내어 카드를 연 열쇠를 알린다 */
import { expect, it } from "vitest";

import { type FairDevice, type FairWire, groupOf } from "./device";
import {
  TEST_DECK as DECK,
  network,
  TEST_OWNERS as OWNERS,
} from "./device-fixture";
import { IDS, isChain, named, room } from "./device-split-fixture";

type Chain = Extract<FairWire, { k: "chain" }>;
type Keys = Extract<FairWire, { k: "keys" }>;

const NOT_NUMBER = "덱 값이 숫자가 아니에요.";

/** `device`가 받아 썼다고 알린 덱 */
function usedDecks(device: FairDevice) {
  const used: { from: number; message: Chain }[] = [];
  device.on("deck", (from, message) => used.push({ from, message }));
  return used;
}

it("다른 두 사람의 덱을 차례마다 하나씩, 보낸 그대로 알린다", async () => {
  const sent: { from: number; message: Chain }[] = [];
  const net = room((message, from, to) => {
    if (to === 0 && message.k === "chain") sent.push({ from, message });
    return message;
  });
  const used = usedDecks(net.devices[0]);
  net.begin();
  await net.settle();
  expect(used.map(({ from, message }) => [from, message.stage])).toEqual([
    [1, "shuffle"],
    [2, "shuffle"],
    [1, "relock"],
    [2, "relock"],
  ]);
  expect(used.map((e) => JSON.stringify(e))).toEqual(
    sent.map((e) => JSON.stringify(e)),
  );
});

it("같은 차례에 둘째로 온 덱과 남의 차례라고 보낸 덱은 알리지 않고, 모르는 칸은 옮기지 않는다", async () => {
  const net = room();
  const [host] = net.devices;
  const used = usedDecks(host);
  const receive = host.receive.bind(host);
  let first: Chain | undefined;
  host.receive = (message, from) => {
    if (from !== 1 || !isChain(message, "shuffle")) {
      receive(message, from);
      return;
    }
    first = message as Chain;
    receive({ ...first, index: 2 }, 1);
    receive({ ...first, note: "덧붙인 말" } as Chain, 1);
    receive({ ...first, deck: [...first.deck].reverse() }, 1);
  };
  net.begin();
  await net.settle();
  const shuffled = used.filter((e) => isChain(e.message, "shuffle"));
  expect(shuffled.filter((e) => e.from === 1)).toEqual([
    { from: 1, message: first },
  ]);
  expect(shuffled.map((e) => e.message.index)).toEqual([1, 2]);
});

it("값 앞에 0을 덧댄 덱도 받아 쓰고, 덧댄 것 없이 알린다", async () => {
  const pad = (hex: string) => hex.padStart(400, "0");
  const net = room((m, from) =>
    from === 1 && m.k === "chain"
      ? { ...m, deck: m.deck.map(pad), ...(m.v ? { v: pad(m.v) } : {}) }
      : m,
  );
  const used = usedDecks(net.devices[0]);
  net.begin();
  await net.settle();
  expect(net.found).toEqual([]);
  expect(used.map((e) => e.from)).toEqual([1, 2, 1, 2]);
  for (const { message } of used)
    for (const hex of [...message.deck, message.v ?? "1"])
      expect(hex).toMatch(/^[1-9a-f][0-9a-f]{0,63}$/);
});

it("새로고침한 방장이 저장해 둔 덱과 방장이 전해 준 덱은 알리지 않는다", async () => {
  const net = room();
  const [host] = net.devices;
  const used = usedDecks(host);
  const receive = host.receive.bind(host);
  host.receive = (message, from) => receive(message, from, true);
  net.begin();
  await net.settle();
  expect(host.ledger(1)?.deck).toHaveLength(DECK.length);
  expect(used).toEqual([]);
});

it.each<[string, string, (message: Chain) => Chain]>([
  [
    "카드",
    "shuffle",
    (m) => ({ ...m, deck: ["1".repeat(65), ...m.deck.slice(1)] }),
  ],
  ["nc", "shuffle", (m) => ({ ...m, nc: "1".repeat(65) })],
  ["in", "shuffle", (m) => ({ ...m, in: "1".repeat(65) })],
  ["v", "relock", (m) => ({ ...m, v: "1".repeat(65) })],
])(
  "덱에 실린 %s 값이 군의 원소보다 길면 쓰지 않고 보낸 사람을 짚는다",
  async (_name, stage, changed) => {
    const net = room((m, from) =>
      from === 1 && isChain(m, stage) ? changed(m as Chain) : m,
    );
    const used = usedDecks(net.devices[0]);
    net.begin();
    await net.settle();
    expect(
      used.filter((e) => e.from === 1 && e.message.stage === stage),
    ).toEqual([]);
    expect(net.found).toContainEqual([0, NOT_NUMBER, 1]);
    expect(named(net.found)).toEqual([1]);
  },
);

/** 1번이 나눠 받아 2번에게 넘기는 자리 */
const SLOT = 4;

/** 2번이 넘겨받은 카드를 낸 뒤 0번이 알린, 대신 낸 열쇠. `heard`는 0번이 받는 것을 바꾼다 */
async function standIns(
  heard: (message: Keys, receive: (m: Keys, told?: boolean) => void) => void,
) {
  const net = network([...IDS], {
    passedTo: (_deal, slot) => (slot === SLOT ? { from: 1, to: 2 } : null),
  });
  const [host, owner, other] = net.devices as [
    FairDevice,
    FairDevice,
    FairDevice,
  ];
  const told: { from: number; message: Keys }[] = [];
  host.on("stoodIn", (from, message) => told.push({ from, message }));
  const receive = host.receive.bind(host);
  let sent: Keys | undefined;
  host.receive = (message, from) => {
    if (message.k !== "keys" || message.of === undefined) {
      receive(message, from);
      return;
    }
    sent = message;
    heard(message, (m, relayed) => receive(m, from, relayed));
  };
  for (const d of net.devices) {
    d.start(1, [...IDS], DECK);
    d.assign(1, OWNERS);
  }
  await net.settle();
  owner.handover(1, [SLOT], 2);
  await net.settle();
  other.reveal(1, [SLOT], "play");
  await net.settle();
  return { told, key: sent?.keys[0], opened: host.missingKeys(1, SLOT) };
}

it.each<[string, Parameters<typeof standIns>[0]]>([
  ["한 번 와도", (message, receive) => receive(message)],
  [
    "틀린 값이 먼저 오고 맞는 값이 두 번 와도",
    (message, receive) => {
      receive({ ...message, keys: [[SLOT, "1"]] });
      receive(message);
      receive(message);
    },
  ],
  [
    "군의 크기를 더한 값으로 와도",
    (message, receive) => {
      const { q } = groupOf("r255");
      receive({
        ...message,
        keys: message.keys.map(([slot, hex]) => [
          slot,
          (BigInt(`0x${hex}`) + q * 1000n).toString(16),
        ]),
      });
    },
  ],
])("대신 낸 열쇠가 %s, 카드를 연 값을 한 번 알린다", async (_name, heard) => {
  const { told, key } = await standIns(heard);
  expect(told).toEqual([
    {
      from: 2,
      message: {
        t: "fp",
        k: "keys",
        deal: 1,
        from: 2,
        of: 1,
        reason: "play",
        keys: [key],
      },
    },
  ]);
});

it("방장이 전해 준 대신 낸 열쇠로 카드가 열리면 알리지 않는다", async () => {
  const { told, opened } = await standIns((message, receive) =>
    receive(message, true),
  );
  expect(opened).toEqual([]);
  expect(told).toEqual([]);
});
