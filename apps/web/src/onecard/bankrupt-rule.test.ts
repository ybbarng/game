// @vitest-environment node
/** 원카드 암호화방: 파산한 패도 다시 섞는 규칙은 앉은 화면이 모두 알 때만 켜고, 게임을 시작할 때 정한다 */
import { expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";
import { resultOf } from "@/net/fold-start-fixture";

import {
  move,
  refills,
  startScarce,
  toEmptyDeck,
} from "./bankrupt-hand-fixture";
import { stateOf } from "./brink-fixture";

it("새 규칙은 게임을 시작할 때 정해 알리고, 다음 게임 대기실에서는 지운다", async () => {
  const room = await startScarce();
  const { host, guest } = room;
  const codes = [guest.lobby?.ruleCode];
  guest.on("lobby", (lobby) => {
    if (lobby.ruleCode !== codes.at(-1)) codes.push(lobby.ruleCode);
  });
  host.abandon();
  void resultOf(host.rematch());
  await until(() => {
    room.clock.advance(100);
    return codes.length === 3;
  }, "한 판 더");
  const [game] = codes;
  expect(game).toMatch(/b$/);
  expect(codes).toEqual([game, game?.slice(0, -1), game]);
});

it("예전 화면이 함께 앉은 방은 파산한 패를 빼고 섞는 전 규칙으로 하고, 모두 통과한다", async () => {
  const room = await startScarce({ outdated: true });
  const { host, guest, audits, incidents } = room;
  await toEmptyDeck(room, 1);
  const { pile } = stateOf(host);
  const before = refills(guest).length;
  await move(room, () => undefined);
  await until(() => refills(guest).length > before, "다시 섞기");
  expect(refills(guest)[before]).toBe(pile.length - 1);
  host.abandon();
  await until(() => {
    if (audits.length === 2) return true;
    room.clock.advance(1_000);
    return false;
  }, "게임 끝 검증");
  expect(incidents).toEqual([]);
  expect(audits).toEqual([{ ok: true }, { ok: true }]);
});
