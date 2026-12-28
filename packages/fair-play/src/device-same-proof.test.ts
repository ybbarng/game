/** 새로고침한 기기가 내는 섞기 증명과 열쇠 증명: 받은 것이 모두 같으면 처음과 같고, 다르면 새로 정하거나 내지 않는다 */
declare function queueMicrotask(callback: () => void): void;

import { describe, expect, it } from "vitest";

import { FairDevice, type FairWire, groupOf } from "./device";
import { network, passWaits, TEST_DECK } from "./device-fixture";
import { UNDONE_DIFFERS } from "./key-release";
import type { PartySnapshot } from "./protocol";
import {
  commitShuffle,
  nonceCommit,
  proofBind,
  type ShuffleCommit,
} from "./shuffle-proof";

const DECK = TEST_DECK.slice(0, 4);
/** 다시 섞는 자리 */
const POOL = [0, 1, 2, 3];
type Said = [message: FairWire, from: number];
type Chain = Extract<FairWire, { k: "chain" }>;
type Change = (message: FairWire, from: number) => FairWire;

const ownersFor = (ids: readonly number[]) =>
  new Map(DECK.map((_, slot) => [slot, ids[slot % ids.length] as number]));

function begin(d: FairDevice, ids: readonly number[], again: boolean): void {
  d.start(1, ids, DECK);
  d.assign(1, ownersFor(ids));
  if (again) d.reshuffle(1, POOL);
}

/** 나눠 주고 증명까지 마친 판. `again`이면 다시 섞기까지 한다 */
async function play(ids: readonly number[], again: boolean) {
  const said: Said[] = [];
  const net = network([...ids], {
    rewrite: (message, from) => {
      said.push([message, from]);
      return message;
    },
  });
  for (const d of net.devices) begin(d, ids, false);
  await net.settle();
  if (again) for (const d of net.devices) d.reshuffle(1, POOL);
  await passWaits(net);
  return { ...net, ids, again, said };
}
type Room = Awaited<ReturnType<typeof play>>;

/** 마친 판은 읽기만 하므로 같은 판을 시험끼리 함께 쓴다 */
const rooms = new Map<string, Promise<Room>>();
function played(ids: readonly number[], again = false): Promise<Room> {
  const key = `${ids.length}:${again}`;
  const room = rooms.get(key) ?? play(ids, again);
  rooms.set(key, room);
  return room;
}

/** `id`가 탭에 남긴 것(`keep`으로 바꾼 것)만 가지고 돌아와, 오간 것(`change`로 바꾼 것)을 다시 받는다 */
async function comeBack(
  room: Room,
  id: number,
  change: Change = (message) => message,
  keep: (saved: PartySnapshot) => PartySnapshot = (saved) => saved,
) {
  const old = room.devices[room.ids.indexOf(id)] as FairDevice;
  const saved = old.snapshotAll()[1] as PartySnapshot;
  const sent: FairWire[] = [];
  const problems: string[] = [];
  const fresh = new FairDevice({
    id,
    group: "r255",
    clock: room.clock,
    send: (message) => sent.push(message),
    // 탭 저장소는 글로 남긴다
    restore: JSON.parse(JSON.stringify({ 1: keep(saved) })),
  });
  fresh.on("problem", (_deal, reason) => problems.push(reason));
  for (const [message, from] of room.said)
    fresh.receive(change(message, from), from, from === id);
  begin(fresh, room.ids, room.again);
  await passWaits({ clock: room.clock, settle: () => fresh.idle() });
  return { fresh, sent, problems };
}

const saidBy = (room: Room, id: number) =>
  room.said.filter(([, from]) => from === id).map(([message]) => message);

function proofs(messages: readonly FairWire[], stage: string) {
  const all = messages.flatMap((m) =>
    m.k === "sproof" && m.stage === stage ? [m] : [],
  );
  return {
    commits: all.flatMap((m) => (m.commit ? [m.commit] : [])),
    // 응답에 든 열쇠 증명은 낼 때마다 새 난수를 쓴다
    answers: all.flatMap((m) =>
      m.answers
        ? [m.answers.map((a) => (a.b === 0 ? a : { b: a.b, tau: a.tau }))]
        : [],
    ),
  };
}

const keyProofs = (messages: readonly FairWire[]) =>
  messages.flatMap((m) => (m.k === "keys" ? (m.proofs ?? []) : []));

/** 두 약속에 같은 값이 하나도 없다 */
function expectAllDifferent(a?: ShuffleCommit, b?: ShuffleCommit) {
  expect([a?.z.length, b?.z.length]).toEqual([16, 16]);
  const values = new Set(a?.z.flat());
  expect(b?.z.flat().filter((z) => values.has(z))).toEqual([]);
}

