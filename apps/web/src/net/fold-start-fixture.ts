/** 시험 도우미: 시작을 알린 뒤 친구를 기다리거나 첫 판을 나누다 접는 방 */
import type { ManualClock } from "@game/fair-play";
import { vi } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";

import {
  losesFirstDeck,
  type SeededRoom,
  type SeededTable,
  shufflingAt,
} from "./dealing-room-fixture";

/** 시작한 결과. 접었거나 멈췄으면 그 글 */
export const resultOf = (starting: Promise<unknown>): Promise<string> =>
  starting.then(
    () => "시작",
    (error: Error) => error.message,
  );

/** 방장이 비밀 값이 왔는지 더 본다 */
export async function hostLooks(clock: object): Promise<void> {
  const now = vi.spyOn(clock as ManualClock, "now");
  await until(() => now.mock.calls.length > 1, "방장이 더 봄");
  now.mockRestore();
}

/** 이 자리의 비밀 값이 방장에게 닿았다 */
export const answered = (host: object, seat: number): boolean =>
  (host as { guests: Map<number, { secret: string | null }> }).guests.get(seat)
    ?.secret != null;

/** 이 자리의 비밀 값이 방장에게 닿고, 방장이 그것을 봤다 */
export async function hostSeesAnswer(
  { host, clock }: { host: object; clock: object },
  seat: number,
): Promise<void> {
  await until(() => answered(host, seat), "비밀 값이 닿음");
  await hostLooks(clock);
}

/** 비밀 값을 기다리는 시간이 지나고도 방장이 더 본다 */
export async function waitLonger(clock: {
  advance(ms: number): void;
}): Promise<void> {
  clock.advance(9_000);
  await hostLooks(clock);
}

/** 방장이 비밀 값이 왔는지 다시 보는 사이(`HostRoom.waitForReveals`) */
const CHECK_MS = 50;

/** 방장 탭이 숨어, 비밀 값이 왔는지 다시 보지 못한다. 돌려주는 함수를 부르면 탭이 보여 다시 본다 */
export async function hideHostTab(): Promise<() => void> {
  const later = globalThis.setTimeout;
  const held: (() => void)[] = [];
  const spy = vi
    .spyOn(globalThis, "setTimeout")
    .mockImplementation(((fn: () => void, ms?: number) =>
      ms === CHECK_MS ? held.push(fn) : later(fn, ms)) as never);
  await until(() => held.length > 0, "탭이 숨음");
  return () => {
    spy.mockRestore();
    for (const fn of held) fn();
  };
}

/** 이 참가자의 비밀 값이 방장에게 늦게 닿는다. `send`를 부르면 그때 나가고, 뒤의 것은 바로 나간다 */
export function holdReveal(guest: { transport: unknown }) {
  const transport = guest.transport as {
    send(message: { t?: string }, to?: string): void;
  };
  const send = transport.send.bind(transport);
  let reveal: (() => void) | null = null;
  transport.send = (message, to) => {
    if (message.t === "reveal") reveal = () => send(message, to);
    else send(message, to);
  };
  return {
    sent: () => reveal !== null,
    send: () => {
      transport.send = send;
      reveal?.();
    },
  };
}

/** 게임을 시작해, 방장이 첫째 참가자의 섞기를 기다리는 데서 멈춘다 */
async function stopsAtFirstDeck(
  room: SeededRoom,
  deal: number,
  begin: () => Promise<unknown>,
) {
  const lost = losesFirstDeck(room);
  const result = resultOf(begin());
  await until(() => lost() && shufflingAt(room, deal) === 1, "나누는 중");
  return { room, result };
}

/** 첫 게임의 첫 판을 나누다 멈춘 방 */
export async function dealing({ open, deal }: SeededTable) {
  const room = await open(2);
  return stopsAtFirstDeck(room, deal, () => room.host.start());
}

/** 한 게임을 마치고 한 판 더의 첫 판을 나누다 멈춘 방 */
export async function dealingAgain({ open, deal }: SeededTable) {
  const room = await open(2);
  await room.host.start();
  await until(() => room.guests.every((g) => g.match !== null), "첫 화면");
  room.host.abandon();
  await until(() => room.audits.length === 2, "첫 게임 검증");
  return stopsAtFirstDeck(room, deal, () => room.host.rematch());
}

/** 다시 시작해 몇 수 두고 끝낸다. 참가자마다 그 게임의 검증 결과를 준다 */
export async function playAgain(
  room: SeededRoom,
  guests: number,
  begin: () => Promise<unknown> = () => room.host.start(),
) {
  const before = room.audits.length;
  await begin();
  await room.play(() => (room.host.match?.actionLog().length ?? 0) >= 3);
  room.host.abandon();
  await until(() => room.audits.length === before + guests, "검증");
  return room.audits.slice(before);
}

export const connected = ({ host }: SeededRoom, seat: number) =>
  host.lobby().seats[seat]?.connected;
