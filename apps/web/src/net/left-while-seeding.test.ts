// @vitest-environment node
// 시드를 만들거나 확인하는 짧은 사이에 참가자가 나간다
import { KEY_ASK_MS } from "@game/fair-play";
import { afterEach, expect, it, vi } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";

import { SEEDED_TABLES, type SeededTable } from "./dealing-room-fixture";

afterEach(() => vi.restoreAllMocks());

/** `when`이 처음 맞는 해시 계산을 시작할 때 `act`를 한 번 한다 */
function onceHashing(when: () => boolean, act: () => void): () => boolean {
  const digest = crypto.subtle.digest.bind(crypto.subtle);
  let done = false;
  vi.spyOn(crypto.subtle, "digest").mockImplementation((name, data) => {
    if (!done && when()) {
      done = true;
      act();
    }
    return digest(name, data);
  });
  return () => done;
}

it.each(SEEDED_TABLES)(
  "$name: 방장이 시드를 만드는 사이 한 명이 나가면 남은 사람끼리 시작한다",
  async (table) => {
    const { host, guests, incidents } = await table.open(2);
    const { guests: seated } = host as unknown as {
      guests: Map<number, { secret: string | null }>;
    };
    const left = onceHashing(
      () => [...seated.values()].every((guest) => guest.secret !== null),
      () => host.kick(2),
    );
    await host.start();
    await until(() => guests[0]?.match !== null, "첫째 참가자의 첫 화면");
    expect([left(), host.lobby().seats[2]?.kind, incidents]).toEqual([
      true,
      "bot",
      [],
    ]);
  },
);

it("시드를 확인하는 사이 나간 참가자는 놓친 것을 청하지 않는다", async () => {
  const [table] = SEEDED_TABLES as [SeededTable];
  const { host, guests, clock } = await table.open(2);
  const leaver = guests[1] as unknown as {
    seedCheck: Promise<void> | null;
    sendJoin(): Promise<void>;
    leave(): void;
  };
  const left = onceHashing(
    () => leaver.seedCheck !== null,
    () => leaver.leave(),
  );
  // 나누는 중에 나간 것이면 방장이 게임을 접는다
  void host.start().catch(() => {});
  await until(left, "둘째 참가자가 나감");
  await leaver.seedCheck;
  const asks = vi.spyOn(leaver, "sendJoin");
  clock.advance(KEY_ASK_MS);
  expect(asks).toHaveBeenCalledTimes(0);
});
