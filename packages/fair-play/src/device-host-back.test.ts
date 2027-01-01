/** 새로고침하고 돌아온 방장이 판을 새로 섞으면 누구 탓으로도 돌리지 않고 멈춘다 */
import { describe, expect, it } from "vitest";

import type { FairDevice, FairWire } from "./device";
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

const twoOrThree = [[[0, 1]], [[0, 1, 2]]] as const;

/** 기기마다 처음 찾은 것. 방은 거기서 판을 멈춘다 */
const firstFound = (found: readonly Found[], ids: readonly number[]) =>
  ids.map((id) => found.find(([device]) => device === id));

describe("돌아온 방장이 판을 새로 섞으면", () => {
  it.each(twoOrThree)("모든 기기가 이름 없이 멈춘다(기기 %j)", async (ids) => {
    const { found, settle, hostReturns } = await dealt(ids);
    const host = hostReturns();
    host.begin();
    host.resend();
    await settle();
    expect(firstFound(found, ids)).toEqual(
      ids.map((id) => [id, UNDONE_DIFFERS, null]),
    );
  });

  /** 돌아온 방장이 1번이 다시 보낸 첫 덱 하나만 받는다. `step`은 받는 때다. 방장이 찾은 것 */
  async function hearsOldDeck(step: "섞기 전" | "한 번 더 새로고침한 뒤") {
    const { found, settle, hostReturns, reload, begin } = await dealt(IDS);
    const { host, again } = hostReturns();
    const [old, from] = again.find(([m]) => isChain(m, "shuffle")) as [
      FairWire,
      number,
    ];
    if (step === "섞기 전") host.receive(old, from);
    begin(host);
    if (step === "한 번 더 새로고침한 뒤") {
      await settle();
      const fresh = reload(0, JSON.parse(JSON.stringify(host.snapshotAll())));
      begin(fresh);
      fresh.receive(old, from);
    }
    await settle();
    return found.filter(([device]) => device === 0);
  }

  it("섞기 전에 온 참가자의 옛 덱으로도 참가자를 짚지 않는다", async () => {
    expect(await hearsOldDeck("섞기 전")).toEqual([[0, UNDONE_DIFFERS, null]]);
  });

  it("방장이 한 번 더 새로고침한 뒤 옛 덱이 와도 참가자를 짚지 않는다", async () => {
    expect(await hearsOldDeck("한 번 더 새로고침한 뒤")).toEqual([
      [0, UNDONE_DIFFERS, null],
    ]);
  });

  /** 방장이 `round`번째 섞는 도중에 `time` 돌아와 이어 섞는다. 기기마다 처음 찾은 것 */
  async function shufflesOn(
    time: "처음" | "두 번째" | "세 번째",
    ids: readonly number[],
    round = 0,
  ) {
    const first = round === 0 ? "0:shuffle:0" : "1:poolShuffle:0";
    const link = { now: "h1" };
    const said: [FairWire, number][] = [];
    const found: Found[] = [];
    const { devices, reload, settle } = network([...ids], {
      hostLink: () => link.now,
      rewrite: (message, from) => {
        said.push([message, from]);
        return message;
      },
    });
    const start = (d: FairDevice) => {
      d.on("problem", (_deal, reason, culprit) =>
        found.push([d.id, reason, culprit]),
      );
      d.start(1, [...ids], DECK);
    };
    const reshuffle = (d: FairDevice) => {
      if (round > 0) d.reshuffle(1, [0, 1, 2]);
    };
    // 방장이 이 섞기의 첫 차례만 마쳤을 때 남긴 것을 적어 둔다.
    const host = time === "처음" ? (devices[0] as FairDevice) : reload(0, {});
    let tab: Record<number, PartySnapshot> = {};
    let keptAt = 0;
    const keep = (d: FairDevice) => {
      const now = d.snapshotAll();
      if (now[1]?.sent?.at(-1) !== first) return;
      tab = JSON.parse(JSON.stringify(now));
      keptAt = said.length;
    };
    host.on("persist", () => keep(host));
    for (const d of devices) start(d);
    await settle();
    for (const d of devices) reshuffle(d);
    await settle();
    expect(found).toEqual([]);

    link.now = "h2";
    // 참가자들은 방장이 그때까지 보낸 것도 함께 돌려준다.
    const again = said.filter(([, from], i) => from !== 0 || i < keptAt);
    if (time === "세 번째") {
      // 참가자들의 것을 다시 받기 전에 또 새로고침했다
      const twice = reload(0, tab);
      start(twice);
      reshuffle(twice);
      tab = {};
      keep(twice);
    }
    expect(tab[1]?.sent?.at(-1)).toBe(first);
    expect(tab[1]?.remade?.includes(first) ?? false).toBe(time !== "처음");
    const back = reload(0, tab);
    start(back);
    reshuffle(back);
    for (const [message, from] of again)
      back.receive(message, from, from === 0);
    await settle();
    return firstFound(found, ids);
  }

  it.each([
    ["처음", [0, 1], 0],
    ["처음", [0, 1, 2], 0],
    ["두 번째", [0, 1], 0],
    ["두 번째", [0, 1, 2], 0],
    ["세 번째", [0, 1], 0],
    ["두 번째", [0, 1], 1],
  ] as const)(
    "방장이 %s 새로고침한 판에서도 정직한 참가자를 짚지 않는다(기기 %j, 다시 섞기 %i번)",
    async (time, ids, round) => {
      expect(await shufflesOn(time, ids, round)).toEqual(
        ids.map((id) => [id, UNDONE_DIFFERS, null]),
      );
    },
  );

  it("방장의 앞 덱을 듣지 못한 참가자도, 다른 참가자가 그 덱을 이어 한 것을 보면 이름 없이 멈춘다", async () => {
    const link = { now: "h1" };
    let chain: Chain | undefined;
    const found: Found[] = [];
    const { devices, settle } = network(IDS, {
      hostLink: () => link.now,
      miss: (message, from, to) => {
        if (from !== 0 || to !== 2 || !isChain(message, "shuffle"))
          return false;
        chain = message as Chain;
        return true;
      },
    });
    for (const d of devices) d.start(1, IDS, DECK);
    devices[2]?.on("problem", (_deal, reason, culprit) =>
      found.push([2, reason, culprit]),
    );
    await settle();
    link.now = "h2";
    const { deck, ...rest } = chain as Chain;
    devices[2]?.receive({ ...rest, deck: [...deck].reverse() }, 0);
    await settle();
    expect(found[0]).toEqual([2, UNDONE_DIFFERS, null]);
  });

  it("멈춘 참가자는 카드를 열어 주지 않는다", async () => {
    const { devices, found, link, saidByHost, settle } = await dealt([0, 1, 2]);
    const guest = devices[1];
    const chain = saidByHost("chain") as Chain;
    link.now = "h2";
    guest?.receive({ ...chain, deck: [...chain.deck].reverse() }, 0);
    await settle();
    expect(found).toEqual([[1, UNDONE_DIFFERS, null]]);
    guest?.reveal(1, [1], "play");
    await settle();
    expect(devices[2]?.missingKeys(1, 1)).toEqual([1]);
  });
});

