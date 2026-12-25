// @vitest-environment node
// 새 게임에 함께하지 못해 자리를 잃은 친구가, 방장이 한 판 더를 누르면 다시 앉는다
import { describe, expect, it } from "vitest";

import { SEEDED_TABLES, type SeededTable } from "./dealing-room-fixture";
import { holdReveal, hostSeesAnswer, resultOf } from "./fold-start-fixture";
import { START_UNHEARD } from "./guest-room";
import { openRoom, type StartRoom, until } from "./start-room-fixture";

type Guest = Awaited<ReturnType<StartRoom["join"]>>;

const seatKinds = ({ host }: StartRoom) =>
  host.lobby().seats.map((s) => s.kind);

/** 이 친구가 들은 결과와 부정 알림 */
function hears(guest: Guest) {
  const heard: unknown[] = [];
  guest.on("audit", (result) => heard.push(result));
  guest.on("incident", (notice) => heard.push(notice));
  return heard;
}

/** 영희의 비밀 값이 늦어, 철수와만 시작한 방 */
async function startedWithout(fair: boolean) {
  const room = await openRoom({ fair });
  const late = await room.join("b", "영희");
  const heard = hears(late);
  let full = 0;
  late.on("full", () => full++);
  const reveal = holdReveal(late);
  const starting = resultOf(room.host.start());
  await until(reveal.sent);
  await hostSeesAnswer(room, 1);
  room.clock.advance(9_000);
  expect(await starting).toBe("시작");
  await until(() => full === 1 && room.a.match !== null);
  return { room, late, heard, reveal };
}

describe("시작에 늦어 자리를 잃은 친구", () => {
  it.each([
    { name: "일반방", fair: false },
    { name: "암호화방", fair: true },
  ])("$name: 한 판 더에 새 약속으로 다시 앉는다", async ({ fair }) => {
    const { room, late, heard, reveal } = await startedWithout(fair);
    reveal.send();
    await room.end();
    expect(await resultOf(room.host.rematch())).toBe("시작");
    await until(() => late.match !== null);
    expect(seatKinds(room)).toEqual(["host", "guest", "guest", "bot", "bot"]);
    room.audits.length = 0;
    await room.end();
    await until(() => heard.length > 0);
    expect(room.audits).toEqual([{ ok: true }]);
    expect(heard).toEqual([{ ok: true, unchecked: START_UNHEARD }]);
  });

  it("게임 중에 끊겼다 돌아와도 한 판 더에 다시 앉는다", async () => {
    const { room, late, reveal } = await startedWithout(false);
    reveal.send();
    let full = 0;
    late.on("full", () => full++);
    room.net.disconnect("b", "both");
    room.net.reconnect("b");
    await until(() => full === 1);
    await room.end();
    expect(await resultOf(room.host.rematch())).toBe("시작");
    await until(() => late.match !== null);
    expect(seatKinds(room)[2]).toBe("guest");
  });

  it("방을 나갔으면 기다리지 않고 시작한다", async () => {
    const { room, late } = await startedWithout(false);
    await room.end();
    late.leave();
    expect(await resultOf(room.host.rematch())).toBe("시작");
    expect(seatKinds(room)[2]).toBe("bot");
  });

  it("내보낸 사람은 연결이 남아 있어도 부르지 않는다", async () => {
    const room = await openRoom();
    const late = await room.join("b", "영희");
    (late as unknown as { leaveTransport(): void }).leaveTransport = () => {};
    await room.start();
    await room.end();
    let kicked = false;
    late.on("kicked", () => {
      kicked = true;
    });
    const again = resultOf(room.host.rematch());
    await until(() => room.host.match === null);
    room.host.kick(2);
    expect(await again).toBe("시작");
    await until(() => kicked && room.a.match !== null);
    await room.end();
    expect(await resultOf(room.host.rematch())).toBe("시작");
    expect(seatKinds(room)[2]).toBe("bot");
  });

  it("부르는 말을 모르는 예전 화면은 기다리지 않고 시작한다", async () => {
    const room = await openRoom();
    const late = await joinsAsOldScreen(room);
    const reveal = holdReveal(late);
    const starting = resultOf(room.host.start());
    await until(reveal.sent);
    await hostSeesAnswer(room, 1);
    room.clock.advance(9_000);
    await starting;
    await room.end();
    expect(await resultOf(room.host.rematch())).toBe("시작");
    expect(seatKinds(room)[2]).toBe("bot");
  });
});

/** 부르는 말을 모르는 화면으로 들어온다 */
async function joinsAsOldScreen(room: StartRoom): Promise<Guest> {
  const { host } = room as unknown as {
    host: { onMessage(message: { t: string }, from: string): void };
  };
  const hear = host.onMessage.bind(host);
  host.onMessage = (message, from) => {
    const { returns: _, ...old } = message as { t: string; returns?: true };
    hear(from === "b" ? old : message, from);
  };
  return room.join("b", "영희");
}

describe("한 판 더에 늦어 자리를 잃은 친구", () => {
  it("그다음 게임에 앞 게임을 확인한 결과부터 듣고 다시 앉는다", async () => {
    const room = await openRoom();
    const late = await room.join("b", "영희");
    const heard = hears(late);
    await room.start();
    await until(() => late.match !== null);
    room.net.disconnect("b", "both");
    await room.end();
    const again = resultOf(room.host.rematch());
    await until(() => room.a.gameNo === 2);
    room.clock.advance(31_000);
    expect(await again).toBe("시작");
    room.net.reconnect("b");
    await until(() => heard.length > 0);
    expect(heard).toEqual([{ ok: true }]);
    await until(() => room.a.match !== null);
    await room.end();
    expect(await resultOf(room.host.rematch())).toBe("시작");
    await until(() => late.match !== null && late.gameNo === 3);
    expect(seatKinds(room)[2]).toBe("guest");
    heard.length = 0;
    await room.end();
    await until(() => heard.length > 0);
    expect(heard).toEqual([{ ok: true }]);
  });
});

describe("첫 판을 함께 섞는 게임", () => {
  it("늦어서 자리를 잃은 친구도 다음 게임을 함께 섞는다", async () => {
    const [table] = SEEDED_TABLES as [SeededTable];
    const room = await table.open(2);
    const late = room.guests[0] as unknown as Guest;
    const reveal = holdReveal(late);
    const starting = resultOf(room.host.start());
    await until(reveal.sent);
    await hostSeesAnswer(room, 2);
    room.clock.advance(9_000);
    expect(await starting).toBe("시작");
    reveal.send();
    await until(() => room.guests[1]?.match !== null);
    room.host.abandon();
    await until(() => room.audits.length === 1);
    expect(await resultOf(room.host.rematch())).toBe("시작");
    await until(() => late.match !== null);
    room.host.abandon();
    await until(() => room.audits.length === 3);
    expect(room.audits.slice(1)).toEqual(
      expect.arrayContaining([
        { ok: true },
        { ok: true, unchecked: START_UNHEARD },
      ]),
    );
    expect(room.incidents).toEqual([]);
  });
});
