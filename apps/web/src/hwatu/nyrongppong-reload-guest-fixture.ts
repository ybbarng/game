/** 시험 도우미: 나이롱뽕 암호화방의 참가자가 새로고침한다 */
import { closeWhenDone } from "@/net/close-when-done";
import { type AuditResult, GuestRoom } from "@/net/guest-room";
import { nyrongppongRoomKit } from "@/nyrongppong/fair-table";

import {
  type AnyGuest,
  guestRandom,
  type setupHwatu,
  until,
} from "./fair-room-fixture";

type Room = Awaited<ReturnType<typeof setupHwatu>>;

/** 첫 참가자가 같은 자리 토큰과 저장소로 다시 들어온다. 첫 화면까지 기다린다 */
export async function reloadGuest(
  room: Pick<Room, "net" | "clock" | "random" | "host" | "incidents">,
  old: AnyGuest,
) {
  const { net, clock, random, host, incidents } = room;
  net.disconnect("g0");
  old.leave();
  const fresh = new GuestRoom({
    kit: nyrongppongRoomKit,
    transport: net.join("g0-reloaded"),
    name: "손님0",
    token: old.token,
    secret: old.secret,
    fairStore: (old as unknown as { fairStore: never }).fairStore,
    clock,
    // 같은 난수면 남긴 열쇠를 되살리지 않아도 똑같은 열쇠를 다시 만들어 통과한다
    testRandom: guestRandom(random.child("reloaded"), 0),
  });
  closeWhenDone(host, [fresh]);
  const audits: AuditResult[] = [];
  fresh.on("audit", (r) => audits.push(r));
  fresh.on("incident", (n) => incidents.push(n as never));
  await until(() => fresh.match !== null, "새로고침한 참가자 화면");
  return { fresh, audits };
}
