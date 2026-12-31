import { describe, expect, it } from "vitest";

import { type AnyGuest, until } from "@/hwatu/fair-room-fixture";
import type { ClaimsResolved } from "@/net/claim";
import { cryptoIdle } from "@/net/crypto-idle-fixture";
import { resultOf } from "@/net/fold-start-fixture";
import { holdsFromHost } from "@/net/unopened-round-fixture";

import {
  type OnecardRoom,
  reloadHost,
  startOnecard,
  stateOf,
  viewOf,
} from "./brink-fixture";

/** 둘 사람이 카드를 먹어(`plays`면 낼 카드가 있으면 내) 다음 판이 모두의 화면에 나올 때까지 */
async function toNextBoard(room: OnecardRoom, plays = false) {
  const before = stateOf(room.host).turnNo;
  const players = [room.host, ...room.guests];
  let acted = -1;
  await until(() => {
    const { turnNo, version, phase } = stateOf(room.host);
    if (turnNo > before || phase === "over")
      return players.every((p) => p.match && viewOf(p).version === version);
    const mover = players.find((p) => viewOf(p).decision === "turn");
    // 컴퓨터는 시계가 가야 둔다
    if (!mover) room.clock.advance(100);
    else if (viewOf(mover).version !== acted) {
      const { version: now, moves } = viewOf(mover);
      acted = now;
      const card = plays && moves.find((m) => m.type === "play");
      mover.match?.submit(card || { type: "draw" });
    }
    return false;
  }, "다음 판");
}

/** 첫 참가자가 듣는 발표 */
function announcements(room: OnecardRoom): ClaimsResolved[] {
  const heard: ClaimsResolved[] = [];
  room.guest.claims?.onResolved((r) => heard.push(r));
  return heard;
}

/** 모인 외침을 방장이 발표할 때까지 시계를 감는다 */
async function gathered(room: OnecardRoom) {
  for (let i = 0; i < 10; i++) {
    room.clock.advance(200);
    await cryptoIdle();
  }
}

it("원카드: 방장과 끊긴 사이에 발표된 외침이 이어진 뒤에 닿으면, 발표를 확인하지 못했다고만 알린다", async () => {
  const room = await startOnecard({ players: 3, plain: true, bankrupt: true });
  const { net, host, clock } = room;
  const [caller, watcher] = room.guests as [AnyGuest, AnyGuest];
  // 외친 사람이 지켜보는 사람에게 보내는 것만 늦는다
  const { transport } = caller;
  const send = transport.send.bind(transport);
  const held: unknown[] = [];
  let late = true;
  transport.send = (message, to) => {
    const toAll = to === undefined;
    if (!late || !(toAll || to === "g1")) return send(message, to);
    held.push(message);
    if (toAll) send(message, host.transport.selfId);
  };
  net.keepUnlinked(host.transport.selfId, "g1");
  net.noticeUnlinked(host.transport.selfId, "g1");
  await cryptoIdle();
  const heard = announcements(room);
  caller.claims?.claim({}, { rtMs: 300 });
  await gathered(room);
  expect(heard).toHaveLength(1);

  let linked = false;
  watcher.on("connection", (state) => {
    linked = state === "connected";
  });
  net.link(host.transport.selfId, "g1");
  await until(() => linked, "다시 이어짐");
  // 다시 이어지며 받는 화면까지
  await cryptoIdle();
  late = false;
  for (const message of held) send(message, "g1");
  for (let i = 0; i < 75; i++) {
    clock.advance(200);
    await cryptoIdle();
  }

  expect(room.incidents.map((n) => n.reason)).toEqual([
    "외침 하나가 발표됐는지 확인하지 못했어요.",
  ]);
});

describe("원카드: 새로고침한 방장에게 닿은 외침", () => {
  it.each([
    ["사람 둘 암호화방", { players: 2 }],
    ["사람 셋 암호화방", { players: 3 }],
    ["사람 둘과 컴퓨터 둘 암호화방", { players: 4, bots: 2 }],
    ["사람 둘 일반방", { players: 2, plain: true }],
    ["사람 셋 일반방", { players: 3, plain: true }],
    ["사람 둘과 컴퓨터 둘 일반방", { players: 4, bots: 2, plain: true }],
  ])("%s: 앞 판을 보고 낸 외침은 그 판으로 판정한다", async (_, seats) => {
    const room = await startOnecard({ ...seats, bankrupt: true });
    await toNextBoard(room);
    const heard = announcements(room);
    const seen = room.guest.claims?.latestSeen() ?? 0;

    await reloadHost(room);
    room.guest.claims?.claim({}, { seen: seen - 1, rtMs: 300 });
    await gathered(room);

    expect(heard.flatMap((r) => r.entries.map((e) => e.outcome))).toEqual([
      { status: "judged", verdict: "shout" },
    ]);
    expect(room.incidents).toEqual([]);
  });

  it.each([
    ["받아들인", 0],
    ["늦어서 버린", 3],
  ])("%s 외침이 또 닿아도 다시 발표하지 않는다", async (_, boards) => {
    const room = await startOnecard({ plain: true, bankrupt: true });
    for (let i = 0; i < boards; i++) await toNextBoard(room);
    const heard = announcements(room);
    const shout = room.guest.claims?.claim({}, { seen: 0, rtMs: 300 });
    await gathered(room);
    expect(heard).toHaveLength(1);

    await reloadHost(room);
    room.guest.transport.send(shout as never);
    await gathered(room);

    expect(heard).toHaveLength(1);
    expect(room.incidents).toEqual([]);
  });

  it("한 판 더 뒤에 새로고침해도 새 게임의 앞 판을 안다", async () => {
    const room = await startOnecard({ plain: true });
    while (stateOf(room.host).phase !== "over") await toNextBoard(room, true);
    expect(await resultOf(room.host.rematch())).toBe("시작");
    await until(
      () => room.guest.match !== null && viewOf(room.guest).turnNo === 0,
      "새 게임 첫 화면",
    );
    await toNextBoard(room);
    const heard = announcements(room);

    await reloadHost(room);
    room.guest.claims?.claim({}, { seen: 0, rtMs: 300 });
    await gathered(room);

    expect(heard.flatMap((r) => r.entries.map((e) => e.outcome))).toEqual([
      { status: "judged", verdict: "shout" },
    ]);
    expect(room.incidents).toEqual([]);
  });

  it("끝난 게임에는 받지 않고 한 판 더부터 다시 받는다", async () => {
    const room = await startOnecard();
    const late = holdsFromHost(room.guest, (m) => m.kind === "claim");
    room.guest.claims?.claim({}, { rtMs: 300 });
    while (stateOf(room.host).phase !== "over") await toNextBoard(room, true);
    await until(() => room.audits.length > 0, "끝 기록");
    await reloadHost(room);
    const announced: ClaimsResolved[] = [];
    room.host.claims?.onResolved((r) => announced.push(r));
    const ended = room.host.match?.actionLog().length;

    late.release();
    await gathered(room);
    expect(late.count()).toBe(1);
    expect(announced).toEqual([]);
    expect(room.host.match?.actionLog()).toHaveLength(ended as number);

    expect(await resultOf(room.host.rematch())).toBe("시작");
    await until(
      () => room.guest.match !== null && viewOf(room.guest).turnNo === 0,
      "새 게임 첫 화면",
    );
    room.guest.claims?.claim({}, { rtMs: 300 });
    await gathered(room);
    expect(announced).toHaveLength(1);
    expect(room.incidents).toEqual([]);
  });
});
