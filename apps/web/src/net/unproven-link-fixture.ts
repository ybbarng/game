/** 자리 토큰을 아직 증명하지 않은 연결이 둘째 참가자(`g1`)의 아이디로 이어지는 방의 시험 틀 */
import { expect } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";

import type { LobbyState } from "./protocol";
import type { MemoryNetwork } from "./transport";

interface Seat {
  peerId: string | null;
  token: string;
  dropped?: unknown;
}
/** 시험이 보는 방장 안쪽 */
interface Inside {
  transport: { onMessage(h: (m: unknown, from: string) => void): void };
  guests: Map<number, Seat>;
  returners: Map<string, string>;
  links: Map<string, unknown>;
  prints: Map<string, { print?: string }>;
  folded: unknown;
  voters(): number[];
  lobby(): LobbyState;
}
export const inside = (host: unknown) => host as Inside;
/** 둘째 참가자(연결 `g1`)의 자리 */
export const second = (host: unknown) => inside(host).guests.get(2) as Seat;
/** 스스로 나간 것이 아니라 연결이 끊긴 사람으로 안다 */
export const DROPPED = { peerId: null, dropped: expect.anything() };

export const joinWith = (tokenProof: string | null) => ({
  t: "join",
  name: "손님1",
  tokenProof,
  commit: "c".repeat(64),
  nonce: null,
  folds: true,
  returns: true,
  bankruptBack: true,
});

/** 토큰을 증명하지 않은 연결이 `g1`로 이어진다 */
export async function unproven(room: { net: MemoryNetwork; host: unknown }) {
  const host = inside(room.host);
  const before = host.links.get("g1");
  const got: { t?: string; token?: string }[] = [];
  const heard: unknown[] = [];
  host.transport.onMessage((m, from) => {
    if (from === "g1") heard.push(m);
  });
  const wire = room.net.join("g1");
  wire.onMessage((m, from) => {
    if (from === "host") got.push(m as (typeof got)[number]);
  });
  await until(() => {
    const now = host.links.get("g1");
    return now !== undefined && now !== before;
  }, "새 연결");
  return {
    got,
    leave: () => wire.leave(),
    /** 방장이 들을 때까지 기다린다 */
    async say(message: unknown) {
      const count = heard.length;
      wire.send(message, "host");
      await until(() => heard.length > count, "방장이 들음");
    },
  };
}

/** 방장이 끊긴 것을 알고, 그 아이디로 다시 이어질 수 있다 */
export async function dropSecond(room: { net: MemoryNetwork; host: unknown }) {
  room.net.disconnect("g1");
  await until(() => second(room.host).peerId === null, "끊김");
  (room.net as unknown as { down: Set<string> }).down.delete("g1");
}
