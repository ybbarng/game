/*
 * 기기 사이 연결(trystero 방)을 `Transport`로 감싼다.
 *
 * trystero는 메시지마다 따로 보내, 부른 차례대로 닿는다는 보장이 없다. 16KB를 넘는 것은 상대의 승낙을 받은 뒤 나눠
 * 보내고 작은 것은 바로 보내므로, 큰 메시지 뒤에 부른 작은 메시지가 먼저 닿는다. 방 코드는 차례대로 닿는다고 믿는다:
 * 끊겼던 참가자에게 놓친 카드 열쇠 묶음을 보내고 곧바로 더미를 열면, 열쇠보다 더미 요청이 먼저 닿아 정직한 방장이
 * 더미를 미리 본 것으로 짚인다. 그래서 상대마다 줄을 세워 앞 메시지를 다 보낸 뒤 다음 것을 보낸다(`SendQueue`).
 */
import type { Clock } from "@game/fair-play";
import type { Room } from "@trystero-p2p/core";

import { isClaimWire } from "./claim";
import { diag } from "./diag";
import { isLatencyMessage } from "./latency";
import { SendQueue } from "./send-queue";
import {
  type ConnectionFingerprints,
  sdpFingerprint,
  type Transport,
  UNREADABLE,
} from "./transport";

/** 방이 쓰는 trystero 방의 몫 */
export type WireRoom = Pick<
  Room,
  "makeAction" | "getPeers" | "leave" | "onPeerJoin" | "onPeerLeave"
>;

/**
 * 섞기 증명은 따로 줄을 선다. 한 통이 수십 KB라 다 보낼 때까지 뒤를 막으면 그사이 낸 카드와 외침이 늦는다.
 * 증명은 다른 메시지와 앞뒤가 바뀌어도 되고(받는 쪽이 종류마다 모아 두었다가 맞춘다), 증명끼리는 차례를 지킨다
 * 돌아온 참가자에게 다시 보내는 증명 약속 묶음(`fpRelay`)도 증명이다
 */
function laneOf(message: unknown): string {
  const m = message as { k?: unknown; t?: unknown; items?: unknown } | null;
  const proofs =
    m?.k === "sproof" ||
    (m?.t === "fpRelay" &&
      Array.isArray(m.items) &&
      m.items.length > 0 &&
      m.items.every((item) => item?.message?.k === "sproof"));
  return proofs ? "proof" : "room";
}

/**
 * 줄을 서지 않고 바로 보내는 작은 메시지. 지연을 재는 것은 줄에서 기다린 시간까지 지연으로 잰다. 외침과 그 발표
 * (`ClaimHub`)는 늦으면 정직한 사람이 손해를 본다: 외침은 닿은 때로 반응 시간을 재고, 발표가 늦으면 방장이 미룬 것과
 * 비슷해진다. 둘 다 방 메시지보다 먼저 닿아도 된다. 행동 바로 앞에 보내는 핑과 그 답(`ordered`)만 방 메시지와 차례를
 * 지킨다
 */
function isUrgent(message: unknown): boolean {
  if (isLatencyMessage(message)) return true;
  return isClaimWire(message) && !("ordered" in (message as object));
}

/**
 * 같은 상대와의 연결은 이 시간에 한 번까지만 닫는다. 다시 이을 때마다 곧바로 또 실패하면 연결을 쉬지 않고 새로 맺게 된다.
 * 몇 번을 닫아도 포기하지는 않는다: 포기하면 방장은 그대로 있는데 참가자에게는 나간 것으로 보인다
 */
export const CUT_GAP_MS = 10_000;

/** 섞기 증명 한 통을 보내 보는 횟수. 증명이 없어도 게임은 이어지므로 연결을 닫지 않고 그 증명만 다시 보낸다 */
export const PROOF_TRIES = 3;

