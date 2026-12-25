// @vitest-environment node
import { type Card, presetRules } from "@game/mighty-engine";
import { expect, it } from "vitest";

import { hostBidsTop, settleDevices, setup, until } from "./fair-room-fixture";
import type { AuditResult, GuestRoom } from "./guest-room";
import type { HostRoom } from "./host-room";

/** 이 방의 화면에 지금 누구를 기다린다고 나오나 */
function waitedBy(room: HostRoom | GuestRoom): () => number[] {
  let seats: number[] = [];
  room.fair?.coordinator.keyWait?.onChange?.((devices: number[]) => {
    seats = devices;
  });
  return () => seats;
}

/** 주공인 방장이 첫 참가자가 든 카드를 불렀고, 그 참가자의 답은 아무에게도 가지 않는 방 */
async function unansweredRoom() {
  const room = await setup(presetRules("standard6"), 2);
  const { host, guests, clock } = room;
  const [silent, other] = guests as [GuestRoom, GuestRoom];
  await host.start();
  await until(() => guests.every((g) => g.match !== null));
  const send = silent.transport.send.bind(silent.transport);
  let asked = false;
  silent.transport.send = (message, to) => {
    if ((message as { k?: string }).k === "answer") asked = true;
    else send(message, to);
  };
  await until(() => {
    const view = host.match?.current();
    const bid = view && hostBidsTop(view, "host");
    if (bid) host.match?.submit(bid);
    return view?.phase === "kill" && view.decision !== null;
  });
  const screens = [waitedBy(host), waitedBy(other)];
  const card = silent.match?.current().hand[0] as Card;
  host.match?.submit({ type: "kill", card });
  await until(() => asked);
  await settleDevices(host, guests);
  const audits: AuditResult[] = [];
  other.on("audit", (r) => audits.push(r));
  /** 게임을 끝낸 뒤 둘째 참가자의 검증 결과. 끊긴 사람의 열쇠를 기다리는 시간도 지나가게 한다 */
  const verdict = async () => {
    await until(() => host.match?.current().phase === "gameOver");
    while (audits.length === 0) {
      await settleDevices(host, guests);
      clock.advance(1_500);
    }
    return audits;
  };
  return { ...room, silent, screens, verdict };
}

it("답이 오지 않으면 누구를 기다리는지 모두에게 보이고, 방장이 그만두면 문제없이 끝난다", async () => {
  const { host, clock, silent, screens, incidents, verdict } =
    await unansweredRoom();
  for (let i = 0; i < 4; i++) clock.advance(5_000);
  expect(screens.map((seats) => seats())).toEqual([
    [silent.seat],
    [silent.seat],
  ]);
  host.abandon();
  expect(await verdict()).toEqual([{ ok: true }]);
  expect(incidents).toEqual([]);
});

it("답할 사람이 끊긴 채 돌아오지 않으면 남은 사람의 투표로 끝낸다", async () => {
  const { net, host, clock, incidents, verdict } = await unansweredRoom();
  net.disconnect("g0");
  await until(() => host.lobby().seats.some((s) => !s.connected));
  clock.advance(60_000);
  await until(() => host.lobby().endVote !== undefined);
  host.vote(true);
  expect(await verdict()).toEqual([{ ok: true }]);
  expect(incidents).toEqual([]);
});
