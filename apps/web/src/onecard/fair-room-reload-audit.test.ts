// @vitest-environment node
/**
 * 원카드 암호화방: 발표한 외침이 마지막 카드 뒤에 서서 아직 기록에 들어가지 못했다. 그때 방장이 게임을 끝내거나
 * 새로고침해도 외침은 기록에 남고, 참가자는 판 끝 기록을 한 번만 받아 검증을 통과한다. 아무도 의심받지 않는다
 */
import { describe, expect, it } from "vitest";

import {
  type AnyGuest,
  type AnyHost,
  hwatuHostOptions,
  setupHwatu,
  until,
} from "@/hwatu/fair-room-fixture";
import { RACE_GATHER } from "@/net/claim-race";
import { closeWhenDone } from "@/net/close-when-done";
import { SENT_MISMATCH } from "@/net/fair-verify";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import { FALSE_REJECTION } from "@/net/rejection";
import { reloadTab } from "@/net/reload-tab";
import type { Transport } from "@/net/transport";
import {
  delaysOpeningKeys,
  losesUntilBack,
} from "@/net/unopened-round-fixture";

import { onecardBotFor, toKitBot } from "./bots";
import { playToEnd, SHORT_RULES, shortKit } from "./short-game-fixture";

const options = {
  kit: shortKit,
  rules: SHORT_RULES,
  bot: toKitBot(onecardBotFor(1)),
  botLevel: 1,
};

/**
 * 방장의 거절이 늦게 닿는다. `count`는 붙잡아 둔 수, `release`를 부르면 그때 닿는다. `lie`는 고친 방장이 거절에 덮어쓰는 값
 */
function holdsRejections(
  host: AnyHost,
  lie: { at?: number; why?: undefined } = {},
) {
  const { transport } = host as unknown as { transport: Transport };
  const send = transport.send.bind(transport);
  const held: (() => void)[] = [];
  transport.send = (message, to, onLost) => {
    if ((message as { t?: unknown }).t === "rejected")
      held.push(() => send({ ...(message as object), ...lie }, to, onLost));
    else send(message, to, onLost);
  };
  return {
    count: () => held.length,
    release: () => {
      for (const go of held.splice(0)) go();
    },
  };
}

/** 참가자가 기록을 한 번 보고 제 카드의 답을 기다릴 때까지 */
function waitsForAnswer(guest: AnyGuest): Promise<void> {
  const { answerWaits } = guest as unknown as { answerWaits: Set<unknown> };
  return until(() => answerWaits.size > 0, "답 기다림");
}

/**
 * 외침이 발표됐지만 카드 열쇠를 기다리는 준비 줄에 막힌 방. `last`면 참가자가 낸 마지막 카드 뒤에, `middle`이면 게임
 * 중간에 처음으로 참가자의 열쇠가 필요한 행동 뒤에 섰다
 */
async function stuckShout(when: "last" | "middle" = "last") {
  const t = await setupHwatu({
    ...options,
    guests: 1,
    hostStore: true,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
  });
  const { host, clock, net, audits, incidents } = t;
  const guest = t.guests[0] as AnyGuest;
  const last = when === "last" ? delaysOpeningKeys(guest) : null;
  await host.start();
  await until(() => guest.match !== null && guest.claims !== null, "첫 화면");
  const keys = last ?? losesUntilBack(guest, (m) => m.k === "keys");
  let reloaded = false;
  const playing = playToEnd(host, guest, incidents, undefined, () => reloaded);
  await until(() => keys.count() > 0, "막힌 열쇠");
  let announced = 0;
  guest.claims?.onResolved(() => announced++);
  expect(guest.claims?.claim({})).not.toBeNull();
  await until(() => {
    if (announced > 0) return true;
    clock.advance(RACE_GATHER.maxMs);
    return false;
  }, "발표");
  return {
    host,
    audits,
    incidents,
    /** 방장이 새로고침한다. `tamper`는 고친 방장이 제 탭의 저장본을 바꾸는 것 */
    async reload(
      tamper?: (resume: { waiting?: unknown[] }) => void,
    ): Promise<AnyHost> {
      net.disconnect("host");
      reloaded = true;
      if (!t.store || !t.tab) throw new Error("방장 저장소가 없다");
      t.tab.reload(host);
      const restore = t.store.load();
      if (!restore?.saved.match) throw new Error("남긴 방이 없다");
      tamper?.(restore.saved.match.resume as { waiting?: unknown[] });
      const second = new HostRoom({
        transport: net.join("host-2"),
        ...hwatuHostOptions({
          ...options,
          clock,
          store: reloadTab(t.store).store,
          random: t.random.child("reloaded"),
        }),
        restore,
      } as never) as AnyHost;
      closeWhenDone(second);
      second.onIncident((n) => incidents.push(n));
      await until(
        () => second.lobby().seats[guest.seat ?? -1]?.connected === true,
        "다시 이음",
      );
      return second;
    },
    guest,
    async verified() {
      await until(() => {
        if (audits.length > 0) return true;
        clock.advance(500);
        return false;
      }, "게임 끝 검증");
      // 두던 진행이 끝나지 않은 채 다음 시험으로 새지 않게 한다
      await playing;
    },
  };
}

