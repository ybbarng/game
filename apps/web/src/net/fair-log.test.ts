/** 방장이 오간 멘탈 포커 메시지 가운데 무엇을 적어 두고, 무엇을 탭에 저장하나 */
import { describe, expect, it } from "vitest";

import {
  ANSWER_CHARS,
  FairLog,
  LOG_CHARS_PER_DEAL,
  LOG_PER_DEAL,
  LOG_WAITING_DEALS,
  STORE_CHARS_PER_DEAL,
} from "./fair-log";
import type { FairItem } from "./host-store";
import type { FairMessage } from "./protocol";

type Chain = Extract<FairMessage, { k: "chain" }>;
type Keys = Extract<FairMessage, { k: "keys" }>;
type Proof = Extract<FairMessage, { k: "sproof" }>;

const HEX = "a3".repeat(32);
const PROOF = { round: 0, proof: { a: HEX, b: HEX, z: HEX } };

const keys = (
  deal: number,
  slots: number[],
  more: Partial<Keys> = {},
): Keys => ({
  t: "fp",
  k: "keys",
  deal,
  from: 1,
  reason: "deal",
  keys: slots.map((slot) => [slot, HEX]),
  ...more,
});
const chain = (deal: number, index = 1): Chain => ({
  t: "fp",
  k: "chain",
  deal,
  round: 0,
  stage: "shuffle",
  index,
  deck: [HEX],
});
/** 글자 수가 `chars`쯤인 메시지 */
const long = (deal: number, chars: number): FairMessage => ({
  ...nonce(deal),
  ncs: "b".repeat(chars),
});
const convert = (deal: number): FairMessage => ({
  t: "fp",
  k: "cproof",
  deal,
  from: 1,
  proof: PROOF.proof,
});
const commit = (deal: number, from = 1, more: object = {}): Proof =>
  ({
    t: "fp",
    k: "sproof",
    deal,
    from,
    round: 0,
    stage: "shuffle",
    commit: { z: HEX, d: [[HEX]] },
    ...more,
  }) as never;
const nonce = (deal: number, from = 1): Proof => ({
  t: "fp",
  k: "sproof",
  deal,
  from,
  round: 0,
  stage: "shuffle",
  nonce: HEX,
});
const query = (id: string, deal: number): FairMessage => ({
  t: "fp",
  k: "query",
  id,
  query: { kind: "kill", deal, card: "SA" },
});
const answer = (id: string, have: boolean, from = 1): FairMessage => ({
  t: "fp",
  k: "answer",
  id,
  from,
  have,
});

/** 방장이 `started`의 판을 시작한 기록 */
function open(...started: number[]) {
  const deals = new Set(started);
  const stored: [number, FairItem][] = [];
  const log = new FairLog(
    (deal) => deals.has(deal),
    (deal, item) => stored.push([deal, item]),
  );
  return {
    log,
    stored,
    logged: () => log.items.map((e) => e.message),
    begin(deal: number) {
      deals.add(deal);
      log.begin(deal);
    },
  };
}

