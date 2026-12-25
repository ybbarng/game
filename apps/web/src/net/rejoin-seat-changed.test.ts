// @vitest-environment node
// 방장이 환영에 서명하는 동안 그 자리가 바뀐다. 서명을 마친 뒤 옛 자리로 환영하면, 참가자는 이어진 줄 알지만 방장에게는 자리가 없다
import { ManualClock } from "@game/fair-play";
import { yutBotFor } from "@game/yut-ai";
import { STANDARD_RULES } from "@game/yut-engine";
import { expect, it } from "vitest";

import { yutKit } from "@/yut/kit";

import { closeWhenDone } from "./close-when-done";
import { GuestRoom } from "./guest-room";
import { HostRoom } from "./host-room";
import { memoryHostStore } from "./host-store";
import { reloadTab } from "./reload-tab";
import { roomRandom } from "./room-random-fixture";
import { startRematch } from "./start-rematch-fixture";
import { MemoryNetwork } from "./transport";

const random = roomRandom("rejoin-seat-changed");

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

/** 조건이 맞을 때까지 기다린다. 상한은 멈춘 시험을 잡는 안전장치일 뿐이다 */
async function until(condition: () => boolean, what: string): Promise<void> {
  const start = Date.now();
  while (!condition()) {
    if (Date.now() - start > 10_000)
      throw new Error(`기다리다 시간이 지났다: ${what}`);
    await flush();
  }
}

/** 셋이 하는 윷놀이 방. 참가자는 초대 링크의 방장 지문을 안다 */
function openRoom() {
  const net = new MemoryNetwork();
  const clock = new ManualClock();
  const store = memoryHostStore();
  const tab = reloadTab(store);
  const options = {
    kit: yutKit,
    clock,
    hostName: "방장",
    rules: { ...STANDARD_RULES, players: 3 as const },
    revealTimeoutMs: 500,
    bot: yutBotFor(0),
    testRandom: random.host,
  };
  const host = new HostRoom({
    ...options,
    transport: net.join("host"),
    store: tab.store,
  });
  const enter = (hostFingerprint: string, peer = "g") => {
    const guest = new GuestRoom({
      kit: yutKit,
      transport: net.join(peer),
      clock,
      name: "손님",
      token: null,
      hostFingerprint,
      testRandom: random.guest(0),
    });
    closeWhenDone(host, [guest]);
    return guest;
  };
  /** 대기실에서 새로고침한 방장 */
  const reopen = () => {
    net.disconnect("host");
    tab.reload(host);
    const restore = store.load();
    if (!restore) throw new Error("남긴 방이 없다");
    return new HostRoom({
      ...options,
      transport: net.join("host-2"),
      store: reloadTab(store).store,
      restore,
    });
  };
  return { net, clock, store, host, enter, reopen };
}

/** 환영 서명을 붙잡는다. `release`를 부르면 그때 서명한다 */
function holdSigning(host: object) {
  const { identity } = host as { identity: Promise<unknown> };
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  let asked = 0;
  Object.defineProperty(host, "identity", {
    get: () => {
      asked++;
      return held.then(() => identity);
    },
  });
  return { asked: () => asked, release };
}

/** 방장이 이 연결에 보낸 메시지 종류 */
function sentTo(
  host: { transport: { send(message: unknown, to?: string): void } },
  peer: string,
) {
  const kinds: unknown[] = [];
  const send = host.transport.send.bind(host.transport);
  host.transport.send = (message, to) => {
    if (to === peer) kinds.push((message as { t?: unknown }).t);
    send(message, to);
  };
  return kinds;
}

/** 끝난 게임에서 끊긴 참가자가 `away`ms 뒤에 돌아와, 방장이 환영에 서명하는 중이다 */
async function rejoiningAfterEnd(away: number) {
  const room = openRoom();
  const { net, clock, host, enter } = room;
  const guest = enter(await host.fingerprint());
  await until(() => guest.seat !== null, "입장");
  // 남아서 한 판 더를 함께하는 친구
  const friend = enter(await host.fingerprint(), "g2");
  await until(() => friend.seat !== null, "친구 입장");
  await host.start();
  await until(() => guest.match !== null && friend.match !== null, "시작");
  host.abandon();
  await until(() => host.isOver(), "게임 끝");

  net.disconnect("g");
  await until(() => host.lobby().seats[1]?.connected === false, "끊김");
  clock.advance(away);
  const signing = holdSigning(host);
  const kinds = sentTo(host, "g");
  net.reconnect("g");
  await until(() => signing.asked() > 0, "환영 서명");
  return { ...room, guest, signing, kinds };
}

it("돌아온 참가자를 환영하기 전에 방장이 한 판 더를 시작해 자리가 없어졌으면, 앞 게임의 끝을 주고 새 게임이 시작됐다고 알린다", async () => {
  const { host, guest, signing, kinds } = await rejoiningAfterEnd(30_001);
  await host.rematch();
  signing.release();
  let full = 0;
  guest.on("full", () => full++);
  await until(() => full > 0, "방장의 답");

  // 시작을 알리기 앞에 대기실 소식을 준다. 참가자는 시작을 들은 때의 자리를 끝까지 기억한다.
  expect(kinds).toEqual([
    "welcome",
    "lobby",
    "started",
    "snapshot",
    "audit",
    "full",
  ]);
  expect(guest.gameNo).toBe(1);
  expect(host.lobby().seats[1]?.kind).toBe("bot");
});

it("돌아온 참가자를 환영하기 전에 방장이 한 판 더를 눌렀어도 자리가 남았으면, 그 자리에서 새 게임을 한다", async () => {
  const { host, guest, signing } = await rejoiningAfterEnd(1_000);
  const { next } = await startRematch(host);
  signing.release();
  await next;
  await until(() => guest.gameNo === 2 && guest.match !== null, "새 게임");

  expect(host.lobby().seats[1]).toMatchObject({
    kind: "guest",
    connected: true,
  });
});

it("새로고침한 방장이 돌아온 참가자를 환영하기 전에 내보내면, 그 참가자는 되살아나지 않는다", async () => {
  const { store, host, enter, reopen } = openRoom();
  const guest = enter(await host.fingerprint());
  await until(() => guest.seat !== null, "입장");
  await until(() => store.load()?.saved.guests.length === 1, "대기실 저장");

  const again = reopen();
  closeWhenDone(again, []);
  const signing = holdSigning(again);
  const kinds = sentTo(again, "g");
  await until(() => signing.asked() > 0, "환영 서명");
  again.kick(1);
  signing.release();
  await until(() => kinds.length > 0, "방장의 답");

  expect(kinds).toEqual(["kicked"]);
  expect(again.lobby().seats[1]?.kind).toBe("bot");
});

it("처음 들어온 참가자를 환영하기 전에 방장이 내보내면, 뒤늦게 환영하지 않는다", async () => {
  const { host, enter } = openRoom();
  const fingerprint = await host.fingerprint();
  const signing = holdSigning(host);
  const kinds = sentTo(host, "g");
  const guest = enter(fingerprint);
  await until(() => signing.asked() > 0, "환영 서명");
  host.kick(1);
  signing.release();
  // 입장 요청은 하나씩 처리하니, 다음 사람이 답을 받으면 앞 요청은 끝났다
  const next = enter(fingerprint, "g2");
  await until(() => next.seat !== null, "다음 사람 입장");

  expect(kinds).toEqual(["kicked"]);
  expect(guest.seat).toBeNull();
});