export function roomTransport(
  room: WireRoom,
  selfId: string,
  clock: Clock,
): Transport {
  const channel = room.makeAction<string>("m");
  const messageHandlers: ((message: unknown, from: string) => void)[] = [];
  const joinHandlers: ((peerId: string) => void)[] = [];
  const leaveHandlers: ((peerId: string) => void)[] = [];
  const failHandlers: ((peerId: string, message: unknown) => void)[] = [];
  const peers = new Set<string>();
  /** 연결을 마지막으로 닫은 때(상대마다) */
  const cutAt = new Map<string, number>();
  /** 닫기로 한 상대 → 미뤄 둔 닫기를 그만두는 함수. 끊긴 것을 알 때까지 이 상대에게는 아무것도 보내지 않는다 */
  const closing = new Map<string, () => void>();
  let left = false;
  const queue = new SendQueue({
    clock,
    onFail: ({ peerId, lane, tries, data }) => {
      if (left) return undefined;
      if (lane === "proof") return tries < PROOF_TRIES ? "again" : undefined;
      const message: unknown = JSON.parse(data);
      for (const h of failHandlers) h(peerId, message);
      return undefined;
    },
    deliver: (data, target, { signal, onProgress }) =>
      channel.send(data, { target, signal, onProgress }),
  });

  channel.onMessage = (data, { peerId }) => {
    let message: unknown;
    try {
      message = JSON.parse(data);
    } catch {
      return;
    }
    for (const h of messageHandlers) h(message, peerId);
  };
  const cut = (peerId: string) => {
    if (closing.has(peerId)) return;
    queue.drop(peerId);
    if (!room.getPeers()[peerId]) return;
    const close = () => {
      cutAt.set(peerId, clock.now());
      room.getPeers()[peerId]?.close();
    };
    const last = cutAt.get(peerId);
    const wait = last === undefined ? 0 : last + CUT_GAP_MS - clock.now();
    // 닫아도 끊긴 것은 조금 뒤에 알게 된다. 그사이 부른 것이 새 줄로 나가면 빠진 것보다 먼저 닿을 수 있다.
    closing.set(peerId, () => {});
    if (wait > 0) closing.set(peerId, clock.after(wait, close));
    else close();
  };
  const reopen = (peerId: string) => {
    closing.get(peerId)?.();
    closing.delete(peerId);
  };
  /** 연결마다 이어졌을 때 읽은 지문. 그 연결은 끝까지 이 값으로 본다 */
  const prints = new WeakMap<
    RTCPeerConnection,
    ConnectionFingerprints | typeof UNREADABLE
  >();
  // 이어진 연결의 정보(SDP, `current…`)에 적힌 인증서 지문. 브라우저는 상대 SDP의 지문과 실제 DTLS 인증서가 같은지
  // 확인한 뒤에야 데이터를 주고받는다.
  const readPrints = (peerId: string) => {
    const pc = room.getPeers()[peerId];
    const mine = pc?.currentLocalDescription?.sdp;
    const theirs = pc?.currentRemoteDescription?.sdp;
    if (!pc || !mine || !theirs) return null;
    const local = sdpFingerprint(mine);
    const remote = sdpFingerprint(theirs);
    const now = local && remote ? { local, remote } : UNREADABLE;
    const first = prints.get(pc);
    if (first === undefined) prints.set(pc, now);
    else if (JSON.stringify(first) !== JSON.stringify(now)) {
      diag("otherDevice", { why: "changed" });
      prints.set(pc, UNREADABLE);
      cut(peerId);
      return UNREADABLE;
    }
    return now;
  };
  room.onPeerJoin = (peerId) => {
    reopen(peerId);
    peers.add(peerId);
    readPrints(peerId);
    for (const h of joinHandlers) h(peerId);
  };
  room.onPeerLeave = (peerId) => {
    reopen(peerId);
    peers.delete(peerId);
    queue.drop(peerId);
    for (const h of leaveHandlers) h(peerId);
  };

  return {
    selfId,
    send: (message, to, onLost) => {
      const data = JSON.stringify(message);
      const targets = to === undefined ? [...peers] : [to];
      const urgent = isUrgent(message);
      for (const target of targets)
        if (closing.has(target)) {
          if (urgent) queueMicrotask(() => onLost?.(target));
        } else if (urgent)
          channel.send(data, { target }).catch(() => onLost?.(target));
        else queue.push(target, laneOf(message), data);
    },
    onceSent: (peerId, handler) => {
      if (!closing.has(peerId)) queue.push(peerId, "room", handler);
    },
    onMessage: (h) => messageHandlers.push(h),
    onPeerJoin: (h) => joinHandlers.push(h),
    onPeerLeave: (h) => leaveHandlers.push(h),
    onSendFailed: (h) => failHandlers.push(h),
    cut,
    leave: () => {
      left = true;
      for (const cancel of closing.values()) cancel();
      // 「방을 닫는다」처럼 떠나기 직전에 부른 말이 줄에 남은 채 사라지지 않게 한다.
      queue.flush();
      void room.leave();
    },
    fingerprints: async (peerId) => readPrints(peerId),
  };
}
