// @vitest-environment node
/** 마이티 암호화방: 정직한 방장은 새로고침하고 돌아온 뒤에만 스스로 멈춘다. 새로고침한 적 없는 방장은 제 열쇠를 낸다 */
import { UNDONE_DIFFERS } from "@game/fair-play";
import { describe, expect, it } from "vitest";

import { playUntil, settleDevices, until } from "./fair-room-fixture";
import {
  atLastTurn,
  auditsOf,
  TRICK_TABLES,
  type TrickTable,
  verdictIn,
} from "./trick-room-fixture";
import { hidesHostKeys, saysStopped } from "./unopened-round-fixture";

type LastTurn = Awaited<ReturnType<typeof atLastTurn>>;

/** 연결만 끊겼다 같은 연결로 이어진다 */
async function dropsLink({ net, host, first }: LastTurn): Promise<void> {
  const links: string[] = [];
  first.on("connection", (state) => links.push(state));
  net.disconnect("host");
  await until(() => links.length > 0);
  net.reconnect("host");
  await until(() => links.at(-1) === "connected");
  await settleDevices(host, [first]);
}

const playsOn = ({ host, first }: LastTurn) =>
  playUntil(host, [first], () => host.match?.current().phase === "roundEnd");

describe("새로고침한 적 없는 방장이 열쇠를 내지 않으면 짚는다", () => {
  it.each<{
    what: string;
    before?: typeof dropsLink;
    after?: typeof playsOn;
  }>([
    { what: "멈췄다고 알리고 판을 끝까지 쳤다", after: playsOn },
    { what: "연결만 끊겼다 이어진 뒤 멈췄다고 알렸다", before: dropsLink },
  ])("$what", async ({ before, after }) => {
    const room = await atLastTurn(
      TRICK_TABLES[0] as TrickTable,
      ({ host }) => hidesHostKeys(host as never),
      1,
    );
    await before?.(room);
    const audits = auditsOf(room.first);
    let heard = false;
    room.first.on("incident", () => {
      heard = true;
    });
    saysStopped(room.host as never, UNDONE_DIFFERS);
    await until(() => heard);
    await after?.(room);
    room.host.abandon();
    expect(await verdictIn(room, audits)).toEqual([
      { ok: false, reason: "방장 기기가 카드를 열어 주지 않았어요." },
    ]);
  });
});