describe("새로고침한 참가자가 다른 참가자가 이은 것과 다른 방장의 덱을 들으면", () => {
  it.each<{
    what: string;
    now: string;
    keep?: (saved: PartySnapshot) => PartySnapshot;
    reason: string;
  }>([
    {
      what: "방장도 새로고침했으면 이름 없이 멈춘다",
      now: "h2",
      reason: UNDONE_DIFFERS,
    },
    {
      what: "방장 연결이 그대로면 덱이 다르다고 알린다",
      now: "h1",
      reason: SPLIT,
    },
    {
      what: "방장 연결을 적지 않던 화면이 남긴 판이면 이름 없이 멈춘다",
      now: "h2",
      keep: ({ link: _, ...saved }) => saved,
      reason: UNDONE_DIFFERS,
    },
    {
      what: "그런 판이면 방장 연결이 그대로여도 이름 없이 멈춘다",
      now: "h1",
      keep: ({ link: _, ...saved }) => saved,
      reason: UNDONE_DIFFERS,
    },
  ])("$what", async ({ now, keep, reason }) => {
    const { found, link, guestReturns } = await dealt(IDS);
    link.now = now;
    await guestReturns(2, {
      ...(keep ? { keep } : {}),
      heard: (chain, from) =>
        from === 0 && chain.stage === "shuffle"
          ? { ...chain, deck: [...chain.deck].reverse() }
          : chain,
    });
    expect(found[0]).toEqual([2, reason, null]);
  });
});

