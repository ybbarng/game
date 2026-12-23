// @vitest-environment node
import { ManualClock } from "@game/fair-play";
import { type OnecardView, STANDARD_ONECARD_RULES } from "@game/onecard-engine";
import { expect, it } from "vitest";

import { RACE_GATHER } from "@/net/claim-race";
import { closeWhenDone } from "@/net/close-when-done";
import { type AuditResult, GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import { memoryHostStore } from "@/net/host-store";
import { reloadTab } from "@/net/reload-tab";
import { roomRandom } from "@/net/room-random-fixture";
import { MemoryNetwork } from "@/net/transport";

import { onecardKit } from "./kit";

/**
 * 판 끝 검증은 발표의 판 번호가 게임의 마지막 판보다 크면 방장을 짚는다. 방장이 새로고침해 이어 두거나 한 판 더를 해도
 * 정직한 방장의 판 번호는 그 게임의 마지막 판을 넘지 않는다
 */

const random = roomRandom("onecard-last-board");

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

async function until(condition: () => boolean, what: string): Promise<void> {
  const start = Date.now();
  while (!condition()) {
    if (Date.now() - start > 10_000)
      throw new Error(`기다리다 시간이 지났다: ${what}`);
    await flush();
  }
}

const clock = new ManualClock();
const options = {
  kit: onecardKit,
  clock,
  hostName: "방장",
  rules: {
    ...STANDARD_ONECARD_RULES,
    players: 2,
    handSize: 5 as const,
    endOnFirst: true,
  },
  revealTimeoutMs: 600_000,
  standInDelayMs: 600_000,
  testRandom: random.host,
};

it("정직한 방장: 새로고침해 이어 두고 한 판 더를 해도, 마지막 판에 발표한 외침이 판 끝 검증을 통과한다", async () => {
  const net = new MemoryNetwork();
  const store = memoryHostStore();
  const tab = reloadTab(store);
  const first = new HostRoom({
    ...options,
    transport: net.join("host"),
    store: tab.store,
  });
  const guest = new GuestRoom({
    kit: onecardKit,
    transport: net.join("g"),
    clock,
    name: "영희",
    token: null,
    testRandom: random.guest(0),
  });
  await until(() => guest.seat !== null, "입장");
  const audits: AuditResult[] = [];
  const troubles: string[] = [];
  const boards: number[] = [];
  guest.on("audit", (r) => audits.push(r));
  guest.on("incident", (n) => troubles.push(n.reason));
  guest.claims?.onResolved((r) => boards.push(r.at));

  type Host = typeof first;
  /** 차례인 사람이 카드를 하나 먹어 판이 하나 넘어간다 */
  const move = async (host: Host) => {
    const view = () => host.match?.current() as OnecardView;
    const before = view().turnNo;
    const mover = view().decision === "turn" ? host.match : guest.match;
    expect(mover?.submit({ type: "draw" }).ok).toBe(true);
    await until(
      () =>
        view().turnNo > before &&
        guest.match?.current().turnNo === view().turnNo,
      "다음 판",
    );
  };
  /** 영희가 외치고 발표를 받은 바로 그 판에서 방장이 게임을 끝낸다 */
  const shoutAndEnd = async (host: Host) => {
    const heard = boards.length;
    const last = host.match?.rawState().turnNo;
    guest.claims?.claim({});
    await flush();
    clock.advance(RACE_GATHER.maxMs + 1);
    await until(() => boards.length > heard, "발표");
    expect(boards.at(-1)).toBe(last);
    const done = audits.length;
    host.match?.submit({ type: "retire" });
    await until(() => audits.length > done, "판 끝 검증");
  };

  await first.start();
  await until(() => guest.match !== null, "시작");
  await move(first);
  await move(first);
  await flush();

  net.disconnect("host");
  tab.reload(first);
  const restore = store.load();
  if (!restore) throw new Error("남긴 방이 없다");
  const second = new HostRoom({
    ...options,
    transport: net.join("host-2"),
    store: reloadTab(store).store,
    restore,
  });
  closeWhenDone(second, [guest]);
  await until(() => second.lobby().seats[1]?.connected === true, "다시 이어짐");
  await flush();
  await move(second);
  await shoutAndEnd(second);

  await second.rematch();
  await until(() => guest.match !== null, "한 판 더");
  await move(second);
  await shoutAndEnd(second);

  expect(audits).toEqual([{ ok: true }, { ok: true }]);
  expect(troubles).toEqual([]);
});
