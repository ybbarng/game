// @vitest-environment node
// 참가자가 방에서 받아 탭에 남기는 화면의 크기. 게임마다 받는 크기는 `host-view-size.test.ts`가 본다
import { heuristicBot } from "@game/mighty-ai";
import { expect, it } from "vitest";

import type { FairSaved } from "./guest-room";
import { maxViewChars } from "./host-view-size";
import { screenPrint } from "./rejection";
import { openRoom, until } from "./start-room-fixture";

const PADDING = "x".repeat(maxViewChars("mighty", null));

it("받는 크기를 넘는 화면은 받지 않은 것으로 치고, 다음 화면부터 이어 간다", async () => {
  // 시작한 뒤 참가자의 차례가 아닌 화면 하나만 크다
  let large: "later" | "next" | "sent" = "later";
  const room = await openRoom({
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