it("이어져 있는 방장이 다른 덱을 다시 보내면 처음 것을 쓰고 이어 간다", async () => {
  const { devices, found, saidByHost, settle } = await dealt([0, 1, 2]);
  const chain = saidByHost("chain") as Chain;
  devices[1]?.receive({ ...chain, deck: [...chain.deck].reverse() }, 0);
  await settle();
  expect(found).toEqual([]);
});

/** 방장이 판마다 시작 전에 돌아와(`returns`번까지), 1번이 `bad`번째 판에서 방장과 다른 덱을 이었다. 방장이 처음 찾은 것 */
async function hostFinds(bad: number, returns: number) {
  const found: Found[] = [];
  const { devices, reload, settle } = network(IDS, {
    rewrite: (message, from) =>
      from === 1 && isChain(message, "shuffle") && message.deal === bad
        ? ({ ...message, in: "1" } as FairWire)
        : message,
  });
  const watch = (d = devices[0]) =>
    d?.on("problem", (_deal, reason, culprit) =>
      found.push([0, reason, culprit]),
    );
  if (returns === 0) watch();
  for (let deal = 1; deal <= bad; deal++) {
    expect(found).toEqual([]);
    if (deal <= returns) {
      const tab = deal === 1 ? {} : devices[0]?.snapshotAll();
      watch(reload(0, JSON.parse(JSON.stringify(tab))));
    }
    for (const d of devices) {
      d.start(deal, IDS, DECK);
      d.assign(deal, OWNERS);
    }
    await settle();
  }
  return found[0];
}

it.each([
  ["새로고침한 적 없는 방장은 참가자가 다른 덱을 이으면", 1, 0],
  [
    "두 번 돌아온 방장도 새로 섞은 덱을 이어 한 참가자가 다음 판에서 다른 덱을 이으면",
    3,
    2,
  ],
])("%s, 덱이 사람마다 다르다고 알린다", async (_name, bad, returns) => {
  expect(await hostFinds(bad, returns)).toEqual([0, SPLIT, null]);
});

it("판이 시작되기 전에 들어 맡아 둔 덱도 들을 때의 연결로 견준다", async () => {
  const link = { now: "h1" };
  const found: Found[] = [];
  let chain: Chain | undefined;
  const { devices, settle } = network(IDS, {
    hostLink: () => link.now,
    rewrite: (message) => {
      if (isChain(message, "shuffle")) chain ??= message as Chain;
      return message;
    },
  });
  devices[0]?.start(1, IDS, DECK);
  await settle();
  const { deck, ...rest } = chain as Chain;
  link.now = "h2";
  const guest = devices[2];
  guest?.on("problem", (_deal, reason, culprit) =>
    found.push([2, reason, culprit]),
  );
  guest?.start(1, IDS, DECK);
  guest?.receive({ ...rest, deck: [...deck].reverse() }, 0);
  await settle();
  expect(found).toEqual([[2, UNDONE_DIFFERS, null]]);
});
