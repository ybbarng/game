// @vitest-environment node

import { describe, expect, it } from "vitest";

import { resultOf, waitLonger } from "./fold-start-fixture";
import { type AuditResult, START_UNHEARD } from "./guest-room";
import type { GuestMessage, HostMessage } from "./protocol";
import {
  inside,
  openRoom,
  random,
  type StartRoom,
  until,
} from "./start-room-fixture";

interface Seat {
  peerId: string;
  token: string;
  commit: string;
  secret: string | null;
}
const seatOne = (room: StartRoom) =>
  inside(room.host).guests.get(1) as unknown as Seat;

const auditsOf = (guest: ReturnType<StartRoom["sit"]>) => {
  const audits: AuditResult[] = [];
  guest.on("audit", (r) => audits.push(r));
  return audits;
};

/** 비밀 값을 다 받고 첫 화면을 보내기 전에 한 번 부른다 */
function beforeFirstScreen(room: StartRoom, act: () => Promise<void>) {
  const host = inside(room.host);
  const wait = host.waitForReveals.bind(room.host);
  host.waitForReveals = async () => {
    await wait();
    host.waitForReveals = wait;
    await act();
  };
}

/** 철수를 다음 게임의 새 자리로 맞는다 */
async function reseat(room: StartRoom) {
  const host = inside(room.host);
  const { nonces } = room.a as unknown as { nonces: Map<string, string> };
  const nonce = nonces.get("host") as string;
  const seat = seatOne(room);
  host.gameNo += 1;
  seat.token = `reseated${host.gameNo}`.padEnd(24, "0");
  room.host.transport.send(
    await host.welcome(seat.peerId, 1, seat.token, nonce),
    seat.peerId,
  );
}

/** 앞 게임의 약속과 값을 비우고 새 약속을 받는다 */
async function gather(room: StartRoom, say: () => Promise<void> | void) {
  const seat = seatOne(room);
  inside(room.host).commitments = [];
  seat.commit = "";
  seat.secret = null;
  await say();
  await until(() => seat.commit !== "");
}

const sayRematch = (room: StartRoom) =>
  gather(room, () => {
    const host = inside(room.host);
    host.gameNo += 1;
    room.host.transport.send(
      { t: "rematch", gameNo: host.gameNo },
      seatOne(room).peerId,
    );
  });

/** 지금 게임 번호와 약속으로 시작을 알리고 값을 받는다 */
async function tellStart(room: StartRoom) {
  const host = inside(room.host);
  host.commitments = [
    { seat: 0, hash: host.hostCommit as string },
    { seat: 1, hash: seatOne(room).commit },
  ];
  room.tellAgain();
  room.host.transport.send({ t: "started", commitments: host.commitments });
  await host.waitForReveals();
}

