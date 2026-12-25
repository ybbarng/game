// @vitest-environment node
/** 나이롱뽕 암호화방: 방장이 기록 길이를 말하지 않고 「뽕」을 거절한다. 다른 거짓 거절은 nyrongppong-false-rejection.test.ts */
import { expect, it } from "vitest";

import { FALSE_REJECTION } from "@/net/rejection";
import { hostRejects } from "@/net/unopened-round-fixture";

import { until } from "./fair-room-fixture";
import { playLatePpong } from "./nyrongppong-late-ppong-fixture";
import { reloadGuest } from "./nyrongppong-reload-guest-fixture";

const playUntoldRejection = () =>
  playLatePpong((guest, host) =>
    hostRejects(host, guest, "call", () => ({ at: undefined })),
  );

it("방장이 기록 길이를 말하지 않고 거절해도 짚는다", async () => {
  const { host, audits } = await playUntoldRejection();
  host.abandon();
  await until(() => audits.length > 0, "게임 끝 검증");
  expect(audits).toEqual([{ ok: false, reason: FALSE_REJECTION }]);
});

it("방장이 기록 길이 없이 거절한 뒤 참가자가 새로고침해도 짚는다", async () => {
  const room = await playUntoldRejection();
  const { audits } = await reloadGuest(room, room.guest);
  room.host.abandon();
  await until(() => audits.length > 0, "게임 끝 검증");
  expect(audits).toEqual([{ ok: false, reason: FALSE_REJECTION }]);
});
