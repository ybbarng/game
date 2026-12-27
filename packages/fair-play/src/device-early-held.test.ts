/** 판을 시작하기 전에 먼저 온 메시지를 맡아 두는 양 */
import { describe, expect, it } from "vitest";

import {
  EARLY_CHARS_PER_DEAL,
  EARLY_DEALS,
  EARLY_PER_DEAL,
  type FairWire,
} from "./device";
import { TEST_DECK } from "./device-fixture";
import { IDS, room } from "./device-split-fixture";

type Chain = Extract<FairWire, { k: "chain" }>;

const chain = (deal: number, index = 0, value = "ab"): Chain => ({
  t: "fp",
  k: "chain",
  deal,
  round: 0,
  stage: "shuffle",
  index,
  deck: TEST_DECK.map(() => value),
});

/** 아직 아무 판도 시작하지 않은 2번 기기. `held(from)`은 그 사람에게 받아 맡아 둔 것의 [판, 차례] */
function newcomer() {
  const device = room().devices[2];
  const held = (from: number) =>
    (
      device as unknown as { early: { from: number; message: Chain }[] }
    ).early.flatMap((e) =>
      e.from === from ? [[e.message.deal, e.message.index]] : [],
    );
  return { device, held };
}

const times = (n: number) => Array.from({ length: n }, (_, i) => i);

it("다른 사람들이 먼저 시작한 여섯 판의 메시지를 모두 받아 둔 기기도 여섯 판을 차례로 끝까지 섞는다", async () => {
  const net = room();
  const [first, second, late] = net.devices;
  const deals = times(6).map((i) => i + 1);
  for (const deal of deals)
    for (const d of [first, second]) d.start(deal, IDS, TEST_DECK);
  await net.settle();
  for (const deal of deals) late.start(deal, IDS, TEST_DECK);
  await net.settle();
  const decks = (d: typeof late) => deals.map((deal) => d.ledger(deal)?.deck);
  expect(decks(late).map((deck) => deck?.length)).toEqual(
    deals.map(() => TEST_DECK.length),
  );
  expect(decks(late)).toEqual(decks(first));
  expect(net.found).toEqual([]);
});

describe("한 사람에게서 직접 받은 것", () => {
  it("한 판의 수가 넘치면 새로 온 것을 받지 않고, 다른 사람의 것은 받는다", () => {
    const { device, held } = newcomer();
    for (const i of times(EARLY_PER_DEAL + 3)) device.receive(chain(1, i), 1);
    device.receive(chain(1, 0), 0);
    expect(held(1)).toEqual(times(EARLY_PER_DEAL).map((i) => [1, i]));
    expect(held(0)).toEqual([[1, 0]]);
  });

  it("한 판의 글자 수가 넘치면 새로 온 것을 받지 않는다", () => {
    const { device, held } = newcomer();
    // 두 개까지 들어가는 크기
    const value = "a".repeat(
      Math.floor(EARLY_CHARS_PER_DEAL / 2.5 / TEST_DECK.length),
    );
    for (const i of times(3)) device.receive(chain(1, i, value), 1);
    device.receive(chain(2, 0, value), 1);
    expect(held(1)).toEqual([
      [1, 0],
      [1, 1],
      [2, 0],
    ]);
  });

  it("판의 수가 넘치면 가장 앞 판을 버리고, 더 앞 판은 받지 않는다", () => {
    const { device, held } = newcomer();
    device.receive(chain(1), 0);
    for (const i of times(EARLY_DEALS + 1)) device.receive(chain(i + 1), 1);
    device.receive(chain(1), 1);
    expect(held(1)).toEqual(times(EARLY_DEALS).map((i) => [i + 2, 0]));
    expect(held(0)).toEqual([[1, 0]]);
  });

  it("판 번호가 정수가 아니면 받지 않는다", () => {
    const { device, held } = newcomer();
    device.receive(chain(1.5), 1);
    expect(held(1)).toEqual([]);
  });

  it("어느 판을 시작하면 그보다 앞 판의 것은 치운다", () => {
    const { device, held } = newcomer();
    for (const deal of [1, 2, 3, 4]) device.receive(chain(deal), 1);
    device.start(3, IDS, TEST_DECK);
    expect(held(1)).toEqual([[4, 0]]);
  });
});

describe.each([
  ["방장이 다시 보낸 것", true, false],
  ["새로고침한 방장이 저장해 둔 것", false, true],
] as const)("%s", (_, relayed, stored) => {
  it("판과 메시지의 수를 세지 않고, 직접 받은 것이 넘쳐도 남는다", () => {
    const { device, held } = newcomer();
    const many = EARLY_DEALS + 4;
    for (const i of times(many))
      device.receive(chain(i + 1, 5), 1, relayed, stored);
    for (const i of times(many)) device.receive(chain(i + 1), 1);
    expect(held(1).filter(([, index]) => index === 5)).toEqual(
      times(many).map((i) => [i + 1, 5]),
    );
  });

  it("뒤의 판을 먼저 시작해도 앞 판의 것이 남는다", () => {
    const { device, held } = newcomer();
    for (const deal of [1, 2]) device.receive(chain(deal), 1, relayed, stored);
    device.start(2, IDS, TEST_DECK);
    expect(held(1)).toEqual([[1, 0]]);
  });
});
