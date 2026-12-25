// @vitest-environment node
// 일반방 방장이 게임을 중간에 두고 나가는 순간에 참가자가 둔 수
import { heuristicBot } from "@game/mighty-ai";
import { expect, it } from "vitest";

import { openRoom, type StartRoom, until } from "./start-room-fixture";

/** 철수 차례가 올 때까지 방장만 둔다 */
async function untilMyTurn({ host, a }: StartRoom): Promise<void> {
  const match = host.match;
  if (!match) throw new Error("시작하지 않았다");
  await until(() => {
    const view = match.current();
    if (view.decision) match.submit(heuristicBot.decide(view, { seed: 1 }));
    return a.match?.current().decision != null;
  });
}

function play({ a }: StartRoom): void {
  const view = a.match?.current();
  if (!view) throw new Error("대국이 없다");
  expect(a.match?.submit(heuristicBot.decide(view, { seed: 1 }))).toEqual({
    ok: true,
  });
}

it("방장이 나가며 기록을 공개한 바로 뒤에 둔 수는 받지 않고, 기록에는 문제가 없다", async () => {
  const room = await openRoom();
  await room.start();
  await untilMyTurn(room);
  const moves = room.host.match?.actionLog().length;
  void room.host.finish();
  play(room);
  await until(() => room.audits.length > 0);
  expect(room.audits).toEqual([{ ok: true, midway: true }]);
  expect(room.host.match?.actionLog()).toHaveLength(moves as number);
});

it("방장이 나가며 공개한 기록을 받자마자 끊겼다 돌아와도 결과는 한 번만 듣는다", async () => {
  const room = await openRoom();
  await room.start();
  const states: string[] = [];
  room.a.on("connection", (s) => states.push(s));
  void room.host.finish();
  room.net.disconnect("a");
  await until(() => states.at(-1) === "reconnecting");
  room.net.reconnect("a");
  await until(() => states.at(-1) === "connected" && room.audits.length > 0);
  let left = false;
  room.a.on("hostLeft", () => {
    left = true;
  });
  room.host.close();
  await until(() => left);
  expect(room.audits).toEqual([{ ok: true, midway: true }]);
});

it("방장이 나가기 직전에 보내 답을 듣지 못한 수가 있어도 기록에는 문제가 없다", async () => {
  const room = await openRoom();
  await room.start();
  await untilMyTurn(room);
  play(room);
  void room.host.finish();
  room.host.close();
  await until(() => room.audits.length > 0);
  expect(room.audits).toEqual([{ ok: true, midway: true }]);
});
