// @vitest-environment node
/** 게임이 끝날 때와 한 판 더를 준비할 때, 연결은 살아 있는데 방장이 보낸 것이 닿지 못하고 사라졌다 */
import { ManualClock } from "@game/fair-play";
import { yutBotFor } from "@game/yut-ai";
import { STANDARD_RULES } from "@game/yut-engine";
import { describe, expect, it } from "vitest";

import { yutKit } from "@/yut/kit";

import { closeWhenDone } from "./close-when-done";
import { type AuditResult, GuestRoom } from "./guest-room";
import { HostRoom } from "./host-room";
import { memoryHostStore } from "./host-store";
import { reloadTab } from "./reload-tab";
import { roomRandom } from "./room-random-fixture";
import { CUT_GAP_MS } from "./room-transport";
import { recommitted, startRematch } from "./start-rematch-fixture";
import { WireNetwork } from "./wire-network";

const random = roomRandom("send-failed-end");
const bot = yutBotFor(0);

async function until(condition: () => boolean, what: string): Promise<void> {
  const start = Date.now();
  while (!condition()) {
    if (Date.now() - start > 10_000)
      throw new Error(`기다리다 시간이 지났다: ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

/**
 * 시작한 윷놀이 방. 첫째 참가자가 본 검증 결과와 「방장이 나갔다」를 모은다. 둘째 참가자는 연결이 멀쩡해 한 판 더를 함께한다
 */
async function playing() {
  const net = new WireNetwork();
  const clock = new ManualClock();
  const store = memoryHostStore();
  const tab = reloadTab(store);
  const options = {
    kit: yutKit,
    clock,
    hostName: "방장",
    rules: { ...STANDARD_RULES, players: 3 as const },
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
  const enter = (id: string, name: string, index: number) =>
    new GuestRoom({
      kit: yutKit,
      transport: net.join(id),
      clock,
      name,
      token: null,
      testRandom: random.guest(index),
    });
  const guest = enter("g", "손님", 0);
  const audits: AuditResult[] = [];
  guest.on("audit", (r) => audits.push(r));
  let hostLeft = 0;
  guest.on("hostLeft", () => hostLeft++);
  await until(() => guest.seat !== null, "자리");
  const friend = enter("friend", "친구", 1);
  closeWhenDone(host, [guest, friend]);
  await until(() => friend.seat !== null, "친구 자리");
  await host.start();
  await until(() => guest.match !== null && friend.match !== null, "대국");
  /** 한 판 더에서 친구의 새 약속까지 받고, 첫째 참가자를 기다리는 30초가 지난다 */
  const waitOver = async () => {
    await until(() => recommitted(host, 2), "친구의 새 약속");
    clock.advance(30_001);
  };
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
    waitOver,
    reload,
    hostLeft: () => hostLeft,
  };
}

describe("게임이 끝날 때", () => {
  it("판 끝 기록이 사라져도 다시 이어 받아 검증하고, 그 뒤 방장이 나가도 의심하지 않는다", async () => {
    const t = await playing();
    t.lose("audit");
    t.host.abandon();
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
    t.host.abandon();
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
    t.host.abandon();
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
  t.host.onReport((r) => {
    if (r.seat === 1) reports.push(r.ok);
  });
  t.net.failWhen<{ t?: string }>(
    (m, to) => to === "host" && m.t === "auditReport" && t.net.failed === 0,
  );
  t.host.abandon();
  await until(() => reports.length > 0, "검증 결과");
  expect(t.net.cuts).toBe(1);

  let heard = 0;
  t.host.transport.onMessage((m) => {
    const report = m as { t?: string; seat?: number };
    if (report.t === "auditReport" && report.seat === 1) heard++;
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
      t.host.abandon();
      await until(() => t.host.isOver(), "게임 끝");
      await t.host.rematch();
      await until(
        () => t.guest.gameNo === 2 && t.guest.match !== null,
        "새 게임",
      );

      expect(t.net.cuts).toBe(1);
      expect(t.audits).toEqual([{ ok: true }]);
      expect(t.host.lobby().seats[1]?.kind).not.toBe("bot");
      t.host.abandon();
      await until(() => t.audits.length > 1, "새 게임 검증");
      expect(t.audits).toEqual([{ ok: true }, { ok: true }]);
    },
  );

  it("끊긴 참가자가 돌아오기 전에 눌러도, 돌아오면 같은 자리에서 새 게임을 한다", async () => {
    const t = await playing();
    t.host.abandon();
    await until(() => t.audits.length > 0, "판 끝 검증");
    t.net.disconnect("g");
    await until(
      () => t.host.lobby().seats[1]?.connected === false,
      "참가자가 끊김",
    );
    const { next } = await startRematch(t.host);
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
    t.host.abandon();
    await until(() => t.audits.length > 0, "판 끝 검증");
    t.guest.leave();
    await until(
      () => t.host.lobby().seats[1]?.connected === false,
      "참가자가 나감",
    );
    await t.host.rematch();
    expect(t.host.lobby().seats[1]?.kind).toBe("bot");
  });

  /** 판 끝 기록이 막힌 채 방장이 한 판 더를 눌렀다. 참가자가 겪은 일을 차례대로 모은다 */
  async function stuckAudit() {
    const t = await playing();
    const seen: unknown[] = [];
    t.guest.on("audit", (r) => seen.push(r));
    t.guest.on("rematch", (gameNo) => seen.push(`${gameNo}번째 게임 준비`));
    t.guest.on("full", () => seen.push("새 게임이 먼저 시작됐다"));
    const held = t.net.holdBig<{ t?: string }>(
      (m, to) => to === "g" && m.t === "audit",
    );
    t.host.abandon();
    await until(() => held.count() > 0, "기록이 막힘");
    const { next } = await startRematch(t.host);
    return { ...t, seen, held, next };
  }

  it("이어져 있어도 30초 안에 새 약속을 내지 못하면 두고 시작하고, 막힌 기록이 사라지면 다시 이어 앞 게임을 검증한다", async () => {
    const t = await stuckAudit();
    await t.waitOver();
    await t.next;
    expect(t.host.lobby().seats[1]?.kind).toBe("bot");
    expect(t.seen).toEqual([]);

    t.held.fail();
    await until(() => t.seen.length > 1, "앞 게임의 끝");
    expect(t.net.cuts).toBe(1);
    expect(t.seen).toEqual([{ ok: true }, "새 게임이 먼저 시작됐다"]);

    // 그 뒤에 방장이 나가도 기록을 숨긴 것으로 보지 않는다
    t.host.close();
    await until(() => t.hostLeft() > 0, "방장이 나감");
    expect(t.audits).toEqual([{ ok: true }]);
  });

  it("두고 시작한 뒤 막힌 기록이 늦게라도 닿으면, 이어진 채로 앞 게임을 검증하고 새 게임이 시작된 것을 안다", async () => {
    const t = await stuckAudit();
    await t.waitOver();
    await t.next;
    t.held.release();
    await until(() => t.seen.length > 2, "앞 게임의 끝");
    expect(t.net.cuts).toBe(0);
    expect(t.seen).toEqual([
      { ok: true },
      "2번째 게임 준비",
      "새 게임이 먼저 시작됐다",
    ]);

    // 다시 끊겼다 이어져도 자리가 없다는 것을 안다. 앞 게임의 끝은 또 보내지 않는다
    let dropped = false;
    t.guest.on("connection", () => {
      dropped = true;
    });
    t.net.disconnect("g");
    await until(() => dropped, "끊김");
    t.net.reconnect("g");
    await until(() => t.seen.length > 3, "방장의 답");
    expect(t.seen[3]).toBe("새 게임이 먼저 시작됐다");
    expect(t.audits).toEqual([{ ok: true }]);
  });

  it("판 끝 기록부터 새 게임이 시작됐다는 말까지 죽은 연결로 조용히 사라져도, 돌아오면 앞 게임을 검증한다", async () => {
    const t = await playing();
    const seen: unknown[] = [];
    t.guest.on("audit", (r) => seen.push(r));
    t.guest.on("full", () => seen.push("새 게임이 먼저 시작됐다"));
    // 방장은 다 보낸 줄 안다. 친구에게는 모두 닿는다
    const { transport } = t.host;
    const send = transport.send.bind(transport);
    let dead = true;
    transport.send = (message, to) => {
      if (!dead) send(message, to);
      else if (to !== "g") send(message, "friend");
    };
    t.host.abandon();
    await until(() => t.host.isOver(), "게임 끝");
    const { next } = await startRematch(t.host);
    await t.waitOver();
    await next;
    expect(t.host.lobby().seats[1]?.kind).toBe("bot");
    expect(seen).toEqual([]);

    let dropped = false;
    t.guest.on("connection", () => {
      dropped = true;
    });
    t.net.disconnect("g");
    await until(() => dropped, "끊김");
    dead = false;
    t.net.reconnect("g");
    await until(() => seen.includes("새 게임이 먼저 시작됐다"), "방장의 답");
    expect(seen).toEqual([{ ok: true }, "새 게임이 먼저 시작됐다"]);

    t.host.close();
    await until(() => t.hostLeft() > 0, "방장이 나감");
    expect(t.audits).toEqual([{ ok: true }]);
  });

  it("두고 시작한 방장이 새로고침해도, 돌아온 참가자는 앞 게임을 검증한다", async () => {
    const t = await stuckAudit();
    await t.waitOver();
    await t.next;
    const back = t.reload();
    t.held.release();
    await until(() => t.seen.length > 1, "앞 게임의 끝");
    expect(t.seen).toEqual([{ ok: true }, "새 게임이 먼저 시작됐다"]);
    expect(back.lobby().seats[1]?.kind).toBe("bot");
  });

  it("준비하는 중에 방장이 새로고침해도 앞 게임에 남은 참가자는 앞 게임을 검증하고 새 게임을 한다", async () => {
    const t = await stuckAudit();
    const back = t.reload();
    t.held.release();
    await until(
      () => back.lobby().seats.every((s) => s.connected),
      "모두 돌아옴",
    );
    await back.start();
    await until(
      () => t.guest.gameNo === 2 && t.guest.match !== null,
      "새 게임",
    );
    expect(t.seen).toEqual([{ ok: true }, "2번째 게임 준비"]);
    back.abandon();
    await until(() => t.audits.length > 1, "새 게임 검증");
    expect(t.audits).toEqual([{ ok: true }, { ok: true }]);
  });
});