describe("참가자에게 받은 메시지", () => {
  it("열쇠와 섞기 증명, 물음의 답을 받은 차례대로 적는다", () => {
    const { log, logged } = open(1);
    log.keep(0, query("q1", 1));
    const sent: FairMessage[] = [keys(1, [3]), nonce(1), answer("q1", true)];
    for (const message of sent) log.receive(1, message);
    expect(logged()).toEqual([query("q1", 1), ...sent]);
  });

  it("카드를 다시 여는 데 필요한 것만 탭에 저장한다", () => {
    const { log, stored } = open(1);
    log.keep(0, query("q1", 1));
    stored.length = 0;
    for (const message of [keys(1, [3]), nonce(1), answer("q1", true)])
      log.receive(1, message);
    expect(stored).toEqual([[1, { from: 1, message: keys(1, [3]) }]]);
  });

  it.each([
    ["섞은 덱", chain(1)],
    ["바꾸기 증명", convert(1)],
  ])(
    "%s은 받는 대로가 아니라 방장의 기기가 받아 쓴 것만 적는다",
    (_name, message) => {
      const { log, stored, logged } = open(1);
      log.receive(1, message);
      expect(logged()).toEqual([]);
      log.keepUsed(1, message as Chain);
      expect(logged()).toEqual([message]);
      expect(stored).toEqual([[1, { from: 1, message }]]);
    },
  );

  it("방장의 기기가 받아 쓴 열쇠를 적고 저장한다", () => {
    const { log, stored, logged } = open(1);
    log.keepUsed(1, keys(1, [3]));
    expect(logged()).toEqual([keys(1, [3])]);
    expect(stored).toEqual([[1, { from: 1, message: keys(1, [3]) }]]);
  });

  it("넘긴 카드의 열쇠, 다 나눠 받았다는 말, 방장만 보내는 말은 적지 않는다", () => {
    const { log, logged } = open(1);
    log.receive(1, {
      t: "fp",
      k: "handover",
      deal: 1,
      from: 1,
      to: 2,
      keys: [[3, HEX]],
    });
    log.receive(1, { t: "fp", k: "ready", deal: 1, from: 1 });
    log.receive(1, { t: "fp", k: "deck", deal: 1, slot: 3, to: 1 });
    expect(logged()).toEqual([]);
  });

  it("보낸 자리와 다른 번호를 적은 것은 적지 않는다", () => {
    const { log, logged } = open(1);
    log.receive(2, keys(1, [3]));
    expect(logged()).toEqual([]);
  });

  it("똑같은 것은 한 번만 적는다", () => {
    const { log, logged } = open(1);
    log.receive(1, nonce(1));
    log.receive(1, nonce(1));
    expect(logged()).toEqual([nonce(1)]);
  });
});

describe("아직 시작하지 않은 판의 메시지", () => {
  it("방장이 그 판을 시작할 때 적고 저장한다", () => {
    const { log, stored, begin } = open(64);
    log.receive(1, keys(65, [3]));
    expect(stored).toEqual([]);
    begin(65);
    expect(stored).toEqual([[65, { from: 1, message: keys(65, [3]) }]]);
    expect(log.items).toEqual([{ from: 1, message: keys(65, [3]) }]);
  });

  it("그사이 돌아온 참가자에게도, 시작한 뒤 돌아온 참가자에게도 보낸다", () => {
    const { log, begin } = open(64);
    log.receive(1, nonce(65));
    log.receive(1, commit(65));
    for (const start of [() => {}, () => begin(65)]) {
      start();
      expect(log.items).toEqual([{ from: 1, message: nonce(65) }]);
      expect(log.commits).toEqual([{ from: 1, message: commit(65) }]);
    }
  });

  it("다른 판을 시작할 때는 그대로 맡아 둔다", () => {
    const { log, stored, begin } = open();
    log.receive(1, keys(65, [3]));
    begin(64);
    expect(stored).toEqual([]);
    begin(65);
    expect(stored).toHaveLength(1);
  });

  it("사람마다 여덟 판까지 맡고, 다른 사람의 몫은 줄지 않는다", () => {
    const { log } = open();
    for (let deal = 1; deal <= LOG_WAITING_DEALS + 1; deal++)
      log.receive(1, nonce(deal));
    log.receive(2, nonce(20, 2));
    expect(log.items.map((e) => (e.message as Proof).deal)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 20,
    ]);
  });

  it("한 판에 맡는 수와 글자 수에도 끝이 있다", () => {
    const { log } = open();
    for (let i = 0; i <= LOG_PER_DEAL; i++) log.receive(1, keys(1, [i]));
    expect(log.items).toHaveLength(LOG_PER_DEAL);
    log.receive(1, long(2, LOG_CHARS_PER_DEAL - 1_000));
    log.receive(1, long(2, 1_000));
    expect(log.items).toHaveLength(LOG_PER_DEAL + 1);
  });

  it("판 번호가 정수가 아니면 맡지 않는다", () => {
    const { log } = open();
    log.receive(1, keys(1.5, [3]));
    log.receive(1, keys("1" as never, [3]));
    expect(log.items).toEqual([]);
  });
});

