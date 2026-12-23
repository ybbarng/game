// @vitest-environment node
// 하트 암호화방: 넘긴 카드의 열쇠는 받는 사람에게만 직접 보내, 놓친 것을 묶어 다시 보내는 기록에 없다. 받을 사람이 끊긴 사이
// 카드를 넘겨도 돌아오면 그 열쇠를 받는다
import { heartsNormalBot } from "@game/hearts-ai";
import type { PlayerView } from "@game/hearts-engine";
import { expect, it } from "vitest";

import { setup, until } from "./fair-room-fixture";

it("카드를 받을 사람이 끊긴 사이 방장이 넘겨도, 돌아오면 받은 석 장을 연다", async () => {
  const { net, host, guests, incidents } = await setup(1);
  const guest = guests[0];
  if (!guest) throw new Error("참가자가 없다");
  await host.start();
  await until(() => guest.match !== null);
  const { match } = host;
  if (!match) throw new Error("시작하지 않았다");
  const hostView = () => match.current() as unknown as PlayerView;
  const guestView = () => guest.match?.current() as unknown as PlayerView;
  // 첫 판은 왼쪽으로 넘긴다: 방장 카드는 다음 자리인 참가자가 받는다
  expect(hostView().direction).toBe("left");
  expect(guest.seat).toBe(1);
  await until(() => hostView().hand.length === 13);
  const passOf = (view: PlayerView) =>
    heartsNormalBot.decide(view, { seed: 9 }) as never;
  guest.match?.submit(passOf(guestView()));
  await until(() => match.actionLog().some((e) => e.seat === 1));

  net.disconnect("g0");
  await until(() => host.lobby().seats[1]?.connected === false);
  match.submit(passOf(hostView()));
  await until(() => hostView().phase === "play");
  const passed = hostView().myPass ?? [];
  expect(passed).toHaveLength(3);
  // 넘긴 열쇠와 그 증명을 보내고 나서 돌아온다
  await (
    host.fair as unknown as { device: { idle(): Promise<void> } }
  ).device.idle();
  net.reconnect("g0");

  await until(() => guestView().phase === "play", 5_000);
  expect([...(guestView().received ?? [])].sort()).toEqual([...passed].sort());
  expect(incidents).toEqual([]);
});
