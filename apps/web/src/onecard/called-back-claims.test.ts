// @vitest-environment node
/**
 * 자리를 잃은 친구는 이어진 채 남의 게임에서 난 외침 발표를 듣는다. 다음 게임에 다시 앉으면 그 게임의 외침만으로 확인해,
 * 정직한 방장을 짚지 않는다
 */
import { ManualClock } from "@game/fair-play";
import { type OnecardView, STANDARD_ONECARD_RULES } from "@game/onecard-engine";
import { expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";
import { RACE_GATHER } from "@/net/claim-race";
import { closeWhenDone } from "@/net/close-when-done";
import { holdReveal, hostSeesAnswer, resultOf } from "@/net/fold-start-fixture";
import { type AuditResult, GuestRoom, START_UNHEARD } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import { roomRandom } from "@/net/room-random-fixture";
import { MemoryNetwork, type Transport } from "@/net/transport";

import { onecardBotFor, toKitBot } from "./bots";
import { onecardKit } from "./kit";

async function openTable() {
  const random = roomRandom("called-back-claims");
  const net = new MemoryNetwork();
  const clock = new ManualClock();
  const host = new HostRoom({
    kit: onecardKit,
    clock,
    hostName: "방장",
    rules: {
      ...STANDARD_ONECARD_RULES,
      players: 3,
      handSize: 5,
      endOnFirst: true,
    },
    bot: toKitBot(onecardBotFor(1)),
    botLevel: 1,
    standInDelayMs: 600_000,
    testRandom: random.host,
    transport: net.join("host"),
  });
  const troubles: string[] = [];
  const sit = async (id: string, name: string, nth: number) => {
    const guest = new GuestRoom({
      kit: onecardKit,
      transport: net.join(id),
      clock,
      name,
      token: null,
      testRandom: random.guest(nth),
    });
    guest.on("incident", (notice) => troubles.push(notice.reason));
    const audits: AuditResult[] = [];
    guest.on("audit", (result) => audits.push(result));
    await until(() => guest.seat !== null, "입장");
    return { guest, audits };
  };
  const { guest: stays, audits } = await sit("a", "철수", 0);
  const late = await sit("b", "영희", 1);
  closeWhenDone(host, [stays, late.guest]);

  /** 방장이 카드를 먹어 판이 넘어간 뒤 철수가 외치고, 방장이 게임을 끝낸다 */
  const play = async () => {
    const view = () => host.match?.current() as OnecardView;
    await until(() => stays.match != null, "첫 화면");
    const seated = [host, stays, late.guest];
    const turnOf = ({ match }: (typeof seated)[number]) =>
      match?.current().turnNo;
    while (view().turnNo < 5) {
      const before = view().turnNo;
      // 자리를 잃은 친구의 화면은 앞 게임에 멈춰 있다
      const mover = seated.find(
        (one) =>
          turnOf(one) === before && one.match?.current().decision === "turn",
      );
      if (mover) expect(mover.match?.submit({ type: "draw" }).ok).toBe(true);
      await until(() => {
        clock.advance(100);
        return view().turnNo > before && turnOf(stays) === view().turnNo;
      }, "다음 판");
    }
    let heard = 0;
    stays.claims?.onResolved(() => heard++);
    stays.claims?.claim({});
    await until(() => {
      clock.advance(RACE_GATHER.maxMs);
      return heard > 0;
    }, "발표");
    const done = audits.length;
    host.match?.submit({ type: "retire" });
    await until(() => audits.length > done, "판 끝 검증");
  };
  return { net, clock, host, stays, late, audits, troubles, play };
}

/** 이 참가자가 내는 새 약속이 방장에게 닿지 않는다. `stop`을 부르면 그 뒤에 내는 것은 닿는다 */
function holdRecommit({ transport }: { transport: Transport }) {
  const send = transport.send.bind(transport);
  let sent = false;
  transport.send = (message, to) => {
    if ((message as { t?: string }).t === "recommit") sent = true;
    else send(message, to);
  };
  return {
    sent: () => sent,
    stop: () => {
      transport.send = send;
    },
  };
}

it("첫 게임에 늦어 자리를 잃은 친구", async () => {
  const table = await openTable();
  const { host, clock, late, troubles, play } = table;
  let full = 0;
  late.guest.on("full", () => full++);
  const reveal = holdReveal(late.guest);
  const starting = resultOf(host.start());
  await until(reveal.sent, "비밀 값");
  await hostSeesAnswer(table, 1);
  clock.advance(9_000);
  expect(await starting).toBe("시작");
  await until(() => full === 1, "자리 없음");
  reveal.send();
  await play();

  expect(await resultOf(host.rematch())).toBe("시작");
  await until(() => late.guest.match !== null, "다시 앉음");
  await play();
  await until(() => late.audits.length > 0, "검증");
  expect(late.audits).toEqual([{ ok: true, unchecked: START_UNHEARD }]);
  expect(troubles).toEqual([]);
});

it("한 판 더에 늦어 자리를 잃은 친구", async () => {
  const { clock, host, stays, late, troubles, play } = await openTable();
  expect(await resultOf(host.start())).toBe("시작");
  await until(() => late.guest.match !== null, "첫 화면");
  await play();
  await until(() => late.audits.length === 1, "첫 게임 검증");
  // 이어진 채 앞 게임을 확인했지만 새 약속이 제때 닿지 않는다
  let full = 0;
  late.guest.on("full", () => full++);
  const recommit = holdRecommit(late.guest);
  const again = resultOf(host.rematch());
  await until(() => stays.gameNo === 2 && recommit.sent(), "한 판 더");
  clock.advance(31_000);
  expect(await again).toBe("시작");
  recommit.stop();
  await until(() => full === 1, "자리 없음");
  await play();

  expect(await resultOf(host.rematch())).toBe("시작");
  await until(
    () => late.guest.gameNo === 3 && late.guest.match !== null,
    "다시 앉음",
  );
  await play();
  await until(() => late.audits.length === 2, "검증");
  expect(late.audits).toEqual([{ ok: true }, { ok: true }]);
  expect(troubles).toEqual([]);
});
