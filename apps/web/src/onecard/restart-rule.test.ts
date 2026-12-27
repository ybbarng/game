// @vitest-environment node
/** 원카드 암호화방: 방장이 새로고침한 뒤 시작해도 규칙은 앉은 화면이 아는 대로, 이미 시작을 알렸으면 알린 그대로 한다 */
import { expect, it } from "vitest";

import { hwatuHostOptions, setupHwatu, until } from "@/hwatu/fair-room-fixture";
import { holdReveal, resultOf } from "@/net/fold-start-fixture";
import { GuestRoom } from "@/net/guest-room";
import { hostReloader } from "@/net/host-reloader-fixture";
import { HostRoom } from "@/net/host-room";

import { onecardBotFor, toKitBot } from "./bots";
import { onecardRoomKit } from "./fair-table";
import { SHORT_RULES } from "./short-game-fixture";

interface Said {
  t?: string;
  bankruptBack?: true;
}
interface Line {
  send(message: Said, to?: string): void;
}

/** 이 참가자는 돌아온 방장에게 늦게 들어온다. `release`를 부르면 들어온다 */
function comesLate({ transport }: { transport: unknown }) {
  const line = transport as Line;
  const send = line.send.bind(line);
  const joins: (() => void)[] = [];
  line.send = (message, to) => {
    if (message.t === "join") joins.push(() => send(message, to));
    else send(message, to);
  };
  return {
    waiting: () => joins.length > 0,
    release: () => {
      line.send = send;
      for (const join of joins) join();
    },
  };
}

/** 이 참가자는 파산하면 제 패를 여는 것을 모르는 예전 화면으로 돌아온다 */
function comesBackOutdated({ transport }: { transport: unknown }) {
  const line = transport as Line;
  const send = line.send.bind(line);
  line.send = ({ bankruptBack: _, ...rest }, to) => send(rest, to);
}

/** 방장과 두 친구가 앉은 대기실 */
async function openLobby() {
  const table = {
    kit: onecardRoomKit,
    rules: { ...SHORT_RULES, players: 3, bankruptAt: 15 },
    bot: toKitBot(onecardBotFor(1)),
    botLevel: 1,
  };
  const { net, clock, random, store, tab, guests, audits, host } =
    await setupHwatu({
      ...table,
      guests: 2,
      HostRoom: HostRoom as never,
      GuestRoom: GuestRoom as never,
      hostStore: true,
    });
  const [first, late] = guests;
  if (!first || !late || !store || !tab) throw new Error("방을 열지 못했다");
  const reload = hostReloader({
    net,
    random,
    store,
    tab,
    host,
    options: (kept, testRandom) =>
      hwatuHostOptions({ ...table, clock, random: testRandom, store: kept }),
  });
  return { host, guests, first, late, audits, reload };
}

it("한 친구만 돌아온 채 다시 시작해도 처음 알린 규칙으로 하고, 모두 통과한다", async () => {
  const room = await openLobby();
  const { guests, first, late, audits } = room;
  const reveal = holdReveal(late);
  void resultOf(room.host.start());
  await until(
    () => reveal.sent() && first.startFacts?.revealed === true,
    "첫 시작",
  );
  const told = first.startFacts?.ruleCode;
  // 모두 아는 화면이라 파산한 사람의 패도 섞는 규칙(끝의 `b`)이 켜져 있어야 아래 비교가 뜻이 있다.
  expect(told).toMatch(/b$/);

  const join = comesLate(late);
  const host = await room.reload();
  await until(
    () => host.lobby().seats[1]?.connected === true && join.waiting(),
    "한 친구만 돌아옴",
  );
  const again = resultOf(host.start());
  join.release();
  reveal.send();
  expect(await again).toBe("시작");
  await until(() => guests.every((g) => g.match !== null), "첫 화면");
  expect(host.lobby().ruleCode).toBe(told);
  host.abandon();
  await until(() => audits.length === 2, "게임 끝 검증");
  expect(audits).toEqual([{ ok: true }, { ok: true }]);
});

it("대기실에서 새로고침한 방장이 한 친구만 돌아온 채 시작해도, 앉은 화면이 모두 아는 규칙을 켠다", async () => {
  const { late, first, reload } = await openLobby();
  const join = comesLate(late);
  const host = await reload();
  await until(
    () => host.lobby().seats[1]?.connected === true && join.waiting(),
    "한 친구만 돌아옴",
  );
  const starting = resultOf(host.start());
  await until(() => first.startFacts?.revealed === true, "시작을 들음");
  expect(first.startFacts?.ruleCode).toMatch(/b$/);
  join.release();
  expect(await starting).toBe("시작");
});

it("새로고침한 방장에게 한 친구가 예전 화면으로 돌아오면, 그 규칙을 켜지 않는다", async () => {
  const { late, first, reload } = await openLobby();
  comesBackOutdated(late);
  const host = await reload();
  await until(
    () => host.lobby().seats.every((s) => s.connected),
    "모두 돌아옴",
  );
  expect(await resultOf(host.start())).toBe("시작");
  expect(first.startFacts?.ruleCode).not.toMatch(/b$/);
});
