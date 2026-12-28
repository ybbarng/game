// @vitest-environment node
// 앞 게임에서 끊긴 친구가 다음 게임에서 다른 자리에 다시 앉는다
import { expect, it } from "vitest";

import { hears } from "./called-back-fixture";
import { holdReveal, hostSeesAnswer, resultOf } from "./fold-start-fixture";
import type { GuestRoom } from "./guest-room";
import { accusedSeat } from "./protocol";
import { openRoom, type StartRoom, until } from "./start-room-fixture";

type Kept = GuestRoom["keptStart"];
/** 첫 게임의 언제 끊겼나: 두는 중, 결과를 들은 뒤, 비밀 값만 보내고 첫 화면을 받기 전 */
type When = "두는 중" | "결과를 들은 뒤" | "첫 화면을 받기 전";

/** 영희(2번 자리)가 끊긴 채 첫 게임이 끝난다. `reload`면 새로고침하는 탭이라 다시 이어지지 않는다 */
async function firstGame(room: StartRoom, when: When, reload: boolean) {
  const late = await room.join("b", "영희");
  const other = await room.join("c", "민수");
  const heard = hears(late);
  const cut = () => {
    if (reload) late.transport.leave();
    else room.net.disconnect("b", "both");
  };
  if (when === "첫 화면을 받기 전") {
    // 민수를 기다리는 사이 끊긴다
    const slow = holdReveal(other);
    const starting = resultOf(room.host.start());
    await until(slow.sent);
    await hostSeesAnswer(room, 2);
    cut();
    slow.send();
    expect(await starting).toBe("시작");
    await until(() => room.host.match !== null);
  } else {
    await room.start();
    await until(() => late.match !== null);
  }
  expect(late.seat).toBe(2);
  if (when === "두는 중") cut();
  await room.end();
  if (when === "결과를 들은 뒤") {
    await until(() => heard.length > 0);
    cut();
  }
  return { late, other, heard };
}

/**
 * 둘째 게임을 영희 없이 하고, 셋째 게임을 시작하기 전에 1번 자리를 비운다. 민수가 새 약속을 붙잡고 있어 방장이 기다린다.
 * `release`를 부르면 시작한다
 */
async function emptySeatOne(room: StartRoom, other: GuestRoom) {
  const second = resultOf(room.host.rematch());
  await until(() => room.a.gameNo === 2 && other.gameNo === 2);
  room.clock.advance(31_000);
  expect(await second).toBe("시작");
  await until(() => room.a.match !== null && other.match !== null);
  await room.end();

  room.a.leave();
  const { transport } = other;
  const send = transport.send.bind(transport);
  const recommits: (() => void)[] = [];
  transport.send = (message, to) => {
    if ((message as { t?: string }).t === "recommit")
      recommits.push(() => send(message, to));
    else send(message, to);
  };
  const third = resultOf(room.host.rematch());
  await until(() => recommits.length > 0);
  return async () => {
    for (const say of recommits) say();
    expect(await third).toBe("시작");
  };
}

/** 영희가 새로고침한 탭으로 돌아온다. `kept`는 탭에 남아 있던, 시작할 때 들은 값 */
const reopen = (room: StartRoom, { token, secret }: GuestRoom, kept: Kept) =>
  room.sit("b2", {
    name: "영희",
    token,
    secret,
    ...(kept !== undefined ? { startFacts: kept } : {}),
  });

const same = (kept: Kept) => kept;
/** 내 자리를 함께 남기기 전 화면이 남긴 값 */
const withoutSeat = (kept: Kept): Kept => {
  if (!kept) return kept;
  const { mySeat: _, ...rest } = kept;
  return rest;
};
const nothing = () => undefined;

const cases: [string, When, ((kept: Kept) => Kept) | null, boolean[]][] = [
  ["두는 중에 끊김", "두는 중", null, [false, true]],
  ["비밀 값만 보내고 끊김", "첫 화면을 받기 전", null, [false, true]],
  ["결과를 듣고 새로고침", "결과를 들은 뒤", same, [false, true]],
  ["예전 화면이 남긴 값으로 돌아옴", "두는 중", withoutSeat, [false]],
  ["시작할 때 들은 값을 남기지 못함", "두는 중", nothing, [false]],
];

