// @vitest-environment node
/**
 * 원카드 암호화방: 방장이 먹은 카드를 여는 참가자의 열쇠가 늦으면, 그사이 참가자가 두어 방장 차례가 돌아와도 방장 화면에는
 * 차례가 나오지 않는다. 카드가 열리면 차례가 나오고 둘 수 있다
 */
import { expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";
import { holdsFromHost } from "@/net/unopened-round-fixture";

import { startOnecard, stateOf, turnShown, viewOf } from "./brink-fixture";

const DRAW = { type: "draw" };

it("방장이 먹은 카드를 아직 열지 못했으면 차례가 보이지 않고, 열리면 이어서 둔다", async () => {
  const { host, guest, guests, incidents } = await startOnecard({
    bankrupt: true,
  });
  await turnShown(host, guests);
  expect(stateOf(host).turn).toBe(0);
  const late = holdsFromHost(guest as never, (m) => m.k === "keys");
  expect(host.match?.submit(DRAW)).toEqual({ ok: true });
  await until(
    () => late.count() > 0 && viewOf(guest).decision === "turn",
    "늦는 열쇠와 참가자 차례",
  );
  expect(guest.match?.submit(DRAW)).toEqual({ ok: true });
  await until(() => stateOf(host).turn === 0, "돌아온 방장 차례");

  expect(viewOf(host).decision).toBeNull();
  expect(host.match?.submit(DRAW)).toEqual({
    ok: false,
    error: "섞고 나누는 중이에요.",
  });

  late.release();
  await turnShown(host, guests);
  expect(host.match?.submit(DRAW)).toEqual({ ok: true });
  await until(() => stateOf(host).turn === 1, "방장이 둠");
  expect(incidents).toEqual([]);
});
