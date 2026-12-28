import { type Clock, KEY_ASK_MS, KEY_WAIT_MS } from "@game/fair-play/clock";

import type { KitFairSeat } from "./fair-table";

/** 열쇠를 기다리는 참가자가 방에 묻는 것 */
export interface KeysComeRoom {
  /** 내 자리 */
  seat: number;
  clock: Clock;
  /** 이 참가자가 지금 방장과 이어져 있나 */
  isHere(seat: number): boolean;
  /** 이어진 사람이 바뀔 때마다 부른다. 돌려준 함수를 부르면 그만둔다 */
  onPresence(listener: () => void): () => void;
  /** 놓친 것을 방장에게 다시 청한다 */
  ask(): void;
}

/** 아직 올 열쇠가 있는 기기. 다 왔는데 여는 중이면 내 자리 */
function awaited(
  fair: KitFairSeat,
  { seat, isHere }: Pick<KeysComeRoom, "seat" | "isHere">,
): number[] {
  const gave = fair.releases.items.filter((r) => r.all);
  const last = fair.oneRound
    ? Math.min(gave.length, 1)
    : Math.max(0, ...gave.map((r) => r.round));
  return Array.from({ length: last }, (_, i) => i + 1)
    .filter((round) => !fair.deals.has(round))
    .flatMap((round) => {
      const owing = fair.owing(round);
      const shuffling = fair.shuffling(round);
      // 끝까지 친 판의 섞은 덱은 방장이 다시 보낸다. 다시 섞던 중에 그만뒀으면 더 오지 않는다.
      if (shuffling) return shuffling.atQuit ? owing : [...owing, 0];
      return owing.length === 0 ? [seat] : owing;
    })
    .filter((device) => device === 0 || device === seat || isHere(device));
}

/**
 * 내 열쇠를 모두 낸 판과 그 앞 판이 덜 열렸으면 `ms`까지 기다린다. 판 끝 기록이 열쇠보다 먼저 닿을 수 있고, 내가 막 낸
 * 판은 아직 여는 중일 수 있다. 연결이 끊긴 참가자의 것만 남았으면 올 수 없으니 바로 본다. 잃어버린 열쇠일 수 있어
 * `KEY_ASK_MS`가 지나면 방장에게 한 번 다시 청한다
 */
export async function whenKeysCome(
  fair: KitFairSeat,
  room: KeysComeRoom,
  ms = KEY_WAIT_MS,
): Promise<void> {
  await fair.device.settled();
  if (awaited(fair, room).length === 0) return;
  await new Promise<void>((resolve) => {
    const done = () => {
      for (const off of offs) off();
      resolve();
    };
    const probe = () =>
      void fair.device.settled().then(() => {
        if (awaited(fair, room).length === 0) done();
      });
    const ask = () => {
      if (awaited(fair, room).some((device) => device !== room.seat))
        room.ask();
    };
    const offs = [
      fair.device.on("keys", probe),
      fair.coordinator.onOpened(probe),
      room.onPresence(probe),
      room.clock.after(KEY_ASK_MS, ask),
      room.clock.after(ms, done),
    ];
    probe();
  });
  await fair.device.settled();
}
