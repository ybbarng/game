/** 시험 틀: 방장이 둘째 판의 첫 화면을 보내자마자 새로고침해도 참가자의 게임 끝 검증이 통과하는지 본다 */
import { expect } from "vitest";

import type { AnyGuest, AnyHost } from "@/hwatu/fair-room-fixture";

import { cryptoIdle } from "./crypto-idle-fixture";
import type { AuditResult } from "./guest-room";
import type { MemoryNetwork } from "./transport";

export interface ReloadRoom {
  net: MemoryNetwork;
  clock: { advance(ms: number): void };
  host: AnyHost;
  guest: AnyGuest;
  incidents: unknown[];
  /** 모두 컴퓨터처럼 둔다. 누가 짚이면 멈춘다 */
  play(host: AnyHost, done: () => boolean): Promise<void>;
  /** 방장 탭이 새로고침해 남긴 진행으로 방을 다시 연다 */
  reopen(): AnyHost;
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

const roundOf = (view: unknown) =>
  (view as { roundNumber?: number } | undefined)?.roundNumber;

/** 새 탭이 열린 방장. 화면을 보낸 일이 끝난 바로 다음에 새로고침한다(더 일찍 끼어들 수는 없다) */
function reloadsAfterSending(
  { net, host, reopen }: ReloadRoom,
  round: number,
): () => AnyHost | null {
  let reopened: AnyHost | null = null;
  let sent = false;
  const { transport } = host as unknown as {
    transport: { send(message: unknown, to?: string): void };
  };
  const send = transport.send.bind(transport);
  transport.send = (message, to) => {
    send(message, to);
    const { t, view } = message as { t: string; view?: unknown };
    if (sent || t !== "snapshot" || roundOf(view) !== round) return;
    sent = true;
    setTimeout(() => {
      net.disconnect("host");
      reopened = reopen();
    }, 0);
  };
  return () => reopened;
}

export async function verdictAfterReload(
  room: ReloadRoom,
): Promise<AuditResult[]> {
  const { clock, host, guest, incidents, play } = room;
  const audits: AuditResult[] = [];
  guest.on("audit", (r) => audits.push(r));
  const reopened = reloadsAfterSending(room, 2);
  await host.start();
  await until(() => guest.match !== null, "첫 화면");
  await play(host, () => reopened() !== null);
  const again = reopened() as AnyHost;
  expect(roundOf(again.match?.current())).toBe(2);
  await until(
    () => again.lobby().seats.every((s) => s.connected),
    "참가자가 다시 이어짐",
  );
  const steps = again.match?.actionLog().length ?? 0;
  await play(again, () => (again.match?.actionLog().length ?? 0) > steps);
  again.abandon();
  await until(() => {
    if (audits.length > 0) return true;
    clock.advance(1_000);
    return false;
  }, "게임 끝 검증");
  expect(incidents).toEqual([]);
  return audits;
}
