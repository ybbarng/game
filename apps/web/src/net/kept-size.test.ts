// @vitest-environment node
// 참가자가 방에서 받아 탭에 남기는 화면의 크기. 게임마다 받는 크기는 `host-view-size.test.ts`가 본다
import { heuristicBot } from "@game/mighty-ai";
import { expect, it } from "vitest";

import type { FairSaved } from "./guest-room";
import { maxViewChars } from "./host-view-size";
import { screenPrint } from "./rejection";
import {
  openRoom,
  playRound,
  type StartRoom,
  until,
} from "./start-room-fixture";

const PADDING = "x".repeat(maxViewChars("mighty", null));

/** 방장과 철수가 컴퓨터처럼 철수의 다음 차례까지 둔다 */
async function untilMyTurn(room: StartRoom): Promise<void> {
  await until(() => {
    const mine = room.host.match?.current();
    if (mine?.decision)
      room.host.match?.submit(heuristicBot.decide(mine, { seed: 1 }));
    return room.a.match?.current().decision != null;
  });
}

it.each([false, true])(
  "받는 크기를 넘는 화면은 받지 않은 것으로 친다(암호화방 %s)",
  async (fair) => {
    // 시작한 뒤 참가자의 차례가 아닌 화면 하나만 크다
    let large: "later" | "next" | "sent" = "later";
    const room = await openRoom({
      fair,
      view: (view) => {
        if (large !== "next" || view.decision !== null) return view;
        large = "sent";
        return { ...view, padding: PADDING };
      },
    });
    await room.start();
    const { match } = room.a;
    const seen: object[] = [];
    match?.subscribe(({ view }) => {
      if (large === "sent") seen.push(view);
    });
    large = "next";
    await until(() => {
      const mine = room.host.match?.current();
      if (mine?.decision)
        room.host.match?.submit(heuristicBot.decide(mine, { seed: 1 }));
      const view = match?.current();
      if (view?.decision) match?.submit(heuristicBot.decide(view, { seed: 1 }));
      return seen.length > 0;
    });
    expect(seen.filter((view) => "padding" in view)).toEqual([]);
    // 버린 화면이 있어도 첫 판을 다시 계산한 게임 끝 확인은 그대로 통과한다
    await playRound(room);
    expect(await room.finish()).toEqual([{ ok: true }]);
  },
);

it("거절된 행동의 화면을 지문만 남긴 채 새로고침해도 게임 끝 확인을 통과한다", async () => {
  const room = await openRoom({ fair: true });
  await room.start();
  await untilMyTurn(room);
  expect(room.a.match?.submit({ type: "continue" }).ok).toBe(true);
  const { fairStore } = room.a as unknown as {
    fairStore: { load(): FairSaved | null };
  };
  await until(
    () =>
      fairStore.load()?.rejections?.[0]?.screen?.startsWith("sha256:") === true,
  );
  await room.reload("facts");
  // 다시 계산할 수 있게 첫 판을 끝까지 둔다
  await playRound(room);
  expect(await room.finish()).toEqual([{ ok: true }]);
});

it("거절된 행동을 보낼 때 본 화면은 지문으로 남긴다", async () => {
  const room = await openRoom();
  await room.start();
  const { a } = room;
  await until(() => {
    const mine = room.host.match?.current();
    if (mine?.decision)
      room.host.match?.submit(heuristicBot.decide(mine, { seed: 1 }));
    return a.match?.current().decision != null;
  });
  const screen = JSON.stringify(a.match?.received());
  expect(a.match?.submit({ type: "continue" }).ok).toBe(true);
  const { fairStore } = a as unknown as {
    fairStore: { load(): FairSaved | null };
  };
  const kept = () => fairStore.load()?.rejections?.[0]?.screen;
  await until(() => kept()?.startsWith("sha256:") === true);
  expect(kept()).toBe(await screenPrint(screen));
});
