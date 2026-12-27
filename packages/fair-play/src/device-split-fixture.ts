/** 받은 메시지가 사람마다 다른 판을 만드는 시험 틀 */
import type { FairDevice, FairWire } from "./device";
import {
  TEST_DECK as DECK,
  network,
  TEST_OWNERS as OWNERS,
  passWaits,
} from "./device-fixture";

export const IDS = [0, 1, 2];
export const SPLIT = "섞은 덱이 사람마다 달라요.";

type Found = [device: number, reason: string, culprit: number | null];
type Trio = [FairDevice, FairDevice, FairDevice];

/** 세 기기가 한 판을 나눈다. `heard`로 `to`번이 `from`번에게 받는 메시지를 바꾼다 */
export function room(
  heard: (message: FairWire, from: number, to: number) => FairWire = (m) => m,
  options: Parameters<typeof network>[1] = {},
) {
  const net = network(IDS, options);
  const found: Found[] = [];
  for (const d of net.devices) {
    const receive = d.receive.bind(d);
    d.receive = (message, from, relayed, stored) =>
      receive(heard(message, from, d.id), from, relayed, stored);
    d.on("problem", (_deal, reason, culprit) =>
      found.push([d.id, reason, culprit]),
    );
  }
  const begin = () => {
    for (const d of net.devices) {
      d.start(1, IDS, DECK);
      d.assign(1, OWNERS);
    }
  };
  /** 판을 끝까지 열고 섞기 증명까지 마친다 */
  const finish = async () => {
    await passWaits(net);
    for (const d of net.devices) d.revealAll(1);
    await passWaits(net);
  };
  return { ...net, devices: net.devices as Trio, found, begin, finish };
}

export const isChain = (message: FairWire, stage: string) =>
  message.k === "chain" && message.stage === stage;

/** 짚인 기기들 */
export const named = (found: readonly Found[]) =>
  [...new Set(found.map(([, , culprit]) => culprit))].filter((c) => c !== null);
