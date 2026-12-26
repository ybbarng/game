// @vitest-environment node
// 게임이 끝난 뒤 누가 나가고 내가 새로고침해 다시 확인해도, 결과에는 그 게임에 같이 앉은 사람이 남는다
import { ManualClock } from "@game/fair-play";
import { yutBotFor } from "@game/yut-ai";
import { STANDARD_RULES } from "@game/yut-engine";
import { expect, it } from "vitest";

import { otherPeople } from "@/stats/people";
import { yutKit } from "@/yut/kit";

import { closeWhenDone } from "./close-when-done";
import { GuestRoom } from "./guest-room";
import { HostRoom } from "./host-room";
import { roomRandom } from "./room-random-fixture";
import type { StartFacts } from "./start-facts";
import { startRematch } from "./start-rematch-fixture";
import { MemoryNetwork } from "./transport";

const random = roomRandom("audit-people");

/** 조건이 맞을 때까지 기다린다. 상한은 멈춘 시험을 잡는 안전장치일 뿐이다 */
async function until(condition: () => boolean, what: string): Promise<void> {
  const start = Date.now();
  while (!condition()) {
    if (Date.now() - start > 10_000)
      throw new Error(`기다리다 시간이 지났다: ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

/** 방장·나·친구가 하는 윷놀이. 내가 끊긴 사이 게임이 끝났고, 이어서 친구가 나갔다 */
async function friendLeftAfterEnd() {
  const net = new MemoryNetwork();
  const clock = new ManualClock();
  const host = new HostRoom({
    kit: yutKit,
    clock,
    hostName: "방장",
    rules: { ...STANDARD_RULES, players: 3 },
    bot: yutBotFor(0),
    testRandom: random.host,
    transport: net.join("host"),
  });
  const hostFingerprint = await host.fingerprint();
  let entered = 0;
  const enter = (
    peer: string,
    name: string,
    kept: { token: string | null; secret?: string; startFacts?: StartFacts } = {
      token: null,
    },
  ) => {
    const guest = new GuestRoom({
      kit: yutKit,
      transport: net.join(peer),
      clock,
      name,
      hostFingerprint,
      testRandom: random.guest(entered++),
      ...kept,
    });
    closeWhenDone(host, [guest]);
    return guest;
  };
  const me = enter("me", "영희");
  await until(() => me.seat !== null, "내 자리");
  const friend = enter("friend", "철수");
  await until(() => friend.seat !== null, "친구 자리");
  await host.start();
  await until(() => me.match !== null && friend.match !== null, "시작");
  const kept = {
    token: me.token,
    secret: me.secret,
    startFacts: me.keptStart as StartFacts,
  };
  net.disconnect("me");
  host.abandon();
  await until(() => host.isOver(), "게임 끝");
  friend.leave();
  await until(() => host.lobby().seats[2]?.connected !== true, "친구 나감");
  /** 새로고침해 돌아와 결과와 함께 앉은 사람을 듣는다 */
  const reload = async () => {
    me.leave();
    const again = enter("me-reloaded", "영희", kept);
    let people: string[] | null = null;
    again.on("audit", (_result, _source, _about, place) => {
      people = otherPeople(place.lobby, place.seat);
    });
    await until(() => people !== null, "결과");
    return people;
  };
  return { host, reload };
}

it("친구가 나간 뒤 새로고침해도, 같이 한 사람에 그 친구가 있다", async () => {
  const { reload } = await friendLeftAfterEnd();
  expect(await reload()).toEqual(["방장", "철수"]);
});

it("방장이 한 판 더를 준비해 나간 친구의 자리를 비운 뒤 새로고침해도, 같이 한 사람에 그 친구가 있다", async () => {
  const { host, reload } = await friendLeftAfterEnd();
  await startRematch(host);
  expect(host.lobby().seats[2]?.kind).toBe("bot");
  expect(await reload()).toEqual(["방장", "철수"]);
});
