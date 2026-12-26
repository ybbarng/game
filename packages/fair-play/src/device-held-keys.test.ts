/**
 * 1번이 넘긴 카드를 2번이 내며 1번 몫의 여는 값을 대신 냈는데, 그 값으로 카드가 열리지 않을 때. 증명으로 틀린 사람을 가릴 수
 * 있으면 바로 알리고, 없으면 1번의 값을 기다린다
 */
import { expect, it } from "vitest";

import { KEY_ASK_MS, KEY_WAIT_MS } from "./clock";
import { FairDevice, type FairWire } from "./device";
import {
  TEST_DECK as DECK,
  network,
  TEST_OWNERS as OWNERS,
} from "./device-fixture";
import { KeyWait, lackingPlays } from "./key-wait";

/** 1번이 나눠 받아 2번에게 넘기는 자리 */
const SLOT = 4;

type Keys = Extract<FairWire, { k: "keys" }>;

const isStandIn = (m: FairWire): m is Keys => m.k === "keys" && m.of === 1;
const bare = ({ proofs: _, ...message }: Keys): Keys => message;
const wrong = (message: Keys): Keys => ({ ...message, keys: [[SLOT, "1"]] });

/** 2번이 1번 몫이라며 증명 없이 낸 틀린 값 */
const WRONG: Keys = {
  t: "fp",
  k: "keys",
  deal: 1,
  from: 2,
  of: 1,
  reason: "play",
  keys: [[SLOT, "1"]],
};

/**
 * 네 기기가 한 판을 나누고 1번이 `SLOT`을 2번에게 넘긴 뒤. `rewrite`는 보내는 메시지를 바꾸고, `toHost`는 0번이 받는 것만
 * 바꾼다(null이면 닿지 않는다). `problems`는 0번이 알린 것이다
 */
async function passed(
  rewrite: (message: FairWire, from: number) => FairWire = (m) => m,
  toHost: (message: FairWire, from: number) => FairWire | null = (m) => m,
) {
  const net = network([0, 1, 2, 3], {
    rewrite,
    passedTo: (_deal, slot) => (slot === SLOT ? { from: 1, to: 2 } : null),
  });
  const [host, owner, other] = net.devices as [
    FairDevice,
    FairDevice,
    FairDevice,
    FairDevice,
  ];
  const receive = host.receive.bind(host);
  host.receive = (message, from, relayed) => {
    const got = toHost(message, from);
    if (got) receive(got, from, relayed);
  };
  const problems: [reason: string, culprit: number | null][] = [];
  host.on("problem", (_deal, reason, culprit) =>
    problems.push([reason, culprit]),
  );
  for (const d of net.devices) {
    d.start(1, [0, 1, 2, 3], DECK);
    d.assign(1, OWNERS);
  }
  await net.settle();
  const card = owner.myCards(1).get(SLOT);
  expect(card).toBeDefined();
  const pass = async () => {
    owner.handover(1, [SLOT], 2);
    await net.settle();
  };
  const play = async () => {
    other.reveal(1, [SLOT], "play");
    await net.settle();
  };
  return { ...net, host, owner, other, card, problems, pass, play };
}

/** 3번이 나눠 준 `SLOT`의 값이 0번에게만 틀리게 닿는다 */
const wrongFromThird =
  (proven: boolean) =>
  (message: FairWire, from: number): FairWire => {
    if (from !== 3 || message.k !== "keys") return message;
    const keys = message.keys.map(([slot, key]): [number, string] => [
      slot,
      slot === SLOT ? "1" : key,
    ]);
    return proven ? { ...message, keys } : bare({ ...message, keys });
  };

it("2번이 증명 없이 맞는 값을 냈는데 3번이 준 값이 틀려 열리지 않으면, 바로 3번을 짚는다", async () => {
  const room = await passed(
    (m) => (isStandIn(m) ? bare(m) : m),
    wrongFromThird(true),
  );
  await room.pass();
  await room.play();
  expect(room.problems).toEqual([
    [expect.stringContaining("카드를 잠글 때 쓴 값과 달라요."), 3],
  ]);
});

it("2번이 낸 값의 증명이 맞으면, 누가 틀렸는지 몰라도 1번의 값을 기다리지 않고 알린다", async () => {
  const room = await passed(undefined, wrongFromThird(false));
  await room.pass();
  await room.play();
  expect(room.problems[0]).toEqual([
    expect.stringContaining("확인하는 중"),
    null,
  ]);
});

it.each([
  ["2번이 확인한 덱의 지문이 있으면 바로 2번을 짚는다", true, 2],
  ["지문이 없으면 아무도 짚지 않고 1번의 값을 기다린다", false, undefined],
])("2번이 낸 값의 증명이 틀렸고 %s", async (_name, print, culprit) => {
  const room = await passed(undefined, (message, from) => {
    if (from === 1 && message.k === "keys" && message.reason === "play")
      return null;
    if (!isStandIn(message)) return message;
    if (print) return wrong(message);
    const { in: _, ...old } = wrong(message);
    return old;
  });
  await room.pass();
  await room.play();
  expect(room.problems[0]?.[1]).toBe(culprit);
});

