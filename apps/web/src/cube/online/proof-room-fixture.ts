import { type CubeMove, invertMoves, parseMoves } from "@game/cube-engine";
import { ManualClock } from "@game/fair-play";

import { untilWithCrypto } from "@/net/crypto-idle-fixture";
import type { HostIdentity } from "@/net/identity";
import { MemoryNetwork, type Transport } from "@/net/transport";
import type { Scrambler } from "./race-game";
import { CubeRoom, type CubeRoomInit } from "./room";
import type { SeatStore } from "./seat";

/** 시험: 연결마다 방장과 참가자를 확인하는 큐브 대결 방 */

const SCRAMBLE = "R U F";
const fake: Scrambler = (event) => ({ event, text: SCRAMBLE, official: false });
export const SETTINGS = { n: 2, inspection: false, timeLimitSec: 60 };

export function memoryStore(): SeatStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    get: (k) => data.get(k) ?? null,
    set: (k, v) => {
      data.set(k, v);
    },
    remove: (k) => {
      data.delete(k);
    },
  };
}

/** 받은 메시지 가운데 `pass`가 고른 것만 방에 전한다. 막은 것은 `release`로 나중에 전한다 */
export function gate(inner: Transport, pass: (type: string) => boolean) {
  const held: (() => void)[] = [];
  let open = false;
  const transport: Transport = {
    ...inner,
    onMessage: (h) =>
      inner.onMessage((m, from) => {
        if (open || pass((m as { type: string }).type)) h(m, from);
        else held.push(() => h(m, from));
      }),
  };
  const release = () => {
    open = true;
    for (const give of held.splice(0)) give();
  };
  return { transport, held, release };
}

/** 예전 화면의 손님이 쓰는 망: 토큰으로 답할 수 있다고 알리지 않고, 묻는 것도 모른다 */
export function oldGuest(inner: Transport): Transport {
  const { transport } = gate(inner, (type) => type !== "cube-link-ask");
  return {
    ...transport,
    send: (message, to, onLost) => {
      const { proves: _, ...old } = message as { proves?: boolean };
      inner.send(old, to, onLost);
    },
  };
}

export function openProofRoom(key: HostIdentity, { dtls = true } = {}) {
  const clock = new ManualClock();
  const net = new MemoryNetwork();
  net.dtls = dtls;
  const wall = () => clock.now() + 1_700_000_000_000;
  const hostStore = memoryStore();
  const host = (
    id: string,
    transport = net.join(id),
    onChat: CubeRoomInit["onChat"] = () => {},
  ) =>
    new CubeRoom({
      transport,
      clock,
      wall,
      isHost: true,
      hostKey: key,
      name: "방장",
      scrambler: fake,
      settings: SETTINGS,
      seat: hostStore,
      onChat,
    });
  /** `proves`가 거짓이면 연결마다 확인하지 않는 손님(예전 화면이나 예전 링크) */
  const guest = (
    id: string,
    {
      seat = memoryStore(),
      transport = net.join(id),
      proves = true,
      onChat = () => {},
    }: {
      seat?: SeatStore;
      transport?: Transport;
      proves?: boolean;
      onChat?: CubeRoomInit["onChat"];
    } = {},
  ) =>
    new CubeRoom({
      transport,
      clock,
      wall,
      isHost: false,
      hostId: "h",
      hostFingerprint: key.fingerprint,
      ...(proves ? { hostProves: true } : {}),
      name: `손님 ${id}`,
      scrambler: fake,
      seat,
      onChat,
    });
  const until = (done: () => boolean, ms = 3_000) =>
    untilWithCrypto(clock, done, ms);
  const leave = (room: CubeRoom) => {
    room.dispose();
    net.disconnect(room.device);
  };
  return { clock, net, host, hostStore, guest, until, leave };
}

export const racing = (room: CubeRoom) =>
  room.session()?.snapshot().phase === "race";

/** 섞은 큐브를 맞춘다 */
export function solve(room: CubeRoom): void {
  for (const m of invertMoves(parseMoves(2, SCRAMBLE)) as CubeMove[]) {
    const { ok } = room.play(m);
    if (!ok) throw new Error("큐브를 돌리지 못함");
  }
}

/** 방 상태에 실린 참가자 기기의 지문: 연결 아이디 → 지문 */
export const printsOf = (room: CubeRoom) =>
  Object.fromEntries(
    room.state?.players.map(({ device, cert }) => [
      device,
      cert?.device === device ? cert.print : undefined,
    ]) ?? [],
  );
