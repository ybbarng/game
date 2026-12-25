// @vitest-environment node
// 한 판 더를 멈춘 까닭: 친구마다 정말 빠진 까닭을 말하고, 돌아왔다 다시 빠진 친구도 센다
import { expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";

import { ONE_ROUND_MINHWATU } from "./dealing-room-fixture";
import { connected, resultOf } from "./fold-start-fixture";
import { foldedText } from "./folded-start";
import { GuestRoom } from "./guest-room";
import { recommitted } from "./start-rematch-fixture";
import { openRoom, type StartRoom } from "./start-room-fixture";

const NOT_BACK = "철수가 돌아오지 않아 게임을 시작하지 못했어요.";
const NOT_READY = "철수가 아직 준비되지 않아 게임을 시작하지 못했어요.";

const seat = ({ host }: { host: Pick<StartRoom["host"], "lobby"> }, at = 1) =>
  host.lobby().seats[at];
const textOf = ({ host }: Pick<StartRoom, "host">) =>
  host.foldedNotice && foldedText(host.foldedNotice);

/** 철수와 한 게임을 마친 일반방 */
async function finished(others: string[] = []) {
  const room = await openRoom();
  for (const name of others) await room.join(name, name);
  await room.start();
  await room.end();
  return room;
}

async function drops({ net, host }: StartRoom, id = "a", at = 1) {
  net.disconnect(id);
  await until(() => seat({ host }, at)?.connected === false, "끊김");
}

/** 철수가 끊긴 지 오래되어 바로 멈춘 방 */
async function stopped() {
  const room = await finished();
  await drops(room);
  room.clock.advance(31_000);
  expect(await resultOf(room.host.rematch())).toBe(NOT_BACK);
  return room;
}

/** 철수의 새 약속이 방장에게 닿지 않게 한다. 돌려준 함수를 부르면 닿는다 */
function holdsCommit({ a }: Pick<StartRoom, "a">): () => void {
  const { transport } = a;
  const send = transport.send.bind(transport);
  const held: (() => void)[] = [];
  transport.send = (message, to) => {
    const post = () => send(message, to);
    if ((message as { t?: string }).t === "recommit") held.push(post);
    else post();
  };
  return () => {
    for (const post of held.splice(0)) post();
  };
}

it("이어져 있지만 늦은 친구는 아직 준비되지 않았다고 하고, 준비되면 까닭을 내린다", async () => {
  const room = await finished();
  const release = holdsCommit(room);
  const again = resultOf(room.host.rematch());
  await until(() => room.a.gameNo === 2, "철수가 새 게임을 준비함");
  room.clock.advance(31_000);
  expect(await again).toBe(NOT_READY);
  release();
  await until(() => textOf(room) === null, "까닭을 내림");
  expect(await resultOf(room.host.rematch())).toBe("시작");
  expect(seat(room)?.kind).toBe("guest");
});

it("멈춘 뒤 돌아왔다 다시 끊긴 친구의 자리를 비우지 않고 또 멈춘다", async () => {
  const room = await stopped();
  room.net.reconnect("a");
  await until(() => recommitted(room.host, 1), "새 약속");
  expect(textOf(room)).toBeNull();
  await drops(room);
  expect(seat(room)?.kind).toBe("guest");
  room.clock.advance(31_000);
  expect(await resultOf(room.host.rematch())).toBe(NOT_BACK);
});

it("다시 이어지는 사이 앞 게임 확인을 마친 친구도 새 게임을 함께 시작한다", async () => {
  const room = await finished();
  const { a, net, host } = room;
  // 앞 게임을 확인하던 중에 끊겼다 이어져, 앞 게임의 약속으로 다시 청한다. 그 말은 확인을 마친 뒤에 닿는다
  const inner = a as unknown as {
    auditTask: Promise<void> | null;
    rematching: Promise<void> | null;
  };
  let checked = () => {};
  inner.auditTask = new Promise((resolve) => {
    checked = resolve;
  });
  const again = resultOf(host.rematch());
  await until(() => inner.rematching !== null, "새 게임을 들음");
  const { transport } = a;
  const send = transport.send.bind(transport);
  let ask: (() => void) | null = null;
  transport.send = (message, to) => {
    const { t } = message as { t?: string };
    if (t === "join" && !ask) ask = () => send(message, to);
    else send(message, to);
  };
  await drops(room);
  net.reconnect("a");
  await until(() => ask !== null, "다시 청함");
  checked();
  await until(() => a.gameNo === 2, "철수가 새 게임을 준비함");
  (ask as unknown as () => void)();
  await until(() => recommitted(host, 1), "새 약속");
  expect(await again).toBe("시작");
});

it("새 약속만 내고 끊긴 친구를 준비된 것으로 세지 않는다", async () => {
  const room = await openRoom();
  holdsCommit({ a: await room.join("영희", "영희") });
  await room.start();
  await room.end();
  const again = resultOf(room.host.rematch());
  await until(
    () => room.host.gameNo === 2 && recommitted(room.host, 1),
    "철수의 새 약속",
  );
  await drops(room);
  room.clock.advance(31_000);
  expect(await again).toBe("함께할 친구가 없어 게임을 시작하지 못했어요.");
});

it("끊긴 친구와 늦은 친구가 섞이면 누구에게나 맞는 까닭 하나를 말하고, 한 명을 내보내면 남은 친구의 까닭을 말한다", async () => {
  const room = await finished(["영희"]);
  holdsCommit(room);
  await drops(room, "영희", 2);
  const again = resultOf(room.host.rematch());
  await until(() => room.a.gameNo === 2, "철수가 새 게임을 준비함");
  room.clock.advance(31_000);
  expect(await again).toBe("함께할 친구가 없어 게임을 시작하지 못했어요.");
  room.host.kick(2);
  expect(textOf(room)).toBe(NOT_READY);
  room.host.kick(1);
  expect(textOf(room)).toBeNull();
});

/** 둘이 하는 민화투를 마친 뒤 친구가 끊긴 암호화방 */
async function lonely() {
  const room = await ONE_ROUND_MINHWATU.open(1);
  await room.host.start();
  await until(() => room.guests[0]?.match !== null, "첫 화면");
  room.host.abandon();
  await until(() => room.audits.length === 1, "첫 게임 검증");
  room.net.disconnect("g0");
  await until(() => !connected(room, 1), "끊김");
  return room;
}

it("게임을 마친 방장이 새로고침한 뒤에도 끊긴 친구를 나갔다고 하지 않는다", async () => {
  const room = await lonely();
  const host = await room.reloadHost();
  const again = resultOf(host.rematch());
  await until(() => host.gameNo === 2, "준비");
  room.clock.advance(31_000);
  expect(await again).toBe("손님0이 돌아오지 않아 게임을 시작하지 못했어요.");
  expect(host.lobby().seats[1]?.kind).toBe("guest");
});

it("탭을 닫은 친구를 내보내면, 그 친구가 새 탭으로 들어와 함께 시작한다", async () => {
  const room = await lonely();
  room.clock.advance(31_000);
  await resultOf(room.host.rematch());
  room.host.kick(1);
  const tab = new GuestRoom({
    kit: ONE_ROUND_MINHWATU.kit as never,
    transport: room.net.join("new-tab"),
    clock: room.clock as never,
    name: "손님0",
    token: null,
    testRandom: room.random.child("new-tab"),
  });
  room.guests.push(tab);
  await until(
    () => tab.seat === 1 && seat(room)?.connected === true,
    "새 탭이 앉음",
  );
  expect(await resultOf(room.host.rematch())).toBe("시작");
  await until(() => tab.match !== null, "새 탭의 첫 화면");
  tab.leave();
});

it("시작을 알린 뒤 하나뿐인 친구를 내보내면 컴퓨터하고만 시작하지 않는다", async () => {
  const room = await ONE_ROUND_MINHWATU.open(1);
  const { transport } = room.guests[0] as GuestRoom;
  const send = transport.send.bind(transport);
  let asked = false;
  transport.send = (message, to) => {
    if ((message as { t?: string }).t === "reveal") asked = true;
    else send(message, to);
  };
  const starting = resultOf(room.host.start());
  await until(() => asked, "시작을 들음");
  room.host.kick(1);
  expect(await starting).toBe("손님0을 내보내 게임을 시작하지 못했어요.");
  expect(room.host.match).toBeNull();
});
