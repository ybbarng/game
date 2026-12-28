// @vitest-environment node

import { intermediateBot } from "@game/mighty-ai";
import { expect, it } from "vitest";

import { mightyRoomKit } from "@/game/mighty-fair-table";

import { HostRoom } from "./host-room";
import { memoryHostStore } from "./host-store";
import type { LobbyState } from "./protocol";
import { reloadTab } from "./reload-tab";
import { openRoom, random, rules, until } from "./start-room-fixture";

const names = (lobby: LobbyState | null) => lobby?.seats.map((s) => s.name);

/** 「하린」이 시작을 듣고 비밀 값을 내기 전에 나간 게임 */
async function leftAfterStart() {
  const store = memoryHostStore();
  const tab = reloadTab(store);
  const room = await openRoom({ store: tab.store });
  await room.join("b", "영희");
  const leaver = await room.join("c", "하린");
  const send = leaver.transport.send.bind(leaver.transport);
  leaver.transport.send = (message, to) => {
    if ((message as { t?: string }).t !== "reveal") send(message, to);
  };
  const starting = room.start();
  await until(() => room.a.startFacts !== null && leaver.startFacts !== null);
  leaver.leave();
  await starting;
  await until(() => room.a.lobby?.seats[3]?.kind === "bot");
  return { room, store, tab };
}

it("시작을 알린 뒤 사람이 나가도 컴퓨터 이름은 방장과 참가자에게 같고, 방장이 새로고침해도 그대로다", async () => {
  const { room, store, tab } = await leftAfterStart();
  const told = ["방장", "철수", "영희", "지호", "컴퓨터 4"];
  expect(names(room.host.lobby())).toEqual(told);
  expect(names(room.a.lobby)).toEqual(told);

  tab.reload(room.host);
  const back = new HostRoom({
    kit: mightyRoomKit,
    transport: room.net.join("host2"),
    clock: room.clock,
    hostName: "방장",
    rules,
    bot: intermediateBot,
    botLevel: 1,
    testRandom: random.host,
    restore: store.load() as NonNullable<ReturnType<typeof store.load>>,
  });
  expect(names(back.lobby())).toEqual(told);
  back.close();
});

it("다음 게임에서는 앉아 있는 사람을 보고 컴퓨터 이름을 다시 정한다", async () => {
  const { room } = await leftAfterStart();
  await room.end();
  const rematch = room.host.rematch();
  await until(() => {
    room.clock.advance(1_000);
    return room.host.gameNo === 2 && room.host.match !== null;
  });
  await rematch;
  expect(names(room.host.lobby())).toEqual([
    "방장",
    "철수",
    "영희",
    "지호",
    "하린",
  ]);
});
