// @vitest-environment node
/** 게임이 끝날 때와 한 판 더를 준비할 때, 연결은 살아 있는데 방장이 보낸 것이 닿지 못하고 사라졌다 */
import { ManualClock } from "@game/fair-play";
import { omokBotFor } from "@game/omok-ai";
import { STANDARD_RULES } from "@game/omok-engine";
import { describe, expect, it } from "vitest";

import { omokKit } from "@/omok/kit";

import { closeWhenDone } from "./close-when-done";
import { type AuditResult, GuestRoom } from "./guest-room";
import { HostRoom } from "./host-room";
import { memoryHostStore } from "./host-store";
import { reloadTab } from "./reload-tab";
import { roomRandom } from "./room-random-fixture";
import { CUT_GAP_MS } from "./room-transport";
import { WireNetwork } from "./wire-network";

const random = roomRandom("send-failed-end");
const bot = omokBotFor(0);

async function until(condition: () => boolean, what: string): Promise<void> {
  const start = Date.now();
  while (!condition()) {
    if (Date.now() - start > 10_000)
      throw new Error(`기다리다 시간이 지났다: ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

/** 시작한 오목 방. 참가자가 본 검증 결과와 「방장이 나갔다」를 모은다 */
async function playing() {
  const net = new WireNetwork();
  const clock = new ManualClock();
  const store = memoryHostStore();
  const tab = reloadTab(store);
  const options = {
    kit: omokKit,
    clock,
    hostName: "방장",
    rules: STANDARD_RULES,
    revealTimeoutMs: 500,
    bot,
    botLevel: 0,
    testRandom: random.host,
  };
  const host = new HostRoom({
    ...options,
    transport: net.join("host"),
    store: tab.store,
  });
  const guest = new GuestRoom({
    kit: omokKit,
    transport: net.join("g"),
    clock,
    name: "손님",
    token: null,
    testRandom: random.guest(0),
  });
  closeWhenDone(host, [guest]);
  const audits: AuditResult[] = [];
  guest.on("audit", (r) => audits.push(r));
  let hostLeft = 0;
  guest.on("hostLeft", () => hostLeft++);
  await until(() => guest.seat !== null, "자리");
  await host.start();
  await until(() => guest.match !== null, "대국");
  /** 방장에게서 가는 이 종류의 메시지가 `times`번 사라진다 */
  const lose = (kind: string, times = 1) => {
    let left = times;
    net.failWhen<{ t?: string }>((m, to) => {
      if (to !== "g" || m.t !== kind || left === 0) return false;
      left--;
      return true;
    });
  };
  /** 새로고침한 방장 */
  const reload = () => {
    net.disconnect("host");
    tab.reload(host);
    const restore = store.load();
    if (!restore) throw new Error("남긴 방이 없다");
    const back = new HostRoom({
      ...options,
      transport: net.join("host-2"),
      store: reloadTab(store).store,
      restore,
    });
    closeWhenDone(back);
    return back;
  };
  return {
    net,
    clock,
    host,
    guest,
    audits,
    lose,
    reload,
    hostLeft: () => hostLeft,
  };
}

describe("게임이 끝날 때", () => {
  it("판 끝 기록이 사라져도 다시 이어 받아 검증하고, 그 뒤 방장이 나가도 의심하지 않는다", async () => {
    const t = await playing();
    t.lose("audit");
    t.host.match?.submit({ type: "resign" });
    await until(() => t.audits.length > 0, "판 끝 검증");
    expect(t.net.cuts).toBe(1);

    t.host.close();
    await until(() => t.hostLeft() > 0, "방장이 나감");
    expect(t.audits).toEqual([{ ok: true }]);
  });

  it("기록이 사라진 채 방장이 새로고침해도 다시 받아 검증한다", async () => {
    const t = await playing();
    // 다시 보낸 것까지 모두 사라진다
    t.lose("audit", Number.POSITIVE_INFINITY);
    t.host.match?.submit({ type: "resign" });
    await until(() => t.net.failed > 0, "기록이 사라짐");
    expect(t.audits).toEqual([]);
    t.net.failWhen(null);
    t.reload();
    await until(() => t.audits.length > 0, "판 끝 검증");
    expect(t.audits).toEqual([{ ok: true }]);
  });

  it("여러 번 닫혀도 참가자는 방장이 나갔다고 보지 않고, 보낼 수 있게 되면 이어진다", async () => {
    const t = await playing();
    t.lose("audit", 10);
    t.host.match?.submit({ type: "resign" });
    // 처음에는 바로 닫고 이어, 둘째까지 곧바로 사라진다. 모두 90초로 참가자가 방장을 기다리는 60초보다 길다
    for (let nth = 2; nth <= 10; nth++) {
      await until(() => t.net.failed === nth, `${nth}번째로 사라짐`);
      expect(t.audits).toEqual([]);
      t.clock.advance(CUT_GAP_MS);
      t.net.clock.advance(CUT_GAP_MS);
    }
    await until(() => t.audits.length > 0, "판 끝 검증");
    expect(t.audits).toEqual([{ ok: true }]);
    expect(t.hostLeft()).toBe(0);
  });
});

it("참가자의 검증 결과가 방장에게 닿지 못하면 다시 이어 보내고, 또 끊겨도 방장은 한 번만 듣는다", async () => {
  const t = await playing();
  const reports: boolean[] = [];
  t.host.onReport((r) => reports.push(r.ok));
  t.net.failWhen<{ t?: string }>(
    (m, to) => to === "host" && m.t === "auditReport" && t.net.failed === 0,
  );
  t.host.match?.submit({ type: "resign" });
  await until(() => reports.length > 0, "검증 결과");
  expect(t.net.cuts).toBe(1);

  let heard = 0;
  t.host.transport.onMessage((m) => {
    if ((m as { t?: string }).t === "auditReport") heard++;
  });
  t.net.disconnect("g");
  await until(
    () => t.host.lobby().seats[1]?.connected === false,
    "참가자가 끊김",
  );
  t.net.reconnect("g");
  await until(() => heard > 0, "다시 보낸 결과");
  expect(reports).toEqual([true]);
});

describe("한 판 더를 준비할 때", () => {
  it.each([
    ["새 게임을 알리는 말이", "rematch"],
    ["앞 게임의 기록이", "audit"],
  ])(
    "%s 사라져도 앞 게임을 검증하고 같은 자리에서 새 게임을 한다",
    async (_name, kind) => {
      const t = await playing();
      t.lose(kind);
      t.host.match?.submit({ type: "resign" });
      await until(() => t.host.isOver(), "게임 끝");
      await t.host.rematch();
      await until(
        () => t.guest.gameNo === 2 && t.guest.match !== null,
        "새 게임",
      );

      expect(t.net.cuts).toBe(1);
      expect(t.audits).toEqual([{ ok: true }]);
      expect(t.host.lobby().seats[1]?.kind).not.toBe("bot");
      t.host.match?.submit({ type: "resign" });
      await until(() => t.audits.length > 1, "새 게임 검증");
      expect(t.audits).toEqual([{ ok: true }, { ok: true }]);
    },
  );

  it("끊긴 참가자가 돌아오기 전에 눌러도, 돌아오면 같은 자리에서 새 게임을 한다", async () => {
    const t = await playing();
    t.host.match?.submit({ type: "resign" });
    await until(() => t.audits.length > 0, "판 끝 검증");
    t.net.disconnect("g");
    await until(
      () => t.host.lobby().seats[1]?.connected === false,
      "참가자가 끊김",
    );
    const next = t.host.rematch();
    await until(() => t.host.match === null, "준비");
    t.net.reconnect("g");
    await next;
    await until(
      () => t.guest.gameNo === 2 && t.guest.match !== null,
      "새 게임",
    );
    expect(t.audits).toEqual([{ ok: true }]);
  });

  it("스스로 나간 사람은 기다리지 않고 컴퓨터가 앉는다", async () => {
    const t = await playing();
    t.host.match?.submit({ type: "resign" });
    await until(() => t.audits.length > 0, "판 끝 검증");
    t.guest.leave();
    await until(
      () => t.host.lobby().seats[1]?.connected === false,
      "참가자가 나감",
    );
    await t.host.rematch();
    expect(t.host.lobby().seats[1]?.kind).toBe("bot");
  });
});
