/** 섞은 덱이 사람마다 다르면 누구인지 가릴 수 없다고 알리고, 정직한 사람을 짚지 않는다 */
import { describe, expect, it } from "vitest";

import { FairDevice, type FairWire } from "./device";
import {
  TEST_DECK as DECK,
  TEST_OWNERS as OWNERS,
  passWaits,
} from "./device-fixture";
import { IDS, isChain, named, room, SPLIT } from "./device-split-fixture";
import { nonceCommit } from "./shuffle-proof";

/** 첫 두 장의 자리가 바뀐 덱 */
const swapped = (message: FairWire): FairWire => {
  if (message.k !== "chain") return message;
  const [first, second, ...rest] = message.deck as [string, string];
  return { ...message, deck: [second, first, ...rest] };
};

describe("한 사람이 받은 덱이 다른 사람과 다르면", () => {
  it.each([
    ["shuffle", 0, 2],
    ["shuffle", 2, 1],
    ["relock", 1, 0],
  ])(
    "%s 단계에서도 아무도 짚지 않고 덱이 다르다고 알린다(%i번이 보낸 것, %i번이 받은 것)",
    async (stage, from, to) => {
      const { found, begin, finish } = room((message, sender, receiver) =>
        sender === from && receiver === to && isChain(message, stage)
          ? swapped(message)
          : message,
      );
      begin();
      await finish();
      expect(found[0]).toEqual([to, SPLIT, null]);
      expect(named(found)).toEqual([]);
    },
  );

  it("방장이 전해 준 덱과 본인이 보낸 덱이 다르면 덱이 다르다고 알린다", async () => {
    const { devices, found, begin, settle } = room();
    const late = devices[2];
    const { receive } = late;
    late.receive = (message, from, relayed) => {
      if (from === 1 && isChain(message, "shuffle"))
        receive(swapped(message), from, true);
      receive(message, from, relayed);
    };
    begin();
    await settle();
    expect(found.filter(([device]) => device === 2)[0]).toEqual([
      2,
      SPLIT,
      null,
    ]);
  });
});

it("섞기 증명의 도전값을 정한 값이 사람마다 다르면 아무도 짚지 않고 덱이 다르다고 알린다", async () => {
  const nc = await nonceCommit("ab");
  const { found, begin, finish } = room((message, from, to) => {
    if (from !== 2 || to !== 0) return message;
    if (message.k === "chain" && message.stage === "shuffle")
      return { ...message, nc };
    if (message.k === "sproof" && message.nonce)
      return { ...message, nonce: "ab" };
    return message;
  });
  begin();
  await finish();
  expect(found.find(([device]) => device === 0)).toEqual([0, SPLIT, null]);
  expect(named(found)).not.toContain(1);
});

it("다시 섞을 자리를 서로 다르게 들었으면 아무도 짚지 않고 덱이 다르다고 알린다", async () => {
  const { devices, found, begin, settle } = room();
  begin();
  await settle();
  for (const d of devices) d.reshuffle(1, d.id === 2 ? [0, 4, 7] : [0, 4, 6]);
  await settle();
  expect(found.map(([, reason]) => reason)).toContain(SPLIT);
  expect(named(found)).toEqual([]);
});

it("아직 섞지 않은 사람은 섞기 증명을 내지 않았다고 짚지 않는다", async () => {
  const net = room();
  const [, , waiting] = net.devices;
  net.begin();
  await passWaits(net);
  waiting.reshuffle(1, [0, 4, 6]);
  waiting.receive(
    {
      t: "fp",
      k: "sproof",
      deal: 1,
      from: 0,
      round: 1,
      stage: "poolShuffle",
      commit: { z: [], d: [] },
    },
    0,
  );
  await net.settle();
  const culprit = waiting.shuffleCulprit(1);
  await passWaits(net);
  expect(await culprit).toBeNull();
});

it("새로고침한 적 없는 기기는 방장이 전해 준 「내가 섞은 덱」 대신 제 손으로 섞는다", async () => {
  const net = room();
  const [host, mine] = net.devices;
  mine.neverReloaded();
  const own: string[] = DECK.map((_, i) => (i + 2).toString(16));
  net.begin();
  mine.receive(
    {
      t: "fp",
      k: "chain",
      deal: 1,
      round: 0,
      stage: "shuffle",
      index: 1,
      deck: own,
    },
    1,
    true,
  );
  await net.finish();
  expect(host.openAll(1)?.size).toBe(DECK.length);
  expect(net.found).toEqual([]);
});

it("새로고침한 뒤 내 덱이 앞사람 덱보다 먼저 돌아와도 섞기 증명을 다시 낸다", async () => {
  const said: [FairWire, number][] = [];
  const net = room(undefined, {
    drop: (message, from) => {
      said.push([message, from]);
      return false;
    },
  });
  net.begin();
  const saved = net.devices[1].snapshotAll();
  await net.settle();
  const again: FairWire[] = [];
  const fresh = new FairDevice({
    id: 1,
    group: "r255",
    clock: net.clock,
    send: (message) => again.push(message),
    // 탭 저장소는 글로 남긴다
    restore: JSON.parse(JSON.stringify(saved)),
  });
  const first = ([message, from]: [FairWire, number]) =>
    from === 0 && isChain(message, "shuffle");
  const committed = () => again.some((m) => m.k === "sproof" && m.commit);
  fresh.start(1, IDS, DECK);
  fresh.assign(1, OWNERS);
  const idle = { clock: net.clock, settle: () => fresh.idle() };
  for (const [message, from] of said.filter((s) => !first(s)))
    fresh.receive(message, from, true);
  await passWaits(idle);
  expect(committed()).toBe(false);

  for (const [message, from] of said.filter(first))
    fresh.receive(message, from, true);
  await passWaits(idle);
  expect(committed()).toBe(true);
});

it("지문을 싣지 않는 예전 화면과 함께 해도 모든 카드가 열리고 아무 알림이 없다", async () => {
  const { devices, found, begin, finish } = room(undefined, {
    rewrite: (message, from) => {
      if (from !== 1) return message;
      if (message.k === "chain") {
        const { in: _in, ...old } = message;
        return old;
      }
      if (message.k === "sproof") {
        const { ncs: _ncs, ...old } = message;
        return old;
      }
      return message;
    },
  });
  begin();
  await finish();
  expect(devices.map((d) => d.openAll(1)?.size)).toEqual(
    IDS.map(() => DECK.length),
  );
  expect(found).toEqual([]);
});