describe("한 사람이 한 판에 적는 양", () => {
  it("수를 채우면 더 적지 않고, 다른 사람과 다른 판은 그대로 적는다", () => {
    const { log } = open(1, 2);
    for (let i = 0; i <= LOG_PER_DEAL; i++) log.receive(1, keys(1, [i]));
    expect(log.items).toHaveLength(LOG_PER_DEAL);
    log.receive(1, keys(2, [0]));
    log.receive(2, keys(1, [0], { from: 2 }));
    expect(log.items).toHaveLength(LOG_PER_DEAL + 2);
  });

  it("글자 수를 넘기는 것은 적지 않고, 뒤에 온 작은 것은 적는다", () => {
    const { log, logged } = open(1);
    log.receive(1, long(1, LOG_CHARS_PER_DEAL - 1_000));
    log.receive(1, long(1, 1_000));
    log.receive(1, keys(1, [3]));
    expect(logged()).toEqual([
      long(1, LOG_CHARS_PER_DEAL - 1_000),
      keys(1, [3]),
    ]);
  });

  it("증명이 딸린 열쇠는 저장하는 글자 수까지 받은 대로 적고, 넘으면 받아 쓴 값만 적고 저장한다", () => {
    const { log, stored, logged } = open(1);
    const z = "b".repeat(STORE_CHARS_PER_DEAL - 1_000);
    const proofs = [{ round: 0, proof: { ...PROOF.proof, z } }];
    const first = keys(1, [3], { proofs });
    log.receive(1, first);
    log.receive(1, keys(1, [4], { proofs }));
    expect(logged()).toEqual([first]);
    log.keepUsed(1, keys(1, [4]));
    expect(logged()).toEqual([first, keys(1, [4])]);
    expect(stored.map(([, item]) => item.message)).toEqual(logged());
  });

  it("저장하지 않은 것은 저장하는 글자 수로 세지 않는다", () => {
    const { log, stored } = open(1);
    log.receive(1, long(1, STORE_CHARS_PER_DEAL));
    log.receive(1, keys(1, [3]));
    expect(stored).toEqual([[1, { from: 1, message: keys(1, [3]) }]]);
  });

  it("똑같은 것이 다시 와도 양을 더 쓰지 않는다", () => {
    const { log, logged } = open(1);
    for (let i = 0; i < LOG_PER_DEAL; i++) log.receive(1, nonce(1));
    log.receive(1, keys(1, [3]));
    expect(logged()).toEqual([nonce(1), keys(1, [3])]);
  });

  it("방장의 기기가 받아 쓴 것은 양과 상관없이 적고 저장한다", () => {
    const { log, stored } = open(1);
    for (let i = 0; i < LOG_PER_DEAL; i++) log.receive(1, keys(1, [i]));
    const before = [log.items.length, stored.length] as const;
    const used = [
      chain(1),
      keys(1, [LOG_PER_DEAL]),
      keys(1, [3], { of: 2 }),
      convert(1),
    ];
    for (const message of used) log.keepUsed(1, message as Chain);
    const items = used.map((message) => ({ from: 1, message }));
    expect(log.items.slice(before[0])).toEqual(items);
    expect(stored.slice(before[1])).toEqual(items.map((item) => [1, item]));
  });

  it("받아 쓴 덱은 다른 메시지를 적는 양을 줄이지 않는다", () => {
    const { log } = open(1);
    log.keepUsed(1, chain(1));
    log.keep(1, chain(1, 2));
    for (let i = 0; i <= LOG_PER_DEAL; i++) log.receive(1, keys(1, [i]));
    expect(log.items).toHaveLength(LOG_PER_DEAL + 2);
  });

  it("새로고침하기 전에 저장한 것은 양을 보지 않고 되살리고, 그 뒤에 받는 것과 함께 센다", () => {
    const { log, stored } = open(1);
    log.keep(1, long(1, STORE_CHARS_PER_DEAL));
    log.keep(1, long(1, LOG_CHARS_PER_DEAL));
    expect(stored).toHaveLength(2);
    log.receive(1, keys(1, [3]));
    expect(log.items).toHaveLength(2);
  });

  it("한 판 더를 시작하면 모두 지우고 처음부터 센다", () => {
    const { log, logged } = open(1);
    const game = [
      long(1, LOG_CHARS_PER_DEAL - 1_000),
      keys(1, [3]),
      answer("q1", true),
    ];
    log.keep(0, query("q1", 1));
    for (const message of game) log.receive(1, message);
    log.receive(1, commit(1));
    log.receive(1, nonce(2));
    log.clear();
    expect(log.items).toEqual([]);
    expect(log.commits).toEqual([]);

    log.receive(1, answer("q1", true));
    expect(logged()).toEqual([]);
    log.keep(0, query("q1", 1));
    for (const message of game) log.receive(1, message);
    expect(logged()).toEqual([query("q1", 1), ...game]);
  });
});