/** 앞의 두 장을 바꾼 덱 */
const swapDeck =
  (from: number, stage: string): Change =>
  (m, sender) => {
    if (sender !== from || m.k !== "chain" || m.stage !== stage) return m;
    const [first, second, ...rest] = m.deck as [string, string];
    return { ...m, deck: [second, first, ...rest] };
  };

describe("약속을 정하는 지문", () => {
  const g = groupOf("r255");
  const deck = [2n, 3n, 5n].map((x) => g.pow(g.generator, x));
  const ground = {
    devices: [0, 1],
    nonceCommits: ["ab", "cd"],
    input: deck,
    output: deck.toReversed(),
  };
  const label = { device: 1, deal: 1, round: 0, stage: "shuffle" };
  const commit = async (made: typeof ground) =>
    (await commitShuffle(g, label, deck, 7n, await proofBind(made))).commit;

  it("모두 같으면 약속도 같다", async () => {
    expect(await commit({ ...ground })).toEqual(await commit(ground));
  });

  it.each([
    ["섞은 차례", { devices: [1, 0] }],
    ["기기 수", { devices: [0, 1, 2], nonceCommits: ["ab", "cd", "ef"] }],
    ["nonce 해시", { nonceCommits: ["ab", "ce"] }],
    ["nonce 해시의 경계", { nonceCommits: ["abc", "d"] }],
    ["받은 덱", { input: deck.toReversed() }],
    ["넘긴 덱", { output: deck }],
  ])("%s 하나만 달라도 약속이 모두 다르다", async (_what, other) => {
    expectAllDifferent(
      await commit(ground),
      await commit({ ...ground, ...other }),
    );
  });
});

describe.each([
  ["참가자", 1, "shuffle"],
  ["방장", 0, "shuffle"],
  ["참가자", 1, "poolShuffle"],
  ["방장", 0, "poolShuffle"],
])("%s(%i번)가 %s를 한 뒤 새로고침했다", (_who, id, stage) => {
  const other = 1 - id;

  it("같은 것을 다시 받으면 약속과 답이 처음과 같다", async () => {
    const room = await played([0, 1], stage === "poolShuffle");
    const { sent, problems } = await comeBack(room, id);
    const before = proofs(saidBy(room, id), stage);
    expect(before.answers).toHaveLength(1);
    expect(proofs(sent, stage)).toEqual(before);
    expect(problems).toEqual([]);
  });

  it("상대의 nonce 해시가 다르면 약속이 모두 다르다", async () => {
    const room = await played([0, 1], stage === "poolShuffle");
    const nc = await nonceCommit("ab");
    const { sent } = await comeBack(room, id, (m, from) =>
      from === other && m.k === "chain" && m.stage === stage ? { ...m, nc } : m,
    );
    expectAllDifferent(
      proofs(saidBy(room, id), stage).commits[0],
      proofs(sent, stage).commits[0],
    );
  });
});

describe("새로고침한 뒤 받은 덱이 처음과 다르면 그 증명을 내지 않고 이름 없이 멈춘다", () => {
  it.each([
    ["받은 덱", 1, 0, "shuffle"],
    ["받은 덱", 1, 0, "relock"],
    ["받은 덱", 0, 1, "relock"],
    ["돌려받은 내 덱", 1, 1, "shuffle"],
    ["돌려받은 내 덱", 0, 0, "shuffle"],
  ])("%s(%i번이 받은 %i번의 %s 덱)", async (_what, id, from, stage) => {
    const room = await played([0, 1]);
    // 0번의 relock은 1번이 넘긴 shuffle을 받아 한다
    const changed =
      id === 0 && from === 1 ? swapDeck(1, "shuffle") : swapDeck(from, stage);
    const { sent, problems } = await comeBack(room, id, changed);
    expect(problems).toEqual([UNDONE_DIFFERS]);
    expect(keyProofs(sent)).toEqual([]);
    if (stage === "shuffle") expect(proofs(sent, stage).commits).toEqual([]);
  });

  it.each([["convert"], ["poolShuffle"], ["poolRelock"]])(
    "다시 섞을 때 0번의 %s 덱",
    async (stage) => {
      const room = await played([0, 1], true);
      const { fresh, sent, problems } = await comeBack(
        room,
        1,
        swapDeck(0, stage),
      );
      fresh.revealAll(1);
      await fresh.idle();
      expect(problems).toEqual([UNDONE_DIFFERS]);
      if (stage === "poolRelock")
        expect(keyProofs(sent).filter((p) => p.round === 1)).toEqual([]);
      else expect(proofs(sent, "poolShuffle").answers).toEqual([]);
      if (stage === "convert")
        expect(sent.filter((m) => m.k === "cproof")).toEqual([]);
    },
  );
});

