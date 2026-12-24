/** 카드를 겹쳐 섞은 사람이 섞기 증명의 한 부분을 한 사람에게만 보내지 않아도, 정직한 사람은 짚이지 않는다 */
import { expect, it } from "vitest";

import {
  TEST_DECK as DECK,
  network,
  TEST_OWNERS as OWNERS,
  passWaits,
} from "./device-fixture";

const IDS = [0, 1, 2];

it.each([
  [0, "약속", "commit"],
  [0, "비밀 값", "nonce"],
  [1, "약속", "commit"],
  [1, "비밀 값", "nonce"],
  [2, "약속", "commit"],
  [2, "비밀 값", "nonce"],
] as const)(
  "%i번이 카드를 겹쳐 섞고 증명의 %s만 다음 사람에게 보내지 않아도, 정직한 두 사람은 짚이지 않는다",
  async (cheat, _name, part) => {
    const net = network(IDS, {
      rewrite: (message, from) =>
        from === cheat && message.k === "chain" && message.stage === "shuffle"
          ? {
              ...message,
              deck: [message.deck[1] as string, ...message.deck.slice(1)],
            }
          : message,
    });
    const named: (number | null)[] = [];
    let withheld = 0;
    for (const d of net.devices) {
      const receive = d.receive.bind(d);
      d.receive = (message, from, relayed) => {
        if (
          from === cheat &&
          d.id === (cheat + 1) % IDS.length &&
          message.k === "sproof" &&
          message[part]
        )
          withheld++;
        else receive(message, from, relayed);
      };
      d.on("problem", (_deal, _reason, culprit) => named.push(culprit));
      d.start(1, IDS, DECK);
      d.assign(1, OWNERS);
    }
    await passWaits(net);
    const culprits = net.devices.map((d) => d.shuffleCulprit(1));
    await passWaits(net);
    for (const culprit of await Promise.all(culprits))
      named.push(culprit?.device ?? null);
    expect(withheld).toBe(1);
    expect(named.filter((id) => id !== null && id !== cheat)).toEqual([]);
  },
);