const quits = (host: AnyHost) => host.abandon();
const leaves = (host: AnyHost) =>
  void Promise.resolve(host.finish()).then(() => host.close());

it.each([
  ["마지막 카드 뒤에", "게임을 끝내면", "last", quits],
  ["마지막 카드 뒤에", "방을 나가면", "last", leaves],
  ["게임 중간에", "게임을 끝내면", "middle", quits],
  ["게임 중간에", "방을 나가면", "middle", leaves],
] as const)(
  "%s 줄에 선 외침도 방장이 %s 기록에 남아 검증을 통과하고, 참가자는 게임 끝을 한 번 본다",
  async (_when, _how, when, stop) => {
    const r = await stuckShout(when);
    const ended: boolean[] = [];
    r.guest.match?.subscribe(({ events }) => {
      for (const e of events as { type: string; retired?: boolean }[])
        if (e.type === "ended") ended.push(e.retired === true);
    });
    stop(r.host);
    await r.verified();
    expect(r.audits).toEqual([{ ok: true }]);
    expect(r.incidents).toEqual([]);
    // 끝내기와 외침으로 끝 화면이 두 번 와도, 연출과 내 기록이 보는 끝 사건은 한 번이다
    expect(ended).toEqual([true]);
    expect(r.guest.match?.current()).toMatchObject({
      phase: "over",
      retired: true,
    });
  },
);

it("외침이 줄에 선 채 새로고침한 방장이 게임을 끝내도 검증을 통과한다", async () => {
  const r = await stuckShout();
  const second = await r.reload();
  second.abandon();
  await r.verified();
  expect(r.audits).toEqual([{ ok: true }]);
  expect(r.incidents).toEqual([]);
});

it("버린 카드의 거절이 판 끝 기록보다 늦게 닿아도 외침이 든 기록을 다시 보고 통과한다", async () => {
  const r = await stuckShout();
  const rejections = holdsRejections(r.host);
  r.host.abandon();
  await waitsForAnswer(r.guest);
  expect(rejections.count()).toBe(1);
  rejections.release();
  await r.verified();
  expect(r.audits).toEqual([{ ok: true }]);
  expect(r.incidents).toEqual([]);
});

describe("고친 방장은 끝내기와 늦은 답으로 빠져나가지 못한다", () => {
  const DROPPED = {
    ok: false,
    reason: "방장이 발표한 청구 묶음이 기록에서 빠졌어요.",
  };

  it("발표한 외침을 기록에서 빼고 끝내면 짚는다", async () => {
    const r = await stuckShout();
    const { hostWaiting } = r.host.match as unknown as {
      hostWaiting: Set<unknown>;
    };
    expect(hostWaiting.size).toBe(1);
    hostWaiting.clear();
    r.host.abandon();
    await r.verified();
    expect(r.audits).toEqual([DROPPED]);
  });

  it("발표한 외침을 이어하기에서 빼고 새로고침한 뒤 끝내면 짚는다", async () => {
    const r = await stuckShout();
    const second = await r.reload((resume) => {
      expect(resume.waiting).toHaveLength(1);
      delete resume.waiting;
    });
    second.abandon();
    await r.verified();
    expect(r.audits).toEqual([DROPPED]);
  });

  it("버린 카드에 끝내 답하지 않으면 짚는다", async () => {
    const r = await stuckShout();
    holdsRejections(r.host);
    r.host.abandon();
    await waitsForAnswer(r.guest);
    await r.verified();
    expect(r.audits).toEqual([{ ok: false, reason: SENT_MISMATCH }]);
  });

  it("낼 수 있던 카드를 규칙에 어긋났다고 늦게 답하면 짚는다", async () => {
    const r = await stuckShout();
    const rejections = holdsRejections(r.host, {
      at: r.host.match?.actionLog().length ?? 0,
      why: undefined,
    });
    r.host.abandon();
    await waitsForAnswer(r.guest);
    rejections.release();
    await r.verified();
    expect(r.audits).toEqual([{ ok: false, reason: FALSE_REJECTION }]);
  });
});

it("거절이 닿기 전에 새로고침해도 참가자는 기록을 한 번만 보고, 다시 보낸 카드로 의심받지 않는다", async () => {
  const r = await stuckShout();
  holdsRejections(r.host);
  r.host.abandon();
  await until(() => r.guest.match?.current().phase === "over", "끝 화면");
  await r.reload();
  await r.verified();
  expect(r.audits).toEqual([{ ok: true }]);
  expect(r.incidents).toEqual([]);
});