it.each([
  ["nonce 해시", "shuffle", { nc: "ab" }],
  ["V", "relock", { v: "ab" }],
])(
  "돌려받은 내 덱에 실린 %s가 처음과 다르면 멈춘다",
  async (_what, stage, other) => {
    const room = await played([0, 1], true);
    const { problems } = await comeBack(room, 1, (m, from) =>
      from === 1 && m.k === "chain" && m.stage === stage
        ? { ...m, ...other }
        : m,
    );
    expect(problems).toEqual([UNDONE_DIFFERS]);
  },
);

it("증명을 만들 때 아직 오지 않은 덱이 있으면, 그 덱을 받은 뒤에 만든다", async () => {
  const room = await played([0, 1, 2]);
  const late = (m: FairWire, from: number) =>
    from === 2 && m.k === "chain" && m.stage === "shuffle";
  const early = { ...room, said: room.said.filter((s) => !late(...s)) };
  const { fresh, sent } = await comeBack(early, 1);
  expect(proofs(sent, "shuffle").commits).toEqual([]);
  for (const [message, from] of room.said)
    if (late(message, from)) fresh.receive(message, from);
  await passWaits({ clock: room.clock, settle: () => fresh.idle() });
  expect(proofs(sent, "shuffle").commits).toEqual(
    proofs(saidBy(room, 1), "shuffle").commits,
  );
});

it.each([0, 1])(
  "%i번은 덱을 보내기 전에 그 차례의 열쇠와 지문을 함께 남긴다",
  async (id) => {
    let saved: PartySnapshot | undefined;
    const atSend: [string, boolean, boolean][] = [];
    const net = network([0, 1], {
      rewrite: (m, from) => {
        if (from === id && m.k === "chain") {
          const key = `${m.round}:${m.stage}:${m.index}`;
          const has = (list?: readonly unknown[]) =>
            list?.includes(key) === true;
          atSend.push([
            m.stage,
            has(saved?.sent),
            has(saved?.steps?.map(([step]) => step)),
          ]);
        }
        return m;
      },
    });
    const mine = net.devices[id] as FairDevice;
    const save = () => {
      saved = mine.snapshotAll()[1];
    };
    // 방장은 저장을 미뤘다가 한 번에 한다
    mine.on("persist", id === 0 ? () => queueMicrotask(save) : save);
    for (const d of net.devices) begin(d, [0, 1], false);
    await net.settle();
    expect(atSend).toEqual([
      ["shuffle", true, true],
      ["relock", true, true],
    ]);
  },
);

it("받은 덱이 달라 멈추면, 아직 하지 않은 차례의 덱을 보내지 않는다", async () => {
  const room = await played([0, 1]);
  const shuffled = "0:shuffle:1";
  const said = room.said.filter(
    ([m, from]) => !(from === 1 && m.k === "chain" && m.stage === "relock"),
  );
  const { sent, problems } = await comeBack(
    { ...room, said },
    1,
    swapDeck(0, "shuffle"),
    ({ chain: _, steps = [], ...saved }) => ({
      ...saved,
      sent: [shuffled],
      steps: steps.filter(([step]) => step === shuffled),
    }),
  );
  expect(problems).toEqual([UNDONE_DIFFERS]);
  expect(sent.filter((m) => m.k === "chain")).toEqual([]);
});

