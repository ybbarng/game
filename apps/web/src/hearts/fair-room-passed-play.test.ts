// @vitest-environment node
// 하트 암호화방: 넘겨받은 카드를 낼 때 대신 내는 여는 값에 증명이 없거나 값이 틀렸을 때
import { KEY_WAIT_MS } from "@game/fair-play";
import type { PlayerView } from "@game/hearts-engine";
import { expect, it } from "vitest";

import { settleDevices } from "@/net/fair-room-fixture";
import { playUntil, setup, until } from "./fair-room-fixture";

interface Keys {
  k?: string;
  of?: number;
  keys: [number, string][];
  proofs?: unknown;
}

const viewOf = (room: { match: unknown }) =>
  (room.match as { current(): PlayerView } | null)?.current();

const bare = ({ proofs: _, ...message }: Keys): Keys => message;
const wrong = (message: Keys): Keys => ({
  ...bare(message),
  keys: message.keys.map(([slot]) => [slot, "1"]),
});

/** 둘째 참가자가 대신 내는 값을 `change`로 바꾼 방에서, 넘겨받은 카드를 낸 뒤 `more` 턴 더 둔다 */
async function playPassedCard(change: (message: Keys) => Keys, more: number) {
  const { host, guests, incidents, clock } = await setup(2);
  // 둘째 참가자는 첫째에게서 석 장을 넘겨받는다
  const taker = guests[1];
  if (!taker) throw new Error("참가자가 없다");
  const { transport } = taker;
  const send = transport.send.bind(transport);
  let playedAt: number | null = null;
  transport.send = (message, to) => {
    const m = message as unknown as Keys;
    if (m.k !== "keys" || m.of === undefined) return send(message, to);
    playedAt ??= viewOf(host)?.trickIndex ?? null;
    send(change(m) as never, to);
  };
  await host.start();
  await until(() => guests.every((g) => g.match !== null));
  await playUntil(
    host as never,
    guests as never,
    () =>
      playedAt !== null && (viewOf(host)?.trickIndex ?? 0) >= playedAt + more,
    incidents,
  );
  await settleDevices(host as never, guests as never);
  return { incidents, clock, turns: () => viewOf(taker)?.trickIndex, playedAt };
}

it("넘겨받은 카드를 증명 없이 내도 다음 턴으로 넘어간다", async () => {
  const { incidents, turns, playedAt } = await playPassedCard(bare, 1);
  expect(turns()).toBeGreaterThan(playedAt ?? 99);
  expect(incidents).toEqual([]);
});

it("넘겨받은 카드와 함께 낸 값이 틀렸으면 15초 뒤에 누구인지 모른 채 알리고 멈춘다", async () => {
  const { incidents, clock } = await playPassedCard(wrong, 0);
  expect(incidents).toEqual([]);
  clock.advance(KEY_WAIT_MS);
  await until(() => incidents.length > 0);
  expect(incidents[0]).toMatchObject({
    seat: null,
    reason: expect.stringContaining("카드로 열리지 않아요"),
  });
});
