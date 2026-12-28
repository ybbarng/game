/** 방장이 새로고침해 돌아오는 판을 만드는 시험 틀 */
import { expect } from "vitest";

import type { FairWire } from "./device";
import { network, TEST_DECK } from "./device-fixture";
import type { PartySnapshot } from "./protocol";

export type Found = [device: number, reason: string, culprit: number | null];
export type Chain = Extract<FairWire, { k: "chain" }>;

/** 세 기기가 한 장씩 받는다. n번 자리는 n번 기기의 것이다 */
export const DECK = TEST_DECK.slice(0, 3);
export const OWNERS: ReadonlyMap<number, number> = new Map([
  [0, 0],
  [1, 1],
  [2, 2],
]);

/** 카드를 나눠 가진 판. `said`는 기기들이 보낸 것 */
export async function dealt(ids: readonly number[]) {
  const link = { now: "h1" };
  const said: [FairWire, number][] = [];
  const net = network([...ids], {
    hostLink: () => link.now,
    passedTo: (_deal, slot) => (slot === 0 ? { from: 0, to: 1 } : null),
    rewrite: (message, from) => {
      said.push([message, from]);
      return message;
    },
  });
  const found: Found[] = [];
  const owners = new Map(
    [...OWNERS].map(([slot, owner]) => [slot, ids.includes(owner) ? owner : 0]),
  );
  const begin = (d = net.devices[0]) => {
    d?.on("problem", (_deal, reason, culprit) =>
      found.push([d.id, reason, culprit]),
    );
    d?.start(1, [...ids], DECK);
    d?.assign(1, owners);
  };
  for (const d of net.devices) begin(d);
  await net.settle();
  expect(found).toEqual([]);
  const saidByHost = <K extends FairWire["k"]>(k: K) =>
    said.find(([m, from]) => from === 0 && m.k === k)?.[0] as Extract<
      FairWire,
      { k: K }
    >;
  /**
   * 참가자가 새로고침해 돌아온다. `keep`으로 탭에 남은 것을 바꾼다. 덱은 `heard`가 돌려준 대로 다시 듣는다(기본은 전에
   * 오간 그대로)
   */
  const guestReturns = async (
    id: number,
    {
      keep = (saved) => saved,
      heard = (chain) => chain,
    }: {
      keep?: (saved: PartySnapshot) => PartySnapshot;
      heard?: (chain: Chain, from: number) => Chain;
    } = {},
  ) => {
    const old = net.devices[ids.indexOf(id)]?.snapshotAll()[1];
    const kept = JSON.parse(JSON.stringify(old)) as PartySnapshot;
    const fresh = net.reload(id, { 1: keep(kept) });
    begin(fresh);
    for (const [message, from] of [...said])
      if (message.k === "chain") fresh.receive(heard(message, from), from);
    await net.settle();
  };
  /** 이 판을 남기지 못한 방장이 새로고침해 돌아오고, 참가자들은 전에 보낸 것을 다시 보낸다 */
  const hostReturns = () => {
    link.now = "h2";
    const host = net.reload(0, {});
    const again = said.filter(([, from]) => from !== 0);
    return {
      host,
      again,
      resend: () => {
        for (const [message, from] of again) host.receive(message, from);
      },
      begin: () => begin(host),
    };
  };
  return { ...net, link, found, begin, saidByHost, guestReturns, hostReturns };
}
