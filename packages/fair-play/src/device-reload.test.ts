/** 섞은 덱을 보낸 순간 탭이 닫혀도, 새로고침한 기기가 같은 덱을 다시 보내 이어 간다 */
import { expect, it } from "vitest";

import { type ChainWire, FairDevice, type FairWire } from "./device";
import {
  TEST_DECK as DECK,
  network,
  TEST_OWNERS as OWNERS,
  passWaits,
} from "./device-fixture";
import { UNDONE_DIFFERS } from "./key-release";

const IDS = [0, 1, 2];

/**
 * 1번 기기가 `stage`의 덱을 보내자마자 탭이 닫힌다. 그 덱은 `reached`의 기기에만 닿고, 1번이 새로고침해 돌아온다. `first`면
 * 방장이 그 덱을 앞사람 덱보다 먼저 받아 그 차례로 돌려준다. `returned`는 돌려받는 메시지를 바꾼다
 */
async function reloadAfterSending(
  stage: "shuffle" | "relock",
  reached: readonly number[],
  first = false,
  returned: (message: FairWire, from: number) => FairWire = (m) => m,
) {
  const said: [FairWire, number][] = [];
  const problems: string[] = [];
  let lost: ChainWire | undefined;
  let saved: ReturnType<FairDevice["snapshotAll"]> | undefined;
  const { devices, clock, settle } = network(IDS, {
    drop: (message, from) => {
      if (from === 1 && message.k === "chain" && message.stage === stage)
        lost ??= message;
      const closed = from === 1 && lost !== undefined;
      if (!closed) said.push([message, from]);
      return closed;
    },
  });
  const [host, old, other] = devices as [FairDevice, FairDevice, FairDevice];
  old.on("persist", () => {
    if (!lost) saved = old.snapshotAll();
  });
  const begin = (d: FairDevice) => {
    d.on("problem", (_deal, reason) => problems.push(`${d.id}: ${reason}`));
    d.start(1, IDS, DECK);
    d.assign(1, OWNERS);
  };
  for (const d of devices) begin(d);
  await settle();
  if (!lost || !saved) throw new Error("보낸 덱이나 남긴 것이 없다");
  // 방장은 받은 것을 돌아온 사람에게 다시 보내 줄 목록에 넣는다
  if (reached.includes(0)) said.splice(first ? 0 : said.length, 0, [lost, 1]);
  for (const id of reached) devices[id]?.receive(lost, 1);
  await settle();

  const again: ChainWire[] = [];
  /** 새로고침한 뒤 보낸 섞기 증명의 차례 */
  const proved: string[] = [];
  const fresh = new FairDevice({
    id: 1,
    group: "r255",
    clock,
    send: (message) => {
      if (message.k === "chain") again.push(message);
      if (message.k === "sproof")
        proved.push(message.commit ? "약속" : message.nonce ? "nonce" : "응답");
      for (const d of [host, other]) d.receive(message, 1);
    },
    // 탭 저장소는 글로 남긴다
    restore: JSON.parse(JSON.stringify(saved)),
  });
  for (const [message, from] of [...said])
    fresh.receive(returned(message, from), from, true);
  devices[1] = fresh;
  begin(fresh);
  // 다시 보낸 덱의 섞기 증명까지 마친다
  await passWaits({ clock, settle });
  return { devices, lost, again, proved, problems };
}

/** 이 기기가 1번의 섞기 증명을 확인한 결과. 받지 못했으면 undefined */
const checkedFirst = (device: FairDevice | undefined) =>
  (
    device as unknown as {
      deals: Map<
        number,
        { shuffles: Map<string, { checked: Map<number, Promise<boolean>> }> }
      >;
    }
  ).deals
    .get(1)
    ?.shuffles.get("0:shuffle")
    ?.checked.get(1);

/** 받은 기기가 모두 1번의 섞기 증명을 받아 맞다고 봤고, 모든 카드가 주인에게 열렸고, 아무도 의심받지 않았다 */
async function expectHonest({
  devices,
  problems,
}: Pick<
  Awaited<ReturnType<typeof reloadAfterSending>>,
  "devices" | "problems"
>) {
  expect(devices.map((d) => [...d.myCards(1).keys()])).toEqual([
    [0, 1, 2, 3],
    [4, 5],
    [6, 7],
  ]);
  const cards = devices.flatMap((d) => [...d.myCards(1).values()]);
  expect(cards.sort()).toEqual([...DECK].sort());
  expect(problems).toEqual([]);
  expect([
    await checkedFirst(devices[0]),
    await checkedFirst(devices[2]),
  ]).toEqual([true, true]);
}

