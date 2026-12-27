/** 시험 틀: 여러 판을 하는 암호화방 게임이 둘째 판 도중에 끝나도 참가자의 게임 끝 검증이 통과하는지 본다 */
import { expect, it } from "vitest";

import { cryptoIdle } from "./crypto-idle-fixture";
import type { AuditResult, GuestRoom } from "./guest-room";
import type { HostRoom } from "./host-room";
import type { MemoryNetwork } from "./transport";
import { holdsFromHost } from "./unopened-round-fixture";

export interface RoundsRoom {
  net: MemoryNetwork;
  clock: { advance(ms: number): void };
  host: HostRoom;
  guests: GuestRoom[];
  incidents: unknown[];
  /** 모두 컴퓨터처럼 둔다. 누가 짚이면 멈춘다 */
  play(done: () => boolean): Promise<void>;
}

async function until(condition: () => boolean, what: string): Promise<void> {
  const start = Date.now();
  while (!condition()) {
    if (Date.now() - start > 50_000)
      throw new Error(`기다리다 시간이 지났다: ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 2));
    await cryptoIdle();
  }
}

const viewOf = (room: { match: { current(): unknown } | null }) =>
  room.match?.current() as { roundNumber: number; phase: string } | undefined;

/** 첫 참가자가 끊겼다 같은 자리로 이어진다 */
async function dropAndReturn({ net, host, guests }: RoundsRoom) {
  const guest = guests[0] as GuestRoom;
  let back = false;
  guest.on("connection", (state) => {
    back = state === "connected";
  });
  net.disconnect("g0");
  await until(
    () => host.lobby().seats[guest.seat as number]?.connected === false,
    "끊김",
  );
  net.reconnect("g0");
  await until(() => back, "다시 이어짐");
}

/** 둘째 판에서 한 수를 둔다 */
async function intoSecondRound({ host, play }: RoundsRoom): Promise<void> {
  const steps = () => host.match?.actionLog().length ?? 0;
  let from: number | null = null;
  await play(() => {
    if (viewOf(host)?.roundNumber !== 2) return false;
    from ??= steps();
    return steps() > from;
  });
}

type Story = [string, (room: RoundsRoom) => Promise<void>];

export const AT_NEXT_ROUND: Story = [
  "둘째 판의 첫 화면이 나오자마자 그만두면",
  async (room) => {
    await room.play(() => viewOf(room.host)?.roundNumber === 2);
    room.host.abandon();
  },
];

export const LOG_COMES_LATE: Story = [
  "판 기록이 게임이 끝난 뒤에 닿으면",
  async (room) => {
    const log = holdsFromHost(room.host as never, (m) => m.k === "log");
    await room.play(() => viewOf(room.host)?.roundNumber === 2);
    expect(log.count()).toBeGreaterThan(0);
    room.host.abandon();
    await until(
      () => viewOf(room.guests[0] as GuestRoom)?.phase === "gameOver",
      "끝 화면",
    );
    log.release();
  },
];

export const BACK_AT_ROUND_END: Story = [
  "판 끝 화면에서 끊겼다 이어진 뒤 둘째 판을 두다 그만두면",
  async (room) => {
    await room.play(() => viewOf(room.host)?.phase === "roundEnd");
    await until(
      () => viewOf(room.guests[0] as GuestRoom)?.phase === "roundEnd",
      "판 끝 화면",
    );
    await dropAndReturn(room);
    await intoSecondRound(room);
    room.host.abandon();
  },
];

/** `open`으로 연 방마다 `stories`대로 끝내고, 첫 참가자의 게임 끝 검증이 문제없이 끝나는지 본다 */
export function describePasses(
  open: () => Promise<RoundsRoom>,
  stories: Story[],
): void {
  it.each(stories)(
    "%s 참가자의 게임 끝 검증은 통과한다",
    async (_name, story) => passesAfter(await open(), story),
  );
}

async function passesAfter(room: RoundsRoom, story: Story[1]): Promise<void> {
  const audits: AuditResult[] = [];
  (room.guests[0] as GuestRoom).on("audit", (r) => audits.push(r));
  await story(room);
  await until(() => {
    if (audits.length > 0) return true;
    room.clock.advance(1_000);
    return false;
  }, "게임 끝 검증");
  expect(audits).toEqual([{ ok: true }]);
  expect(room.incidents).toEqual([]);
}
