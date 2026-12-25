// @vitest-environment node
// 끝까지 둔 게임에서, 방장이 판 끝에 카드를 여는 값이 참가자에게 닿기 전에 방장이 새로고침한다
import { expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";

import { ONE_ROUND_MINHWATU } from "./dealing-room-fixture";
import type { AuditResult, GuestRoom } from "./guest-room";
import { openHearts, type PlayableRoom } from "./host-reload-fixture";
import type { HostRoom } from "./host-room";
import { holdsFromHost } from "./unopened-round-fixture";

interface Inside {
  fair: {
    device: {
      revealAll(deal: number): void;
      queue(task: () => Promise<void>): void;
    };
  };
  engineOver(match: unknown): boolean;
  sendAudit(): Promise<void>;
}
const inside = (host: HostRoom) => host as unknown as Inside;

const isOver = (host: HostRoom) => inside(host).engineOver(host.match);

/** 방장 기기가 끝나지 않는 계산을 맡는다 */
const jam = (host: HostRoom) =>
  inside(host).fair.device.queue(() => new Promise(() => {}));

/** 민화투는 판이 끝난 뒤에 카드를 여는 값을 계산한다. 그 계산이 끝나지 않는다 */
function neverComputes(host: HostRoom): () => boolean {
  let started = false;
  inside(host).fair.device.revealAll = () => {
    started = true;
    jam(host);
  };
  return () => started;
}

/** 하트는 마지막 턴 앞에서 카드를 여는 값을 보낸다. 그 값이 닿지 않고, 게임이 끝난 때 기기에는 다른 계산이 남았다 */
function neverArrives(host: HostRoom): () => boolean {
  const held = holdsFromHost(
    host as never,
    (m) => m.k === "keys" && m.reason === "audit",
  );
  const room = inside(host);
  const sendAudit = room.sendAudit.bind(host);
  room.sendAudit = () => {
    jam(host);
    return sendAudit();
  };
  return () => held.count() > 0;
}

async function openMinhwatu(): Promise<PlayableRoom> {
  const room = await ONE_ROUND_MINHWATU.open(1);
  return Object.assign(room, { guest: room.guests[0] as GuestRoom });
}

it.each([
  ["민화투", openMinhwatu, neverComputes],
  ["하트", () => openHearts(), neverArrives],
] as const)(
  "%s: 다시 연 방이 카드를 여는 값을 보낸 뒤 기록을 공개하고, 문제없음이 나온다",
  async (_name, open, blocks) => {
    const room = await open();
    const audits: AuditResult[] = [];
    room.guest.on("audit", (result) => audits.push(result));
    /** 방장이 판 끝에 카드를 여는 값과 끝 기록이 참가자에게 닿은 차례 */
    const heard: string[] = [];
    const hear = (m: Record<string, unknown>) => {
      if (m.t === "fpRelay")
        for (const item of m.items as { from: number; message: object }[])
          hear({ from: item.from, ...item.message });
      if (m.k === "keys" && m.from === 0 && m.reason === "audit")
        heard.push("값");
      if (m.t === "audit") heard.push("기록");
    };
    (
      room.guest as unknown as {
        transport: { onMessage(handler: (m: never) => void): void };
      }
    ).transport.onMessage(hear);
    await room.host.start();
    await until(() => room.guest.match !== null, "첫 화면");
    const blocked = blocks(room.host);
    await room.play(() => isOver(room.host));
    await until(blocked, "막힌 값");
    expect(heard).toEqual([]);

    await room.reloadHost();
    await until(() => audits.length > 0, "검증");
    expect(audits).toEqual([{ ok: true }]);
    // 하트는 남겨 둔 값을 다시 전하고, 다시 연 기기도 한 번 더 보낸다
    expect(heard[0]).toBe("값");
    expect(heard.indexOf("기록")).toBe(heard.length - 1);
    expect(room.incidents).toEqual([]);
  },
);