it.each([
  ["shuffle", "아무에게도 닿지 않았으면", []],
  ["shuffle", "다른 참가자에게만 닿았으면", [2]],
  ["shuffle", "방장에게만 닿았으면", [0]],
  ["shuffle", "방장에게만, 앞사람 덱보다 먼저 닿았으면", [0], true],
  ["relock", "아무에게도 닿지 않았으면", []],
  ["relock", "다른 참가자에게만 닿았으면", [2]],
  ["relock", "방장에게만 닿았으면", [0]],
  ["relock", "방장에게만, 앞사람 덱보다 먼저 닿았으면", [0], true],
] as const)(
  "%s 단계의 덱이 %s, 새로고침한 뒤 글자까지 같은 덱을 다시 보내 이어 가고 아무도 의심받지 않는다",
  async (stage, _reached, reached, first?: boolean) => {
    const room = await reloadAfterSending(stage, reached, first);
    expect(JSON.stringify(room.again[0])).toBe(JSON.stringify(room.lost));
    await expectHonest(room);
  },
);

it("낸 카드를 여는 값이 방장에게만 닿았으면, 새로고침한 뒤 다른 참가자에게도 열리고 내지 않은 카드는 열리지 않는다", async () => {
  const said: [FairWire, number][] = [];
  let playing = false;
  let saved: ReturnType<FairDevice["snapshotAll"]> | undefined;
  const { devices, clock, settle } = network(IDS, {
    drop: (message, from) => {
      if (playing && from === 1) {
        devices[0]?.receive(message, 1);
        return true;
      }
      said.push([message, from]);
      return false;
    },
  });
  const [host, old, other] = devices as [FairDevice, FairDevice, FairDevice];
  for (const d of devices) {
    d.start(1, IDS, DECK);
    d.assign(1, OWNERS);
  }
  await passWaits({ clock, settle });
  const mine = new Map(old.myCards(1));
  old.on("persist", () => {
    saved = old.snapshotAll();
  });
  playing = true;
  old.reveal(1, [4], "play");
  await settle();
  expect([host.open(1, 4), other.open(1, 4)]).toEqual([mine.get(4), null]);

  const fresh = new FairDevice({
    id: 1,
    group: "r255",
    clock,
    send: (message) => {
      for (const d of [host, other]) d.receive(message, 1);
    },
    // 탭 저장소는 글로 남긴다
    restore: JSON.parse(JSON.stringify(saved)),
  });
  for (const [message, from] of said) fresh.receive(message, from, true);
  devices[1] = fresh;
  fresh.start(1, IDS, DECK);
  fresh.assign(1, OWNERS);
  await passWaits({ clock, settle });
  expect([other.open(1, 4), other.open(1, 5)]).toEqual([mine.get(4), null]);
  expect(fresh.myCards(1)).toEqual(mine);
});

it("카드를 넘긴 뒤 새로고침하면, 넘긴 카드와 내 카드 말고 남에게 나눠 준 자리의 값만 다시 보낸다", async () => {
  const said: [FairWire, number][] = [];
  const passedTo = (_deal: number, slot: number) =>
    slot === 4 ? { from: 1, to: 2 } : null;
  const { devices, clock, settle } = network(IDS, {
    rewrite: (message, from) => {
      if (message.k !== "handover") said.push([message, from]);
      return message;
    },
    passedTo,
  });
  for (const d of devices) {
    d.start(1, IDS, DECK);
    d.assign(1, OWNERS);
  }
  await settle();
  const [host, giver, taker] = devices as [FairDevice, FairDevice, FairDevice];
  giver.handover(1, [4], 2);
  await settle();
  expect(taker.myCards(1).get(4)).toBe(giver.myCards(1).get(4));

  const sent: number[] = [];
  const fresh = new FairDevice({
    id: 1,
    group: "r255",
    clock,
    send: (message) => {
      if (message.k === "keys") sent.push(...message.keys.map(([s]) => s));
      for (const d of [host, taker]) d.receive(message, 1);
    },
    sendTo: () => {},
    restore: JSON.parse(JSON.stringify(giver.snapshotAll())),
    passedTo,
  });
  for (const [message, from] of said) fresh.receive(message, from, true);
  devices[1] = fresh;
  fresh.start(1, IDS, DECK);
  fresh.assign(1, OWNERS);
  fresh.handover(1, [4], 2);
  await fresh.idle();
  await settle();
  const others = [...OWNERS].filter(([, owner]) => owner !== 1);
  expect(sent.sort()).toEqual(others.map(([slot]) => slot));
  expect(host.open(1, 4)).toBeNull();
});

