// @vitest-environment node
// 방장이 앞 게임에서 찾은 부정을 알린 것은 지금 게임을 멈춘 것이 아니다
import { heuristicBot } from "@game/mighty-ai";
import { expect, it } from "vitest";

import { FALSE_REJECTION } from "./rejection";
import { openRoom, until } from "./start-room-fixture";
import { hostRejects } from "./unopened-round-fixture";

it.each([
  ["앞 게임", 1, [FALSE_REJECTION]],
  ["지금 게임", 2, []],
])(
  "방장이 %s에서 찾은 부정을 알린 뒤 멈췄다며 내 행동을 거절하면",
  async (_when, gameNo, problems) => {
    const room = await openRoom({ fair: true });
    await room.start();
    await room.end();
    room.audits.length = 0;
    await room.host.rematch();
    await until(() => room.a.match !== null);
    const peer = room.host.lobby().seats.find((s) => s.seat === room.a.seat);
    room.host.transport.send(
      {
        t: "incident",
        reporter: 0,
        seat: 3,
        reason: "카드가 맞지 않아요.",
        gameNo,
      },
      peer?.peerId,
    );
    // 철수의 차례까지 둔다
    const host = room.host.match;
    await until(() => {
      const hv = host?.current();
      if (hv?.decision) host?.submit(heuristicBot.decide(hv, { seed: 1 }));
      return room.a.match?.current().decision != null;
    });
    const view = room.a.match?.current();
    if (!view) throw new Error("화면이 없다");
    const action = heuristicBot.decide(view, { seed: 1 });
    const lies = hostRejects(room.host, room.a, action.type, () => ({
      why: "stopped",
    }));
    expect(room.a.match?.submit(action).ok).toBe(true);
    await until(() => lies.count() > 0);
    const [result] = await room.finish();
    expect(result?.ok ? [] : [result?.reason]).toEqual(problems);
  },
);
