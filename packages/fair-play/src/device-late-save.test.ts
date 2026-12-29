/** 탭에 남긴 것이 실제보다 뒤처졌거나 없는 채로 돌아온 기기, 다른 기기들이 낸 섞기 증명 약속을 이어받기 */
import { beforeAll, describe, expect, it } from "vitest";

import { FairDevice, type FairWire } from "./device";
import { network, passWaits, TEST_DECK } from "./device-fixture";
import { UNDONE_DIFFERS } from "./key-release";
import type { PartySnapshot } from "./protocol";

declare function queueMicrotask(callback: () => void): void;

const DECK = TEST_DECK.slice(0, 4);
const IDS = [0, 1];
const OWNERS = new Map(DECK.map((_, slot) => [slot, slot % 2]));
const POOL = [0, 1, 2, 3];
type Said = [message: FairWire, from: number];
type Room = Awaited<ReturnType<typeof play>>;

/** 둘이 다시 섞기까지 하고 증명을 마친 방. 읽기만 한다 */
let room: Room;
beforeAll(async () => {
  room = await play();
});

async function play() {
  const said: Said[] = [];
  /** 기기마다, nonce를 내는 순간 탭에 남아 있던 약속 지문의 단계 */
  const keptAtNonce: Record<number, string[]> = { 0: [], 1: [] };
  const saved: Record<number, PartySnapshot> = {};
  const net = network([...IDS], {
    rewrite: (message, from) => {
      said.push([message, from]);
      if (message.k === "sproof" && message.nonce !== undefined)
        keptAtNonce[from]?.push(
          (saved[from]?.pledged ?? []).map(([stage]) => stage).join(),
        );
      return message;
    },
  });
  for (const d of net.devices) {
    const save = () => {
      saved[d.id] = d.snapshotAll()[1] as PartySnapshot;
    };
    // 방장은 저장을 미뤘다가 한 번에 한다
    d.on("persist", d.id === 0 ? () => queueMicrotask(save) : save);
    d.start(1, IDS, DECK);
    d.assign(1, OWNERS);
  }
  await passWaits(net);
  for (const d of net.devices) d.reshuffle(1, POOL);
  await passWaits(net);
  return { clock: net.clock, said, keptAtNonce, saved };
}

/** 탭에 남긴 것(`kept`, null이면 이 판이 없다)만 가지고 돌아온 기기 */
function returned(id: number, kept: PartySnapshot | null, lostUpTo = 0) {
  const sent: FairWire[] = [];
  const found: [string, number | null][] = [];
  const fresh = new FairDevice({
    id,
    group: "r255",
    clock: room.clock,
    send: (message) => sent.push(message),
    // 탭 저장소는 글로 남긴다
    restore: JSON.parse(JSON.stringify(kept ? { 1: kept } : {})),
    lostUpTo,
  });
  fresh.on("problem", (_deal, reason, blamed) => found.push([reason, blamed]));
  return { fresh, sent, found };
}

/** `id`가 돌아와 오간 것을 다시 받는다 */
async function comeBack(
  id: number,
  kept: PartySnapshot | null,
  {
    change = (message) => message,
    lostUpTo,
  }: {
    change?: (message: FairWire, from: number) => FairWire;
    lostUpTo?: number;
  } = {},
) {
  const { fresh, sent, found } = returned(id, kept, lostUpTo);
  for (const [message, from] of room.said)
    fresh.receive(change(message, from), from, from === id);
  fresh.start(1, IDS, DECK);
  fresh.assign(1, OWNERS);
  fresh.reshuffle(1, POOL);
  await passWaits({ clock: room.clock, settle: () => fresh.idle() });
  return { sent, found };
}

const STOPPED = [[UNDONE_DIFFERS, null]];
const savedBy = (id: number) => room.saved[id] as PartySnapshot;
const keys = (sent: readonly FairWire[]) => sent.filter((m) => m.k === "keys");
const nonces = (sent: readonly FairWire[], stage: string) =>
  sent.filter(
    (m) => m.k === "sproof" && m.stage === stage && m.nonce !== undefined,
  );

/** 이 차례들을 하기 전에 남긴 것 */
function savedBefore(id: number, ...later: string[]): PartySnapshot {
  const { chain: _, sent = [], steps = [], ...saved } = savedBy(id);
  return {
    ...saved,
    sent: sent.filter((step) => !later.includes(step)),
    steps: steps.filter(([step]) => !later.includes(step)),
  };
}

