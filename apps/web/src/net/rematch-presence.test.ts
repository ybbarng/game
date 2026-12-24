// @vitest-environment node
/**
 * 한 판 더로 넘어가는 사이 받은 대기실 소식은 그 사이에만 쓴다. 새 게임이 끝나면 누가 이어져 있는지는 새 게임에서 받은
 * 소식으로 본다. 게임마다 같은 코드(`GuestRoom`)라 마이티 하나로 본다
 */
import { expect, it } from "vitest";

import { until } from "./fair-room-fixture";
import type { LobbyState } from "./protocol";
import { recommitted, startRematch } from "./start-rematch-fixture";
import {
  auditsOf,
  TRICK_TABLES,
  type TrickTable,
  verdictIn,
} from "./trick-room-fixture";
import { losesUntilBack } from "./unopened-round-fixture";

const table = TRICK_TABLES[0] as TrickTable;

/**
 * 첫 참가자가 새 약속을 계산하는 사이 둘째 참가자가 잠깐 끊겼다 돌아온다. 첫 참가자가 그 사이에 마지막으로 들은 소식은
 * 둘째 참가자가 `heard`라는 것이다. 새 게임의 마지막 턴에서 둘째 참가자의 끝 열쇠가 닿지 않고, `awayAtEnd`면 연결도
 * 끊긴 채 방장이 그만둔다. 첫 참가자가 본 새 게임의 결과
 */
async function secondGameVerdict(heard: "이어짐" | "끊김", awayAtEnd: boolean) {
  const room = await table.open(2);
  const { net, host, guests } = room;
  const [first, second] = guests;
  if (!first || !second) throw new Error("참가자가 없다");
  const lost = losesUntilBack(
    second as never,
    (m) => m.k === "keys" && m.reason === "audit",
  );
  const audits = auditsOf(first);
  const allPlaying = () => guests.every((g) => g.match !== null);
  await host.start();
  await until(allPlaying);
  host.abandon();
  await until(() => audits.length === 1);
  audits.length = 0;

  const inner = first as unknown as {
    commitHash: Promise<string>;
    nextLobby: LobbyState | null;
  };
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  first.on("rematch", () => {
    const hash = inner.commitHash;
    inner.commitHash = held.then(() => hash);
  });
  const hears = (connected: boolean) =>
    until(
      () =>
        inner.nextLobby?.seats.find((s) => s.seat === 2)?.connected ===
        connected,
    );
  const { next } = await startRematch(host);
  net.disconnect("g1");
  await hears(false);
  if (heard === "이어짐") {
    net.reconnect("g1");
    await hears(true);
  }
  release();
  await until(() => recommitted(host, 1));
  net.reconnect("g1");
  await next;
  await until(allPlaying);

  const gaveAll = () => first.fair?.releases.items.some((r) => r.all) === true;
  await room.play(() => gaveAll() && lost.count() > 0);
  if (awayAtEnd) {
    net.disconnect("g1");
    await until(() => host.lobby().seats.some((s) => !s.connected));
  }
  host.abandon();
  return verdictIn(room, audits);
}

it("새 게임의 끝에 끊긴 사람은 연결이 끊겼다고 말한다", async () => {
  expect(await secondGameVerdict("이어짐", true)).toEqual([
    {
      ok: true,
      unchecked: "손님1님 연결이 끊겨 1판을 확인하지 못했어요.",
    },
  ]);
});

it("넘어가는 사이 잠깐 끊겼다 돌아온 사람을 새 게임에서 끊긴 사람으로 보지 않는다", async () => {
  expect(await secondGameVerdict("끊김", false)).toEqual([
    {
      ok: true,
      unchecked:
        "손님1님 기기가 카드를 열어 주지 않아 1판을 확인하지 못했어요.",
    },
  ]);
});
