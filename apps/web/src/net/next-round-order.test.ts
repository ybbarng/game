import { minhwatuBeginnerBot } from "@game/minhwatu-ai";
import { STANDARD_RULES } from "@game/minhwatu-engine";
import { expect, it } from "vitest";

import { minhwatuRoomKit } from "@/minhwatu/fair-table";

import { closeWhenDone } from "./close-when-done";
import { seededTable } from "./dealing-room-fixture";
import { settleDevices, until } from "./fair-room-fixture";
import { resultOf } from "./fold-start-fixture";
import type { GuestRoom } from "./guest-room";
import type { HostRoom } from "./host-room";
import { verdictIn } from "./trick-room-fixture";
import { hostSwallows } from "./unopened-round-fixture";

const TWO = seededTable("민화투", 1, {
  kit: minhwatuRoomKit as never,
  rules: { ...STANDARD_RULES, players: 2 },
  bot: minhwatuBeginnerBot,
});

type Seat = HostRoom | GuestRoom;
const mayPress = ({ match }: Seat) =>
  (match?.current().decision as { kind?: string } | null)?.kind === "continue";
const press = ({ match }: Seat) =>
  expect(match?.submit({ type: "continue" } as never)).toEqual({ ok: true });

it("방장이 돌아와 「다음 판」을 먼저 눌러도 게임은 이어지고, 끝 결과는 확인하지 못한 게임이다", async () => {
  const room = await TWO.open(1);
  const [guest] = room.guests as [GuestRoom];
  expect(await resultOf(room.host.start())).toBe("시작");
  await until(() => guest.match !== null);
  await room.play(() => mayPress(room.host) && mayPress(guest));
  await settleDevices(room.host, room.guests);
  const beforePress = structuredClone(room.store.load());

  press(guest);
  await until(() => !mayPress(guest));
  press(room.host);
  await until(() => room.host.match?.actionLog().at(-1)?.seat === 0);
  await settleDevices(room.host, room.guests);

  const load = room.store.load;
  room.store.load = () => beforePress;
  // 다시 이어진 참가자 기기는 앞서 누른 것을 다시 보낸다. 방장이 먼저 누를 때까지 늦게 닿게 한다
  const guestPress = hostSwallows(guest as never, "continue");
  const host = await room.reloadHost();
  room.store.load = load;
  closeWhenDone(host);
  await until(() => host.lobby().seats[1]?.connected === true);
  await until(() => guestPress.count() === 1);
  press(host);
  await until(() => host.match?.actionLog().at(-1)?.seat === 0);
  guestPress.release();
  await until(() => host.match?.actionLog().at(-1)?.seat === 1);
  await settleDevices(host, room.guests);

  host.abandon();
  await verdictIn(room, room.audits);
  expect(room.incidents).toEqual([]);
  expect(room.audits).toEqual([
    {
      ok: true,
      unchecked:
        "방장과 다시 이어진 뒤의 화면이 앞서 본 화면과 달라, 이 게임을 확인하지 못했어요.",
    },
  ]);
});