describe("비밀 값을 낸 게임은 끝 기록을 받아야 끝난다", () => {
  it.each([
    ["그대로", false],
    ["새로고침한 뒤에", true],
  ])("끝을 못 보고 새 자리에 앉으면 %s 알린다", async (_, reload) => {
    const room = await openRoom();
    beforeFirstScreen(room, async () => {
      await gather(room, () => reseat(room));
      await sayRematch(room);
      if (reload) {
        void room.reload("facts");
        await until(() => room.a.seat !== null);
      }
      await tellStart(room);
    });
    await room.start();
    expect(await room.finish()).toEqual([
      { ok: true, unchecked: START_UNHEARD },
    ]);
  });

  it("확인하지 못했다고 알린 뒤의 게임은 문제없이 끝난다", async () => {
    const room = await openRoom();
    beforeFirstScreen(room, async () => {
      await gather(room, () => reseat(room));
      await tellStart(room);
    });
    await room.start();
    await room.end();
    await room.host.rematch();
    await until(() => room.a.match !== null && room.a.gameNo === 3);
    room.audits.length = 0;
    await room.end();
    expect(room.audits).toEqual([{ ok: true }]);
  });

  it("대기실 소식을 받기 전에는 비밀 값을 내지 않는다", async () => {
    const room = await openRoom();
    const { token, secret } = room.a;
    const send = room.host.transport.send.bind(room.host.transport);
    let quiet = true;
    room.host.transport.send = (message, to) => {
      if (!quiet || (message as HostMessage).t !== "lobby") send(message, to);
    };
    room.a.transport.leave();
    const again = room.sit("a-again", { token, secret, startFacts: null });
    const said: string[] = [];
    const say = again.transport.send.bind(again.transport);
    again.transport.send = (message, to) => {
      said.push((message as GuestMessage<never>).t);
      say(message, to);
    };
    const audits = auditsOf(again);
    await until(() => again.seat !== null);
    let early: boolean | null = null;
    const host = inside(room.host);
    const wait = host.waitForReveals.bind(room.host);
    host.waitForReveals = async () => {
      host.waitForReveals = wait;
      const answered = wait();
      await waitLonger(room.clock);
      early = said.includes("reveal");
      quiet = false;
      await sayRematch(room);
      await tellStart(room);
      await answered;
    };
    await room.host.start();
    await until(() => again.match !== null);
    room.host.abandon();
    await until(() => audits.length > 0);
    expect([early, audits]).toEqual([false, [{ ok: true }]]);
  });

  it("비밀 값을 낸 뒤 끝 기록 없이 새 게임을 알리면 문제로 알린다", async () => {
    const room = await openRoom();
    beforeFirstScreen(room, async () => {
      await sayRematch(room);
      await tellStart(room);
    });
    await room.start();
    expect(room.audits).toEqual([
      {
        ok: false,
        reason: "방장이 판 끝 기록을 공개하지 않고 새 게임을 시작했어요.",
      },
    ]);
    room.audits.length = 0;
    expect(await room.finish()).toEqual([
      { ok: true, unchecked: START_UNHEARD },
    ]);
  });

  it("시작을 알린 말의 문제는 새 자리에 앉아도 남는다", async () => {
    let first = true;
    const room = await openRoom({
      say: (m) => {
        if (m.t !== "started" || !first) return m;
        first = false;
        const stray = { seat: 3, hash: "0".repeat(64) };
        return { ...m, commitments: [...m.commitments, stray] };
      },
    });
    beforeFirstScreen(room, async () => {
      await reseat(room);
      await tellStart(room);
    });
    await room.start();
    expect(await room.finish()).toEqual([
      { ok: false, reason: "3번 자리 약속이 시작 때와 달라요." },
    ]);
  });

  it("화면을 받은 뒤에는 버린 약속으로 시작을 알려도 나가지 않고 문제로 알린다", async () => {
    const room = await openRoom();
    const old = seatOne(room).commit;
    beforeFirstScreen(room, async () => {
      await gather(room, () => reseat(room));
      await tellStart(room);
    });
    await room.start();
    let full = 0;
    room.a.on("full", () => full++);
    const commitments = inside(room.host).commitments.map((c) =>
      c.seat === 1 ? { seat: 1, hash: old } : c,
    );
    room.host.transport.send({ t: "started", commitments });
    expect(await room.finish()).toEqual([
      { ok: false, reason: "1번 자리 약속이 시작 때와 달라요." },
    ]);
    expect(full).toBe(0);
  });
});

describe("정직한 방", () => {
  it("약속을 내지 않는 사람이 이어서 들어와도 정한 시간 뒤에는 시작한다", async () => {
    const room = await openRoom();
    await room.start();
    await room.end();
    // 새로 앉은 사람을 기다릴 때마다 또 한 사람이 들어와 새 약속을 내지 않는다.
    const host = inside(room.host) as unknown as {
      seatComers(): Promise<void>;
    };
    const seatComers = host.seatComers.bind(room.host);
    let n = 0;
    host.seatComers = async () => {
      const guest = room.sit(`s${++n}`, {
        name: "영희",
        testRandom: random.guest(1),
      });
      const send = guest.transport.send.bind(guest.transport);
      guest.transport.send = (message, to) => {
        const m = message as { t?: string };
        if (m.t === "join") send({ ...m, used: true }, to);
        else if (m.t !== "recommit") send(message, to);
      };
      await until(() => guest.seat !== null);
      await seatComers();
    };
    const began = room.clock.now();
    void resultOf(room.host.rematch());
    await until(() => room.host.gameNo === 2);
    await until(() => {
      room.clock.advance(1_000);
      return n > 5 || room.host.told;
    });
    expect([n, room.clock.now() - began < 80_000]).toEqual([2, true]);
  });
});