it("덱이 모두에게 닿았으면, 방장이 돌려준 제 덱으로 이어 가고 아무도 의심받지 않는다", async () => {
  await expectHonest(await reloadAfterSending("shuffle", [0, 2]));
});

it("새로고침한 뒤 받은 덱이 섞을 때 받은 덱과 다르면, 섞기 증명을 내지 않고 이름 없이 멈춘다", async () => {
  const { proved, problems } = await reloadAfterSending(
    "shuffle",
    [0, 2],
    false,
    (message, from) =>
      from === 0 && message.k === "chain" && message.stage === "shuffle"
        ? { ...message, deck: message.deck.with(1, message.deck[2] as string) }
        : message,
  );
  expect(proved).toEqual([]);
  expect(problems).toEqual([`1: ${UNDONE_DIFFERS}`]);
});

it("하트에서 고르기 전에 남긴 판에는 빈 고른 칸이 있고, 그 칸이 없는 판을 되살리면 모른다로 남는다", async () => {
  const { devices, clock, settle } = network(IDS, { passedTo: () => null });
  for (const d of devices) {
    d.start(1, IDS, DECK);
    d.assign(1, OWNERS);
  }
  await settle();
  const saved = (devices[1] as FairDevice).snapshotAll();
  expect(saved[1]?.picked).toEqual([]);
  const reopen = (restore: typeof saved) => {
    const fresh = new FairDevice({
      id: 1,
      group: "r255",
      clock,
      send: () => {},
      passedTo: () => null,
      restore: JSON.parse(JSON.stringify(restore)),
    });
    fresh.start(1, IDS, DECK);
    return fresh;
  };
  const kept = reopen(saved);
  expect(kept.passNotes(1).picked).toEqual([]);
  expect(kept.snapshotAll()[1]?.picked).toEqual([]);
  // 아직 시작하지 않은 판도 고른 것이 없다
  expect(kept.passNotes(2).picked).toEqual([]);
  // 고른 칸을 적지 않던 화면이 남긴 것
  const { picked: _, ...old } = saved[1] as NonNullable<(typeof saved)[1]>;
  const before = reopen({ 1: old });
  expect(before.passNotes(1).picked).toBeNull();
  expect(before.snapshotAll()[1]).not.toHaveProperty("picked");
  // 건넨 자리와 받는 기기도 다시 남겨도 그대로다
  before.noteGiven(1, [4, 5], 2);
  const given = reopen(before.snapshotAll()).passNotes(1);
  expect([given.given, given.givenTo]).toEqual([[4, 5], 2]);
});

it("내가 연 카드의 값은 나눠 주는 값에 없다", async () => {
  const said: [FairWire, number][] = [];
  const { devices, clock, settle } = network(IDS, {
    rewrite: (message, from) => {
      said.push([message, from]);
      return message;
    },
  });
  for (const d of devices) {
    d.start(1, IDS, DECK);
    d.assign(1, OWNERS);
  }
  await settle();
  const mine = devices[1] as FairDevice;
  mine.handover(1, [4], 2);
  await settle();
  expect([...mine.myCards(1).keys()].sort()).toEqual([4, 5]);

  const sent: number[] = [];
  const fresh = new FairDevice({
    id: 1,
    group: "r255",
    clock,
    send: (message) => {
      if (message.k === "keys") sent.push(...message.keys.map(([s]) => s));
    },
    restore: JSON.parse(JSON.stringify(mine.snapshotAll())),
  });
  for (const [message, from] of said) fresh.receive(message, from, true);
  fresh.start(1, IDS, DECK);
  fresh.assign(1, new Map(OWNERS).set(4, 2));
  await fresh.idle();
  expect(sent.sort()).toEqual([0, 1, 2, 3, 6, 7]);
});
