// @vitest-environment node
/** 암호화방: 한 사람이 보낸 메시지가 적는 양에 닿아도, 방장의 기기가 받아 쓴 섞은 덱은 적고 저장한다 */
import { expect, it } from "vitest";

import { ONE_ROUND_MINHWATU } from "./dealing-room-fixture";
import {
  type FairLog,
  LOG_CHARS_PER_DEAL,
  LOG_PER_DEAL,
  STORE_CHARS_PER_DEAL,
} from "./fair-log";
import { settleDevices, until } from "./fair-room-fixture";
import type { GuestRoom } from "./guest-room";
import { auditsOf, verdictIn } from "./trick-room-fixture";

const { deal } = ONE_ROUND_MINHWATU;

/** 적는 수, 글자 수, 저장하는 글자 수를 모두 채우는 메시지. 기기가 쓰지 않는 자리와 섞기의 것이다 */
function filling(from: number): object[] {
  const keys = (z: string) => ({
    ...{ t: "fp", k: "keys", deal, from, reason: "play", keys: [[999, "1"]] },
    proofs: [{ round: 0, proof: { a: "1", b: "1", z } }],
  });
  const proof = (nonce: string) => ({
    ...{ t: "fp", k: "sproof", deal, from, round: 2, stage: "shuffle" },
    nonce,
  });
  const size = (messages: object[]) =>
    messages.reduce((sum, m) => sum + JSON.stringify(m).length, 0);
  const pad = (left: number) => "c".repeat(left);
  const all: object[] = [
    keys(pad(STORE_CHARS_PER_DEAL - size([keys("")]))),
    ...Array.from({ length: LOG_PER_DEAL - 2 }, (_, i) => proof(String(i))),
  ];
  return [...all, proof(pad(LOG_CHARS_PER_DEAL - size([...all, proof("")])))];
}

/**
 * 이 참가자는 섞은 덱을 보내기 바로 앞에 방장에게 `filling`을 보낸다. 돌려받은 함수를 부르면 그 뒤로 덱을 다시 보내지 않아,
 * 새로고침한 방장은 저장해 둔 덱만 쓴다
 */
function fillsFirst(guest: GuestRoom) {
  const transport = guest.transport as unknown as {
    send(message: unknown, to?: string): void;
  };
  const send = transport.send.bind(transport);
  let filled = false;
  let quiet = false;
  transport.send = (message, to) => {
    if ((message as { k?: string }).k === "chain") {
      if (quiet) return;
      if (!filled)
        for (const more of filling(guest.seat as number)) send(more, "host");
      filled = true;
    }
    send(message, to);
  };
  return () => {
    quiet = true;
  };
}

it("보낸 메시지가 적는 양에 닿은 사람이 있어도, 새로고침한 방장은 그 사람의 덱으로 이어 가고 확인을 통과한다", async () => {
  const room = await ONE_ROUND_MINHWATU.open(1);
  const guest = room.guests[0] as GuestRoom;
  const audits = auditsOf(guest);
  const quiet = fillsFirst(guest);
  await room.host.start();
  await until(() => guest.match !== null);
  await settleDevices(room.host, room.guests);
  quiet();
  const { fpLog } = room.host as unknown as { fpLog: FairLog };
  const logged = new Set(fpLog.items.map((e) => JSON.stringify(e.message)));
  const left = filling(guest.seat as number).map((m) => JSON.stringify(m));
  expect(left.filter((m) => !logged.has(m))).toEqual([]);

  const host = await room.reloadHost();
  await until(() => host.lobby().seats.every((s) => s.connected));
  await room.play(() => (host.match?.actionLog().length ?? 0) >= 2);
  host.abandon();
  expect(await verdictIn(room, audits)).toEqual([{ ok: true }]);
  expect(room.incidents).toEqual([]);
});