describe("카드 열쇠", () => {
  const proven = (z: string, more: Partial<Keys> = {}) =>
    keys(1, [3, 4], {
      proofs: [{ round: 0, proof: { ...PROOF.proof, z } }],
      ...more,
    });

  it("같은 열쇠에 증명만 새로 만들어 다시 보내면 적지 않는다", () => {
    const { log, logged } = open(1);
    log.receive(1, proven("01"));
    log.receive(1, proven("02"));
    log.receive(1, keys(1, [3]));
    expect(logged()).toEqual([proven("01")]);
  });

  it.each([
    ["본인이", {}],
    ["대신", { of: 2 }],
  ])(
    "%s 낸 열쇠를 받은 대로 적었으면, 기기가 그 값을 써도 또 적지 않는다",
    (_name, of) => {
      const { log, logged } = open(1);
      log.receive(1, proven("01", of));
      log.keepUsed(1, keys(1, [3], { ...of, reason: "play" }));
      expect(logged()).toEqual([proven("01", of)]);
    },
  );

  it("새로고침하기 전에 저장한 열쇠를 다시 보내도 적지 않는다", () => {
    const { log, logged } = open(1);
    log.keep(1, proven("01"));
    log.receive(1, proven("02"));
    expect(logged()).toEqual([proven("01")]);
  });

  it("앞서 증명 없이 온 열쇠에 증명이 오면 적는다", () => {
    const { log, logged } = open(1);
    log.receive(1, keys(1, [3, 4]));
    log.receive(1, proven("01"));
    expect(logged()).toEqual([keys(1, [3, 4]), proven("01")]);
  });

  it("증명이 쓴 덱의 지문이 다르면 적는다", () => {
    const { log } = open(1);
    log.receive(1, proven("01", { of: 2, in: "11" }));
    log.receive(1, proven("02", { of: 2, in: "22" }));
    expect(log.items).toHaveLength(2);
  });

  it("하나라도 새 열쇠가 들었으면 통째로 적는다", () => {
    const { log, logged } = open(1);
    log.receive(1, keys(1, [3]));
    log.receive(1, keys(1, [3, 4]));
    expect(logged()).toEqual([keys(1, [3]), keys(1, [3, 4])]);
  });

  it("같은 자리에 다른 값을 내거나 남의 열쇠를 대신 내면 적는다", () => {
    const { log } = open(1);
    log.receive(1, keys(1, [3]));
    log.receive(1, keys(1, [3], { keys: [[3, "b4".repeat(32)]] }));
    log.receive(1, keys(1, [3], { of: 2 }));
    expect(log.items).toHaveLength(3);
  });

  it("모양이 다른 것은 받는 기기가 보고 알리게 적는다", () => {
    const { log, logged } = open(1);
    const broken = keys(1, [], { keys: null as never });
    log.receive(1, broken);
    expect(logged()).toEqual([broken]);
  });
});

