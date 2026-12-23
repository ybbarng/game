// @vitest-environment node
// 끊긴 참가자가 방장이 카드를 내는 도중에 돌아온다. 끊긴 사이 놓친 카드 열쇠를 다시 받기 전에, 그 카드로 뒤집을 카드를 열라는
// 요청이 먼저 닿으면 참가자는 방장이 카드를 내지 않고 더미를 미리 봤다고 안다
import { minhwatuBeginnerBot } from "@game/minhwatu-ai";
import { STANDARD_RULES } from "@game/minhwatu-engine";
import { expect, it } from "vitest";

import { minhwatuRoomKit } from "@/minhwatu/fair-table";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import { holdsFromHost } from "@/net/unopened-round-fixture";

import {
  type AnyGuest,
  playHwatu,
  setupHwatu,
  until,
} from "./fair-room-fixture";

interface View {
  turn: number;
  decision: unknown;
}

it("방장이 카드 열쇠를 보낸 뒤 더미를 열기 전에 끊겼던 참가자가 돌아와도, 정직한 방장을 짚지 않는다", async () => {
  const { net, host, guests, incidents } = await setupHwatu({
    kit: minhwatuRoomKit,
    rules: { ...STANDARD_RULES, players: 2, rounds: 1 },
    guests: 1,
    bot: minhwatuBeginnerBot,
    botLevel: 0,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
  });
  const guest = guests[0] as AnyGuest;
  await host.start();
  const { match } = host;
  if (!match) throw new Error("시작하지 않았다");
  const mine = () => match.current() as View;
  await playHwatu({
    host,
    guests,
    bot: minhwatuBeginnerBot,
    incidents,
    skipHost: true,
    done: () => mine().turn === 0 && mine().decision !== null,
  });
  const steps = match.actionLog().length;
  await until(
    () => (guest.match?.current() as View | undefined)?.turn === 0,
    "참가자 화면에 방장 차례",
  );

  net.disconnect("g0");
  await until(() => host.lobby().seats[1]?.connected === false, "끊김");
  // 방장이 카드 열쇠를 보내고, 더미를 열기 전에 멈춘다
  const table = host.fair as unknown as {
    waitOpen(...args: unknown[]): Promise<boolean>;
    coordinator: { ctxOf(round: number): { requests: unknown[] } };
  };
  const waitOpen = table.waitOpen.bind(table);
  let keysSent = false;
  let openDeck = () => {};
  const back = new Promise<void>((resolve) => {
    openDeck = resolve;
  });
  table.waitOpen = async (...args) => {
    const opened = await waitOpen(...args);
    keysSent = true;
    await back;
    return opened;
  };
  match.submit(
    minhwatuBeginnerBot.decide(mine() as never, { seed: 1 } as never),
  );
  await until(() => keysSent, "카드 열쇠를 보냄");
  // 참가자가 돌아와, 방장이 환영에 서명하는 동안 더미를 연다
  const { identity } = host as unknown as { identity: Promise<unknown> };
  let sign = () => {};
  const signing = new Promise<void>((resolve) => {
    sign = resolve;
  });
  let asked = false;
  Object.defineProperty(host, "identity", {
    get: () => {
      asked = true;
      return signing.then(() => identity);
    },
  });
  const requests = () => table.coordinator.ctxOf(1).requests.length;
  const before = requests();
  // 환영 뒤에 보낸 것은 조금 늦게 닿는다
  let welcomed = false;
  const later = holdsFromHost(host as never, (m) => {
    const after = welcomed;
    if (m.t === "welcome") welcomed = true;
    return after;
  });
  net.reconnect("g0");
  await until(() => asked, "참가자가 돌아옴");
  openDeck();
  await until(() => requests() > before, "더미를 엶");
  sign();
  await until(() => later.count() > 0, "환영 뒤의 묶음");
  await (guest.fair as unknown as { settled(): Promise<void> }).settled();
  later.release();

  await until(
    () => incidents.length > 0 || match.actionLog().length > steps,
    "방장이 낸 카드의 결과",
  );
  expect(incidents).toEqual([]);
  await until(
    () => (guest.match?.current() as View | undefined)?.turn === 1,
    "참가자 화면에 내 차례",
  );
});
