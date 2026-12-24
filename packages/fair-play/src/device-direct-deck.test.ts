/** 섞은 덱을 본인에게 직접 받았으면, 틀렸을 때 보낸 기기를 짚는다 */
import { expect, it } from "vitest";

import {
  TEST_DECK as DECK,
  network,
  TEST_OWNERS as OWNERS,
} from "./device-fixture";

const IDS = [0, 1, 2];

it.each(["shuffle", "relock"] as const)(
  "%s 단계에서 직접 받은 덱의 값이 숫자가 아니면, 받은 기기가 모두 보낸 기기를 짚는다",
  async (stage) => {
    const { devices, settle } = network(IDS, {
      rewrite: (message, from) =>
        from === 1 && message.k === "chain" && message.stage === stage
          ? { ...message, deck: message.deck.map((card) => `${card}번`) }
          : message,
    });
    const found: [number, string, number | null][] = [];
    for (const d of devices) {
      d.on("problem", (_deal, reason, culprit) =>
        found.push([d.id, reason, culprit]),
      );
      d.start(1, IDS, DECK);
      d.assign(1, OWNERS);
    }
    await settle();
    expect(found.sort(([a], [b]) => a - b)).toEqual([
      [0, "덱 값이 숫자가 아니에요.", 1],
      [2, "덱 값이 숫자가 아니에요.", 1],
    ]);
  },
);