describe("방장이 낸 물음의 답", () => {
  it("물음마다 한 사람에게 하나만 적는다", () => {
    const { log, logged } = open(2);
    log.keep(0, query("q1", 2));
    log.receive(1, answer("q1", false));
    log.receive(1, answer("q1", true));
    log.receive(2, answer("q1", true, 2));
    expect(logged().slice(1)).toEqual([
      answer("q1", false),
      answer("q1", true, 2),
    ]);
  });

  it("다른 메시지의 양과 상관없이 적되, 너무 긴 답은 적지 않는다", () => {
    const { log } = open(2);
    log.keep(0, query("q1", 2));
    for (let i = 0; i < LOG_PER_DEAL; i++) log.receive(1, keys(2, [i]));
    const card = "S".repeat(ANSWER_CHARS);
    log.receive(1, {
      ...answer("q1", false),
      query: { kind: "kill", deal: 2, card },
    } as never);
    log.receive(1, answer("q1", false));
    expect(log.items.at(-1)).toEqual({ from: 1, message: answer("q1", false) });
    expect(log.items).toHaveLength(LOG_PER_DEAL + 2);
  });

  it("내지 않은 물음의 답은 적지 않는다", () => {
    const { log, logged } = open(2);
    log.receive(1, answer("q9", true));
    expect(logged()).toEqual([]);
  });
});

describe("섞기 증명 약속", () => {
  it("기록과 따로 두고 저장하지 않는다", () => {
    const { log, stored } = open(1);
    log.receive(1, commit(1));
    expect(log.items).toEqual([]);
    expect(log.commits).toEqual([{ from: 1, message: commit(1) }]);
    expect(stored).toEqual([]);
  });

  it("새 판의 약속이 오면 앞 판의 약속을 지운다", () => {
    const { log } = open(1, 2);
    log.keep(0, commit(1, 0));
    log.receive(1, commit(1));
    log.receive(1, commit(2));
    expect(log.commits).toEqual([{ from: 1, message: commit(2) }]);
  });

  it("아직 시작하지 않은 판의 약속이 와도 지금 판의 약속은 남는다", () => {
    const { log } = open(1);
    log.keep(0, commit(1, 0));
    log.receive(1, commit(5000));
    expect(log.commits).toContainEqual({ from: 0, message: commit(1, 0) });
  });

  it("같은 단계의 약속은 나중 것으로 바꾼다", () => {
    const { log } = open(1);
    const again = commit(1, 1, { commit: { z: "01", d: [["02"]] } });
    log.receive(1, commit(1));
    log.receive(1, again);
    expect(log.commits).toEqual([{ from: 1, message: again }]);
  });

  it("섞기에 있는 단계의 약속만 둔다", () => {
    const { log } = open(1);
    log.receive(1, commit(1, 1, { round: 1, stage: "poolShuffle" }));
    log.receive(1, commit(1, 1, { round: 2 }));
    log.receive(1, commit(1, 1, { stage: "relock" }));
    expect(log.commits).toHaveLength(1);
  });

  it("한 판의 글자 수보다 긴 약속은 두지 않는다", () => {
    const { log } = open(1);
    const long = { z: HEX, d: [["c".repeat(LOG_CHARS_PER_DEAL)]] };
    log.receive(1, commit(1, 1, { commit: long }));
    expect(log.commits).toEqual([]);
  });

  it("늦게 온 앞 판의 약속은 한 사람마다 뒤의 두 판까지 둔다", () => {
    const { log } = open(1, 2, 3);
    log.receive(1, commit(3));
    log.receive(1, commit(2));
    log.receive(1, commit(1));
    expect(log.commits.map((e) => (e.message as Proof).deal)).toEqual([3, 2]);
  });
});
