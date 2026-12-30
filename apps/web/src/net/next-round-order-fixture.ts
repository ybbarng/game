/** 시험 도우미: 참가자가 「다음 판」을 누른 뒤, 방장이 누르기 전의 진행으로 돌아온다 */
import { minhwatuBeginnerBot } from "@game/minhwatu-ai";
import { STANDARD_RULES } from "@game/minhwatu-engine";
import { expect } from "vitest";

import { minhwatuRoomKit } from "@/minhwatu/fair-table";

import { closeWhenDone } from "./close-when-done";
import { seededTable } from "./dealing-room-fixture";
import { settleDevices, until } from "./fair-room-fixture";
import { resultOf } from "./fold-start-fixture";
import type { GuestRoom } from "./guest-room";
import type { HostRoom } from "./host-room";

const TWO = seededTable("민화투", 1, {
  kit: minhwatuRoomKit as never,
  rules: { ...STANDARD_RULES, players: 2 },
  bot: minhwatuBeginnerBot,
});

type Seat = HostRoom | GuestRoom;

export const mayPress = ({ match }: Seat) =>
  (match?.current().decision as { kind?: string } | null)?.kind === "continue";

export const press = ({ match }: Seat) =>
  expect(match?.submit({ type: "continue" } as never)).toEqual({ ok: true });

/** 기록의 마지막 행동이 「다음 판」이면 누른 자리 */
export const pressedLast = ({ match }: HostRoom) => {
  const last = match?.actionLog().at(-1) as
    | { seat: number; action: { type: string } }
    | undefined;
  return last?.action.type === "continue" ? last.seat : undefined;
};

/** 첫 판이 끝나 참가자가 「다음 판」을 눌렀다. `back`을 부르면 방장이 그 앞에서 돌아온다 */
export async function pressedOnce() {
  const room = await TWO.open(1);
  const [guest] = room.guests as [GuestRoom];
  expect(await resultOf(room.host.start())).toBe("시작");
  await until(() => guest.match !== null);
  await room.play(() => mayPress(room.host) && mayPress(guest));
  await settleDevices(room.host, room.guests);
  const beforePress = structuredClone(room.store.load());
  press(guest);
  await until(() => !mayPress(guest));
  const back = async () => {
    const load = room.store.load;
    room.store.load = () => beforePress;
    const host = await room.reloadHost();
    room.store.load = load;
    closeWhenDone(host);
    await until(() => host.lobby().seats[1]?.connected === true);
    return host;
  };
  return { room, guest, back };
}

export const SCREENS_DIFFER = {
  ok: true,
  unchecked:
    "방장과 다시 이어진 뒤의 화면이 앞서 본 화면과 달라, 이 게임을 확인하지 못했어요.",
};