it.each(
  cases.flatMap(([name, when, kept, rooms]) =>
    rooms.map((fair) => ({ name, when, kept, fair })),
  ),
)(
  "다른 자리에 다시 앉아도 앞 게임은 앉았던 자리로 확인하고, 새 자리는 다음 게임부터다($name, 암호화방 $fair)",
  async ({ when, kept, fair }) => {
    const room = await openRoom({ fair });
    const first = await firstGame(room, when, kept !== null);
    const release = await emptySeatOne(room, first.other);
    let { late, heard } = first;
    if (kept) {
      late = reopen(room, late, kept(late.keptStart));
      heard = hears(late);
    } else room.net.reconnect("b");
    await until(() => late.gameNo === 3);
    // 시작할 때 들은 값이 없으면 문제가 없어도 「확인하지 못함」이다
    expect(heard).toEqual([
      kept === nothing
        ? { ok: true, unchecked: expect.any(String) }
        : { ok: true },
    ]);
    expect(late.seat).toBe(1);
    // 암호화방의 다음 게임은 한 경우만 본다
    if (fair && when !== "두는 중") return;

    await release();
    await until(() => late.match !== null);
    await room.end();
    await until(() => heard.length > 1);
    expect(heard[1]).toEqual({ ok: true });
  },
);

it("방장이 대기실 소식보다 시작을 먼저 알려도 앞 게임은 앉았던 자리로 확인한다", async () => {
  const room = await openRoom({ fair: true });
  const first = await firstGame(room, "두는 중", true);
  await emptySeatOne(room, first.other);
  // 예전 화면(2026-12-24 앞)이 남긴 앞 게임의 끝을, 새로고침한 방장이 남긴 차례 그대로 보낸다
  const { transport } = room.host;
  const send = transport.send.bind(transport);
  let lobby: (() => void) | null = null;
  let started = false;
  transport.send = (message, to) => {
    const { t } = message as { t?: string };
    if (to === "b2" && !started && t === "lobby") {
      lobby = () => send(message, to);
      return;
    }
    send(message, to);
    if (to !== "b2" || t !== "started") return;
    started = true;
    lobby?.();
  };
  const late = reopen(room, first.late, undefined);
  const heard = hears(late);
  await until(() => heard.length > 0);
  expect(started).toBe(true);
  expect(heard).toEqual([{ ok: true, unchecked: expect.any(String) }]);
  await until(() => late.gameNo === 3);
  expect(late.seat).toBe(1);
});

it("다시 앉으며 확인한 앞 게임의 결과를 방장과 다른 참가자도 듣는다", async () => {
  const room = await openRoom();
  const { late, other } = await firstGame(room, "두는 중", false);
  await emptySeatOne(room, other);
  const heard = { host: [] as object[], other: [] as object[] };
  room.host.onReport((r) => heard.host.push(r));
  room.host.onIncident((r) => heard.host.push(r));
  other.on("report", (r) => heard.other.push(r));
  other.on("incident", (r) => heard.other.push(r));
  // 앞 게임을 확인하다가 그 게임의 3번을 짚는다
  const incident = { seat: 3, reason: "카드가 맞지 않아요." };
  late.on("audit", () =>
    (late as unknown as { raiseIncident(i: object): void }).raiseIncident(
      incident,
    ),
  );
  room.net.reconnect("b");
  await until(() => heard.host.length > 1 && heard.other.length > 1);
  for (const told of [heard.host, heard.other]) {
    expect(told).toContainEqual(
      expect.objectContaining({ seat: 1, name: "영희", ok: true }),
    );
    // 지금 3번은 앞 게임의 3번이 아닐 수 있다
    expect(told).toContainEqual(
      expect.objectContaining({
        reporter: 1,
        seat: null,
        reason: incident.reason,
        past: true,
      }),
    );
  }
});

it.each([
  ["같은 게임의 참가자", 2, 3, 3],
  ["번호를 알리지 않는 예전 화면", undefined, 3, 3],
  ["다른 게임의 참가자", 1, 3, null],
  ["다른 게임의 방장", 1, 0, 0],
  ["누구인지 모름", 2, null, null],
])("부정 알림이 가리키는 자리: %s", (_name, gameNo, seat, expected) => {
  const report = {
    t: "incident" as const,
    reporter: 1,
    seat,
    reason: "카드가 맞지 않아요.",
    ...(gameNo !== undefined ? { gameNo } : {}),
  };
  expect(accusedSeat(report, 2)).toBe(expected);
});