it("2번이 모두에게 틀린 값을 냈으면, 카드를 넘긴 1번이 제 값을 내어 그 카드가 열린다", async () => {
  const room = await passed((m) => (isStandIn(m) ? bare(wrong(m)) : m));
  await room.pass();
  await room.play();
  expect(room.host.open(1, SLOT)).toBe(room.card);
  room.clock.advance(KEY_WAIT_MS);
  await room.settle();
  expect(room.problems).toEqual([]);
});

it.each([
  ["아직 넘기지 않은 카드면", false, false],
  ["방장이 전해 준 말이면", true, true],
])(
  "2번이 틀린 값을 냈다고 들어도 %s, 1번은 제 값을 내지 않는다",
  async (_name, handed, relayed) => {
    const room = await passed();
    if (handed) await room.pass();
    room.owner.receive(WRONG, 2, relayed);
    await room.settle();
    expect(room.host.missingKeys(1, SLOT)).toEqual([1]);
  },
);

it("새로고침한 1번은 카드를 나눠 받기 전에 2번이 틀린 값을 내도, 넘기지 않은 제 자리의 값을 내지 않는다", async () => {
  const said: [FairWire, number][] = [];
  const room = await passed((message, from) => {
    said.push([message, from]);
    return message;
  });
  const sent: FairWire[] = [];
  const fresh = new FairDevice({
    id: 1,
    group: "r255",
    clock: room.clock,
    send: (message) => sent.push(message),
    sendTo: () => {},
    restore: JSON.parse(JSON.stringify(room.owner.snapshotAll())),
    passedTo: (_deal, slot) => (slot === SLOT ? { from: 1, to: 2 } : null),
  });
  fresh.start(1, [0, 1, 2, 3], DECK);
  for (const [message, from] of said) fresh.receive(message, from, true);
  fresh.receive(WRONG, 2);
  await fresh.idle();
  const slots = sent.flatMap((m) => (m.k === "keys" ? m.keys : []));
  expect(slots.map(([slot]) => slot)).not.toContain(SLOT);
});

it("1번의 값이 오지 않으면 15초 뒤에 누구인지 모른 채 알린다", async () => {
  const room = await passed();
  room.host.receive(WRONG, 2);
  await room.settle();
  room.clock.advance(KEY_WAIT_MS - 1);
  await room.settle();
  expect(room.problems).toEqual([]);

  room.clock.advance(1);
  await room.settle();
  expect(room.problems[0]).toEqual([
    expect.stringContaining("확인하는 중"),
    null,
  ]);
});

it("3번의 값이 빠진 채 2번이 대신 낸 값이 늦게 오면, 카드를 낸 2번이 아니라 3번을 기다린다고 바뀐다", async () => {
  let late: Keys | undefined;
  const room = await passed(undefined, (message, from) => {
    if (isStandIn(message) && !late) {
      late = message;
      return null;
    }
    return from === 3 && message.k === "keys" ? null : message;
  });
  const shown: number[][] = [];
  const wait = new KeyWait({
    clock: room.clock,
    missing: () => lackingPlays(room.host, 1, [2]),
  });
  wait.onChange((devices) => shown.push(devices));
  room.host.on("keys", () => wait.check());
  await room.pass();
  await room.play();
  room.clock.advance(KEY_ASK_MS);
  expect(shown).toEqual([[2]]);

  room.host.receive(late as Keys, 2);
  await room.settle();
  expect(shown).toEqual([[2], [3]]);
});

it("2번의 값을 증명과 함께 맡아 둔 동안 1번이 직접 다른 값을 내고 바로 마지막 값이 와도, 카드가 열리고 1번을 짚는다", async () => {
  let last: Keys | undefined;
  const room = await passed(undefined, (message, from) => {
    if (from !== 3 || message.k !== "keys" || last) return message;
    last = message;
    return null;
  });
  await room.pass();
  await room.play();
  const { of: _, ...own } = WRONG;
  room.host.receive({ ...own, from: 1 }, 1);
  room.host.receive(last as Keys, 3);
  await room.settle();
  expect(room.host.open(1, SLOT)).toBe(room.card);
  expect(room.problems).toEqual([
    [`자리 ${SLOT}의 카드를 여는 값을 앞서 낸 것과 다르게 냈어요.`, 1],
  ]);
});

it("역원이 없는 값을 받은 카드 주인도 예외 없이 열리지 않았다고 알린다", async () => {
  const problems: (number | null)[] = [];
  const net = network([0, 1, 2], {
    rewrite: (message, from) =>
      from === 0 && message.k === "keys"
        ? bare({ ...message, keys: message.keys.map(([slot]) => [slot, "0"]) })
        : message,
  });
  net.devices[1]?.on("problem", (_deal, reason, culprit) => {
    expect(reason).toMatch(/카드로 열리지 않아요/);
    problems.push(culprit);
  });
  for (const d of net.devices) {
    d.start(1, [0, 1, 2], DECK);
    d.assign(1, OWNERS);
  }
  await net.settle();
  expect(problems[0]).toBeNull();
});
