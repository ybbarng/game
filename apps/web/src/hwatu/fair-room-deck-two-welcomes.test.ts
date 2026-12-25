// @vitest-environment node
// 참가자가 환영을 확인하는 사이 다시 청하면, 그때까지 온 것은 다음 환영과 함께 다시 온다
import { minhwatuBeginnerBot } from "@game/minhwatu-ai";
import { expect, it } from "vitest";

import { type DeckMessage, deckRoom } from "./deck-room-fixture";
import { playHwatu, until } from "./fair-room-fixture";

interface Verifying {
  greeting: Map<string, number>;
  heldFromHost: Map<string, DeckMessage[]>;
  isGenuineHost(...args: unknown[]): Promise<boolean>;
}

/** 참가자가 카드를 열어 주는 메시지가 늦는다. `arrive`를 부르면 보낸 차례대로 닿는다 */
function lateKeys(line: { send(message: DeckMessage, to?: string): void }) {
  const send = line.send.bind(line);
  const waiting: [DeckMessage, string?][] = [];
  line.send = (message, to) => {
    if (message.k === "keys") waiting.push([message, to]);
    else send(message, to);
  };
  return {
    waiting,
    arrive() {
      line.send = send;
      for (const [message, to] of waiting) send(message, to);
    },
  };
}

it("환영을 확인하는 사이 다시 청해 다시 받은 더미 요청으로는 정직한 방장을 짚지 않는다", async () => {
  const room = await deckRoom(3);
  const { host, guest, asked, incidents, audits } = room;
  await host.start();
  const view = () => guest.match?.current() as { decision: unknown };
  await playHwatu({
    ...room,
    guests: [],
    bot: minhwatuBeginnerBot,
    done: () => view().decision !== null,
  });
  const keys = lateKeys(guest.transport as never);
  guest.match?.submit(
    minhwatuBeginnerBot.decide(view() as never, { seed: 1 } as never),
  );
  await until(() => keys.waiting.length > 0, "참가자의 더미를 열어 줌");

  // 환영을 확인하는 동안 컴퓨터가 더미를 연다
  const verifying = guest as unknown as Verifying;
  const genuine = verifying.isGenuineHost.bind(guest);
  let verified = () => {};
  const gate = new Promise<void>((resolve) => {
    verified = resolve;
  });
  verifying.isGenuineHost = (...args) => gate.then(() => genuine(...args));
  await room.ask();
  await until(() => verifying.greeting.size === 1, "환영을 확인하는 중");
  keys.arrive();
  const heard = () =>
    verifying.heldFromHost.get("host")?.find(({ k }) => k === "deck")?.by?.at;
  await until(() => heard() !== undefined, "컴퓨터의 더미를 엶");
  const missed = heard();
  const again = room.ask();
  verified();
  await again;

  await playHwatu({
    ...room,
    bot: minhwatuBeginnerBot,
    done: () => audits.length > 0,
  });
  const skipped = asked
    .map(({ by }) => by?.at as number)
    .filter((at) => !room.noted().includes(at));
  expect([skipped, incidents, audits]).toEqual([[missed], [], [{ ok: true }]]);
});
