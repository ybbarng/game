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
import { isLatencyMessage } from "./latency";
import { SendQueue } from "./send-queue";
import { sdpFingerprint, type Transport } from "./transport";

/** 방이 쓰는 trystero 방의 몫 */
export type WireRoom = Pick<
  Room,
  "makeAction" | "getPeers" | "leave" | "onPeerJoin" | "onPeerLeave"
>;

/**
 * 섞기 증명은 따로 줄을 선다. 한 통이 수십 KB라 다 보낼 때까지 뒤를 막으면 그사이 낸 카드와 외침이 늦는다.
 * 증명은 다른 메시지와 앞뒤가 바뀌어도 되고(받는 쪽이 종류마다 모아 두었다가 맞춘다), 증명끼리는 차례를 지킨다
 */
function laneOf(message: unknown): string {
  return (message as { k?: unknown } | null)?.k === "sproof" ? "proof" : "room";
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
 * 살아 있는 연결을 이 시간 안에 이만큼 닫았는데도 또 보내지 못하면 그 상대를 다시 받지 않는다. 다시 이을 때마다 같은
 * 큰 묶음이 또 막혀 끝없이 되풀이하지 않게 한다. 한 번 막히는 데 10초에서 130초가 걸리므로 셋이면 길어도 7분쯤이다
 */
export const CUT_LIMIT = 3;
export const CUT_WINDOW_MS = 600_000;

export function roomTransport(
  room: WireRoom,
  selfId: string,
  clock: Clock,
): Transport {
  const channel = room.makeAction<string>("m");
  const messageHandlers: ((message: unknown, from: string) => void)[] = [];
  const joinHandlers: ((peerId: string) => void)[] = [];
  const leaveHandlers: ((peerId: string) => void)[] = [];
  const failHandlers: ((peerId: string) => void)[] = [];
  const peers = new Set<string>();
  /** 살아 있는 연결을 닫은 때(상대마다) */
  const cuts = new Map<string, number[]>();
  /** 되풀이해 막혀 다시 받지 않는 상대 */
  const givenUp = new Set<string>();
  let left = false;
  const queue = new SendQueue({
    clock,
    onFail: (peerId) => {
      if (!left) for (const h of failHandlers) h(peerId);
    },
    deliver: (data, target, { signal, onProgress }) =>
      channel.send(data, { target, signal, onProgress }),
  });

  channel.onMessage = (data, { peerId }) => {
    if (givenUp.has(peerId)) return;
    let message: unknown;
    try {
      message = JSON.parse(data);
    } catch {
      return;
    }
    for (const h of messageHandlers) h(message, peerId);
  };
  const cut = (peerId: string) => {
    queue.drop(peerId);
    const connection = room.getPeers()[peerId];
    if (!connection) return;
    // 망이 끊겨 보내지 못한 것은 세지 않는다. 이어졌다 끊겼다 하는 사람을 내보내지 않으려는 것이다.
    if (connection.connectionState === "connected") {
      const now = clock.now();
      const recent = (cuts.get(peerId) ?? []).filter(
        (at) => now - at < CUT_WINDOW_MS,
      );
      recent.push(now);
      cuts.set(peerId, recent);
      if (recent.length >= CUT_LIMIT) givenUp.add(peerId);
    }
    connection.close();
  };
  room.onPeerJoin = (peerId) => {
    if (givenUp.has(peerId)) return;
    peers.add(peerId);
    for (const h of joinHandlers) h(peerId);
  };
  room.onPeerLeave = (peerId) => {
    const known = peers.delete(peerId);
    queue.drop(peerId);
    // 다시 받지 않은 상대가 떠나는 것은 알리지 않는다(들어온 것도 알리지 않았다)
    if (!known && givenUp.has(peerId)) return;
    for (const h of leaveHandlers) h(peerId);
  };

  return {
    selfId,
    send: (message, to, onLost) => {
      const data = JSON.stringify(message);
      const targets = to === undefined ? [...peers] : [to];
      const urgent = isUrgent(message);
      for (const target of targets)
        if (urgent)
          channel.send(data, { target }).catch(() => onLost?.(target));
        else queue.push(target, laneOf(message), data);
    },
    onMessage: (h) => messageHandlers.push(h),
    onPeerJoin: (h) => joinHandlers.push(h),
    onPeerLeave: (h) => leaveHandlers.push(h),
    onSendFailed: (h) => failHandlers.push(h),
    cut,
    leave: () => {
      left = true;
      // 「방을 닫는다」처럼 떠나기 직전에 부른 말이 줄에 남은 채 사라지지 않게 한다.
      queue.flush();
      void room.leave();
    },
    // 연결 정보(SDP)의 인증서 지문. 브라우저는 상대 SDP의 지문과 실제 DTLS 인증서가 같은지 확인한 뒤에야
    // 데이터를 주고받으므로, 메시지가 오가는 연결이면 이 값이 그 연결의 실제 인증서다.
    fingerprints: async (peerId) => {
      const pc = room.getPeers()[peerId];
      const local = sdpFingerprint(pc?.localDescription?.sdp);
      const remote = sdpFingerprint(pc?.remoteDescription?.sdp);
      return local && remote ? { local, remote } : null;
    },
  };
}
