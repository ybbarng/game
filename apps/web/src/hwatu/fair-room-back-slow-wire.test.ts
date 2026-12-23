// @vitest-environment node
// 끊겼던 참가자가 느린 연결로 돌아온다. 놓친 메시지 묶음은 커서 승낙을 받은 뒤에 가는데, 곧바로 연 더미 요청은 작아서 바로
// 갈 수 있다. 묶음보다 먼저 닿으면 참가자는 방장이 카드를 내지 않고 더미를 미리 봤다고 안다
import { minhwatuBeginnerBot } from "@game/minhwatu-ai";
import { STANDARD_RULES } from "@game/minhwatu-engine";
import { expect, it } from "vitest";

import { minhwatuRoomKit } from "@/minhwatu/fair-table";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import { WireNetwork } from "@/net/wire-network";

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

/** 참가자가 끊긴 사이 방장이 카드 열쇠를 보내고, 더미를 열기 바로 앞에서 멈춘 방 */
async function pausedBeforeDeck() {
  const net = new WireNetwork();
  const { host, guests, incidents } = await setupHwatu({
    net,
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
  await until(
    () => (guest.match?.current() as View | undefined)?.turn === 0,
    "참가자 화면에 방장 차례",
  );
  const steps = match.actionLog().length;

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

  const requests = () => table.coordinator.ctxOf(1).requests.length;
  const before = requests();
  return {
    net,
    incidents,
    openDeck: async () => {
      openDeck();
      await until(() => requests() > before, "더미를 엶");
      await (guest.fair as unknown as { settled(): Promise<void> }).settled();
    },
    /** 방장이 낸 카드의 결과가 참가자 화면까지 간다. 누가 짚이면 거기서 멈춘다 */
    finished: async () => {
      await until(
        () => incidents.length > 0 || match.actionLog().length > steps,
        "방장이 낸 카드의 결과",
      );
      expect(incidents).toEqual([]);
      await until(
        () => (guest.match?.current() as View | undefined)?.turn === 1,
        "참가자 화면에 내 차례",
      );
    },
  };
}

it("놓친 메시지 묶음이 늦게 가도, 그 뒤에 연 더미 요청이 앞지르지 않아 정직한 방장을 짚지 않는다", async () => {
  const { net, openDeck, finished } = await pausedBeforeDeck();
  const bundle = net.holdBig();
  net.reconnect("g0");
  await until(() => bundle.count() > 0, "놓친 메시지 묶음");
  await openDeck();
  bundle.release();
  await finished();
});

it("놓친 메시지 묶음을 보내지 못하면 연결을 닫고 다시 이어 처음부터 보내, 정직한 방장을 짚지 않는다", async () => {
  const { net, openDeck, finished } = await pausedBeforeDeck();
  net.failBig(1);
  net.reconnect("g0");
  await until(() => net.failed === 1, "묶음을 보내지 못함");
  await openDeck();
  await finished();
  expect(net.cuts).toBe(1);
});