describe("지문이 없는 저장본", () => {
  it("지문을 남기지 않던 화면의 것이면 그 화면이 내던 증명을 내고 판을 잇는다", async () => {
    const room = await played([0, 1]);
    const { fresh, sent, problems } = await comeBack(
      room,
      1,
      undefined,
      ({ steps: _, ...old }) => old,
    );
    const kept = fresh.snapshotAll()[1] as PartySnapshot;
    expect(kept.oldSteps).toEqual(["0:shuffle:1", "0:relock:1"]);
    const e = BigInt(`0x${new Map(kept.passes).get("shuffle")}`);
    const received = saidBy(room, 0).find(
      (m): m is Chain => m.k === "chain" && m.stage === "shuffle",
    );
    const { commit } = await commitShuffle(
      groupOf("r255"),
      { device: 1, deal: 1, round: 0, stage: "shuffle" },
      (received as Chain).deck.map((hex) => BigInt(`0x${hex}`)),
      e,
    );
    expect(proofs(sent, "shuffle").commits).toEqual([commit]);
    expect(keyProofs(sent)).toHaveLength(1);
    expect(problems).toEqual([]);
  });

  it("지문을 남기지 않던 화면의 것이어도 받은 덱이 다르면 열쇠 증명을 내지 않는다", async () => {
    const room = await played([0, 1]);
    const { sent } = await comeBack(
      room,
      1,
      swapDeck(0, "relock"),
      ({ steps: _, ...old }) => old,
    );
    expect(keyProofs(sent)).toEqual([]);
  });

  it("지문을 남기지 않던 화면의 것이어도 다시 섞을 때 받은 덱이 다르면 바꾸기 증명을 내지 않는다", async () => {
    const room = await played([0, 1], true);
    const { fresh, sent } = await comeBack(
      room,
      1,
      swapDeck(0, "convert"),
      ({ steps: _, ...old }) => old,
    );
    fresh.revealAll(1);
    await fresh.idle();
    expect(sent.some((m) => m.k === "keys")).toBe(true);
    expect(sent.filter((m) => m.k === "cproof")).toEqual([]);
  });

  describe("저장이 뒤처져 그 차례가 없는데 전에 보낸 내 덱이 돌아왔다", () => {
    /** `mine`은 상대 덱(1)과 견준 내 덱의 차례 */
    async function behind(mine: number) {
      const room = await played([0, 1]);
      const turn = ([m, from]: Said) =>
        m.k !== "chain" ? 3 : from === 1 ? mine : m.stage === "shuffle" ? 1 : 2;
      const back = await comeBack(
        { ...room, said: room.said.toSorted((a, b) => turn(a) - turn(b)) },
        1,
        undefined,
        ({ chain: _, ...saved }) => ({ ...saved, sent: [], steps: [] }),
      );
      back.fresh.revealAll(1);
      await back.fresh.idle();
      return back;
    }

    it.each([
      ["앞 차례 덱보다 먼저", 0],
      ["앞 차례 덱 바로 뒤에", 1],
    ])(
      "%s 오면 열쇠와 섞기 증명의 답을 내지 않고 이름 없이 멈춘다",
      async (_when, mine) => {
        const { fresh, sent, problems } = await behind(mine);
        expect(problems).toEqual([UNDONE_DIFFERS]);
        expect(await fresh.shuffleCulprit(1)).toBeNull();
        expect(sent.filter((m) => m.k === "keys")).toEqual([]);
        expect(proofs(sent, "shuffle").answers).toEqual([]);
      },
    );

    it("다시 잠근 덱이 앞사람 덱보다 먼저 오면 열쇠를 내지 않고 이름 없이 멈춘다", async () => {
      const room = await played([0, 1, 2]);
      const turn = ([m, from]: Said) =>
        m.k !== "chain" ? 3 : m.stage === "shuffle" ? 0 : from === 1 ? 2 : 1;
      const shuffled = "0:shuffle:2";
      const { fresh, sent, problems } = await comeBack(
        { ...room, said: room.said.toSorted((a, b) => turn(a) - turn(b)) },
        2,
        undefined,
        ({ chain: _, steps = [], ...saved }) => ({
          ...saved,
          sent: [shuffled],
          steps: steps.filter(([step]) => step === shuffled),
        }),
      );
      fresh.revealAll(1);
      await fresh.idle();
      expect(problems).toEqual([UNDONE_DIFFERS]);
      expect(sent.filter((m) => m.k === "keys")).toEqual([]);
    });

    it("다음 차례 덱보다도 늦게 오면, 멈춘 뒤 열리지 않는 카드를 누구 탓으로도 알리지 않는다", async () => {
      const { problems } = await behind(2.5);
      expect(problems).toEqual([UNDONE_DIFFERS]);
    });
  });
});

it("남긴 열쇠가 보내지 않은 차례의 것이면, 새 열쇠로 다시 계산한다", async () => {
  const room = await played([0, 1]);
  const isShuffle = (m: FairWire): m is Chain =>
    m.k === "chain" && m.stage === "shuffle";
  const sentBefore = saidBy(room, 1).find(isShuffle);
  // 1번이 덱을 보내기 전까지 오간 것만 있다
  const said = room.said.filter(([m, from]) => from === 0 && isShuffle(m));
  const { sent } = await comeBack(
    { ...room, said },
    1,
    undefined,
    ({ chain: _, ...saved }) => ({ ...saved, sent: [], steps: [] }),
  );
  const again = sent.find(isShuffle);
  expect(again?.deck).toHaveLength(DECK.length);
  expect(again?.deck.filter((c) => sentBefore?.deck.includes(c))).toEqual([]);
  expect(again?.nc).not.toBe(sentBefore?.nc);
});
