// @vitest-environment node
/** 카드를 내고 결과를 기다리는데 방장이 한 걸음 앞에서 돌아왔다. 참가자가 같은 차례에 다시 고른다 */
import { minhwatuBeginnerBot } from "@game/minhwatu-ai";
import { expect, it } from "vitest";

import { ONE_ROUND_MINHWATU } from "./dealing-room-fixture";
import { until } from "./fair-room-fixture";
import { CHOSE_AGAIN } from "./fair-verify";
import { resultOf } from "./fold-start-fixture";
import type { FairSaved, GuestRoom } from "./guest-room";
import type { HostRoom } from "./host-room";
import { keepStore } from "./stale-store-fixture";
import { auditsOf, reloadAndRejoin, verdictIn } from "./trick-room-fixture";

interface Play {
  type: "play";
  card: string;
}

const turnOf = (player: HostRoom | GuestRoom) =>
  player.match?.current().decision != null;

/** 같은 화면이면 늘 같은 카드 */
const pick = (player: HostRoom | GuestRoom) =>
  minhwatuBeginnerBot.decide(
    player.match?.current() as never,
    { seed: 1 } as never,
  ) as unknown as Play;

/** 참가자 차례에 `first`를 내고 결과를 기다리는데 방장이 앞자리에서 돌아왔고, 참가자도 새로고침해 다시 그 차례다 */
async function returned() {
  const room = await ONE_ROUND_MINHWATU.open(1);
  const [before] = room.guests as [GuestRoom];
  const moves = () => room.host.match?.actionLog().length ?? 0;
  await room.host.start();
  await until(() => before.match !== null);
  // 방장이 바닥의 두 장 가운데 먹을 것을 고르면 참가자 차례다
  await room.play(() => moves() >= 4 && turnOf(room.host));
  // 진행은 한 차례 뒤에 남는다
  await new Promise((resolve) => setTimeout(resolve, 0));
  keepStore(room.store);
  const hosts = pick(room.host);
  room.host.match?.submit(hosts as never);
  await until(() => turnOf(before));
  room.net.disconnect(room.host.transport.selfId);
  const first = pick(before);
  expect(before.match?.submit(first as never).ok).toBe(true);
  room.net.disconnect("g0");
  room.host = await room.reloadHost();
  // 방장이 다음 수를 두기 전에 돌아온 자리의 화면을 받는다
  const guest = await reloadGuest(room);
  expect(turnOf(guest)).toBe(false);
  await until(() => turnOf(room.host));
  room.host.match?.submit(hosts as never);
  await until(() => turnOf(guest));
  expect(guest.match?.awaiting()).toBe(false);
  return { room, guest, first };
}

type Room = Awaited<ReturnType<typeof ONE_ROUND_MINHWATU.open>>;

const reloadGuest = (room: Room) =>
  reloadAndRejoin(ONE_ROUND_MINHWATU as never, room);

/** 처음 낸 것과 다른 카드를 낸다 */
function playOther(guest: GuestRoom, first: Play) {
  const view = guest.match?.current() as { hand: string[] } | undefined;
  const card = view?.hand.find((held) => held !== first.card);
  expect(guest.match?.submit({ ...first, card } as never)).toEqual({
    ok: true,
  });
}

it("같은 카드를 다시 내면 게임 끝 확인까지 문제없이 마친다", async () => {
  const { room, guest, first } = await returned();
  const audits = auditsOf(guest);
  expect(guest.match?.submit(first as never)).toEqual({ ok: true });
  await room.play(() => audits.length > 0);
  expect(room.incidents).toEqual([]);
  expect(audits).toEqual([{ ok: true }]);
});

it("다른 카드를 내면 게임은 이어지고, 또 새로고침해도 게임 끝은 아무도 짚지 않은 채 확인하지 못했다고 맺는다", async () => {
  const { room, guest, first } = await returned();
  playOther(guest, first);
  await until(() => guest.match?.awaiting() === false);
  const audits = auditsOf(await reloadGuest(room));
  await room.play(() => audits.length > 0);
  expect(room.incidents).toEqual([]);
  expect(audits).toEqual([{ ok: true, unchecked: CHOSE_AGAIN }]);
});

it("다시 온 차례에 고르기 전에 방장이 그만두면 문제없이 마친다", async () => {
  const { room, guest } = await returned();
  const audits = auditsOf(guest);
  room.host.abandon();
  await verdictIn(room, audits);
  expect(room.incidents).toEqual([]);
  expect(audits).toEqual([{ ok: true }]);
});

it("다르게 골랐다는 표시는 다음 게임으로 넘어가지 않는다", async () => {
  const { room, guest, first } = await returned();
  playOther(guest, first);
  await until(() => guest.match?.awaiting() === false);
  const again = await reloadGuest(room);
  expect(again.match?.withdrew).toBe(true);
  // 새 게임이 시작되는 사이에 새로고침해도 넘어가지 않게, 그동안 남긴 것도 모두 본다
  const { fairStore } = again as unknown as {
    fairStore: { save(saved: FairSaved): void };
  };
  const save = fairStore.save.bind(fairStore);
  const marks = new Set<true | undefined>();
  fairStore.save = (saved) => {
    if (saved.gameNo === 2) marks.add(saved.withdrew);
    save(saved);
  };
  room.host.abandon();
  const started = resultOf(room.host.rematch());
  await until(() => again.gameNo === 2 && again.match !== null);
  expect([await started, again.match?.withdrew]).toEqual(["시작", false]);
  expect([...marks]).toEqual([undefined]);
});

it("다시 고르기 전에 방장이 더미를 열라고 하면 방장을 짚는다", async () => {
  const { room, guest } = await returned();
  const { coordinator } = (
    guest as unknown as {
      fair: {
        coordinator: {
          ctxOf(round: number): {
            dealId: number;
            deckNext: number;
            layout: { deck: number[] };
          };
        };
      };
    }
  ).fair;
  const ctx = coordinator.ctxOf(1);
  (room.host as unknown as { send(message: unknown): void }).send({
    t: "fp",
    k: "deck",
    deal: ctx.dealId,
    slot: ctx.layout.deck[ctx.deckNext],
    to: -1,
  });
  await until(() => room.incidents.length > 0);
  expect(room.incidents[0]).toMatchObject({
    seat: 0,
    reason: expect.stringMatching(/미리 보기/),
  });
});
