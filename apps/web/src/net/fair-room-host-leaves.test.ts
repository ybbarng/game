// @vitest-environment node
/**
 * 암호화방: 게임 중간에 방장이 「나가기」로 방을 떠난다(`endRoomSession` → `HostRoom.finish` → `close`). 끝내기를 기록에
 * 남기고 떠나, 참가자는 카드를 다 열지 않은 판을 그만둔 게임으로 보고 정직한 방장을 짚지 않는다. 원카드에서 외침이 줄에 선
 * 채 나가는 것은 onecard/fair-room-reload-audit.test.ts가 본다
 */
import { presetRules } from "@game/mighty-engine";
import {
  minhwatuBeginnerBot,
  minhwatuIntermediateBot,
} from "@game/minhwatu-ai";
import { type MinhwatuView, STANDARD_RULES } from "@game/minhwatu-engine";
import { nyrongppongIntermediateBot } from "@game/nyrongppong-ai";
import { STANDARD_RULES as NYRONGPPONG_RULES } from "@game/nyrongppong-engine";
import { expect, it } from "vitest";

import { setup as setupHearts } from "@/hearts/fair-room-fixture";
import { playHwatu, setupHwatu, until } from "@/hwatu/fair-room-fixture";
import { reloadGuest } from "@/hwatu/nyrongppong-reload-guest-fixture";
import { minhwatuRoomKit } from "@/minhwatu/fair-table";
import { nyrongppongRoomKit } from "@/nyrongppong/fair-table";
import { onlineRules } from "@/nyrongppong/settings";
import { onecardBotFor, toKitBot } from "@/onecard/bots";
import { SHORT_RULES, shortKit } from "@/onecard/short-game-fixture";

import { setup as setupMighty } from "./fair-room-fixture";
import { type AuditResult, GuestRoom } from "./guest-room";
import { HostRoom } from "./host-room";
import { isFairMessage } from "./protocol";

const ROOMS = {
  마이티: () => setupMighty(presetRules("standard2"), 1),
  하트: () => setupHearts(1),
  원카드: () =>
    setupHwatu({
      kit: shortKit,
      rules: SHORT_RULES,
      bot: toKitBot(onecardBotFor(1)),
      botLevel: 1,
      guests: 1,
      HostRoom: HostRoom as never,
      GuestRoom: GuestRoom as never,
    }),
  민화투: openMinhwatu,
};

function openMinhwatu() {
  return setupHwatu({
    kit: minhwatuRoomKit,
    rules: { ...STANDARD_RULES, rounds: 2 },
    bot: minhwatuIntermediateBot,
    botLevel: 1,
    guests: 1,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
  });
}

it.each(Object.entries(ROOMS))(
  "%s: 게임 중간에 나간 방장은 의심받지 않는다",
  async (_, open) => {
    const { host, guests, incidents } = await open();
    const [guest] = guests;
    if (!guest) throw new Error("참가자가 없다");
    const audits: AuditResult[] = [];
    guest.on("audit", (r) => audits.push(r));
    await host.start();
    await until(() => guest.match !== null, "첫 화면");
    await host.finish();
    host.close();
    await until(() => audits.length > 0, "게임 끝 검증");
    expect(audits).toEqual([{ ok: true }]);
    expect(incidents).toEqual([]);
  },
);

it("민화투: 판과 판 사이에 나간 방장은 의심받지 않는다", async () => {
  const { host, guests, incidents, audits } = await openMinhwatu();
  const phase = () =>
    (host.match?.current() as MinhwatuView | undefined)?.phase;
  await host.start();
  await playHwatu({
    host,
    guests,
    bot: minhwatuBeginnerBot,
    incidents,
    done: () => phase() === "roundEnd",
  });
  expect(phase()).toBe("roundEnd");
  await host.finish();
  host.close();
  await until(() => audits.length > 0, "게임 끝 검증");
  expect(audits).toEqual([{ ok: true }]);
  expect(incidents).toEqual([]);
});

it.each(Object.entries(ROOMS))(
  "%s: 참가자 기기가 부정을 찾은 게임은 방장이 나가도 통과로 보지 않는다",
  async (_, open) => {
    const { host, guests } = await open();
    const [guest] = guests;
    if (!guest) throw new Error("참가자가 없다");
    const audits: AuditResult[] = [];
    guest.on("audit", (r) => audits.push(r));
    await host.start();
    await until(() => guest.match !== null, "첫 화면");
    const reason = "보낸 열쇠가 약속과 달라요.";
    guest.fair?.coordinator.incident({ seat: 0, reason });
    await host.finish();
    host.close();
    await until(() => audits.length > 0, "게임 끝 검증");
    expect(audits).toEqual([{ ok: false, reason }]);
  },
);

it("부정을 찾은 참가자가 새로고침한 뒤 방장이 나가도 통과로 보지 않는다", () =>
  leavesAfterIncident());

it("방장이 다른 게임 번호를 말해도 새로고침하기 전에 찾은 부정은 남는다", () =>
  leavesAfterIncident(5));

it("시작할 때 들은 값을 남기지 않던 탭이어도 새로고침하기 전에 찾은 부정은 남는다", () =>
  leavesAfterIncident(5, true));

async function leavesAfterIncident(gameNo?: number, oldTab = false) {
  const room = await setupHwatu({
    kit: nyrongppongRoomKit,
    rules: onlineRules({ ...NYRONGPPONG_RULES, players: 2, rounds: 1 }),
    bot: nyrongppongIntermediateBot,
    botLevel: 1,
    guests: 1,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
  });
  const { host, guests } = room;
  const [guest] = guests;
  if (!guest) throw new Error("참가자가 없다");
  await host.start();
  await until(() => guest.match !== null, "첫 화면");
  const reason = "보낸 열쇠가 약속과 달라요.";
  guest.fair?.coordinator.incident({ seat: 0, reason });
  if (gameNo) saysGameNo(host as never, gameNo);
  if (oldTab) Object.assign(guest, { startFacts: undefined });
  // 몇 번째 게임인지 모르는 탭은 남긴 카드 열쇠를 되살리지 않아 화면을 받지 못한다.
  const { audits } = await reloadGuest(room, guest, (g) =>
    oldTab ? g.fair !== null : g.match !== null,
  );
  await host.finish();
  host.close();
  await until(() => audits.length > 0, "게임 끝 검증");
  expect(audits).toEqual([{ ok: false, reason }]);
}

type Message = { t: string; lobby?: object };

/** 방장이 이제부터 모든 말에 `gameNo`번째 게임이라고 적는다 */
function saysGameNo(
  { transport }: { transport: { send(m: Message, to?: string): void } },
  gameNo: number,
) {
  const send = transport.send.bind(transport);
  transport.send = (m, to) =>
    send(
      {
        ...m,
        ...(m.t === "welcome" || "gameNo" in m ? { gameNo } : {}),
        ...(m.lobby ? { lobby: { ...m.lobby, gameNo } } : {}),
        ...(isFairMessage(m as never) ? { g: gameNo } : {}),
      } as Message,
      to,
    );
}