describe("내가 낸 덱이 저장본에 없으면 새 덱과 새 열쇠를 내지 않고 이름 없이 멈춘다", () => {
  it.each<[string, number, () => PartySnapshot | null]>([
    ["다시 잠근 덱", 1, () => savedBefore(1, "0:relock:1", "1:relock:1")],
    ["방장이 다시 잠근 덱", 0, () => savedBefore(0, "0:relock:0")],
    ["이 판의 모든 덱", 1, () => null],
    ["방장이 낸 이 판의 모든 덱", 0, () => null],
  ])("%s", async (_what, id, kept) => {
    const { sent, found } = await comeBack(id, kept());
    expect(found).toEqual(STOPPED);
    expect(keys(sent)).toEqual([]);
    expect(sent.filter((m) => m.k === "chain")).toEqual([]);
  });

  it("새 덱을 낸 뒤에 전에 낸 덱이 와도 이름 없이 멈춘다", async () => {
    const shuffled = (id: number) =>
      room.said.find(
        ([m, from]) => from === id && m.k === "chain" && m.stage === "shuffle",
      )?.[0] as FairWire;
    const { fresh, sent, found } = returned(1, null);
    fresh.start(1, IDS, DECK);
    fresh.receive(shuffled(0), 0, false);
    await fresh.idle();
    expect(sent.filter((m) => m.k === "chain")).toHaveLength(1);
    fresh.receive(shuffled(1), 1, true);
    await fresh.idle();
    expect(found).toEqual(STOPPED);
  });
});

it.each([
  { kept: [1], fresh: 2, last: 1 },
  { kept: [1], fresh: 65, last: 64 },
  { kept: [1, 128], fresh: 65, last: 128 },
])(
  "이어받은 판이 $kept, 새로 섞은 판이 $fresh 이면 잃은 것은 $last 판까지 있을 수 있다",
  async ({ kept, fresh, last }) => {
    const device = new FairDevice({
      id: 0,
      group: "r255",
      clock: room.clock,
      send: () => {},
      restore: Object.fromEntries(kept.map((deal) => [deal, savedBy(0)])),
    });
    expect(device.lastLostDeal).toBeNull();
    device.start(fresh, IDS, DECK);
    await device.idle();
    expect(device.lastLostDeal).toBe(last);
  },
);

describe("다른 기기들의 섞기 증명 약속", () => {
  it.each(IDS)("%i번은 nonce를 내기 전에 탭에 남긴다", (id) => {
    expect(room.keptAtNonce[id]).toEqual([
      "0:shuffle",
      "0:shuffle,1:poolShuffle",
    ]);
  });

  it.each(IDS)("%i번이 돌아와 같은 것을 들으면 멈추지 않는다", async (id) => {
    const { sent, found } = await comeBack(id, savedBy(id));
    expect(found).toEqual([]);
    expect(nonces(sent, "shuffle")).toHaveLength(1);
    expect(nonces(sent, "poolShuffle")).toHaveLength(1);
  });

  it.each([
    [0, "shuffle"],
    [1, "shuffle"],
    [0, "poolShuffle"],
    [1, "poolShuffle"],
  ])(
    "%i번이 돌아와 %s의 약속을 다르게 들으면 nonce를 내지 않고 이름 없이 멈춘다",
    async (id, stage) => {
      const { sent, found } = await comeBack(id, savedBy(id), {
        change: (m, from) =>
          from !== id && m.k === "sproof" && m.stage === stage && m.commit
            ? { ...m, commit: { ...m.commit, d: m.commit.d.toReversed() } }
            : m,
      });
      expect(found).toEqual(STOPPED);
      expect(nonces(sent, stage)).toEqual([]);
    },
  );

  describe("남아 있지 않으면", () => {
    const without = (): PartySnapshot => ({ ...savedBy(1), pledged: [] });

    it("아직 nonce를 내지 않은 것이라 들은 것을 새로 남기고 잇는다", async () => {
      const { sent, found } = await comeBack(1, without());
      expect(found).toEqual([]);
      expect(nonces(sent, "shuffle")).toHaveLength(1);
    });

    it("저장에 실패한 적이 있으면 이름 없이 멈춘다", async () => {
      const { sent, found } = await comeBack(1, without(), { lostUpTo: 1 });
      expect(found).toEqual(STOPPED);
      expect(nonces(sent, "shuffle")).toEqual([]);
    });

    it("약속을 적지 않던 화면이 남긴 판이면 이름 없이 멈춘다", async () => {
      const { pledged: _, ...old } = savedBy(1);
      const { sent, found } = await comeBack(1, old);
      expect(found).toEqual(STOPPED);
      expect(nonces(sent, "shuffle")).toEqual([]);
    });
  });
});
