// @vitest-environment node
// 참가자가 화면 하나를 놓친 채 다시 이어지면, 방장이 그다음에 더미를 열라고 한 말을 놓친 화면보다 먼저 듣는다
import { minhwatuBeginnerBot } from "@game/minhwatu-ai";
import { STANDARD_RULES } from "@game/minhwatu-engine";
import { expect, it } from "vitest";

import { minhwatuRoomKit } from "@/minhwatu/fair-table";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";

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

const twoPlayers = () =>
  setupHwatu({
    kit: minhwatuRoomKit,
    rules: { ...STANDARD_RULES, players: 2, rounds: 1 },
    guests: 1,
    bot: minhwatuBeginnerBot,
    botLevel: 0,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
  });

it("이어져 있는 참가자는 더미를 열라는 말마다 그때의 화면을 적고, 청하지 않은 지난 메시지로 와도 적는다", async () => {
  const room = await twoPlayers();
  const { host, guests } = room;
  const guest = guests[0] as AnyGuest;
  const asked: unknown[] = [];
  const { transport } = host as unknown as {
    transport: { send(message: { k?: string }, to?: string): void };
  };
  const send = transport.send.bind(transport);
  transport.send = (message, to) => {
    if (message.k === "deck") asked.push(message);
    send(message, to);
  };
  const noted = () =>
    (guest.fair as { releases: { deckOpenings: { at: number }[] } } | null)
      ?.releases.deckOpenings ?? [];
  await host.start();
  await playHwatu({
    ...room,
    bot: minhwatuBeginnerBot,
    done: () => (host.match?.actionLog().length ?? 0) >= 4,
  });
  await until(() => noted().length === asked.length, "더미를 연 때를 적음");
  expect(noted().map(({ at }) => at)).toEqual([0, 1, 2, 3]);

  const again = { from: 0, message: asked.at(-1) };
  transport.send({ t: "fpRelay", items: [again] } as never, "g0");
  await until(() => noted().length > asked.length, "지난 메시지로 온 요청");
  expect(noted().map(({ at }) => at)).toEqual([0, 1, 2, 3, 3]);
});

it("방장이 끊긴 줄 모르고 이어 둔 게임에서, 화면을 놓친 참가자가 정직한 방장을 짚지 않는다", async () => {
  const room = await twoPlayers();
  const { net, host, guests, incidents, audits } = room;
  const guest = guests[0] as AnyGuest;
  await host.start();
  const { match } = host;
  if (!match) throw new Error("시작하지 않았다");
  const mine = () => match.current() as View;
  const theirs = () => guest.match?.current() as View | undefined;
  const play = (done: () => boolean, skipHost = false) =>
    playHwatu({ ...room, bot: minhwatuBeginnerBot, skipHost, done });
  await play(() => theirs()?.turn === 1 && theirs()?.decision !== null);

  // 참가자가 낸 카드의 결과 화면이 나가는 순간 끊긴다. 방장은 끊긴 줄 모른다
  const { transport } = host as unknown as {
    transport: { send(message: { t: string }, to?: string): void };
  };
  const send = transport.send.bind(transport);
  let cut = false;
  transport.send = (message, to) => {
    if (!cut && message.t === "snapshot") {
      cut = true;
      net.disconnect("g0", "none");
    }
    send(message, to);
  };
  await play(() => mine().turn === 0 && mine().decision !== null, true);
  expect(cut).toBe(true);

  // 참가자가 돌아와, 방장이 환영에 서명하는 동안 제 카드를 내고 더미를 연다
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
  const requests = () =>
    (
      host.fair as unknown as {
        coordinator: { ctxOf(round: number): { requests: unknown[] } };
      }
    ).coordinator.ctxOf(1).requests.length;
  const before = requests();
  net.reconnect("g0");
  await until(() => asked, "참가자가 돌아옴");
  match.submit(
    minhwatuBeginnerBot.decide(mine() as never, { seed: 1 } as never),
  );
  await until(() => requests() > before, "더미를 엶");
  sign();

  await play(() => audits.length > 0);
  expect(incidents).toEqual([]);
  expect(audits).toEqual([{ ok: true }]);
});
